import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs/promises";
import path from "path";
import os from "os";

let tmpDir;

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "countdown-notes-"));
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
    JSON.stringify({ types: ["Work", "Other"] }),
  );
});

const loadApp = async () => {
  const { default: supertest } = await import("supertest");
  const { default: app } = await import("../server/app.js");
  return supertest(app);
};

describe("Notes API", () => {
  it("GET /api/notes returns empty array initially", async () => {
    const request = await loadApp();
    const res = await request.get("/api/notes");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, []);
  });

  it("POST /api/notes creates a note", async () => {
    const request = await loadApp();
    const res = await request
      .post("/api/notes")
      .send({ eventId: "evt-1", text: "My first note" });

    assert.equal(res.status, 201);
    assert.equal(res.body.eventId, "evt-1");
    assert.equal(res.body.text, "My first note");
    assert.ok(res.body.noteId);
    assert.ok(res.body.createdAt);
  });

  it("POST /api/notes returns 400 when fields are missing", async () => {
    const request = await loadApp();
    const res = await request.post("/api/notes").send({ text: "No eventId" });
    assert.equal(res.status, 400);
  });

  it("GET /api/notes?eventId= filters by event", async () => {
    const request = await loadApp();
    await request.post("/api/notes").send({ eventId: "a", text: "A note" });
    await request.post("/api/notes").send({ eventId: "b", text: "B note" });

    const res = await request.get("/api/notes?eventId=a");
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].eventId, "a");
  });

  it("PUT /api/notes/:noteId updates the text", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/notes")
      .send({ eventId: "evt-1", text: "original" });

    const noteId = create.body.noteId;
    const res = await request
      .put(`/api/notes/${noteId}`)
      .send({ text: "updated" });

    assert.equal(res.status, 200);
    assert.equal(res.body.text, "updated");
  });

  it("PUT /api/notes/:noteId returns 404 for missing note", async () => {
    const request = await loadApp();
    const res = await request
      .put("/api/notes/nonexistent")
      .send({ text: "x" });
    assert.equal(res.status, 404);
  });

  it("DELETE /api/notes/:noteId removes a note", async () => {
    const request = await loadApp();
    const create = await request
      .post("/api/notes")
      .send({ eventId: "evt-1", text: "to delete" });

    const noteId = create.body.noteId;
    const del = await request.delete(`/api/notes/${noteId}`);
    assert.equal(del.status, 204);

    const list = await request.get("/api/notes");
    assert.equal(list.body.length, 0);
  });

  it("DELETE /api/notes/:noteId returns 404 for missing note", async () => {
    const request = await loadApp();
    const res = await request.delete("/api/notes/nonexistent");
    assert.equal(res.status, 404);
  });
});
