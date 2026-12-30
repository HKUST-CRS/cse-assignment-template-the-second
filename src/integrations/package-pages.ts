import { createWriteStream, existsSync, readFileSync } from "node:fs"
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { AstroIntegration, AstroIntegrationLogger } from "astro"
import { type Archiver, ZipArchive } from "archiver"
import { isMediaRef, mediaDirFromArgs, refPath } from "./media-dir"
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
  stripRoot,
  toPosix,
} from "./relocate"

/**
 * After the static build, package every page as its own self-contained,
 * relocatable zip with relative URLs, so the folder can be uploaded to any path
 * on any static host. Each zip holds `index.html` and the site's own generated
 * assets (CSS/JS at the zip root, fonts and the like under `assets/`), plus the page's media: the optimized embedded images and every
 * file the page references in its media folder (`media/` next to `index.md`,
 * or the folder named by `--media-dir`), kept at the path the author used. A
 * reference into the media folder to a file that does not exist fails the
 * build; a relative reference to anything else is left as written, neither
 * checked nor bundled. Also emits `source.zip`.
 *
 * Everything is written beside Astro's `outDir` (`dist/site`), i.e. in `dist/`:
 * `<name>.zip` per page, `source.zip`, and `pages/<name>/`, the unzipped
 * staging folder each page zip is made from (kept for inspection).
 */

const SOURCE_EXCLUDE = ["dist/**", "node_modules/**"]

/** The directories the packager reads from and writes to. */
type Paths = {
  /** The project root; zipped into `source.zip`. */
  root: string
  /** `src/content`: one folder per page. */
  content: string
  /** Astro's build output (`dist/site`). */
  site: string
  /** Where the zips go: the parent of `site` (`dist`). */
  dist: string
  /** The per-page staging folders (`dist/pages`). */
  pages: string
  /** The media folder's name inside each page folder (`media`). */
  mediaDir: string
}

/** Write a zip to `destZip`; `add` queues its entries on the archive. */
function zip(destZip: string, add: (archive: Archiver) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const output = createWriteStream(destZip)
    const archive = new ZipArchive({ zlib: { level: 9 } })
    output.on("close", () => resolve())
    output.on("error", reject)
    archive.on("error", reject)
    archive.pipe(output)
    add(archive)
    archive.finalize()
  })
}

/** Zip a directory so its contents sit at the archive root. */
const zipDir = (srcDir: string, destZip: string): Promise<void> =>
  zip(destZip, (archive) => archive.directory(srcDir, false))

/** Zip a project tree, excluding dotfiles and the given glob patterns. */
const zipTree = (
  cwd: string,
  destZip: string,
  ignore: string[],
): Promise<void> =>
  zip(destZip, (archive) => archive.glob("**/*", { cwd, ignore, dot: false }))

/**
 * Map each source image's stem to the folder (relative to `root`, POSIX, `""`
 * at the root) the author kept it in, so an optimized `/_astro/<stem>.<hash>`
 * image can be relocated back into that same folder inside the zip.
 */
async function scanContentImages(
  root: string,
  dir: string,
  out: Map<string, string>,
  onCollision: (stem: string, a: string, b: string) => void,
): Promise<void> {
  if (!existsSync(dir)) return
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await scanContentImages(root, abs, out, onCollision)
    } else if (isImage(entry.name)) {
      const stem = path.basename(entry.name, path.extname(entry.name))
      const relDir = toPosix(path.relative(root, dir))
      const prior = out.get(stem)
      if (prior !== undefined && prior !== relDir) {
        onCollision(stem, prior, relDir)
      }
      out.set(stem, relDir)
    }
  }
}

/**
 * The generated assets a page needs, as dist-root-relative paths: everything
 * its HTML references, then (breadth-first) everything that CSS and JS
 * reference in turn (fonts, images, chunks). `imported` is the subset that
 * some JS file references.
 */
async function collectAssets(
  html: string,
  site: string,
  onMissing: (rel: string) => void,
): Promise<{ assets: Set<string>; imported: Set<string> }> {
  const assets = new Set<string>()
  const imported = new Set<string>()
  const seen = new Set<string>()
  const pending: string[] = []
  const enqueue = (refs: string[]): void => {
    for (const rel of refs.map(stripRoot)) {
      if (!seen.has(rel)) {
        seen.add(rel)
        pending.push(rel)
      }
    }
  }

  enqueue(findRootRefs(html))
  for (let rel = pending.shift(); rel !== undefined; rel = pending.shift()) {
    const abs = path.join(site, rel)
    if (!existsSync(abs)) {
      onMissing(rel)
      continue
    }
    assets.add(rel)
    if (rel.endsWith(".css")) {
      enqueue(findCssRefs(await readFile(abs, "utf8")))
    } else if (rel.endsWith(".js")) {
      const refs = findJsRefs(await readFile(abs, "utf8"))
      for (const ref of refs) imported.add(stripRoot(ref))
      enqueue(refs)
    }
  }
  return { assets, imported }
}

