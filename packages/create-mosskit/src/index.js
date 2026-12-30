#!/usr/bin/env node

import process from "node:process";
import readline from "node:readline/promises";
import { addFeatureToProject, scaffoldProject } from "./scaffold.js";
import { listFeatures } from "./features.js";
import { readProjectManifest } from "./manifest.js";
import { getDatabaseProvider } from "./database.js";
import { resolveAddOptions, resolveCreateOptions } from "./options.js";
import { defaultPorts, frameworkMetadata } from "./metadata.js";

const subcommands = new Set(["create", "add", "info", "features"]);

function printHelp() {
  console.log(`Create and manage ${frameworkMetadata.displayName} projects

Usage:
  bunx @joelthompson/create-mosskit my-app
  create-mosskit my-app [options]
  create-mosskit create my-app [options]
  create-mosskit add <feature> [--install]
  create-mosskit info
  create-mosskit features

Create options:
  --auth           Include Clerk authentication
  --no-auth        Skip Clerk authentication
  --frontend-port <port>  Frontend dev server port (default: ${defaultPorts.frontend})
  --backend-port <port>   Backend dev server port (default: ${defaultPorts.backend})
  --sqlite         Use a local SQLite file instead of PostgreSQL
  --no-sqlite      Use PostgreSQL
  --shadcn         Include shadcn/ui starter components
  --no-shadcn      Skip shadcn/ui starter components
  --install        Run bun install after scaffolding
  --no-install     Skip bun install
  --git            Initialize a git repository
  --no-git         Skip git initialization
  -y, --yes        Use defaults for any unanswered prompts

Add options:
  --install        Run bun install after applying the feature

Available features:
  ${listFeatures()
    .map((feature) => `${feature.id.padEnd(8)} ${feature.summary}`)
    .join("\n  ")}
`);
}

function formatFeatureList(manifest) {
  const enabled = new Set(manifest.features);

  return listFeatures()
    .map((feature) => {
      const state = enabled.has(feature.id) ? "enabled" : "disabled";
      return `- ${feature.id}: ${state} (${feature.summary})`;
    })
    .join("\n");
}

async function runCreate(argv) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let options;
  try {
    options = await resolveCreateOptions(argv, (question) => rl.question(question));
  } finally {
    rl.close();
  }
  const result = await scaffoldProject(options);
  const installStep = options.install ? "" : "  bun install\n";
  const { start } = getDatabaseProvider(options.databaseProvider);
  const databaseStartStep = start ? `  ${start}\n` : "";

  console.log(`
Created ${frameworkMetadata.displayName} app in ${result.projectDir}

Next steps:
  cd ${options.destination}
${installStep}${databaseStartStep}  bun run db:migrate
  bun run dev
`);
}

async function runAdd(argv) {
  const parsed = resolveAddOptions(argv);
  const result = await addFeatureToProject({
    projectDir: process.cwd(),
    featureId: parsed.featureId,
    install: parsed.install
  });

  if (!result.added) {
    console.log(`Feature "${parsed.featureId}" is already enabled.`);
    return;
  }

  console.log(`Added feature "${result.feature.displayName}" to this app.`);
  if (!parsed.install) {
    console.log("Run `bun install` to install any new dependencies.");
  }
}

async function runInfo() {
  const manifest = await readProjectManifest(process.cwd());

  console.log(`${manifest.framework.displayName} project`);
  console.log(`Project: ${manifest.project.name}`);
  console.log(`Package: ${manifest.project.packageName}`);
  console.log(`CLI version: ${manifest.generatedWith.version}`);
  console.log(`Template version: ${manifest.templateVersion}`);
  console.log(`Package manager: ${manifest.packageManager}`);
  console.log(`Runtime: ${manifest.runtime}`);
  console.log(`Frontend port: ${manifest.ports.frontend}`);
  console.log(`Backend port: ${manifest.ports.backend}`);
  console.log(`Database: ${manifest.database.provider}`);
  console.log(`Features: ${manifest.features.length > 0 ? manifest.features.join(", ") : "(none)"}`);
}

async function runFeatures() {
  const manifest = await readProjectManifest(process.cwd());

  console.log(`Available features for ${manifest.project.name}`);
  console.log(formatFeatureList(manifest));
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    printHelp();
    return;
  }

  const explicit = subcommands.has(argv[0]);
  const command = explicit ? argv[0] : "create";
  const commandArgs = explicit ? argv.slice(1) : argv;

  if (command === "create") {
    await runCreate(commandArgs);
    return;
  }

  if (command === "add") {
    await runAdd(commandArgs);
    return;
  }

  if (command === "info") {
    await runInfo();
    return;
  }

  if (command === "features") {
    await runFeatures();
  }
}

main().catch((error) => {
  console.error(`Failed to run command: ${error.message}`);
  process.exitCode = 1;
});
