import { useEffect } from "react"

const INTERACTIVE = "a, button, [role='button'], input, select, textarea, label, summary"

// A small chrome dot in place of the system cursor. It stretches along its direction of travel
// and leaves a faint streak when moving quickly, then settles back to a round dot.
export default function ChromeCursor() {
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)")
    if (!fine.matches) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)")
    const root = document.documentElement

    const dot = document.createElement("div")
    const tail = document.createElement("div")
    dot.className = "supper-cursor"
    tail.className = "supper-cursor-tail"
    for (const el of [tail, dot]) {
      el.setAttribute("aria-hidden", "true")
      el.style.opacity = "0"
      document.body.append(el)
    }
    root.classList.add("supper-cursor-on")

    const target = { x: -100, y: -100 }
    const pos = { x: -100, y: -100 }
    const lag = { x: -100, y: -100 }
    let shown = false
    let hot = false
    let grow = 1
    let raf = 0

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return
      target.x = event.clientX
      target.y = event.clientY
      if (!shown) {
        pos.x = lag.x = target.x
        pos.y = lag.y = target.y
        shown = true
        dot.style.opacity = "1"
      }
      hot = !!(event.target as Element | null)?.closest?.(INTERACTIVE)
      wake()
    }
    const onLeave = () => {
      shown = false
      dot.style.opacity = "0"
      tail.style.opacity = "0"
    }

    // The loop only runs while the dot is catching up; it sleeps once everything has settled.
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const frame = () => {
      raf = 0
      if (!shown) return
      const calm = still.matches
      const px = pos.x
      const py = pos.y
      pos.x += (target.x - pos.x) * (calm ? 1 : 0.42)
      pos.y += (target.y - pos.y) * (calm ? 1 : 0.42)
      lag.x += (pos.x - lag.x) * 0.2
      lag.y += (pos.y - lag.y) * 0.2

      const vx = pos.x - px
      const vy = pos.y - py
      const speed = calm ? 0 : Math.hypot(vx, vy)
      const angle = Math.atan2(vy, vx)
      const stretch = 1 + Math.min(speed * 0.045, 1.1)
      grow += ((hot ? 1.7 : 1) - grow) * 0.2
      dot.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(${angle}rad) scale(${(stretch * grow).toFixed(3)}, ${(grow / Math.sqrt(stretch)).toFixed(3)})`

      const dx = pos.x - lag.x
      const dy = pos.y - lag.y
      const length = calm ? 0 : Math.hypot(dx, dy)
      tail.style.opacity = length > 4 ? Math.min(0.8, (length - 4) / 60).toFixed(3) : "0"
      tail.style.width = `${length.toFixed(1)}px`
      tail.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(${Math.atan2(-dy, -dx)}rad)`

      const settled =
        Math.abs(target.x - pos.x) < 0.1 &&
        Math.abs(target.y - pos.y) < 0.1 &&
        length < 0.5 &&
        Math.abs((hot ? 1.7 : 1) - grow) < 0.005
      if (!settled) raf = requestAnimationFrame(frame)
    }

    window.addEventListener("pointermove", onMove, { passive: true })
    document.addEventListener("pointerleave", onLeave)
    window.addEventListener("blur", onLeave)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerleave", onLeave)
      window.removeEventListener("blur", onLeave)
      root.classList.remove("supper-cursor-on")
      dot.remove()
      tail.remove()
    }
  }, [])
  return null
}
