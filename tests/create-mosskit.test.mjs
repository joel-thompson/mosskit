import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import {
  databaseDependencyVersions,
  templateDependencyVersions as versions
} from "../packages/create-mosskit/src/dependency-versions.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cliPath = path.join(repoRoot, "packages/create-mosskit/src/index.js");

async function exists(targetPath) {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function readJson(targetPath) {
  return JSON.parse(await readFile(targetPath, "utf8"));
}

function shellQuote(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

async function runCli(args, cwd = repoRoot, cli = cliPath) {
  const captureDir = await mkdtemp(path.join(os.tmpdir(), "mosskit-cli-"));
  const stdoutPath = path.join(captureDir, "stdout");
  const stderrPath = path.join(captureDir, "stderr");
  const command = [
    "cd",
    shellQuote(cwd),
    "&&",
    shellQuote(process.execPath),
    shellQuote(cli),
    ...args.map(shellQuote),
    ">",
    shellQuote(stdoutPath),
    "2>",
    shellQuote(stderrPath)
  ].join(" ");

  try {
    await execFileAsync("sh", ["-lc", command]);
    return {
      stdout: await readFile(stdoutPath, "utf8"),
      stderr: await readFile(stderrPath, "utf8")
    };
  } catch (error) {
    error.stdout = await readFile(stdoutPath, "utf8").catch(() => "");
    error.stderr = await readFile(stderrPath, "utf8").catch(() => "");
    throw error;
  } finally {
    await rm(captureDir, { force: true, recursive: true });
  }
}

async function assertCliRejects(args, pattern, cwd = repoRoot) {
  try {
    await runCli(args, cwd);
  } catch (error) {
    if (pattern) {
      assert.match(`${error.message}\n${error.stderr ?? ""}`, pattern);
    }
    return;
  }

  assert.fail(`Expected command to fail: ${args.join(" ")}`);
}

function assertAuthDependencies(frontend, backend) {
  const auth = versions.features.auth;
  assert.equal(frontend.dependencies["@clerk/clerk-react"], undefined);
  assert.equal(backend.dependencies["@hono/clerk-auth"], undefined);
  assert.equal(frontend.dependencies["@clerk/react"], auth.frontend.dependencies["@clerk/react"]);
  assert.equal(backend.dependencies["@clerk/hono"], auth.backend.dependencies["@clerk/hono"]);
}

async function scaffoldApp(name, flags = []) {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "mosskit-test-"));
  const targetDir = path.join(tempDir, name);

  const { stdout } = await runCli([targetDir, "--yes", "--no-install", "--no-git", ...flags]);

  return {
    targetDir,
    stdout,
    cleanup: async () => rm(tempDir, { force: true, recursive: true })
  };
}

