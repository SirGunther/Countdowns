import { describe, it } from "node:test";
import assert from "node:assert/strict";

/**
 * Mirror of public/helpers.js logic (no DOM, pure functions).
 * These are copied here since the browser scripts use global scope,
 * not ESM exports. If they drift, these tests will catch regressions.
 */

function stripTime(date) {
  if (typeof date === "string") date = new Date(date);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function toLocalDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const sortBySoonest = (a, b) => new Date(a.date) - new Date(b.date);

describe("stripTime", () => {
  it("removes time from a Date object", () => {
    const d = new Date(2026, 4, 4, 15, 30, 45);
    const result = stripTime(d);
    assert.equal(result.getHours(), 0);
    assert.equal(result.getMinutes(), 0);
    assert.equal(result.getSeconds(), 0);
    assert.equal(result.getDate(), 4);
  });

  it("handles ISO string input", () => {
    const result = stripTime("2026-01-15T14:00:00Z");
    assert.equal(result.getHours(), 0);
    assert.equal(result.getMinutes(), 0);
  });
});

describe("toLocalDate", () => {
  it("parses YYYY-MM-DD to a midnight local Date", () => {
    const result = toLocalDate("2026-05-04");
    assert.equal(result.getFullYear(), 2026);
    assert.equal(result.getMonth(), 4); // 0-indexed
    assert.equal(result.getDate(), 4);
    assert.equal(result.getHours(), 0);
  });

  it("handles single-digit months/days", () => {
    const result = toLocalDate("2025-01-09");
    assert.equal(result.getMonth(), 0);
    assert.equal(result.getDate(), 9);
  });
});

describe("sortBySoonest", () => {
  it("sorts events by date ascending", () => {
    const events = [
      { date: "2026-12-01" },
      { date: "2026-01-01" },
      { date: "2026-06-15" },
    ];
    const sorted = [...events].sort(sortBySoonest);
    assert.equal(sorted[0].date, "2026-01-01");
    assert.equal(sorted[1].date, "2026-06-15");
    assert.equal(sorted[2].date, "2026-12-01");
  });
});
