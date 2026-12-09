import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

/* public/dom.js loaded into a page opened at `search`, with getEvents stubbed. */
function pageAt(search, events, types = []) {
  const dom = new JSDOM(`<!doctype html><div id="columns"></div>`, {
    url: `http://127.0.0.1/${search}`,
    runScripts: "outside-only",
  });
  dom.window.getEvents = async () => events;
  dom.window.getEventTypes = async () => types;
  // One script, as the page loads it; the last line reaches its top-level names.
  dom.window.eval(
    readFileSync(new URL("../public/dom.js", import.meta.url), "utf8") +
      "\nwindow.shown = async () => { await loadEventTypes(); return getEventsForDisplay(); };",
  );
  return dom.window;
}

const EVENTS = [
  { id: "1", name: "Wash towels", type: "laundry-id", typeName: "Laundry" },
  { id: "2", name: "Bins out", type: "trash-id", typeName: "Trash" },
  { id: "3", name: "Dentist", type: "appt-id", typeName: "Appointment" },
  { id: "4", name: "Legacy", type: "legacy-id" },
];

async function shownIds(search, types) {
  const window = pageAt(search, EVENTS, types);
  return (await window.shown()).map((e) => e.id);
}

describe("?types= in the address", () => {
  it("shows every event when absent", async () => {
    assert.deepEqual(await shownIds(""), ["1", "2", "3", "4"]);
  });

  it("shows only the named types", async () => {
    assert.deepEqual(await shownIds("?types=Laundry,%20Trash"), ["1", "2"]);
  });

  it("matches a type id, and a name known only from the type list", async () => {
    assert.deepEqual(await shownIds("?types=appt-id"), ["3"]);
    assert.deepEqual(
      await shownIds("?types=Old%20Type", [{ id: "legacy-id", name: "Old Type" }]),
      ["4"],
    );
  });

  it("shows nothing for a type no event has", async () => {
    assert.deepEqual(await shownIds("?types=Nope"), []);
  });
});