test("scaffolds the base preset with a manifest", async () => {
  const app = await scaffoldApp("base-app");

  try {
    assert.equal(await exists(path.join(app.targetDir, "frontend/src/components/home-page.test.tsx")), true);
    assert.equal(await exists(path.join(app.targetDir, "backend/src/routes/health.test.ts")), true);
    assert.equal(await exists(path.join(app.targetDir, "shared/src/validation/exampleStatus.test.ts")), true);
    assert.equal(await exists(path.join(app.targetDir, "AGENTS.md")), true);
    assert.equal(await exists(path.join(app.targetDir, "mosskit.json")), true);
    assert.equal(await exists(path.join(app.targetDir, ".dockerignore")), true);
    assert.equal(await exists(path.join(app.targetDir, "deploy/railway/backend.Dockerfile")), true);
    assert.equal(await exists(path.join(app.targetDir, "deploy/railway/frontend.Dockerfile")), true);
    assert.equal(await exists(path.join(app.targetDir, "deploy/railway/frontend.nginx.conf")), true);
    assert.equal(await exists(path.join(app.targetDir, "deploy/railway/README.md")), true);

    const manifest = await readJson(path.join(app.targetDir, "mosskit.json"));
    const rootPackage = await readJson(path.join(app.targetDir, "package.json"));
    const frontendPackage = await readJson(path.join(app.targetDir, "frontend/package.json"));
    const backendPackage = await readJson(path.join(app.targetDir, "backend/package.json"));
    const readme = await readFile(path.join(app.targetDir, "README.md"), "utf8");
    const frontendViteConfig = await readFile(path.join(app.targetDir, "frontend/vite.config.ts"), "utf8");
    const frontendEnv = await readFile(path.join(app.targetDir, "frontend/.env.example"), "utf8");
    const frontendLocalEnv = await readFile(path.join(app.targetDir, "frontend/.env"), "utf8");
    const backendEnv = await readFile(path.join(app.targetDir, "backend/.env.example"), "utf8");
    const backendLocalEnv = await readFile(path.join(app.targetDir, "backend/.env"), "utf8");
    const railwayBackendDockerfile = await readFile(
      path.join(app.targetDir, "deploy/railway/backend.Dockerfile"),
      "utf8"
    );
    const railwayFrontendDockerfile = await readFile(
      path.join(app.targetDir, "deploy/railway/frontend.Dockerfile"),
      "utf8"
    );

    assert.equal(rootPackage.name, "base-app");
    assert.deepEqual(manifest.features, []);
    assert.equal(manifest.framework.name, "mosskit");
    assert.equal(manifest.network, undefined);
    assert.deepEqual(manifest.ports, { frontend: 5173, backend: 3000 });
    assert.deepEqual(manifest.database, { provider: "postgres" });
    assert.equal(frontendPackage.dependencies["@clerk/react"], undefined);
    assert.equal(backendPackage.dependencies.postgres, databaseDependencyVersions.postgres.postgres);
    assert.equal(backendPackage.dependencies["@libsql/client"], undefined);
    assert.equal(backendPackage.scripts["db:migrate"], "drizzle-kit migrate");
    assert.match(backendPackage.scripts["db:start"], /docker compose up/);
    assert.match(rootPackage.scripts["db:stop"], /backend db:stop/);
    assert.doesNotMatch(backendPackage.scripts.build, /libsql/);
    assert.equal(await exists(path.join(app.targetDir, "backend/compose.yaml")), true);
    const config = await readFile(path.join(app.targetDir, "backend/drizzle.config.ts"), "utf8");
    assert.match(config, /dialect: "postgresql"/);
    const schema = await readFile(path.join(app.targetDir, "backend/src/db/schema.ts"), "utf8");
    assert.match(schema, /pgTable/);
    const agents = await readFile(path.join(app.targetDir, "AGENTS.md"), "utf8");
    assert.match(agents, /PostgreSQL Docker setup/);
    assert.deepEqual(rootPackage.overrides, versions.root.overrides);
    const journal = await readJson(path.join(app.targetDir, "backend/drizzle/meta/_journal.json"));
    assert.equal(journal.entries[0].tag, "0000_initial");
    assert.equal(await exists(path.join(app.targetDir, "backend/drizzle/meta/0000_snapshot.json")), true);
    assert.equal(backendPackage.scripts.start, "bun ./dist/index.js");
    assert.match(frontendViteConfig, /port: 5173/);
    assert.doesNotMatch(frontendViteConfig, /allowedHosts/);
    assert.equal(frontendEnv, "VITE_API_URL=http://localhost:3000\n");
    assert.equal(frontendLocalEnv, frontendEnv);
    assert.equal(
      backendEnv,
      "PORT=3000\nFRONTEND_URL=http://localhost:5173\nDATABASE_URL=postgres://postgres:postgres@localhost:5444/postgres\n"
    );
    assert.equal(backendLocalEnv, backendEnv);
    assert.equal(await exists(path.join(app.targetDir, "frontend/components.json")), false);
    assert.match(readme, /deploy\/railway\/README\.md/);
    assert.match(app.stdout, /bun install\s+bun run db:start\s+bun run db:migrate\s+bun run dev/);
    assert.match(readme, /bun run db:start\nbun run db:migrate\nbun run dev/);
    assert.match(railwayBackendDockerfile, /COPY tsconfig\.base\.json \.\//);
    assert.match(railwayFrontendDockerfile, /COPY tsconfig\.base\.json \.\//);
  } finally {
    await app.cleanup();
  }
});

test("scaffolds a local app with custom ports", async () => {
  const app = await scaffoldApp("custom-ports-app", [
    "--frontend-port",
    "5174",
    "--backend-port",
    "3001"
  ]);

  try {
    const manifest = await readJson(path.join(app.targetDir, "mosskit.json"));
    const frontendViteConfig = await readFile(path.join(app.targetDir, "frontend/vite.config.ts"), "utf8");
    const frontendEnv = await readFile(path.join(app.targetDir, "frontend/.env.example"), "utf8");
    const frontendLocalEnv = await readFile(path.join(app.targetDir, "frontend/.env"), "utf8");
    const backendEnv = await readFile(path.join(app.targetDir, "backend/.env.example"), "utf8");
    const readme = await readFile(path.join(app.targetDir, "README.md"), "utf8");
    const info = await runCli(["info"], app.targetDir);

    assert.match(info.stdout, /Frontend port: 5174/);
    assert.match(info.stdout, /Backend port: 3001/);
    assert.deepEqual(manifest.ports, { frontend: 5174, backend: 3001 });
    assert.deepEqual(manifest.database, { provider: "postgres" });
    assert.match(frontendViteConfig, /port: 5174/);
    assert.doesNotMatch(frontendViteConfig, /host:|allowedHosts:|proxy:/);
    assert.equal(frontendEnv, "VITE_API_URL=http://localhost:3001\n");
    assert.equal(frontendLocalEnv, frontendEnv);
    assert.equal(
      backendEnv,
      "PORT=3001\nFRONTEND_URL=http://localhost:5174\nDATABASE_URL=postgres://postgres:postgres@localhost:5444/postgres\n"
    );
    assert.match(readme, /http:\/\/localhost:5174/);
    assert.match(readme, /http:\/\/localhost:3001/);
  } finally {
    await app.cleanup();
  }
});

test("scaffolds a SQLite app without Docker", async () => {
  const app = await scaffoldApp("sqlite-app", ["--sqlite"]);

  try {
    const manifest = await readJson(path.join(app.targetDir, "mosskit.json"));
    const rootPackage = await readJson(path.join(app.targetDir, "package.json"));
    const backendPackage = await readJson(path.join(app.targetDir, "backend/package.json"));
    const backendEnv = await readFile(path.join(app.targetDir, "backend/.env.example"), "utf8");
    const dbIndex = await readFile(path.join(app.targetDir, "backend/src/db/index.ts"), "utf8");
    const schema = await readFile(path.join(app.targetDir, "backend/src/db/schema.ts"), "utf8");
    const drizzleConfig = await readFile(path.join(app.targetDir, "backend/drizzle.config.ts"), "utf8");
    const migration = await readFile(path.join(app.targetDir, "backend/drizzle/0000_initial.sql"), "utf8");
    const readme = await readFile(path.join(app.targetDir, "README.md"), "utf8");
    const agents = await readFile(path.join(app.targetDir, "AGENTS.md"), "utf8");
    const railwayReadme = await readFile(path.join(app.targetDir, "deploy/railway/README.md"), "utf8");
    const gitignore = await readFile(path.join(app.targetDir, ".gitignore"), "utf8");

    assert.deepEqual(manifest.database, { provider: "sqlite" });
    const frontendEnv = await readFile(path.join(app.targetDir, "frontend/.env"), "utf8");
    assert.equal(frontendEnv, "VITE_API_URL=http://localhost:3000\n");
    assert.equal(await exists(path.join(app.targetDir, "backend/compose.yaml")), false);
    assert.equal(backendPackage.dependencies.postgres, undefined);
    assert.equal(
      backendPackage.dependencies["@libsql/client"],
      databaseDependencyVersions.sqlite["@libsql/client"]
    );
    assert.equal(await exists(path.join(app.targetDir, "backend/drizzle/meta")), false);
    assert.equal(rootPackage.scripts["db:start"], undefined);
    assert.equal(rootPackage.scripts["db:stop"], undefined);
    assert.equal(backendPackage.scripts["db:start"], undefined);
    assert.equal(backendPackage.scripts["db:stop"], undefined);
    assert.equal(backendPackage.scripts["db:migrate"], "drizzle-kit push");
    assert.match(backendPackage.scripts.build, /--external @libsql\/client/);
    assert.equal(backendEnv, "PORT=3000\nFRONTEND_URL=http://localhost:5173\nDATABASE_URL=file:./mosskit.sqlite\n");
    assert.match(dbIndex, /@libsql\/client/);
    assert.match(schema, /sqliteTable/);
    assert.match(drizzleConfig, /dialect: "sqlite"/);
    assert.match(migration, /id TEXT PRIMARY KEY NOT NULL/);
    assert.doesNotMatch(migration, /CREATE EXTENSION/);
    assert.match(app.stdout, /bun install\s+bun run db:migrate\s+bun run dev/);
    assert.match(readme, /Drizzle \+ SQLite/);
    assert.doesNotMatch(readme, /bun run db:start/);
    assert.match(agents, /SQLite local file setup/);
    assert.match(agents, /db:migrate.*drizzle-kit push/);
    assert.match(railwayReadme, /example requires PostgreSQL.*SQLite/);
    assert.doesNotMatch(railwayReadme, /Docker Compose/);
    assert.doesNotMatch(agents, /PostgreSQL Docker setup/);
    assert.doesNotMatch(agents, /db:start/);
    assert.match(gitignore, /backend\/\*\.sqlite/);
  } finally {
    await app.cleanup();
  }
});

test("-y is a flag before and after the destination with implicit and explicit create", async (t) => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), "mosskit-args-"));
  t.after(() => rm(cwd, { force: true, recursive: true }));
  for (const prefix of [[], ["create"]]) {
    for (const before of [true, false]) {
      const name = `example-${prefix.length}-${before}`;
      const args = before ? ["-y", name] : [name, "-y"];
      await runCli([...prefix, "--frontend-port", "5199", ...args, "--no-git", "--no-install"], cwd);
      const manifest = await readJson(path.join(cwd, name, "mosskit.json"));
      assert.equal(manifest.project.name, name);
      assert.deepEqual(manifest.ports, { frontend: 5199, backend: 3000 });
    }
  }
  assert.equal(await exists(path.join(cwd, "-y")), false);
});

