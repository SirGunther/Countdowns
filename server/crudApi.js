import { Router } from "express";
import { nanoid } from "nanoid";
import {
  readData,
  readEventTypes,
  readNotes,
  writeData,
  writeNotes,
} from "./utils/dataHelpers.js";
import {
  buildTypeIndexes,
  getTypeRecord,
  normalizeTypeName,
  normalizeTypeRecords,
  resolveTypeId,
  typeNameKey,
} from "./utils/eventTypeModel.js";

const router = Router();

const VALID_CADENCES = new Set([
  "weekly",
  "biweekly",
  "monthly",
  "quarterly",
  "6months",
  "yearly",
]);

function parseIdList(ids) {
  if (!Array.isArray(ids)) return null;
  const cleaned = [...new Set(ids.filter((id) => typeof id === "string" && id.trim()))];
  return cleaned.length ? cleaned : null;
}

function toLocalDate(dateStr) {
  if (typeof dateStr !== "string") return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function addCadenceStep(date, cadence) {
  const next = new Date(date);
  switch (cadence) {
    case "weekly":
      next.setDate(next.getDate() + 7);
      return next;
    case "biweekly":
      next.setDate(next.getDate() + 14);
      return next;
    case "monthly":
      next.setMonth(next.getMonth() + 1);
      return next;
    case "quarterly":
      next.setMonth(next.getMonth() + 3);
      return next;
    case "6months":
      next.setMonth(next.getMonth() + 6);
      return next;
    case "yearly":
      next.setFullYear(next.getFullYear() + 1);
      return next;
    default:
      return null;
  }
}

function getNextDateByCadence(dateIso, cadence) {
  if (!VALID_CADENCES.has(cadence)) return null;

  const start = toLocalDate(dateIso);
  if (!start || Number.isNaN(start.getTime())) return null;

  let next = addCadenceStep(start, cadence);
  if (!next) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let guard = 0;
  while (next <= today && guard < 5000) {
    next = addCadenceStep(next, cadence);
    if (!next) return null;
    guard += 1;
  }

  return next.toISOString().slice(0, 10);
}

function buildEventIndex(events) {
  const index = new Map();
  events.forEach((event, idx) => index.set(event.id, idx));
  return index;
}

async function readTypeIndexes() {
  const typeData = await readEventTypes();
  const typeRecords = normalizeTypeRecords(typeData?.types ?? []);
  return { typeRecords, indexes: buildTypeIndexes(typeRecords) };
}

function hydrateEventForResponse(event, indexes) {
  const resolvedType = getTypeRecord(event.type, indexes);

  if (resolvedType) {
    return {
      ...event,
      type: resolvedType.id,
      typeName: resolvedType.name,
      typeResolved: true,
    };
  }

  const legacyType = normalizeTypeName(event.type);
  return {
    ...event,
    type: legacyType,
    typeName: legacyType || "Unknown",
    typeResolved: false,
  };
}

function resolveTypeForWrite(typeReference, indexes, { currentStoredType = "" } = {}) {
  const resolvedTypeId = resolveTypeId(typeReference, indexes);
  if (resolvedTypeId) return { typeId: resolvedTypeId };

  const incomingType = normalizeTypeName(typeReference);
  const currentType = normalizeTypeName(currentStoredType);

  if (incomingType && currentType && typeNameKey(incomingType) === typeNameKey(currentType)) {
    return { typeId: currentStoredType };
  }

  return { error: "Unknown event type" };
}

// READ
router.get("/", async (_req, res) => {
  const events = await readData();
  const { indexes } = await readTypeIndexes();

  events.sort((a, b) => new Date(a.date) - new Date(b.date));
  res.json(events.map((event) => hydrateEventForResponse(event, indexes)));
});

// CREATE
router.post("/", async (req, res) => {
  const { name, date, type, cadence } = req.body;
  if (!name || !date || !type) return res.status(400).send("Missing fields");

  const { indexes } = await readTypeIndexes();
  const { typeId, error } = resolveTypeForWrite(type, indexes);
  if (error || !typeId) {
    return res.status(400).json({ error: "type must reference an existing event type" });
  }

  const events = await readData();
  const newEvent = {
    id: nanoid(),
    name,
    date,
    type: typeId,
    cadence: cadence || null,
    archived: false,
  };
  events.push(newEvent);
  await writeData(events);
  res.status(201).json(hydrateEventForResponse(newEvent, indexes));
});

// BATCH: reschedule by cadence
router.post("/batch/reschedule-by-cadence", async (req, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    return res.status(400).json({ error: "ids must be a non-empty array of event IDs" });
  }

  const events = await readData();
  const index = buildEventIndex(events);

  const updatedIds = [];
  const skipped = [];
  const notFoundIds = [];

  ids.forEach((id) => {
    const eventIdx = index.get(id);
    if (eventIdx === undefined) {
      notFoundIds.push(id);
      return;
    }

    const event = events[eventIdx];
    if (!event.cadence) {
      skipped.push({ id: event.id, name: event.name, reason: "NO_CADENCE" });
      return;
    }

    const nextDate = getNextDateByCadence(event.date, event.cadence);
    if (!nextDate) {
      skipped.push({ id: event.id, name: event.name, reason: "INVALID_CADENCE" });
      return;
    }

    event.date = nextDate;
    updatedIds.push(event.id);
  });

  if (updatedIds.length) {
    await writeData(events);
  }

  res.json({
    requestedCount: ids.length,
    updatedCount: updatedIds.length,
    updatedIds,
    skipped,
    notFoundIds,
  });
});

