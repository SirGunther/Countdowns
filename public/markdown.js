/* ---------- Markdown rendering & toolbar helpers ---------- */

const _markedOpts = {
  gfm: true,
  breaks: true,
  headerIds: false,
  mangle: false,
};

if (typeof marked !== "undefined") {
  marked.setOptions(_markedOpts);
}

/**
 * Render raw Markdown to sanitized HTML.
 * Uses marked (GFM) + DOMPurify to strip unsafe content.
 */
function renderMarkdownSafe(text) {
  if (!text) return "";

  const raw = marked.parse(text);

  const clean = DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["target", "rel"],
    FORBID_TAGS: ["style", "form", "input", "textarea", "select", "button"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover"],
  });

  const wrapper = document.createElement("div");
  wrapper.innerHTML = clean;

  wrapper.querySelectorAll("a").forEach((a) => {
    const href = a.getAttribute("href") || "";
    if (/^(https?:)?\/\//i.test(href)) {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    }
  });

  return wrapper.innerHTML;
}

/**
 * Render Markdown to sanitized HTML suitable for contenteditable editing.
 * Slightly more permissive (allows checkboxes for task lists).
 */
function renderMarkdownForVisual(text) {
  if (!text) return "";

  const raw = marked.parse(text);

  const clean = DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ["input"],
    ADD_ATTR: ["target", "rel", "type", "checked", "disabled"],
    FORBID_TAGS: ["style", "form", "textarea", "select", "button", "script"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover"],
  });

  return clean;
}

/* ---------- HTML → Markdown (Turndown) ---------- */

let _turndownService = null;

function _getTurndown() {
  if (_turndownService) return _turndownService;

  _turndownService = new TurndownService({
    headingStyle: "atx",
    hr: "---",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
    emDelimiter: "_",
    strongDelimiter: "**",
  });

  if (typeof turndownPluginGfm !== "undefined") {
    _turndownService.use(turndownPluginGfm.gfm);
  }

  _turndownService.addRule("strikethrough", {
    filter: ["del", "s", "strike"],
    replacement: (content) => `~~${content}~~`,
  });

  return _turndownService;
}

/**
 * Convert HTML (from contenteditable) back to Markdown.
 */
function htmlToMarkdown(html) {
  if (!html || !html.trim()) return "";
  return _getTurndown().turndown(html);
}

/* ---------- Visual editor formatting commands ---------- */

function visualExecCommand(command, value) {
  document.execCommand(command, false, value || null);
}

