import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { Html } from "mdast"
import { defineMdastPlugin } from "satteri"

/**
 * GitHub-flavoured alert syntax for Sätteri:
 *
 *     > [!NOTE]
 *     > Body text.
 *
 * A blockquote whose first line is `[!NOTE|TIP|IMPORTANT|WARNING|CAUTION]`
 * becomes `<div class="markdown-alert markdown-alert-note">` with a leading
 * `<p class="markdown-alert-title">` (octicon + label), the same markup GitHub
 * itself emits, so github-markdown-css styles it. Any other blockquote is
 * untouched.
 *
 * Text after the marker on the same line is an optional custom title, shown as
 * `Kind — Title`:
 *
 *     > [!NOTE] Remember to submit
 *     > Body text.
 *
 * (GitHub renders a titled marker as a plain blockquote; our build renders the
 * alert.)
 */

const escapeHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

/** Every alert kind, with the label shown in its title bar. */
const KINDS = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
} as const
type Kind = keyof typeof KINDS

const isKind = (value: string): value is Kind => Object.hasOwn(KINDS, value)

// Group 1 is the kind (validated against KINDS below); group 2 is any text
// after the marker on the same line: the custom title.
const MARKER = /^\[!([a-z]+)\][ \t]*([^\n\r]*)(?:\r?\n)?/i

const ICONS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "../assets/icons",
)

/** The kind's octicon (`src/assets/icons/<kind>.svg`) as one line of markup. */
const loadIcon = (kind: Kind): string =>
  readFileSync(join(ICONS_DIR, `${kind}.svg`), "utf8")
    .replace("<svg", `<svg class="octicon octicon-${kind}" aria-hidden="true"`)
    .replace(/\s+/g, " ")
    .trim()

const ICONS = Object.fromEntries(
  Object.keys(KINDS).map((kind) => [kind, loadIcon(kind as Kind)]),
) as Record<Kind, string>

export const githubAlerts = defineMdastPlugin({
  name: "github-alerts",
  blockquote(node, ctx) {
    const first = node.children[0]
    if (first?.type !== "paragraph") return

    const marker = first.children[0]
    if (marker?.type !== "text") return

    const match = MARKER.exec(marker.value)
    if (!match) return

    const kind = match[1].toLowerCase()
    if (!isKind(kind)) return
    const customTitle = match[2].trim()
    const rest = marker.value.slice(match[0].length)

    if (rest.length === 0) {
      if (first.children.length === 1) ctx.removeNode(first)
      else ctx.removeNode(marker)
    } else {
      ctx.setProperty(marker, "value", rest)
    }

    ctx.setProperty(node, "data", {
      hName: "div",
      hProperties: { className: ["markdown-alert", `markdown-alert-${kind}`] },
    })

    // A custom title is appended to the kind label (`Note — Title`) and escaped,
    // since it is author text placed into a raw-HTML node.
    const label = customTitle
      ? `${KINDS[kind]} — ${escapeHtml(customTitle)}`
      : KINDS[kind]
    const title: Html = {
      type: "html",
      value: `<p class="markdown-alert-title">${ICONS[kind]}${label}</p>`,
    }
    ctx.prependChild(node, title)
  },
})
