import type { MarkdownHeading } from "astro"
import assert from "node:assert/strict"
import { test } from "node:test"
import { buildTocTree } from "./toc.ts"

const h = (depth: number, slug: string): MarkdownHeading => ({
  depth,
  slug,
  text: slug,
})

test("groups h3 headings under the preceding h2 section", () => {
  const tree = buildTocTree([
    h(2, "lab-work"),
    h(3, "task-1"),
    h(3, "task-2"),
    h(2, "faq"),
  ])
  assert.equal(tree.length, 2)
  assert.equal(tree[0].heading.slug, "lab-work")
  assert.deepEqual(
    tree[0].children.map((c) => c.slug),
    ["task-1", "task-2"],
  )
  assert.equal(tree[1].heading.slug, "faq")
  assert.deepEqual(tree[1].children, [])
})

test("an h2 with no subheadings is a leaf with empty children", () => {
  const tree = buildTocTree([h(2, "intro"), h(2, "submission")])
  assert.equal(tree.length, 2)
  assert.deepEqual(tree[0].children, [])
  assert.deepEqual(tree[1].children, [])
})

test("a stray h3 before any h2 becomes its own top-level entry", () => {
  const tree = buildTocTree([h(3, "orphan"), h(2, "intro"), h(3, "detail")])
  assert.equal(tree.length, 2)
  assert.equal(tree[0].heading.slug, "orphan")
  assert.deepEqual(tree[0].children, [])
  assert.equal(tree[1].heading.slug, "intro")
  assert.deepEqual(
    tree[1].children.map((c) => c.slug),
    ["detail"],
  )
})

test("empty input yields an empty tree", () => {
  assert.deepEqual(buildTocTree([]), [])
})
