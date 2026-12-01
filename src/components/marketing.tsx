import { InstagramLogo } from "@phosphor-icons/react"
import { useMutation } from "convex/react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { api } from "../../convex/_generated/api"
import { createChromeCutlery } from "../effects/chrome-cutlery.ts"
import { createMetalMark } from "../effects/metal-mark.ts"
import { errorText } from "../lib.ts"
import ChromeCanvas from "./chrome-canvas.tsx"
import { pill, PillFace } from "./pill.tsx"

const createContactDisc = (canvas: HTMLCanvasElement) =>
  createChromeCutlery(canvas, "flame", true, () => 1, 0, true, -0.95, 0.12)

export const section = "px-[max(7vw,1.875rem)] max-sm:px-6.25"
export const sectionTitle = "leading-[1.01] tracking-[-0.075em]"
export const mono = "font-mono text-xs tracking-[0.06em]"

// Every site button is the 3D chrome pill. Wrap the label in <PillFace>.
export const outlineButton = pill
export const solidButton = pill

export function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = ref.current
    if (
      !element ||
      !("IntersectionObserver" in window) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        element.classList.remove("supper-reveal-pending")
        observer.disconnect()
      },
      { threshold: 0.12 },
    )
    element.classList.add("supper-reveal-pending")
    observer.observe(element)
    return () => {
      observer.disconnect()
      element.classList.remove("supper-reveal-pending")
    }
  }, [])

  return (
    <div ref={ref} className={`supper-reveal ${className}`}>
      {children}
    </div>
  )
}

export function ChromeDisc({
  followPointer = false,
  className = "",
}: {
  followPointer?: boolean
  className?: string
}) {
  return (
    <div className={`pointer-events-none aspect-square ${className}`} aria-hidden="true">
      <ChromeCanvas
        create={createContactDisc}
        className="absolute inset-0"
        viewportPointer={followPointer}
      />
    </div>
  )
}

export function Brand({
  className = "",
  discClassName = "",
  wordmarkClassName = "",
  showMark = true,
  showWordmark = true,
}: {
  className?: string
  discClassName?: string
  wordmarkClassName?: string
  showMark?: boolean
  showWordmark?: boolean
}) {
  return (
    <Link
      className={`inline-flex w-max items-center gap-2.5 ${className}`}
      to="/"
      aria-label="Scenes & Supper"
    >
      {showMark && (
        <img src="/mark.png" alt="" className={`h-[1.375rem] w-auto flex-none ${discClassName}`} />
      )}
      {showWordmark && (
        <img src="/wordmark.png" alt="" className={`h-[0.9375rem] w-auto ${wordmarkClassName}`} />
      )}
    </Link>
  )
}

