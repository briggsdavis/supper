import {
  ArrowRight,
  CalendarBlank,
  CaretRight,
  Clock,
  MapPin,
  Minus,
  Plus,
  type Icon,
} from "@phosphor-icons/react"
import { useAction, useMutation } from "convex/react"
import { useRef, useState, type ReactNode } from "react"
import { useLocation } from "react-router"
import { api } from "../../convex/_generated/api"
import type { Doc } from "../../convex/_generated/dataModel"
import { errorText, longDate, time } from "../lib.ts"
import { useMe } from "./auth.tsx"
import { Alert, Button, ButtonLink, Field, Input, Textarea } from "./ui.tsx"

type Dinner = Pick<
  Doc<"events">,
  "_id" | "slug" | "startsAt" | "address" | "capacity" | "sold" | "priceCents" | "published"
>

const MIN_SEATS = 2
const MAX_SEATS = 10
const steps = ["Tickets", "Guests", "Dietary", "Review"]

type Guest = { firstName: string; lastName: string }
const blank: Guest = { firstName: "", lastName: "" }
const filled = (g: Guest) => !!g.firstName.trim() && !!g.lastName.trim()
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

function Fact({ label, icon: Icon, children }: { label: string; icon: Icon; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <dt className="shrink-0 text-muted">
        <Icon size={20} role="img" aria-label={label} />
      </dt>
      <dd className="font-medium text-paper">{children}</dd>
    </div>
  )
}

export function DinnerFacts({ dinner }: { dinner: Dinner }) {
  const dateTime = new Date(dinner.startsAt).toISOString()
  return (
    <dl className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
      <Fact label="Date" icon={CalendarBlank}>
        <time dateTime={dateTime}>{longDate(dinner.startsAt)}</time>
      </Fact>
      <Fact label="Time" icon={Clock}>
        <time dateTime={dateTime}>{time(dinner.startsAt)}</time>
      </Fact>
      <Fact label="Address" icon={MapPin}>
        {dinner.address}
      </Fact>
    </dl>
  )
}

