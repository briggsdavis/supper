import { useEffect, useRef } from "react"

// Chromatic aberration on hover for every `.supper-aberration` element.
//
// How the look works: the element is split into its red, green and blue channels, each channel
// copy is nudged sideways (red left, green a little right, blue further right), and the copies
// are added back together like light (screen blend). Where all three overlap the shape stays
// white; where two overlap you get yellow (red + green) or cyan (green + blue); edges that stick
// out alone are pure red, green or blue.
//
// Motion: the channels ease apart on enter, hold perfectly still, and ease back together on
// leave before the filter is removed. Each element gets its own copy of the filter, so leaving
// one link while entering the next never fights over shared offsets.
const SPLIT = [
  { values: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", dx: -2.5, dy: 0.5 },
  { values: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0", dx: 1, dy: -0.5 },
  { values: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0", dx: 2.5, dy: 0.5 },
]
// Hover targets: the marked links and logos, plus the italic "moment" words in headings
// (Now *Playing*, Get the *next* reel first).
const MOMENT = ":is(h1, h2, h3, h4, h5, h6) em"
const ABERRATE = `.supper-aberration, ${MOMENT}`
// Moment words rest at the full split (drawn by a shared static filter from CSS). Hovering eases
// them further, to PEAK times the full split, and back down to rest.
const PEAK = 1.8
const REST_K = 1 / PEAK // share of a moment word's hover peak that it shows at rest
const ease = (t: number) => 1 - (1 - t) ** 3
const REST = 1 - Math.cbrt(1 - REST_K) // amount whose eased value is REST_K
const IN_MS = 300
const OUT_MS = 350
const NS = "http://www.w3.org/2000/svg"
type State = {
  filter: SVGFilterElement
  offsets: SVGFEOffsetElement[]
  amount: number
  target: number
  raf: number
  rest: number
}

export default function RgbSplitFilter() {
  const ref = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const svg = ref.current
    if (!svg) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)")
    const states = new WeakMap<HTMLElement, State>()
    let count = 0

    function build(el: HTMLElement): State {
      const id = `supper-rgb-${count++}`
      const filter = document.createElementNS(NS, "filter")
      filter.id = id
      for (const [k, v] of Object.entries({
        x: "-15%",
        y: "-30%",
        width: "130%",
        height: "160%",
        "color-interpolation-filters": "sRGB",
      }))
        filter.setAttribute(k, v)
      const offsets = SPLIT.map((s, i) => {
        const m = document.createElementNS(NS, "feColorMatrix")
        m.setAttribute("in", "SourceGraphic")
        m.setAttribute("type", "matrix")
        m.setAttribute("values", s.values)
        m.setAttribute("result", `c${i}`)
        const o = document.createElementNS(NS, "feOffset")
        o.setAttribute("in", `c${i}`)
        o.setAttribute("result", `o${i}`)
        filter.append(m)
        return o
      })
      filter.append(...offsets)
      const b1 = document.createElementNS(NS, "feBlend")
      b1.setAttribute("in", "o0")
      b1.setAttribute("in2", "o1")
      b1.setAttribute("mode", "screen")
      b1.setAttribute("result", "rg")
      const b2 = document.createElementNS(NS, "feBlend")
      b2.setAttribute("in", "rg")
      b2.setAttribute("in2", "o2")
      b2.setAttribute("mode", "screen")
      filter.append(b1, b2)
      svg!.append(filter)
      el.dataset.rgb = id
      const rest = el.matches(MOMENT) ? REST : 0
      return { filter, offsets, amount: rest, target: rest, raf: 0, rest }
    }

    function apply(el: HTMLElement, state: State) {
      const k = ease(state.amount) * (state.rest ? PEAK : 1)
      state.offsets.forEach((o, i) => {
        o.setAttribute("dx", (SPLIT[i].dx * k).toFixed(2))
        o.setAttribute("dy", (SPLIT[i].dy * k).toFixed(2))
      })
      // At rest, hand back to the stylesheet (no filter, or the shared resting split).
      el.style.filter = state.amount > state.rest + 0.001 ? `url(#${el.dataset.rgb})` : ""
    }

    // Back at rest the stylesheet takes over, so drop the element's own filter instead of
    // keeping one per element ever hovered (they'd pile up across page changes).
    function release(el: HTMLElement, state: State) {
      state.filter.remove()
      states.delete(el)
      delete el.dataset.rgb
    }

    function animate(el: HTMLElement, on: boolean) {
      const state = states.get(el) ?? build(el)
      states.set(el, state)
      const target = on ? 1 : state.rest
      state.target = target
      cancelAnimationFrame(state.raf)
      if (still.matches) {
        state.amount = target
        apply(el, state)
        if (!on) release(el, state)
        return
      }
      let last = performance.now()
      const step = (now: number) => {
        const dt = now - last
        last = now
        const speed = dt / (on ? IN_MS : OUT_MS)
        state.amount = on
          ? Math.min(target, state.amount + speed)
          : Math.max(target, state.amount - speed)
        apply(el, state)
        if (state.amount !== target) state.raf = requestAnimationFrame(step)
        else if (!on) release(el, state)
      }
      state.raf = requestAnimationFrame(step)
    }

    const find = (node: EventTarget | null) =>
      (node as Element | null)?.closest?.<HTMLElement>(ABERRATE) ?? null

    const onOver = (event: PointerEvent) => {
      const el = find(event.target)
      if (el && el !== find(event.relatedTarget)) animate(el, true)
    }
    const onOut = (event: PointerEvent) => {
      const el = find(event.target)
      if (el && el !== find(event.relatedTarget) && !el.matches(":focus-visible"))
        animate(el, false)
    }
    const onFocus = (event: FocusEvent) => {
      const el = find(event.target)
      if (el?.matches(":focus-visible")) animate(el, true)
    }
    const onBlur = (event: FocusEvent) => {
      const el = find(event.target)
      if (el && !el.matches(":hover")) animate(el, false)
    }

    document.addEventListener("pointerover", onOver, { passive: true })
    document.addEventListener("pointerout", onOut, { passive: true })
    document.addEventListener("focusin", onFocus)
    document.addEventListener("focusout", onBlur)
    return () => {
      document.removeEventListener("pointerover", onOver)
      document.removeEventListener("pointerout", onOut)
      document.removeEventListener("focusin", onFocus)
      document.removeEventListener("focusout", onBlur)
    }
  }, [])

  return (
    <svg ref={ref} aria-hidden="true" width="0" height="0" className="pointer-events-none fixed">
      {/* The resting split for moment words, applied from index.css. */}
      <filter
        id="supper-rgb-rest"
        x="-15%"
        y="-30%"
        width="130%"
        height="160%"
        colorInterpolationFilters="sRGB"
      >
        {SPLIT.map((p, i) => (
          <feColorMatrix
            key={`m${i}`}
            in="SourceGraphic"
            type="matrix"
            values={p.values}
            result={`c${i}`}
          />
        ))}
        {SPLIT.map((p, i) => (
          <feOffset key={`o${i}`} in={`c${i}`} dx={p.dx} dy={p.dy} result={`o${i}`} />
        ))}
        <feBlend in="o0" in2="o1" mode="screen" result="rg" />
        <feBlend in="rg" in2="o2" mode="screen" />
      </filter>
    </svg>
  )
}