export function SiteFooter() {
  return (
    <>
      <div data-route-root className={`${section} relative pt-12 pb-4 text-paper max-sm:pt-8`}>
        <NewsletterSignup />
      </div>
      <footer
        data-route-root
        className={`${section} relative isolate grid min-h-[46rem] grid-rows-[1fr_auto] items-center overflow-hidden bg-[linear-gradient(180deg,transparent,#ffffff04_65%,#ffffff06)] pt-16 pb-9 text-paper max-sm:min-h-[38rem] max-sm:pt-12 max-sm:pb-5.5`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-[max(7vw,1.875rem)] -z-1 h-[min(40.8rem,96%)] w-[min(33.6rem,48vw)] -translate-y-1/2 max-sm:top-[8%] max-sm:right-0 max-sm:h-[72vw] max-sm:w-[60vw] max-sm:translate-y-0 max-sm:opacity-50"
        >
          <ChromeCanvas create={createMetalMark} className="h-full w-full" />
        </div>
        <Reveal className="relative py-24 max-sm:py-16">
          <h2 className={`${sectionTitle} mb-6.5 text-5xl md:text-6xl lg:text-7xl`}>
            Make tonight
            <br /> a <em>little</em> more cinematic.
          </h2>
          <Link
            to="/contact"
            className={`${outlineButton} min-h-15 px-9 text-sm max-sm:min-h-14 max-sm:px-7`}
          >
            <PillFace>Let’s plan a night</PillFace>
          </Link>
        </Reveal>
        <div className="relative grid min-h-14 grid-cols-[1fr_auto_1fr] items-center gap-5 max-lg:grid-cols-1 max-lg:justify-items-center max-lg:gap-4">
          <Link to="/" aria-label="Scenes & Supper home" className="inline-flex w-max">
            <img
              src="/wordmark-logo.svg"
              alt=""
              width={1093}
              height={230}
              loading="lazy"
              className="h-8 w-auto max-sm:h-6"
            />
          </Link>
          <FooterEmail />
          <div className="flex items-center gap-6 justify-self-end max-lg:justify-self-center max-sm:flex-wrap max-sm:justify-center max-sm:gap-3">
            <Link to="/refund-policy" className={`${mono} text-muted hover:text-paper`}>
              Refund policy
            </Link>
            <a
              href="https://www.instagram.com/scenesandsupper?lqvp=dXl2aWFiOXpnOGk1"
              target="_blank"
              rel="noreferrer"
              aria-label="Scenes & Supper on Instagram"
              className="text-muted transition-colors hover:text-paper"
            >
              <InstagramLogo size={24} aria-hidden="true" />
            </a>
            <a
              href="https://socialsatisfaction.agency"
              target="_blank"
              rel="noreferrer"
              className={`${mono} text-right text-muted hover:text-paper`}
            >
              Made by Social Satisfaction
            </a>
          </div>
        </div>
      </footer>
    </>
  )
}

// Compact signup in the footer's bottom row.
function FooterEmail() {
  const subscribe = useMutation(api.promotions.newsletter)
  const [email, setEmail] = useState("")
  const [state, setState] = useState<"idle" | "busy" | "done">("idle")
  const [error, setError] = useState<string | null>(null)

  if (state === "done")
    return (
      <p role="status" className={`${mono} text-paper`}>
        You're on the list.
      </p>
    )
  return (
    <form
      className="flex items-center gap-2"
      aria-label="Email updates"
      onSubmit={async (event) => {
        event.preventDefault()
        setState("busy")
        setError(null)
        try {
          await subscribe({ email })
          setState("done")
        } catch (err) {
          setError(errorText(err))
          setState("idle")
        }
      }}
    >
      <label htmlFor="footer-email" className="sr-only">
        Email address
      </label>
      <input
        id="footer-email"
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder={error ?? "Email for updates"}
        aria-invalid={error ? true : undefined}
        className="min-h-10 w-60 rounded-full border border-line bg-[#111] px-4 text-sm text-paper outline-none placeholder:text-neutral-500 focus:border-paper aria-invalid:border-red-400/60 max-sm:w-48"
      />
      <button
        type="submit"
        disabled={state === "busy"}
        className={`${pill} min-h-10 px-5 text-[0.7rem]`}
      >
        <PillFace>Join</PillFace>
      </button>
    </form>
  )
}

function NewsletterSignup() {
  const subscribe = useMutation(api.promotions.newsletter)
  const [email, setEmail] = useState("")
  const [state, setState] = useState<"idle" | "busy" | "done">("idle")
  const [error, setError] = useState<string | null>(null)

  return (
    <section
      aria-labelledby="newsletter-title"
      className="relative overflow-hidden rounded-[1.25rem] border border-paper/25 bg-[radial-gradient(120%_140%_at_50%_0%,#f4efe61f,#f4efe608_45%,#050505cc)] px-6 py-14 text-center shadow-[0_2rem_6rem_-2rem_#000,inset_0_1px_0_#f4efe62e] max-sm:px-5 max-sm:py-10"
    >
      <p className={`${mono} mb-4 text-paper/70 uppercase`}>The Supper List</p>
      <h2
        id="newsletter-title"
        className={`${sectionTitle} mx-auto max-w-3xl text-4xl md:text-6xl`}
      >
        Get the <em>next</em> reel first.
      </h2>
      <p className="mx-auto mt-4 max-w-md text-base text-neutral-300">
        New dinners, menus and recipes in your inbox. No spam.
      </p>
      {state === "done" ? (
        <p role="status" className="mt-6 text-paper">
          You're on the list.
        </p>
      ) : (
        <form
          className="mx-auto mt-8 flex max-w-xl gap-2.5 max-sm:flex-col"
          onSubmit={async (event) => {
            event.preventDefault()
            setState("busy")
            setError(null)
            try {
              await subscribe({ email })
              setState("done")
            } catch (err) {
              setError(errorText(err))
              setState("idle")
            }
          }}
        >
          <label htmlFor="newsletter-email" className="sr-only">
            Email address
          </label>
          <input
            id="newsletter-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="min-h-14 flex-1 rounded-full border border-paper/30 bg-[#151515] px-6 text-base text-paper outline-none placeholder:text-neutral-600 focus:border-paper"
          />
          <button
            type="submit"
            disabled={state === "busy"}
            className={`${solidButton} min-h-14 px-8 text-sm`}
          >
            <PillFace>{state === "busy" ? "Signing up…" : "Sign up"}</PillFace>
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
    </section>
  )
}