function visualFormatAction(action, editorEl) {
  editorEl.focus();

  switch (action) {
    case "heading": {
      const sel = window.getSelection();
      if (!sel.rangeCount) break;
      const range = sel.getRangeAt(0);
      let block = range.startContainer;
      while (block && block !== editorEl && block.nodeType !== 1) block = block.parentNode;
      if (!block || block === editorEl) {
        visualExecCommand("formatBlock", "h2");
      } else {
        const tag = block.tagName?.toLowerCase();
        if (tag === "h2") {
          visualExecCommand("formatBlock", "h3");
        } else if (tag === "h3") {
          visualExecCommand("formatBlock", "p");
        } else {
          visualExecCommand("formatBlock", "h2");
        }
      }
      break;
    }
    case "bold":
      visualExecCommand("bold");
      break;
    case "italic":
      visualExecCommand("italic");
      break;
    case "link": {
      const sel = window.getSelection();
      const selectedText = sel.toString();
      const url = prompt("Enter URL:", "https://");
      if (url) {
        if (selectedText) {
          visualExecCommand("createLink", url);
        } else {
          const a = document.createElement("a");
          a.href = url;
          a.textContent = url;
          const range = sel.getRangeAt(0);
          range.insertNode(a);
          range.setStartAfter(a);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
      break;
    }
    case "ul":
      visualExecCommand("insertUnorderedList");
      break;
    case "ol":
      visualExecCommand("insertOrderedList");
      break;
    case "quote":
      visualExecCommand("formatBlock", "blockquote");
      break;
    case "code": {
      const sel = window.getSelection();
      if (!sel.rangeCount) break;
      const range = sel.getRangeAt(0);
      const code = document.createElement("code");
      if (sel.toString()) {
        range.surroundContents(code);
      } else {
        code.textContent = "code";
        range.insertNode(code);
        range.setStartAfter(code);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      break;
    }
    case "codeblock": {
      const sel = window.getSelection();
      if (!sel.rangeCount) break;
      const range = sel.getRangeAt(0);
      const pre = document.createElement("pre");
      const codeEl = document.createElement("code");
      codeEl.textContent = sel.toString() || "\n";
      pre.appendChild(codeEl);
      range.deleteContents();
      range.insertNode(pre);
      range.setStartAfter(pre);
      sel.removeAllRanges();
      sel.addRange(range);
      break;
    }
    case "table": {
      const sel = window.getSelection();
      if (!sel.rangeCount) break;
      const range = sel.getRangeAt(0);
      const table = document.createElement("table");
      const thead = document.createElement("thead");
      const tbody = document.createElement("tbody");
      const headRow = document.createElement("tr");
      for (let i = 0; i < 3; i++) {
        const th = document.createElement("th");
        th.textContent = `Column ${i + 1}`;
        headRow.appendChild(th);
      }
      thead.appendChild(headRow);
      const bodyRow = document.createElement("tr");
      for (let i = 0; i < 3; i++) {
        const td = document.createElement("td");
        td.textContent = "cell";
        bodyRow.appendChild(td);
      }
      tbody.appendChild(bodyRow);
      table.appendChild(thead);
      table.appendChild(tbody);
      range.deleteContents();
      range.insertNode(table);
      range.setStartAfter(table);
      sel.removeAllRanges();
      sel.addRange(range);
      break;
    }
  }
}

/* ---------- Toolbar ---------- */

const _TOOLBAR_ITEMS = [
  { label: "H", title: "Heading", action: "heading" },
  { label: "B", title: "Bold", action: "bold" },
  { label: "I", title: "Italic", action: "italic" },
  { label: "🔗", title: "Link", action: "link" },
  { sep: true },
  { label: "•", title: "Bullet list", action: "ul" },
  { label: "1.", title: "Numbered list", action: "ol" },
  { label: ">", title: "Quote", action: "quote" },
  { sep: true },
  { label: "`", title: "Inline code", action: "code" },
  { label: "```", title: "Code block", action: "codeblock" },
  { label: "⊞", title: "Table", action: "table" },
];

function _insertSyntax(ta, action) {
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const sel = ta.value.substring(start, end);
  const before = ta.value.substring(0, start);
  const after = ta.value.substring(end);

  let insert = "";
  let cursorOffset = 0;

  switch (action) {
    case "heading":
      insert = `## ${sel || "Heading"}`;
      cursorOffset = sel ? insert.length : 3;
      break;
    case "bold":
      insert = `**${sel || "bold text"}**`;
      cursorOffset = sel ? insert.length : 2;
      break;
    case "italic":
      insert = `_${sel || "italic text"}_`;
      cursorOffset = sel ? insert.length : 1;
      break;
    case "link":
      if (sel) {
        insert = `[${sel}](url)`;
        cursorOffset = insert.length - 4;
      } else {
        insert = "[link text](url)";
        cursorOffset = 1;
      }
      break;
    case "ul":
      insert = sel
        ? sel.split("\n").map((l) => `- ${l}`).join("\n")
        : "- ";
      cursorOffset = insert.length;
      break;
    case "ol":
      insert = sel
        ? sel.split("\n").map((l, i) => `${i + 1}. ${l}`).join("\n")
        : "1. ";
      cursorOffset = insert.length;
      break;
    case "quote":
      insert = sel
        ? sel.split("\n").map((l) => `> ${l}`).join("\n")
        : "> ";
      cursorOffset = insert.length;
      break;
    case "code":
      insert = `\`${sel || "code"}\``;
      cursorOffset = sel ? insert.length : 1;
      break;
    case "codeblock":
      insert = sel ? `\`\`\`\n${sel}\n\`\`\`` : "```\n\n```";
      cursorOffset = sel ? insert.length : 4;
      break;
    case "table":
      insert =
        "| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n| cell | cell | cell |";
      cursorOffset = 2;
      break;
    default:
      return;
  }

  ta.value = before + insert + after;

  const newPos = start + cursorOffset;
  ta.setSelectionRange(newPos, newPos);
}
