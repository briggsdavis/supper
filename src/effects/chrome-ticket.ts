import { PRISM_COAT } from "./chrome-cutlery.ts"
import { HEAD, link, QUAD_VERT } from "./chrome-lens.ts"

// The ticket drawn as a 2D shape: a rounded card with two notches at the tear line. The face is
// a dark fill with a slow glint passing over it, and the edge is a thin bevel in the cutlery's
// prism coat.

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uRes;
uniform float uRadius;
uniform float uNotch;
uniform float uRim;
uniform vec2 uCut;
uniform float uLay;
${HEAD}
${PRISM_COAT}

float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float ticket(vec2 p) {
  vec2 hs = uRes * 0.5;
  float d = box(p - hs, hs - 1.0, uRadius);
  if (uCut.x > 0.0) {
    d = max(d, uNotch - length(p - vec2(uCut.x, 0.0)));
    d = max(d, uNotch - length(p - vec2(uCut.x, uRes.y)));
  } else {
    d = max(d, uNotch - length(p - vec2(0.0, uCut.y)));
    d = max(d, uNotch - length(p - vec2(uRes.x, uCut.y)));
  }
  return d;
}

void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  float d = ticket(p);
  float inside = 1.0 - smoothstep(-0.75, 0.75, d);
  if (inside <= 0.0) {
    outColor = vec4(0.0);
    return;
  }
  vec2 e = vec2(1.0, 0.0);
  vec2 g = normalize(vec2(ticket(p + e.xy) - ticket(p - e.xy), ticket(p + e.yx) - ticket(p - e.yx)) + 1e-5);
  g.y = -g.y;
  vec3 l = vec3((p - uRes * 0.5) / uRes.y * 2.0, 0.0);
  vec3 V = vec3(0.0, 0.0, 1.0);

  vec3 col = vec3(0.05);
  float sweep = fract(uTime * 0.045);
  float s = (p.x + p.y * 0.6) / (uRes.x + uRes.y * 0.6) * 1.6 - 0.3 - sweep * 1.6;
  float glint = exp(-s * s / 0.006);
  if (glint > 0.01) {
    vec3 n = normalize(vec3(0.35 * sin(l.x * 3.0 + uTime * 0.3), 0.35 * cos(l.y * 4.0), 1.0));
    col += prism(l, n, V, 0.2) * glint * 0.07;
  }

  float t = clamp(-d / uRim, 0.0, 1.0);
  float rim = 1.0 - smoothstep(0.6, 1.0, t);
  if (rim > 0.0) {
    vec3 n = normalize(vec3(g * (1.0 - t) * 2.2, 0.25 + t * 0.6));
    vec3 chrome = prism(l * 1.6, n, V, 0.08) * 1.6;
    col = mix(col, chrome, rim);
  }
  col = 1.0 - exp(-col * 1.15);
  outColor = vec4(col * inside, inside);
}`

export type TicketCut = { x: number; y: number }

export function mountTicket(canvas: HTMLCanvasElement, cut: () => TicketCut) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
  })
  if (!gl) return null
  let program: WebGLProgram
  try {
    program = link(gl, QUAD_VERT, FRAG)
  } catch (error) {
    console.error(error)
    return null
  }
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.useProgram(program)
  const u = (name: string) => gl.getUniformLocation(program, name)
  const U = {
    res: u("uRes"),
    radius: u("uRadius"),
    notch: u("uNotch"),
    rim: u("uRim"),
    cut: u("uCut"),
    lay: u("uLay"),
    time: u("uTime"),
    light: u("uLight"),
  }
  gl.uniform1f(U.lay, 0.15)

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
  const light = { x: 0, y: 0, tx: 0, ty: 0 }
  let dpr = 1
  let visible = true
  let raf = 0
  let last = 0

  const draw = (now: number) => {
    const w = canvas.width
    const h = canvas.height
    if (!w || !h) return
    const c = cut()
    gl.viewport(0, 0, w, h)
    gl.uniform2f(U.res, w, h)
    gl.uniform1f(U.radius, 28 * dpr)
    gl.uniform1f(U.notch, 16 * dpr)
    gl.uniform1f(U.rim, 3.5 * dpr)
    gl.uniform2f(U.cut, c.x * dpr, c.y * dpr)
    gl.uniform1f(U.time, reduced.matches ? 4 : now / 1000)
    light.x += (light.tx - light.x) * 0.08
    light.y += (light.ty - light.y) * 0.08
    gl.uniform2f(U.light, light.x, light.y)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    if (!visible || now - last < 32) return
    last = now
    draw(now)
  }

  const resize = new ResizeObserver(([entry]) => {
    dpr = Math.min(devicePixelRatio, 2)
    canvas.width = Math.max(1, Math.round(entry.contentRect.width * dpr))
    canvas.height = Math.max(1, Math.round(entry.contentRect.height * dpr))
    draw(performance.now())
  })
  resize.observe(canvas)
  const seen = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting))
  seen.observe(canvas)
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    light.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1))
    light.ty = Math.max(-1, Math.min(1, 1 - ((e.clientY - r.top) / r.height) * 2))
  }
  window.addEventListener("pointermove", onMove, { passive: true })
  if (!reduced.matches) raf = requestAnimationFrame(frame)

  return () => {
    cancelAnimationFrame(raf)
    resize.disconnect()
    seen.disconnect()
    window.removeEventListener("pointermove", onMove)
  }
}
