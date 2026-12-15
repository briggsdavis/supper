import { useQuery } from "convex/react"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { BarChart, Card, Donut, Gauge, LineChart, StatTile } from "../../components/charts.tsx"
import { Loading } from "../../components/ui.tsx"
import { money } from "../../lib.ts"

const day = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })
const percent = (n: number) => `${(n * 100).toFixed(1)}%`

export default function EventStats({ eventId }: { eventId: Id<"events"> }) {
  const s = useQuery(api.analytics.event, { eventId })
  if (s === undefined) return <Loading />
  if (s === null) return null
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label="Revenue"
        value={s.revenueCents}
        format={money}
        detail={`${s.orders} paid orders`}
      />
      <StatTile
        label="Tickets sold"
        value={s.tickets}
        detail={`${s.held} held in checkout right now`}
      />
      <StatTile
        label="Page views"
        value={s.pageViews}
        detail={`${percent(s.conversion)} of views became an order`}
      />
      <StatTile
        label="Waitlist"
        value={s.waitlist.people}
        detail={`${s.waitlist.seats} seats asked for`}
      />
      <Card title="Seats sold" className="md:col-span-1 xl:col-span-2">
        <Gauge value={s.tickets} total={s.capacity} label="seats" />
      </Card>
      <Card title="Checked in" className="xl:col-span-2">
        <Gauge value={s.checkedIn} total={s.tickets} label="guests" />
      </Card>
      <Card title="Tickets by type" className="md:col-span-2">
        <Donut data={s.ticketTypes} center={<p className="text-xs text-muted">tickets</p>} />
      </Card>
      <Card title="Revenue by type (list price)" className="md:col-span-2">
        <Donut
          data={s.revenueByType}
          format={money}
          center={<p className="text-xs text-muted">revenue</p>}
        />
      </Card>
      <Card title="Tickets sold per day" className="md:col-span-2">
        <BarChart data={s.sales.map((p) => ({ label: day(p.label), value: p.value }))} />
      </Card>
      <Card title="Page views per day" className="md:col-span-2">
        <LineChart data={s.views.map((p) => ({ label: day(p.label), value: p.value }))} />
      </Card>
      <p className="text-xs text-muted md:col-span-2 xl:col-span-4">
        Page views count from the day tracking went live. {s.withRequests} paid{" "}
        {s.withRequests === 1 ? "order has" : "orders have"} allergy, dietary or seating notes.
      </p>
    </div>
  )
}