test("rejects invalid create flags", async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "mosskit-test-"));

  try {
    await assertCliRejects(
      [path.join(tempDir, "bad-port"), "--yes", "--no-install", "--no-git", "--frontend-port", "nope"],
      /--frontend-port must be an integer/
    );

    await assertCliRejects(
      [path.join(tempDir, "bad-backend-port"), "--yes", "--no-install", "--no-git", "--backend-port", "65536"],
      /--backend-port must be an integer/
    );
  } finally {
    await rm(tempDir, { force: true, recursive: true });
  }
});

test("scaffolds feature presets and records them in the manifest", async () => {
  const app = await scaffoldApp("full-app", ["--auth", "--shadcn"]);

  try {
    const manifest = await readJson(path.join(app.targetDir, "mosskit.json"));
    const frontendPackage = await readJson(path.join(app.targetDir, "frontend/package.json"));
    const backendPackage = await readJson(path.join(app.targetDir, "backend/package.json"));
    const readme = await readFile(path.join(app.targetDir, "README.md"), "utf8");
    const railwayReadme = await readFile(path.join(app.targetDir, "deploy/railway/README.md"), "utf8");

    assert.deepEqual(manifest.features, ["auth", "shadcn"]);
    assertAuthDependencies(frontendPackage, backendPackage);
    assert.match(readme, /mosskit\.json/);
    assert.match(readme, /deploy\/railway\/README\.md/);
    assert.match(railwayReadme, /PostgreSQL via Docker Compose/);
    assert.doesNotMatch(railwayReadme, /SQLite/);
    assert.match(railwayReadme, /CLERK_SECRET_KEY/);
    assert.match(railwayReadme, /CLERK_PUBLISHABLE_KEY/);
    assert.match(railwayReadme, /VITE_CLERK_PUBLISHABLE_KEY/);
    assert.equal(await exists(path.join(app.targetDir, "frontend/src/routes/sign-in.tsx")), true);
    assert.equal(await exists(path.join(app.targetDir, "frontend/src/components/ui/card.tsx")), true);
  } finally {
    await app.cleanup();
  }
});

