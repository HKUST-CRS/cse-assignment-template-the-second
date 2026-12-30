# Developer documentation

This document explains how the template is built and how to extend it. It is
for people working on the template itself. Page authors only need the
[README](./README.md).

The original design brief lives in
`docs/superpowers/specs/2026-09-13-assignment-pipeline-design.md`; this file
reflects the code as it stands.

## Table of contents

- [What this project is](#what-this-project-is)
- [Architecture at a glance](#architecture-at-a-glance)
- [The build pipeline, end to end](#the-build-pipeline-end-to-end)
- [File-by-file reference](#file-by-file-reference)
- [Design decisions and invariants](#design-decisions-and-invariants)
- [How to develop](#how-to-develop)
- [Testing](#testing)
- [Gotchas](#gotchas)

## What this project is

An [Astro](https://astro.build/) static site that turns each
`src/content/<name>/index.md` into its **own independent page**, then packages
each page as a **self-contained, relocatable zip**. "Independent" is a hard
rule: pages share one layout, stylesheet, and script, but there are no
cross-links, no landing index, and no navigation between them. A page is
rendered so its zip can be unzipped into any folder on any static host and work
with no build step and no network access.

The Markdown processor is [Sätteri](https://satteri.bruits.org/), wired in
through `@astrojs/markdown-satteri`. Styling is
[github-markdown-css](https://github.com/sindresorhus/github-markdown-css) plus
a small hand-written layer. Fonts are self-hosted from npm.

## Architecture at a glance

Three concerns, kept separate:

1. **Content model** — a content collection (`src/content.config.ts`) globs
   `*/index.md`, validates each file's frontmatter, and exposes the folder name
   as the page id. One dynamic route (`src/pages/[...page].astro`) emits one
   HTML page per entry.
2. **Rendering** — Sätteri parses the Markdown with three custom plugins
   (`src/lib/`) for alerts, math, and external links, plus Astro's built-in
   Shiki highlighting. A shared layout and components (`src/layouts/`,
   `src/components/`) wrap the rendered body with the header, sidebar, and theme
   toggle. Styles live in `src/styles/`.
3. **Packaging** — a local Astro integration (`src/integrations/`) runs after
   the static build, rewrites each page's absolute asset URLs to relative ones,
   places the site's generated assets by type, copies the page's media (the
   images and files it references in its `media/` folder) to the paths the
   author used, and zips each page. The URL-rewriting logic is isolated in pure,
   unit-tested helpers.

## The build pipeline, end to end

```
src/content/<name>/index.md
        │  glob + zod schema         (src/content.config.ts)
        ▼
  content collection entry (id = <name>, validated frontmatter)
        │  getStaticPaths + render() (src/pages/[...page].astro)
        ▼
  Sätteri render  ── alerts / math / external-links plugins (src/lib/)
        │          ── Shiki dual-theme code highlighting
        │          ── heading ids + image processing (adapter defaults)
        ▼
  Layout.astro  ── Head, Sidebar, ThemeToggle, styles
        ▼
  dist/site/<name>/index.html   +   /_astro/* hashed assets   (astro build)
        │  package-pages integration, astro:build:done
        ▼
  dist/<name>.zip   (index.html + CSS/JS at root, fonts in assets/,
                     the page's images and bundled files in media/)
  dist/pages/<name>/ (the unzipped staging folder behind each zip)
  dist/source.zip   (the project source)
  dist/site/        (kept intact for `npm run preview`)
```

`render(doc)` returns both the `Content` component and a `headings` array
(`{ depth, slug, text }[]`). The adapter appends its own plugins for heading
ids, image collection, and Shiki, so those are not re-implemented here.

## File-by-file reference

### Configuration

- **`astro.config.ts`** — sets `outDir` to `dist/site`, forces
  `build.inlineStylesheets: "never"` so a real shared CSS file is always
  emitted, registers the `packagePages()` integration, and configures the
  Sätteri processor: `features.math`, the three mdast/hast plugins, and Shiki's
  light/dark themes.
- **`src/content.config.ts`** — the `docs` collection. Globs `*/index.md`
  under `src/content` (so the id is the folder name), and defines the
  frontmatter schema with `astro/zod`. A shared `person` sub-schema backs both
  `maintainers` and `pageCreatedBy`. Fields: `courseCode?`, `courseName?`,
  `assignmentCode?`, `assignmentName` (required), `maintainers[]`,
  `pageCreatedBy[]`, `links[]`.
- **`tsconfig.json`** — extends Astro's strict config; `@/*` maps to `src/*`.
  `contentMappers` registers `@astrojs/ts-content-mapper`, which lets
  TypeScript 7's own `tsc` type-check `.astro` files; `npm run check` runs
  `astro sync` (to generate the content types) and then
  `tsc --noEmit --runExternalCode` (the flag is TypeScript's opt-in for running
  a content mapper), replacing `astro check`, which does not support
  TypeScript 7.
- **`biome.json`** — lint and format. Two-space indent, 80 columns, double
  quotes; `.astro` files are formatted (full HTML support). `**/*.svg`, `dist`,
  `.astro`, the generated `src/styles/github-markdown-theme.css`, and
  `src/content` (authored Markdown and media files, not source) are excluded.
  Biome also formats Markdown, so `README.md`, this file and the spec under
  `docs/` are checked by `npm run check` too.
- **`package.json`** — scripts (`dev`, `build`, `preview`, `check`, `lint`,
  `format`, `test`, `gen:theme`) and dependencies. `build` runs
  `astro build --force`. Every script runs under either **npm** or **bun**
  (`npm run <script>` or `bun run <script>`); both run it on Node.js, which
  `test` and `gen:theme` also call directly. Each has its own lockfile,
  `package-lock.json` for `npm install` and `bun.lock` for `bun install`; after
  changing a dependency, update both (`npm install --package-lock-only` and
  `bun install`) and commit them together. `engines` requires Node ≥ 22.23.4,
  the minimum Astro supports.

### Routing and layout

- **`src/pages/[...page].astro`** — the only route. `getStaticPaths` maps every
  collection entry to a path (the `index` entry becomes `/`, everything else
  becomes `/<name>/`). It renders the doc, filters `headings` to depth 2–3, and
  passes `doc.data` plus those headings to the layout. It never reads any doc
  but its own.
- **`src/layouts/Layout.astro`** — imports the six stylesheets in order
  (space, fonts, global, code, alert, math), builds the course line (a
  paragraph above the `<h1>`, so the outline starts at the title) and heading
  from frontmatter, and lays out `<main>` (the rendered body) beside `<aside>`
  (the sidebar).
- **`src/components/Head.astro`** — `<title>` from
  `courseCode assignmentCode - assignmentName` (absent parts omitted), an empty
  `data:` favicon so a relocated page never requests `/favicon.ico`, and an
  inline script that, before first paint, sets `data-theme` (stored choice,
  else system preference) and adds the `js` class to `<html>` so the table of
  contents can start collapsed without a flash.
- **`src/components/Sidebar.astro`** — renders four optional sections in
  order: **On this page** (table of contents), **Links**, then **Page
  maintainers** and **Page created by**. Each empty section is omitted. The TOC
  is built by `buildTocTree` (`src/lib/toc.ts`): every h2 is a section, and its
  following h3s become that section's tasks. Top-level sections are always
  listed; a section's tasks are revealed only while it is being read. Its
  prop types are derived from the collection schema. The behaviour lives in
  `src/scripts/`, which the component's one `<script>` imports.
- **`src/scripts/drawer.ts`** — `initDrawer`: below the 1024px breakpoint the
  sidebar is an off-canvas drawer, opened by the menu button and closed by its
  own button, the backdrop, Escape, or picking a section. State is kept in
  `data-sidebar-*` attributes on `<body>`.
- **`src/scripts/scroll-spy.ts`** — `initScrollSpy`: a throttled `scroll`
  listener finds the last content heading above an activation line (20% down
  the viewport, descending to the bottom edge over the final screenful so short
  tail sections are still stepped through), marks it with `aria-current`, adds
  `is-active` to its section, and scrolls the active entry into view within the
  sidebar pane. Reveal is entirely scroll-driven — there is no click-to-toggle.
  Without JavaScript (`html.js` absent) every task stays visible.
- **`src/components/ThemeToggle.astro`** — the fixed top-right button. Imports
  `moon.svg`/`sun.svg` as inline Astro SVG components and toggles `data-theme`
  on the root, persisting the choice to `localStorage`.

### Markdown plugins (`src/lib/`)

- **`alerts.ts`** — an mdast plugin. A blockquote whose first line is
  `[!NOTE|TIP|IMPORTANT|WARNING|CAUTION]` becomes
  `<div class="markdown-alert markdown-alert-<kind>">` with a title paragraph
  (octicon SVG read from `src/assets/icons/` at module load + label), matching
  the markup GitHub emits so github-markdown-css styles it. Text after the
  marker on the same line is an optional custom title, shown as `Kind — Title`
  and HTML-escaped (it is author text placed into a raw-HTML node). Other
  blockquotes are untouched.
- **`math.ts`** — an mdast plugin rendering `$…$` and `$$…$$` to MathML with
  Temml at build time. Display math is wrapped in a `<math-display>` element so
  it can be centered and made scrollable. Requires `features.math`. Invalid
  LaTeX does not fail the build; Temml renders the source in its error colour.
- **`external-links.ts`** — a hast plugin. Any `<a>` whose `href` is
  `http(s)://` gets `target="_blank"` and `rel="noreferrer noopener"`.
- **`toc.ts`** — not a plugin, but a pure helper used by `Sidebar.astro`.
  `buildTocTree` groups the route's flat h2/h3 list into sections (each h2 with
  its following h3s), so the sidebar can render and reveal them as a tree. Unit
  tested in `toc.test.ts`.

### Packaging integration (`src/integrations/`)

- **`relocate.ts`** — pure, unit-tested helpers, no I/O:
  - `findRootRefs` / `findCssRefs` / `findJsRefs` locate root-absolute
    references in HTML, CSS `url(...)`, and JS `/_astro/...` string literals;
    `findLiteralRefs` locates relative author links (`media/x.zip`) in HTML,
    skipping root-absolute, scheme, protocol-relative, and anchor references.
    The HTML finders and `rewriteHtml` read the `href`, `src`, `poster` and
    `srcset` attributes.
  - `destFor(ref)` decides a generated asset's zip destination by extension:
    `.css`/`.js`/`.mjs` → the zip root, everything else (fonts and the like) →
    `assets/`.
  - `toPosix(p)` and `stripRoot(ref)` are the small path helpers shared with
    `package-pages.ts`: forward slashes on any platform, and a root-absolute
    reference as a dist-root-relative path.
  - `sourceStem(ref)` recovers the original file stem from an emitted
    `<stem>.<hash>.<ext>` name, and `mirrorDest(relDir, ref)` places a content
    image's emitted file back inside `relDir` — together they keep an optimized
    image in the folder the author used. `isImage(ref)` tests by extension.
  - `relUrl(referrerDest, targetDest)` returns the relative URL from one
    destination to another.
  - `rewriteHtml` / `rewriteCss` / `rewriteJs` apply a mapping function to every
    root-absolute reference (leaving `data:` URIs, protocol-relative, external,
    `mailto:`, relative, and anchor links alone).
  - `inlineModuleScripts(html, read)` replaces each external
    `<script type="module" src>` with an inline module script (browsers will
    not fetch a module script over `file://`), keeping it a module so it stays
    deferred and scoped.
- **`media-dir.ts`** — pure, unit-tested helpers for the media folder rule:
  `mediaDirFromArgs(argv)` reads `--media-dir=<name>` (default `media`,
  rejecting anything but a single folder name), `refPath(ref)` turns a relative
  reference into a normalized, decoded file path, and `isMediaRef(ref,
  mediaDir)` says whether that path is inside the media folder.
- **`package-pages.ts`** — the integration. Its paths come from the Astro
  config: pages are read from `<srcDir>/content`, and everything is written
  beside `outDir` (`dist/site`), i.e. into `dist/`.
  - `astro:config:done` resolves the paths and the media folder name
    (`mediaDirFromArgs(process.argv)`: Astro's CLI ignores flags it does not
    know, so `--media-dir` is read here directly).
  - `astro:build:start` deletes `dist/pages/` and any leftover `dist/*.zip`.
  - `astro:build:done` calls `packagePage` for every emitted page, which: scans
    the source folder (`src/content/<name>/`) so each optimized image can be
    relocated back into its source folder (`bucketOf`: content image → mirror
    the source folder, otherwise `destFor`); computes the breadth-first closure
    of generated assets (`collectAssets`: HTML → CSS/JS → fonts/images), warning
    and skipping any that do not exist; copies each to its destination in the
    staging folder `dist/pages/<name>/` (rewriting CSS/JS, byte-copying others);
    writes the rewritten `index.html` with its module scripts inlined; copies
    each file the page references in its media folder (`copyMedia`) to the same
    relative path; and zips the staging folder to `dist/<name>.zip`. A reference
    into the media folder whose file does not exist, and an embedded image kept
    outside the media folder, are collected and, once every page is checked,
    fail the build with the full list. Relative references to anything else are
    left as written and listed in the log. Collision guards warn if two files
    land on one name. Finally it zips the project source to `dist/source.zip`.
    `dist/site/` (for `npm run preview`) and `dist/pages/` (for inspecting a
    package) are left in place.

### Styles (`src/styles/`)

- **`space.css`** — the fluid [Utopia](https://utopia.fyi/) space scale:
  `--space-4xs` … `--space-3xl`, the one-up pairs (`--space-s-m`, …), a custom
  pair (`--space-s-xl`), and the layout tokens built on them (`--page-padding`,
  `--column-gap`, …). Every margin, padding, gap and offset in the other
  stylesheets uses these tokens.
- **`global.css`** — imports github-markdown-css and the generated theme file,
  then adds the page chrome: font-stack overrides (Inter / JetBrains Mono), the
  centered column and responsive grid, the sidebar classes (`.maintainers`,
  `.toc`, `.links`, `.sidebar-note`), the theme-toggle button, and the inline
  text-color classes (`.red`, `.green`, `.blue`, `.purple`, `.yellow`,
  `.gray`), each mapped to a github-markdown-css semantic variable so it adapts
  to the theme.
- **`github-markdown-theme.css`** — **generated**; see `scripts/`. Do not edit.
- **`code.css`** — makes Shiki's dual-theme output follow `data-theme` and uses
  github-markdown-css's muted background for code blocks.
- **`alert.css`** — a small margin on the alert-title octicon.
- **`math.css`** — the `<math-display>` block (centered, horizontally
  scrollable) and the math font.
- **`fonts.css`** — `@import`s the self-hosted fontsource packages and defines
  `--font-math`.

### Other

- **`src/assets/icons/`** — the alert octicons (`note`, `tip`, `important`,
  `warning`, `caution`) read by `alerts.ts`, plus `moon`/`sun` for the toggle.
- **`scripts/gen-markdown-theme.ts`** — regenerates
  `src/styles/github-markdown-theme.css`. github-markdown-css's combined
  stylesheet only follows `prefers-color-scheme`; this script lifts its light
  and dark variable blocks and re-emits them under
  `:root[data-theme="…"] .markdown-body`, whose higher specificity lets the
  toggle override the system preference. Run `npm run gen:theme` after upgrading
  the package.

## Design decisions and invariants

Respect these when changing the code; several are load-bearing.

- **Pages are independent.** No cross-page links, no shared navigation, no
  landing list. The route reads only its own doc.
- **Assets are always real files, never inlined stylesheets.**
  `inlineStylesheets: "never"` guarantees a shared CSS file exists for the
  packager to relocate.
- **Scripts are inline modules in a packaged page.** Astro inlines small
  `<script>`s itself, and the packager inlines any that it left external, so a
  page also works when opened from an extracted folder over `file://`.
- **Spacing comes from the Utopia scale.** Margins, padding, gaps and offsets
  use the `--space-*` tokens in `space.css`, never a literal length, so spacing
  is fluid without per-breakpoint overrides. The one breakpoint (1024px)
  switches the layout between the sticky column and the drawer; it is repeated
  in `global.css`, `Sidebar.astro`'s `<noscript>` style and `drawer.ts`, since
  a media query cannot read a custom property.
- **`data-theme` is always set** before first paint, so every theme-dependent
  rule keys on `:root[data-theme="…"]` only, never on a bare media query.
- **The zip layout has two rules:** the site's _generated_ assets go by type —
  `index.html` and CSS/JS at the root, everything else (in practice, the
  fonts) under `assets/` (in `destFor`); a page's _media_ stays in its media
  folder at the path the author used — an embedded image from `media/pic.jpg`
  is optimized to `media/pic.HASH.webp`, and a linked file at `media/x.zip` is
  copied to `media/x.zip` (in `package-pages`'s `bucketOf` and `copyMedia`).
  Every image a page shows is media, so there is no separate folder for
  images. Both rewriters derive their URLs from these, so they stay in sync.
- **Only the media folder is bundled, and everything in it must exist.** The
  folder (`media/`, or `--media-dir`) is the author's statement of what ships
  with the page. A relative reference outside it is never checked or copied,
  because that file may be hosted or moved independently of the page; what a
  zip contains therefore never depends on what else happens to be on disk.
- **Every URL in a packaged page is relative.** After a build, a page zip must
  contain no root-absolute `href`/`src` or `url(/…)`. The `relocate` tests
  cover the rewriters; check a real build by grepping `dist/pages/<name>/`.
- **The build always runs `--force`** to clear Astro's content cache, which
  tracks Markdown but not the images it references; without it, replacing an
  image would leave the built page stale.
- **`github-markdown-theme.css` is generated.** Edit the generator, not the
  output.

## How to develop

**Run locally.** `npm run dev` (or `bun run dev`) serves each page at
`http://localhost:4321/<name>/` with hot reload. Editing Markdown or a component
reloads automatically. (Build with `npm run build` or `bun run build`.)

**Add a page.** Create `src/content/<name>/index.md` with frontmatter (only
`assignmentName` is required) and an optional `media/` folder for its images
and bundled files. No code change is needed; `<name>` becomes the URL and the
zip name.

**Add a frontmatter field.** Extend the schema in `src/content.config.ts`, then
thread the value from `Astro.props`/`doc.data` through `Layout.astro` to
whichever component renders it. Editing the schema **requires a dev server
restart** (the collection config is read once at startup); restart and, if
types look stale, clear `.astro/` first.

**Add a Markdown feature.** Write a Sätteri plugin in `src/lib/` (`mdast` for
source-level transforms, `hast` for rendered-HTML transforms), register it in
`astro.config.ts` under `mdastPlugins`/`hastPlugins`, and add a test that drives
it through `markdownToHtml` from `satteri`. The plugin context API
(`setProperty`, `prependChild`, `replaceNode`, `report`, …) is typed in
`node_modules/satteri/dist/mdast/mdast-visitor.d.ts`.

**Change styling or the theme.** Page chrome goes in `global.css`. Spacing
should use a `--space-*` token from `space.css` (a one-up pair such as
`--space-s-m` where it should open up on wide screens); keep literal lengths for
sizes, borders and type. Colors should prefer github-markdown-css semantic
variables (e.g. `--fgColor-danger`) so they work in both themes. After upgrading
github-markdown-css, run `npm run gen:theme` and commit the regenerated file.

**Change the output layout.** For the site's generated assets, edit `destFor` in
`relocate.ts` (and its tests). For where a page's media lands, edit `bucketOf`
and `copyMedia` in `package-pages.ts`. The copy loop and the URL rewriter both
derive from these, so they stay in sync.

**Upgrade dependencies.** `satteri` must stay on the version range that
`@astrojs/markdown-satteri` depends on, so both resolve to one copy: the
plugins in `src/lib/` are defined with `satteri`'s types and run by the
adapter's engine, and two copies fail the type check. Check
`node_modules/@astrojs/markdown-satteri/package.json` before bumping it.

**Before committing.** Run `npm run check` (types + lint/format) and `npm test`.

## Testing

Unit tests use Node's built-in runner (`node:test` + `node:assert/strict`) and
run via `npm test` (`node --test "src/**/*.test.ts"`). Node strips
types, so `.ts` tests run directly with no tsx/ts-node.

- **`src/lib/alerts.test.ts`**, **`src/lib/math.test.ts`** — drive the plugins
  through `markdownToHtml` and assert on the emitted HTML.
- **`src/lib/toc.test.ts`** — covers `buildTocTree`: h3s grouped under their h2,
  h2s with no children, a stray leading h3, and empty input.
- **`src/integrations/media-dir.test.ts`** — covers the media folder rule: the
  `--media-dir` flag (both forms, the default, rejected values), `refPath`
  normalization, and which references `isMediaRef` counts as media.
- **`src/integrations/relocate.test.ts`** — cover the pure URL/bucket helpers:
  which references are found (root-absolute and relative author links), how each
  generated file type is bucketed, how `sourceStem`/`mirrorDest` place a content
  image back in its source folder, that `data:`/relative/external URLs are
  left alone, and that module scripts are inlined literally.

The packaging integration itself has no unit test; verify it by building and
inspecting `dist/pages/<name>/` (the unzipped package: confirm no 404s and no
root-absolute references remain).

## Gotchas

- **Schema edits need a dev-server restart** (see above). Markdown and component
  edits do not.
- **A missing media file fails the build; other relative links are not
  checked.** An embedded image (`![](media/x.png)`) is optimized and placed at
  `media/x.HASH.webp`; a linked file (`[skeleton](media/x.zip)`) is copied
  verbatim to `media/x.zip` (a relative `link` in the frontmatter `links` is
  treated the same, since the packager scans the rendered HTML, sidebar
  included). If a reference into `media/` names a file that does not exist in
  `src/content/<name>/media/`, or an embedded image is kept outside `media/`,
  the build fails and names every offender. A relative link elsewhere
  (`downloads/x.zip`, `../shared/x.zip`) is kept as written and never bundled,
  so it only works once that file is uploaded beside the page.
- **Relative links only resolve in the packaged output.** `dist/site/` (and so
  `npm run preview`) contains each page's HTML but not its media files; check
  links in `dist/pages/<name>/` or the zip.
- **Unknown frontmatter keys are silently dropped** by the zod schema. If a
  field you added does not appear, confirm it is in the schema and passed
  through the layout.
- **Do not import `temml/dist/Temml-STIX2.css`.** It references a font the
  package does not ship, which breaks the Vite build. The math font is set in
  `math.css` instead.
