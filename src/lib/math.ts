import type { Html } from "mdast"
import { defineMdastPlugin } from "satteri"
import temml from "temml"

/**
 * Render `$…$` and `$$…$$` to MathML at build time with Temml. Requires
 * `features.math` on the Sätteri processor. Display math is wrapped in a
 * `<math-display>` custom element so it can be centred and made scrollable.
 *
 * Invalid LaTeX does not fail the build: Temml (`throwOnError: false`) renders
 * the source in its error colour, so the mistake is visible on the page.
 */

const render = (latex: string, displayMode: boolean): Html => {
  const mathml = temml.renderToString(latex, {
    displayMode,
    throwOnError: false,
  })
  return {
    type: "html",
    value: displayMode ? `<math-display>${mathml}</math-display>` : mathml,
  }
}

export const temmlMath = defineMdastPlugin({
  name: "temml-math",
  inlineMath: (node) => render(node.value, false),
  math: (node) => render(node.value, true),
})