test("info and features read the manifest", async () => {
  const app = await scaffoldApp("auth-app", ["--auth"]);

  try {
    const info = await runCli(["info"], app.targetDir);
    const features = await runCli(["features"], app.targetDir);

    const manifest = await readJson(path.join(app.targetDir, "mosskit.json"));
    assert.deepEqual(manifest.features, ["auth"]);
    assert.match(info.stdout, /MossKit project/);
    assert.match(info.stdout, /Features: auth/);
    assert.match(info.stdout, /Frontend port: 5173/);
    assert.match(info.stdout, /Backend port: 3000/);
    assert.match(info.stdout, /Database: postgres/);
    assert.match(features.stdout, /auth: enabled/);
    assert.match(features.stdout, /shadcn: disabled/);
  } finally {
    await app.cleanup();
  }
});

async function snapshotFiles(dir) {
  const files = {};
  for (const name of await readdir(dir, { recursive: true })) {
    const file = path.join(dir, name);
    if ((await stat(file)).isFile()) files[name] = await readFile(file, "utf8");
  }
  return files;
}

test("commands reject invalid manifests consistently without modifying the app", async (t) => {
  const app = await scaffoldApp("invalid-manifest");
  t.after(app.cleanup);
  const file = path.join(app.targetDir, "mosskit.json");
  const valid = await readJson(file);
  const cases = [
    [undefined, /Missing mosskit\.json/],
    ["{", /expected valid JSON/],
    [{ ...valid, project: undefined }, /project\.name/],
    [{ ...valid, features: "auth" }, /features/],
    [{ ...valid, ports: { frontend: 65536, backend: 3000 } }, /ports\.frontend/],
    [{ ...valid, database: { provider: "other" } }, /database\.provider/],
    [{ ...valid, schemaVersion: 99 }, /Unsupported mosskit\.json schemaVersion/]
  ];

  for (const [value, message] of cases) {
    if (value === undefined) await rm(file);
    else await writeFile(file, typeof value === "string" ? value : JSON.stringify(value));
    const before = await snapshotFiles(app.targetDir);
    const diagnostics = [];
    for (const args of [["info"], ["features"], ["add", "shadcn"]]) {
      await assert.rejects(runCli(args, app.targetDir), (error) => {
        assert.match(error.stderr, message);
        diagnostics.push(error.stderr);
        return true;
      });
    }
    assert.equal(new Set(diagnostics).size, 1);
    assert.deepEqual(await snapshotFiles(app.targetDir), before);
  }
});

