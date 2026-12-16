import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { Link, useParams, useSearchParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { linesSummary } from "../../../convex/tickets.ts"
import { Alert, Button, Empty, Input, Loading, Select } from "../../components/ui.tsx"
import { errorText, longDate, shortDate } from "../../lib.ts"
import EventStats from "./event-stats.tsx"

type Guest = NonNullable<ReturnType<typeof useGuests>>[number]
const useGuests = (id: Id<"events">) => useQuery(api.events.guests, { id })

const nameOf = (g: Guest) => g.name || g.email || "Unknown"
const partyOf = (g: Guest) =>
  (g.guests ?? [])
    .slice(1)
    .map((p) => `${p.firstName} ${p.lastName}`.trim())
    .filter(Boolean)
const ticketsOf = (g: Guest) =>
  linesSummary(g.items) || `${g.quantity} ${g.quantity === 1 ? "seat" : "seats"}`
const hasDiet = (d?: string) => !!d?.trim() && !/^(none|no|n\/a|na|-)$/i.test(d.trim())
const kitchenNeeds = (g: Guest) => hasDiet(g.allergies) || hasDiet(g.dietary)

function tally(values: (string | undefined)[]) {
  const counts = new Map<string, { label: string; n: number }>()
  for (const raw of values) {
    if (!hasDiet(raw)) continue
    const label = raw!.trim()
    const hit = counts.get(label.toLowerCase())
    if (hit) hit.n++
    else counts.set(label.toLowerCase(), { label, n: 1 })
  }
  return [...counts.values()].sort((a, b) => b.n - a.n)
}

type View = "front" | "kitchen" | "waitlist" | "stats"

const COLUMNS: Record<"front" | "kitchen", [string, (g: Guest) => string][]> = {
  front: [
    ["Party", nameOf],
    ["Seats", (g) => String(g.quantity)],
    ["Guests", (g) => partyOf(g).join(", ")],
    ["Tickets", ticketsOf],
    ["Seating requests", (g) => g.seating ?? ""],
  ],
  kitchen: [
    ["Party", nameOf],
    ["Seats", (g) => String(g.quantity)],
    ["Allergies", (g) => (hasDiet(g.allergies) ? g.allergies! : "")],
    ["Dietary requests", (g) => (hasDiet(g.dietary) ? g.dietary! : "")],
    ["Tickets", ticketsOf],
  ],
}

function printList(guests: Guest[], view: "front" | "kitchen", title: string) {
  const esc = (s: string) =>
    s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)
  const cols = COLUMNS[view]
  const body = guests
    .map(
      (g) =>
        `<tr>${view === "front" ? '<td class="box"></td>' : ""}${cols
          .map(([, get]) => `<td>${esc(get(g))}</td>`)
          .join("")}</tr>`,
    )
    .join("")
  const w = window.open("", "_blank")
  if (!w) return
  w.document.write(`<!doctype html><title>${esc(title)}</title>
<style>body{font:12px system-ui,sans-serif;margin:24px}h1{font-size:18px}table{width:100%;border-collapse:collapse}
th,td{border-bottom:1px solid #ccc;padding:6px;text-align:left;vertical-align:top}.box{width:18px}
.box::before{content:"";display:inline-block;width:12px;height:12px;border:1px solid #000}</style>
<h1>${esc(title)}</h1><table><tr>${view === "front" ? "<th></th>" : ""}${cols
    .map(([h]) => `<th>${h}</th>`)
    .join("")}</tr>${body}</table>`)
  w.document.close()
  w.focus()
  w.print()
}

