import { useQuery } from "convex/react"
import { useSearchParams } from "react-router"
import { api } from "../../convex/_generated/api"
import EventCard from "../components/event-card.tsx"
import { Empty, Heading, Loading, Page } from "../components/ui.tsx"
import { TODAY } from "../lib.ts"
import { usePageMeta } from "../seo.ts"

export default function Events() {
  const events = useQuery(api.events.upcoming, { after: TODAY })
  usePageMeta(
    "Experiences",
    "Upcoming Scenes & Supper dinners: a film on screen and every course served with its scene. Book your seats.",
  )
  const [params, setParams] = useSearchParams()
  const category = params.get("category") ?? ""

  const categories = events
    ? [...new Set(events.flatMap((e) => e.categories ?? []))].sort((a, b) => a.localeCompare(b))
    : []
  const shown = events?.filter((e) => !category || e.categories?.includes(category))
  const pick = (value: string) =>
    setParams(value ? { category: value } : {}, { replace: true, preventScrollReset: true })

  return (
    <Page className="max-w-none px-[max(7vw,1.875rem)] max-sm:px-6.25">
      <Heading chrome className="text-center font-black tracking-tight uppercase">
        Experiences
      </Heading>
      {categories.length > 0 && (
        <div
          role="group"
          aria-label="Filter by category"
          className="mt-8 flex flex-wrap justify-center gap-2"
        >
          {["", ...categories].map((c) => (
            <button
              key={c || "all"}
              type="button"
              aria-pressed={category === c}
              onClick={() => pick(c)}
              className={`supper-chip rounded-full border px-4 py-2 text-xs transition-colors ${
                category === c
                  ? "border-paper bg-paper text-neutral-950"
                  : "border-white/15 text-paper hover:border-white/40"
              }`}
            >
              {c || "All"}
            </button>
          ))}
        </div>
      )}
      <div className="mt-10">
        {shown === undefined ? (
          <Loading />
        ) : shown.length === 0 ? (
          <Empty>
            {category
              ? "No dinners in that category right now."
              : "No dinners on the calendar yet. Check back soon."}
          </Empty>
        ) : (
          <div
            key={category}
            className="grid grid-cols-4 gap-4 motion-safe:animate-[supper-view-in_0.55s_var(--ease-site)_both] max-md:grid-cols-2 max-md:gap-3"
          >
            {shown.map((e) => (
              <EventCard key={e._id} event={e} />
            ))}
          </div>
        )}
      </div>
    </Page>
  )
}