test("early v1 manifests default missing settings and preserve extra metadata on add", async (t) => {
  const app = await scaffoldApp("early-app");
  t.after(app.cleanup);
  const file = path.join(app.targetDir, "mosskit.json");
  const manifest = await readJson(file);
  delete manifest.ports;
  delete manifest.database;
  manifest.network = { tailscale: false };
  await writeFile(file, JSON.stringify(manifest));
  await rm(path.join(app.targetDir, "deploy"), { recursive: true });

  const info = await runCli(["info"], app.targetDir);
  assert.match(info.stdout, /Frontend port: 5173\nBackend port: 3000\nDatabase: postgres/);
  assert.match((await runCli(["features"], app.targetDir)).stdout, /auth: disabled/);
  assert.deepEqual(await readJson(file), manifest);
  await runCli(["add", "auth"], app.targetDir);
  const updated = await readJson(file);
  assert.deepEqual(updated.ports, { frontend: 5173, backend: 3000 });
  assert.deepEqual(updated.database, { provider: "postgres" });
  assert.deepEqual(updated.network, manifest.network);
  assert.deepEqual(updated.features, ["auth"]);
  const readme = await readFile(path.join(app.targetDir, "README.md"), "utf8");
  assert.match(readme, /localhost:5173/);
  assert.doesNotMatch(readme, /deploy\/railway/);
});

