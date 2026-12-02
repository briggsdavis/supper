import { useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { Link } from "react-router"
import { api } from "../../convex/_generated/api"
import { shortDate, time, TODAY, weekday } from "../lib.ts"
import { smoothScrollTo } from "../smooth-scroll.ts"
import { DetailLink, useImageTransition } from "./detail-link.tsx"
import HowItWorks from "./how-it-works.tsx"
import { mono, outlineButton, Reveal, section, sectionTitle } from "./marketing.tsx"
import { PillFace } from "./pill.tsx"

function scrollToPlaying(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const playing = document.getElementById("now-playing")
  if (!playing) return
  event.preventDefault()
  playing.focus({ preventScroll: true })
  smoothScrollTo(playing)
}

type Film = FunctionReturnType<typeof api.titles.featured>[number]

// Shared by the hero carousel and the Now Playing columns, so both show the same films.
export function useNowPlaying() {
  return useQuery(api.titles.featured, { after: TODAY })
}

const showtime = (film: Film) =>
  `${weekday(film.nextShow.startsAt)} ${shortDate(film.nextShow.startsAt)} · ${time(film.nextShow.startsAt)}`

// Four columns. The hovered poster grows 20% and lifts out of the row.
function FilmGallery() {
  const films = useNowPlaying()

  if (films?.length === 0)
    return (
      <p className="text-center text-muted">No dinners on the calendar yet. Check back soon.</p>
    )

  return (
    <div className="grid grid-cols-4 gap-4 max-md:grid-cols-2 max-md:gap-3">
      {films?.map((film) => (
        <Reveal
          key={film._id}
          className="supper-film-card relative min-w-0 focus-within:z-10 hover:z-10"
        >
          <DetailLink
            section="movies"
            slug={film.slug}
            preview={{ name: film.name, imageUrl: film.posterUrl, description: film.synopsis }}
            className="group block transition-transform duration-700 ease-site hover:scale-120 focus-visible:scale-120 motion-reduce:transition-none max-md:hover:scale-105 max-md:focus-visible:scale-105"
          >
            {(posterStyle) => (
              <div className="relative aspect-9/16 overflow-hidden rounded-media bg-neutral-900 shadow-[0_1.5rem_3rem_-1rem_#000]">
                {film.posterUrl && (
                  <img
                    src={film.posterUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    style={posterStyle}
                    className="absolute inset-0 h-full w-full rounded-media object-cover"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black via-black/70 to-transparent px-4 pt-16 pb-4">
                  <h3 className="text-lg leading-[1.2] text-paper uppercase">{film.name}</h3>
                  <p className={`${mono} mt-1.5 text-paper/75`}>{showtime(film)}</p>
                </div>
              </div>
            )}
          </DetailLink>
        </Reveal>
      ))}
    </div>
  )
}

// Slot each card sits in, relative to the active one. Clockwise: the right card comes to the
// centre, the centre card moves left, the left card drops to the back, the back card comes in right.
const SLOTS = {
  center: "z-30 translate-x-0 scale-100 rotate-y-0 opacity-100",
  right: "z-20 translate-x-[23%] scale-[0.86] -rotate-y-12 opacity-100",
  back: "z-0 translate-x-0 scale-[0.72] rotate-y-0 opacity-0",
  left: "z-20 -translate-x-[21.5%] scale-[0.89] rotate-y-12 opacity-100",
} as const
// Side cards are dimmed with a black overlay rather than a brightness filter: same result,
// but opacity animates on the compositor while filter repaints every frame.
const DIM = { center: "opacity-0", right: "opacity-40", back: "opacity-60", left: "opacity-40" }
const slotOf = (offset: number, count: number) => {
  if (offset === 0) return "center"
  if (offset === 1) return "right"
  if (offset === count - 1) return "left"
  return "back"
}

export function NowPlayingCarousel({ className = "" }: { className?: string }) {
  const films = useNowPlaying()
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = films?.length ?? 0

  useEffect(() => {
    if (count < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const id = setInterval(() => setActive((a) => (a + 1) % count), 4000)
    return () => clearInterval(id)
  }, [count, paused])

  if (!films || count === 0) return null
  const current = films[active % count]

  return (
    <section
      aria-labelledby="hero-playing-title"
      aria-roledescription="carousel"
      className={`flex flex-col items-start max-md:pl-[calc(min(32svh,18rem)*0.14)] ${className}`}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      // Only keyboard focus pauses; a clicked card keeps focus and would otherwise stall it.
      onFocus={(event) => setPaused(event.target.matches(":focus-visible"))}
      onBlur={() => setPaused(false)}
    >
      <h2
        id="hero-playing-title"
        className={`${mono} mb-5 font-semibold tracking-[0.2em] text-paper uppercase`}
      >
        Now Playing
      </h2>
      <div className="relative aspect-4/5 h-[min(44svh,26rem)] perspective-[80rem] max-md:h-[min(34svh,19rem)]">
        {films.map((film, index) => {
          const slot = slotOf((index - active + count) % count, count)
          const center = slot === "center"
          return (
            <Link
              key={film._id}
              to={center ? `/movies/${film.slug}` : "#"}
              aria-label={center ? `${film.name}, ${showtime(film)}` : `Show ${film.name}`}
              aria-hidden={slot === "back" || undefined}
              tabIndex={slot === "back" ? -1 : undefined}
              onClick={(event) => {
                if (center) return
                event.preventDefault()
                setActive(index)
              }}
              className={`absolute inset-0 overflow-hidden rounded-media bg-neutral-900 shadow-[0_2rem_4rem_-1.5rem_#000] transition-[translate,scale,rotate,transform,opacity] duration-1000 ease-site transform-3d motion-reduce:transition-none ${SLOTS[slot]} ${slot === "back" ? "pointer-events-none" : ""}`}
            >
              {film.posterUrl && (
                <img
                  src={film.posterUrl}
                  alt=""
                  decoding="async"
                  fetchPriority={center ? "high" : "low"}
                  className="h-full w-full object-cover"
                />
              )}
              <span
                aria-hidden="true"
                className={`absolute inset-0 bg-black transition-opacity duration-1000 ease-site motion-reduce:transition-none ${DIM[slot]}`}
              />
            </Link>
          )
        })}
      </div>
      <div aria-live="polite" className="mt-4 text-left [text-shadow:0_1px_0.75rem_#000]">
        <p key={current._id} className="animate-enter text-xl leading-tight text-paper uppercase">
          {current.name}
        </p>
        <p className={`${mono} mt-1 text-muted`}>{showtime(current)}</p>
      </div>
    </section>
  )
}

export function HomeIntro() {
  return (
    <section
      className={`${section} relative z-10 grid min-h-svh grid-cols-[1fr_50svh_1fr] items-center gap-x-12 py-25 text-paper [text-shadow:0_2px_1rem_#000,0_0_1.75rem_#000] max-sm:min-h-[84svh] max-sm:grid-cols-1 max-sm:content-center max-sm:pt-22`}
      aria-labelledby="intro-title"
    >
      <Reveal className="col-start-1 justify-self-end text-right max-sm:justify-self-start max-sm:text-left">
        <h2 id="intro-title" className={`${sectionTitle} text-4xl md:text-5xl lg:text-6xl`}>
          Let the movie
          <br /> set the <em>table.</em>
        </h2>
      </Reveal>
      <Reveal className="col-start-3 max-w-88 justify-self-start max-sm:col-start-1 max-sm:mt-7.5">
        <p className="mb-3.5 max-w-[12em] text-xl leading-[1.18] font-semibold tracking-[-0.035em]">
          Some films make you hungry.
        </p>
        <p className="max-w-[25.625rem] text-sm leading-[1.8] text-muted">
          We pair a film with a menu from its world, timed to the scenes and made for sharing.
        </p>
        <a
          href="#now-playing"
          onClick={scrollToPlaying}
          className="mt-6.5 inline-flex items-center gap-3.25 border-b border-line pb-1.75 text-xs font-semibold"
        >
          Take a look around
        </a>
      </Reveal>
    </section>
  )
}

type Meal = FunctionReturnType<typeof api.recipes.featured>[number]

function MealImage({ meal, shown }: { meal: Meal; shown: boolean }) {
  const style = useImageTransition(`/recipes/${meal.slug}`)
  if (!meal.imageUrl) return null
  return (
    <img
      src={meal.imageUrl}
      alt=""
      loading="lazy"
      decoding="async"
      style={style}
      className={`absolute inset-0 h-full w-full object-cover transition-[opacity,scale] duration-700 ease-site ${shown ? "scale-100 opacity-100" : "scale-[1.04] opacity-0"}`}
    />
  )
}

// Indexed list with one large image over its centre. The block pins while you scroll and steps
// through the dishes; hovering a row also selects it. The active row lights up, the rest mute.
function MealIndex({
  meals,
  heading,
  action,
}: {
  meals: Meal[]
  heading: ReactNode
  action: ReactNode
}) {
  const [active, setActive] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  const current = meals[active] ?? meals[0]

  useEffect(() => {
    const element = track.current
    if (!element) return
    let frame = 0
    const update = () => {
      frame = 0
      const rect = element.getBoundingClientRect()
      const travel = rect.height - window.innerHeight
      if (travel <= 0) return
      const progress = Math.min(0.9999, Math.max(0, -rect.top / travel))
      setActive(Math.floor(progress * meals.length))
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
  }, [meals.length])

  return (
    <div ref={track} className="relative" style={{ height: `${100 + meals.length * 45}svh` }}>
      <div className="sticky top-0 flex h-svh flex-col justify-center pt-[6.18rem] pb-6 max-md:pt-28">
        {heading}
        <div className="relative grid w-full items-center max-md:gap-8">
          <div
            aria-hidden="true"
            className="pointer-events-none relative z-10 mx-auto w-[min(42vw,46rem,calc((100svh-27rem)*16/9))] max-md:w-full md:col-start-1 md:row-start-1"
          >
            <div className="relative aspect-video overflow-hidden rounded-media bg-[#1a1818]">
              {meals.map((meal, index) => (
                <MealImage key={meal._id} meal={meal} shown={index === active} />
              ))}
            </div>
            <div className="pt-4 text-center [text-shadow:0_2px_1rem_#000]">
              <p className="font-sans text-3xl leading-[1.05] font-bold tracking-tight text-paper md:text-4xl">
                {current.name}
              </p>
              {(current.title || current.course) && (
                <p className={`${mono} mt-3 text-muted uppercase`}>
                  {[current.title?.name?.toUpperCase(), current.course].filter(Boolean).join(" / ")}
                </p>
              )}
            </div>
          </div>
          <ol className="relative z-0 md:col-start-1 md:row-start-1">
            {meals.map((meal, index) => {
              const on = index === active
              return (
                <li key={meal._id}>
                  <DetailLink
                    section="recipes"
                    slug={meal.slug}
                    preview={{
                      name: meal.name,
                      imageUrl: meal.imageUrl,
                      description: meal.summary,
                    }}
                    onPointerEnter={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    className={`grid grid-cols-[1.25rem_3rem_minmax(0,1fr)_minmax(0,0.7fr)_6rem_3.5rem] items-center py-2.5 text-sm font-medium tracking-[0.02em] uppercase transition-colors duration-300 max-md:grid-cols-[1.25rem_2.5rem_minmax(0,1fr)_3rem] max-md:text-xs ${on ? "text-paper" : "text-paper/25 hover:text-paper/60"}`}
                  >
                    {() => (
                      <>
                        <span
                          aria-hidden="true"
                          className={`text-[0.6rem] transition-opacity ${on ? "opacity-100" : "opacity-0"}`}
                        >
                          ▶
                        </span>
                        <span className="tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                        <span className="truncate pr-6">{meal.name}</span>
                        <span className="truncate pr-6 max-md:hidden">{meal.title?.name}</span>
                        <span className="max-md:hidden">{meal.course}</span>
                        <span className="text-right tabular-nums">{meal.title?.year}</span>
                      </>
                    )}
                  </DetailLink>
                </li>
              )
            })}
          </ol>
        </div>
        {action}
      </div>
    </div>
  )
}

export default function HomeSections() {
  const meals = useQuery(api.recipes.featured)

  return (
    <div className="text-paper">
      <section
        className={`${section} scroll-mt-25 py-30 max-sm:scroll-mt-28 max-sm:py-20`}
        id="now-playing"
        tabIndex={-1}
        aria-labelledby="playing-title"
      >
        <Reveal className="mb-13.75 max-sm:mb-9">
          <h2 id="playing-title" className={`${sectionTitle} text-4xl md:text-5xl lg:text-6xl`}>
            <span className="font-black">NOW</span> <em>PLAYING.</em>
          </h2>
        </Reveal>
        <FilmGallery />
        <div className="mt-12 flex justify-center max-sm:mt-8.5">
          <Link to="/movies" className={outlineButton}>
            <PillFace>Discover more films</PillFace>
          </Link>
        </div>
      </section>

      <HowItWorks />

      <section
        className={`${section} scroll-mt-25 pb-20 max-sm:scroll-mt-28 max-sm:pb-14`}
        id="menu"
        tabIndex={-1}
        aria-labelledby="menu-title"
      >
        {meals && meals.length > 0 ? (
          <MealIndex
            meals={meals}
            heading={
              <h2
                id="menu-title"
                className={`${sectionTitle} mb-6 text-center text-4xl uppercase md:text-5xl lg:text-6xl`}
              >
                Scenes you can <em>taste.</em>
              </h2>
            }
            action={
              <div className="relative z-20 mt-5 flex justify-center">
                <Link to="/contact" className={outlineButton}>
                  <PillFace>Make it a movie night</PillFace>
                </Link>
              </div>
            }
          />
        ) : (
          <>
            <h2
              id="menu-title"
              className={`${sectionTitle} pt-20 text-center text-4xl uppercase md:text-5xl lg:text-6xl`}
            >
              Scenes you can <em>taste.</em>
            </h2>
            <div className="mt-8.5 flex justify-center">
              <Link to="/contact" className={outlineButton}>
                <PillFace>Make it a movie night</PillFace>
              </Link>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
