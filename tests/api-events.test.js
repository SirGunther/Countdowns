import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs/promises";
import path from "path";
import os from "os";

let tmpDir;

const TYPE_WORK_ID = "type_work";
const TYPE_PERSONAL_ID = "type_personal";
const TYPE_OTHER_ID = "type_other";

function seedTypes() {
  return {
    types: [
      { id: TYPE_WORK_ID, name: "Work" },
      { id: TYPE_PERSONAL_ID, name: "Personal" },
      { id: TYPE_OTHER_ID, name: "Other" },
    ],
  };
}

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "countdown-test-"));
  process.env.DATA_DIR = tmpDir;
});

after(async () => {
  delete process.env.DATA_DIR;
  await fs.rm(tmpDir, { recursive: true, force: true });
});

beforeEach(async () => {
  await fs.writeFile(path.join(tmpDir, "events.json"), "[]");
  await fs.writeFile(path.join(tmpDir, "event-notes.json"), "[]");
  await fs.writeFile(
    path.join(tmpDir, "event-types.json"),
    JSON.stringify(seedTypes()),
  );
});

const loadApp = async () => {
  const { default: supertest } = await import("supertest");
  const { default: app } = await import("../server/app.js");
  return supertest(app);
};

describe("Events API", () => {
  it("GET /api/events returns empty array initially", async () => {
    const request = await loadApp();
    const res = await request.get("/api/events");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, []);
  });

  it("POST /api/events creates an event with stable type ID and resolved name", async () => {
    const request = await loadApp();
    const payload = { name: "Test Event", date: "2026-06-01", type: TYPE_WORK_ID };
    const res = await request.post("/api/events").send(payload);

    assert.equal(res.status, 201);
    assert.equal(res.body.name, "Test Event");
    assert.equal(res.body.date, "2026-06-01");
    assert.equal(res.body.type, TYPE_WORK_ID);
    assert.equal(res.body.typeName, "Work");
    assert.equal(res.body.typeResolved, true);
    assert.equal(res.body.archived, false);
    assert.ok(res.body.id);
  });

  it("POST /api/events accepts a legacy type name and maps it to type ID", async () => {
    const request = await loadApp();
    const res = await request
      .post("/api/events")
      .send({ name: "Legacy create", date: "2026-06-02", type: "Work" });

    assert.equal(res.status, 201);
    assert.equal(res.body.type, TYPE_WORK_ID);
    assert.equal(res.body.typeName, "Work");
  });

  it("POST /api/events returns 400 when fields are missing", async () => {
    const request = await loadApp();
    const res = await request.post("/api/events").send({ name: "Only name" });
    assert.equal(res.status, 400);
  });

  it("POST /api/events returns 400 for unknown type", async () => {
    const request = await loadApp();
    const res = await request
      .post("/api/events")
      .send({ name: "Bad type", date: "2026-06-01", type: "MissingType" });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /existing event type/i);
  });

  it("PATCH /api/events/:id updates an event", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/events")
      .send({ name: "Original", date: "2026-07-01", type: TYPE_WORK_ID });

    const id = create.body.id;
    const res = await request
      .patch(`/api/events/${id}`)
      .send({ name: "Updated", type: TYPE_PERSONAL_ID });

    assert.equal(res.status, 200);
    assert.equal(res.body.name, "Updated");
    assert.equal(res.body.date, "2026-07-01");
    assert.equal(res.body.type, TYPE_PERSONAL_ID);
    assert.equal(res.body.typeName, "Personal");
  });

  it("PATCH /api/events/:id returns 404 for missing event", async () => {
    const request = await loadApp();
    const res = await request
      .patch("/api/events/nonexistent")
      .send({ name: "X" });
    assert.equal(res.status, 404);
  });

  it("PATCH /api/events/:id returns 400 for unknown type", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/events")
      .send({ name: "Original", date: "2026-07-01", type: TYPE_WORK_ID });

    const res = await request
      .patch(`/api/events/${create.body.id}`)
      .send({ type: "UnknownType" });

    assert.equal(res.status, 400);
    assert.match(res.body.error, /existing event type/i);
  });

  it("DELETE /api/events/:id removes an event", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/events")
      .send({ name: "ToDelete", date: "2026-08-01", type: TYPE_WORK_ID });

    const id = create.body.id;
    const del = await request.delete(`/api/events/${id}`);
    assert.equal(del.status, 204);

    const list = await request.get("/api/events");
    assert.equal(list.body.length, 0);
  });

  it("DELETE /api/events/:id returns 404 for missing event", async () => {
    const request = await loadApp();
    const res = await request.delete("/api/events/nonexistent");
    assert.equal(res.status, 404);
  });

  it("GET /api/events returns events sorted by date", async () => {
    const request = await loadApp();
    await request
      .post("/api/events")
      .send({ name: "Later", date: "2026-12-01", type: TYPE_WORK_ID });
    await request
      .post("/api/events")
      .send({ name: "Sooner", date: "2026-01-01", type: TYPE_WORK_ID });

    const res = await request.get("/api/events");
    assert.equal(res.body[0].name, "Sooner");
    assert.equal(res.body[1].name, "Later");
    assert.equal(res.body[0].typeName, "Work");
  });

  it("POST /api/events stores cadence when provided", async () => {
    const request = await loadApp();
    const res = await request
      .post("/api/events")
      .send({
        name: "Weekly Sync",
        date: "2026-06-01",
        type: TYPE_WORK_ID,
        cadence: "weekly",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.cadence, "weekly");
  });

  it("POST /api/events defaults cadence to null when omitted", async () => {
    const request = await loadApp();
    const res = await request
      .post("/api/events")
      .send({ name: "One-off", date: "2026-06-01", type: TYPE_WORK_ID });

    assert.equal(res.status, 201);
    assert.equal(res.body.cadence, null);
  });

  it("PATCH /api/events/:id can update cadence", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/events")
      .send({ name: "Meeting", date: "2026-07-01", type: TYPE_WORK_ID });

    const id = create.body.id;
    const res = await request
      .patch(`/api/events/${id}`)
      .send({ cadence: "monthly" });

    assert.equal(res.status, 200);
    assert.equal(res.body.cadence, "monthly");
    assert.equal(res.body.name, "Meeting");
  });

  it("PATCH /api/events/:id can clear cadence", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/events")
      .send({
        name: "Recurring",
        date: "2026-07-01",
        type: TYPE_WORK_ID,
        cadence: "yearly",
      });

    const id = create.body.id;
    const res = await request
      .patch(`/api/events/${id}`)
      .send({ cadence: null });

    assert.equal(res.status, 200);
    assert.equal(res.body.cadence, null);
  });

  it("POST /api/events/batch/reschedule-by-cadence reschedules recurring and reports skipped", async () => {
    const request = await loadApp();
    const recurring = await request
      .post("/api/events")
      .send({
        name: "Recurring",
        date: "2020-01-01",
        type: TYPE_WORK_ID,
        cadence: "weekly",
      });
    const oneOff = await request
      .post("/api/events")
      .send({ name: "One-off", date: "2020-01-01", type: TYPE_WORK_ID });

    const res = await request
      .post("/api/events/batch/reschedule-by-cadence")
      .send({ ids: [recurring.body.id, oneOff.body.id] });

    assert.equal(res.status, 200);
    assert.equal(res.body.updatedCount, 1);
    assert.equal(res.body.skipped.length, 1);
    assert.equal(res.body.skipped[0].reason, "NO_CADENCE");

    const list = await request.get("/api/events");
    const updated = list.body.find((event) => event.id === recurring.body.id);
    assert.notEqual(updated.date, "2020-01-01");
  });

  it("POST /api/events/batch/reschedule-by-cadence returns 400 for invalid ids payload", async () => {
    const request = await loadApp();
    const res = await request
      .post("/api/events/batch/reschedule-by-cadence")
      .send({ ids: [] });

    assert.equal(res.status, 400);
    assert.match(res.body.error, /ids/i);
  });

  it("POST /api/events/batch/retag updates matching ids and reports not found IDs", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/events")
      .send({ name: "Tag me", date: "2026-09-01", type: TYPE_WORK_ID });

    const res = await request
      .post("/api/events/batch/retag")
      .send({ ids: [create.body.id, "missing-id"], type: TYPE_PERSONAL_ID });

    assert.equal(res.status, 200);
    assert.equal(res.body.updatedCount, 1);
    assert.deepEqual(res.body.notFoundIds, ["missing-id"]);
    assert.equal(res.body.type, TYPE_PERSONAL_ID);
    assert.equal(res.body.typeName, "Personal");

    const list = await request.get("/api/events");
    const updated = list.body.find((event) => event.id === create.body.id);
    assert.equal(updated.type, TYPE_PERSONAL_ID);
    assert.equal(updated.typeName, "Personal");
  });

  it("POST /api/events/batch/retag accepts legacy name references", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/events")
      .send({ name: "Tag by name", date: "2026-09-02", type: TYPE_WORK_ID });

    const res = await request
      .post("/api/events/batch/retag")
      .send({ ids: [create.body.id], type: "Personal" });

    assert.equal(res.status, 200);
    assert.equal(res.body.type, TYPE_PERSONAL_ID);
  });

  it("POST /api/events/batch/archive archives and unarchives selected events", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/events")
      .send({ name: "Archive me", date: "2026-10-01", type: TYPE_WORK_ID });

    const archive = await request
      .post("/api/events/batch/archive")
      .send({ ids: [create.body.id], archived: true });

    assert.equal(archive.status, 200);
    assert.equal(archive.body.updatedCount, 1);
    assert.equal(archive.body.archived, true);

    const unarchive = await request
      .post("/api/events/batch/archive")
      .send({ ids: [create.body.id], archived: false });

    assert.equal(unarchive.status, 200);
    assert.equal(unarchive.body.updatedCount, 1);
    assert.equal(unarchive.body.archived, false);
  });

  it("POST /api/events/batch/delete removes events and linked notes", async () => {
    const request = await loadApp();
    const keep = await request
      .post("/api/events")
      .send({ name: "Keep", date: "2026-11-01", type: TYPE_WORK_ID });
    const remove = await request
      .post("/api/events")
      .send({ name: "Remove", date: "2026-11-02", type: TYPE_WORK_ID });

    await request.post("/api/notes").send({ eventId: keep.body.id, text: "Keep note" });
    await request.post("/api/notes").send({ eventId: remove.body.id, text: "Remove note" });

    const res = await request
      .post("/api/events/batch/delete")
      .send({ ids: [remove.body.id, "missing-id"] });

    assert.equal(res.status, 200);
    assert.equal(res.body.deletedCount, 1);
    assert.deepEqual(res.body.notFoundIds, ["missing-id"]);
    assert.equal(res.body.deletedNotesCount, 1);

    const events = await request.get("/api/events");
    assert.equal(events.body.length, 1);
    assert.equal(events.body[0].id, keep.body.id);

    const removedNotes = await request.get(`/api/notes?eventId=${remove.body.id}`);
    assert.deepEqual(removedNotes.body, []);

    const keptNotes = await request.get(`/api/notes?eventId=${keep.body.id}`);
    assert.equal(keptNotes.body.length, 1);
  });

  it("GET /api/events resolves legacy stored type names in migrated responses", async () => {
    await fs.writeFile(
      path.join(tmpDir, "events.json"),
      JSON.stringify([
        {
          id: "evt-legacy",
          name: "Legacy Event",
          date: "2026-06-01",
          type: "Work",
          archived: false,
          cadence: null,
        },
      ]),
    );

    const request = await loadApp();
    const res = await request.get("/api/events");
    assert.equal(res.status, 200);
    assert.equal(res.body[0].type, TYPE_WORK_ID);
    assert.equal(res.body[0].typeName, "Work");
    assert.equal(res.body[0].typeResolved, true);
  });
});
