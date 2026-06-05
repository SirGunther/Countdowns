import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

let marked, DOMPurify, renderMarkdownSafe, htmlToMarkdown;

before(async () => {
  const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>");
  global.window = dom.window;
  global.document = dom.window.document;

  const markedMod = await import("marked");
  marked = markedMod.marked || markedMod;

  const createDOMPurify = (await import("dompurify")).default;
  DOMPurify = createDOMPurify(dom.window);

  const TurndownService = (await import("turndown")).default;
  const turndownPluginGfm = await import("turndown-plugin-gfm");

  renderMarkdownSafe = (text) => {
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
  };

  const td = new TurndownService({
    headingStyle: "atx",
    hr: "---",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
    emDelimiter: "_",
    strongDelimiter: "**",
  });
  td.use(turndownPluginGfm.gfm);
  td.addRule("strikethrough", {
    filter: ["del", "s", "strike"],
    replacement: (content) => `~~${content}~~`,
  });

  htmlToMarkdown = (html) => {
    if (!html || !html.trim()) return "";
    return td.turndown(html);
  };
});

describe("renderMarkdownSafe", () => {
  it("returns empty string for empty input", () => {
    assert.equal(renderMarkdownSafe(""), "");
    assert.equal(renderMarkdownSafe(null), "");
    assert.equal(renderMarkdownSafe(undefined), "");
  });

  describe("GFM features", () => {
    it("renders headings", () => {
      const html = renderMarkdownSafe("# Hello\n## World");
      assert.match(html, /<h1.*>Hello<\/h1>/);
      assert.match(html, /<h2.*>World<\/h2>/);
    });

    it("renders bold text", () => {
      const html = renderMarkdownSafe("**bold**");
      assert.match(html, /<strong>bold<\/strong>/);
    });

    it("renders italic text", () => {
      const html = renderMarkdownSafe("_italic_");
      assert.match(html, /<em>italic<\/em>/);
    });

    it("renders strikethrough", () => {
      const html = renderMarkdownSafe("~~deleted~~");
      assert.match(html, /<del>deleted<\/del>/);
    });

    it("renders links", () => {
      const html = renderMarkdownSafe("[Go](https://example.com)");
      assert.match(html, /href="https:\/\/example\.com"/);
      assert.match(html, />Go<\/a>/);
    });

    it("renders unordered lists", () => {
      const html = renderMarkdownSafe("- item 1\n- item 2");
      assert.match(html, /<ul>/);
      assert.match(html, /<li>item 1<\/li>/);
      assert.match(html, /<li>item 2<\/li>/);
    });

    it("renders ordered lists", () => {
      const html = renderMarkdownSafe("1. first\n2. second");
      assert.match(html, /<ol>/);
      assert.match(html, /<li>first<\/li>/);
    });

    it("renders blockquotes", () => {
      const html = renderMarkdownSafe("> quoted text");
      assert.match(html, /<blockquote>/);
      assert.ok(html.includes("quoted text"));
    });

    it("renders inline code", () => {
      const html = renderMarkdownSafe("use `console.log`");
      assert.match(html, /<code>console\.log<\/code>/);
    });

    it("renders fenced code blocks", () => {
      const html = renderMarkdownSafe("```\nconst x = 1;\n```");
      assert.match(html, /<pre>/);
      assert.match(html, /<code>/);
      assert.ok(html.includes("const x = 1;"));
    });

    it("renders tables", () => {
      const md = "| A | B |\n| --- | --- |\n| 1 | 2 |";
      const html = renderMarkdownSafe(md);
      assert.match(html, /<table>/);
      assert.match(html, /<th>/);
      assert.match(html, /<td>/);
    });

    it("renders horizontal rules", () => {
      const html = renderMarkdownSafe("---");
      assert.match(html, /<hr/);
    });

    it("renders task lists", () => {
      const html = renderMarkdownSafe("- [x] done\n- [ ] todo");
      assert.ok(html.includes("done"));
      assert.ok(html.includes("todo"));
    });
  });

  describe("safety / sanitization", () => {
    it("strips script tags", () => {
      const html = renderMarkdownSafe("<script>alert('xss')</script>");
      assert.ok(!html.includes("<script>"));
      assert.ok(!html.includes("alert"));
    });

    it("strips onerror attributes", () => {
      const html = renderMarkdownSafe('<img src=x onerror="alert(1)">');
      assert.ok(!html.includes("onerror"));
    });

    it("strips onclick attributes", () => {
      const html = renderMarkdownSafe('<div onclick="evil()">click</div>');
      assert.ok(!html.includes("onclick"));
    });

    it("strips style tags", () => {
      const html = renderMarkdownSafe("<style>body{display:none}</style>text");
      assert.ok(!html.includes("<style>"));
    });

    it("strips form elements", () => {
      const html = renderMarkdownSafe('<form><input type="text"></form>');
      assert.ok(!html.includes("<form>"));
      assert.ok(!html.includes("<input"));
    });

    it("strips javascript: links", () => {
      const html = renderMarkdownSafe('[click](javascript:alert(1))');
      assert.ok(!html.includes("javascript:"));
    });
  });

  describe("external link handling", () => {
    it("adds target=_blank to external http links", () => {
      const html = renderMarkdownSafe("[ext](https://example.com)");
      assert.match(html, /target="_blank"/);
      assert.match(html, /rel="noopener noreferrer"/);
    });

    it("does not add target=_blank to relative links", () => {
      const html = renderMarkdownSafe("[local](/page)");
      assert.ok(!html.includes('target="_blank"'));
    });
  });

  describe("raw Markdown is preserved in storage", () => {
    it("raw text is not mutated by rendering", () => {
      const raw = "# Title\n\n**bold** and _italic_\n\n- list item";
      const rendered = renderMarkdownSafe(raw);
      assert.notEqual(raw, rendered);
      assert.ok(!rendered.includes("# Title"));
      assert.match(rendered, /<h1/);
      assert.ok(raw.includes("# Title"));
    });
  });
});

