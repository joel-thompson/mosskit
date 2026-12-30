import { appendFile } from "node:fs/promises";
import path from "node:path";
import { databaseDependencyVersions, mergeDependencySet } from "./dependency-versions.js";
import { copyTemplate, templateDirectory } from "./templates.js";

export const defaultDatabase = "postgres";

const providers = {
  postgres: {
    name: "PostgreSQL",
    dialect: "postgresql",
    url: "postgres://postgres:postgres@localhost:5444/postgres",
    local: "PostgreSQL via Docker Compose",
    setup: "PostgreSQL Docker setup",
    commands: "`bun run db:start` and `bun run db:stop` manage the local PostgreSQL container.",
    start: "bun run db:start",
    railwayCompatible: true,
    configure({ root, backend }) {
      root.scripts["db:start"] = "bun run --filter backend db:start";
      root.scripts["db:stop"] = "bun run --filter backend db:stop";
      backend.scripts["db:start"] = "docker compose up -d --wait";
      backend.scripts["db:stop"] = "docker compose down";
      backend.scripts["db:migrate"] = "drizzle-kit migrate";
    }
  },
  sqlite: {
    name: "SQLite",
    dialect: "sqlite",
    url: "file:./mosskit.sqlite",
    local: "a local SQLite file",
    setup: "SQLite local file setup",
    commands: "`bun run db:migrate` runs `drizzle-kit push` to sync the schema directly to the local SQLite file. It does not run SQL migration files.",
    start: null,
    railwayCompatible: false,
    async configure({ backend }, projectDir) {
      backend.scripts["db:migrate"] = "drizzle-kit push";
      // libSQL resolves a platform-specific native module relative to its installed package.
      backend.scripts.build += " --external @libsql/client";
      await appendFile(path.join(projectDir, "gitignore"), "backend/*.sqlite\nbackend/*.sqlite-*\n");
    }
  }
};

export function getDatabaseProvider(id) {
  if (typeof id !== "string" || !Object.hasOwn(providers, id)) {
    throw new Error(`Invalid database.provider: expected ${Object.keys(providers).join(" or ")}.`);
  }
  return providers[id];
}

export async function applyDatabase(projectDir, packages, id) {
  const provider = getDatabaseProvider(id);
  await copyTemplate(await templateDirectory("databases", id), projectDir);
  packages.backend.dependencies = mergeDependencySet(
    packages.backend.dependencies,
    databaseDependencyVersions[id]
  );
  await provider.configure(packages, projectDir);
  return {
    __DATABASE_DIALECT__: provider.dialect,
    __DATABASE_URL__: provider.url,
    __DATABASE_SETUP__: provider.setup,
    __DATABASE_COMMANDS__: provider.commands
  };
}
