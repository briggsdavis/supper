import { useEffect } from "react"

const INTERACTIVE = "a, button, [role='button'], input, select, textarea, label, summary"
const NODES = 14 // points in the liquid body; the head leads and each one chases the one ahead
const RADIUS = 6
// Longest gap between neighbouring nodes, so a fast flick streaks ~120px at most.
const MAX_LINK = 9
// Share of the spring's lag and overshoot the head keeps.
const SPRING = 0

type Node = { x: number; y: number }

// Smooth closed outline through the left edge, round the tail, back up the right edge and round
// the head, drawn with quadratic curves through midpoints so the body reads as one liquid drop.
function outline(ctx: CanvasRenderingContext2D, nodes: Node[], radii: number[]) {
  const left: Node[] = []
  const right: Node[] = []
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[Math.max(0, i - 1)]
    const b = nodes[Math.min(nodes.length - 1, i + 1)]
    let dx = b.x - a.x
    let dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    dx /= len
    dy /= len
    const r = radii[i]
    left.push({ x: nodes[i].x - dy * r, y: nodes[i].y + dx * r })
    right.push({ x: nodes[i].x + dy * r, y: nodes[i].y - dx * r })
  }
  const ring = [...left, ...right.reverse()]
  ctx.beginPath()
  const first = ring[0]
  const last = ring[ring.length - 1]
  ctx.moveTo((first.x + last.x) / 2, (first.y + last.y) / 2)
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]
    const q = ring[(i + 1) % ring.length]
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2)
  }
  ctx.closePath()
}

