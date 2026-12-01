import { Link } from "react-router"
import { Page } from "../components/ui.tsx"
import { usePageMeta } from "../seo.ts"

const EMAIL = "hello@scenesandsupper.com"

const NOT_REFUNDABLE = [
  "Changes to your plans or schedule",
  "Illness or not being able to attend",
  "Travel, transport, hotel or flight problems",
  "Missing the date, time, city, age limit or other details on the dinner page",
  "Arriving late, missing entry or not showing up",
  "Not enjoying the film, a dish, your seat, the service or the night overall",
  "Dietary requests sent after the deadline, or ones we can't meet",
  "Weather, unless we cancel the dinner",
  "Tickets bought from anyone other than Scenes & Supper",
]

const CHANGES = [
  "The venue, within the same city",
  "Door and start times",
  "Dishes, ingredients and how courses are plated or timed",
  "Seating",
  "Staff, entertainment and production details",
  "How the dinner is served",
]

const SECTIONS = [
  { id: "final", title: "Ticket sales are final" },
  { id: "not-refundable", title: "When we don't refund" },
  { id: "changes", title: "Changes to a dinner" },
  { id: "canceled", title: "Canceled dinners" },
  { id: "moved", title: "Postponed or moved dinners" },
  { id: "credit", title: "Credit instead of a refund" },
  { id: "method", title: "How refunds are paid" },
  { id: "unauthorized", title: "Payments you didn't make" },
  { id: "contact", title: "Questions" },
]

const h2 = "scroll-mt-28 pt-10 text-xl font-semibold text-paper"
const p = "mt-3 text-sm leading-[1.8] text-neutral-400"
const ul =
  "mt-3 list-disc space-y-1.5 pl-5 text-sm leading-[1.7] text-neutral-400 marker:text-muted"

export default function RefundPolicy() {
  usePageMeta(
    "Refund policy",
    "When Scenes & Supper tickets can be refunded, what happens if a dinner is canceled or moved, and how refunds are paid.",
  )
  return (
    <Page className="max-w-3xl py-16">
      <p className="font-mono text-xs tracking-[0.06em] text-muted uppercase">
        Scenes &amp; Supper
      </p>
      <h1 className="mt-2 text-4xl font-black tracking-tight text-paper uppercase md:text-5xl">
        Refund policy
      </h1>
      <p className="mt-3 font-mono text-xs text-muted">Effective December 1, 2026</p>

      <nav aria-label="On this page" className="mt-8 rounded-media border border-line p-5">
        <p className="font-mono text-xs tracking-[0.06em] text-muted uppercase">On this page</p>
        <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
          {SECTIONS.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-neutral-300 hover:text-paper">
                {i + 1}. {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <h2 id="final" className={h2}>
        Ticket sales are final
      </h2>
      <p className={p}>
        Tickets, fees, add-ons, upgrades and anything else bought for a dinner can't be refunded,
        except when we cancel, postpone or move a dinner as described below.
      </p>

      <h2 id="not-refundable" className={h2}>
        When we don't refund
      </h2>
      <p className={p}>We can't give refunds for:</p>
      <ul className={ul}>
        {NOT_REFUNDABLE.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <h2 id="changes" className={h2}>
        Changes to a dinner
      </h2>
      <p className={p}>We may make reasonable changes to a dinner, including:</p>
      <ul className={ul}>
        {CHANGES.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className={p}>Changes like these don't qualify for a refund.</p>

      <h2 id="canceled" className={h2}>
        Canceled dinners
      </h2>
      <p className={p}>
        If we cancel a dinner and it doesn't happen, we refund the ticket price to the card you paid
        with. Our cancellation email will explain how any fees are handled.
      </p>

      <h2 id="moved" className={h2}>
        Postponed or moved dinners
      </h2>
      <p className={p}>
        If a dinner moves to a new date, your tickets carry over to it. If you can't make the new
        date, follow the steps in our email to ask for a refund before the deadline it gives.
      </p>

      <h2 id="credit" className={h2}>
        Credit instead of a refund
      </h2>
      <p className={p}>
        We may offer account credit toward a future dinner instead of a refund. Credit can come with
        its own terms, which we'll share when we issue it. When we offer a refund, you never have to
        take credit instead.
      </p>

      <h2 id="method" className={h2}>
        How refunds are paid
      </h2>
      <p className={p}>
        Approved refunds go back to the card you paid with. If that card is no longer available,
        we'll contact you to sort out another way. Once we send a refund, your bank may take a few
        days to show it.
      </p>

      <h2 id="unauthorized" className={h2}>
        Payments you didn't make
      </h2>
      <p className={p}>
        A payment you didn't authorize isn't treated as a cancellation. If you think your card was
        used without permission, email us right away at{" "}
        <a href={`mailto:${EMAIL}`} className="text-paper underline underline-offset-4">
          {EMAIL}
        </a>
        .
      </p>

      <h2 id="contact" className={h2}>
        Questions
      </h2>
      <p className={p}>
        Questions about this policy? Email{" "}
        <a href={`mailto:${EMAIL}`} className="text-paper underline underline-offset-4">
          {EMAIL}
        </a>{" "}
        or use our{" "}
        <Link to="/contact" className="text-paper underline underline-offset-4">
          contact page
        </Link>
        .
      </p>
    </Page>
  )
}
