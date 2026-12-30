/**
 * The off-canvas sidebar drawer used below the wide-layout breakpoint: opened
 * by the menu button, closed by its own button, the backdrop, Escape, or
 * picking a section. On wide screens the sidebar is a plain sticky column and
 * none of this applies. See the drawer rules in `global.css`.
 */
export function initDrawer(drawer: HTMLElement): void {
  const openButton = document.querySelector<HTMLButtonElement>(".sidebar-open")
  const closeButton = drawer.querySelector<HTMLButtonElement>(".sidebar-close")
  if (!openButton || !closeButton) return

  const body = document.body
  // The drawer only exists below this breakpoint (matches global.css).
  const wide = window.matchMedia("(min-width: 1024px)")
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)")

  // State is kept in data attributes on <body>, not classes: a state class
  // could collide with an element class (the menu button is `.sidebar-open`)
  // and apply that element's rules to the whole body.
  const isOpen = (): boolean => body.hasAttribute("data-sidebar-open")

  // The slide transition is enabled only for the duration of a
  // button-driven change (see `data-sidebar-animating` in global.css), so
  // a breakpoint crossing that also moves the drawer snaps instead. The
  // attribute is dropped when the transform transition ends; the timer is
  // a backstop for when no transition runs.
  let animationTimer: number | undefined
  const endAnimation = (): void => {
    window.clearTimeout(animationTimer)
    body.removeAttribute("data-sidebar-animating")
  }
  const animate = (): void => {
    if (reduceMotion.matches) return
    body.setAttribute("data-sidebar-animating", "")
    window.clearTimeout(animationTimer)
    animationTimer = window.setTimeout(endAnimation, 300)
  }
  drawer.addEventListener("transitionend", (event) => {
    if (event.target === drawer && event.propertyName === "transform") {
      endAnimation()
    }
  })

  // Focus moves with `preventScroll` so it never scrolls the page: on
  // open, the target is still sliding in from off-screen.
  const open = (): void => {
    if (wide.matches) return
    animate()
    body.setAttribute("data-sidebar-open", "")
    openButton.setAttribute("aria-expanded", "true")
    closeButton.focus({ preventScroll: true })
  }

  // `restoreFocus` returns focus to the button that opened the drawer,
  // except when the close came from following a section link.
  const close = (restoreFocus = true): void => {
    animate()
    body.removeAttribute("data-sidebar-open")
    openButton.setAttribute("aria-expanded", "false")
    if (restoreFocus) openButton.focus({ preventScroll: true })
  }

  openButton.addEventListener("click", open)
  for (const el of document.querySelectorAll("[data-sidebar-close]")) {
    el.addEventListener("click", () => close())
  }
  for (const link of drawer.querySelectorAll(".toc a")) {
    link.addEventListener("click", () => close(false))
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) close()
  })

  // Crossing the breakpoint in either direction resets the drawer without
  // animating, so a stale open state (and its scroll lock) never carries
  // across layouts and the resize itself never slides anything.
  wide.addEventListener("change", () => {
    endAnimation()
    body.removeAttribute("data-sidebar-open")
    openButton.setAttribute("aria-expanded", "false")
  })
}
