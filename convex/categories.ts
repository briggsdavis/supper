// Shared by the Convex functions and the site, so no server imports here.

export const CATEGORIES = [
  "Action",
  "Adventure",
  "Animated",
  "Classics",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "Food & Cooking",
  "Holiday",
  "Horror",
  "Musical",
  "Mystery",
  "Nostalgia",
  "Romance",
  "Rom-Com",
  "Sci-Fi",
  "Thriller",
] as const

export type Category = (typeof CATEGORIES)[number]

// Categories from the old list, and where they live now.
const RENAMED: Record<string, Category> = {
  war: "Action",
  western: "Adventure",
  historical: "Classics",
  biographical: "Drama",
  sports: "Drama",
}

const BY_LOWER = new Map(CATEGORIES.map((c) => [c.toLowerCase(), c]))

// Known categories only (old names mapped to new), in list order, de-duplicated.
// Empty becomes undefined.
export function cleanCategories(list: readonly string[] | undefined): Category[] | undefined {
  const picked = new Set<Category>()
  for (const raw of list ?? []) {
    const lower = raw.trim().toLowerCase()
    const c = BY_LOWER.get(lower) ?? RENAMED[lower]
    if (c) picked.add(c)
  }
  const out = CATEGORIES.filter((c) => picked.has(c))
  return out.length ? out : undefined
}
