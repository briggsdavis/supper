import type { ChromeScene } from "./chrome-lens.ts"
import { createMarch } from "./chrome-march.ts"
import { edt, soften } from "./chrome-type.ts"

// Extruded chrome for page headings. Unlike chrome-type, the glyphs are drawn from the heading's
// own DOM layout (font, size, tracking, line breaks), so the chrome face sits exactly on the text.

const SPREAD = 0.22
const SOFT = 0.006
const MAX_FIELD = 2400
const MAX_EM = 180
const INF = 1e20

const SCENE = `
uniform sampler2D uText;
uniform vec2 uSize;

const float DEPTH = 0.13;
const float BEVEL = 0.03;
const float DIM = 0.46;
const float SAT = 0.55;

vec4 cubic(float v) {
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
  vec4 s = n * n * n;
  float x = s.x;
  float y = s.y - 4.0 * s.x;
  float z = s.z - 4.0 * s.y + 6.0 * s.x;
  return vec4(x, y, z, 6.0 - x - y - z) / 6.0;
}

float field(vec2 uv) {
  vec2 size = vec2(textureSize(uText, 0));
  vec2 st = uv * size - 0.5;
  vec2 f = fract(st);
  st -= f;
  vec4 xc = cubic(f.x);
  vec4 yc = cubic(f.y);
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 o = (st.xxyy + vec2(-0.5, 1.5).xyxy + vec4(xc.yw, yc.yw) / s) / size.xxyy;
  float sx = s.x / (s.x + s.y);
  float sy = s.z / (s.z + s.w);
  return mix(
    mix(textureLod(uText, o.yw, 0.0).r, textureLod(uText, o.xw, 0.0).r, sx),
    mix(textureLod(uText, o.yz, 0.0).r, textureLod(uText, o.xz, 0.0).r, sx), sy);
}

vec3 local(vec3 p) {
  p /= uScale;
  p.yz = rot(0.07 * sin(uTime * 0.23) - uLight.y * 0.1) * p.yz;
  p.xz = rot((0.1 * sin(uTime * 0.3) + uLight.x * 0.12) / max(uSize.x, 1.0) * 2.0) * p.xz;
  return p;
}

float map(vec3 p) {
  vec3 l = local(p);
  float b = length(max(abs(l) - vec3(uSize, DEPTH), 0.0));
  if (b > 0.1) return b * uScale;
  float d = field(clamp(l.xy / uSize * 0.5 + 0.5, 0.0, 1.0)) + length(max(abs(l.xy) - uSize, 0.0));
  return plate(d, l.z, DEPTH, BEVEL) * 0.8 * uScale;
}

vec3 coat(vec3 pos, vec3 n, vec3 V) {
  vec3 l = local(pos);
  // Darker and less saturated than the raw liquid chrome so headings sit in the same moody
  // environment as the chrome buttons, while staying bright enough to read.
  vec3 col = liquid(l, n, V, l.y * 0.35) * DIM;
  float luma = dot(col, vec3(0.3, 0.5, 0.2));
  return mix(vec3(luma), col, SAT);
}
`

export type HeadingLayout = {
  // Words with their left edge and baseline, in CSS px from the top-left of the ink box.
  words: { text: string; x: number; baseline: number }[]
  width: number
  height: number
  fontPx: number
  font: string
  letterSpacing: number
}

// Padding around the ink box, in em. The canvas is this much larger than the text on every side so
// the extrusion and glow have room when the letters turn.
export const HEADING_BLEED = 0.32

function buildField(layout: HeadingLayout) {
  const { fontPx } = layout
  const pad = HEADING_BLEED * fontPx
  const k = Math.min(MAX_EM / fontPx, MAX_FIELD / (layout.width + pad * 2))
  const em = fontPx * k
  const width = Math.max(1, Math.round((layout.width + pad * 2) * k))
  const height = Math.max(1, Math.round((layout.height + pad * 2) * k))

  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  ctx.font = layout.font.replace(/[\d.]+px/, `${em}px`)
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${layout.letterSpacing * k}px`
  ctx.textBaseline = "alphabetic"
  ctx.fillStyle = "#fff"
  for (const w of layout.words) ctx.fillText(w.text, (w.x + pad) * k, (w.baseline + pad) * k)
  const alpha = ctx.getImageData(0, 0, width, height).data

  const outer = new Float64Array(width * height)
  const inner = new Float64Array(width * height)
  for (let i = 0; i < outer.length; i++) {
    const a = alpha[i * 4 + 3] / 255
    outer[i] = a === 1 ? 0 : a === 0 ? INF : Math.max(0, 0.5 - a) ** 2
    inner[i] = a === 1 ? INF : a === 0 ? 0 : Math.max(0, a - 0.5) ** 2
  }
  edt(outer, width, height)
  edt(inner, width, height)

  const sharp = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    const row = (height - 1 - y) * width
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const d = (Math.sqrt(outer[i]) - Math.sqrt(inner[i])) / em
      sharp[row + x] = Math.max(-SPREAD, Math.min(SPREAD, d))
    }
  }
  const sigma = Math.max(0.5, em * SOFT)
  const data = soften(soften(sharp, width, height, 1, sigma), width, height, width, sigma)
  return { data, width, height, halfWidth: width / em / 2, halfHeight: height / em / 2 }
}

export type ChromeHeadingScene = ChromeScene & { setLayout(layout: HeadingLayout): void }

export function createChromeHeading(canvas: HTMLCanvasElement): ChromeHeadingScene | null {
  const march = createMarch(canvas, "flame", SCENE, 14)
  if (!march) return null
  const { gl, lens } = march
  const uText = march.uniform("uText")
  const uSize = march.uniform("uSize")

  const tex = gl.createTexture()
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.activeTexture(gl.TEXTURE0)

  let halfWidth = 0
  let halfHeight = 0

  return {
    setLayout(layout) {
      const field = buildField(layout)
      halfWidth = field.halfWidth
      halfHeight = field.halfHeight
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R16F,
        field.width,
        field.height,
        0,
        gl.RED,
        gl.FLOAT,
        field.data,
      )
      gl.activeTexture(gl.TEXTURE0)
    },
    resize(w, h) {
      lens.resize(w, h)
    },
    render(time, lightX, lightY) {
      if (!lens.width || !lens.height || !halfHeight) return
      gl.useProgram(march.program)
      gl.uniform1i(uText, 2)
      gl.uniform2f(uSize, halfWidth, halfHeight)
      // The canvas spans exactly the field, so one field half-height maps to the canvas half-height.
      march.draw(time, lightX, lightY, 1 / halfHeight)
      lens.present(time, Math.PI / 2, 0, 0)
    },
    dispose() {
      lens.dispose()
    },
  }
}
