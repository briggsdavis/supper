const TILE = 160
const TILES = 6
const FPS = 20
export const SCALE = 0.5

type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

export type StaticMessage = {
  canvas?: OffscreenCanvas
  width?: number
  height?: number
  playing?: boolean
}

function makeTile() {
  const canvas = new OffscreenCanvas(TILE, TILE)
  const ctx = canvas.getContext("2d")!
  const image = ctx.createImageData(TILE, TILE)
  const d = image.data
  for (let y = 0; y < TILE; y++) {
    const line = Math.random() * 0.25
    let prev = 0
    for (let x = 0; x < TILE; x++) {
      const raw = Math.random() + line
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

export function createStatic(canvas: OffscreenCanvas | HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { alpha: false }) as Ctx | null
  if (!ctx) return null
  const patterns = Array.from({ length: TILES }, () => ctx.createPattern(makeTile(), "repeat")!)
  let timer: ReturnType<typeof setTimeout> | undefined
  let first = true

  const draw = () => {
    const { width: w, height: h } = canvas
    if (!w || !h) return
    ctx.globalAlpha = first ? 1 : 0.5
    first = false
    ctx.fillStyle = patterns[Math.floor(Math.random() * TILES)]
    ctx.setTransform(1, 0, 0, 1, -Math.random() * TILE, -Math.random() * TILE)
    ctx.fillRect(0, 0, w + TILE, h + TILE)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  }

  const tick = () => {
    draw()
    timer = setTimeout(tick, 1000 / FPS)
  }

  return (m: StaticMessage) => {
    if (m.width !== undefined && m.height !== undefined) {
      canvas.width = m.width
      canvas.height = m.height
      first = true
      draw()
    }
    if (m.playing !== undefined) {
      clearTimeout(timer)
      if (m.playing) tick()
    }
  }
}
