import { copyFile, mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { copyTemplate, pathExists, templateDirectory } from "./templates.js";
import { spawn } from "node:child_process";
import { buildProjectReadme, buildRailwayDeploymentReadme } from "./readme.js";
import { applyTemplateVersions } from "./dependency-versions.js";
import { getFeature, normalizeFeatureIds, prepareFeatures } from "./features.js";
import { createProjectManifest, enableManifestFeature, readProjectManifest, writeProjectManifest } from "./manifest.js";
import { applyDatabase, defaultDatabase } from "./database.js";
import { defaultPorts, frameworkMetadata } from "./metadata.js";

function getFeatureIdsFromOptions({ auth = false, shadcn = false, featureIds = [] }) {
  const selected = [...featureIds];

  if (auth) {
    selected.push("auth");
  }

  if (shadcn) {
    selected.push("shadcn");
  }

  return normalizeFeatureIds(selected);
}

function toPackageName(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_ ]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

async function ensureEmptyDirectory(targetDir) {
  if (!(await pathExists(targetDir))) {
    await mkdir(targetDir, { recursive: true });
    return;
  }

  const existing = await stat(targetDir);
  if (!existing.isDirectory()) {
    throw new Error(`Destination exists and is not a directory: ${targetDir}`);
  }

  const entries = await readdir(targetDir);
  if (entries.length > 0) {
    throw new Error(`Destination directory is not empty: ${targetDir}`);
  }
}

function getAllTextExtensions() {
  return new Set([
    ".css",
    ".example",
    ".html",
    ".js",
    ".json",
    ".md",
    ".mjs",
    ".sql",
    ".template",
    ".ts",
    ".tsx",
    ".yaml",
    ".yml"
  ]);
}

async function applyTokensInDirectory(directory, tokens) {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await applyTokensInDirectory(entryPath, tokens);
      continue;
    }

    const extension = path.extname(entry.name);
    if (!getAllTextExtensions().has(extension) && entry.name !== "gitignore") {
      continue;
    }

    let content = await readFile(entryPath, "utf8");
    for (const [token, value] of Object.entries(tokens)) {
      content = content.split(token).join(value);
    }
    await writeFile(entryPath, content);
    if (extension === ".template") {
      await rename(entryPath, entryPath.slice(0, -extension.length));
    }
  }
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function writeJson(filePath, value) {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

async function createBase(projectDir, manifest) {
  const base = await templateDirectory("base");
  await copyTemplate(base, projectDir);
  const root = path.join(projectDir, "package.json");
  const frontend = path.join(projectDir, "frontend/package.json");
  const backend = path.join(projectDir, "backend/package.json");
  const shared = path.join(projectDir, "shared/package.json");
  const packages = applyTemplateVersions({
    root: await readJson(root),
    frontend: await readJson(frontend),
    backend: await readJson(backend),
    shared: await readJson(shared)
  });

  const databaseTokens = await applyDatabase(projectDir, packages, manifest.database.provider);
  await writeJson(root, packages.root);
  await writeJson(frontend, packages.frontend);
  await writeJson(backend, packages.backend);
  await writeJson(shared, packages.shared);

  await applyTokensInDirectory(projectDir, {
    ...databaseTokens,
    'Number("__FRONTEND_PORT__")': manifest.ports.frontend,
    'Number("__BACKEND_PORT__")': manifest.ports.backend,
    __FRONTEND_PORT__: manifest.ports.frontend,
    __BACKEND_PORT__: manifest.ports.backend,
    [frameworkMetadata.tokens.appName]: manifest.project.name,
    [frameworkMetadata.tokens.appPackageName]: manifest.project.packageName,
    [frameworkMetadata.tokens.stackDisplayName]: frameworkMetadata.displayName,
    [frameworkMetadata.tokens.docsUrl]: frameworkMetadata.docsUrl
  });
  await rename(path.join(projectDir, "gitignore"), path.join(projectDir, ".gitignore"));
  for (const workspace of ["frontend", "backend"]) {
    const env = path.join(projectDir, workspace, ".env");
    await copyFile(env + ".example", env);
  }
}

async function runCommand(command, args, cwd) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: "inherit"
    });

    child.on("exit", (code) => {
      if (code === 0) {
        resolve(undefined);
        return;
      }

      reject(new Error(`${command} ${args.join(" ")} exited with code ${code ?? "unknown"}`));
    });

    child.on("error", reject);
  });
}

async function writeProjectMetadata(projectDir, manifest) {
  const railway = path.join(projectDir, "deploy/railway");
  const hasRailway = await pathExists(railway);
  const readme = buildProjectReadme(manifest, hasRailway);
  await writeFile(path.join(projectDir, "README.md"), readme);
  // Older apps may predate the optional Railway example.
  if (hasRailway) {
    await writeFile(path.join(railway, "README.md"), buildRailwayDeploymentReadme(manifest));
  }
  await writeProjectManifest(projectDir, manifest);
}

export async function scaffoldProject({
  destination,
  appDisplayName,
  auth,
  shadcn,
  install,
  git,
  frontendPort = defaultPorts.frontend,
  backendPort = defaultPorts.backend,
  databaseProvider = defaultDatabase,
  featureIds = []
}) {
  const selectedFeatureIds = getFeatureIdsFromOptions({ auth, shadcn, featureIds });
  const applyFeatures = await prepareFeatures(selectedFeatureIds);
  const projectDir = path.resolve(destination);
  const packageName = toPackageName(path.basename(projectDir));

  if (!packageName) {
    throw new Error("Could not derive a valid package name from the destination.");
  }

  const manifest = createProjectManifest({
    appName: appDisplayName,
    packageName,
    featureIds: selectedFeatureIds,
    frontendPort,
    backendPort,
    databaseProvider
  });

  await ensureEmptyDirectory(projectDir);
  await createBase(projectDir, manifest);
  await applyFeatures(projectDir);

  await writeProjectMetadata(projectDir, manifest);

  if (install) {
    await runCommand("bun", ["install"], projectDir);
  }

  if (git) {
    await runCommand("git", ["init"], projectDir);
  }

  return { packageName, projectDir, manifest };
}

export async function addFeatureToProject({ projectDir, featureId, install = false }) {
  const feature = getFeature(featureId);

  const manifest = await readProjectManifest(projectDir);
  if (manifest.features.includes(featureId)) {
    return { added: false, manifest, feature };
  }

  const nextManifest = enableManifestFeature(manifest, featureId);
  const applyFeatures = await prepareFeatures([featureId]);
  await applyFeatures(projectDir);
  await writeProjectMetadata(projectDir, nextManifest);

  if (install) {
    await runCommand("bun", ["install"], projectDir);
  }

  return {
    added: true,
    manifest: nextManifest,
    feature
  };
}
