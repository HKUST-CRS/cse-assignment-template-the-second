import path from "node:path"

/**
 * Pure helpers for turning Astro's root-absolute build URLs (`/_astro/...`,
 * `/favicon.svg`) into relative URLs for a page whose assets live inside its
 * own deployment folder.
 *
 * The site's own generated assets are placed by type (`destFor`):
 *
 *   - `.css` / `.js`  -> the zip root, next to `index.html`
 *   - everything else -> `assets/` (fonts and the like)
 *
 * A page's own media is handled by the packager instead: embedded images keep
 * the folder the author put them in (recovered with `sourceStem` + `mirrorDest`
 * so an optimized image from `media/pic.jpg` lands at `media/pic.HASH.webp`),
 * and relative references (found by `findLiteralRefs`) that point into the
 * media folder are copied verbatim to the same relative path. The `find*`
 * functions locate references, `relUrl` turns a target into the relative URL a given file
 * should use, the `rewrite*` functions apply such a map to HTML, CSS and JS,
 * and `inlineModuleScripts` folds a page's module scripts into its HTML. Kept
 * separate so it can be unit-tested without a build.
 */

/** A path with forward slashes, whatever the platform's separator. */
export const toPosix = (p: string): string => p.replace(/\\/g, "/")

/** A root-absolute reference (`/_astro/x.css`) as a dist-root-relative path. */
export const stripRoot = (ref: string): string => ref.replace(/^\/+/, "")

/** A path that starts with a single `/` (not `//` protocol-relative, no scheme). */
const isRootAbsolute = (value: string): boolean =>
  value.startsWith("/") && !value.startsWith("//")

/** A URI scheme prefix, e.g. `mailto:`, `https:`, `data:`, `tel:`. */
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/

/**
 * A reference that points at a file the author placed next to their `index.md`:
 * relative (not root-absolute or `//`), not a scheme, not a bare anchor. These
 * are copied verbatim into the zip at the same path, so their literal links
 * keep working.
 */
const isRelativeRef = (value: string): boolean =>
  value.length > 0 &&
  !value.startsWith("/") &&
  !value.startsWith("#") &&
  !SCHEME_RE.test(value)

/** Path of `ref` relative to directory `dir`, both dist-root-relative POSIX. */
const relativeTo = (dir: string, ref: string): string => {
  const rel = path.posix.relative(dir, stripRoot(ref)) || "."
  return rel.startsWith(".") ? rel : `./${rel}`
}

const IMAGE_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".avif",
  ".svg",
  ".ico",
  ".bmp",
])

const ROOT_EXTS = new Set([".css", ".js", ".mjs"])

/** Whether `ref` names an image by its file extension. */
export function isImage(ref: string): boolean {
  return IMAGE_EXTS.has(path.posix.extname(toPosix(ref)).toLowerCase())
}

/**
 * The zip-relative destination for one of the site's own generated assets,
 * bucketed by type. Filenames are kept flat within each bucket; Astro's content
 * hashes keep them unique. Accepts a dist-root-relative path or a root-absolute
 * reference. A page's own images live in its media folder and are placed by
 * `mirrorDest` instead.
 */
export function destFor(ref: string): string {
  const base = path.posix.basename(toPosix(ref))
  const ext = path.posix.extname(base).toLowerCase()
  if (ROOT_EXTS.has(ext)) return base
  return `assets/${base}`
}

/**
 * The original file stem behind an emitted asset name. Astro names optimized
 * assets `<stem>.<hash>.<ext>` (e.g. `nessie.B-rr3.webp` from `nessie.jpg`), so
 * dropping the last two dot-segments recovers `<stem>`. Returns `""` when the
 * name has no hash segment (e.g. a `public/` file like `favicon.svg`).
 */
export function sourceStem(ref: string): string {
  const parts = path.posix.basename(toPosix(ref)).split(".")
  if (parts.length < 3) return ""
  parts.pop() // extension
  parts.pop() // content hash
  return parts.join(".")
}

/**
 * The zip-relative destination for a content image: its emitted filename kept
 * inside the folder the author placed the source in (`""` = the zip root). This
 * mirrors the source layout, e.g. `media/pic.HASH.webp`.
 */
export function mirrorDest(relDir: string, ref: string): string {
  const base = path.posix.basename(toPosix(ref))
  return relDir ? `${relDir}/${base}` : base
}

/** The relative URL a file at `referrerDest` should use to reach `targetDest`. */
export function relUrl(referrerDest: string, targetDest: string): string {
  return relativeTo(path.posix.dirname(toPosix(referrerDest)), targetDest)
}

