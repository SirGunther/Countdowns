import { Router } from "express";
import {
  readData,
  readEventTypes,
  writeEventTypes,
} from "./utils/dataHelpers.js";
import {
  RESERVED_TYPE_NAME,
  buildTypeIndexes,
  isReservedTypeName,
  normalizeTypeName,
  normalizeTypeRecords,
  resolveTypeId,
  typeNameKey,
  validateTypeNameInput,
} from "./utils/eventTypeModel.js";

const router = Router();

async function readTypeRecords() {
  const data = await readEventTypes();
  return normalizeTypeRecords(data?.types ?? []);
}

async function writeTypeRecords(typeRecords) {
  await writeEventTypes({ types: normalizeTypeRecords(typeRecords) });
}

function findTypeByIdOrName(typeReference, indexes) {
  const resolvedId = resolveTypeId(typeReference, indexes);
  return resolvedId ? indexes.byId.get(resolvedId) ?? null : null;
}

async function countEventsUsingType(typeId, indexes) {
  const events = await readData();
  let count = 0;

  for (const event of events) {
    const resolvedId = resolveTypeId(event?.type, indexes);
    if (resolvedId === typeId) count += 1;
  }

  return count;
}

router.get("/", async (_req, res) => {
  res.json(await readTypeRecords());
});

router.post("/", async (req, res) => {
  const { value: name, error } = validateTypeNameInput(req.body?.name);
  if (error) return res.status(400).json({ error });

  if (isReservedTypeName(name)) {
    return res.status(400).json({ error: `"${RESERVED_TYPE_NAME}" is reserved` });
  }

  const typeRecords = await readTypeRecords();
  const indexes = buildTypeIndexes(typeRecords);
  if (indexes.byNameKey.has(typeNameKey(name))) {
    return res.status(409).json({ error: "Type already exists" });
  }

  const normalized = normalizeTypeRecords([...typeRecords, { name }]);
  await writeTypeRecords(normalized);
  res.status(201).json(normalized);
});

router.patch("/:typeId", async (req, res) => {
  const rawTypeId = normalizeTypeName(decodeURIComponent(req.params.typeId));
  if (!rawTypeId) return res.status(400).json({ error: "Type ID is required" });

  const { value: nextName, error } = validateTypeNameInput(req.body?.name);
  if (error) return res.status(400).json({ error });

  if (isReservedTypeName(nextName)) {
    return res.status(400).json({ error: `"${RESERVED_TYPE_NAME}" is reserved` });
  }

  const typeRecords = await readTypeRecords();
  const indexes = buildTypeIndexes(typeRecords);
  const target = findTypeByIdOrName(rawTypeId, indexes);

  if (!target) return res.status(404).json({ error: "Not found" });
  if (isReservedTypeName(target.name)) {
    return res.status(400).json({ error: `"${RESERVED_TYPE_NAME}" cannot be renamed` });
  }

  const nextNameKey = typeNameKey(nextName);
  const existing = indexes.byNameKey.get(nextNameKey);
  if (existing && existing.id !== target.id) {
    return res.status(409).json({ error: "Type already exists" });
  }

  const renamed = normalizeTypeRecords(
    typeRecords.map((record) =>
      record.id === target.id ? { ...record, name: nextName } : record
    )
  );

  await writeTypeRecords(renamed);
  res.json(renamed);
});

router.delete("/:typeId", async (req, res) => {
  const rawTypeId = normalizeTypeName(decodeURIComponent(req.params.typeId));
  if (!rawTypeId) return res.status(400).json({ error: "Type ID is required" });

  const typeRecords = await readTypeRecords();
  const indexes = buildTypeIndexes(typeRecords);
  const target = findTypeByIdOrName(rawTypeId, indexes);

  if (!target) return res.status(404).json({ error: "Not found" });
  if (isReservedTypeName(target.name)) {
    return res.status(400).json({ error: `"${RESERVED_TYPE_NAME}" cannot be deleted` });
  }

  const inUseCount = await countEventsUsingType(target.id, indexes);
  if (inUseCount > 0) {
    return res.status(409).json({
      error: `Type is still in use by ${inUseCount} event${inUseCount === 1 ? "" : "s"}`,
    });
  }

  const filtered = normalizeTypeRecords(
    typeRecords.filter((record) => record.id !== target.id)
  );
  await writeTypeRecords(filtered);
  res.json(filtered);
});

export default router;
