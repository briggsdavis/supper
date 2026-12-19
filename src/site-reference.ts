// The Site reference page: plain facts about Scenes & Supper and an index of every public page.
// The React page and the worker (which serves it as static HTML for crawlers that don't run
// JavaScript) both build it from here, so the two never drift apart.

export const EMAIL = "hello@scenesandsupper.com"
export const INSTAGRAM = "https://www.instagram.com/scenesandsupper"
export const CITY = "Pittsburgh, Pennsylvania"

export type ReferenceData = {
  events: {
    slug: string
    name: string
    startsAt: number
    comingSoon: boolean
    venue: string | null
    address: string
    priceCents: number
    soldOut: boolean
  }[]
  movies: { slug: string; name: string }[]
  recipes: { slug: string; name: string; movie: string | null }[]
}

export type Line = { text: string; href?: string; note?: string }
export type Block = { id: string; title: string; paragraphs?: string[]; lines?: Line[] }

const date = (ts: number) =>
  new Date(ts).toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  })

export function referenceBlocks(data: ReferenceData | undefined): Block[] {
  const blocks: Block[] = [
    {
      id: "about",
      title: "About Scenes & Supper",
      paragraphs: [
        `Scenes & Supper is a dinner-and-a-movie experience in ${CITY}. We screen a film and cook the food you see on screen. Each course is served at the moment its scene plays, so guests eat along with the story from the opening credits to the last bite.`,
        "Every dinner is built around one movie or show. The menu is written from the dishes that appear in it, and the night is timed to the film.",
        "It is a ticketed, seated event, not a restaurant or a cinema. Dinners are announced one at a time and seats are limited.",
      ],
    },
    {
      id: "where",
      title: "Where it happens",
      paragraphs: [
        `Dinners take place at venues in and around ${CITY}. The venue changes from dinner to dinner. Each dinner's page lists the venue, address, date, start time and ticket price.`,
        "Scenes & Supper also plans private screenings in the Pittsburgh area for birthdays, team nights and date nights.",
      ],
    },
    {
      id: "tickets",
      title: "Tickets",
      lines: [
        { text: "A ticket includes your seat, popcorn on arrival and every course on the menu." },
        {
          text: "Drinks are listed on each dinner's page. Tax is included in the price at checkout.",
        },
        {
          text: "Refund policy",
          href: "/refund-policy",
          note: "Tickets are sold on this website and are final, except when a dinner is canceled or moved",
        },
        {
          text: "Allergies and dietary needs can often be worked around if you tell us a week ahead.",
        },
        {
          text: "Find my tickets",
          href: "/find-tickets",
          note: "Already booked? Look up your tickets by email",
        },
      ],
    },
    {
      id: "good-for",
      title: "Good for",
      lines: [
        { text: "A date night in Pittsburgh that's more than dinner and a movie" },
        { text: "Birthdays and celebrations" },
        { text: "Team nights and private group events" },
        { text: "Film fans and food lovers" },
        { text: "Families, on dinners marked great for kids" },
      ],
    },
  ]

  if (data) {
    const upcoming = data.events.filter((e) => e.comingSoon || e.startsAt > Date.now())
    blocks.push({
      id: "experiences",
      title: "Upcoming dinners",
      paragraphs: upcoming.length
        ? undefined
        : [
            "No dinners are on sale right now. New dates are announced on the newsletter and Instagram.",
          ],
      lines: upcoming.map((e) => ({
        text: `${e.name}: dinner and a movie`,
        href: `/experiences/${e.slug}`,
        note: [
          e.comingSoon ? "Date coming soon" : date(e.startsAt),
          [e.venue, e.address].filter(Boolean).join(", "),
          `from $${(e.priceCents / 100).toFixed(0)}`,
          e.soldOut ? "sold out" : "",
        ]
          .filter(Boolean)
          .join(" · "),
      })),
    })
    if (data.movies.length)
      blocks.push({
        id: "movies",
        title: "Movies and shows we've cooked from",
        lines: data.movies.map((m) => ({ text: m.name, href: `/movies/${m.slug}` })),
      })
    if (data.recipes.length)
      blocks.push({
        id: "recipes",
        title: "Recipes",
        paragraphs: [
          "Every dish from every dinner, with ingredients and steps, free to cook at home.",
        ],
        lines: data.recipes.map((r) => ({
          text: r.movie ? `${r.name} from ${r.movie}` : r.name,
          href: `/recipes/${r.slug}`,
        })),
      })
  }

  blocks.push(
    {
      id: "pages",
      title: "Pages on this site",
      lines: [
        { text: "Home", href: "/", note: "What Scenes & Supper is and what's on next" },
        { text: "Experiences", href: "/experiences", note: "Upcoming dinners and tickets" },
        { text: "Scenes", href: "/movies", note: "Every movie and show, with its dishes" },
        { text: "Recipes", href: "/recipes", note: "Cook the food from the films at home" },
        { text: "FAQ", href: "/faq", note: "How dinners work" },
        { text: "Contact", href: "/contact", note: "Private screenings and questions" },
        { text: "Refund policy", href: "/refund-policy" },
        { text: "Find my tickets", href: "/find-tickets" },
      ],
    },
    {
      id: "contact",
      title: "Contact",
      lines: [
        { text: EMAIL, href: `mailto:${EMAIL}`, note: "Email" },
        { text: "@scenesandsupper", href: INSTAGRAM, note: "Instagram" },
        { text: "Newsletter sign-up is at the bottom of every page." },
      ],
    },
  )
  return blocks
}

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)

// Static HTML for the worker. React replaces it when the app starts.
export function referenceHtml(data: ReferenceData | undefined) {
  const line = (l: Line) => {
    const text = l.href ? `<a href="${escape(l.href)}">${escape(l.text)}</a>` : escape(l.text)
    return `<li>${text}${l.note ? ` — ${escape(l.note)}` : ""}</li>`
  }
  const body = referenceBlocks(data)
    .map(
      (b) =>
        `<section id="${b.id}"><h2>${escape(b.title)}</h2>` +
        (b.paragraphs ?? []).map((p) => `<p>${escape(p)}</p>`).join("") +
        (b.lines?.length ? `<ul>${b.lines.map(line).join("")}</ul>` : "") +
        `</section>`,
    )
    .join("")
  return `<main><h1>Site reference</h1><p>Scenes &amp; Supper: dinner and a movie in Pittsburgh, PA.</p>${body}</main>`
}