// A chrome drop in place of the system cursor. The head springs after the pointer with a little
// overshoot and the body follows it like liquid, so fast moves pull it into a tapered streak that
// melts back into a round drop when the pointer stops.
export default function ChromeCursor() {
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)")
    if (!fine.matches) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)")
    const root = document.documentElement

    // It's a popover so it can sit in the top layer, above modal dialogs as well as the page.
    const layer = document.createElement("div")
    layer.className = "supper-cursor-layer"
    layer.setAttribute("aria-hidden", "true")
    const canPopover = "showPopover" in layer
    if (canPopover) layer.popover = "manual"
    const canvas = document.createElement("canvas")
    canvas.className = "supper-cursor-canvas"
    layer.append(canvas)
    const ctx = canvas.getContext("2d")!
    document.body.append(layer)
    const raise = () => {
      if (!canPopover) return
      if (layer.matches(":popover-open")) layer.hidePopover()
      layer.showPopover()
    }
    raise()
    root.classList.add("supper-cursor-on")

    let dpr = 1
    const size = () => {
      dpr = Math.min(devicePixelRatio, 2)
      canvas.width = Math.round(innerWidth * dpr)
      canvas.height = Math.round(innerHeight * dpr)
      wake()
    }

    // Re-raise above any dialog that opens later, so the cursor never hides behind it.
    const dialogs = new MutationObserver((records) => {
      if (records.some((r) => r.target instanceof HTMLDialogElement && r.target.open)) raise()
    })
    dialogs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] })

    // Select pickers and other popovers also open into the top layer, above the cursor.
    const pickerOpen = () => {
      try {
        return document.querySelector("select:open") !== null
      } catch {
        return false
      }
    }
    const raiseAfterPicker = () =>
      requestAnimationFrame(() => {
        if (pickerOpen()) raise()
      })
    const onToggle = (event: Event) => {
      if (event.target !== layer && (event as ToggleEvent).newState === "open") raise()
    }

    const target = { x: -100, y: -100 }
    const velocity = { x: 0, y: 0 }
    const spring = { x: -100, y: -100 }
    const nodes: Node[] = Array.from({ length: NODES }, () => ({ x: -100, y: -100 }))
    let shown = false
    let hot = false
    let grow = 1
    let raf = 0

    function wake() {
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return
      target.x = event.clientX
      target.y = event.clientY
      if (!shown) {
        for (const n of nodes) {
          n.x = target.x
          n.y = target.y
        }
        velocity.x = velocity.y = 0
        spring.x = target.x
        spring.y = target.y
        shown = true
      }
      hot = !!(event.target as Element | null)?.closest?.(INTERACTIVE)
      wake()
    }
    const onLeave = () => {
      shown = false
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }

    const onOut = (event: PointerEvent) => {
      if (event.relatedTarget === null || event.relatedTarget instanceof HTMLIFrameElement) {
        cancelAnimationFrame(raf)
        raf = 0
        onLeave()
      }
    }

    function frame() {
      raf = 0
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (!shown) return
      const calm = still.matches
      const head = nodes[0]

      if (calm) {
        for (const n of nodes) {
          n.x = target.x
          n.y = target.y
        }
        spring.x = target.x
        spring.y = target.y
      } else {
        // Underdamped spring on the head gives a soft overshoot; the body trails with easing
        // that loosens towards the tail, so the streak bends with the path and then catches up.
        velocity.x = (velocity.x + (target.x - spring.x) * 0.22) * 0.68
        velocity.y = (velocity.y + (target.y - spring.y) * 0.22) * 0.68
        spring.x += velocity.x
        spring.y += velocity.y
        // The head keeps only 20% of the spring's lag and overshoot, so it stays close to the
        // real pointer and doesn't slingshot past it.
        head.x = target.x + (spring.x - target.x) * SPRING
        head.y = target.y + (spring.y - target.y) * SPRING
        for (let i = 1; i < nodes.length; i++) {
          const ease = 0.5 - (i / nodes.length) * 0.22
          nodes[i].x += (nodes[i - 1].x - nodes[i].x) * ease
          nodes[i].y += (nodes[i - 1].y - nodes[i].y) * ease
          const dx = nodes[i].x - nodes[i - 1].x
          const dy = nodes[i].y - nodes[i - 1].y
          const gap = Math.hypot(dx, dy)
          if (gap > MAX_LINK) {
            nodes[i].x = nodes[i - 1].x + (dx / gap) * MAX_LINK
            nodes[i].y = nodes[i - 1].y + (dy / gap) * MAX_LINK
          }
        }
      }
      grow += ((hot ? 1.7 : 1) - grow) * 0.2

      const tail = nodes[nodes.length - 1]
      const reach = Math.hypot(head.x - tail.x, head.y - tail.y)
      const speed = Math.hypot(velocity.x, velocity.y)
      // The head swells a touch with speed, like a drop being flung, and the body thins behind it.
      const r0 = RADIUS * grow * (1 + Math.min(speed * 0.01, 0.25))
      const radii = nodes.map((_, i) => {
        const t = i / (nodes.length - 1)
        return Math.max(0.35, r0 * (1 - t) ** 1.35)
      })

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (reach < 0.5) {
        ctx.beginPath()
        ctx.arc(head.x, head.y, r0, 0, Math.PI * 2)
      } else {
        outline(ctx, nodes, radii)
      }
      const fill = ctx.createLinearGradient(head.x, head.y, tail.x + 0.01, tail.y)
      fill.addColorStop(0, "#f4efe6")
      fill.addColorStop(0.18, "#9fb6dd")
      fill.addColorStop(0.45, "#c98a4a")
      fill.addColorStop(1, "rgba(77, 121, 201, 0)")
      ctx.shadowColor = "rgba(140, 180, 255, 0.35)"
      ctx.shadowBlur = 8
      ctx.fillStyle = fill
      ctx.fill()
      ctx.shadowBlur = 0

      // Chrome head: a dark-to-light body with a specular glint, drawn over the front of the drop.
      const g = ctx.createRadialGradient(
        head.x - r0 * 0.35,
        head.y - r0 * 0.4,
        r0 * 0.05,
        head.x,
        head.y,
        r0,
      )
      g.addColorStop(0, "#ffffff")
      g.addColorStop(0.3, "#e9eef7")
      g.addColorStop(0.62, "#6f86b0")
      g.addColorStop(0.85, "#1a2233")
      g.addColorStop(1, "#c98a4a")
      ctx.beginPath()
      ctx.arc(head.x, head.y, r0, 0, Math.PI * 2)
      ctx.fillStyle = g
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)"
      ctx.stroke()

      const settled =
        reach < 0.1 &&
        speed < 0.02 &&
        Math.abs(target.x - head.x) < 0.1 &&
        Math.abs(target.y - head.y) < 0.1 &&
        Math.abs((hot ? 1.7 : 1) - grow) < 0.005
      if (!settled) raf = requestAnimationFrame(frame)
    }

    size()
    window.addEventListener("resize", size)
    window.addEventListener("pointermove", onMove, { passive: true })
    document.addEventListener("pointerleave", onLeave)
    // Into an iframe (like the email preview) the page stops hearing the mouse, so hide the
    // drop there rather than leave it stuck at the frame's edge. The frame shows the normal
    // pointer.
    document.addEventListener("pointerout", onOut)
    window.addEventListener("blur", onLeave)
    document.addEventListener("pointerdown", raiseAfterPicker, true)
    document.addEventListener("keydown", raiseAfterPicker, true)
    document.addEventListener("toggle", onToggle, true)
    return () => {
      cancelAnimationFrame(raf)
      dialogs.disconnect()
      window.removeEventListener("resize", size)
      window.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerleave", onLeave)
      document.removeEventListener("pointerout", onOut)
      window.removeEventListener("blur", onLeave)
      document.removeEventListener("pointerdown", raiseAfterPicker, true)
      document.removeEventListener("keydown", raiseAfterPicker, true)
      document.removeEventListener("toggle", onToggle, true)
      root.classList.remove("supper-cursor-on")
      layer.remove()
    }
  }, [])
  return null
}
