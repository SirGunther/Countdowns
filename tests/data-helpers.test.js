import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs/promises";
import path from "path";
import os from "os";
import {
  readData,
  readEventTypes,
  readNotes,
  writeData,
  writeEventTypes,
  writeNotes,
} from "../server/utils/dataHelpers.js";
import { DEFAULT_DATA_DIR, getDataDir } from "../server/utils/dataPaths.js";

let previousDataDir;
let tmpDir;

describe("data helpers", () => {
  beforeEach(async () => {
    previousDataDir = process.env.DATA_DIR;
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "countdown-data-helpers-"));
    process.env.DATA_DIR = path.join(tmpDir, "data");
  });

  afterEach(async () => {
    if (previousDataDir === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = previousDataDir;
    }
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("defaults to the repo data directory when DATA_DIR is not set", () => {
    delete process.env.DATA_DIR;

    assert.equal(getDataDir(), DEFAULT_DATA_DIR);
    assert.equal(path.basename(getDataDir()), "data");
  });

  it("returns safe defaults when runtime data files are missing", async () => {
    assert.deepEqual(await readData(), []);
    assert.deepEqual(await readNotes(), []);
    assert.deepEqual(await readEventTypes(), { types: [] });
  });

  it("creates the data directory before writing runtime data files", async () => {
    await writeData([{ id: "evt-1" }]);
    await writeNotes([{ noteId: "note-1" }]);
    await writeEventTypes({ types: [{ id: "type_work", name: "Work" }] });

    assert.deepEqual(
      JSON.parse(await fs.readFile(path.join(process.env.DATA_DIR, "events.json"), "utf8")),
      [{ id: "evt-1" }],
    );
    assert.deepEqual(
      JSON.parse(await fs.readFile(path.join(process.env.DATA_DIR, "event-notes.json"), "utf8")),
      [{ noteId: "note-1" }],
    );
    assert.deepEqual(
      JSON.parse(await fs.readFile(path.join(process.env.DATA_DIR, "event-types.json"), "utf8")),
      { types: [{ id: "type_work", name: "Work" }] },
    );
  });
});
