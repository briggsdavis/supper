import { useQuery } from "convex/react"
import { useEffect, useRef, useState } from "react"
import { Link } from "react-router"
import { api } from "../../convex/_generated/api"
import { DEFAULT_STEPS } from "../../convex/howItWorksDefaults.ts"
import { mono, outlineButton, section, sectionTitle } from "./marketing.tsx"
import { PillFace } from "./pill.tsx"

// Pinned while you scroll. Vertical scroll drives a horizontal timeline; the step you reach
// sharpens in, and the ones on either side blur out.
export default function HowItWorks() {
  const track = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState(0)
  // Show the original steps while loading so the pinned scroll height doesn't jump.
  const STEPS = useQuery(api.howItWorks.get) ?? DEFAULT_STEPS

  useEffect(() => {
    const element = track.current
    if (!element) return
    let frame = 0
    const update = () => {
      frame = 0
      const rect = element.getBoundingClientRect()
      const travel = rect.height - window.innerHeight
      if (travel <= 0) return
      // Quantised so React skips renders (and the blur filters skip repaints) when nothing
      // visible would change, including the whole time the section is off screen.
      const p = Math.min(1, Math.max(0, -rect.top / travel))
      setProgress(Math.round(p * 300) / 300)
    }
    const request = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", request, { passive: true })
    window.addEventListener("resize", request)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", request)
      window.removeEventListener("resize", request)
    }
  }, [])

  const last = Math.max(1, STEPS.length - 1)
  const position = progress * last // 0..3, fractional between steps
  const active = Math.round(position)

  return (
    <section aria-labelledby="how-title" className="text-paper">
      <div ref={track} className="relative" style={{ height: `${100 + STEPS.length * 60}svh` }}>
        <div className="sticky top-0 flex h-svh flex-col justify-center overflow-hidden pt-40 pb-6 max-md:pt-28">
          <h2
            id="how-title"
            className={`${section} ${sectionTitle} mb-7 text-center text-4xl max-md:mb-5 md:text-5xl lg:text-6xl`}
          >
            How it <em>works.</em>
          </h2>

          <div className="relative [--step:min(64vw,40rem)] max-md:[--step:80vw]">
            <div
              className="flex transition-transform duration-300 ease-out motion-reduce:transition-none"
              style={{
                transform: `translate3d(calc(${-position} * var(--step)), 0, 0)`,
              }}
            >
              {STEPS.map((step, index) => {
                const raw = Math.min(1, Math.abs(position - index))
                const distance = Math.max(0, (raw - 0.35) / 0.65) ** 2
                return (
                  <article
                    key={index}
                    aria-current={index === active ? "step" : undefined}
                    className="w-(--step) shrink-0 px-[3vw] first:ml-[calc(50vw-var(--step)/2)]"
                    style={{
                      opacity: +(1 - distance * 0.75).toFixed(2),
                      // Whole-step blur values: far fewer distinct repaints, same look.
                      filter: distance < 0.05 ? "none" : `blur(${(distance * 10).toFixed(1)}px)`,
                      transform: `scale(${(1 - distance * 0.08).toFixed(3)})`,
                    }}
                  >
                    <div className="aspect-4/3 max-h-[34svh] overflow-hidden rounded-media bg-[#1a1818]">
                      <img
                        src={step.imageUrl ?? undefined}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className={`${mono} mt-5 text-muted`}>
                      Step {String(index + 1).padStart(2, "0")}
                    </p>
                    <h3 className="mt-1 font-sans text-2xl font-black uppercase md:text-3xl">
                      {step.title}
                    </h3>
                    <p className="mt-2 max-w-md text-sm leading-[1.7] text-muted">{step.text}</p>
                  </article>
                )
              })}
            </div>
          </div>

          {/* Fine-line timeline, margin to margin */}
          <div className={`${section} mt-6 w-full`} aria-hidden="true">
            <div className="relative h-px bg-line">
              <div
                className="absolute inset-y-0 left-0 bg-paper"
                style={{ width: `${progress * 100}%` }}
              />
              {STEPS.map((_, index) => (
                <span
                  key={index}
                  className="absolute top-1/2 size-7 -translate-1/2 overflow-hidden rounded-full border border-line bg-[#050505]"
                  style={{ left: `${(index / last) * 100}%` }}
                >
                  {/* Chrome fill: pours in once the line reaches the checkpoint. */}
                  <span
                    className={`supper-chrome-dot absolute inset-0 rounded-full transition-[scale,opacity] duration-700 ease-site motion-reduce:transition-none ${index <= position + 0.001 ? "scale-100 opacity-100" : "scale-0 opacity-0"}`}
                  />
                </span>
              ))}
            </div>
            <ol
              className="mt-4 grid text-center"
              style={{
                gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))`,
              }}
            >
              {STEPS.map((step, index) => (
                <li
                  key={index}
                  className={`${mono} uppercase transition-colors duration-500 first:text-left last:text-right ${index === active ? "text-paper" : "text-muted/60"} max-sm:text-[0.6rem]`}
                >
                  {step.title}
                </li>
              ))}
            </ol>
          </div>
          <div className="mt-6 flex justify-center max-md:mt-5">
            <Link to="/experiences" className={outlineButton}>
              <PillFace>Book a dinner</PillFace>
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
