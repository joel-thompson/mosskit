import { stat } from "node:fs/promises";
import path from "node:path";

async function fileInfo(file) {
  try {
    return await stat(file);
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}

export async function pathExists(file) {
  return Boolean(await fileInfo(file));
}

const packaged = path.resolve(import.meta.dirname, "../templates");
const root = await pathExists(packaged)
  ? packaged
  : path.resolve(import.meta.dirname, "../../../templates");

export async function templateDirectory(...parts) {
  const directory = path.join(root, ...parts);
  const info = await fileInfo(directory);
  if (!info?.isDirectory()) {
    throw new Error(`Missing template directory: ${parts.join("/")}`);
  }
  return directory;
}
