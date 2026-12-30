import assert from "node:assert/strict"
import { test } from "node:test"
import {
  destFor,
  findCssRefs,
  findJsRefs,
  findLiteralRefs,
  findRootRefs,
  inlineModuleScripts,
  isImage,
  mirrorDest,
  relUrl,
  rewriteCss,
  rewriteHtml,
  rewriteJs,
  sourceStem,
} from "./relocate.ts"

const HTML = `<!doctype html><html><head>
<link rel="stylesheet" href="/_astro/index.abc.css">
<link rel="icon" href="/favicon.svg">
<link rel="preconnect" href="//fonts.example.com">
<script type="module" src="/_astro/page.def.js"></script>
</head><body>
<img src="/_astro/logo.111.png" srcset="/_astro/logo.111.png 1x, /_astro/logo@2x.222.png 2x" alt="">
<a href="resources/skeleton.zip">skeleton</a>
<a href="resources/notes.pdf#page=2">notes</a>
<a href="https://example.com">external</a>
<a href="mailto:x@example.com">mail</a>
<a href="#intro">anchor</a>
</body></html>`

// The relative URL a file at `referrerDest` uses to reach a generated asset.
const assetUrl = (referrerDest: string, ref: string): string =>
  relUrl(referrerDest, destFor(ref))

// The map used to relocate references from the page's index.html.
const fromHtml = (ref: string): string => assetUrl("index.html", ref)

test("findRootRefs finds only root-absolute href/src/srcset, unique and in order", () => {
  assert.deepEqual(findRootRefs(HTML), [
    "/_astro/index.abc.css",
    "/favicon.svg",
    "/_astro/page.def.js",
    "/_astro/logo.111.png",
    "/_astro/logo@2x.222.png",
  ])
})

test("findRootRefs ignores protocol-relative, external, mailto, anchors", () => {
  const refs = findRootRefs(HTML)
  assert.ok(!refs.some((r) => r.startsWith("//")))
  assert.ok(!refs.includes("https://example.com"))
  assert.ok(!refs.includes("mailto:x@example.com"))
  assert.ok(!refs.includes("#intro"))
})

test("destFor buckets assets by file type", () => {
  // CSS and JS land at the root, next to index.html.
  assert.equal(destFor("/_astro/index.abc.css"), "index.abc.css")
  assert.equal(destFor("_astro/page.def.js"), "page.def.js")
  // Everything else, images included, goes under assets/.
  assert.equal(destFor("/_astro/logo.111.png"), "assets/logo.111.png")
  assert.equal(destFor("/_astro/pic.222.webp"), "assets/pic.222.webp")
  assert.equal(destFor("/favicon.svg"), "assets/favicon.svg")
  // Everything else (fonts and the like) goes under assets/.
  assert.equal(destFor("/_astro/inter.woff2"), "assets/inter.woff2")
  assert.equal(destFor("/_astro/math.woff"), "assets/math.woff")
})

test("assetUrl gives a root file the relative URL of a bucketed target", () => {
  assert.equal(
    assetUrl("index.html", "/_astro/index.abc.css"),
    "./index.abc.css",
  )
  assert.equal(
    assetUrl("index.html", "/_astro/logo.111.png"),
    "./assets/logo.111.png",
  )
  assert.equal(
    assetUrl("index.html", "/_astro/inter.woff2"),
    "./assets/inter.woff2",
  )
  // A CSS file, itself at the root, reaches a font in assets/.
  assert.equal(
    assetUrl("index.abc.css", "/_astro/inter.woff2"),
    "./assets/inter.woff2",
  )
})