test("add auth updates manifest, env, and dependencies", async () => {
  const app = await scaffoldApp("base-app");

  try {
    await runCli(["add", "auth"], app.targetDir);

    const manifest = await readJson(path.join(app.targetDir, "mosskit.json"));
    const frontendPackage = await readJson(path.join(app.targetDir, "frontend/package.json"));
    const backendPackage = await readJson(path.join(app.targetDir, "backend/package.json"));
    const frontendEnv = await readFile(path.join(app.targetDir, "frontend/.env.example"), "utf8");
    const backendEnv = await readFile(path.join(app.targetDir, "backend/.env.example"), "utf8");
    const railwayReadme = await readFile(path.join(app.targetDir, "deploy/railway/README.md"), "utf8");

    assert.deepEqual(manifest.features, ["auth"]);
    assertAuthDependencies(frontendPackage, backendPackage);
    assert.match(frontendEnv, /VITE_CLERK_PUBLISHABLE_KEY/);
    assert.match(backendEnv, /CLERK_SECRET_KEY/);
    assert.match(railwayReadme, /CLERK_SECRET_KEY/);
    assert.equal(await exists(path.join(app.targetDir, "backend/src/utils/auth.ts")), true);
  } finally {
    await app.cleanup();
  }
});

test("add shadcn updates manifest and UI files", async () => {
  const app = await scaffoldApp("base-app");

  try {
    await runCli(["add", "shadcn"], app.targetDir);

    const manifest = await readJson(path.join(app.targetDir, "mosskit.json"));
    const frontendPackage = await readJson(path.join(app.targetDir, "frontend/package.json"));

    assert.deepEqual(manifest.features, ["shadcn"]);
    assert.equal(frontendPackage.dependencies["class-variance-authority"], "^0.7.1");
    assert.equal(await exists(path.join(app.targetDir, "frontend/components.json")), true);
    assert.equal(await exists(path.join(app.targetDir, "frontend/src/components/ui/button.tsx")), true);
  } finally {
    await app.cleanup();
  }
});

test("adding a feature preserves an existing app's dependency versions", async () => {
  const app = await scaffoldApp("existing-app");

  try {
    const rootPath = path.join(app.targetDir, "package.json");
    const frontendPath = path.join(app.targetDir, "frontend/package.json");
    const root = await readJson(rootPath);
    const frontend = await readJson(frontendPath);
    root.devDependencies.typescript = "^5.9.3";
    delete root.overrides;
    frontend.devDependencies.vite = "^7.2.6";
    await writeFile(rootPath, JSON.stringify(root));
    await writeFile(frontendPath, JSON.stringify(frontend));

    await runCli(["add", "shadcn"], app.targetDir);

    assert.deepEqual(await readJson(rootPath), root);
    assert.deepEqual((await readJson(frontendPath)).devDependencies, frontend.devDependencies);
  } finally {
    await app.cleanup();
  }
});

