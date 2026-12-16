import {
  ArrowRight,
  CalendarBlank,
  CaretDown,
  CaretRight,
  Clock,
  MapPin,
  Minus,
  Plus,
  type Icon,
} from "@phosphor-icons/react"
import { useAction, useMutation, useQuery } from "convex/react"
import { useRef, useState, type ReactNode } from "react"
import { useLocation } from "react-router"
import { api } from "../../convex/_generated/api"
import type { Doc } from "../../convex/_generated/dataModel"
import { isComingSoon, MAX_PER_PERSON, MIN_SEATS, ticketTypesOf } from "../../convex/tickets.ts"
import { errorText, longDate, time } from "../lib.ts"
import { useMe } from "./auth.tsx"
import { Alert, Button, ButtonLink, Field, Input, Textarea } from "./ui.tsx"

type Dinner = Pick<
  Doc<"events">,
  | "_id"
  | "slug"
  | "startsAt"
  | "comingSoon"
  | "address"
  | "capacity"
  | "sold"
  | "priceCents"
  | "ticketTypes"
  | "published"
>

type Counts = Record<string, number>
// ?tickets=general:2,vip:1 survives the trip through sign-in.
const parseCounts = (raw: string | null): Counts =>
  Object.fromEntries(
    (raw ?? "")
      .split(",")
      .map((part) => part.split(":"))
      .filter(([id, n]) => id && Number.isInteger(Number(n)) && Number(n) > 0)
      .map(([id, n]) => [id, Number(n)]),
  )
