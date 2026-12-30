import { appendFile, cp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseEnv } from "node:util";
import { pathExists, templateDirectory } from "./templates.js";
import { mergeDependencySet, templateDependencyVersions } from "./dependency-versions.js";

export const featureRegistry = {
  auth: {
    id: "auth",
    displayName: "Auth",
    summary: "Clerk authentication",
    readmeLabel: "Clerk authentication",
    overlayDirectory: "auth",
    dependencies: templateDependencyVersions.features.auth,
    envExamples: {
      frontend: ["VITE_CLERK_PUBLISHABLE_KEY=pk_test_replace_me"],
      backend: [
        "CLERK_PUBLISHABLE_KEY=pk_test_replace_me",
        "CLERK_SECRET_KEY=sk_test_replace_me"
      ]
    },
    setupNotes: ["Fill in your Clerk keys in both env files."]
  },
  shadcn: {
    id: "shadcn",
    displayName: "shadcn/ui",
    summary: "shadcn/ui starter components",
    readmeLabel: "shadcn/ui starter components",
    overlayDirectory: "shadcn",
    dependencies: templateDependencyVersions.features.shadcn,
    envExamples: {
      frontend: [],
      backend: []
    },
    setupNotes: []
  }
};

export function listFeatureIds() {
  return Object.keys(featureRegistry);
}

export function listFeatures() {
  return listFeatureIds().map((featureId) => featureRegistry[featureId]);
}

export function getFeature(featureId) {
  if (!Object.hasOwn(featureRegistry, featureId)) {
    throw new Error(`Unsupported feature "${featureId}". Available features: ${listFeatureIds().join(", ")}`);
  }
  return featureRegistry[featureId];
}

export function normalizeFeatureIds(featureIds) {
  return [...new Set(featureIds)].sort();
}

async function addMissingKeys(file, examples) {
  const content = await readFile(file, "utf8");
  const current = parseEnv(content);
  const missing = examples.filter((line) => !Object.hasOwn(current, line.split("=")[0]));
  if (missing.length) {
    const separator = content && !content.endsWith("\n") ? "\n" : "";
    await appendFile(file, separator + missing.join("\n") + "\n");
  }
}

async function applyFeature(projectDir, feature, overlay) {
  await cp(overlay, projectDir, { recursive: true });

  // Never reapply the base toolchain or database versions to an existing app.
  for (const [workspace, additions] of Object.entries(feature.dependencies)) {
    const file = path.join(projectDir, workspace, "package.json");
    const pkg = JSON.parse(await readFile(file, "utf8"));
    pkg.dependencies = mergeDependencySet(pkg.dependencies, additions.dependencies);
    await writeFile(file, `${JSON.stringify(pkg, null, 2)}\n`);
  }

  for (const [workspace, examples] of Object.entries(feature.envExamples)) {
    if (!examples.length) continue;
    const env = path.join(projectDir, workspace, ".env");
    await addMissingKeys(env + ".example", examples);
    if (await pathExists(env)) await addMissingKeys(env, examples);
  }
}

// Resolve all required overlays before create or add writes any project files.
export async function prepareFeatures(ids) {
  const overlays = [];
  for (const id of normalizeFeatureIds(ids)) {
    const feature = getFeature(id);
    const overlay = await templateDirectory("features", feature.overlayDirectory);
    overlays.push({ feature, overlay });
  }

  return async (projectDir) => {
    for (const { feature, overlay } of overlays) {
      await applyFeature(projectDir, feature, overlay);
    }
  };
}