test("rewriteHtml routes each reference to its bucket, leaves others", () => {
  const out = rewriteHtml(HTML, fromHtml)
  assert.match(out, /href="\.\/index\.abc\.css"/)
  assert.match(out, /href="\.\/assets\/favicon\.svg"/)
  assert.match(out, /src="\.\/page\.def\.js"/)
  assert.match(out, /src="\.\/assets\/logo\.111\.png"/)
  assert.match(
    out,
    /srcset="\.\/assets\/logo\.111\.png 1x, \.\/assets\/logo@2x\.222\.png 2x"/,
  )
  // untouched
  assert.match(out, /href="\/\/fonts\.example\.com"/)
  assert.match(out, /href="https:\/\/example\.com"/)
  assert.match(out, /href="mailto:x@example\.com"/)
  assert.match(out, /href="#intro"/)
  // no root-absolute refs survive in attributes
  assert.equal((out.match(/(?:href|src)="\/[^/]/g) || []).length, 0)
})

test("findCssRefs finds root-absolute url() targets, quoted or not", () => {
  const css = `@font-face{src:url(/_astro/a.woff2) format("woff2")}
.x{background:url("/_astro/b.png")}
.y{background:url('/_astro/c.png')}
.z{background:url(./local.png)}
.w{background:url(https://x/y.png)}`
  assert.deepEqual(findCssRefs(css), [
    "/_astro/a.woff2",
    "/_astro/b.png",
    "/_astro/c.png",
  ])
})

test("rewriteCss routes fonts and images to assets/, keeps data URIs", () => {
  const cssDest = destFor("/_astro/index.abc.css")
  const map = (ref: string): string => assetUrl(cssDest, ref)
  const css = `@font-face{src:url(/_astro/a.woff2)}.x{background:url("/_astro/b.png")}`
  assert.equal(
    rewriteCss(css, map),
    `@font-face{src:url(./assets/a.woff2)}.x{background:url("./assets/b.png")}`,
  )
  // data: and already-relative URLs are left alone
  const css2 = `.i{background:url("data:image/svg+xml,<svg/>")}.k{background:url(./keep.png)}`
  assert.equal(rewriteCss(css2, map), css2)
})

test("findJsRefs and rewriteJs handle /_astro/ string literals", () => {
  const js = `const a=new URL("/_astro/img.abc.png",import.meta.url);import"/_astro/chunk.def.js";const b='/keep/not-astro'`
  assert.deepEqual(findJsRefs(js), [
    "/_astro/img.abc.png",
    "/_astro/chunk.def.js",
  ])
  const jsDest = destFor("/_astro/page.def.js")
  const map = (ref: string): string => assetUrl(jsDest, ref)
  assert.equal(
    rewriteJs(js, map),
    `const a=new URL("./assets/img.abc.png",import.meta.url);import"./chunk.def.js";const b='/keep/not-astro'`,
  )
})

test("isImage detects images by extension", () => {
  assert.ok(isImage("/_astro/logo.111.png"))
  assert.ok(isImage("resources/pic.JPG"))
  assert.ok(!isImage("/_astro/index.abc.css"))
  assert.ok(!isImage("resources/skeleton.zip"))
})

test("sourceStem strips the content hash and extension", () => {
  // Astro emits `<stem>.<hash>.<ext>`; the hash may hold `-` and `_`.
  assert.equal(
    sourceStem("/_astro/nessie_eat_sushirant.B-rr3GHk_Z1fz0G0.webp"),
    "nessie_eat_sushirant",
  )
  assert.equal(
    sourceStem("IamProgrammer!.lwGb_z7Q_Z2NTik.webp"),
    "IamProgrammer!",
  )
  // A source name that itself contains dots is preserved.
  assert.equal(sourceStem("/_astro/my.diagram.abc123.webp"), "my.diagram")
  // No hash segment (e.g. a public/ file) -> no stem.
  assert.equal(sourceStem("/favicon.svg"), "")
})

test("mirrorDest keeps a content image in its source folder", () => {
  assert.equal(
    mirrorDest("resources", "/_astro/pic.abc.webp"),
    "resources/pic.abc.webp",
  )
  assert.equal(
    mirrorDest("resources/deep", "_astro/pic.abc.webp"),
    "resources/deep/pic.abc.webp",
  )
  // Source at the content root -> the zip root, next to index.html.
  assert.equal(mirrorDest("", "/_astro/cover.abc.webp"), "cover.abc.webp")
})

test("relUrl gives the relative URL from one destination to another", () => {
  assert.equal(
    relUrl("index.html", "resources/pic.abc.webp"),
    "./resources/pic.abc.webp",
  )
  assert.equal(relUrl("index.html", "index.abc.css"), "./index.abc.css")
  // A CSS file at the root reaching a font under assets/.
  assert.equal(
    relUrl("index.abc.css", "assets/inter.woff2"),
    "./assets/inter.woff2",
  )
})

test("findLiteralRefs finds relative links, skips absolute/scheme/anchor", () => {
  assert.deepEqual(findLiteralRefs(HTML), [
    "resources/skeleton.zip",
    "resources/notes.pdf#page=2",
  ])
  const refs = findLiteralRefs(HTML)
  assert.ok(!refs.some((r) => r.startsWith("/")))
  assert.ok(!refs.includes("https://example.com"))
  assert.ok(!refs.includes("mailto:x@example.com"))
  assert.ok(!refs.includes("#intro"))
})

test("rewriteHtml leaves relative author links untouched", () => {
  const out = rewriteHtml(HTML, (ref) => assetUrl("index.html", ref))
  assert.match(out, /href="resources\/skeleton\.zip"/)
  assert.match(out, /href="resources\/notes\.pdf#page=2"/)
})

test("inlineModuleScripts inlines module scripts and keeps them modules", () => {
  const html = `<p>a</p><script type="module" src="./page.js"></script><p>b</p>`
  assert.equal(
    inlineModuleScripts(html, (src) =>
      src === "./page.js" ? "const a=1" : undefined,
    ),
    `<p>a</p><script type="module">const a=1</script><p>b</p>`,
  )
})

test("inlineModuleScripts copies the source literally", () => {
  // `$&`, `$1` and "$'" are replacement patterns in String.replace.
  const source = "const s='$&'+\"$1\"+`$'`;x.replace(/a/,'$$')"
  const html = `<script src="./a.js" type="module"></script>`
  assert.equal(
    inlineModuleScripts(html, () => source),
    `<script type="module">${source}</script>`,
  )
})

test("inlineModuleScripts escapes a closing script tag in the source", () => {
  const html = `<script type="module" src="./a.js"></script>`
  assert.equal(
    inlineModuleScripts(html, () => `const t="</script>"`),
    `<script type="module">const t="<\\/script>"</script>`,
  )
})

test("inlineModuleScripts leaves classic and unreadable scripts alone", () => {
  const html =
    `<script src="./classic.js"></script>` +
    `<script type="module" src="https://cdn.example.com/x.js"></script>`
  assert.equal(
    inlineModuleScripts(html, (src) =>
      src.startsWith("https:") ? undefined : "x",
    ),
    html,
  )
})

test("poster is found and rewritten like src", () => {
  const html = `<video src="media/clip.mp4" poster="media/still.png"></video><video poster="/_astro/p.1.png"></video>`
  assert.deepEqual(findLiteralRefs(html), ["media/clip.mp4", "media/still.png"])
  assert.deepEqual(findRootRefs(html), ["/_astro/p.1.png"])
  assert.match(rewriteHtml(html, fromHtml), /poster="\.\/assets\/p\.1\.png"/)
})
