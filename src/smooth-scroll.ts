import Lenis from "lenis"
import "lenis/dist/lenis.css"
import { useEffect } from "react"
import { useLocation } from "react-router"

let lenis: Lenis | null = null

// Site-wide smooth scrolling (wheel and trackpad). Off in the admin, and when the visitor
// prefers reduced motion.
export function useSmoothScroll() {
  const { key, pathname } = useLocation()
  const admin = /^\/admin(?:\/|$)/.test(pathname)

  useEffect(() => {
    if (admin || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    lenis = new Lenis({
      autoRaf: true,
      // A longer, eased glide so the smoothing is felt on trackpads too, not just mouse wheels.
      duration: 1.35,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.9,
      // Leave dialogs, form fields and the home intro to the browser.
      prevent: (node) =>
        document.documentElement.classList.contains("supper-intro") ||
        !!node.closest?.("dialog[open], input, select, textarea, [contenteditable]"),
    })
    document.documentElement.dataset.smoothScroll = "on"
    return () => {
      delete document.documentElement.dataset.smoothScroll
      lenis?.destroy()
      lenis = null
    }
  }, [admin])

  // Route changes jump the scroll position; drop any glide still in flight.
  useEffect(() => {
    lenis?.stop()
    lenis?.start()
  }, [key])
}

export function lockScroll(locked: boolean) {
  if (locked) lenis?.stop()
  else lenis?.start()
  document.documentElement.style.overflow = locked ? "hidden" : ""
}

export function smoothScrollTo(element: HTMLElement) {
  if (lenis) lenis.scrollTo(element)
  else element.scrollIntoView({ behavior: "instant" })
}
