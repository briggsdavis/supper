import { useEffect, useRef } from "react"

// Faint analogue TV static behind the whole site.
//
// Kept cheap on purpose, because the page already runs several WebGL scenes: no WebGL here.
// A few noise tiles are generated once, then each frame just tiles one at a random offset into a
// half-resolution 2D canvas (the browser's upscale softens each speck into a round blob, like a
// CRT). It ticks at ~12fps rather than 60, stops while the tab is hidden, and holds a single
// frame for reduced motion. Every 10–15s a darker band rolls down the screen.

const TILE = 160
const TILES = 6
const FPS = 20
const SCALE = 0.5 // canvas pixels per CSS pixel
const BAND_SECONDS = 2.6

function makeTile() {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = TILE
  const ctx = canvas.getContext("2d")!
  const image = ctx.createImageData(TILE, TILE)
  const d = image.data
  for (let y = 0; y < TILE; y++) {
    // Each scanline carries a little shared brightness, so rows smear slightly like real static.
    const line = Math.random() * 0.25
    let prev = 0
    for (let x = 0; x < TILE; x++) {
      const raw = Math.random() + line
      // Speckles, not mush: most pixels dark, bright ones clump with their left neighbour.
      const v = raw > 0.78 ? 1 : raw > 0.6 ? 0.45 + prev * 0.3 : 0
      prev = v
      const i = (y * TILE + x) * 4
      const c = Math.round(v * 235)
      d[i] = c
      d[i + 1] = c
      d[i + 2] = Math.min(255, c + 8)
      d[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

export default function TvStatic() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext("2d", { alpha: false })
    if (!canvas || !ctx) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)")
    const patterns = Array.from({ length: TILES }, () => ctx.createPattern(makeTile(), "repeat")!)

    let raf = 0
    let last = 0
    let nextBand = performance.now() + 4000
    let bandStart = -Infinity
    let first = true

    const size = () => {
      canvas.width = Math.ceil(innerWidth * SCALE)
      canvas.height = Math.ceil(innerHeight * SCALE)
      first = true
      draw(performance.now())
    }

    function draw(now: number) {
      const w = canvas!.width
      const h = canvas!.height
      if (!w || !h) return
      ctx!.setTransform(1, 0, 0, 1, 0, 0)
      // Each new frame only partly covers the last, like phosphor persistence, so the noise
      // shimmers smoothly instead of snapping. The first frame is drawn at full strength.
      ctx!.globalAlpha = first ? 1 : 0.5
      first = false
      ctx!.fillStyle = patterns[Math.floor(Math.random() * TILES)]
      ctx!.translate(-Math.random() * TILE, -Math.random() * TILE)
      ctx!.fillRect(0, 0, w + TILE, h + TILE)
      ctx!.setTransform(1, 0, 0, 1, 0, 0)
      ctx!.globalAlpha = 1

      // The rolling band: a soft dark bar with a slightly brighter leading edge.
      const p = (now - bandStart) / (BAND_SECONDS * 1000)
      if (p >= 0 && p <= 1) {
        const bandH = h * 0.32
        const y = -bandH + p * (h + bandH * 2)
        const g = ctx!.createLinearGradient(0, y - bandH / 2, 0, y + bandH / 2)
        g.addColorStop(0, "rgba(0,0,0,0)")
        g.addColorStop(0.35, "rgba(0,0,0,0.3)")
        g.addColorStop(0.75, "rgba(0,0,0,0.4)")
        g.addColorStop(0.9, "rgba(255,255,255,0.03)")
        g.addColorStop(1, "rgba(0,0,0,0)")
        ctx!.fillStyle = g
        ctx!.fillRect(0, y - bandH / 2, w, bandH)
      }
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame)
      if (now - last < 1000 / FPS) return
      last = now
      if (now >= nextBand) {
        bandStart = now
        nextBand = now + 10000 + Math.random() * 5000
      }
      draw(now)
    }

    const run = () => {
      cancelAnimationFrame(raf)
      raf = 0
      if (still.matches || document.hidden) draw(performance.now())
      else raf = requestAnimationFrame(frame)
    }

    size()
    run()
    window.addEventListener("resize", size)
    document.addEventListener("visibilitychange", run)
    still.addEventListener("change", run)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("resize", size)
      document.removeEventListener("visibilitychange", run)
      still.removeEventListener("change", run)
    }
  }, [])

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full opacity-[0.143] will-change-transform [contain:strict]"
    />
  )
}
