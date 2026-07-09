import fs from "fs/promises";
import path from "path";
import { DATA_FILES, getDataDir, getDataFilePath } from "./dataPaths.js";

const emptyEvents = () => [];
const emptyNotes = () => [];
const emptyEventTypes = () => ({ types: [] });

async function readJsonFile(filePath, fallbackFactory) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return fallbackFactory();
    }
    throw error;
  }
}

async function writeJsonFile(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
}

// EVENTS
export const readData = async () =>
  readJsonFile(getDataFilePath(DATA_FILES.events), emptyEvents);

export const writeData = async (data) =>
  writeJsonFile(getDataFilePath(DATA_FILES.events), data);

export const readNotes = async () =>
  readJsonFile(getDataFilePath(DATA_FILES.notes), emptyNotes);

export const writeNotes = async (data) =>
  writeJsonFile(getDataFilePath(DATA_FILES.notes), data);

// EVENT TYPES
export const readEventTypes = async () =>
  readJsonFile(getDataFilePath(DATA_FILES.eventTypes), emptyEventTypes);

export const writeEventTypes = async (data) =>
  writeJsonFile(getDataFilePath(DATA_FILES.eventTypes), data);

export { getDataDir, getDataFilePath };