describe("htmlToMarkdown (Turndown)", () => {
  it("returns empty string for empty/null input", () => {
    assert.equal(htmlToMarkdown(""), "");
    assert.equal(htmlToMarkdown(null), "");
    assert.equal(htmlToMarkdown(undefined), "");
    assert.equal(htmlToMarkdown("   "), "");
  });

  it("converts <strong> to **bold**", () => {
    const md = htmlToMarkdown("<strong>bold</strong>");
    assert.ok(md.includes("**bold**"));
  });

  it("converts <em> to _italic_", () => {
    const md = htmlToMarkdown("<em>italic</em>");
    assert.ok(md.includes("_italic_"));
  });

  it("converts <h1> to # heading", () => {
    const md = htmlToMarkdown("<h1>Title</h1>");
    assert.ok(md.includes("# Title"));
  });

  it("converts <h2> to ## heading", () => {
    const md = htmlToMarkdown("<h2>Sub</h2>");
    assert.ok(md.includes("## Sub"));
  });

  it("converts <a> to [text](url)", () => {
    const md = htmlToMarkdown('<a href="https://example.com">click</a>');
    assert.ok(md.includes("[click](https://example.com)"));
  });

  it("converts <ul><li> to - items", () => {
    const md = htmlToMarkdown("<ul><li>one</li><li>two</li></ul>");
    assert.match(md, /-\s+one/);
    assert.match(md, /-\s+two/);
  });

  it("converts <ol><li> to numbered items", () => {
    const md = htmlToMarkdown("<ol><li>first</li><li>second</li></ol>");
    assert.match(md, /1\.\s+first/);
    assert.match(md, /2\.\s+second/);
  });

  it("converts <blockquote> to > quote", () => {
    const md = htmlToMarkdown("<blockquote><p>quoted</p></blockquote>");
    assert.ok(md.includes("> quoted"));
  });

  it("converts <code> to `code`", () => {
    const md = htmlToMarkdown("<code>snippet</code>");
    assert.ok(md.includes("`snippet`"));
  });

  it("converts <pre><code> to fenced code block", () => {
    const md = htmlToMarkdown("<pre><code>const x = 1;</code></pre>");
    assert.ok(md.includes("```"));
    assert.ok(md.includes("const x = 1;"));
  });

  it("converts <del> to ~~strikethrough~~", () => {
    const md = htmlToMarkdown("<del>removed</del>");
    assert.ok(md.includes("~~removed~~"));
  });

  it("converts <hr> to ---", () => {
    const md = htmlToMarkdown("<hr>");
    assert.ok(md.includes("---"));
  });

  it("converts tables to Markdown tables", () => {
    const html =
      "<table><thead><tr><th>A</th><th>B</th></tr></thead>" +
      "<tbody><tr><td>1</td><td>2</td></tr></tbody></table>";
    const md = htmlToMarkdown(html);
    assert.ok(md.includes("| A"));
    assert.ok(md.includes("| 1"));
    assert.ok(md.includes("---"));
  });
});

