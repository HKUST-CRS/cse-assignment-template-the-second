import type { MarkdownHeading } from "astro"

/** An h2 section and the h3 subheadings that follow it. */
export type TocSection = {
  heading: MarkdownHeading
  children: MarkdownHeading[]
}

/**
 * Groups a flat h2/h3 heading list into sections: each h2 opens a section and
 * the h3s that follow become its children. A deeper heading with no open h2
 * (for example a page that starts with an h3) becomes its own top-level leaf,
 * so no heading is ever dropped.
 */
export function buildTocTree(headings: MarkdownHeading[]): TocSection[] {
  const tree: TocSection[] = []
  for (const heading of headings) {
    const section = tree.at(-1)
    if (heading.depth > 2 && section && section.heading.depth === 2) {
      section.children.push(heading)
    } else {
      tree.push({ heading, children: [] })
    }
  }
  return tree
}