export default function AdminGuests() {
  const id = useParams().id as Id<"events">
  const [params, setParams] = useSearchParams()
  const event = useQuery(api.events.byId, { id })
  const guests = useGuests(id)
  const waitlist = useQuery(api.waitlist.list, { eventId: id })
  const access = useQuery(api.access.me)
  const isSuper = access?.role === "master" || access?.role === "super"
  const isLogistics = access?.role === "logistics"
  const view = (params.get("view") ?? "front") as View
  if (event === undefined || guests === undefined) return <Loading />
  if (event === null) return <Empty>Experience not found.</Empty>

  const sorted = [...guests].sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
  const seats = guests.reduce((n, g) => n + g.quantity, 0)
  const inside = guests.filter((g) => g.checkedIn).reduce((n, g) => n + g.quantity, 0)
  const date = event.comingSoon ? "Coming soon" : longDate(event.startsAt)
  const tabs: [View, string][] = [
    ["front", "Front of house"],
    ["kitchen", "Kitchen"],
    ["waitlist", `Waitlist${waitlist?.length ? ` (${waitlist.length})` : ""}`],
    ...(isSuper ? [["stats", "Stats"] as [View, string]] : []),
  ]

  return (
    <div>
      <Link
        to={isLogistics ? "/admin/experiences" : `/admin/experiences/${id}`}
        className="text-sm text-neutral-400 hover:text-paper"
      >
        {isLogistics ? "All experiences" : "Edit experience"}
      </Link>
      <h1 className="mt-2 font-display text-4xl text-paper">Guests</h1>
      <div className="mt-3 space-y-1 text-lg text-neutral-300">
        <p>{date}</p>
        <p>
          {seats} of {event.capacity} seats sold · {Math.max(0, event.capacity - event.sold)} left ·{" "}
          {inside} checked in
        </p>
      </div>

      <div role="tablist" aria-label="Guest views" className="mt-6 flex flex-wrap gap-2">
        {tabs.map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={view === value}
            onClick={() => setParams(value === "front" ? {} : { view: value }, { replace: true })}
            className={`rounded-full px-4 py-2 text-sm transition-colors ${
              view === value
                ? "bg-paper font-semibold text-neutral-950"
                : "border border-white/15 text-paper hover:border-white/40"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {view === "stats" && isSuper ? (
          <EventStats eventId={id} />
        ) : view === "waitlist" ? (
          <Waitlist
            eventId={id}
            seatsOpen={Math.max(0, event.capacity - event.sold)}
            canManage={!isLogistics && access !== undefined}
          />
        ) : guests.length === 0 ? (
          <Empty>No tickets sold yet.</Empty>
        ) : view === "kitchen" ? (
          <Kitchen guests={sorted} title={`Kitchen list · ${date}`} />
        ) : (
          <FrontOfHouse guests={sorted} title={`Front of house · ${date}`} />
        )}
      </div>
    </div>
  )
}

function FrontOfHouse({ guests, title }: { guests: Guest[]; title: string }) {
  const checkIn = useMutation(api.events.checkIn)
  const [search, setSearch] = useState("")
  const q = search.trim().toLowerCase()
  const shown = q
    ? guests.filter((g) =>
        [g.name, g.email ?? "", ...partyOf(g)].some((s) => s.toLowerCase().includes(q)),
      )
    : guests
  const requests = guests.filter((g) => g.seating?.trim()).length
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          placeholder="Search by name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-md"
        />
        <Button variant="ghost" onClick={() => printList(guests, "front", title)}>
          Print
        </Button>
        {requests > 0 && (
          <p className="text-sm text-neutral-400">
            {requests} {requests === 1 ? "party has" : "parties have"} a seating request
          </p>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="mt-6 text-neutral-500">No guests match.</p>
      ) : (
        <ul className="mt-4 divide-y divide-white/5">
          {shown.map((g) => {
            const party = partyOf(g)
            return (
              <li key={g._id} className="flex items-center justify-between gap-4 py-4">
                <div className="flex min-w-0 items-center gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg font-bold text-paper">
                    {g.quantity}
                  </span>
                  <div className="min-w-0">
                    <p className="text-lg text-paper">{nameOf(g)}</p>
                    {party.length > 0 && (
                      <p className="text-sm text-neutral-500">+ {party.join(", ")}</p>
                    )}
                    <p className="text-sm text-neutral-500">{ticketsOf(g)}</p>
                    {g.seating?.trim() && (
                      <p className="text-sm text-sky-300/90">Seating: {g.seating}</p>
                    )}
                    {kitchenNeeds(g) && (
                      <p className="text-sm text-amber-300/80">Has allergy or dietary notes</p>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => checkIn({ orderId: g._id, checkedIn: !g.checkedIn })}
                  className={`shrink-0 rounded-full px-5 py-3 text-sm font-bold transition ${
                    g.checkedIn
                      ? "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                      : "border border-white/20 text-paper hover:border-white/50"
                  }`}
                >
                  {g.checkedIn ? "Checked in" : "Check in"}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

function Kitchen({ guests, title }: { guests: Guest[]; title: string }) {
  const allergies = tally(guests.map((g) => g.allergies))
  const dietary = tally(guests.map((g) => g.dietary))
  const withNeeds = guests.filter(kitchenNeeds)
  const covers = guests.reduce((n, g) => n + g.quantity, 0)
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-lg text-paper">{covers} covers</p>
        <p className="text-neutral-400">
          · {withNeeds.length} {withNeeds.length === 1 ? "party" : "parties"} with notes
        </p>
        <Button
          variant="ghost"
          className="ml-auto"
          onClick={() => printList(guests, "kitchen", title)}
        >
          Print
        </Button>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {[
          ["Allergies", allergies, "bg-red-500/10 text-red-200"],
          ["Dietary requests", dietary, "bg-amber-500/10 text-amber-200"],
        ].map(([label, list, tone]) => (
          <div key={label as string} className="rounded-2xl border border-white/10 p-4">
            <p className="text-sm font-bold text-paper">{label as string}</p>
            {(list as ReturnType<typeof tally>).length === 0 ? (
              <p className="mt-2 text-sm text-neutral-500">None</p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {(list as ReturnType<typeof tally>).map((d) => (
                  <li key={d.label} className={`rounded-full px-3 py-1 text-sm ${tone as string}`}>
                    {d.label}
                    {d.n > 1 && <span className="ml-1 opacity-70">× {d.n}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <ul className="mt-6 divide-y divide-white/5">
        {guests.map((g) => (
          <li key={g._id} className="grid gap-1 py-4 sm:grid-cols-[14rem_1fr]">
            <div>
              <p className="text-lg text-paper">{nameOf(g)}</p>
              <p className="text-sm text-neutral-500">
                {g.quantity} {g.quantity === 1 ? "seat" : "seats"} · {ticketsOf(g)}
              </p>
            </div>
            <div className="text-sm">
              {hasDiet(g.allergies) && <p className="text-red-200">Allergies: {g.allergies}</p>}
              {hasDiet(g.dietary) && <p className="text-amber-200">Dietary: {g.dietary}</p>}
              {!kitchenNeeds(g) && <p className="text-neutral-500">No notes</p>}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function Waitlist({
  eventId,
  seatsOpen,
  canManage,
}: {
  eventId: Id<"events">
  seatsOpen: number
  canManage: boolean
}) {
  const list = useQuery(api.waitlist.list, { eventId })
  const offer = useMutation(api.waitlist.offer)
  const announce = useMutation(api.waitlist.announceEncore)
  const encores = useQuery(api.waitlist.encoreOptions, canManage ? { eventId } : "skip")
  const [encoreId, setEncoreId] = useState("")
  const remove = useMutation(api.waitlist.remove)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (list === undefined) return <Loading />
  const seats = list.reduce((n, w) => n + w.partySize, 0)
  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <p className="text-neutral-300">
          {list.length} {list.length === 1 ? "person" : "people"} waiting · {seats} seats asked for
          · {seatsOpen} open now
        </p>
        {canManage && (
          <Button
            className="ml-auto"
            disabled={busy || list.length === 0}
            onClick={async () => {
              if (
                !confirm(
                  `Email all ${list.length} on the waitlist that seats are open? First to book gets them.`,
                )
              )
                return
              setBusy(true)
              setError(null)
              try {
                const n = await offer({ eventId })
                setStatus(`Sent to ${n} ${n === 1 ? "person" : "people"}.`)
              } catch (e) {
                setError(errorText(e))
              } finally {
                setBusy(false)
              }
            }}
          >
            Offer reopened seats
          </Button>
        )}
      </div>
      {canManage && (
        <div className="mt-5 flex flex-wrap items-end gap-3 rounded-xl border border-line p-4">
          <label className="min-w-60 flex-1 text-sm">
            <span className="mb-1.5 block text-neutral-300">Announce an encore</span>
            <Select value={encoreId} onChange={(e) => setEncoreId(e.target.value)}>
              <option value="">
                {encores?.length === 0
                  ? "No other published experience for this movie yet"
                  : "Pick the encore experience"}
              </option>
              {encores?.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.comingSoon ? "Date coming soon" : longDate(e.startsAt)} · {e.seatsLeft} seats
                  left
                </option>
              ))}
            </Select>
          </label>
          <Button
            variant="ghost"
            disabled={busy || list.length === 0 || !encoreId}
            onClick={async () => {
              if (!confirm(`Email all ${list.length} on the waitlist about the encore?`)) return
              setBusy(true)
              setError(null)
              try {
                const n = await announce({ eventId, encoreId: encoreId as Id<"events"> })
                setStatus(`Encore sent to ${n} ${n === 1 ? "person" : "people"}.`)
                setEncoreId("")
              } catch (e) {
                setError(errorText(e))
              } finally {
                setBusy(false)
              }
            }}
          >
            Announce encore
          </Button>
          <p className="basis-full text-sm text-neutral-500">
            Edit the wording of the{" "}
            <Link
              to="/admin/email-templates/reopened"
              className="text-neutral-300 underline underline-offset-4"
            >
              reopened seats
            </Link>{" "}
            and{" "}
            <Link
              to="/admin/email-templates/encore"
              className="text-neutral-300 underline underline-offset-4"
            >
              encore
            </Link>{" "}
            emails.
          </p>
        </div>
      )}
      {seatsOpen === 0 && list.length > 0 && (
        <p className="mt-3 text-sm text-neutral-500">
          No seats are open. Raise maximum tickets on the experience first.
        </p>
      )}
      {status && <p className="mt-3 text-sm text-emerald-300">{status}</p>}
      {error && (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      )}
      {list.length === 0 ? (
        <div className="mt-6">
          <Empty>No one on the waitlist yet. It opens on the page once seats sell out.</Empty>
        </div>
      ) : (
        <table className="mt-6 w-full text-left text-sm">
          <thead className="text-neutral-500">
            <tr>
              <th className="py-2 font-normal">Email</th>
              <th className="font-normal">Party</th>
              <th className="font-normal">Joined</th>
              <th className="font-normal">Last offered</th>
              <th className="font-normal">Encore sent</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {list.map((w) => (
              <tr key={w._id}>
                <td className="py-3 text-paper">{w.email}</td>
                <td>{w.partySize}</td>
                <td className="text-neutral-400">{shortDate(w._creationTime)}</td>
                <td className="text-neutral-400">{w.offeredAt ? shortDate(w.offeredAt) : "—"}</td>
                <td className="text-neutral-400">{w.encoreAt ? shortDate(w.encoreAt) : "—"}</td>
                <td className="text-right">
                  {canManage && (
                    <button
                      className="text-neutral-500 hover:text-red-300"
                      onClick={() => remove({ id: w._id })}
                    >
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
