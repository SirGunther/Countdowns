import { nanoid } from "nanoid";

export const RESERVED_TYPE_NAME = "Other";
export const MAX_TYPE_NAME_LENGTH = 60;

export const normalizeTypeName = (value) =>
  typeof value === "string" ? value.trim() : "";

export const typeNameKey = (value) =>
  normalizeTypeName(value)
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "");

export const isReservedTypeName = (value) =>
  typeNameKey(value) === typeNameKey(RESERVED_TYPE_NAME);

export const sortTypeRecords = (types) =>
  [...types].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );

function buildLegacyTypeId(name) {
  let hash = 2166136261;
  const source = typeNameKey(name);

  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const token = (hash >>> 0).toString(36).padStart(8, "0");
  return `legacy_${token}`;
}

function normalizeTypeRecord(rawType) {
  if (typeof rawType === "string") {
    const name = normalizeTypeName(rawType);
    if (!name) return null;
    return { id: buildLegacyTypeId(name), name };
  }

  if (!rawType || typeof rawType !== "object") return null;

  const name = normalizeTypeName(rawType.name ?? rawType.displayName);
  if (!name) return null;

  const id = normalizeTypeName(rawType.id) || buildLegacyTypeId(name);
  return { id, name };
}

export function normalizeTypeRecords(rawTypes = [], { ensureReserved = true } = {}) {
  const source = Array.isArray(rawTypes) ? rawTypes : [];
  const records = [];
  const seenNameKeys = new Set();
  const seenIds = new Set();
  let reservedRecord = null;

  for (const rawType of source) {
    const record = normalizeTypeRecord(rawType);
    if (!record) continue;

    const nameKey = typeNameKey(record.name);
    if (!nameKey || seenNameKeys.has(nameKey)) continue;

    let recordId = record.id;
    while (seenIds.has(recordId)) {
      recordId = nanoid();
    }

    const nextRecord = { id: recordId, name: record.name };
    seenNameKeys.add(nameKey);
    seenIds.add(nextRecord.id);

    if (isReservedTypeName(nextRecord.name)) {
      reservedRecord = { ...nextRecord, name: RESERVED_TYPE_NAME };
      continue;
    }

    records.push(nextRecord);
  }

  if (ensureReserved) {
    if (!reservedRecord) {
      let reservedId = nanoid();
      while (seenIds.has(reservedId)) {
        reservedId = nanoid();
      }
      reservedRecord = { id: reservedId, name: RESERVED_TYPE_NAME };
    }
    records.push(reservedRecord);
  } else if (reservedRecord) {
    records.push(reservedRecord);
  }

  return sortTypeRecords(records);
}

export function buildTypeIndexes(typeRecords) {
  const byId = new Map();
  const byNameKey = new Map();

  for (const record of typeRecords) {
    byId.set(record.id, record);
    byNameKey.set(typeNameKey(record.name), record);
  }

  return { byId, byNameKey };
}

export function resolveTypeId(typeReference, indexes) {
  const raw = normalizeTypeName(typeReference);
  if (!raw) return null;

  if (indexes.byId.has(raw)) {
    return raw;
  }

  return indexes.byNameKey.get(typeNameKey(raw))?.id ?? null;
}

export function getTypeRecord(typeReference, indexes) {
  const typeId = resolveTypeId(typeReference, indexes);
  return typeId ? indexes.byId.get(typeId) ?? null : null;
}

export function validateTypeNameInput(name) {
  const normalized = normalizeTypeName(name);

  if (!normalized) {
    return { error: "Type name is required" };
  }

  if (normalized.length > MAX_TYPE_NAME_LENGTH) {
    return {
      error: `Type name must be ${MAX_TYPE_NAME_LENGTH} characters or fewer`,
    };
  }

  return { value: normalized };
}
