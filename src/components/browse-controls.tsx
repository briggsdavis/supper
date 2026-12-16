import { useQuery } from "convex/react"
import { useSearchParams } from "react-router"
import { api } from "../../convex/_generated/api"
import { CategoryFilter } from "./category-select.tsx"
import { Input, Select } from "./ui.tsx"

export type Kind = "" | "movie" | "show"
export type Sort = "az" | "showing" | "released"

// Search, Movies/TV shows, category and sort, kept in the URL.
export function useBrowse() {
  const [params, setParams] = useSearchParams()
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const kind = params.get("kind")
  return {
    params,
    update,
    search: params.get("q") ?? "",
    kind: (kind === "movie" || kind === "show" ? kind : "") as Kind,
    category: params.get("category") ?? "",
    sort: (["showing", "released"].includes(params.get("sort") ?? "")
      ? params.get("sort")
      : "az") as Sort,
  }
}

type Item = {
  name: string
  kind?: string
  categories: string[]
  showing: number | null
  // The movie or show's release year.
  year: number | null
}

export function browse<T>(
  items: T[],
  view: (t: T) => Item,
  b: ReturnType<typeof useBrowse>,
  extra?: (t: T) => string[],
) {
  const q = b.search.trim().toLowerCase()
  return items
    .filter((t) => {
      const v = view(t)
      return (
        (!b.kind || v.kind === b.kind) &&
        (!b.category || v.categories.includes(b.category)) &&
        (!q || [v.name, ...(extra?.(t) ?? [])].some((s) => s.toLowerCase().includes(q)))
      )
    })
    .sort((a, b2) => {
      const x = view(a)
      const y = view(b2)
      if (b.sort === "showing" && x.showing !== y.showing) {
        if (x.showing === null) return 1
        if (y.showing === null) return -1
        return x.showing - y.showing
      }
      // Release year: newest first, ones without a year last.
      if (b.sort === "released" && x.year !== y.year) {
        if (x.year === null) return 1
        if (y.year === null) return -1
        return y.year - x.year
      }
      return x.name.localeCompare(y.name)
    })
}

export function BrowseControls({
  b,
  categories,
  total,
  placeholder,
}: {
  b: ReturnType<typeof useBrowse>
  categories: { name: string; count: number }[]
  total: number
  placeholder: string
}) {
  const filters = useQuery(api.categoryFilters.get)
  const shown = (filters ?? []).flatMap((name) =>
    categories.filter((c) => c.name === name && c.count > 0),
  )
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Input
        type="search"
        value={b.search}
        onChange={(e) => b.update("q", e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="max-w-sm"
      />
      <div
        role="group"
        aria-label="Movies or TV shows"
        className="inline-flex rounded-full border border-white/15 p-1"
      >
        {(
          [
            ["", "All"],
            ["movie", "Movies"],
            ["show", "TV shows"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value || "all"}
            type="button"
            aria-pressed={b.kind === value}
            onClick={() => b.update("kind", value)}
            className={`supper-chip rounded-full px-4 py-1.5 text-xs transition-colors ${
              b.kind === value ? "bg-paper text-neutral-950" : "text-paper hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {shown.length > 0 && (
        <CategoryFilter
          options={shown}
          total={total}
          value={b.category}
          onChange={(c) => b.update("category", c)}
        />
      )}
      <Select
        value={b.sort}
        onChange={(e) => b.update("sort", e.target.value === "az" ? "" : e.target.value)}
        aria-label="Sort"
        className="w-auto! pr-10"
      >
        <option value="az">A–Z</option>
        <option value="showing">Showing date</option>
        <option value="released">Release year</option>
      </Select>
    </div>
  )
}

export function countCategories<T>(items: T[] | undefined, of: (t: T) => string[]) {
  const counts = new Map<string, number>()
  for (const t of items ?? []) for (const c of of(t)) counts.set(c, (counts.get(c) ?? 0) + 1)
  return [...counts.entries()].map(([name, count]) => ({ name, count }))
}
