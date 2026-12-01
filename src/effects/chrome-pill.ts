import { PRISM_COAT } from "./chrome-cutlery.ts"
import { HEAD, link, QUAD_VERT } from "./chrome-lens.ts"

// The disc's prism coat without the fine scratch pass: under the pill's blur it isn't visible,
// and it's the most expensive part of the shader.
const PILL_COAT = PRISM_COAT.replace("float sc = scratches(l.xy + l.z * 0.5);", "float sc = 0.0;")
if (PILL_COAT === PRISM_COAT) console.warn("chrome-pill: scratch pass not stripped")

// A raymarched chrome pill with the disc's prism coat. One WebGL context renders every button:
// each visible button gets drawn into the shared canvas, then copied into its own 2D canvas.

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uRes;
uniform vec2 uHalf;
uniform float uSeed;
uniform float uHover;
uniform float uLay;
${HEAD.replace("const float CAM = 3.2;", "const float CAM = 9.0;")}

float plate(float d, float z, float h, float r) {
  vec2 w = vec2(d + r, abs(z) - h + r);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r;
}

float stadium(vec2 p, vec2 b) {
  vec2 q = abs(p) - vec2(b.x - b.y, 0.0);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - b.y;
}

// Slow drift so the pill and its reflections are never quite still, plus a small lean
// toward the pointer.
vec3 space(vec3 p) {
  float t = uTime + uSeed * 7.3;
  vec2 lean = clamp(uLight, -1.0, 1.0);
  p.yz = rot(0.09 * sin(t * 0.37) + lean.y * 0.1 + 0.12) * p.yz;
  p.xz = rot((0.05 * sin(t * 0.29 + 1.3) - lean.x * 0.06) / max(uHalf.x, 1.0)) * p.xz;
  return p;
}

float map(vec3 p) {
  vec3 q = space(p);
  return plate(stadium(q.xy, uHalf), q.z, 0.17, 0.14) * 0.9;
}

${PILL_COAT}

vec3 normalAt(vec3 p) {
  vec2 k = vec2(1.0, -1.0) * 0.0008;
  return normalize(k.xyy * map(p + k.xyy) + k.yyx * map(p + k.yyx) + k.yxy * map(p + k.yxy) + k.xxx * map(p + k.xxx));
}

