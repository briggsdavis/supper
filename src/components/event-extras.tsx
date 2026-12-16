import { Check, Copy, Export } from "@phosphor-icons/react"
import { useMutation } from "convex/react"
import { useState, type ReactNode } from "react"
import { api } from "../../convex/_generated/api"
import type { Doc, Id } from "../../convex/_generated/dataModel"
import { MAX_PER_PERSON, seatsLeft, ticketTypesOf } from "../../convex/tickets.ts"
import { errorText, time } from "../lib.ts"
import { useMe } from "./auth.tsx"
import { Alert, Button, Field, Input, Select } from "./ui.tsx"

type BannerEvent = Pick<
  Doc<"events">,
  "capacity" | "sold" | "comingSoon" | "sellingFast" | "greatForKids" | "startsAt"
>

export const isSoldOut = (e: BannerEvent) =>
  !e.comingSoon && e.startsAt > Date.now() && seatsLeft(e) === 0

// Banners across the top of an experience's poster: Sold out (automatic), then the
// stickers admins switch on.
export function EventBanners({ event, large }: { event: BannerEvent; large?: boolean }) {
  const soldOut = isSoldOut(event)
  const banners: [string, string][] = [
    ...(soldOut ? [["Sold out", "bg-red-600 text-white"] as [string, string]] : []),
    ...(!soldOut && event.sellingFast
      ? [["Selling fast", "bg-amber-400 text-neutral-950"] as [string, string]]
      : []),
    ...(event.greatForKids
      ? [["Great for kids", "bg-sky-400 text-neutral-950"] as [string, string]]
      : []),
  ]
  if (banners.length === 0) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col">
      {banners.map(([label, tone]) => (
        <p
          key={label}
          className={`${tone} text-center font-black tracking-[0.12em] uppercase shadow-[0_0.25rem_1rem_#0006] ${
            large ? "py-2.5 text-sm" : "py-1.5 text-[0.68rem]"
          }`}
        >
          {label}
        </p>
      ))}
    </div>
  )
}

// Share opens the device's share sheet (or copies where there is none); the button next to
// it always just copies the link.
export function ShareButton({ title, text }: { title: string; text?: string }) {
  const [copied, setCopied] = useState(false)
  const url = () => window.location.href.split(/[?#]/)[0]
  const copy = async () => {
    await navigator.clipboard.writeText(url())
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        onClick={async () => {
          if (!navigator.share) return copy()
          try {
            await navigator.share({ title, text, url: url() })
          } catch {
            // Closing the share sheet is not an error.
          }
        }}
      >
        <Export size={16} aria-hidden="true" />
        Share
      </Button>
      <Button
        type="button"
        variant="ghost"
        aria-label={copied ? "Link copied" : "Copy link"}
        title={copied ? "Link copied" : "Copy link"}
        className="aspect-square px-0!"
        onClick={copy}
      >
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-white/10 py-4 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm font-semibold text-paper">{label}</dt>
      <dd className="whitespace-pre-line text-neutral-300">{children}</dd>
    </div>
  )
}

const duration = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(" ")
}

type GuideEvent = Pick<
  Doc<"events">,
  | "startsAt"
  | "comingSoon"
  | "runtimeMinutes"
  | "ageGuidance"
  | "accessibility"
  | "nonAlcoholic"
  | "childTickets"
  | "ticketTypes"
  | "priceCents"
  | "note"
>

export function GuestGuide({ event }: { event: GuideEvent }) {
  const types = ticketTypesOf(event)
  const included = types.filter((t) => t.includes?.length)
  return (
    <section className="mt-16 border-t border-white/10 pt-12">
      <h2 className="font-display text-3xl tracking-[0.04em] text-paper uppercase">Guest guide</h2>
      <dl className="mt-6 max-w-3xl border-b border-white/10">
        {event.runtimeMinutes && (
          <Row label="Runtime">
            {duration(event.runtimeMinutes)}
            {!event.comingSoon &&
              `. Ends around ${time(event.startsAt + event.runtimeMinutes * 60_000)}.`}
          </Row>
        )}
        {event.ageGuidance && <Row label="Age guidance">{event.ageGuidance}</Row>}
        <Row label="Children">
          {event.childTickets
            ? "Children have their own ticket. Pick Children's ticket for each child."
            : "Children need a regular ticket."}
        </Row>
        {event.nonAlcoholic && <Row label="Non-alcoholic options">{event.nonAlcoholic}</Row>}
        {event.accessibility && <Row label="Accessibility">{event.accessibility}</Row>}
        {included.length > 0 && (
          <Row label="What's included">
            <div className="space-y-3">
              {included.map((t) => (
                <div key={t.id}>
                  {types.length > 1 && <p className="font-semibold text-paper">{t.name}</p>}
                  <ul className="list-disc space-y-0.5 pl-5">
                    {t.includes!.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Row>
        )}
        {event.note && <Row label="Good to know">{event.note}</Row>}
      </dl>
    </section>
  )
}

export function WaitlistForm({ eventId }: { eventId: Id<"events"> }) {
  const join = useMutation(api.waitlist.join)
  const { me } = useMe()
  const [email, setEmail] = useState<string | null>(null)
  const [party, setParty] = useState("2")
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const value = email ?? me?.email ?? ""
  if (done)
    return (
      <p role="status" className="mt-8 max-w-xl rounded-xl border border-line p-5 text-paper">
        You're on the waitlist. If seats open up, we'll email {value}.
      </p>
    )
  return (
    <form
      className="mt-8 max-w-xl space-y-4 rounded-xl border border-line bg-white/[0.025] p-5"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          await join({ eventId, email: value, partySize: Number(party) })
          setDone(true)
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}
    >
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-paper">Sold out</h2>
        <p className="mt-1 text-sm text-muted">
          Join the waitlist and we'll email you if seats open up or we add an encore.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <Field label="Email">
          <Input
            type="email"
            value={value}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </Field>
        <Field label="Party size">
          <Select value={party} onChange={(e) => setParty(e.target.value)}>
            {Array.from({ length: MAX_PER_PERSON }, (_, i) => (
              <option key={i + 1}>{i + 1}</option>
            ))}
          </Select>
        </Field>
      </div>
      {error && <Alert>{error}</Alert>}
      <Button disabled={busy}>Join the waitlist</Button>
    </form>
  )
}
