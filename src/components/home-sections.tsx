import { useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { api } from "../../convex/_generated/api"
import { showtime as showtimeOf, TODAY } from "../lib.ts"
import { DetailLink, useImageTransition } from "./detail-link.tsx"
import HowItWorks from "./how-it-works.tsx"
import { mono, outlineButton, Reveal, section, sectionTitle } from "./marketing.tsx"
import { useMedia } from "./movie-mosaic.tsx"
import { PillFace } from "./pill.tsx"

type Film = FunctionReturnType<typeof api.titles.featured>[number]

// Shared by the hero carousel and the Now Playing columns, so both show the same films.
export function useNowPlaying() {
  return useQuery(api.titles.featured, { after: TODAY })
}

const showtime = (film: Film) => showtimeOf(film.nextShow)

function FilmCard({ film }: { film: Film }) {
  return (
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
            <h3 className="text-lg leading-[1.2] font-black text-paper uppercase">{film.name}</h3>
            <p className={`${mono} mt-1.5 text-paper/75`}>{showtime(film)}</p>
          </div>
        </div>
      )}
    </DetailLink>
  )
}

const FRONT = 4
const COLUMN = "((100% - 3rem) / 4)" // four columns with 1rem gaps

// Four columns. The hovered poster grows 20% and lifts out of the row. With more than four
// films the extras wait in a Rolodex stack behind the far-left card: every few seconds (or on a
// click of the stack) the next one comes forward on the left and the far-right card drops back.
function FilmGallery() {
  const films = useNowPlaying()
  const wide = useMedia("(min-width: 48rem)")
  const [turn, setTurn] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = films?.length ?? 0
  const rolodex = wide && count > FRONT

  useEffect(() => {
    if (!rolodex || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const id = setInterval(() => setTurn((t) => t + 1), 4000)
    return () => clearInterval(id)
  }, [rolodex, paused])

  if (films?.length === 0)
    return (
      <p className="text-center text-muted">No dinners on the calendar yet. Check back soon.</p>
    )

  if (!films || !rolodex)
    return (
      <div className="flex flex-wrap justify-center gap-4 max-md:gap-3">
        {films?.map((film) => (
          <Reveal
            key={film._id}
            className="supper-film-card relative w-[calc((100%-3rem)/4)] min-w-0 focus-within:z-10 hover:z-10 max-md:w-[calc((100%-0.75rem)/2)]"
          >
            <FilmCard film={film} />
          </Reveal>
        ))}
      </div>
    )

  const behind = count - FRONT
  return (
    <Reveal>
      <div
        className="relative grid grid-cols-4 gap-4"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={(event) => setPaused(event.target.matches(":focus-visible"))}
        onBlur={() => setPaused(false)}
      >
        <div aria-hidden="true" className="invisible aspect-9/16" />
        {films.map((film, index) => {
          // Position counted from the far-left front card; the stack sits at negative depths.
          const shifted = (((index + turn) % count) + count) % count
          const front = shifted >= behind
          const slot = shifted - behind // 0..3 at the front
          const depth = behind - shifted // 1..behind in the stack
          const style = front
            ? {
                zIndex: 20,
                // Slides with transform (GPU), not `left`, so it never triggers layout. Same
                // function list as the stack below, so the two interpolate smoothly.
                transform: `translateX(calc(${slot} * (100% + 1rem))) scale(1) rotateY(0deg)`,
                opacity: 1,
              }
            : {
                zIndex: 10 - depth,
                transform: `translateX(${-7 * depth}%) scale(${1 - 0.07 * depth}) rotateY(${8 + 2 * depth}deg)`,
                opacity: depth > 3 ? 0 : 1 - 0.22 * depth,
              }
          return (
            <div
              key={film._id}
              className="supper-film-card absolute top-0 left-0 min-w-0 transition-[transform,opacity] duration-1000 ease-site perspective-[80rem] focus-within:z-30! hover:z-30! motion-reduce:transition-none"
              style={{ width: `calc${COLUMN}`, ...style }}
            >
              {front ? (
                <FilmCard film={film} />
              ) : (
                <button
                  type="button"
                  aria-label={`Show more films`}
                  tabIndex={depth === 1 ? 0 : -1}
                  onClick={() => setTurn((t) => t + 1)}
                  className="relative block aspect-9/16 w-full cursor-pointer overflow-hidden rounded-media bg-neutral-900 shadow-[0_1.5rem_3rem_-1rem_#000]"
                >
                  {film.posterUrl && (
                    <img
                      src={film.posterUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  )}
                  <span className="absolute inset-0 bg-black/55" />
                </button>
              )}
            </div>
          )
        })}
      </div>
    </Reveal>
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

// True once the front three posters have downloaded (or after a few seconds, so a slow image
// can't hold the hero back forever). On the first visit it also waits for the intro to open
// the page, so the cards come in on screen instead of while hidden behind the chrome sheet.
function usePostersReady(films: Film[] | undefined) {
  const [ready, setReady] = useState(false)
  const urls = films?.length
    ? [0, 1, films.length - 1].map((i) => films[i]?.posterUrl).filter((u): u is string => !!u)
    : null
  const key = urls?.join("|") ?? null
  useEffect(() => {
    if (key === null) return
    let live = true
    const load = (url: string) =>
      new Promise<void>((resolve) => {
        const img = new Image()
        img.onload = img.onerror = () => resolve()
        img.src = url
      })
    const intro = document.documentElement.classList.contains("supper-intro")
    const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
    Promise.all([
      Promise.race([
        Promise.all([...new Set(key.split("|"))].filter(Boolean).map(load)),
        wait(3000),
      ]),
      wait(intro ? 900 : 0),
    ]).then(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [key])
  return ready
}

export function NowPlayingCarousel({ className = "" }: { className?: string }) {
  const films = useNowPlaying()
  const ready = usePostersReady(films)
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = films?.length ?? 0

  useEffect(() => {
    if (count < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const id = setInterval(() => setActive((a) => (a + 1) % count), 4000)
    return () => clearInterval(id)
  }, [count, paused])

  if (films?.length === 0) return null
  const current = films?.[active % count]

  return (
    <section
      aria-label="Now playing"
      aria-roledescription="carousel"
      className={`flex flex-col items-center ${className}`}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      // Only keyboard focus pauses; a clicked card keeps focus and would otherwise stall it.
      onFocus={(event) => setPaused(event.target.matches(":focus-visible"))}
      onBlur={() => setPaused(false)}
    >
      <div className="relative aspect-4/5 h-[min(50.6svh,29.9rem)] perspective-[80rem] max-md:h-[min(39.1svh,21.85rem)]">
        {films?.map((film, index) => {
          // Until the posters are in, every card waits small and hidden in the back slot; then
          // they all move to their places, so the stack opens up instead of popping in.
          const slot = ready ? slotOf((index - active + count) % count, count) : "back"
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
      <div
        aria-live="polite"
        className={`mt-4 text-center transition-[opacity,translate] delay-300 duration-1000 ease-site [text-shadow:0_1px_0.75rem_#000] motion-reduce:transition-none ${ready ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`}
      >
        {/* Placeholder text keeps the space reserved while the films load. */}
        <p
          key={current?._id ?? "loading"}
          className={`${ready ? "animate-enter" : ""} text-xl leading-tight font-black text-paper uppercase`}
        >
          {current?.name ?? "\u00a0"}
        </p>
        <p className={`${mono} mt-1 text-muted`}>{current ? showtime(current) : "\u00a0"}</p>
      </div>
    </section>
  )
}

export function HomeIntro() {
  return (
    <section
      className={`${section} relative z-10 grid min-h-[75svh] grid-cols-[1fr_50svh_1fr] items-center gap-x-12 pt-22 pb-12 text-paper [text-shadow:0_2px_1rem_#000,0_0_1.75rem_#000] max-sm:min-h-[84svh] max-sm:grid-cols-1 max-sm:content-center sm:pt-0 sm:pb-[25svh]`}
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
        <Link to="/movies" className={`${outlineButton} mt-6.5`}>
          <PillFace>Browse the films</PillFace>
        </Link>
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
      <div className="sticky top-0 flex h-svh flex-col justify-center pt-[4.94rem] pb-6 max-md:pt-22">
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
              <p className="font-sans text-3xl leading-[1.05] font-black tracking-tight text-paper uppercase md:text-4xl">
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
                          {"\u25B6\uFE0E"}
                        </span>
                        <span className="tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                        <span className="truncate pr-6 font-black">{meal.name}</span>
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
        className={`${section} scroll-mt-25 pt-15 pb-30 max-sm:scroll-mt-28 max-sm:pt-10 max-sm:pb-20`}
        id="now-playing"
        tabIndex={-1}
        aria-labelledby="playing-title"
      >
        <Reveal className="mb-13.75 max-sm:mb-9">
          <h2
            id="playing-title"
            className={`${sectionTitle} text-center text-4xl md:text-5xl lg:text-6xl`}
          >
            Now <em>playing.</em>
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
                className={`${sectionTitle} mb-6 text-center text-4xl md:text-5xl lg:text-6xl`}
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
              className={`${sectionTitle} pt-20 text-center text-4xl md:text-5xl lg:text-6xl`}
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
