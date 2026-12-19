import { useMutation, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useSearchParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import { ask } from "../../components/ask.tsx"
import {
  BarChart,
  Card,
  Donut,
  Gauge,
  LineChart,
  RankBars,
  SERIES,
  StatTile,
} from "../../components/charts.tsx"
import { Empty, Loading } from "../../components/ui.tsx"
import { money } from "../../lib.ts"

const RANGES = [7, 30, 90, 365] as const
const day = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })
const percent = (n: number) => `${(n * 100).toFixed(1)}%`

export default function AdminAnalytics() {
  const [params, setParams] = useSearchParams()
  const days = RANGES.find((r) => String(r) === params.get("days")) ?? 30
  const access = useQuery(api.access.me)
  const isSuper = access?.role === "master" || access?.role === "super"
  const data = useQuery(api.analytics.dashboard, isSuper ? { days } : "skip")
  const marketing = useQuery(api.analytics.marketing, isSuper ? { days } : "skip")
  if (access === undefined) return <Loading />
  if (!isSuper) return <Empty>Analytics are for super admins.</Empty>

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl text-paper">Analytics</h1>
        <div
          role="group"
          aria-label="Date range"
          className="flex gap-1 rounded-full border border-white/15 p-1"
        >
          {RANGES.map((r) => (
            <button
              key={r}
              aria-pressed={days === r}
              onClick={() => setParams(r === 30 ? {} : { days: String(r) }, { replace: true })}
              className={`rounded-full px-3 py-1.5 text-xs transition-colors ${
                days === r
                  ? "bg-paper font-semibold text-neutral-950"
                  : "text-paper hover:bg-white/10"
              }`}
            >
              {r === 365 ? "1 year" : `${r} days`}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-muted">
        Counted on this site, no third parties. Visits count from the day tracking went live.
      </p>

      {data === undefined ? (
        <Loading />
      ) : (
        <div key={days} className="mt-8 space-y-10">
          <section>
            <h2 className="mb-4 text-lg font-semibold text-paper">Sales</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <StatTile label="Revenue" value={data.totals.revenueCents} format={money} />
              <StatTile label="Paid orders" value={data.totals.orders} />
              <StatTile label="Tickets sold" value={data.totals.tickets} />
              <StatTile
                label="Average order"
                value={data.totals.averageOrderCents}
                format={money}
              />
              <Card title="Revenue per day" className="md:col-span-2">
                <BarChart
                  data={data.series.map((p) => ({ label: day(p.day), value: p.revenueCents }))}
                  format={money}
                />
              </Card>
              <Card title="Tickets sold per day" className="md:col-span-2">
                <BarChart
                  data={data.series.map((p) => ({ label: day(p.day), value: p.tickets }))}
                  color={SERIES[2]}
                />
              </Card>
              <Card title="Revenue by experience" className="md:col-span-2">
                <RankBars
                  data={data.experiences.map((e) => ({ label: e.label, value: e.revenueCents }))}
                  format={money}
                />
              </Card>
              <Card title="Ticket types sold" className="md:col-span-2">
                <Donut
                  data={data.ticketTypes}
                  center={<p className="text-xs text-muted">tickets</p>}
                />
              </Card>
              <Card title="Upcoming seats sold" className="md:col-span-2">
                <Gauge
                  value={data.sellThrough.sold}
                  total={data.sellThrough.capacity}
                  label="seats across upcoming experiences"
                />
              </Card>
              <Card title="Seats sold by experience" className="md:col-span-2">
                <RankBars
                  data={data.experiences.map((e) => ({ label: e.label, value: e.tickets }))}
                  color={SERIES[2]}
                />
              </Card>
            </div>
          </section>

          <section>
            <h2 className="mb-4 text-lg font-semibold text-paper">Website</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <StatTile label="Page views" value={data.totals.views} />
              <StatTile
                label="Visitors"
                value={data.totals.visitors}
                detail="Unique per day, added up"
              />
              <StatTile
                label="Pages per visitor"
                value={data.totals.visitors ? data.totals.views / data.totals.visitors : 0}
                format={(n) => n.toFixed(1)}
              />
              <StatTile
                label="Visitors to orders"
                value={data.totals.conversion}
                format={percent}
                detail="Paid orders per visitor"
              />
              <Card title="Page views per day" className="md:col-span-2">
                <LineChart data={data.series.map((p) => ({ label: day(p.day), value: p.views }))} />
              </Card>
              <Card title="Visitors per day" className="md:col-span-2">
                <LineChart
                  data={data.series.map((p) => ({ label: day(p.day), value: p.visitors }))}
                  color={SERIES[2]}
                />
              </Card>
              <Card title="Top pages" className="md:col-span-2">
                <RankBars data={data.pages} />
              </Card>
              <Card title="Where visits come from" className="md:col-span-2">
                <Donut
                  data={data.referrers}
                  center={<p className="text-xs text-muted">visits</p>}
                />
              </Card>
              <Card title="Device" className="md:col-span-2">
                <Donut data={data.devices} center={<p className="text-xs text-muted">views</p>} />
              </Card>
              <Card title="Signups and activity" className="md:col-span-2">
                <BarChart data={data.signups} labelEvery={1} color={SERIES[6]} />
              </Card>
            </div>
          </section>

          <section>
            <h2 className="mb-4 text-lg font-semibold text-paper">Marketing</h2>
            {marketing === undefined ? <Loading /> : <Marketing data={marketing} />}
          </section>
        </div>
      )}
    </div>
  )
}

type MarketingData = FunctionReturnType<typeof api.analytics.marketing>
type PromoRow = MarketingData["popups"][number]

const sum = (rows: PromoRow[], key: "views" | "clicks" | "signups") =>
  rows.reduce((n, r) => n + r[key], 0)
const rate = (part: number, whole: number) => (whole ? percent(part / whole) : "–")

function Marketing({ data }: { data: MarketingData }) {
  const popupViews = sum(data.popups, "views")
  const signups = sum(data.popups, "signups")
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <StatTile label="Pop-up views" value={popupViews} />
      <StatTile
        label="Pop-up signups"
        value={signups}
        detail={popupViews ? `${rate(signups, popupViews)} of views` : undefined}
      />
      <StatTile label="Bar clicks" value={sum(data.bars, "clicks")} />
      <StatTile label="Newsletter signups" value={data.newsletter} detail="From the footer" />
      <Card title="Pop-ups, best first" className="md:col-span-2 xl:col-span-4">
        <PromoTable rows={data.popups} kind="popup" />
      </Card>
      <Card title="Announcement bars, best first" className="md:col-span-2 xl:col-span-4">
        <PromoTable rows={data.bars} kind="bar" />
      </Card>
    </div>
  )
}

function PromoTable({ rows, kind }: { rows: PromoRow[]; kind: "popup" | "bar" }) {
  const forget = useMutation(api.analytics.forgetPromo)
  if (rows.length === 0)
    return <p className="text-sm text-muted">No {kind === "popup" ? "pop-ups" : "bars"} yet.</p>
  const popup = kind === "popup"
  const head = "px-3 py-2 text-left text-xs font-normal text-muted"
  const cell = "px-3 py-2.5 tabular-nums"
  return (
    <div className="-mx-3 overflow-x-auto">
      <table className="w-full min-w-[40rem] text-sm text-paper">
        <thead>
          <tr className="border-b border-line">
            <th className={head}>{popup ? "Pop-up" : "Bar"}</th>
            <th className={head}>Views</th>
            <th className={head}>Clicks</th>
            <th className={head}>Click rate</th>
            {popup && <th className={head}>Closed</th>}
            {popup && <th className={head}>Signups</th>}
            {popup && <th className={head}>Signup rate</th>}
            <th className={head}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line/60 last:border-0">
              <td className="max-w-72 px-3 py-2.5">
                <p className="truncate">{r.title}</p>
                <p className="text-xs text-muted">
                  {r.earlierOf
                    ? `Earlier version, now "${r.earlierOf}"`
                    : !r.live
                      ? "Deleted"
                      : r.active
                        ? "Showing now"
                        : "Not showing"}
                </p>
              </td>
              <td className={cell}>{r.views.toLocaleString("en-US")}</td>
              <td className={cell}>{r.clicks.toLocaleString("en-US")}</td>
              <td className={cell}>{rate(r.clicks, r.views)}</td>
              {popup && <td className={cell}>{r.closes.toLocaleString("en-US")}</td>}
              {popup && <td className={cell}>{r.signups.toLocaleString("en-US")}</td>}
              {popup && <td className={cell}>{rate(r.signups, r.views)}</td>}
              <td className="px-3 py-2.5 text-right">
                {!r.live && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (
                        await ask(
                          `Delete the numbers for "${r.title}"? They'll be gone from analytics for good.`,
                          "Delete",
                        )
                      )
                        await forget({ kind, id: r.id })
                    }}
                    className="text-xs text-neutral-400 hover:text-red-300"
                  >
                    Delete data
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
