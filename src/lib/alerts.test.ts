import assert from "node:assert/strict"
import { test } from "node:test"
import { markdownToHtml } from "satteri"
import { githubAlerts } from "./alerts.ts"

const render = (md: string): string =>
  markdownToHtml(md, { mdastPlugins: [githubAlerts] }).html

const KINDS: [string, string][] = [
  ["NOTE", "Note"],
  ["TIP", "Tip"],
  ["IMPORTANT", "Important"],
  ["WARNING", "Warning"],
  ["CAUTION", "Caution"],
]

test("each kind renders GitHub's markdown-alert markup", () => {
  for (const [kind, label] of KINDS) {
    const html = render(`> [!${kind}]\n> Body text.`)
    const cls = `markdown-alert-${kind.toLowerCase()}`
    assert.match(html, new RegExp(`<div class="markdown-alert ${cls}">`))
    assert.match(html, /<p class="markdown-alert-title"><svg class="octicon/)
    assert.match(html, new RegExp(`</svg>${label}</p>`))
    assert.match(html, /Body text\./)
  }
})

test("marker is case-insensitive", () => {
  assert.match(render("> [!note]\n> hi"), /markdown-alert-note/)
})

test("plain blockquote is left untouched", () => {
  const html = render("> just a quote")
  assert.match(html, /<blockquote>/)
  assert.doesNotMatch(html, /alert/)
})

test("marker-only first line leaves no empty paragraph", () => {
  const html = render("> [!TIP]\n>\n> Body.")
  assert.doesNotMatch(html, /<p><\/p>/)
  assert.match(html, /Body\./)
  assert.match(html, /markdown-alert-tip/)
})

test("marker prefix is stripped from the body text", () => {
  const html = render("> [!WARNING]\n> Careful now.")
  assert.doesNotMatch(html, /\[!WARNING\]/)
  assert.match(html, /Careful now\./)
})

test("a custom title renders as 'Kind — Title', keeping the body", () => {
  const html = render("> [!NOTE] Remember to submit\n> Body text.")
  assert.match(html, /<p class="markdown-alert-title"><svg class="octicon/)
  assert.match(html, /<\/svg>Note — Remember to submit<\/p>/)
  assert.match(html, /Body text\./)
  // the title must not leak into the body
  assert.doesNotMatch(html, /<p>Remember to submit/)
})

test("a custom title is HTML-escaped", () => {
  const html = render("> [!WARNING] 1 < 2 & 3\n> Body.")
  assert.match(html, /<\/svg>Warning — 1 &lt; 2 &amp; 3<\/p>/)
})

test("a titled alert with no body leaves no empty paragraph", () => {
  const html = render("> [!TIP] Heads up")
  assert.match(html, /<\/svg>Tip — Heads up<\/p>/)
  assert.doesNotMatch(html, /<p><\/p>/)
})

test("no custom title still renders just the kind label", () => {
  const html = render("> [!NOTE]\n> Body.")
  assert.match(html, /<\/svg>Note<\/p>/)
  assert.doesNotMatch(html, /Note —/)
})
