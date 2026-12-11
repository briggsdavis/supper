import { Plus, X } from "@phosphor-icons/react"
import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Doc, Id } from "../../../convex/_generated/dataModel"
import { cleanCategories, MAX_CATEGORIES } from "../../../convex/categories.ts"
import { ticketTypesOf } from "../../../convex/tickets.ts"
import { CategoryMultiSelect } from "../../components/category-select.tsx"
import { Alert, Button, Field, Input, Loading, Select, Textarea } from "../../components/ui.tsx"
import { errorText, fromZonedInput, toZonedInput } from "../../lib.ts"

const newTypeId = () => Math.random().toString(36).slice(2, 10)

const COURSES = [
  { course: "To start", dish: "" },
  { course: "Main", dish: "" },
  { course: "Dessert", dish: "" },
]

export default function AdminEventForm() {
  const id = useParams().id as Id<"events"> | undefined
  const event = useQuery(api.events.byId, id ? { id } : "skip")
  const titles = useQuery(api.titles.all)
  if (titles === undefined || (id && event === undefined)) return <Loading />
  if (titles.length === 0) {
    return (
      <p className="text-neutral-400">
        Add a{" "}
        <Link to="/admin/movies/new" className="text-paper underline">
          movie
        </Link>{" "}
        first.
      </p>
    )
  }
  return <Form key={id ?? "new"} event={event ?? null} titles={titles} />
}

