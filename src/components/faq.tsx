import { Plus } from "@phosphor-icons/react"
import { useId, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { jsonLd } from "../seo.ts"
import { Reveal, section, sectionTitle } from "./marketing.tsx"
import { pill, PillFace } from "./pill.tsx"

const FAQS: { q: string; a: ReactNode; text?: string }[] = [
  {
    q: "How does a dinner work?",
    a: "We screen a film and cook the food you see on screen. Each course is served at the moment its scene plays, so you eat along with the story from the opening credits to the last bite.",
  },
  {
    q: "What's included in a ticket?",
    a: "Your seat, popcorn on arrival and every course on the menu. Drinks are listed on each dinner's page. Tax is included in the price you see at checkout.",
  },
  {
    q: "Can you work around allergies or dietary needs?",
    a: "Often, yes. Tell us when you book or email us at least a week before the dinner and we'll do our best. Some dishes are tied closely to the film, so we can't promise every swap.",
  },
  {
    q: "Where are the dinners held?",
    text: "Venues change from dinner to dinner. You'll find the venue, date and time on each dinner's page under Experiences.",
    a: (
      <>
        Venues change from dinner to dinner. You'll find the venue, date and time on each dinner's
        page under{" "}
        <Link to="/experiences" className="text-paper underline underline-offset-4">
          Experiences
        </Link>
        .
      </>
    ),
  },
  {
    q: "How do I hear about new dinners?",
    a: "Sign up for the newsletter at the bottom of any page and we'll email you new dinners, menus and recipes.",
  },
  {
    q: "Can I get a refund?",
    text: "Tickets are final, but if we cancel or move a dinner you're covered. Read the full refund policy.",
    a: (
      <>
        Tickets are final, but if we cancel or move a dinner you're covered. Read the full{" "}
        <Link to="/refund-policy" className="text-paper underline underline-offset-4">
          refund policy
        </Link>
        .
      </>
    ),
  },
  {
    q: "Can I book a private screening?",
    text: "Yes. Birthdays, team nights and date nights all work. Tell us the film and the crowd on the contact page and we'll plan the menu with you.",
    a: (
      <>
        Yes. Birthdays, team nights and date nights all work. Tell us the film and the crowd on the{" "}
        <Link to="/contact" className="text-paper underline underline-offset-4">
          contact page
        </Link>{" "}
        and we'll plan the menu with you.
      </>
    ),
  },
]

function Item({ q, a }: { q: string; a: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <li className="border-b border-line">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="supper-aberration-trigger flex w-full items-center justify-between gap-6 py-5 text-left text-lg tracking-normal text-paper normal-case"
        >
          {q}
          <span className="supper-aberration-part inline-flex shrink-0">
            <Plus
              size={20}
              aria-hidden="true"
              className={`transition-transform duration-500 ease-site motion-reduce:transition-none ${open ? "rotate-45" : ""}`}
            />
          </span>
        </button>
      </h3>
      <div
        id={id}
        role="region"
        className={`grid transition-[grid-template-rows,opacity] duration-500 ease-site motion-reduce:transition-none ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
        inert={!open}
      >
        <div className="overflow-hidden">
          <p className="max-w-2xl pb-6 text-sm leading-[1.8] text-muted">{a}</p>
        </div>
      </div>
    </li>
  )
}

export default function Faq({ page = false }: { page?: boolean }) {
  const Title = page ? "h1" : "h2"
  return (
    <section
      aria-labelledby="faq-title"
      className={`${section} mx-auto w-full max-w-4xl py-24 text-paper max-sm:py-16`}
    >
      <Reveal>
        <Title
          id="faq-title"
          className={`${sectionTitle} mb-8 text-center text-4xl font-bold uppercase md:text-5xl`}
        >
          Questions, <em className="font-sans font-bold italic">answered.</em>
        </Title>
      </Reveal>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLd({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQS.map((item) => ({
            "@type": "Question",
            name: item.q,
            acceptedAnswer: {
              "@type": "Answer",
              text: item.text ?? (typeof item.a === "string" ? item.a : ""),
            },
          })),
        })}
      />
      <ul className="border-t border-line">
        {FAQS.map((item) => (
          <Item key={item.q} {...item} />
        ))}
      </ul>
      {!page && (
        <div className="mt-10 flex justify-center">
          <Link to="/faq" className={pill}>
            <PillFace>See all questions</PillFace>
          </Link>
        </div>
      )}
    </section>
  )
}
