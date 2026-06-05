import fs from "fs/promises";
import path from "path";
import { nanoid } from "nanoid";
import {
  buildTypeIndexes,
  normalizeTypeName,
  normalizeTypeRecords,
  typeNameKey,
} from "./eventTypeModel.js";

const EVENT_TYPES_FILE = "event-types.json";
const EVENTS_FILE = "events.json";
const BACKUP_ROOT_DIR = "migration-backups";
const BACKUP_EVENT_TYPES_FILE = "01-event-types.pre-migration.json";
const BACKUP_EVENTS_FILE = "02-events.pre-migration.json";
const REPORT_FILE = "migration-report.json";
const RESTORE_DOC_FILE = "restore-instructions.txt";

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function buildMigrationRunId(date = new Date()) {
  const pad = (num) => String(num).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const mins = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  return `${year}${month}${day}-${hours}${mins}${seconds}`;
}

function collectDuplicateTypeNames(rawTypes) {
  const counts = new Map();
  const source = ensureArray(rawTypes);

  source.forEach((rawType) => {
    const candidate = typeof rawType === "string"
      ? rawType
      : rawType?.name ?? rawType?.displayName ?? "";
    const key = typeNameKey(candidate);
    if (!key) return;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });

  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([key, count]) => ({ key, count }));
}

function toFinalTypeRecords(rawTypes) {
  const normalizedLegacy = normalizeTypeRecords(rawTypes);
  const finalRecords = normalizedLegacy.map((type) => {
    if (type.id.startsWith("legacy_")) {
      return { ...type, id: nanoid() };
    }
    return { ...type };
  });

  return normalizeTypeRecords(finalRecords);
}

function buildMigrationIndexes(rawTypes) {
  const legacyRecords = normalizeTypeRecords(rawTypes);
  const finalRecords = toFinalTypeRecords(rawTypes);

  const legacyIndexes = buildTypeIndexes(legacyRecords);

  const legacyIdToFinalId = new Map();
  const legacyNameKeyToFinalId = new Map();

  for (const finalType of finalRecords) {
    const oldType = legacyIndexes.byNameKey.get(typeNameKey(finalType.name));
    if (!oldType) continue;

    legacyIdToFinalId.set(oldType.id, finalType.id);
    legacyNameKeyToFinalId.set(typeNameKey(oldType.name), finalType.id);
  }

  return {
    legacyRecords,
    finalRecords,
    legacyIdToFinalId,
    legacyNameKeyToFinalId,
  };
}

function mapEventTypeReference(typeValue, indexes) {
  const normalized = normalizeTypeName(typeValue);
  if (!normalized) return null;

  if (indexes.legacyIdToFinalId.has(normalized)) {
    return indexes.legacyIdToFinalId.get(normalized);
  }

  const key = typeNameKey(normalized);
  if (indexes.legacyNameKeyToFinalId.has(key)) {
    return indexes.legacyNameKeyToFinalId.get(key);
  }

  return null;
}

function validateMigratedData(events, finalTypeRecords) {
  const errors = [];
  const typeIds = new Set(finalTypeRecords.map((type) => type.id));

  events.forEach((event, idx) => {
    if (!typeIds.has(event.type)) {
      errors.push({
        index: idx,
        eventId: event.id,
        reason: "TYPE_ID_NOT_FOUND",
        typeValue: event.type,
      });
    }
  });

  return errors;
}

async function readJsonWithRaw(filePath) {
  const raw = await fs.readFile(filePath, "utf8");
  return { raw, data: JSON.parse(raw) };
}

