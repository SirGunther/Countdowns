import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DATA_FILES = Object.freeze({
  events: "events.json",
  notes: "event-notes.json",
  eventTypes: "event-types.json",
});

export const REPO_ROOT = path.resolve(__dirname, "..", "..");
export const DEFAULT_DATA_DIR = path.join(REPO_ROOT, "data");

export function getDataDir(override = process.env.DATA_DIR) {
  return override ? path.resolve(override) : DEFAULT_DATA_DIR;
}

export function getDataFilePath(fileName, dataDir = getDataDir()) {
  return path.join(dataDir, fileName);
}
