import assert from "node:assert/strict"
import { test } from "node:test"
import { isMediaRef, mediaDirFromArgs, refPath } from "./media-dir.ts"

test("mediaDirFromArgs defaults to media", () => {
  assert.equal(mediaDirFromArgs(["node", "astro", "build", "--force"]), "media")
})

test("mediaDirFromArgs reads both flag forms", () => {
  assert.equal(mediaDirFromArgs(["build", "--media-dir=assets"]), "assets")
  assert.equal(mediaDirFromArgs(["build", "--media-dir", "assets"]), "assets")
})

test("mediaDirFromArgs rejects anything but a single folder name", () => {
  for (const args of [
    ["--media-dir="],
    ["--media-dir"],
    ["--media-dir=a/b"],
    ["--media-dir=.."],
    ["--media-dir=."],
    ["--media-dir", "--force"],
  ]) {
    assert.throws(() => mediaDirFromArgs(args), /single folder name/)
  }
})

test("refPath drops query and fragment, decodes, and normalizes", () => {
  assert.equal(refPath("./media/a%20b.png#x"), "media/a b.png")
  assert.equal(refPath("media/notes.pdf?v=2#page=3"), "media/notes.pdf")
  assert.equal(refPath("media/../skeleton.zip"), "skeleton.zip")
  // Invalid percent-encoding is taken literally.
  assert.equal(refPath("media/100%.png"), "media/100%.png")
})

test("isMediaRef is true only for files inside the media folder", () => {
  assert.ok(isMediaRef("media/pic.png", "media"))
  assert.ok(isMediaRef("./media/sub/clip.mp4", "media"))
  assert.ok(isMediaRef("assets/pic.png", "assets"))
  assert.ok(!isMediaRef("resources/skeleton.zip", "media"))
  assert.ok(!isMediaRef("media", "media"))
  assert.ok(!isMediaRef("mediafiles/pic.png", "media"))
  assert.ok(!isMediaRef("media/../skeleton.zip", "media"))
  assert.ok(!isMediaRef("../media/pic.png", "media"))
})