describe("round-trip: Markdown → HTML → Markdown", () => {
  it("round-trips bold text", () => {
    const original = "**bold text**";
    const html = renderMarkdownSafe(original);
    const roundTripped = htmlToMarkdown(html);
    assert.ok(roundTripped.includes("**bold text**"));
  });

  it("round-trips italic text", () => {
    const original = "_italic text_";
    const html = renderMarkdownSafe(original);
    const roundTripped = htmlToMarkdown(html);
    assert.ok(roundTripped.includes("_italic text_"));
  });

  it("round-trips headings", () => {
    const original = "## My Heading";
    const html = renderMarkdownSafe(original);
    const roundTripped = htmlToMarkdown(html);
    assert.ok(roundTripped.includes("## My Heading"));
  });

  it("round-trips links", () => {
    const original = "[click here](https://example.com)";
    const html = renderMarkdownSafe(original);
    const roundTripped = htmlToMarkdown(html);
    assert.ok(roundTripped.includes("[click here](https://example.com)"));
  });

  it("round-trips unordered lists", () => {
    const original = "- apple\n- banana";
    const html = renderMarkdownSafe(original);
    const roundTripped = htmlToMarkdown(html);
    assert.match(roundTripped, /-\s+apple/);
    assert.match(roundTripped, /-\s+banana/);
  });

  it("round-trips blockquotes", () => {
    const original = "> important note";
    const html = renderMarkdownSafe(original);
    const roundTripped = htmlToMarkdown(html);
    assert.ok(roundTripped.includes("> important note"));
  });

  it("round-trips inline code", () => {
    const original = "use `console.log`";
    const html = renderMarkdownSafe(original);
    const roundTripped = htmlToMarkdown(html);
    assert.ok(roundTripped.includes("`console.log`"));
  });

  it("round-trips fenced code blocks", () => {
    const original = "```\nconst x = 1;\n```";
    const html = renderMarkdownSafe(original);
    const roundTripped = htmlToMarkdown(html);
    assert.ok(roundTripped.includes("```"));
    assert.ok(roundTripped.includes("const x = 1;"));
  });

  it("round-trips a mixed document", () => {
    const original = [
      "# Title",
      "",
      "Some **bold** and _italic_ text.",
      "",
      "- item 1",
      "- item 2",
      "",
      "> a quote",
      "",
      "[link](https://test.com)",
    ].join("\n");

    const html = renderMarkdownSafe(original);
    const roundTripped = htmlToMarkdown(html);

    assert.ok(roundTripped.includes("# Title"));
    assert.ok(roundTripped.includes("**bold**"));
    assert.ok(roundTripped.includes("_italic_"));
    assert.match(roundTripped, /-\s+item 1/);
    assert.ok(roundTripped.includes("> a quote"));
    assert.ok(roundTripped.includes("[link](https://test.com)"));
  });

  it("saved value remains Markdown, not HTML", () => {
    const original = "## Heading\n\n**bold** paragraph";
    const html = renderMarkdownSafe(original);
    const savedValue = htmlToMarkdown(html);
    assert.ok(!savedValue.includes("<h2>"));
    assert.ok(!savedValue.includes("<strong>"));
    assert.ok(savedValue.includes("##"));
    assert.ok(savedValue.includes("**bold**"));
  });
});
