#!/usr/bin/env node
import fs from "fs/promises";
import path from "path";
import { pathToFileURL } from "url";
import { getDataDir, REPO_ROOT } from "../server/utils/dataPaths.js";

const CONFLICT_FILE_PATTERN = /^(?:events|event-notes|event-types)(?:-.+| \(.+\))\.json$/i;

function getArgValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx === -1) return "";
  return args[idx + 1] || "";
}

function buildRunId(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    "-",
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join("");
}

export function isOneDriveConflictFile(fileName) {
  return CONFLICT_FILE_PATTERN.test(fileName);
}

export async function findOneDriveConflictFiles(repoDir = REPO_ROOT) {
  const entries = await fs.readdir(repoDir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && isOneDriveConflictFile(entry.name))
    .map((entry) => ({
      name: entry.name,
      sourcePath: path.join(repoDir, entry.name),
    }));
}

export async function cleanupOneDriveConflicts({
  repoDir = REPO_ROOT,
  dataDir = getDataDir(),
  apply = false,
  runId = buildRunId(),
} = {}) {
  const conflicts = await findOneDriveConflictFiles(repoDir);
  const destinationDir = path.join(dataDir, "onedrive-conflicts", runId);

  if (!apply || conflicts.length === 0) {
    return {
      applied: false,
      destinationDir,
      files: conflicts.map((conflict) => ({
        ...conflict,
        destinationPath: path.join(destinationDir, conflict.name),
      })),
    };
  }

  await fs.mkdir(destinationDir, { recursive: true });

  const moved = [];
  for (const conflict of conflicts) {
    const destinationPath = path.join(destinationDir, conflict.name);
    await fs.rename(conflict.sourcePath, destinationPath);
    moved.push({ ...conflict, destinationPath });
  }

  return { applied: true, destinationDir, files: moved };
}

function printResult(result) {
  if (result.files.length === 0) {
    console.log("No OneDrive conflict JSON files found.");
    return;
  }

  console.log(result.applied ? "Moved OneDrive conflict JSON files:" : "Dry run: would move OneDrive conflict JSON files:");
  result.files.forEach((file) => {
    console.log(`- ${file.sourcePath} -> ${file.destinationPath}`);
  });

  if (!result.applied) {
    console.log("Run again with --apply to move these files.");
  }
}

const isCli = process.argv[1]
  ? import.meta.url === pathToFileURL(process.argv[1]).href
  : false;

if (isCli) {
  const args = process.argv.slice(2);
  const repoDir = path.resolve(getArgValue(args, "--repo-dir") || REPO_ROOT);
  const dataDir = path.resolve(getArgValue(args, "--data-dir") || getDataDir());
  const apply = args.includes("--apply");

  try {
    const result = await cleanupOneDriveConflicts({ repoDir, dataDir, apply });
    printResult(result);
  } catch (error) {
    console.error(error?.message || "Cleanup failed");
    process.exitCode = 1;
  }
}