test("fresh and incremental feature combinations produce the same files", async (t) => {
  for (const flags of [[], ["--sqlite"]]) {
    const fresh = await scaffoldApp("same-app", [...flags, "--auth", "--shadcn"]);
    t.after(fresh.cleanup);
    const expected = await snapshotFiles(fresh.targetDir);
    for (const order of [["auth", "shadcn"], ["shadcn", "auth"]]) {
      const app = await scaffoldApp("same-app", flags);
      t.after(app.cleanup);
      for (const id of order) await runCli(["add", id], app.targetDir);
      assert.deepEqual(await snapshotFiles(app.targetDir), expected);
    }
  }
});

test("add auth preserves existing keys, local settings and the SQLite driver", async (t) => {
  const app = await scaffoldApp("configured", ["--sqlite"]);
  t.after(app.cleanup);
  const backend = path.join(app.targetDir, "backend");
  const pkgFile = path.join(backend, "package.json");
  const pkg = await readJson(pkgFile);
  pkg.dependencies["@libsql/client"] = "0.17.0";
  await writeFile(pkgFile, JSON.stringify(pkg));
  const env = path.join(backend, ".env");
  const original = "export CLERK_SECRET_KEY = local-value\n# CLERK_PUBLISHABLE_KEY=pk_test_replace_me";
  await writeFile(env, original);
  const example = path.join(app.targetDir, "frontend/.env.example");
  await writeFile(example, "VITE_CLERK_PUBLISHABLE_KEY=custom\n");
  await rm(path.join(app.targetDir, "frontend/.env"));

  await runCli(["add", "auth"], app.targetDir);
  assert.equal(await readFile(env, "utf8"), original + "\nCLERK_PUBLISHABLE_KEY=pk_test_replace_me\n");
  assert.equal(await readFile(example, "utf8"), "VITE_CLERK_PUBLISHABLE_KEY=custom\n");
  assert.equal(await exists(path.join(app.targetDir, "frontend/.env")), false);
  const updated = await readJson(pkgFile);
  assert.equal(updated.dependencies["@libsql/client"], "0.17.0");
  assert.equal(updated.dependencies.postgres, undefined);
});

test("a missing overlay fails before create or add writes files", async (t) => {
  const app = await scaffoldApp("existing");
  t.after(app.cleanup);
  const temp = path.dirname(app.targetDir);
  const copy = path.join(temp, "cli");
  const source = path.dirname(cliPath);
  await cp(source, path.join(copy, "src"), { recursive: true });
  await cp(path.join(source, "../package.json"), path.join(copy, "package.json"));
  await cp(path.join(repoRoot, "templates"), path.join(copy, "templates"), { recursive: true });
  await rm(path.join(copy, "templates/features/shadcn"), { recursive: true });
  const cli = path.join(copy, "src/index.js");
  const before = await snapshotFiles(app.targetDir);
  const missing = (error) => /Missing template directory: features\/shadcn/.test(error.stderr);
  await assert.rejects(runCli(["add", "shadcn"], app.targetDir, cli), missing);
  assert.deepEqual(await snapshotFiles(app.targetDir), before);
  await assert.rejects(
    runCli(["new-app", "--yes", "--no-install", "--no-git", "--auth", "--shadcn"], temp, cli),
    missing
  );
  assert.equal(await exists(path.join(temp, "new-app")), false);
});

test("add is idempotent for auth", async () => {
  const app = await scaffoldApp("base-app");

  try {
    await runCli(["add", "auth"], app.targetDir);
    const secondRun = await runCli(["add", "auth"], app.targetDir);

    const manifest = await readJson(path.join(app.targetDir, "mosskit.json"));
    const frontendEnv = await readFile(path.join(app.targetDir, "frontend/.env.example"), "utf8");
    const backendEnv = await readFile(path.join(app.targetDir, "backend/.env.example"), "utf8");

    assert.deepEqual(manifest.features, ["auth"]);
    assert.match(secondRun.stdout, /already enabled/);
    assert.equal(frontendEnv.match(/VITE_CLERK_PUBLISHABLE_KEY/g)?.length, 1);
    assert.equal(backendEnv.match(/CLERK_SECRET_KEY/g)?.length, 1);
  } finally {
    await app.cleanup();
  }
});
