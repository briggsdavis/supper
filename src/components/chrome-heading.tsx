import { useEffect, useRef } from "react"
import {
  createChromeHeading,
  HEADING_BLEED,
  type HeadingLayout,
} from "../effects/chrome-heading.ts"

const pointer = { x: 0, y: 0, t: -Infinity }
if (typeof window !== "undefined") {
  window.addEventListener(
    "pointermove",
    (e) => {
      pointer.x = e.clientX
      pointer.y = e.clientY
      pointer.t = performance.now()
    },
    { passive: true },
  )
}

// How strongly the cursor steers the light and tilt.
const POINTER = 0.75

const clamp = (v: number) => Math.max(-1, Math.min(1, v))

// Measures where the browser actually laid out each word, so the chrome glyphs land on the text.
function measure(span: HTMLSpanElement) {
  const node = span.firstChild
  if (!(node instanceof Text)) return null
  const style = getComputedStyle(span)
  const fontPx = parseFloat(style.fontSize)
  const font = `${style.fontWeight} ${fontPx}px ${style.fontFamily}`
  const letterSpacing = style.letterSpacing === "normal" ? 0 : parseFloat(style.letterSpacing)
  const upper = style.textTransform === "uppercase"

  const ctx = document.createElement("canvas").getContext("2d")!
  ctx.font = font
  const m = ctx.measureText("H")
  const ascent = m.fontBoundingBoxAscent
  const content = ascent + m.fontBoundingBoxDescent

  const range = document.createRange()
  const raw: {
    text: string
    left: number
    baseline: number
    right: number
    top: number
    bottom: number
  }[] = []
  for (const match of node.data.matchAll(/\S+/g)) {
    range.setStart(node, match.index)
    range.setEnd(node, match.index + match[0].length)
    const r = range.getBoundingClientRect()
    const baseline = r.top + (r.height - content) / 2 + ascent
    raw.push({
      text: upper ? match[0].toUpperCase() : match[0],
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      baseline,
    })
  }
  if (!raw.length) return null
  const left = Math.min(...raw.map((w) => w.left))
  const top = Math.min(...raw.map((w) => w.top))
  const layout: HeadingLayout = {
    words: raw.map((w) => ({ text: w.text, x: w.left - left, baseline: w.baseline - top })),
    width: Math.max(...raw.map((w) => w.right)) - left,
    height: Math.max(...raw.map((w) => w.bottom)) - top,
    fontPx,
    font,
    letterSpacing,
  }
  return { layout, left, top }
}

export default function ChromeHeading({ text, className }: { text: string; className?: string }) {
  const hostRef = useRef<HTMLHeadingElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const host = hostRef.current!
    const span = textRef.current!
    const canvas = document.createElement("canvas")
    canvas.setAttribute("aria-hidden", "true")
    canvas.className = "pointer-events-none absolute block mix-blend-screen"
    const scene = createChromeHeading(canvas)
    if (!scene) return
    host.appendChild(canvas)

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let ready = false
    let alive = true
    let raf = 0
    let visible = true
    const light = { x: 0, y: 0 }
    const start = performance.now()

    const draw = (now: number) => {
      const rect = canvas.getBoundingClientRect()
      const t = still ? 0 : (now - start) / 1000
      let tx = 0
      let ty = 0
      if (!still && now - pointer.t < 2500) {
        tx = clamp(((pointer.x - rect.left) / rect.width) * 2 - 1) * POINTER
        ty = clamp(1 - ((pointer.y - rect.top) / rect.height) * 2) * POINTER
      } else if (!still) {
        tx = Math.cos(t * 0.3) * 0.5
        ty = Math.sin(t * 0.45) * 0.5
      }
      light.x += (tx - light.x) * 0.06
      light.y += (ty - light.y) * 0.06
      scene.render(t, light.x, light.y)
    }

    const layout = () => {
      if (!alive) return
      const measured = measure(span)
      if (!measured) return
      const hostRect = host.getBoundingClientRect()
      const pad = HEADING_BLEED * measured.layout.fontPx
      const width = measured.layout.width + pad * 2
      const height = measured.layout.height + pad * 2
      Object.assign(canvas.style, {
        left: `${measured.left - hostRect.left - pad}px`,
        top: `${measured.top - hostRect.top - pad}px`,
        width: `${width}px`,
        height: `${height}px`,
      })
      const dpr = Math.min(devicePixelRatio, 2)
      scene.resize(Math.round(width * dpr), Math.round(height * dpr))
      scene.setLayout(measured.layout)
      draw(performance.now())
      if (!ready) {
        ready = true
        span.style.color = "transparent"
      }
    }

    let pending = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(layout)
    })
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
    })

    const font = getComputedStyle(span)
    document.fonts
      .load(`${font.fontWeight} ${font.fontSize} ${font.fontFamily}`, text)
      .catch(() => {})
      .then(() => {
        if (!alive) return
        layout()
        ro.observe(host)
        io.observe(canvas)
        if (still) return
        const frame = (now: number) => {
          raf = requestAnimationFrame(frame)
          if (visible && ready) draw(now)
        }
        raf = requestAnimationFrame(frame)
      })

    return () => {
      alive = false
      cancelAnimationFrame(raf)
      cancelAnimationFrame(pending)
      ro.disconnect()
      io.disconnect()
      scene.dispose()
      canvas.remove()
      span.style.color = ""
    }
  }, [text])

  return (
    <h1 ref={hostRef} className={`relative ${className ?? ""}`}>
      <span ref={textRef}>{text}</span>
    </h1>
  )
}
