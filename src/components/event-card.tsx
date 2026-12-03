import type { FunctionReturnType } from "convex/server"
import type { api } from "../../convex/_generated/api"
import { money, shortDate, time, weekday } from "../lib.ts"
import { DetailLink } from "./detail-link.tsx"

export type UpcomingEvent = FunctionReturnType<typeof api.events.upcoming>[number]

// Large 4:5 poster with the details over a black gradient. On hover it grows 20% and
// comes forward out of the row, like Now Playing on the home page.
export default function EventCard({ event }: { event: UpcomingEvent }) {
  const left = event.capacity - event.sold
  const name = event.title?.name ?? "Dinner"
  const poster = event.title?.posterUrl
  return (
    <div className="relative min-w-0 focus-within:z-10 hover:z-10">
      <DetailLink
        section="experiences"
        slug={event.slug}
        preview={{ name, imageUrl: poster, description: event.title?.synopsis }}
        className="group block transition-transform duration-700 ease-site hover:scale-120 focus-visible:scale-120 motion-reduce:transition-none max-md:hover:scale-105 max-md:focus-visible:scale-105"
      >
        {(imageStyle) => (
          <div className="relative aspect-9/16 overflow-hidden rounded-media bg-neutral-900 shadow-[0_1.5rem_3rem_-1rem_#000] transition-shadow duration-700 group-hover:shadow-[0_2.5rem_4rem_-1rem_#000]">
            {poster ? (
              <img
                src={poster}
                alt=""
                loading="lazy"
                decoding="async"
                style={imageStyle}
                className="absolute inset-0 h-full w-full rounded-media object-cover"
              />
            ) : (
              <div className="grid h-full place-items-center bg-[radial-gradient(ellipse_at_top,#26232a,#0c0b0d)]" />
            )}
            <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black via-black/70 to-transparent px-4 pt-16 pb-4">
              {event.categories && event.categories.length > 0 && (
                <p className="mb-2 flex flex-wrap gap-1">
                  {event.categories.map((c) => (
                    <span
                      key={c}
                      className="rounded-full border border-white/25 px-2 py-0.5 font-mono text-[0.62rem] text-neutral-200"
                    >
                      {c}
                    </span>
                  ))}
                </p>
              )}
              <h3 className="font-display text-xl leading-[1.1] font-black tracking-tight wrap-break-word text-paper uppercase">
                {name}
              </h3>
              <p className="mt-1.5 font-mono text-xs text-neutral-200">
                {weekday(event.startsAt)} {shortDate(event.startsAt)} · {time(event.startsAt)}
              </p>
              <p className="mt-0.5 font-mono text-xs">
                <span className="text-paper">{money(event.priceCents)}</span>
                <span className="text-neutral-400">
                  {" · "}
                  {left > 0 ? `${left} seats left` : "Sold out"}
                </span>
              </p>
            </div>
          </div>
        )}
      </DetailLink>
    </div>
  )
}
