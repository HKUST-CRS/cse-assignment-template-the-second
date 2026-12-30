// @ts-check
import { satteri } from "@astrojs/markdown-satteri"
import { defineConfig } from "astro/config"
import { githubAlerts } from "./src/lib/alerts"
import { externalLinks } from "./src/lib/external-links"
import { temmlMath } from "./src/lib/math"
import { packagePages } from "./src/integrations/package-pages"

// https://astro.build/config
export default defineConfig({
  outDir: "./dist/site",
  // Always emit a real shared stylesheet file so each page's zip can link it.
  build: { inlineStylesheets: "never" },
  integrations: [packagePages()],
  markdown: {
    shikiConfig: {
      themes: { light: "github-light", dark: "github-dark" },
    },
    processor: satteri({
      // gfm (tables, footnotes, task lists) and frontmatter are on by default.
      features: { math: true },
      mdastPlugins: [githubAlerts, temmlMath],
      hastPlugins: [externalLinks],
    }),
  },
})
