// Shared by the Convex functions and the site, so no server imports here.

export const CATEGORIES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Romance",
  "Horror",
  "Thriller",
  "Mystery",
  "Crime",
  "Sci-Fi",
  "Fantasy",
  "Animated",
  "Family",
  "Musical",
  "War",
  "Western",
  "Historical",
  "Biographical",
  "Documentary",
  "Sports",
] as const

export type Category = (typeof CATEGORIES)[number]

export const MAX_CATEGORIES = 3

const BY_LOWER = new Map(CATEGORIES.map((c) => [c.toLowerCase(), c]))

// Known categories only, in list order, de-duplicated and capped. Empty becomes undefined.
export function cleanCategories(list: readonly string[] | undefined): Category[] | undefined {
  const picked = new Set<Category>()
  for (const raw of list ?? []) {
    const c = BY_LOWER.get(raw.trim().toLowerCase())
    if (c) picked.add(c)
  }
  const out = CATEGORIES.filter((c) => picked.has(c)).slice(0, MAX_CATEGORIES)
  return out.length ? out : undefined
}
