import { CaretDown, CaretUp } from "@phosphor-icons/react"
import { useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { Fragment, useState, type ReactNode } from "react"
import { api } from "../../../convex/_generated/api"
import { Button, Empty, Input, Loading, Select } from "../../components/ui.tsx"
import { escapeHtml as esc, longDate, money, printHtml, shortDate, time } from "../../lib.ts"

type Order = FunctionReturnType<typeof api.analytics.orders>[number]
type SortKey = "date" | "experience" | "buyer" | "tickets" | "quantity" | "discount" | "paid"

const SORTS: Record<SortKey, (o: Order) => string | number> = {
  date: (o) => o.createdAt,
  experience: (o) => o.experience.toLowerCase(),
  buyer: (o) => (o.buyer || o.email || "").toLowerCase(),
  tickets: (o) =>
    o.items
      .map((l) => l.name)
      .join(", ")
      .toLowerCase(),
  quantity: (o) => o.quantity,
  discount: (o) => o.discountCents,
  paid: (o) => o.amountCents,
}

function exportGuestList(orders: Order[], title: string) {
  const parties = orders.map((o) => {
    const named = o.guests.filter(Boolean)
    const names = named.length ? named : [o.buyer || o.email || "Unknown"]
    const count = Math.max(o.quantity, names.length)
    return { lead: o.buyer || o.email || names[0], names, count, unnamed: count - names.length }
  })
  const total = parties.reduce((n, p) => n + p.count, 0)
  const body = parties
    .map(
      (
        p,
      ) => `<section><h2>${esc(p.lead)}<span>${p.count} ${p.count === 1 ? "guest" : "guests"}</span></h2>
<ul>${p.names.map((n) => `<li>${esc(n)}</li>`).join("")}${
        p.unnamed
          ? `<li class="muted">+${p.unnamed} unnamed ${p.unnamed === 1 ? "guest" : "guests"}</li>`
          : ""
      }</ul></section>`,
    )
    .join("")
  printHtml(
    title,
    `section{break-inside:avoid;border-bottom:1px solid #ccc;padding:8px 0}
h2{font-size:13px;margin:0 0 4px;display:flex;justify-content:space-between}
h2 span{font-weight:normal;color:#555}ul{margin:0;padding-left:18px}.muted{color:#777}
.total{margin-top:12px;font-size:14px;font-weight:bold;text-align:right}`,
    `<p>${parties.length} ${parties.length === 1 ? "order" : "orders"}</p>${body}<p class="total">Total guests: ${total}</p>`,
  )
}

const STATUS = {
  paid: "text-emerald-300",
  pending: "text-amber-300",
  expired: "text-neutral-500",
} as const

export default function AdminOrders() {
  const orders = useQuery(api.analytics.orders)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "date", desc: true })
  const [status, setStatus] = useState("paid")
  const [experience, setExperience] = useState("")
  const [ticket, setTicket] = useState("")
  const [search, setSearch] = useState("")
  const [open, setOpen] = useState<string | null>(null)
  if (orders === undefined) return <Loading />

  const experiences = [...new Map(orders.map((o) => [o.eventId, o])).values()]
  const ticketNames = [...new Set(orders.flatMap((o) => o.items.map((l) => l.name)))].sort()
  const q = search.trim().toLowerCase()
  const shown = orders
    .filter(
      (o) =>
        (!status || o.status === status) &&
        (!experience || o.eventId === experience) &&
        (!ticket || o.items.some((l) => l.name === ticket && l.quantity > 0)) &&
        (!q || [o.buyer, o.email ?? "", ...o.guests].some((s) => s.toLowerCase().includes(q))),
    )
    .sort((a, b) => {
      const x = SORTS[sort.key](a)
      const y = SORTS[sort.key](b)
      const c = typeof x === "number" ? x - (y as number) : x.localeCompare(y as string)
      return sort.desc ? -c : c
    })
  const total = shown.reduce((n, o) => n + o.amountCents, 0)
  const tickets = shown.reduce((n, o) => n + o.quantity, 0)
  const discounts = shown.reduce((n, o) => n + o.discountCents, 0)

  const Head = ({ k, children, right }: { k: SortKey; children: string; right?: boolean }) => (
    <th className={`py-3 font-normal ${right ? "text-right" : ""}`}>
      <button
        onClick={() =>
          setSort((s) => ({ key: k, desc: s.key === k ? !s.desc : k === "date" || k === "paid" }))
        }
        className={`inline-flex items-center gap-1 hover:text-paper ${sort.key === k ? "text-paper" : ""}`}
        aria-label={`Sort by ${children}`}
      >
        {children}
        {sort.key === k &&
          (sort.desc ? (
            <CaretDown size={12} aria-hidden="true" />
          ) : (
            <CaretUp size={12} aria-hidden="true" />
          ))}
      </button>
    </th>
  )

  return (
    <div>
      <h1 className="font-display text-4xl text-paper">Orders</h1>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <Input
          type="search"
          placeholder="Search buyer or guest name, or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full"
        />
        <Select
          value={experience}
          onChange={(e) => setExperience(e.target.value)}
          className="w-full pr-10"
          aria-label="Experience"
        >
          <option value="">All experiences</option>
          {experiences.map((o) => (
            <option key={o.eventId} value={o.eventId}>
              {o.experience}
              {o.startsAt ? ` · ${shortDate(o.startsAt)}` : ""}
            </option>
          ))}
        </Select>
        <Select
          value={ticket}
          onChange={(e) => setTicket(e.target.value)}
          className="w-full pr-10"
          aria-label="Ticket type"
        >
          <option value="">All ticket types</option>
          {ticketNames.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </Select>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="w-full pr-10"
          aria-label="Status"
        >
          <option value="paid">Paid</option>
          <option value="pending">In checkout</option>
          <option value="expired">Not completed</option>
          <option value="">All</option>
        </Select>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-neutral-400">
          {shown.length} orders · {tickets} tickets · {money(total)} paid
          {discounts > 0 && ` · ${money(discounts)} in discounts`}
        </p>
        <Button
          variant="ghost"
          disabled={shown.length === 0}
          onClick={() => {
            const e = experience && experiences.find((o) => o.eventId === experience)
            const title = e
              ? `Guest list: ${e.experience}${e.startsAt ? ` · ${longDate(e.startsAt)}` : ""}`
              : "Guest list: all experiences"
            exportGuestList(shown, title)
          }}
        >
          Export guest list (PDF)
        </Button>
      </div>

      {shown.length === 0 ? (
        <div className="mt-6">
          <Empty>No orders match.</Empty>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="text-neutral-500">
              <tr>
                <Head k="date">Date</Head>
                <Head k="experience">Experience</Head>
                <Head k="buyer">Guest</Head>
                <Head k="tickets">Tickets</Head>
                <Head k="quantity" right>
                  Qty
                </Head>
                <Head k="discount" right>
                  Discount
                </Head>
                <Head k="paid" right>
                  Paid
                </Head>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {shown.map((o) => (
                <Fragment key={o._id}>
                  <tr
                    onClick={() => setOpen(open === o._id ? null : o._id)}
                    className="cursor-pointer align-top hover:bg-white/5"
                    aria-expanded={open === o._id}
                  >
                    <td className="py-3 pr-3 whitespace-nowrap text-neutral-400">
                      {shortDate(o.createdAt)}
                      <span className="block text-xs">{time(o.createdAt)}</span>
                    </td>
                    <td className="pr-3 text-paper">
                      {o.experience}
                      <span className="block text-xs text-neutral-500">
                        {o.startsAt ? shortDate(o.startsAt) : "Coming soon"}
                      </span>
                    </td>
                    <td className="pr-3">
                      <span className="text-paper">{o.buyer || o.email}</span>
                      {o.guests.length > 1 && (
                        <span className="block text-xs text-neutral-500">
                          + {o.guests.slice(1).join(", ")}
                        </span>
                      )}
                    </td>
                    <td className="pr-3 text-neutral-300">
                      {o.items
                        .filter((l) => l.quantity > 0)
                        .map((l) => (
                          <span key={l.typeId} className="block">
                            {l.quantity} × {l.name}{" "}
                            <span className="text-neutral-500">{money(l.priceCents)}</span>
                          </span>
                        ))}
                    </td>
                    <td className="pr-3 text-right tabular-nums">{o.quantity}</td>
                    <td className="pr-3 text-right text-neutral-400 tabular-nums">
                      {o.discountCents ? `−${money(o.discountCents)}` : "—"}
                    </td>
                    <td className="text-right tabular-nums">
                      <span className="text-paper">{money(o.amountCents)}</span>
                      <span className={`block text-xs ${STATUS[o.status]}`}>
                        {o.status === "paid"
                          ? "Paid"
                          : o.status === "pending"
                            ? "In checkout"
                            : "Not completed"}
                      </span>
                    </td>
                  </tr>
                  {open === o._id && (
                    <tr className="bg-white/[0.02]">
                      <td colSpan={7} className="px-3 py-4">
                        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                          <Detail label="Email">{o.email ?? "—"}</Detail>
                          <Detail label="Guests">{o.guests.join(", ") || "—"}</Detail>
                          <Detail label="List price">{money(o.subtotalCents)}</Detail>
                          <Detail label="Discount">
                            {o.discountCents
                              ? `${money(o.discountCents)} (applied at Square checkout)`
                              : "None"}
                          </Detail>
                          <Detail label="Paid">{money(o.amountCents)}</Detail>
                          <Detail label="Square payment">{o.paymentId ?? "—"}</Detail>
                          <Detail label="Allergies">{o.allergies || "—"}</Detail>
                          <Detail label="Dietary requests">{o.dietary || "—"}</Detail>
                          <Detail label="Seating requests">{o.seating || "—"}</Detail>
                          <Detail label="Checked in">{o.checkedIn ? "Yes" : "No"}</Detail>
                        </dl>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="mt-0.5 text-paper">{children}</dd>
    </div>
  )
}
