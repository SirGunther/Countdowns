// /server/utils/helpers.js
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Allow override via env var for isolated testing
const basePath = process.env.DATA_DIR || path.join(__dirname, "..", "..");

const eventsPath = path.join(basePath, "events.json");
const notesPath = path.join(basePath, "event-notes.json");
const eventTypesPath = path.join(basePath, "event-types.json");

// EVENTS
export const readData = async () =>
  JSON.parse(await fs.readFile(eventsPath, "utf8"));

export const writeData = async (data) =>
  fs.writeFile(eventsPath, JSON.stringify(data, null, 2));

export const readNotes = async () =>
  JSON.parse(await fs.readFile(notesPath, "utf8").catch(() => "[]"));

export const writeNotes = async (data) =>
  fs.writeFile(notesPath, JSON.stringify(data, null, 2));

// EVENT TYPES
export const readEventTypes = async () =>
  JSON.parse(
    await fs
      .readFile(eventTypesPath, "utf8")
      .catch(() => JSON.stringify({ types: [] }))
  );

export const writeEventTypes = async (data) =>
  fs.writeFile(eventTypesPath, JSON.stringify(data, null, 2));