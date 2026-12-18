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
    assert.ok(embedBlock.includes("body.embed .view-controls"), ".view-controls");
    for (const selector of READ_ONLY_HIDDEN) {
      assert.ok(embedBlock.includes(`body.embed:not(.embed-edit) ${selector}`), selector);
    }
    assert.match(embedBlock, /body\.embed:not\(\.embed-edit\) \.card \{[^}]*pointer-events: none/);
  });
});

const css = readFileSync(new URL("../public/style.css", import.meta.url), "utf8");
const embedBlock = css.slice(css.indexOf("/* ?embed=1"));
// What read-only embed hides and edit mode shows again.
const READ_ONLY_HIDDEN = [
  ".app-header",
  ".toast-stack",
  ".batch-action-bar",
  ".modal-overlay",
  ".note-pane",
  ".batch-check",
];

describe("?embed=1&edit=1", () => {
  it("marks the page embed and embed-edit", () => {
    const { classList } = pageAt("?embed=1&edit=1").window.document.body;
    assert.equal(classList.contains("embed"), true);
    assert.equal(classList.contains("embed-edit"), true);
    assert.equal(pageAt("?embed=1").window.document.body.classList.contains("embed-edit"), false);
  });

  it("lets clicks, menus, drags and keys reach the page", () => {
    const { window, reached, fire } = pageAt("?embed=1&edit=1");
    assert.equal(fire("click", window.MouseEvent), true);
    assert.equal(fire("contextmenu", window.MouseEvent), true);
    assert.equal(fire("dragstart"), true);
    fire("keydown", window.KeyboardEvent);
    assert.deepEqual(reached, ["click", "contextmenu", "dragstart", "keydown"]);
  });

  it("keeps the pane, dialogs, toasts and batch UI, and cards take the pointer", () => {
    // Hidden only under body.embed:not(.embed-edit), never under plain body.embed.
    for (const selector of READ_ONLY_HIDDEN) {
      assert.ok(!new RegExp(`body\\.embed \\${selector}\\s*[,{]`).test(embedBlock), selector);
    }
    assert.doesNotMatch(embedBlock, /body\.embed \.card \{/);
  });

  it("still hides the view controls", () => {
    assert.match(embedBlock, /body\.embed \.view-controls[^{]*\{[^}]*display: none/);
  });

  it("does nothing special without embed=1", () => {
    const { window, reached, fire } = pageAt("?edit=1");
    const { classList } = window.document.body;
    assert.equal(classList.contains("embed"), false);
    assert.equal(classList.contains("embed-edit"), false);
    fire("click", window.MouseEvent);
    assert.deepEqual(reached, ["click"]);
  });
});