async function writeJsonAtomic(filePath, payload) {
  const tmpPath = `${filePath}.tmp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  await fs.writeFile(tmpPath, `${JSON.stringify(payload, null, 2)}\n`);
  await fs.rename(tmpPath, filePath);
}

function buildRestoreInstructions({ dataDir, backupDir }) {
  return [
    "Rollback commands:",
    `1) node scripts/migrate-event-type-ids.js rollback --data-dir "${dataDir}" --backup-dir "${backupDir}"`,
    "",
    "Manual restore files:",
    `- Copy "${path.join(backupDir, BACKUP_EVENT_TYPES_FILE)}" to "${path.join(dataDir, EVENT_TYPES_FILE)}"`,
    `- Copy "${path.join(backupDir, BACKUP_EVENTS_FILE)}" to "${path.join(dataDir, EVENTS_FILE)}"`,
  ].join("\n");
}

export async function restoreTypeIdBackup({ dataDir, backupDir }) {
  const targetEventTypesPath = path.join(dataDir, EVENT_TYPES_FILE);
  const targetEventsPath = path.join(dataDir, EVENTS_FILE);

  const backupEventTypesPath = path.join(backupDir, BACKUP_EVENT_TYPES_FILE);
  const backupEventsPath = path.join(backupDir, BACKUP_EVENTS_FILE);

  await fs.copyFile(backupEventTypesPath, targetEventTypesPath);
  await fs.copyFile(backupEventsPath, targetEventsPath);
}

export async function runTypeIdMigration({
  dataDir,
  runId = buildMigrationRunId(),
  fallbackToOther = false,
} = {}) {
  if (!dataDir) {
    throw new Error("dataDir is required");
  }

  const eventTypesPath = path.join(dataDir, EVENT_TYPES_FILE);
  const eventsPath = path.join(dataDir, EVENTS_FILE);

  const { raw: rawEventTypesText, data: rawEventTypesData } =
    await readJsonWithRaw(eventTypesPath);
  const { raw: rawEventsText, data: rawEventsData } = await readJsonWithRaw(eventsPath);

  const backupRootDir = path.join(dataDir, BACKUP_ROOT_DIR);
  await fs.mkdir(backupRootDir, { recursive: true });

  const backupDir = path.join(
    backupRootDir,
    `event-type-id-migration-${runId}`
  );
  await fs.mkdir(backupDir, { recursive: false });
  const backupEventTypesPath = path.join(backupDir, BACKUP_EVENT_TYPES_FILE);
  const backupEventsPath = path.join(backupDir, BACKUP_EVENTS_FILE);
  const reportPath = path.join(backupDir, REPORT_FILE);
  const restoreDocPath = path.join(backupDir, RESTORE_DOC_FILE);

  await fs.writeFile(backupEventTypesPath, rawEventTypesText);
  await fs.writeFile(backupEventsPath, rawEventsText);
  await fs.writeFile(
    restoreDocPath,
    buildRestoreInstructions({ dataDir, backupDir }),
  );

  const duplicateTypeNames = collectDuplicateTypeNames(rawEventTypesData?.types);
  const indexes = buildMigrationIndexes(rawEventTypesData?.types ?? []);
  const migratedEvents = ensureArray(rawEventsData).map((event) => deepClone(event));

  const mismatches = [];
  const finalOtherType = indexes.finalRecords.find(
    (type) => typeNameKey(type.name) === "other"
  );

  migratedEvents.forEach((event) => {
    const matchedTypeId = mapEventTypeReference(event.type, indexes);
    if (matchedTypeId) {
      event.type = matchedTypeId;
      return;
    }

    const mismatch = {
      eventId: event.id ?? null,
      eventName: event.name ?? null,
      typeValue: event.type ?? null,
      reason: normalizeTypeName(event.type) ? "TYPE_NOT_FOUND" : "TYPE_BLANK",
    };

    if (fallbackToOther && finalOtherType?.id) {
      event.type = finalOtherType.id;
      mismatch.fallbackTypeId = finalOtherType.id;
      mismatch.fallbackTypeName = finalOtherType.name;
      mismatch.reason = `${mismatch.reason}_FALLBACK_TO_OTHER`;
    } else {
      mismatches.push(mismatch);
    }
  });

  const validationErrors = validateMigratedData(
    migratedEvents,
    indexes.finalRecords
  );

  const report = {
    runId,
    createdAt: new Date().toISOString(),
    dataDir,
    backupDir,
    source: {
      eventTypesPath,
      eventsPath,
    },
    summary: {
      originalTypeCount: ensureArray(rawEventTypesData?.types).length,
      migratedTypeCount: indexes.finalRecords.length,
      originalEventCount: ensureArray(rawEventsData).length,
      migratedEventCount: migratedEvents.length,
      duplicateTypeNamesCount: duplicateTypeNames.length,
      mismatchCount: mismatches.length,
      validationErrorCount: validationErrors.length,
    },
    duplicateTypeNames,
    mismatches,
    validationErrors,
  };

  await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);

  if (mismatches.length && !fallbackToOther) {
    return {
      status: "blocked",
      runId,
      backupDir,
      reportPath,
      mismatches,
      validationErrors,
      duplicateTypeNames,
    };
  }

  if (validationErrors.length) {
    return {
      status: "blocked",
      runId,
      backupDir,
      reportPath,
      mismatches,
      validationErrors,
      duplicateTypeNames,
    };
  }

  try {
    await writeJsonAtomic(eventTypesPath, { types: indexes.finalRecords });
    await writeJsonAtomic(eventsPath, migratedEvents);
  } catch (error) {
    await restoreTypeIdBackup({ dataDir, backupDir });
    throw error;
  }

  return {
    status: "migrated",
    runId,
    backupDir,
    reportPath,
    mismatches,
    validationErrors,
    duplicateTypeNames,
    migratedTypeCount: indexes.finalRecords.length,
    migratedEventCount: migratedEvents.length,
  };
}
