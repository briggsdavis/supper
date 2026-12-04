export const SITE = "Scenes & Supper"
export const TAGLINE = "Dinner and a movie, served scene by scene"
export const DEFAULT_DESCRIPTION =
  "Scenes & Supper screens a film and cooks the food you see on screen. Every course lands with its scene. Book a dinner, browse movies and cook the recipes at home."

export const PAGES = {
  "/experiences": [
    "Experiences",
    "Upcoming Scenes & Supper dinners: a film on screen and every course served with its scene. Book your seats.",
  ],
  "/contact": [
    "Contact",
    "Plan a private screening, ask about a dinner or suggest a film. Get in touch with Scenes & Supper.",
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
    "How Scenes & Supper dinners work: tickets, dietary needs, refunds and private screenings.",
  ],
} as const satisfies Record<string, readonly [string, string]>

export const fullTitle = (title: string) => (title ? `${title} | ${SITE}` : `${SITE} | ${TAGLINE}`)

export const metaText = (description: string | undefined) =>
  (description || DEFAULT_DESCRIPTION).replace(/\s+/g, " ").trim().slice(0, 160)

export const eventTitle = (name: string | undefined, date: string) =>
  `${name ?? "Dinner"} Experience, ${date}`

export const recipeTitle = (name: string, movie: string | undefined) =>
  `${name}${movie ? ` from ${movie}` : ""}`