function Form({ event, titles }: { event: Doc<"events"> | null; titles: Doc<"titles">[] }) {
  const save = useMutation(api.events.save)
  const remove = useMutation(api.events.remove)
  const navigate = useNavigate()
  const [f, setF] = useState({
    titleId: event?.titleId ?? titles[0]._id,
    startsAt: event && !event.comingSoon ? toZonedInput(event.startsAt) : "",
    comingSoon: event?.comingSoon ?? false,
    venue: event?.venue ?? "",
    address: event?.address ?? "",
    ticketTypes: event
      ? ticketTypesOf(event).map((t) => ({
          id: t.id,
          name: t.name,
          price: String(t.priceCents / 100),
        }))
      : [{ id: newTypeId(), name: "General admission", price: "" }],
    capacity: event ? String(event.capacity) : "",
    note: event?.note ?? "",
    categories: cleanCategories(event?.categories) ?? [],
    menu: event?.menu.length ? event.menu : COURSES,
    published: event?.published ?? false,
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }))
  const setType = (i: number, patch: Partial<(typeof f.ticketTypes)[number]>) =>
    set({ ticketTypes: f.ticketTypes.map((t, n) => (n === i ? { ...t, ...patch } : t)) })
  const setCourse = (i: number, patch: Partial<(typeof f.menu)[number]>) =>
    set({ menu: f.menu.map((c, n) => (n === i ? { ...c, ...patch } : c)) })

  return (
    <form
      className="max-w-2xl space-y-6"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          await save({
            id: event?._id,
            titleId: f.titleId,
            startsAt: f.comingSoon ? 0 : fromZonedInput(f.startsAt),
            comingSoon: f.comingSoon,
            venue: f.venue,
            address: f.address,
            ticketTypes: f.ticketTypes.map((t) => ({
              id: t.id,
              name: t.name,
              priceCents: Math.round(Number(t.price) * 100),
            })),
            capacity: Number(f.capacity),
            note: f.note,
            categories: f.categories,
            menu: f.menu,
            published: f.published,
          })
          navigate("/admin/experiences")
        } catch (err) {
          setError(errorText(err))
          setBusy(false)
        }
      }}
    >
      <h1 className="font-display text-4xl text-paper">
        {event ? "Edit experience" : "New experience"}
      </h1>
      <Field label="Movie">
        <Select
          value={f.titleId}
          onChange={(e) => set({ titleId: e.target.value as Id<"titles"> })}
        >
          {titles.map((t) => (
            <option key={t._id} value={t._id}>
              {t.name} {t.year ? `(${t.year})` : ""}
            </option>
          ))}
        </Select>
      </Field>
      <div className="space-y-3">
        {!f.comingSoon && (
          <Field label="Starts" hint="Eastern time">
            <Input
              type="datetime-local"
              value={f.startsAt}
              onChange={(e) => set({ startsAt: e.target.value })}
              required
            />
          </Field>
        )}
        <label className="flex items-center gap-3 text-neutral-300">
          <input
            type="checkbox"
            checked={f.comingSoon}
            onChange={(e) => set({ comingSoon: e.target.checked })}
            className="size-4 accent-[#f4efe6]"
          />
          Date coming soon. Shows "Coming soon" instead of a date; tickets go on sale once you set
          one.
        </label>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Venue" hint="Optional">
          <Input value={f.venue} onChange={(e) => set({ venue: e.target.value })} />
        </Field>
        <Field label="Address">
          <Input value={f.address} onChange={(e) => set({ address: e.target.value })} required />
        </Field>
        <Field
          label="Maximum tickets"
          hint="For the whole dinner, across every ticket type. Each person can buy up to 4."
        >
          <Input
            type="number"
            min="1"
            step="1"
            value={f.capacity}
            onChange={(e) => set({ capacity: e.target.value })}
            required
          />
        </Field>
      </div>
      <div className="space-y-3">
        <span className="text-sm text-neutral-400">Ticket types</span>
        {f.ticketTypes.map((t, i) => (
          <div key={t.id} className="flex gap-3">
            <Input
              value={t.name}
              onChange={(e) => setType(i, { name: e.target.value })}
              placeholder="Name, e.g. VIP"
              aria-label="Ticket type name"
              maxLength={60}
              required
            />
            <Input
              type="number"
              min="0.5"
              step="0.01"
              value={t.price}
              onChange={(e) => setType(i, { price: e.target.value })}
              placeholder="Price ($)"
              aria-label={`${t.name || "Ticket type"} price in dollars`}
              className="w-36"
              required
            />
            <button
              type="button"
              className="px-2 text-neutral-500 hover:text-red-300 disabled:opacity-30"
              onClick={() => set({ ticketTypes: f.ticketTypes.filter((_, n) => n !== i) })}
              disabled={f.ticketTypes.length === 1}
              aria-label={`Remove ${t.name || "ticket type"}`}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        <Button
          type="button"
          variant="ghost"
          onClick={() =>
            set({ ticketTypes: [...f.ticketTypes, { id: newTypeId(), name: "", price: "" }] })
          }
        >
          <Plus size={16} aria-hidden="true" />
          Add ticket type
        </Button>
      </div>
      <div className="space-y-1.5">
        <span className="text-sm text-neutral-400">Categories</span>
        <CategoryMultiSelect value={f.categories} onChange={(categories) => set({ categories })} />
        <span className="block text-xs text-neutral-500">
          Pick up to {MAX_CATEGORIES}. Guests filter the Experiences page by these.
        </span>
      </div>
      <Field label="Note" hint="Doors, dress code, anything else.">
        <Textarea value={f.note} onChange={(e) => set({ note: e.target.value })} />
      </Field>
      <div className="space-y-3">
        <span className="text-sm text-neutral-400">Menu</span>
        {f.menu.map((c, i) => (
          <div key={i} className="flex gap-3">
            <Input
              value={c.course}
              onChange={(e) => setCourse(i, { course: e.target.value })}
              placeholder="Course"
              className="w-40"
            />
            <Input
              value={c.dish}
              onChange={(e) => setCourse(i, { dish: e.target.value })}
              placeholder="Dish"
            />
            <button
              type="button"
              className="px-2 text-neutral-500 hover:text-red-300"
              onClick={() => set({ menu: f.menu.filter((_, n) => n !== i) })}
              aria-label="Remove course"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        <Button
          type="button"
          variant="ghost"
          onClick={() => set({ menu: [...f.menu, { course: "", dish: "" }] })}
        >
          <Plus size={16} aria-hidden="true" />
          Add course
        </Button>
      </div>
      <label className="flex items-center gap-3 text-neutral-300">
        <input
          type="checkbox"
          checked={f.published}
          onChange={(e) => set({ published: e.target.checked })}
          className="size-4 accent-[#f4efe6]"
        />
        Published. Publishing emails everyone with alerts on.
      </label>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-3">
        <Button disabled={busy}>Save</Button>
        {event && (
          <Button
            type="button"
            variant="danger"
            onClick={async () => {
              if (!confirm("Delete this experience?")) return
              try {
                await remove({ id: event._id })
                navigate("/admin/experiences")
              } catch (err) {
                setError(errorText(err))
              }
            }}
          >
            Delete
          </Button>
        )}
      </div>
    </form>
  )
}
