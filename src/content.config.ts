import { glob } from "astro/loaders"
import { defineCollection } from "astro:content"
import { z } from "astro/zod"

const person = z.object({
  name: z.string(),
  email: z.email().optional(),
  note: z.string().optional(),
})

// An absolute URL (`https://…`), or a path relative to the page's `index.md`,
// treated the same as a plain Markdown link: a path into the media folder
// (`media/skeleton.zip`) must exist and is bundled into the page's zip; any
// other relative path is kept as written and not bundled. Root-absolute paths
// (`/…`) are rejected: they would break once the zip is uploaded to a
// subfolder.
const linkTarget = z.union([z.url(), z.string().regex(/^(?![/#])[^\s:]+$/)], {
  error: "Expected an absolute URL (https://…) or a path relative to index.md",
})

const docs = defineCollection({
  loader: glob({ base: "./src/content", pattern: "*/index.md" }),
  schema: z.object({
    courseCode: z.string().optional(),
    courseName: z.string().optional(),
    assignmentCode: z.string().optional(),
    assignmentName: z.string(),
    maintainers: z.array(person).default([]),
    pageCreatedBy: z.array(person).default([]),
    links: z
      .array(
        z.object({
          name: z.string(),
          link: linkTarget,
          note: z.string().optional(),
        }),
      )
      .default([]),
  }),
})

export const collections = { docs }
