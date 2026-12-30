/**
 * Table-of-contents scroll spy. As the reader scrolls, the section they are
 * in expands, the others collapse, and the current heading is marked with
 * `aria-current`. Progressive enhancement: the tree renders fully expanded,
 * and this only runs when JavaScript and the headings are present.
 *
 * `pane` is the scrolling sidebar; the active entry is kept in view inside it.
 */
export function initScrollSpy(pane: HTMLElement): void {
  const toc = pane.querySelector<HTMLElement>(".toc")
  if (!toc) return

  const linkFor = new Map<string, HTMLAnchorElement>()
  for (const a of toc.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
    linkFor.set(decodeURIComponent(a.hash.slice(1)), a)
  }
  const sections = [...toc.querySelectorAll<HTMLElement>(".toc-section")]
  // Only headings that have a matching sidebar entry drive the active state,
  // so deeper headings (h4) leave their parent section highlighted.
  const headings = [
    ...document.querySelectorAll<HTMLElement>("main :is(h2, h3)[id]"),
  ].filter((el) => linkFor.has(el.id))

  if (headings.length > 0) {
    // Scroll the active link into view within the pane only, never the page:
    // adjusting the pane's own scrollTop cannot move the window.
    const revealInPane = (link: HTMLElement): void => {
      const bounds = pane.getBoundingClientRect()
      const item = link.getBoundingClientRect()
      if (item.top < bounds.top) {
        pane.scrollTop -= bounds.top - item.top + 8
      } else if (item.bottom > bounds.bottom) {
        pane.scrollTop += item.bottom - bounds.bottom + 8
      }
    }

    let current: string | null = null
    const activate = (id: string | null): void => {
      if (id === current) return
      current = id
      for (const a of linkFor.values()) a.removeAttribute("aria-current")
      const link = id ? linkFor.get(id) : undefined
      const section = link?.closest<HTMLElement>(".toc-section") ?? null
      for (const s of sections) s.classList.toggle("is-active", s === section)
      if (link) {
        link.setAttribute("aria-current", "true")
        revealInPane(link)
      }
    }

    // Active = the last heading whose top has passed the activation line.
    // The line sits ~20% down the viewport, but over the final screenful it
    // descends toward the bottom edge: the last sections can never be scrolled
    // up to a fixed line (there is nothing left to scroll), so without this
    // the highlight would freeze on one entry and then snap to the last,
    // instead of stepping through short tail sections (Changelog, FAQ, …).
    const update = (): void => {
      const vh = window.innerHeight
      const maxScroll = document.documentElement.scrollHeight - vh
      let line = vh * 0.2
      if (maxScroll >= vh) {
        const into = (window.scrollY - (maxScroll - vh)) / vh
        line += vh * 0.8 * Math.min(1, Math.max(0, into))
      }
      let activeId = headings[0].id
      for (const el of headings) {
        if (el.getBoundingClientRect().top <= line) activeId = el.id
        else break
      }
      activate(activeId)
    }

    // A throttled scroll listener drives it, so every scroll position is
    // covered (including the bottom of the page, which an IntersectionObserver
    // keyed on the top band would miss).
    let ticking = false
    const onScroll = (): void => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        update()
      })
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll, { passive: true })
    update()
  }
}
