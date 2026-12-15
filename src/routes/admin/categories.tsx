import { Check } from "@phosphor-icons/react"
import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { api } from "../../../convex/_generated/api"
import { CATEGORIES } from "../../../convex/categories.ts"
import { Alert, Button, Loading } from "../../components/ui.tsx"
import { errorText } from "../../lib.ts"

export default function AdminCategories() {
  const saved = useQuery(api.categoryFilters.get)
  if (saved === undefined) return <Loading />
  return <Form key={saved.join()} saved={saved} />
}

function Form({ saved }: { saved: string[] }) {
  const save = useMutation(api.categoryFilters.save)
  const [picked, setPicked] = useState(() => new Set(saved))
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const toggle = (c: string) => {
    const next = new Set(picked)
    if (next.has(c)) next.delete(c)
    else next.add(c)
    setPicked(next)
    setStatus(null)
  }
  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-4xl text-paper">Categories</h1>
      <p className="mt-3 text-neutral-400">
        Pick which categories guests can filter by on Experiences, Movies and Recipes. A category
        only shows once something is tagged with it. Tag movies and experiences on their own pages,
        with as many categories as fit.
      </p>
      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CATEGORIES.map((c) => {
          const on = picked.has(c)
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(c)}
              className={`flex items-center justify-between gap-2 rounded-xl px-4 py-3 text-left text-sm transition-colors ${
                on
                  ? "bg-paper font-semibold text-neutral-950"
                  : "border border-white/15 text-paper hover:border-white/40"
              }`}
            >
              {c}
              {on && <Check size={14} weight="bold" aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button
          onClick={async () => {
            setError(null)
            try {
              await save({ filters: [...picked] })
              setStatus("Saved.")
            } catch (e) {
              setError(errorText(e))
            }
          }}
        >
          Save
        </Button>
        <Button type="button" variant="ghost" onClick={() => setPicked(new Set(CATEGORIES))}>
          Select all
        </Button>
        <Button type="button" variant="ghost" onClick={() => setPicked(new Set())}>
          Clear
        </Button>
        {status && <p className="text-sm text-emerald-300">{status}</p>}
      </div>
      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}
    </div>
  )
}
