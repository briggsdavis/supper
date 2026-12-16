import { useMutation, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link, useParams } from "react-router"
import { api } from "../../convex/_generated/api"
import { linesSummary } from "../../convex/tickets.ts"
import { RequireAuth } from "../components/auth.tsx"
import { Alert, Button, Loading, NotFound, Page, Poster } from "../components/ui.tsx"
import { mountTicket } from "../effects/chrome-ticket.ts"
import { TZ, errorText, money, time } from "../lib.ts"

type Order = NonNullable<FunctionReturnType<typeof api.orders.byRef>>

// /tickets/<token>: the private ticket link from the confirmation email. No sign-in needed.
// /account/tickets/<id>: older links, for the signed-in buyer.
export default function TicketPage() {
  const token = useParams().token
  if (token) return <TokenTicket token={token} />
  return (
    <RequireAuth>
      <TicketView />
    </RequireAuth>
  )
}

function TokenTicket({ token }: { token: string }) {
  const order = useQuery(api.orders.byToken, { token })
  if (order === undefined) return <Loading />
  if (order === null || order.status !== "paid" || !order.event) return <NotFound what="ticket" />
  return (
    <Page className="max-w-3xl py-16">
      <MovieTicket order={order} />
      <Resend token={token} email={order.email} />
    </Page>
  )
}

function Resend({ token, email }: { token: string; email?: string }) {
  const resend = useMutation(api.orders.resend)
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle")
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="mt-10 flex flex-wrap items-center gap-4 border-t border-line pt-8">
      <Button
        type="button"
        variant="ghost"
        disabled={state === "busy"}
        onClick={async () => {
          setState("busy")
          setError(null)
          try {
            await resend({ token })
            setState("sent")
          } catch (e) {
            setError(errorText(e))
            setState("idle")
          }
        }}
      >
        {state === "busy" ? "Sending…" : "Resend confirmation"}
      </Button>
      <p role="status" className="text-sm text-muted">
        {state === "sent"
          ? `Sent${email ? ` to ${email}` : ""}. Check your spam folder if it isn't there in a minute.`
          : "Keep this page's link. Anyone with it can see these tickets."}
      </p>
      {error && <Alert>{error}</Alert>}
    </div>
  )
}

function TicketView() {
  const ref = useParams().id ?? ""
  const order = useQuery(api.orders.byRef, { ref })
  if (order === undefined) return <Loading />
  if (order === null || order.status !== "paid" || !order.event) return <NotFound what="ticket" />
  return (
    <Page className="max-w-3xl py-16">
      <Link to="/account" className="text-sm text-muted underline underline-offset-4">
        Your tickets
      </Link>
      <div className="mt-8">
        <MovieTicket order={order} />
      </div>
    </Page>
  )
}

const dateParts = (ts: number) => {
  const d = new Date(ts)
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", { ...o, timeZone: TZ })
  return {
    day: f({ weekday: "short" }),
    date: f({ month: "short", day: "numeric" }),
    year: f({ year: "numeric" }),
  }
}

function Stub({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="font-mono text-[0.65rem] tracking-[0.2em] text-neutral-500 uppercase">
        {label}
      </p>
      <p className="mt-1 font-mono text-sm whitespace-nowrap text-paper uppercase">{children}</p>
    </div>
  )
}

function Barcode({ seed }: { seed: string }) {
  const bars = Array.from(seed.repeat(4), (c, i) => ((c.charCodeAt(0) * (i + 7)) % 3) + 1)
  return (
    <div aria-hidden="true" className="flex h-10 items-stretch gap-[2px] opacity-80">
      {bars.map((w, i) => (
        <span key={i} className={i % 2 ? "" : "bg-paper"} style={{ width: w }} />
      ))}
    </div>
  )
}

function MovieTicket({ order }: { order: Order }) {
  const event = order.event!
  const { day, date, year } = dateParts(event.startsAt)
  const guests = order.guests ?? []
  const number = order._id.slice(-8).toUpperCase()
  const name = order.title?.name ?? "Dinner"
  const canvas = useRef<HTMLCanvasElement>(null)
  const stub = useRef<HTMLDivElement>(null)
  const [plain, setPlain] = useState(false)

  useEffect(() => {
    const cleanup = mountTicket(canvas.current!, () => {
      const el = stub.current!
      const side = el.offsetTop === 0
      return side ? { x: el.offsetLeft, y: 0 } : { x: 0, y: el.offsetTop }
    })
    if (!cleanup) setPlain(true)
    return cleanup ?? undefined
  }, [])

  return (
    <div>
      <article
        aria-label={`Ticket for ${name}`}
        className={`supper-ticket relative isolate flex flex-col overflow-hidden rounded-[28px] sm:flex-row ${plain ? "border border-line bg-[#0d0d0d]" : ""}`}
      >
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-2 h-full w-full"
        />
        <div className="relative flex flex-1 gap-6 p-6 sm:p-8">
          {order.title?.posterUrl && (
            <img
              src={order.title.posterUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-1 -z-1 rounded-[24px] object-cover opacity-20 blur-2xl"
            />
          )}
          <Poster
            url={order.title?.posterUrl}
            name={name}
            className="relative hidden w-32 shrink-0 self-start shadow-[0_1.5rem_3rem_-1rem_#000] sm:block"
          />
          <div className="relative min-w-0 flex-1">
            <p className="font-mono text-xs tracking-[0.2em] text-neutral-400 uppercase">
              Scenes & Supper · Admit {order.quantity}
            </p>
            <h1 className="mt-3 font-display text-4xl leading-[0.95] font-black tracking-tight wrap-break-word text-paper uppercase sm:text-5xl">
              {name}
            </h1>
            <div className="mt-6 grid grid-cols-3 gap-4 border-y border-line py-4">
              <Stub label={day}>{date}</Stub>
              <Stub label="Showtime">{time(event.startsAt)}</Stub>
              <Stub label="Seats">{order.quantity}</Stub>
            </div>
            <p className="mt-4 text-sm text-neutral-300">
              {event.venue && <span className="text-paper">{event.venue} · </span>}
              {event.address}
            </p>
            {(order.items?.length ?? 0) > 1 && (
              <p className="mt-3 font-mono text-xs text-neutral-300 uppercase">
                {linesSummary(order.items)}
              </p>
            )}
            {guests.length > 0 && (
              <ul className="mt-4 space-y-1 font-mono text-xs text-neutral-300 uppercase">
                {guests.map((g, i) => (
                  <li key={i}>
                    <span className="text-neutral-500">{String(i + 1).padStart(2, "0")}</span>{" "}
                    {g.firstName} {g.lastName}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div
          ref={stub}
          className="flex h-30 items-center justify-between gap-4 border-t border-dashed border-line px-7 sm:h-auto sm:w-48 sm:flex-col sm:items-start sm:justify-between sm:border-t-0 sm:border-l sm:py-8"
        >
          <div className="flex gap-6 sm:flex-col sm:gap-3">
            <Stub label="Time">{time(event.startsAt)}</Stub>
            <Stub label="Date">
              {date} {year}
            </Stub>
            <Stub label="Paid">{money(order.amountCents)}</Stub>
          </div>
          <div>
            <Barcode seed={number} />
            <p className="mt-1.5 font-mono text-[0.65rem] tracking-[0.2em] text-neutral-500">
              No. {number}
            </p>
          </div>
        </div>
      </article>
    </div>
  )
}
