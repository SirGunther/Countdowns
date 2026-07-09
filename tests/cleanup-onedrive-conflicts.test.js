import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs/promises";
import path from "path";
import os from "os";
import {
  cleanupOneDriveConflicts,
  isOneDriveConflictFile,
} from "../scripts/cleanup-onedrive-conflicts.js";

let tmpDir;
let repoDir;
let dataDir;

describe("OneDrive conflict cleanup", () => {
  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "countdown-conflicts-"));
    repoDir = path.join(tmpDir, "repo");
    dataDir = path.join(repoDir, "data");
    await fs.mkdir(repoDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("recognizes machine-specific runtime JSON conflict files", () => {
    assert.equal(isOneDriveConflictFile("events-PDLP-D362HS3.json"), true);
    assert.equal(isOneDriveConflictFile("event-notes-PDLP-D362HS3.json"), true);
    assert.equal(isOneDriveConflictFile("event-types (conflicted copy).json"), true);
    assert.equal(isOneDriveConflictFile("events.json"), false);
    assert.equal(isOneDriveConflictFile("package.json"), false);
  });

  it("dry-runs without moving conflict files", async () => {
    const conflictPath = path.join(repoDir, "events-PDLP-D362HS3.json");
    await fs.writeFile(conflictPath, "[]");
    await fs.writeFile(path.join(repoDir, "events.json"), "[]");

    const result = await cleanupOneDriveConflicts({
      repoDir,
      dataDir,
      apply: false,
      runId: "test-run",
    });

    assert.equal(result.applied, false);
    assert.equal(result.files.length, 1);
    await fs.access(conflictPath);
    await assert.rejects(
      () => fs.access(path.join(dataDir, "onedrive-conflicts", "test-run")),
      /ENOENT/,
    );
  });

  it("moves conflict files into ignored data conflict storage when applied", async () => {
    const conflictPath = path.join(repoDir, "events-PDLP-D362HS3.json");
    const normalPath = path.join(repoDir, "events.json");
    await fs.writeFile(conflictPath, JSON.stringify([{ id: "conflict" }]));
    await fs.writeFile(normalPath, "[]");

    const result = await cleanupOneDriveConflicts({
      repoDir,
      dataDir,
      apply: true,
      runId: "test-run",
    });

    const movedPath = path.join(
      dataDir,
      "onedrive-conflicts",
      "test-run",
      "events-PDLP-D362HS3.json",
    );
    assert.equal(result.applied, true);
    assert.equal(result.files.length, 1);
    await fs.access(movedPath);
    await fs.access(normalPath);
    await assert.rejects(() => fs.access(conflictPath), /ENOENT/);
  });
});