const formatCounts = (counts: Counts) =>
  Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${id}:${n}`)
    .join(",")
const steps = ["Tickets", "Guests", "Requests", "Review"]

type Guest = { firstName: string; lastName: string }
const blank: Guest = { firstName: "", lastName: "" }
const filled = (g: Guest) => !!g.firstName.trim() && !!g.lastName.trim()
const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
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
      {isComingSoon(dinner) ? (
        <Fact label="Date" icon={CalendarBlank}>
          Date coming soon
        </Fact>
      ) : (
        <>
          <Fact label="Date" icon={CalendarBlank}>
            <time dateTime={dateTime}>{longDate(dinner.startsAt)}</time>
          </Fact>
          <Fact label="Time" icon={Clock}>
            <time dateTime={dateTime}>{time(dinner.startsAt)}</time>
          </Fact>
        </>
      )}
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
  // Guest checkout: buying without an account. The tickets go to this email.
  const [asGuest, setAsGuest] = useState(false)
  const [buyer, setBuyer] = useState({ firstName: "", lastName: "", email: "" })
  const guestMode = !loading && !isAuthenticated && asGuest
  const [requests, setRequests] = useState({ allergies: "", dietary: "", seating: "" })
  const [learnMore, setLearnMore] = useState<string | null>(null)
  const held = useQuery(api.orders.heldFor, isAuthenticated ? { eventId: dinner._id } : "skip") ?? 0
  const types = ticketTypesOf(dinner)
  const seatsLeft = Math.max(0, dinner.capacity - dinner.sold)
  const allowed = MAX_PER_PERSON - held
  const limit = Math.min(allowed, seatsLeft)
  const [initial] = useState(() => {
    const counts = parseCounts(new URLSearchParams(location.search).get("tickets"))
    const total = Object.values(counts).reduce((a, b) => a + b, 0)
    return total >= MIN_SEATS && total <= MAX_PER_PERSON ? counts : null
  })
  const [counts, setCounts] = useState<Counts>(
    () => initial ?? (types.length === 1 ? { [types[0].id]: MIN_SEATS } : {}),
  )
  const lines = types
    .map((t) => ({ ...t, quantity: counts[t.id] ?? 0 }))
    .filter((l) => l.quantity > 0)
  const qty = lines.reduce((n, l) => n + l.quantity, 0)
  const totalCents = lines.reduce((n, l) => n + l.priceCents * l.quantity, 0)
  const [overMax, setOverMax] = useState(false)
  const setCount = (id: string, n: number) => {
    setOverMax(false)
    setCounts({ ...counts, [id]: Math.max(0, n) })
  }
  const [step, setStep] = useState(initial ? 1 : 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const canContinue = qty >= MIN_SEATS && qty <= limit
  const others = Array.from({ length: qty - 1 }, (_, i) => guests[i] ?? blank)
  const needsName = isAuthenticated && !me?.hasFullName
  const guestsReady =
    (guestMode ? filled(buyer) && validEmail(buyer.email) : !needsName || filled(draft)) &&
    others.every(filled)
  const setGuest = (i: number, g: Guest) => {
    const next = [...others]
    next[i] = g
    setGuests(next)
  }
  const subtotal = dollars.format(totalCents / 100)
  const returnParams = new URLSearchParams(location.search)
  returnParams.set("tickets", formatCounts(counts))
  const signInPath = `/sign-in?next=${encodeURIComponent(`${location.pathname}?${returnParams}`)}`

  function goTo(next: number) {
    setError(null)
    setStep(next)
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  if (dinner.startsAt <= Date.now()) {
    return <p className="mt-6 text-muted">This dinner already happened.</p>
  }
  if (!dinner.published) return null
  if (isComingSoon(dinner)) {
    return <p className="mt-6 text-muted">Tickets go on sale once the date is set.</p>
  }
  if (held >= MAX_PER_PERSON || allowed < MIN_SEATS) {
    return (
      <p className="mt-6 text-muted">
        You have {held} tickets for this dinner, the most one person can buy. They're in your
        account.
      </p>
    )
  }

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
            {["Select tickets", "Guest names", "Requests", "Review your order"][step]}
          </h2>
          {step === 0 && (
            <div className="space-y-3">
              {types.map((type) => {
                const n = counts[type.id] ?? 0
                return (
                  <div
                    key={type.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-white/[0.025] px-4 py-5 sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-semibold">{type.name}</h3>
                      {type.description && (
                        <p className="mt-1 text-sm text-muted">{type.description}</p>
                      )}
                      <p className="mt-2 text-lg font-semibold tabular-nums">
                        {dollars.format(type.priceCents / 100)}
                      </p>
                      {type.includes && type.includes.length > 0 && (
                        <>
                          <button
                            type="button"
                            aria-expanded={learnMore === type.id}
                            aria-controls={`includes-${type.id}`}
                            onClick={() => setLearnMore(learnMore === type.id ? null : type.id)}
                            className="mt-2 inline-flex items-center gap-1.5 text-sm text-paper underline-offset-4 hover:underline"
                          >
                            Learn more
                            <CaretDown
                              size={14}
                              weight="bold"
                              aria-hidden="true"
                              className={`transition-transform duration-300 ${learnMore === type.id ? "rotate-180" : ""}`}
                            />
                          </button>
                          <div
                            id={`includes-${type.id}`}
                            className={`grid transition-[grid-template-rows] duration-300 ease-site ${learnMore === type.id ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                          >
                            <ul className="list-disc space-y-1 overflow-hidden pl-5 text-sm text-neutral-300 [&>li:first-child]:mt-2">
                              {type.includes.map((line, i) => (
                                <li key={i}>{line}</li>
                              ))}
                            </ul>
                          </div>
                        </>
                      )}
                    </div>
                    <div
                      role="group"
                      aria-label={`${type.name} quantity`}
                      className="flex items-center gap-1.5"
                    >
                      <Button
                        type="button"
                        className="size-14 p-0 text-2xl"
                        aria-label={`Remove one ${type.name} ticket`}
                        disabled={n <= 0}
                        onClick={() => setCount(type.id, n - 1)}
                      >
                        <Minus size={34} weight="bold" aria-hidden="true" />
                      </Button>
                      <output
                        aria-label={`${type.name} tickets selected`}
                        className="grid size-14 place-items-center rounded-md border border-line font-mono text-lg tabular-nums"
                      >
                        {n}
                      </output>
                      <Button
                        type="button"
                        className="size-14 p-0 text-2xl"
                        aria-label={`Add one ${type.name} ticket`}
                        disabled={qty >= seatsLeft}
                        onClick={() =>
                          qty >= allowed ? setOverMax(true) : setCount(type.id, n + 1)
                        }
                      >
                        <Plus size={34} weight="bold" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                )
              })}
              <p className="text-sm text-muted">
                {seatsLeft < MIN_SEATS
                  ? "Sold out."
                  : MIN_SEATS > 1
                    ? `Select a minimum of ${MIN_SEATS} tickets. You can mix ticket types.`
                    : "You can mix ticket types."}
                {seatsLeft >= MIN_SEATS && seatsLeft <= 10 && ` Only ${seatsLeft} left.`}
              </p>
              {overMax && (
                <p role="status" className="text-sm font-medium text-paper">
                  {held > 0
                    ? `You already have ${held} tickets. The maximum is ${MAX_PER_PERSON} tickets per person for each dinner.`
                    : `The maximum is ${MAX_PER_PERSON} tickets per person for each dinner.`}
                </p>
              )}
            </div>
          )}
          {step === 1 && (
            <div className="rounded-xl border border-line p-4 text-sm">
              {loading ? (
                <p role="status" className="text-muted">
                  Checking your account…
                </p>
              ) : isAuthenticated || asGuest ? (
                <ol className="space-y-5">
                  <li>
                    <p className="font-medium">Ticket 1{guestMode && ", that's you"}</p>
                    {guestMode ? (
                      <>
                        <GuestFields guest={buyer} onChange={(g) => setBuyer({ ...buyer, ...g })} />
                        <div className="mt-4">
                          <Field label="Email" hint="We send your tickets here">
                            <Input
                              type="email"
                              autoComplete="email"
                              value={buyer.email}
                              onChange={(e) => setBuyer({ ...buyer, email: e.target.value })}
                              maxLength={200}
                              required
                            />
                          </Field>
                        </div>
                      </>
                    ) : needsName ? (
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
                <div className="space-y-4">
                  <p className="text-muted">
                    Sign in, or check out as a guest. Guests don't need an account: your tickets
                    come by email, with a link to see them any time.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <ButtonLink to={signInPath}>Sign in</ButtonLink>
                    <Button type="button" variant="ghost" onClick={() => setAsGuest(true)}>
                      Continue as guest
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
          {step === 2 && (
            <fieldset className="space-y-4 rounded-xl border border-line p-4 text-sm">
              <legend className="sr-only">Requests</legend>
              <p className="text-muted">
                All optional. The kitchen and front of house see these for your party.
              </p>
              <Field label="Allergies" hint="Who, and what they're allergic to">
                <Textarea
                  value={requests.allergies}
                  onChange={(e) => setRequests({ ...requests, allergies: e.target.value })}
                  maxLength={500}
                />
              </Field>
              <Field label="Dietary requests" hint="Vegetarian, no pork, gluten free…">
                <Textarea
                  value={requests.dietary}
                  onChange={(e) => setRequests({ ...requests, dietary: e.target.value })}
                  maxLength={500}
                />
              </Field>
              <Field label="Seating requests" hint="Anyone you'd like to sit with">
                <Textarea
                  value={requests.seating}
                  onChange={(e) => setRequests({ ...requests, seating: e.target.value })}
                  maxLength={500}
                />
              </Field>
            </fieldset>
          )}
          {step === 3 && (
            <dl className="space-y-3 rounded-xl border border-line p-4 text-sm">
              {lines.map((l, i) => (
                <div
                  key={l.id}
                  className={`flex flex-wrap justify-between gap-x-4 gap-y-1 ${i > 0 ? "border-t border-line pt-3" : ""}`}
                >
                  <dt>{l.name}</dt>
                  <dd className="text-muted">
                    {l.quantity} × {dollars.format(l.priceCents / 100)}
                  </dd>
                </div>
              ))}
              {guestMode && (
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-line pt-3">
                  <dt>Tickets go to</dt>
                  <dd className="text-muted">{buyer.email.trim()}</dd>
                </div>
              )}
              {[
                guestMode
                  ? buyer
                  : { firstName: me?.firstName ?? "", lastName: me?.lastName ?? "" },
                ...others,
              ].map((g, i) => (
                <div
                  key={i}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-line pt-3"
                >
                  <dt>Ticket {i + 1}</dt>
                  <dd className="text-muted">
                    {g.firstName} {g.lastName}
                  </dd>
                </div>
              ))}
              {(
                [
                  ["Allergies", requests.allergies],
                  ["Dietary requests", requests.dietary],
                  ["Seating requests", requests.seating],
                ] as const
              ).map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-line pt-3"
                >
                  <dt>{label}</dt>
                  <dd className="text-muted">{value.trim() || "None"}</dd>
                </div>
              ))}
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
            {step > 0 && canContinue && !loading && !isAuthenticated && !asGuest ? null : step <
              3 ? (
              <Button
                type="button"
                className="min-h-12 min-w-28 sm:min-w-40"
                disabled={busy || !canContinue || (step === 1 && (loading || !guestsReady))}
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
                disabled={
                  busy ||
                  !canContinue ||
                  loading ||
                  (isAuthenticated ? !me?.hasFullName : !guestMode || !guestsReady)
                }
                onClick={async () => {
                  setBusy(true)
                  setError(null)
                  try {
                    window.location.href = await checkout({
                      eventId: dinner._id,
                      items: lines.map((l) => ({ typeId: l.id, quantity: l.quantity })),
                      guests: others,
                      dietary: requests.dietary.trim() || null,
                      allergies: requests.allergies,
                      seating: requests.seating,
                      buyer: isAuthenticated
                        ? undefined
                        : {
                            firstName: buyer.firstName.trim(),
                            lastName: buyer.lastName.trim(),
                            email: buyer.email.trim(),
                          },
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