export default function DinnerTickets({ dinner }: { dinner: Dinner }) {
  const location = useLocation()
  const { isAuthenticated, loading, me } = useMe()
  const checkout = useAction(api.square.checkout)
  const setName = useMutation(api.users.setName)
  const [name, setNameDraft] = useState<{ firstName: string; lastName: string } | null>(null)
  const draft = name ?? { firstName: me?.firstName ?? "", lastName: me?.lastName ?? "" }
  const [guests, setGuests] = useState<Guest[]>([])
  const [hasDiet, setHasDiet] = useState<boolean | null>(null)
  const [diet, setDiet] = useState("")
  const seatsLeft = Math.max(0, dinner.capacity - dinner.sold)
  const limit = Math.min(MAX_SEATS, seatsLeft)
  const [initialQty] = useState(() => {
    const qty = Number(new URLSearchParams(location.search).get("tickets"))
    return Number.isInteger(qty) && qty >= MIN_SEATS && qty <= MAX_SEATS ? qty : null
  })
  const [qty, setQty] = useState(initialQty ?? MIN_SEATS)
  const [step, setStep] = useState(initialQty ? 1 : 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const canContinue = qty >= MIN_SEATS && qty <= limit
  const others = Array.from({ length: qty - 1 }, (_, i) => guests[i] ?? blank)
  const needsName = !me?.hasFullName
  const dietReady = hasDiet === false || (hasDiet === true && !!diet.trim())
  const guestsReady = (!needsName || filled(draft)) && others.every(filled)
  const setGuest = (i: number, g: Guest) => {
    const next = [...others]
    next[i] = g
    setGuests(next)
  }
  const price = dollars.format(dinner.priceCents / 100)
  const subtotal = dollars.format((dinner.priceCents * qty) / 100)
  const returnParams = new URLSearchParams(location.search)
  returnParams.set("tickets", String(qty))
  const signInPath = `/sign-in?next=${encodeURIComponent(`${location.pathname}?${returnParams}`)}`
  const ticketCount = `${qty} ${qty === 1 ? "ticket" : "tickets"}`

  function goTo(next: number) {
    setError(null)
    setStep(next)
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  if (dinner.startsAt <= Date.now()) {
    return <p className="mt-6 text-muted">This dinner already happened.</p>
  }
  if (!dinner.published) return null

  return (
    <section className="mt-8 max-w-2xl text-paper" aria-label="Ticket checkout">
      <ol
        aria-label="Checkout progress"
        className="mb-6 inline-flex flex-wrap items-center gap-2 rounded-full border border-line px-4 py-2 text-sm sm:gap-3"
      >
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={index === step ? "step" : undefined}
            className={index === step ? "font-semibold text-paper" : "text-muted"}
          >
            {index > 0 && (
              <CaretRight
                aria-hidden="true"
                size={12}
                className="mr-2 inline-block align-[-0.05em] text-muted sm:mr-3"
              />
            )}
            {label}
          </li>
        ))}
      </ol>

      <div>
        <div>
          <h2
            ref={heading}
            tabIndex={-1}
            className="mb-5 text-2xl font-semibold tracking-tight focus:outline-none"
          >
            {["Select tickets", "Guest names", "Dietary restrictions", "Review your order"][step]}
          </h2>
          {step === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-white/[0.025] px-4 py-5 sm:px-5">
              <div>
                <h3 className="text-lg font-semibold">General admission</h3>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                  <span className="text-lg font-semibold tabular-nums">{price}</span>
                  <span className="text-sm text-muted">
                    {seatsLeft >= MIN_SEATS ? `${seatsLeft} seats available` : "Sold out"}
                  </span>
                </p>
              </div>
              <div role="group" aria-label="Ticket quantity" className="flex items-center gap-1.5">
                <Button
                  type="button"
                  className="size-14 p-0 text-2xl"
                  aria-label="Remove one ticket"
                  disabled={qty <= MIN_SEATS}
                  onClick={() => setQty(Math.max(MIN_SEATS, qty - 1))}
                >
                  <Minus size={34} weight="bold" aria-hidden="true" />
                </Button>
                <output
                  aria-label="Selected tickets"
                  className="grid size-14 place-items-center rounded-md border border-line font-mono text-lg tabular-nums"
                >
                  {qty}
                </output>
                <Button
                  type="button"
                  className="size-14 p-0 text-2xl"
                  aria-label="Add one ticket"
                  disabled={qty >= limit}
                  onClick={() => setQty(qty + 1)}
                >
                  <Plus size={34} weight="bold" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
          {step === 1 && (
            <div className="rounded-xl border border-line p-4 text-sm">
              {loading ? (
                <p role="status" className="text-muted">
                  Checking your account…
                </p>
              ) : isAuthenticated ? (
                <ol className="space-y-5">
                  <li>
                    <p className="font-medium">Ticket 1</p>
                    {needsName ? (
                      <GuestFields guest={draft} onChange={setNameDraft} />
                    ) : (
                      <p className="mt-1 text-muted">
                        {me?.firstName} {me?.lastName}
                      </p>
                    )}
                  </li>
                  {others.map((guest, i) => (
                    <li key={i} className="border-t border-line pt-5">
                      <p className="font-medium">Ticket {i + 2}</p>
                      <GuestFields guest={guest} onChange={(g) => setGuest(i, g)} />
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-muted">Sign in to continue.</p>
              )}
            </div>
          )}
          {step === 2 && (
            <fieldset className="rounded-xl border border-line p-4 text-sm">
              <legend className="sr-only">Dietary restrictions</legend>
              <p className="font-medium">Does anyone in your party have dietary restrictions?</p>
              <div className="mt-3 flex gap-2">
                {[true, false].map((value) => (
                  <Button
                    key={String(value)}
                    type="button"
                    variant={hasDiet === value ? undefined : "ghost"}
                    aria-pressed={hasDiet === value}
                    onClick={() => {
                      setHasDiet(value)
                      if (!value) goTo(3)
                    }}
                  >
                    {value ? "Yes" : "No"}
                  </Button>
                ))}
              </div>
              {hasDiet && (
                <div className="mt-4">
                  <Field label="Tell us what we should know">
                    <Textarea
                      value={diet}
                      onChange={(e) => setDiet(e.target.value)}
                      maxLength={500}
                      required
                      autoFocus
                    />
                  </Field>
                </div>
              )}
            </fieldset>
          )}
          {step === 3 && (
            <dl className="space-y-3 rounded-xl border border-line p-4 text-sm">
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                <dt>General admission</dt>
                <dd className="text-muted">
                  {ticketCount} · {price} each
                </dd>
              </div>
              {[{ firstName: me?.firstName ?? "", lastName: me?.lastName ?? "" }, ...others].map(
                (g, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-line pt-3"
                  >
                    <dt>Ticket {i + 1}</dt>
                    <dd className="text-muted">
                      {g.firstName} {g.lastName}
                    </dd>
                  </div>
                ),
              )}
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-line pt-3">
                <dt>Dietary restrictions</dt>
                <dd className="text-muted">{hasDiet ? diet.trim() : "None"}</dd>
              </div>
            </dl>
          )}
          {error && (
            <div className="mt-4">
              <Alert>{error}</Alert>
            </div>
          )}
          {!busy && qty > limit && (
            <p role="status" className="mt-4 text-sm text-muted">
              {limit < MIN_SEATS
                ? "This screening is sold out."
                : `Reduce your selection to ${limit} tickets.`}
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white/[0.025] px-4 py-5 sm:px-5">
          <div aria-live="polite">
            <p className="font-medium">Subtotal</p>
            <p className="text-2xl font-semibold tabular-nums">{subtotal}</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {step > 0 && (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => goTo(step - 1)}>
                Back
              </Button>
            )}
            {step > 0 && canContinue && !loading && !isAuthenticated ? (
              <ButtonLink to={signInPath}>Sign in</ButtonLink>
            ) : step === 2 && !hasDiet ? null : step < 3 ? (
              <Button
                type="button"
                className="min-h-12 min-w-28 sm:min-w-40"
                disabled={
                  busy ||
                  !canContinue ||
                  (step === 1 && (loading || !guestsReady)) ||
                  (step === 2 && !dietReady)
                }
                onClick={async () => {
                  if (step !== 1) return goTo(step + 1)
                  setBusy(true)
                  setError(null)
                  try {
                    if (needsName) {
                      await setName(draft)
                      setNameDraft(null)
                    }
                    goTo(2)
                  } catch (e) {
                    setError(errorText(e))
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                {limit < MIN_SEATS ? "Sold out" : "Next"}
                {limit >= MIN_SEATS && <ArrowRight size={16} weight="bold" aria-hidden="true" />}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={busy || !canContinue || loading || !isAuthenticated || !me?.hasFullName}
                onClick={async () => {
                  setBusy(true)
                  setError(null)
                  try {
                    window.location.href = await checkout({
                      eventId: dinner._id,
                      quantity: qty,
                      guests: others,
                      dietary: hasDiet ? diet : null,
                    })
                  } catch (e) {
                    setError(errorText(e))
                    setBusy(false)
                  }
                }}
              >
                {busy ? "Opening checkout…" : "Continue to payment"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function GuestFields({ guest, onChange }: { guest: Guest; onChange: (guest: Guest) => void }) {
  return (
    <div className="mt-3 grid gap-4 sm:grid-cols-2">
      <Field label="First name">
        <Input
          value={guest.firstName}
          onChange={(e) => onChange({ ...guest, firstName: e.target.value })}
          maxLength={40}
          required
        />
      </Field>
      <Field label="Last name">
        <Input
          value={guest.lastName}
          onChange={(e) => onChange({ ...guest, lastName: e.target.value })}
          maxLength={40}
          required
        />
      </Field>
    </div>
  )
}
