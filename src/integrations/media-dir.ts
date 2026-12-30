import path from "node:path"

/**
 * The media folder: the one folder in each page's source folder
 * (`src/content/<name>/media/`) whose files a page may depend on. A relative
 * reference into it must exist at build time and is bundled into the page's
 * zip; any other relative reference is left as written, neither checked nor
 * copied, because the file it names may be hosted or moved elsewhere.
 *
 * The folder is named `media` unless the build is run with
 * `--media-dir=<name>`. Pure helpers, kept separate so they can be unit-tested
 * without a build.
 */

export const DEFAULT_MEDIA_DIR = "media"

const FLAG = "--media-dir"

/** A single folder name: no separators, not `.` or `..`, no leading dash. */
const isFolderName = (value: string): boolean =>
  /^[^/\\]+$/.test(value) &&
  value !== "." &&
  value !== ".." &&
  !value.startsWith("-")

/**
 * The media folder named on the command line (`--media-dir=<name>` or
 * `--media-dir <name>`), or the default when the flag is absent. Throws when
 * the flag is present without a usable single folder name.
 */
export function mediaDirFromArgs(argv: readonly string[]): string {
  let value: string | undefined
  for (const [i, arg] of argv.entries()) {
    if (arg === FLAG) value = argv[i + 1] ?? ""
    else if (arg.startsWith(`${FLAG}=`)) value = arg.slice(FLAG.length + 1)
  }
  if (value === undefined) return DEFAULT_MEDIA_DIR
  if (!isFolderName(value)) {
    throw new Error(
      `${FLAG} needs a single folder name (for example ${FLAG}=media), got "${value}"`,
    )
  }
  return value
}

/**
 * The file path a relative reference names, relative to the page folder: the
 * query and fragment dropped, percent-escapes decoded, and `.`/`..` segments
 * resolved (`./media/a%20b.png#x` -> `media/a b.png`).
 */
export function refPath(ref: string): string {
  const raw = ref.split(/[?#]/)[0]
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    // Not valid percent-encoding: take the reference literally.
  }
  return path.posix.normalize(decoded)
}

/** Whether a relative reference names a file inside the media folder. */
export function isMediaRef(ref: string, mediaDir: string): boolean {
  return refPath(ref).startsWith(`${mediaDir}/`)
}
