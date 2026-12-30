import assert from "node:assert/strict"
import { test } from "node:test"
import { markdownToHtml } from "satteri"
import { temmlMath } from "./math.ts"

const render = (md: string): string =>
  markdownToHtml(md, {
    features: { math: true },
    mdastPlugins: [temmlMath],
  }).html

test("inline math renders MathML", () => {
  const html = render("Value $x^2$ here.")
  assert.match(html, /<math/)
})

test("display math is wrapped in math-display", () => {
  const html = render("$$\nE = mc^2\n$$")
  assert.match(html, /<math-display>/)
  assert.match(html, /<math/)
})
