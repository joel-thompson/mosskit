import path from "node:path";
import { parseArgs } from "node:util";
import { defaultDatabase } from "./database.js";
import { listFeatures } from "./features.js";
import { defaultPorts, isPort } from "./metadata.js";

const toggle = { type: "boolean" };
const port = { type: "string" };

function parsePort(value, flag) {
  const number = Number(value);
  if (!isPort(number)) {
    throw new Error(`--${flag} must be an integer between 1 and 65535.`);
  }
  return number;
}

function parseCreateFlags(args, features) {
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

  // Reject bad flags before asking for even the project directory.
  for (const flag of ["frontend-port", "backend-port"]) {
    if (values[flag] !== undefined) values[flag] = parsePort(values[flag], flag);
  }
  return { ...values, destination: positionals[0] };
}

export async function resolveCreateOptions(args, ask) {
  const features = listFeatures();
  const values = parseCreateFlags(args, features);

  async function resolvePort(name, label) {
    const flag = `${name}-port`;
    if (values[flag] !== undefined) return values[flag];
    const fallback = defaultPorts[name];
    if (values.yes) return fallback;
    const answer = await ask(`${label} port? (${fallback}) `);
    return parsePort(answer || fallback, flag);
  }

  async function confirm(name, question, fallback = false) {
    if (values[name] !== undefined) return values[name];
    if (values.yes) return fallback;
    const answer = await ask(`${question} (${fallback ? "Y/n" : "y/N"}) `);
    return fallback ? !/^n(o)?$/i.test(answer) : /^y(es)?$/i.test(answer);
  }

  const destination = values.destination ?? (await ask("Project directory: "));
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
