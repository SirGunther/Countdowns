import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs/promises";
import path from "path";
import os from "os";
import {
  restoreTypeIdBackup,
  runTypeIdMigration,
} from "../server/utils/typeIdMigration.js";

let tmpDir;

const eventTypesPath = () => path.join(tmpDir, "event-types.json");
const eventsPath = () => path.join(tmpDir, "events.json");

const baseTypes = {
  types: ["Work", "Personal", "Other"],
};

const baseEvents = [
  {
    id: "evt-1",
    name: "Standup",
    date: "2026-06-01",
    type: "Work",
    archived: false,
    cadence: null,
  },
  {
    id: "evt-2",
    name: "Family Dinner",
    date: "2026-06-02",
    type: "Personal",
    archived: false,
    cadence: null,
  },
];

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "countdown-migrate-"));
});

after(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

beforeEach(async () => {
  await fs.writeFile(eventTypesPath(), `${JSON.stringify(baseTypes, null, 2)}\n`);
  await fs.writeFile(eventsPath(), `${JSON.stringify(baseEvents, null, 2)}\n`);
  await fs.writeFile(path.join(tmpDir, "event-notes.json"), "[]");
  await fs.rm(path.join(tmpDir, "migration-backups"), { recursive: true, force: true });
});

describe("Type ID migration", () => {
  it("migrates type names to stable IDs and creates backups before writing", async () => {
    const beforeTypesRaw = await fs.readFile(eventTypesPath(), "utf8");
    const beforeEventsRaw = await fs.readFile(eventsPath(), "utf8");

    const result = await runTypeIdMigration({
      dataDir: tmpDir,
      runId: "run-success",
    });

    assert.equal(result.status, "migrated");
    assert.equal(result.mismatches.length, 0);

    const backupTypesRaw = await fs.readFile(
      path.join(result.backupDir, "01-event-types.pre-migration.json"),
      "utf8",
    );
    const backupEventsRaw = await fs.readFile(
      path.join(result.backupDir, "02-events.pre-migration.json"),
      "utf8",
    );
    assert.equal(backupTypesRaw, beforeTypesRaw);
    assert.equal(backupEventsRaw, beforeEventsRaw);

    const migratedTypes = JSON.parse(await fs.readFile(eventTypesPath(), "utf8")).types;
    const migratedEvents = JSON.parse(await fs.readFile(eventsPath(), "utf8"));

    assert.ok(migratedTypes.every((type) => type.id && type.name));
    assert.ok(migratedTypes.every((type) => !type.id.startsWith("legacy_")));

    const sortedNames = [...migratedTypes]
      .map((type) => type.name)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    assert.deepEqual(
      migratedTypes.map((type) => type.name),
      sortedNames,
    );

    const validTypeIds = new Set(migratedTypes.map((type) => type.id));
    migratedEvents.forEach((event) => {
      assert.ok(validTypeIds.has(event.type));
    });

    assert.equal(migratedEvents[0].id, baseEvents[0].id);
    assert.equal(migratedEvents[0].name, baseEvents[0].name);
    assert.equal(migratedEvents[0].date, baseEvents[0].date);
  });

  it("blocks migration and reports mismatches when unknown event types are found", async () => {
    const originalEventsRaw = await fs.readFile(eventsPath(), "utf8");
    const withMismatch = [...baseEvents, {
      id: "evt-3",
      name: "Unknown",
      date: "2026-06-03",
      type: "NoSuchType",
      archived: false,
      cadence: null,
    }];
    await fs.writeFile(eventsPath(), `${JSON.stringify(withMismatch, null, 2)}\n`);

    const result = await runTypeIdMigration({
      dataDir: tmpDir,
      runId: "run-mismatch",
    });

    assert.equal(result.status, "blocked");
    assert.equal(result.mismatches.length, 1);
    assert.equal(result.mismatches[0].eventId, "evt-3");

    const eventsAfterRaw = await fs.readFile(eventsPath(), "utf8");
    assert.equal(eventsAfterRaw, `${JSON.stringify(withMismatch, null, 2)}\n`);
    assert.notEqual(eventsAfterRaw, originalEventsRaw);
    await fs.access(result.reportPath);
  });

  it("can rollback by restoring backup files", async () => {
    const originalTypesRaw = await fs.readFile(eventTypesPath(), "utf8");
    const originalEventsRaw = await fs.readFile(eventsPath(), "utf8");

    const migration = await runTypeIdMigration({
      dataDir: tmpDir,
      runId: "run-rollback",
    });
    assert.equal(migration.status, "migrated");

    await restoreTypeIdBackup({
      dataDir: tmpDir,
      backupDir: migration.backupDir,
    });

    const restoredTypesRaw = await fs.readFile(eventTypesPath(), "utf8");
    const restoredEventsRaw = await fs.readFile(eventsPath(), "utf8");
    assert.equal(restoredTypesRaw, originalTypesRaw);
    assert.equal(restoredEventsRaw, originalEventsRaw);
  });

  it("does not overwrite an existing backup directory for the same run ID", async () => {
    const existingBackupDir = path.join(
      tmpDir,
      "migration-backups",
      "event-type-id-migration-run-existing",
    );
    await fs.mkdir(existingBackupDir, { recursive: true });

    await assert.rejects(
      () =>
        runTypeIdMigration({
          dataDir: tmpDir,
          runId: "run-existing",
        }),
      /EEXIST/i,
    );
  });
});
