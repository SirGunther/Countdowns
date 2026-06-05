import { describe, it } from "node:test";
import assert from "node:assert/strict";

/**
 * Mirror of the escapeHtml + formatNoteText functions from public/dom.js.
 */

const escapeHtml = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const formatNoteText = (text) => {
  const escaped = escapeHtml(text);
  const withLinks = escaped.replace(
    /((https?:\/\/|www\.)[^\s<]+)/gi,
    (rawUrl) => {
      const href = rawUrl.toLowerCase().startsWith("www.")
        ? `https://${rawUrl}`
        : rawUrl;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">${rawUrl}</a>`;
    },
  );
  return withLinks.replace(/\n/g, "<br>");
};

describe("escapeHtml", () => {
  it("escapes ampersands", () => {
    assert.equal(escapeHtml("a & b"), "a &amp; b");
  });

  it("escapes angle brackets", () => {
    assert.equal(escapeHtml("<div>"), "&lt;div&gt;");
  });

  it("escapes quotes", () => {
    assert.equal(escapeHtml(`"it's"`), "&quot;it&#39;s&quot;");
  });

  it("leaves safe text unchanged", () => {
    assert.equal(escapeHtml("hello world"), "hello world");
  });
});

describe("formatNoteText", () => {
  it("converts https URLs to clickable links", () => {
    const result = formatNoteText("Visit https://example.com today");
    assert.match(result, /href="https:\/\/example\.com"/);
    assert.match(result, /target="_blank"/);
    assert.match(result, />https:\/\/example\.com<\/a>/);
  });

  it("converts http URLs to clickable links", () => {
    const result = formatNoteText("See http://test.org/page");
    assert.match(result, /href="http:\/\/test\.org\/page"/);
  });

  it("prefixes www. URLs with https://", () => {
    const result = formatNoteText("Go to www.google.com");
    assert.match(result, /href="https:\/\/www\.google\.com"/);
    assert.match(result, />www\.google\.com<\/a>/);
  });

  it("converts newlines to <br>", () => {
    const result = formatNoteText("line1\nline2");
    assert.ok(result.includes("line1<br>line2"));
  });

  it("escapes HTML in the note body", () => {
    const result = formatNoteText("<script>alert('xss')</script>");
    assert.ok(!result.includes("<script>"));
    assert.ok(result.includes("&lt;script&gt;"));
  });

  it("handles a URL immediately followed by newline", () => {
    const result = formatNoteText("https://example.com\nnext line");
    assert.match(result, /<\/a><br>next line/);
  });

  it("handles multiple URLs in one note", () => {
    const input = "See https://a.com and https://b.com for details";
    const result = formatNoteText(input);
    assert.equal((result.match(/<a /g) || []).length, 2);
  });
});