const HTML_ATTR_RE = /(\b(?:href|src|poster)\s*=\s*)(["'])(.*?)\2/gis
const HTML_SRCSET_RE = /(\bsrcset\s*=\s*)(["'])(.*?)\2/gis
const CSS_URL_RE = /url\(\s*(["']?)(.*?)\1\s*\)/gis
const JS_STR_RE = /(["'])(\/_astro\/[^"']*)\1/g

const rewriteSrcset = (value: string, map: (url: string) => string): string =>
  value
    .split(",")
    .map((candidate) => {
      const trimmed = candidate.trim()
      if (!trimmed) return trimmed
      const [url, ...descriptor] = trimmed.split(/\s+/)
      return [map(url), ...descriptor].join(" ")
    })
    .join(", ")

/** `href`/`src`/`poster`/`srcset` targets in an HTML string that pass `keep`, unique, in order. */
function findHtmlRefs(html: string, keep: (ref: string) => boolean): string[] {
  const refs = new Set<string>()
  for (const match of html.matchAll(HTML_ATTR_RE)) refs.add(match[3])
  for (const match of html.matchAll(HTML_SRCSET_RE)) {
    for (const candidate of match[3].split(",")) {
      refs.add(candidate.trim().split(/\s+/)[0])
    }
  }
  return [...refs].filter(keep)
}

/** Root-absolute `href`/`src`/`poster`/`srcset` targets in an HTML string, unique, in order. */
export function findRootRefs(html: string): string[] {
  return findHtmlRefs(html, isRootAbsolute)
}

/**
 * Relative `href`/`src`/`poster`/`srcset` targets in an HTML string, unique,
 * in order (schemes, root-absolute paths, protocol-relative URLs and bare
 * anchors are skipped). These are the author's own references; they are left
 * as written in the HTML, and the packager bundles the ones that point into
 * the media folder.
 */
export function findLiteralRefs(html: string): string[] {
  return findHtmlRefs(html, isRelativeRef)
}

/** Rewrite every root-absolute `href`/`src`/`poster`/`srcset` target through `map`. */
export function rewriteHtml(
  html: string,
  map: (ref: string) => string,
): string {
  return html
    .replace(HTML_ATTR_RE, (full, pre, quote, value) =>
      isRootAbsolute(value) ? `${pre}${quote}${map(value)}${quote}` : full,
    )
    .replace(HTML_SRCSET_RE, (_full, pre, quote, value) => {
      const rewritten = rewriteSrcset(value, (url) =>
        isRootAbsolute(url) ? map(url) : url,
      )
      return `${pre}${quote}${rewritten}${quote}`
    })
}

/** Root-absolute `url(...)` targets in a CSS string, unique, in order. */
export function findCssRefs(css: string): string[] {
  const refs: string[] = []
  for (const match of css.matchAll(CSS_URL_RE)) {
    const value = match[2].trim()
    if (isRootAbsolute(value) && !refs.includes(value)) refs.push(value)
  }
  return refs
}

/** Rewrite root-absolute `url(...)` targets through `map` (data URIs untouched). */
export function rewriteCss(css: string, map: (ref: string) => string): string {
  return css.replace(CSS_URL_RE, (full, quote, value) => {
    const trimmed = value.trim()
    if (!isRootAbsolute(trimmed)) return full
    return `url(${quote}${map(trimmed)}${quote})`
  })
}

/** `/_astro/...` string literals in a JS string, unique, in order. */
export function findJsRefs(js: string): string[] {
  const refs: string[] = []
  for (const match of js.matchAll(JS_STR_RE)) {
    if (!refs.includes(match[2])) refs.push(match[2])
  }
  return refs
}

/** Rewrite `/_astro/...` string literals through `map`. */
export function rewriteJs(js: string, map: (ref: string) => string): string {
  return js.replace(JS_STR_RE, (_full, quote, value) => {
    return `${quote}${map(value)}${quote}`
  })
}

const MODULE_SCRIPT_RE =
  /<script\b([^>]*)\bsrc\s*=\s*(["'])(.*?)\2([^>]*)>\s*<\/script>/gis

/**
 * Replace each external `<script type="module" src="…">` with an inline module
 * script, so a packaged page also works when opened straight from an extracted
 * folder: browsers refuse to fetch an external module script over `file://`.
 *
 * `read(src)` returns the script's source, or `undefined` to leave that tag as
 * it is (an external URL, a missing file). The script stays a module, so it is
 * still deferred and keeps its own scope; the other attributes are kept. A
 * literal `</script` in the source is escaped so it cannot end the tag early.
 */
export function inlineModuleScripts(
  html: string,
  read: (src: string) => string | undefined,
): string {
  // A replacer function, not a string: `$&`, `$1` and the like in the script
  // source would otherwise be expanded as replacement patterns.
  return html.replace(MODULE_SCRIPT_RE, (full, before, _quote, src, after) => {
    const attrs = `${before}${after}`
    if (!/\btype\s*=\s*["']?module\b/i.test(attrs)) return full
    const source = read(src)
    if (source === undefined) return full
    const kept = attrs.replace(/\s+/g, " ").trim()
    return `<script ${kept}>${source.replace(/<\/script/gi, "<\\/script")}</script>`
  })
}
