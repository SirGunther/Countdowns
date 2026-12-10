import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

/* public/dom.js loaded into a page opened at `search`, with a page handler already listening. */
function pageAt(search) {
  const dom = new JSDOM(
    `<!doctype html><body><div id="columns"><div class="card" tabindex="0"></div></div></body>`,
    { url: `http://127.0.0.1/${search}`, runScripts: "outside-only" },
  );
  dom.window.eval(readFileSync(new URL("../public/dom.js", import.meta.url), "utf8"));
  const reached = [];
  for (const type of ["click", "contextmenu", "keydown", "dragstart", "wheel", "scroll"]) {
    dom.window.document.addEventListener(type, () => reached.push(type));
  }
  const card = dom.window.document.querySelector(".card");
  const fire = (type, Event = dom.window.Event) =>
    card.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
  return { window: dom.window, reached, fire };
}

describe("?embed=1", () => {
  it("marks the page so style.css shows only the columns", () => {
    assert.equal(pageAt("?embed=1").window.document.body.classList.contains("embed"), true);
    assert.equal(pageAt("").window.document.body.classList.contains("embed"), false);
  });

  it("stops clicks, menus, drags and keys before the page's own handlers", () => {
    const { window, reached, fire } = pageAt("?embed=1");
    assert.equal(fire("click", window.MouseEvent), false);
    assert.equal(fire("contextmenu", window.MouseEvent), false);
    assert.equal(fire("dragstart"), false);
    fire("keydown", window.KeyboardEvent);
    assert.deepEqual(reached, []);
  });

  it("leaves scrolling alone", () => {
    const { reached, fire } = pageAt("?embed=1");
    fire("wheel");
    fire("scroll");
    assert.deepEqual(reached, ["wheel", "scroll"]);
  });

  it("changes nothing without embed=1", () => {
    const { window, reached, fire } = pageAt("");
    fire("click", window.MouseEvent);
    fire("keydown", window.KeyboardEvent);
    assert.deepEqual(reached, ["click", "keydown"]);
  });

  it("hides everything but the columns, and cards take no pointer", () => {
    const css = readFileSync(new URL("../public/style.css", import.meta.url), "utf8");
    const block = css.slice(css.indexOf("/* ?embed=1"));
    for (const selector of [
      ".app-header",
      ".view-controls",
      ".toast-stack",
      ".batch-action-bar",
      ".modal-overlay",
      ".note-pane",
      ".batch-check",
    ]) {
      assert.ok(block.includes(`body.embed ${selector}`), selector);
    }
    assert.match(block, /body\.embed \.card \{[^}]*pointer-events: none/);
  });
});
