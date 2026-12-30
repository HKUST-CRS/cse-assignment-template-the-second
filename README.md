# CSE Assignment Template

A template for writing university course assignment descriptions in Markdown and
building them into modern, self-contained static web pages.

Every page lives in its own folder under `src/content/`, holding an `index.md`
and an optional `media/` folder for that page's images and bundled files. Each
folder becomes its own **independent** page that shares one layout, sidebar,
stylesheet, and script with the others. The build packages each page as a
standalone zip with **relative URLs**, so a page can be uploaded to any folder
on any static host without a build step at deploy time.

## Requirements

- [Node.js](https://nodejs.org/) 22.23.4 or newer.
- A package manager: **npm** (ships with Node.js) or [Bun](https://bun.sh/).
  Every script works with either; Bun still runs them on Node.js.

Install dependencies once, with whichever you use:

```bash
npm install   # uses package-lock.json
bun install   # uses bun.lock
```

The commands below are written with `npm`; `bun run <script>` works the same
way (for example `bun run dev`, `bun run build`).

## Writing a page

Add a folder to `src/content/` containing an `index.md`. The **folder name**
becomes the URL and the output file name:

| Folder                       | URL      | Zip              |
| ---------------------------- | -------- | ---------------- |
| `src/content/pa1/index.md`   | `/pa1/`  | `dist/pa1.zip`   |
| `src/content/lab3/index.md`  | `/lab3/` | `dist/lab3.zip`  |
| `src/content/index/index.md` | `/`      | `dist/index.zip` |

Each `index.md` starts with YAML frontmatter (only `assignmentName` is
required), followed by the page body in Markdown.

**Start from [`src/content/guide/index.md`](./src/content/guide/index.md).**
It is a working page that uses every frontmatter field and every supported
Markdown feature (headings, text formatting, links, images, lists, callouts,
code, tables, math, footnotes), each explained next to its source. Copy the
folder, rename it, and delete what you do not need. `sample` is a shorter,
realistic assignment page.

### Media and linked files

Put a page's images, and any files that must ship with the page (skeleton code,
test cases, PDFs, videos), in a `media/` folder next to its `index.md` (for
example `src/content/pa1/media/diagram.png`). The `media/` folder is the only
one the build bundles:

- A reference into `media/` **must exist**: the file is bundled into that
  page's zip at the same path, and the build fails if it is missing. An
  embedded image must always be kept in `media/`.
- A relative reference to anything else (for example `downloads/skeleton.zip`)
  is left exactly as written. The build neither checks it nor bundles it, and
  lists it in the build log; use it for files that are uploaded or moved
  separately from the page.

A page folder without media needs no `media/` folder.

## Developing

Start a local preview server with hot-reloading:

```bash
npm run dev   # or: bun run dev
```

It serves each page at `http://localhost:4321/<name>/`. Editing a Markdown file
updates the preview, and adding a new file adds a new page.

## Building

```bash
npm run build   # or: bun run build
```

This writes, into `dist/`:

- `dist/<name>.zip` for every page: a self-contained, relocatable site with all
  references using relative URLs. Upload the contents of a zip to any folder on
  any static host.
- `dist/pages/<name>/`: the unzipped contents of each page's zip, for
  inspecting a package without extracting it.
- `dist/source.zip`: the project source, for sharing (excludes `node_modules`,
  `dist`, and dotfiles).
- `dist/site/`: the full multi-page build, used by `npm run preview`.

The bundled folder is named `media` by default. To use another name for one
build, pass `--media-dir`:

```bash
npm run build -- --media-dir=assets   # npm needs the extra `--`
bun run build --media-dir=assets
```

The name applies to every page in that build and must be a single folder name.
The build log prints the folder in use.

## Checking

```bash
npm run check   # type check (tsc) + biome (lint & format)
npm run lint    # biome only
npm run format  # apply biome formatting
npm test        # unit tests for the markdown plugins and packaging
```

## More

For the architecture, a file-by-file reference, the design rules, and how to
extend the template, see [DOCS.md](./DOCS.md).