vec3 shade(vec3 pos, vec3 rd) {
  vec3 n = normalAt(pos);
  vec3 l = space(pos);
  // A soft swell across the face, like the disc's pressed rings.
  float edge = 1.0 - smoothstep(0.0, uHalf.y, -stadium(l.xy, uHalf));
  float run = uHalf.x - uHalf.y;
  vec2 off = l.xy - vec2(clamp(l.x, -run, run), 0.0);
  vec3 radial = vec3(off / (length(off) + 1e-3), 0.0);
  n = normalize(n + 0.18 * edge * radial + 0.04 * vec3(sin(l.x * 2.1 + uTime * 0.2), sin(l.y * 3.0), 0.0));
  // Each button sees the environment from its own angle, so neighbours never reflect alike.
  vec3 V = -rd;
  mat2 spin = rot(uSeed * 2.39996);
  mat2 roll = rot(0.35 * sin(uSeed * 1.7));
  n.xy = spin * n.xy;
  V.xy = spin * V.xy;
  n.yz = roll * n.yz;
  V.yz = roll * V.yz;
  vec3 col = prism(l * vec3(0.55, 0.9, 1.0) + vec3(uSeed * 0.37, uSeed * 0.21, 0.0), n, V, 0.05);
  // Darker than the disc so the label reads clearly on top.
  return col * (0.4 + 0.16 * uHover);
}

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uRes.x / uRes.y, 1.0);
  vec3 ro = vec3(0.0, 0.0, CAM);
  vec3 rd = normalize(vec3(p, -CAM));
  float px = 2.0 / (uRes.y * CAM);
  // Start just in front of the pill and stop just behind it, measured along z.
  float t = (CAM - 1.0) / -rd.z;
  float prevD = 1e9;
  float prevT = t;
  float cover = 0.0;
  float edge = 0.0;
  bool hit = false;
  for (int i = 0; i < 100; i++) {
    float d = map(ro + rd * t);
    if (d < 0.25 * px * t) {
      hit = true;
      break;
    }
    if (cover == 0.0 && d > prevD && prevD < px * prevT) {
      cover = 1.0 - prevD / (px * prevT);
      edge = prevT;
    }
    prevD = d;
    prevT = t;
    t += d;
    if (ro.z + rd.z * t < -1.0) break;
  }
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  if (hit) {
    col = shade(ro + rd * t, rd);
    alpha = 1.0;
  } else if (cover > 0.0) {
    col = shade(ro + rd * edge, rd);
    alpha = cover;
  }
  col = 1.0 - exp(-col * 1.15);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.35);
  outColor = vec4(col * alpha, alpha);
}`

type Item = {
  drawn: boolean
  lastDraw: number
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  host: HTMLElement
  seed: number
  visible: boolean
  hover: number
  light: { x: number; y: number }
}

const pointer = { x: 0, y: 0, moved: false }
const items = new Set<Item>()
const byCanvas = new Map<Element, Item>()
let nextSeed = Math.floor(Math.random() * 8)
let engine: ReturnType<typeof createEngine> | null | undefined
let raf = 0
let last = 0
let resize: ResizeObserver | undefined
let seen: IntersectionObserver | undefined
const reduced =
  typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null

function createEngine() {
  const canvas = document.createElement("canvas")
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    preserveDrawingBuffer: true,
  })
  if (!gl) return null
  let program: WebGLProgram
  try {
    program = link(gl, QUAD_VERT, FRAG)
  } catch (error) {
    console.error(error)
    return null
  }
  const quad = gl.createVertexArray()
  gl.bindVertexArray(quad)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.useProgram(program)
  const u = (name: string) => gl.getUniformLocation(program, name)
  const U = {
    res: u("uRes"),
    half: u("uHalf"),
    seed: u("uSeed"),
    hover: u("uHover"),
    lay: u("uLay"),
    time: u("uTime"),
    light: u("uLight"),
  }
  gl.uniform1f(U.lay, 0.15)

  return {
    draw(item: Item, time: number) {
      const w = item.canvas.width
      const h = item.canvas.height
      if (!w || !h) return
      if (canvas.width < w || canvas.height < h) {
        canvas.width = Math.max(canvas.width, w)
        canvas.height = Math.max(canvas.height, h)
      }
      const aspect = w / h
      gl.viewport(0, 0, w, h)
      gl.uniform2f(U.res, w, h)
      // A small fixed margin (about 3% of the height) so the pill lines up with the button edges.
      gl.uniform2f(U.half, aspect - 0.14, 0.82)
      gl.uniform1f(U.seed, item.seed)
      gl.uniform1f(U.hover, item.hover)
      gl.uniform1f(U.time, time)
      gl.uniform2f(U.light, item.light.x, item.light.y)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      // Sharp pill first, then a blurred copy over it: soft reflections, crisp outline.
      const ctx = item.ctx
      const sy = canvas.height - h
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(canvas, 0, sy, w, h, 0, 0, w, h)
      ctx.globalCompositeOperation = "source-atop"
      ctx.filter = `blur(${Math.max(1.8, h * 0.054).toFixed(1)}px)`
      ctx.drawImage(canvas, 0, sy, w, h, 0, 0, w, h)
      ctx.filter = "none"
      ctx.globalCompositeOperation = "source-over"
    },
  }
}

function frame(now: number) {
  raf = items.size ? requestAnimationFrame(frame) : 0
  // 30fps is plenty for a slow shimmer and keeps many buttons cheap.
  if (now - last < 32) return
  last = now
  if (!engine) return
  const still = reduced?.matches ?? false
  const time = still ? 0 : now / 1000
  for (const item of items) {
    if (!item.visible) continue
    const target = item.host.matches(":hover, :focus-visible") ? 1 : 0
    // With reduced motion the pill is static: draw once, then only while hover eases.
    if (still && item.drawn && Math.abs(target - item.hover) < 0.01) continue
    // Copying each pill out of WebGL is the costly step, so resting pills refresh at ~15fps
    // (their drift is very slow); the hovered one stays at ~30fps.
    if (!still && target === 0 && item.hover < 0.02 && now - item.lastDraw < 64) continue
    // Easing scaled by elapsed time, so a pill drawn less often moves at the same speed.
    const steps = item.lastDraw ? Math.min(4, (now - item.lastDraw) / 33) : 1
    const ease = (rate: number) => 1 - Math.pow(1 - rate, steps)
    item.lastDraw = now
    item.hover += (target - item.hover) * ease(0.15)
    item.drawn = true
    const rect = item.host.getBoundingClientRect()
    const idle = still || !pointer.moved
    const tx = idle ? 0 : Math.max(-1, Math.min(1, ((pointer.x - rect.left) / rect.width) * 2 - 1))
    const ty = idle ? 0 : Math.max(-1, Math.min(1, 1 - ((pointer.y - rect.top) / rect.height) * 2))
    item.light.x += (tx - item.light.x) * ease(0.08)
    item.light.y += (ty - item.light.y) * ease(0.08)
    engine.draw(item, time)
  }
}

function start() {
  if (engine === undefined) {
    engine = createEngine()
    if (!engine) document.documentElement.classList.add("supper-no-pill")
    window.addEventListener(
      "pointermove",
      (e) => {
        pointer.x = e.clientX
        pointer.y = e.clientY
        pointer.moved = true
      },
      { passive: true },
    )
    resize = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const item = byCanvas.get(entry.target)
        if (!item) continue
        item.drawn = false
        const dpr = Math.min(devicePixelRatio, 2)
        item.canvas.width = Math.max(1, Math.round(entry.contentRect.width * dpr))
        item.canvas.height = Math.max(1, Math.round(entry.contentRect.height * dpr))
      }
    })
    seen = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const item = byCanvas.get(entry.target)
        if (item) item.visible = entry.isIntersecting
      }
    })
  }
  if (!raf && engine) raf = requestAnimationFrame(frame)
}

export function mountPill(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")
  const host = canvas.parentElement
  if (!ctx || !host) return () => {}
  start()
  if (!engine) return () => {}
  const item: Item = {
    canvas,
    ctx,
    host,
    // Consecutive buttons get well-separated seeds (golden-angle spin in the shader).
    seed: nextSeed++ + 0.5,
    drawn: false,
    lastDraw: 0,
    visible: false,
    hover: 0,
    light: { x: 0, y: 0 },
  }
  items.add(item)
  byCanvas.set(canvas, item)
  resize?.observe(canvas)
  seen?.observe(canvas)
  if (!raf) raf = requestAnimationFrame(frame)
  return () => {
    items.delete(item)
    byCanvas.delete(canvas)
    resize?.unobserve(canvas)
    seen?.unobserve(canvas)
  }
}