/**
 * Copy the files the page references in its media folder (e.g.
 * `media/demo.mp4`) into the staging folder at the same relative path, so
 * their literal links keep working. Returns the references into the media
 * folder whose file is `missing`, and the relative references to anything
 * else, which are `excluded`: left as written and not bundled.
 */
async function copyMedia(
  html: string,
  srcDir: string,
  outDir: string,
  mediaDir: string,
): Promise<{ missing: string[]; excluded: string[] }> {
  const missing: string[] = []
  const excluded: string[] = []
  for (const ref of findLiteralRefs(html)) {
    if (!isMediaRef(ref, mediaDir)) {
      excluded.push(ref)
      continue
    }
    // Normalized and inside the media folder, so inside the page folder too.
    const rel = refPath(ref)
    const src = path.join(srcDir, rel)
    if (!existsSync(src)) {
      missing.push(ref)
      continue
    }
    const destPath = path.join(outDir, rel)
    await mkdir(path.dirname(destPath), { recursive: true })
    await copyFile(src, destPath)
  }
  return { missing, excluded }
}

/**
 * Stage one built page in `pages/<name>/` and zip it to `<name>.zip`. Returns
 * a message for every media file that could not be bundled.
 */
async function packagePage(
  name: string,
  htmlPath: string,
  paths: Paths,
  logger: AstroIntegrationLogger,
): Promise<string[]> {
  const html = await readFile(htmlPath, "utf8")
  const srcDir = path.join(paths.content, name)
  const outDir = path.join(paths.pages, name)

  // Where the author kept each source image, so its optimized build output
  // can be relocated back into the same folder in the zip.
  const imageDirs = new Map<string, string>()
  await scanContentImages(srcDir, srcDir, imageDirs, (stem, a, b) =>
    logger.warn(
      `${name}: two source images named "${stem}" (${a || "."}, ${b || "."}); using ${b || "."}`,
    ),
  )

  // A page's own content image keeps the folder the author used; every other
  // referenced asset is one of the site's generated files, bucketed by type.
  // `rel` is dist-root-relative (no leading slash).
  const bucketOf = (rel: string): string => {
    if (isImage(rel) && rel.startsWith("_astro/")) {
      const relDir = imageDirs.get(sourceStem(rel))
      if (relDir !== undefined) return mirrorDest(relDir, rel)
    }
    return destFor(rel)
  }
  /** The relative URL the file staged at `from` uses to reach `ref`. */
  const urlFrom =
    (from: string) =>
    (ref: string): string =>
      relUrl(from, bucketOf(stripRoot(ref)))

  const { assets, imported } = await collectAssets(html, paths.site, (rel) =>
    logger.warn(`${name}: referenced asset not found: /${rel}`),
  )

  // An embedded image (`![alt](path)`) is always bundled, so it is media and
  // must be kept in the media folder like every other bundled file.
  const { mediaDir } = paths
  const problems: string[] = []
  for (const rel of assets) {
    const relDir = rel.startsWith("_astro/")
      ? imageDirs.get(sourceStem(rel))
      : undefined
    if (relDir !== undefined && !isMediaRef(`${relDir}/x`, mediaDir)) {
      problems.push(
        `embedded image "${sourceStem(rel)}" is in ${relDir || "the page folder"}/, ` +
          `not ${mediaDir}/ (move it into ${mediaDir}/)`,
      )
    }
  }

  // Copy the generated assets and content images to their destinations,
  // rewriting the references inside CSS and JS, and guarding against two
  // files landing on one name.
  await mkdir(outDir, { recursive: true })
  const claimed = new Map<string, string>()
  for (const rel of assets) {
    const dest = bucketOf(rel)
    const prior = claimed.get(dest)
    if (prior) {
      logger.warn(
        `${name}: ${rel} and ${prior} both map to ${dest}; overwriting`,
      )
    }
    claimed.set(dest, rel)

    const src = path.join(paths.site, rel)
    const destPath = path.join(outDir, dest)
    await mkdir(path.dirname(destPath), { recursive: true })
    if (rel.endsWith(".css")) {
      const css = await readFile(src, "utf8")
      await writeFile(destPath, rewriteCss(css, urlFrom(dest)))
    } else if (rel.endsWith(".js")) {
      const js = await readFile(src, "utf8")
      await writeFile(destPath, rewriteJs(js, urlFrom(dest)))
    } else {
      await copyFile(src, destPath)
    }
  }

  // Point index.html at the staged assets, then fold its module scripts into
  // the page (they are read back from the staging folder, so their own
  // references are already relative to the zip root, where index.html sits).
  // Author-written relative links are left untouched; the media files among
  // their targets are copied below.
  const inlined = new Set<string>()
  const staged = inlineModuleScripts(
    rewriteHtml(html, urlFrom("index.html")),
    (src) => {
      const dest = path.posix.normalize(src.split(/[?#]/)[0])
      if (!claimed.has(dest) || !dest.endsWith(".js")) return undefined
      inlined.add(dest)
      // Sync read: this runs inside a String.replace callback.
      return readFileSync(path.join(outDir, dest), "utf8")
    },
  )
  await writeFile(path.join(outDir, "index.html"), staged)

  // An inlined script's file is dead weight unless another script imports it.
  const importedDests = new Set([...imported].map(bucketOf))
  for (const dest of inlined) {
    if (!importedDests.has(dest)) await rm(path.join(outDir, dest))
  }

  const { missing, excluded } = await copyMedia(html, srcDir, outDir, mediaDir)
  for (const ref of missing) problems.push(`${ref} (no such file)`)
  if (excluded.length > 0) {
    logger.info(
      `${name}: not in ${mediaDir}/, left as written and not bundled: ${excluded.join(", ")}`,
    )
  }

  await zipDir(outDir, path.join(paths.dist, `${name}.zip`))
  logger.info(`packaged ${name}.zip`)
  return problems.map((message) => `${name}: ${message}`)
}

export function packagePages(): AstroIntegration {
  let root = ""
  let content = ""
  // Where the zips go: the parent of Astro's `outDir` (`dist/site` -> `dist`).
  let dist = ""
  // `media`, or the folder named by `--media-dir=<name>` on the command line
  // (Astro's CLI ignores the flag, so it is read from `process.argv` here).
  let mediaDir = ""

  return {
    name: "package-pages",
    hooks: {
      "astro:config:done": ({ config }) => {
        root = fileURLToPath(config.root)
        content = path.join(fileURLToPath(config.srcDir), "content")
        dist = path.dirname(path.resolve(fileURLToPath(config.outDir)))
        mediaDir = mediaDirFromArgs(process.argv)
      },

      "astro:build:start": async ({ logger }) => {
        logger.info(`media folder is "${mediaDir}"`)
        // Clear the previous build's staging folders and zips.
        await rm(path.join(dist, "pages"), { recursive: true, force: true })
        if (existsSync(dist)) {
          for (const entry of await readdir(dist)) {
            if (entry.endsWith(".zip")) {
              await rm(path.join(dist, entry), { force: true })
            }
          }
        }
      },

      "astro:build:done": async ({ dir, pages, logger }) => {
        const site = fileURLToPath(dir)
        const paths: Paths = {
          root,
          content,
          site,
          dist,
          pages: path.join(dist, "pages"),
          mediaDir,
        }

        // Media that cannot be bundled; the build fails listing every problem.
        const problems: string[] = []
        for (const { pathname } of pages) {
          // The route maps `src/content/<name>/` to `/<name>/` (`index` to `/`).
          const name = pathname.replace(/\/+$/, "") || "index"
          const htmlPath = path.join(site, pathname, "index.html")
          if (!existsSync(htmlPath)) {
            logger.warn(`no index.html for "${pathname}", skipping`)
            continue
          }
          problems.push(...(await packagePage(name, htmlPath, paths, logger)))
        }

        if (problems.length > 0) {
          throw new Error(
            `package-pages: ${problems.length} problem(s) with media in ` +
              `the "${mediaDir}" folder:\n` +
              problems.map((m) => `  - ${m}`).join("\n") +
              `\nEvery file referenced in ${mediaDir}/ must exist next to its ` +
              `index.md. Add the file, or move the link's target out of ` +
              `${mediaDir}/ if it should not be bundled.`,
          )
        }

        await zipTree(root, path.join(dist, "source.zip"), SOURCE_EXCLUDE)
        logger.info("packaged source.zip")
      },
    },
  }
}
