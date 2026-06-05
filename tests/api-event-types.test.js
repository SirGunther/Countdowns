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
      { id: TYPE_PERSONAL_ID, name: "Personal" },
      { id: TYPE_WORK_ID, name: "Work" },
      { id: TYPE_OTHER_ID, name: "Other" },
    ],
  };
}

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "countdown-types-"));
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

const sortedNames = (types) => types.map((type) => type.name);

describe("Event Types API", () => {
  it("GET /api/event-types returns type records sorted alphabetically by name", async () => {
    const request = await loadApp();
    const res = await request.get("/api/event-types");

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.every((type) => type.id && type.name));
    assert.deepEqual(sortedNames(res.body), ["Other", "Personal", "Work"]);
  });

  it("POST /api/event-types adds a new type with an ID", async () => {
    const request = await loadApp();
    const res = await request.post("/api/event-types").send({ name: "Health" });

    assert.equal(res.status, 201);
    const created = res.body.find((type) => type.name === "Health");
    assert.ok(created);
    assert.ok(created.id);
    assert.deepEqual(sortedNames(res.body), ["Health", "Other", "Personal", "Work"]);
  });

  it("POST /api/event-types returns 400 without name", async () => {
    const request = await loadApp();
    const res = await request.post("/api/event-types").send({});
    assert.equal(res.status, 400);
    assert.match(res.body.error, /required/i);
  });

  it("POST /api/event-types rejects duplicate names (case-insensitive)", async () => {
    const request = await loadApp();
    const res = await request.post("/api/event-types").send({ name: "work" });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /already exists/i);
  });

  it("POST /api/event-types rejects reserved Other category", async () => {
    const request = await loadApp();
    const res = await request.post("/api/event-types").send({ name: "Other" });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /reserved/i);
  });

  it("PATCH /api/event-types/:typeId renames an existing type", async () => {
    const request = await loadApp();
    const res = await request
      .patch(`/api/event-types/${TYPE_PERSONAL_ID}`)
      .send({ name: "Family" });

    assert.equal(res.status, 200);
    assert.ok(res.body.some((type) => type.name === "Family"));
    assert.ok(!res.body.some((type) => type.name === "Personal"));
  });

  it("PATCH /api/event-types/:typeId rejects duplicate target names", async () => {
    const request = await loadApp();
    const res = await request
      .patch(`/api/event-types/${TYPE_PERSONAL_ID}`)
      .send({ name: "Work" });
    assert.equal(res.status, 409);
  });

  it("PATCH /api/event-types/:typeId cannot rename Other", async () => {
    const request = await loadApp();
    const res = await request
      .patch(`/api/event-types/${TYPE_OTHER_ID}`)
      .send({ name: "Misc" });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /cannot be renamed/i);
  });

  it("DELETE /api/event-types/:typeId removes an unused type", async () => {
    const request = await loadApp();
    const res = await request.delete(`/api/event-types/${TYPE_PERSONAL_ID}`);
    assert.equal(res.status, 200);
    assert.ok(!res.body.some((type) => type.id === TYPE_PERSONAL_ID));
  });

  it("DELETE /api/event-types/:typeId blocks removal when type is in use", async () => {
    const request = await loadApp();
    await request
      .post("/api/events")
      .send({ name: "Standup", date: "2026-06-01", type: TYPE_WORK_ID });

    const res = await request.delete(`/api/event-types/${TYPE_WORK_ID}`);
    assert.equal(res.status, 409);
    assert.match(res.body.error, /in use/i);
  });

  it("DELETE /api/event-types/:typeId cannot remove Other", async () => {
    const request = await loadApp();
    const res = await request.delete(`/api/event-types/${TYPE_OTHER_ID}`);
    assert.equal(res.status, 400);
    assert.match(res.body.error, /cannot be deleted/i);
  });

  it("GET /api/event-types restores Other when missing from file", async () => {
    await fs.writeFile(
      path.join(tmpDir, "event-types.json"),
      JSON.stringify({
        types: [
          { id: TYPE_PERSONAL_ID, name: "Personal" },
          { id: TYPE_WORK_ID, name: "Work" },
        ],
      }),
    );

    const request = await loadApp();
    const res = await request.get("/api/event-types");
    assert.equal(res.status, 200);
    assert.ok(res.body.some((type) => type.name === "Other"));
  });
});
