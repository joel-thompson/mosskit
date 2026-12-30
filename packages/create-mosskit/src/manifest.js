import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { defaultDatabase, getDatabaseProvider } from "./database.js";
import { listFeatureIds, normalizeFeatureIds } from "./features.js";
import { defaultPorts, frameworkMetadata, isPort } from "./metadata.js";

const generator = {
  package: frameworkMetadata.createPackageName,
  version: frameworkMetadata.cliVersion
};

function validateManifest(manifest) {
  function requireField(condition, field) {
    if (!condition) throw new Error(`Invalid mosskit.json: missing or invalid ${field}.`);
  }

  requireField(Number.isInteger(manifest?.schemaVersion), "schemaVersion");
  if (manifest.schemaVersion !== frameworkMetadata.manifestSchemaVersion) {
    throw new Error(`Unsupported mosskit.json schemaVersion: ${manifest.schemaVersion}.`);
  }
  requireField(manifest.framework?.name === frameworkMetadata.name, "framework.name");
  for (const field of [
    "framework.displayName", "project.name", "project.packageName", "generatedWith.package",
    "generatedWith.version", "templateVersion", "packageManager", "runtime"
  ]) {
    const value = field.split(".").reduce((object, key) => object?.[key], manifest);
    requireField(typeof value === "string" && value.trim(), field);
  }
  const supported = listFeatureIds();
  requireField(Array.isArray(manifest.features) && manifest.features.every((id) => supported.includes(id)), "features");

  // The first schema-v1 generators omitted these sections entirely.
  const { ports = { ...defaultPorts }, database = { provider: defaultDatabase } } = manifest;
  requireField(isPort(ports?.frontend), "ports.frontend");
  requireField(isPort(ports?.backend), "ports.backend");
  getDatabaseProvider(database?.provider);
  return { ...manifest, ports, database };
}

export async function readProjectManifest(projectDir) {
  let manifest;
  try {
    manifest = JSON.parse(await readFile(path.join(projectDir, "mosskit.json"), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error("Missing mosskit.json. Run this command from the root of a MossKit app.");
    }
    if (error instanceof SyntaxError) throw new Error("Invalid mosskit.json: expected valid JSON.");
    throw error;
  }
  return validateManifest(manifest);
}

export async function writeProjectManifest(projectDir, manifest) {
  await writeFile(path.join(projectDir, "mosskit.json"), `${JSON.stringify(manifest, null, 2)}\n`);
}

export function enableManifestFeature(manifest, featureId) {
  return {
    ...manifest,
    generatedWith: { ...manifest.generatedWith, ...generator },
    features: normalizeFeatureIds([...manifest.features, featureId])
  };
}

export function createProjectManifest({
  appName, packageName, featureIds, frontendPort, backendPort, databaseProvider
}) {
  return validateManifest({
    schemaVersion: frameworkMetadata.manifestSchemaVersion,
    framework: { name: frameworkMetadata.name, displayName: frameworkMetadata.displayName },
    project: { name: appName, packageName },
    generatedWith: { ...generator },
    templateVersion: frameworkMetadata.templateVersion,
    packageManager: frameworkMetadata.packageManager,
    runtime: frameworkMetadata.runtime,
    ports: { frontend: frontendPort, backend: backendPort },
    database: { provider: databaseProvider },
    features: featureIds
  });
}
