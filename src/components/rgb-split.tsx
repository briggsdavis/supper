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
// Hover targets: the marked links and logos, the italic "moment" words in headings
// (Now *Playing*, Get the *next* reel first), and the filter chips.
const MOMENT = ":is(h1, h2, h3, h4, h5, h6) em"
const CHIP = ".supper-chip"
const ABERRATE = `.supper-aberration, ${MOMENT}, ${CHIP}`

// Strength of the split (1 = the full offsets above) at rest and at the top of a hover. At rest
// the stylesheet draws it with a shared static filter (index.css); a hover eases from rest to
// peak and back with the element's own filter.
function levels(el: Element) {
  if (el.matches(MOMENT)) return { rest: 1, peak: 1.8 }
  if (el.matches(CHIP)) {
    return el.getAttribute("aria-pressed") === "true"
      ? { rest: 1, peak: 1.6 }
      : { rest: SOFT, peak: 1 }
  }
  return { rest: 0, peak: 1 }
}
const SOFT = 0.35
const ease = (t: number) => 1 - (1 - t) ** 3
const IN_MS = 300
const OUT_MS = 350
const NS = "http://www.w3.org/2000/svg"
type State = {
  filter: SVGFilterElement
  offsets: SVGFEOffsetElement[]
  amount: number // 0 = rest, 1 = hover peak
  raf: number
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
      return { filter, offsets, amount: 0, raf: 0 }
    }

    function apply(el: HTMLElement, state: State) {
      // Levels are read every frame, so a chip selected mid-hover settles at its new rest.
      const { rest, peak } = levels(el)
      const k = rest + (peak - rest) * ease(state.amount)
      state.offsets.forEach((o, i) => {
        o.setAttribute("dx", (SPLIT[i].dx * k).toFixed(2))
        o.setAttribute("dy", (SPLIT[i].dy * k).toFixed(2))
      })
      // At rest, hand back to the stylesheet (no filter, or the shared resting split).
      el.style.filter = state.amount > 0.001 ? `url(#${el.dataset.rgb})` : ""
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
      const target = on ? 1 : 0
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

    // A `.supper-aberration-trigger` passes its hover to the `.supper-aberration-part` inside it.
    const find = (node: EventTarget | null) => {
      const el = node as Element | null
      return (
        el?.closest?.<HTMLElement>(ABERRATE) ??
        el
          ?.closest?.(".supper-aberration-trigger")
          ?.querySelector<HTMLElement>(".supper-aberration-part") ??
        null
      )
    }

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
      {/* Resting splits, applied from index.css: full for moment words and the selected chip,
          soft for the other chips. */}
      {(
        [
          ["supper-rgb-rest", 1],
          ["supper-rgb-soft", SOFT],
        ] as const
      ).map(([id, k]) => (
        <filter
          key={id}
          id={id}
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
            <feOffset key={`o${i}`} in={`c${i}`} dx={p.dx * k} dy={p.dy * k} result={`o${i}`} />
          ))}
          <feBlend in="o0" in2="o1" mode="screen" result="rg" />
          <feBlend in="rg" in2="o2" mode="screen" />
        </filter>
      ))}
    </svg>
  )
}
