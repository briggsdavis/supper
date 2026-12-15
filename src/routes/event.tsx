import { ArrowRight } from "@phosphor-icons/react"
import { useQuery } from "convex/react"
import { Link, useParams } from "react-router"
import { api } from "../../convex/_generated/api"
import { detailColumns, useDetailImage } from "../components/detail-link.tsx"
import DinnerTickets, { DinnerFacts } from "../components/dinner-tickets.tsx"
import {
  EventBanners,
  GuestGuide,
  isSoldOut,
  ShareButton,
  WaitlistForm,
} from "../components/event-extras.tsx"
import Suggestions from "../components/suggestions.tsx"
import { ButtonLink, Loading, NotFound, Page, Poster } from "../components/ui.tsx"
import { longDate } from "../lib.ts"
import { eventTitle } from "../page-meta.ts"
import { jsonLd, usePageMeta } from "../seo.ts"

export default function Event() {
  const { slug = "" } = useParams()
  const { preview, imageStyle, headingRef } = useDetailImage("experiences", slug)
  const event = useQuery(api.events.get, { slug })
  usePageMeta(
    event
      ? eventTitle(event.title?.name, event.comingSoon ? "Coming soon" : longDate(event.startsAt))
      : undefined,
    event?.title?.synopsis,
  )
  if (event === null) return <NotFound what="dinner" />
  if (!event && !preview) return <Loading />

  const name = event?.title?.name ?? preview?.name ?? "Dinner"
  const description = event?.title?.synopsis ?? preview?.description

  const seats = event ? event.capacity - event.sold : 0
  return (
    <Page wide>
      {event?.published && !event.comingSoon && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd({
            "@context": "https://schema.org",
            "@type": "Event",
            name: `${name}: dinner and a movie`,
            description,
            startDate: new Date(event.startsAt).toISOString(),
            eventStatus: "https://schema.org/EventScheduled",
            eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
            image: event.title?.posterUrl ? [event.title.posterUrl] : undefined,
            location: {
              "@type": "Place",
              name: event.venue ?? "Scenes & Supper",
              address: event.address,
            },
            offers: {
              "@type": "Offer",
              price: (event.priceCents / 100).toFixed(2),
              priceCurrency: "USD",
              availability: seats > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
              url: window.location.href,
            },
            organizer: { "@type": "Organization", name: "Scenes & Supper" },
          })}
        />
      )}
      {event && !event.published && (
        <p className="mb-6 rounded-xl bg-amber-500/10 px-4 py-2 text-sm text-amber-200">
          Draft. Only admins can see this.
        </p>
      )}
      <div className={detailColumns} data-detail-transition={imageStyle ? true : undefined}>
        <div className="relative w-full max-w-120 overflow-hidden rounded-media">
          <Poster
            url={event?.title?.posterUrl ?? preview?.imageUrl}
            name={name}
            style={imageStyle}
            className="w-full"
          />
          {event && <EventBanners event={event} large />}
        </div>
        <div className="min-w-0">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-5xl leading-none font-black tracking-tight text-paper uppercase focus:outline-none md:text-7xl"
          >
            {name}
          </h1>
          {description && (
            <p className="mt-5 max-w-2xl text-lg whitespace-pre-line text-neutral-300">
              {description}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {event?.title && (
              <ButtonLink to={`/movies/${event.title.slug}`} variant="ghost">
                About the movie
                <ArrowRight size={16} />
              </ButtonLink>
            )}
            {event?.published && (
              <ShareButton title={`${name} · Scenes & Supper`} text={description} />
            )}
          </div>
          {event && (
            <>
              <DinnerFacts dinner={event} />
              {event.published && isSoldOut(event) ? (
                <WaitlistForm eventId={event._id} />
              ) : (
                <DinnerTickets key={event._id} dinner={event} />
              )}
            </>
          )}
        </div>
      </div>

      {event?.title?.experience && (
        <section className="mt-16 border-t border-white/10 pt-12">
          <h2 className="font-display text-3xl tracking-[0.04em] text-paper uppercase">
            Experience
          </h2>
          <p className="mt-5 max-w-3xl text-lg leading-[1.7] whitespace-pre-line text-neutral-300">
            {event.title.experience}
          </p>
        </section>
      )}

      {event && <GuestGuide event={event} />}

      {event && event.menu.length > 0 && (
        <section className="mt-16 border-t border-white/10 pt-12">
          <h2 className="font-display text-3xl tracking-[0.04em] text-paper uppercase">Menu</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {event.menu.map((c, i) => (
              <li key={i} className="overflow-hidden rounded-2xl border border-white/10">
                {c.imageUrl && (
                  <img
                    src={c.imageUrl}
                    alt={c.dish}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                )}
                <div className="p-6">
                  <p className="font-display text-2xl font-black text-paper uppercase">{c.dish}</p>
                  <p className="mt-1 font-mono text-sm text-neutral-500">{c.course}</p>
                  {c.recipeSlug && (
                    <Link
                      to={`/recipes/${c.recipeSlug}`}
                      className="mt-3 inline-flex items-center gap-1 text-sm text-neutral-300 underline-offset-4 hover:text-paper hover:underline"
                    >
                      Get the recipe
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {event.title && (
            <Link
              to={`/movies/${event.title.slug}`}
              className="mt-6 inline-block text-sm text-neutral-400 underline-offset-4 hover:text-paper hover:underline"
            >
              Recipes from {name.toUpperCase()}
            </Link>
          )}
        </section>
      )}

      {event && (
        <div className="mt-16 max-w-2xl border-t border-white/10 pt-12">
          <Suggestions movie={event.title?.name} />
        </div>
      )}
    </Page>
  )
}
