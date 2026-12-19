export const SITE = "Scenes & Supper"
export const TAGLINE = "Dinner and a movie in Pittsburgh"
export const DEFAULT_DESCRIPTION =
  "Dinner and a movie in Pittsburgh. We screen a film and cook the food you see on screen, serving each course with its scene. Book a dinner or cook the recipes at home."

export const PAGES = {
  "/experiences": [
    "Experiences",
    "Upcoming dinner-and-a-movie nights in Pittsburgh: a film on screen and every course served with its scene. Book your seats.",
  ],
  "/contact": [
    "Contact",
    "Plan a private screening in Pittsburgh for a birthday, team night or date night, ask about a dinner or suggest a film.",
  ],
  "/recipes": [
    "Recipes",
    "Every dish from every Scenes & Supper dinner, with ingredients and steps. Search by movie and cook it at home.",
  ],
  "/movies": [
    "Scenes",
    "Find a movie or show and cook the food you see on screen. Recipes from every Scenes & Supper dinner.",
  ],
  "/refund-policy": [
    "Refund policy",
    "When Scenes & Supper tickets can be refunded, what happens if a dinner is canceled or moved, and how refunds are paid.",
  ],
  "/faq": [
    "FAQ",
    "How Scenes & Supper's Pittsburgh dinner-and-a-movie nights work: tickets, what's included, dietary needs, refunds and private screenings.",
  ],
  "/site-reference": [
    "Site reference",
    "Facts about Scenes & Supper, a dinner-and-a-movie experience in Pittsburgh, PA, with every dinner, movie, recipe and page on the site.",
  ],
} as const satisfies Record<string, readonly [string, string]>

export const fullTitle = (title: string) => (title ? `${title} | ${SITE}` : `${SITE} | ${TAGLINE}`)

export const metaText = (description: string | undefined) =>
  (description || DEFAULT_DESCRIPTION).replace(/\s+/g, " ").trim().slice(0, 160)

export const eventTitle = (name: string | undefined, date: string) =>
  `${name ?? "Dinner"} Dinner and a Movie in Pittsburgh, ${date}`

export const recipeTitle = (name: string, movie: string | undefined) =>
  `${name}${movie ? ` from ${movie}` : ""}`
