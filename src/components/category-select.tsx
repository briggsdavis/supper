import { CaretDown, Check, X } from "@phosphor-icons/react"
import { useEffect, useId, useRef, useState, type RefObject } from "react"
import { CATEGORIES, MAX_CATEGORIES, type Category } from "../../convex/categories.ts"

function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close()
    }
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [ref, open, close])
}

const PANEL =
  "absolute z-30 mt-2 rounded-2xl border border-white/10 bg-neutral-950/95 p-2 shadow-[0_1.5rem_3rem_-1rem_#000] backdrop-blur motion-safe:animate-[supper-view-in_0.2s_var(--ease-site)_both]"

export function CategoryMultiSelect({
  value,
  onChange,
}: {
  value: Category[]
  onChange: (next: Category[]) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const listId = useId()
  useDismiss(ref, open, () => setOpen(false))
  const full = value.length >= MAX_CATEGORIES
  const toggle = (c: Category) =>
    onChange(
      value.includes(c)
        ? value.filter((v) => v !== c)
        : full
          ? value
          : CATEGORIES.filter((x) => x === c || value.includes(x)),
    )

  return (
    <div ref={ref} className="relative">
      <div className="flex min-h-11.5 w-full items-center gap-2 rounded-xl border border-white/10 bg-white/5 py-1.5 pr-2 pl-2 focus-within:border-white/40">
        <div className="flex flex-1 flex-wrap gap-1.5">
          {value.map((c) => (
            <span
              key={c}
              className="inline-flex items-center gap-1 rounded-full bg-paper py-1 pr-1.5 pl-3 text-xs font-bold text-neutral-950"
            >
              {c}
              <button
                type="button"
                onClick={() => toggle(c)}
                aria-label={`Remove ${c}`}
                className="rounded-full p-0.5 hover:bg-neutral-950/10"
              >
                <X size={12} weight="bold" aria-hidden="true" />
              </button>
            </span>
          ))}
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((o) => !o)}
            className="flex-1 px-2 py-1 text-left text-neutral-500 outline-none"
          >
            {value.length === 0 ? "Pick categories" : full ? "" : "Add more"}
          </button>
        </div>
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setOpen((o) => !o)}
          className="p-1 text-neutral-400"
        >
          <CaretDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-multiselectable="true"
          aria-label="Categories"
          className={`${PANEL} inset-x-0 grid grid-cols-2 gap-1 sm:grid-cols-4`}
        >
          {CATEGORIES.map((c) => {
            const on = value.includes(c)
            const locked = !on && full
            return (
              <button
                key={c}
                type="button"
                role="option"
                aria-selected={on}
                disabled={locked}
                onClick={() => toggle(c)}
                className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                  on ? "bg-paper text-neutral-950" : "text-paper hover:bg-white/10"
                }`}
              >
                {c}
                {on && <Check size={14} weight="bold" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function CategoryFilter({
  options,
  total,
  value,
  onChange,
}: {
  options: { name: string; count: number }[]
  total: number
  value: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const listId = useId()
  useDismiss(ref, open, () => setOpen(false))
  const pick = (c: string) => {
    onChange(c)
    setOpen(false)
  }

  return (
    <div ref={ref} className="relative flex items-center justify-center gap-2">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className={`supper-chip inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm transition-colors ${
          value
            ? "border-paper bg-paper text-neutral-950"
            : "border-white/15 text-paper hover:border-white/40"
        }`}
      >
        <span className={value ? "text-neutral-600" : "text-neutral-400"}>Category</span>
        <span className="font-bold">{value || "All"}</span>
        <CaretDown
          size={14}
          aria-hidden="true"
          className={`transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear category filter"
          className="rounded-full border border-white/15 p-2.5 text-paper hover:border-white/40"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label="Filter by category"
          className={`${PANEL} top-full left-1/2 w-[min(32rem,calc(100vw-3rem))] -translate-x-1/2`}
        >
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {[{ name: "", count: total }, ...options].map((o) => {
              const on = value === o.name
              return (
                <button
                  key={o.name || "all"}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => pick(o.name)}
                  className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    on ? "bg-paper text-neutral-950" : "text-paper hover:bg-white/10"
                  }`}
                >
                  {o.name || "All"}
                  <span
                    className={`font-mono text-xs ${on ? "text-neutral-600" : "text-neutral-500"}`}
                  >
                    {o.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
