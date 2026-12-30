import path from "node:path";
import { parseArgs } from "node:util";
import { defaultDatabase } from "./database.js";
import { listFeatures } from "./features.js";
import { defaultPorts, isPort } from "./metadata.js";

const toggle = { type: "boolean" };
const port = { type: "string" };

export async function resolveCreateOptions(args, ask) {
  const features = listFeatures();
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    allowNegative: true,
    options: {
      yes: { type: "boolean", short: "y" },
      "frontend-port": port,
      "backend-port": port,
      sqlite: toggle,
      ...Object.fromEntries(features.map(({ id }) => [id, toggle])),
      install: toggle,
      git: toggle
    }
  });
  if (positionals.length > 1) throw new Error("Expected one project directory.");

  async function resolvePort(name, label) {
    const flag = `${name}-port`;
    const fallback = defaultPorts[name];
    let input = values[flag];
    if (input === undefined) {
      input = values.yes ? fallback : (await ask(`${label} port? (${fallback}) `)) || fallback;
    }
    const result = Number(input);
    if (!isPort(result)) {
      throw new Error(`--${flag} must be an integer between 1 and 65535.`);
    }
    return result;
  }

  async function confirm(name, question, fallback = false) {
    if (values[name] !== undefined) return values[name];
    if (values.yes) return fallback;
    const answer = await ask(`${question} (${fallback ? "Y/n" : "y/N"}) `);
    return fallback ? !/^n(o)?$/i.test(answer) : /^y(es)?$/i.test(answer);
  }

  const destination = positionals[0] ?? (await ask("Project directory: "));
  if (!destination.trim()) throw new Error("Missing project directory.");
  const frontendPort = await resolvePort("frontend", "Frontend");
  const backendPort = await resolvePort("backend", "Backend");
  const sqlite = await confirm("sqlite", "Use a local SQLite file instead of PostgreSQL?");
  const featureIds = [];
  for (const feature of features) {
    if (await confirm(feature.id, `Include ${feature.summary}?`)) featureIds.push(feature.id);
  }

  return {
    destination,
    appDisplayName: path.basename(destination),
    frontendPort,
    backendPort,
    databaseProvider: sqlite ? "sqlite" : defaultDatabase,
    featureIds,
    install: await confirm("install", "Run bun install now?", true),
    git: await confirm("git", "Initialize git?", true)
  };
}

export function resolveAddOptions(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    allowNegative: true,
    options: { install: toggle }
  });
  if (!positionals.length) throw new Error("Missing feature id. Usage: create-mosskit add <feature>");
  if (positionals.length > 1) throw new Error("Expected one feature id.");
  return { featureId: positionals[0], install: values.install ?? false };
}