// BATCH: retag
router.post("/batch/retag", async (req, res) => {
  const ids = parseIdList(req.body?.ids);
  const typeReference =
    typeof req.body?.type === "string" ? req.body.type.trim() : "";

  if (!ids) {
    return res.status(400).json({ error: "ids must be a non-empty array of event IDs" });
  }
  if (!typeReference) {
    return res.status(400).json({ error: "type is required" });
  }

  const { indexes } = await readTypeIndexes();
  const typeRecord = getTypeRecord(typeReference, indexes);
  if (!typeRecord) {
    return res.status(400).json({ error: "type must reference an existing event type" });
  }

  const events = await readData();
  const index = buildEventIndex(events);

  const updatedIds = [];
  const notFoundIds = [];

  ids.forEach((id) => {
    const eventIdx = index.get(id);
    if (eventIdx === undefined) {
      notFoundIds.push(id);
      return;
    }

    events[eventIdx].type = typeRecord.id;
    updatedIds.push(id);
  });

  if (updatedIds.length) {
    await writeData(events);
  }

  res.json({
    requestedCount: ids.length,
    updatedCount: updatedIds.length,
    updatedIds,
    notFoundIds,
    type: typeRecord.id,
    typeName: typeRecord.name,
  });
});

// BATCH: archive / unarchive
router.post("/batch/archive", async (req, res) => {
  const ids = parseIdList(req.body?.ids);
  const archived = req.body?.archived === undefined ? true : req.body.archived;

  if (!ids) {
    return res.status(400).json({ error: "ids must be a non-empty array of event IDs" });
  }
  if (typeof archived !== "boolean") {
    return res.status(400).json({ error: "archived must be a boolean" });
  }

  const events = await readData();
  const index = buildEventIndex(events);

  const updatedIds = [];
  const notFoundIds = [];

  ids.forEach((id) => {
    const eventIdx = index.get(id);
    if (eventIdx === undefined) {
      notFoundIds.push(id);
      return;
    }

    events[eventIdx].archived = archived;
    updatedIds.push(id);
  });

  if (updatedIds.length) {
    await writeData(events);
  }

  res.json({
    requestedCount: ids.length,
    updatedCount: updatedIds.length,
    updatedIds,
    notFoundIds,
    archived,
  });
});

// BATCH: delete events (and event-linked notes)
router.post("/batch/delete", async (req, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    return res.status(400).json({ error: "ids must be a non-empty array of event IDs" });
  }

  const events = await readData();
  const idSet = new Set(events.map((event) => event.id));

  const deletedIds = [];
  const notFoundIds = [];

  ids.forEach((id) => {
    if (idSet.has(id)) {
      deletedIds.push(id);
    } else {
      notFoundIds.push(id);
    }
  });

  let deletedNotesCount = 0;

  if (deletedIds.length) {
    const deletedIdSet = new Set(deletedIds);
    const filteredEvents = events.filter((event) => !deletedIdSet.has(event.id));
    await writeData(filteredEvents);

    const notes = await readNotes();
    const filteredNotes = notes.filter((note) => !deletedIdSet.has(note.eventId));
    deletedNotesCount = notes.length - filteredNotes.length;
    if (deletedNotesCount > 0) {
      await writeNotes(filteredNotes);
    }
  }

  res.json({
    requestedCount: ids.length,
    deletedCount: deletedIds.length,
    deletedIds,
    notFoundIds,
    deletedNotesCount,
  });
});

// REPLACE
router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { name, date, type, cadence, archived } = req.body;
  if (!name || !date || !type) return res.status(400).send("Missing fields");

  const events = await readData();
  const idx = events.findIndex((event) => event.id === id);
  if (idx === -1) return res.status(404).send("Not found");

  const { indexes } = await readTypeIndexes();
  const { typeId, error } = resolveTypeForWrite(type, indexes, {
    currentStoredType: events[idx].type,
  });

  if (error || !typeId) {
    return res.status(400).json({ error: "type must reference an existing event type" });
  }

  events[idx] = {
    ...events[idx],
    name,
    date,
    type: typeId,
    cadence: cadence ?? events[idx].cadence ?? null,
    archived: typeof archived === "boolean" ? archived : !!events[idx].archived,
  };
  await writeData(events);
  res.json(hydrateEventForResponse(events[idx], indexes));
});

// UPDATE
router.patch("/:id", async (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  const events = await readData();
  const idx = events.findIndex((event) => event.id === id);
  if (idx === -1) return res.status(404).send("Not found");

  const { indexes } = await readTypeIndexes();
  const currentEvent = events[idx];
  const nextEvent = { ...currentEvent };

  if (Object.hasOwn(updates, "name")) nextEvent.name = updates.name;
  if (Object.hasOwn(updates, "date")) nextEvent.date = updates.date;
  if (Object.hasOwn(updates, "cadence")) nextEvent.cadence = updates.cadence;
  if (Object.hasOwn(updates, "archived")) nextEvent.archived = updates.archived;

  if (Object.hasOwn(updates, "type")) {
    const { typeId, error } = resolveTypeForWrite(updates.type, indexes, {
      currentStoredType: currentEvent.type,
    });
    if (error || !typeId) {
      return res.status(400).json({ error: "type must reference an existing event type" });
    }
    nextEvent.type = typeId;
  }

  events[idx] = nextEvent;
  await writeData(events);
  res.json(hydrateEventForResponse(nextEvent, indexes));
});

// DELETE
router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  const events = await readData();
  const filtered = events.filter((event) => event.id !== id);
  if (events.length === filtered.length) return res.status(404).send("Not found");
  await writeData(filtered);
  res.sendStatus(204);
});

export default router;
