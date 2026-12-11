import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { useParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { linesSummary } from "../../../convex/tickets.ts"
import { Button, Empty, Input, Loading } from "../../components/ui.tsx"
import { longDate, money } from "../../lib.ts"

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

function dietarySummary(guests: Guest[]) {
  const counts = new Map<string, { label: string; n: number }>()
  for (const g of guests) {
    const d = g.dietary?.trim()
    if (!d || /^(none|no|n\/a|na|-)$/i.test(d)) continue
    const key = d.toLowerCase()
    const hit = counts.get(key)
    if (hit) hit.n++
    else counts.set(key, { label: d, n: 1 })
  }
  return [...counts.values()].sort((a, b) => b.n - a.n)
}

const HEADERS = ["Name", "Email", "Seats", "Tickets", "Party", "Dietary", "Checked in"]
const rows = (guests: Guest[]) =>
  guests.map((g) => [
    nameOf(g),
    g.name ? (g.email ?? "") : "",
    String(g.quantity),
    ticketsOf(g),
    partyOf(g).join(", "),
    g.dietary ?? "",
    g.checkedIn ? "Yes" : "",
  ])

function downloadCsv(guests: Guest[], filename: string) {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const csv = [HEADERS, ...rows(guests)].map((r) => r.map(esc).join(",")).join("\n")
  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

function printList(guests: Guest[], title: string) {
  const esc = (s: string) =>
    s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)
  const body = rows(guests)
    .map(
      (r) =>
        `<tr><td class="box"></td>${r
          .slice(0, 6)
          .map((c) => `<td>${esc(c)}</td>`)
          .join("")}</tr>`,
    )
    .join("")
  const w = window.open("", "_blank")
  if (!w) return
  w.document.write(`<!doctype html><title>${esc(title)}</title>
<style>body{font:12px system-ui,sans-serif;margin:24px}h1{font-size:18px}table{width:100%;border-collapse:collapse}
th,td{border-bottom:1px solid #ccc;padding:6px;text-align:left;vertical-align:top}.box{width:18px}
.box::before{content:"";display:inline-block;width:12px;height:12px;border:1px solid #000}</style>
<h1>${esc(title)}</h1><table><tr><th></th>${HEADERS.slice(0, 6)
    .map((h) => `<th>${h}</th>`)
    .join("")}</tr>${body}</table>`)
  w.document.close()
  w.focus()
  w.print()
}

export default function AdminGuests() {
  const id = useParams().id as Id<"events">
  const event = useQuery(api.events.byId, { id })
  const guests = useGuests(id)
  const checkIn = useMutation(api.events.checkIn)
  const [search, setSearch] = useState("")
  if (event === undefined || guests === undefined) return <Loading />

  const sorted = [...guests].sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
  const seats = guests.reduce((n, g) => n + g.quantity, 0)
  const inside = guests.filter((g) => g.checkedIn).reduce((n, g) => n + g.quantity, 0)
  const revenue = guests.reduce((n, g) => n + g.amountCents, 0)
  const capacity = event?.capacity ?? 0
  const dietary = dietarySummary(guests)
  const date = event ? (event.comingSoon ? "Coming soon" : longDate(event.startsAt)) : ""

  const q = search.trim().toLowerCase()
  const shown = q
    ? sorted.filter((g) =>
        [g.name, g.email ?? "", ...partyOf(g)].some((s) => s.toLowerCase().includes(q)),
      )
    : sorted

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="font-display text-4xl text-paper">Guest list</h1>
        {guests.length > 0 && (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => printList(sorted, `Guest list · ${date}`)}>
              Print
            </Button>
            <Button
              variant="ghost"
              onClick={() => downloadCsv(sorted, `guests-${event?.slug ?? id}.csv`)}
            >
              CSV
            </Button>
          </div>
        )}
      </div>

      <div className="mt-4 space-y-1 text-xl text-neutral-300">
        {date && <p>{date}</p>}
        <p>
          {seats} of {capacity} seats sold · {Math.max(0, capacity - seats)} left
        </p>
        <p>{money(revenue)} revenue</p>
        <p>
          {inside} of {seats} checked in
        </p>
      </div>

      {dietary.length > 0 && (
        <div className="mt-6 rounded-2xl border border-white/10 p-4">
          <p className="text-sm font-bold text-paper">Dietary needs</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {dietary.map((d) => (
              <li
                key={d.label}
                className="rounded-full bg-white/5 px-3 py-1 text-sm text-neutral-300"
              >
                {d.label}
                {d.n > 1 && <span className="ml-1 text-neutral-500">× {d.n}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8">
        {guests.length === 0 ? (
          <Empty>No tickets sold yet.</Empty>
        ) : (
          <>
            <Input
              type="search"
              placeholder="Search by name or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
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
                          {g.name && g.email && (
                            <p className="text-sm text-neutral-500">{g.email}</p>
                          )}
                          {party.length > 0 && (
                            <p className="text-sm text-neutral-500">+ {party.join(", ")}</p>
                          )}
                          <p className="text-sm text-neutral-500">{ticketsOf(g)}</p>
                          {g.dietary?.trim() && (
                            <p className="text-sm text-amber-300/80">Dietary: {g.dietary}</p>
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
        )}
      </div>
    </div>
  )
}
