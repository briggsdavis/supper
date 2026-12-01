import { useEffect } from "react"

const INTERACTIVE = "a, button, [role='button'], input, select, textarea, label, summary"
const TRAIL = 12 // positions kept for the streak; the streak follows the actual path, curves included

// A small chrome dot in place of the system cursor. It stretches along its direction of travel
// and leaves a faint streak along the path it took, then settles back to a round dot.
export default function ChromeCursor() {
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)")
    if (!fine.matches) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)")
    const root = document.documentElement

    // One layer holds the dot and streak. It's a popover so it can sit in the top layer, above
    // modal dialogs (the site popup) as well as the page.
    const layer = document.createElement("div")
    layer.className = "supper-cursor-layer"
    layer.setAttribute("aria-hidden", "true")
    const canPopover = "showPopover" in layer
    if (canPopover) layer.popover = "manual"
    const segments = Array.from({ length: TRAIL - 1 }, () => {
      const seg = document.createElement("div")
      seg.className = "supper-cursor-tail"
      seg.style.opacity = "0"
      layer.append(seg)
      return seg
    })
    const dot = document.createElement("div")
    dot.className = "supper-cursor"
    dot.style.opacity = "0"
    layer.append(dot)
    document.body.append(layer)
    const raise = () => {
      if (!canPopover) return
      if (layer.matches(":popover-open")) layer.hidePopover()
      layer.showPopover()
    }
    raise()
    root.classList.add("supper-cursor-on")

    // Re-raise above any dialog that opens later, so the cursor never hides behind it.
    const dialogs = new MutationObserver((records) => {
      if (records.some((r) => r.target instanceof HTMLDialogElement && r.target.open)) raise()
    })
    dialogs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] })

    const target = { x: -100, y: -100 }
    const pos = { x: -100, y: -100 }
    const trail: { x: number; y: number }[] = []
    let shown = false
    let hot = false
    let grow = 1
    let raf = 0

    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return
      target.x = event.clientX
      target.y = event.clientY
      if (!shown) {
        pos.x = target.x
        pos.y = target.y
        trail.length = 0
        shown = true
        dot.style.opacity = "1"
      }
      hot = !!(event.target as Element | null)?.closest?.(INTERACTIVE)
      wake()
    }
    const onLeave = () => {
      shown = false
      dot.style.opacity = "0"
      for (const seg of segments) seg.style.opacity = "0"
    }

    function frame() {
      raf = 0
      if (!shown) return
      const calm = still.matches
      const px = pos.x
      const py = pos.y
      pos.x += (target.x - pos.x) * (calm ? 1 : 0.42)
      pos.y += (target.y - pos.y) * (calm ? 1 : 0.42)

      const vx = pos.x - px
      const vy = pos.y - py
      const speed = calm ? 0 : Math.hypot(vx, vy)
      const stretch = 1 + Math.min(speed * 0.045, 1.1)
      grow += ((hot ? 1.7 : 1) - grow) * 0.2
      dot.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(${Math.atan2(vy, vx)}rad) scale(${(stretch * grow).toFixed(3)}, ${(grow / Math.sqrt(stretch)).toFixed(3)})`

      // Streak: the last few positions, drawn as short tapered segments that fade with age.
      trail.unshift({ x: pos.x, y: pos.y })
      if (trail.length > TRAIL) trail.length = TRAIL
      let moving = false
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i]
        const a = trail[i]
        const b = trail[i + 1]
        const length = !calm && a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0
        if (length < 0.6) {
          seg.style.opacity = "0"
          continue
        }
        moving = true
        const age = i / segments.length
        seg.style.opacity = (Math.min(1, length / 10) * 0.7 * (1 - age)).toFixed(3)
        seg.style.width = `${(length + 1).toFixed(1)}px`
        seg.style.transform = `translate3d(${a.x}px, ${a.y}px, 0) rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad) scaleY(${(1 - age * 0.8).toFixed(3)})`
      }

      const settled =
        !moving &&
        Math.abs(target.x - pos.x) < 0.1 &&
        Math.abs(target.y - pos.y) < 0.1 &&
        Math.abs((hot ? 1.7 : 1) - grow) < 0.005
      if (settled) trail.length = 0
      else raf = requestAnimationFrame(frame)
    }

    window.addEventListener("pointermove", onMove, { passive: true })
    document.addEventListener("pointerleave", onLeave)
    window.addEventListener("blur", onLeave)
    return () => {
      cancelAnimationFrame(raf)
      dialogs.disconnect()
      window.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerleave", onLeave)
      window.removeEventListener("blur", onLeave)
      root.classList.remove("supper-cursor-on")
      layer.remove()
    }
  }, [])
  return null
}
