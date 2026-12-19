import { ArrowSquareOut, Image as ImageIcon, Plus, X } from "@phosphor-icons/react"
import { useAction, useMutation, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Doc, Id } from "../../../convex/_generated/dataModel"
import { cleanCategories } from "../../../convex/categories.ts"
import { CHILD_TICKET_ID, CHILD_TICKET_NAME, ticketTypesOf } from "../../../convex/tickets.ts"
import { ask } from "../../components/ask.tsx"
import { CategoryMultiSelect } from "../../components/category-select.tsx"
import { Alert, Button, Field, Input, Loading, Select, Textarea } from "../../components/ui.tsx"
import { errorText, fromZonedInput, toZonedInput } from "../../lib.ts"
import { useUploadImage, type Uploaded } from "../../upload.ts"

const newTypeId = () => Math.random().toString(36).slice(2, 10)

type AdminEvent = NonNullable<FunctionReturnType<typeof api.events.byId>>

type TypeDraft = { id: string; name: string; price: string; description: string; includes: string }
type CourseDraft = {
  course: string
  dish: string
  image: Uploaded
  recipeId?: Id<"recipes">
}

const COURSES: CourseDraft[] = [
  { course: "To start", dish: "", image: { url: null } },
  { course: "Main", dish: "", image: { url: null } },
  { course: "Dessert", dish: "", image: { url: null } },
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

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4 border-t border-white/10 pt-6">
      <legend className="sr-only">{title}</legend>
      <div>
        <h2 className="font-display text-2xl text-paper">{title}</h2>
        {hint && <p className="mt-1 text-sm text-neutral-500">{hint}</p>}
      </div>
      {children}
    </fieldset>
  )
}

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="flex items-start gap-3 text-neutral-300">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 shrink-0 accent-[#f4efe6]"
      />
      <span>{children}</span>
    </label>
  )
}

const typeDraft = (t: ReturnType<typeof ticketTypesOf>[number]): TypeDraft => ({
  id: t.id,
  name: t.name,
  price: String(t.priceCents / 100),
  description: t.description ?? "",
  includes: (t.includes ?? []).join("\n"),
})

function Form({ event, titles }: { event: AdminEvent | null; titles: Doc<"titles">[] }) {
  const save = useMutation(api.events.save)
  const remove = useMutation(api.events.remove)
  const fromCourse = useAction(api.recipes.fromCourse)
  const uploadImage = useUploadImage()
  const navigate = useNavigate()
  const allTypes = event ? ticketTypesOf(event).map(typeDraft) : []
  const [f, setF] = useState({
    titleId: event?.titleId ?? titles[0]._id,
    startsAt: event && !event.comingSoon ? toZonedInput(event.startsAt) : "",
    comingSoon: event?.comingSoon ?? false,
    venue: event?.venue ?? "",
    address: event?.address ?? "",
    ticketTypes: event
      ? allTypes.filter((t) => t.id !== CHILD_TICKET_ID)
      : [
          {
            id: newTypeId(),
            name: "General admission",
            price: "",
            description: "",
            includes: "",
          },
        ],
    childTickets: event?.childTickets ?? false,
    childType: allTypes.find((t) => t.id === CHILD_TICKET_ID) ?? {
      id: CHILD_TICKET_ID,
      name: CHILD_TICKET_NAME,
      price: "",
      description: "",
      includes: "",
    },
    capacity: event ? String(event.capacity) : "",
    note: event?.note ?? "",
    categories: cleanCategories(event?.categories) ?? [],
    menu: event?.menu.length
      ? event.menu.map((c): CourseDraft => ({
          course: c.course,
          dish: c.dish,
          image: { id: c.imageId, url: c.imageUrl },
          recipeId: c.recipeId,
        }))
      : COURSES,
    published: event?.published ?? false,
    runtime: event?.runtimeMinutes ? String(event.runtimeMinutes) : "",
    ageGuidance: event?.ageGuidance ?? "",
    accessibility: event?.accessibility ?? "",
    nonAlcoholic: event?.nonAlcoholic ?? "",
    sellingFast: event?.sellingFast ?? false,
    greatForKids: event?.greatForKids ?? false,
  })
  const [shareImage, setShareImage] = useState<Uploaded>({
    id: event?.shareImageId,
    url: event?.shareImageUrl ?? null,
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }))
  const setType = (i: number, patch: Partial<TypeDraft>) =>
    set({ ticketTypes: f.ticketTypes.map((t, n) => (n === i ? { ...t, ...patch } : t)) })
  const setCourse = (i: number, patch: Partial<CourseDraft>) =>
    setF((old) => ({
      ...old,
      menu: old.menu.map((c, n) => (n === i ? { ...c, ...patch } : c)),
    }))

  const upload = async (file: File, done: (image: Uploaded) => void) => {
    setBusy(true)
    setError(null)
    try {
      done(await uploadImage(file))
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const toType = (t: TypeDraft) => ({
    id: t.id,
    name: t.name,
    priceCents: Math.round(Number(t.price) * 100),
    description: t.description,
    includes: t.includes.split("\n"),
  })

  const payload = () => ({
    id: event?._id,
    titleId: f.titleId,
    startsAt: f.comingSoon ? 0 : fromZonedInput(f.startsAt),
    comingSoon: f.comingSoon,
    venue: f.venue,
    address: f.address,
    ticketTypes: [...f.ticketTypes, ...(f.childTickets ? [f.childType] : [])].map(toType),
    capacity: Number(f.capacity),
    note: f.note,
    categories: f.categories,
    menu: f.menu.map((c) => ({
      course: c.course,
      dish: c.dish,
      imageId: c.image.id,
      recipeId: c.recipeId,
    })),
    published: f.published,
    runtimeMinutes: f.runtime ? Number(f.runtime) : undefined,
    ageGuidance: f.ageGuidance,
    accessibility: f.accessibility,
    nonAlcoholic: f.nonAlcoholic,
    childTickets: f.childTickets,
    sellingFast: f.sellingFast,
    greatForKids: f.greatForKids,
    shareImageId: shareImage.id,
  })

  // Saves first so the course exists as typed, then publishes it as a recipe.
  const makeRecipe = async (index: number) => {
    setBusy(true)
    setError(null)
    try {
      const eventId = await save(payload())
      const recipeId = await fromCourse({ eventId, index })
      navigate(`/admin/recipes/${recipeId}`)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <form
      className="max-w-4xl space-y-8"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          await save(payload())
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
      <div className="space-y-6">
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
          <Check checked={f.comingSoon} onChange={(comingSoon) => set({ comingSoon })}>
            Date coming soon. Shows "Coming soon" instead of a date; tickets go on sale once you set
            one.
          </Check>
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
            hint="For the whole experience, across every ticket type. Each person can buy up to 6."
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
      </div>

      <Section
        title="Tickets"
        hint="Name, price and a short description for each option. Bullet points show under Learn more."
      >
        {f.ticketTypes.map((t, i) => (
          <TicketTypeFields
            key={t.id}
            type={t}
            onChange={(patch) => setType(i, patch)}
            onRemove={
              f.ticketTypes.length > 1
                ? () => set({ ticketTypes: f.ticketTypes.filter((_, n) => n !== i) })
                : undefined
            }
          />
        ))}
        <Button
          type="button"
          variant="ghost"
          onClick={() =>
            set({
              ticketTypes: [
                ...f.ticketTypes,
                { id: newTypeId(), name: "", price: "", description: "", includes: "" },
              ],
            })
          }
        >
          <Plus size={16} aria-hidden="true" />
          Add ticket type
        </Button>
        <Check checked={f.childTickets} onChange={(childTickets) => set({ childTickets })}>
          Children's tickets. Off: children need a regular ticket.
        </Check>
        {f.childTickets && (
          <TicketTypeFields
            type={f.childType}
            fixedName
            onChange={(patch) => set({ childType: { ...f.childType, ...patch } })}
          />
        )}
      </Section>

      <Section title="Guest guide" hint="Shown on the experience page. Leave blank to hide.">
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Runtime" hint="Minutes, dinner and movie together. Sets the end time.">
            <Input
              type="number"
              min="1"
              step="1"
              value={f.runtime}
              onChange={(e) => set({ runtime: e.target.value })}
            />
          </Field>
          <Field label="Age guidance" hint="For example: 13+, or All ages">
            <Input
              value={f.ageGuidance}
              onChange={(e) => set({ ageGuidance: e.target.value })}
              maxLength={300}
            />
          </Field>
        </div>
        <Field label="Accessibility" hint="Step-free access, seating, restrooms, captions.">
          <Textarea
            value={f.accessibility}
            onChange={(e) => set({ accessibility: e.target.value })}
            maxLength={1000}
          />
        </Field>
        <Field label="Non-alcoholic options" hint="What's offered instead of alcohol.">
          <Textarea
            value={f.nonAlcoholic}
            onChange={(e) => set({ nonAlcoholic: e.target.value })}
            maxLength={500}
          />
        </Field>
        <Field label="Note" hint="Doors, dress code, anything else.">
          <Textarea value={f.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>
      </Section>

      <Section title="Banners" hint="Shown on the poster. Sold out shows on its own.">
        <Check checked={f.sellingFast} onChange={(sellingFast) => set({ sellingFast })}>
          Selling fast
        </Check>
        <Check checked={f.greatForKids} onChange={(greatForKids) => set({ greatForKids })}>
          Great for kids
        </Check>
        <div className="space-y-1.5">
          <span className="text-sm text-neutral-400">Categories</span>
          <CategoryMultiSelect
            value={f.categories}
            onChange={(categories) => set({ categories })}
          />
          <span className="block text-xs text-neutral-500">
            Guests filter the Experiences page by these.
          </span>
        </div>
      </Section>

      <Section
        title="Menu"
        hint="Add a photo to each course. Make recipe saves the experience and opens a new recipe with the course's name and photo."
      >
        {f.menu.map((c, i) => (
          <div key={i} className="flex gap-4 rounded-2xl border border-white/10 p-4">
            <label className="relative grid size-24 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-lg bg-white/5 text-neutral-500 hover:bg-white/10">
              {c.image.url ? (
                <img src={c.image.url} alt="" className="absolute inset-0 size-full object-cover" />
              ) : (
                <ImageIcon size={24} aria-hidden="true" />
              )}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                aria-label={`Photo for ${c.dish || "course"}`}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) upload(file, (image) => setCourse(i, { image }))
                }}
              />
            </label>
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex gap-3">
                <Input
                  value={c.course}
                  onChange={(e) => setCourse(i, { course: e.target.value })}
                  placeholder="Course"
                  aria-label="Course"
                  className="w-40"
                />
                <Input
                  value={c.dish}
                  onChange={(e) => setCourse(i, { dish: e.target.value })}
                  placeholder="Dish"
                  aria-label="Dish"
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
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {c.image.url && (
                  <button
                    type="button"
                    className="text-neutral-400 hover:text-paper"
                    onClick={() => setCourse(i, { image: { url: null } })}
                  >
                    Remove photo
                  </button>
                )}
                {c.recipeId ? (
                  <Link
                    to={`/admin/recipes/${c.recipeId}`}
                    className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200"
                  >
                    Recipe published
                    <ArrowSquareOut size={14} aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={busy || !c.dish.trim()}
                    className="text-paper underline-offset-4 hover:underline disabled:opacity-40"
                    onClick={() => makeRecipe(i)}
                  >
                    Make recipe
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="ghost"
          onClick={() => set({ menu: [...f.menu, { course: "", dish: "", image: { url: null } }] })}
        >
          <Plus size={16} aria-hidden="true" />
          Add course
        </Button>
      </Section>

      <Section
        title="Share preview"
        hint="The picture shown when the experience link is shared. Without one, the movie poster is used. 1200 × 630 works best."
      >
        <Input
          type="file"
          accept="image/*"
          aria-label="Share preview image"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) upload(file, setShareImage)
          }}
        />
        {shareImage.url && (
          <div className="flex items-end gap-4">
            <img
              src={shareImage.url}
              alt=""
              className="aspect-[1200/630] w-72 rounded-media bg-neutral-900 object-cover"
            />
            <Button type="button" variant="ghost" onClick={() => setShareImage({ url: null })}>
              Remove
            </Button>
          </div>
        )}
      </Section>

      <div className="space-y-6 border-t border-white/10 pt-6">
        <Check checked={f.published} onChange={(published) => set({ published })}>
          Published. Publishing emails everyone with alerts on.
        </Check>
        {error && <Alert>{error}</Alert>}
        <div className="flex gap-3">
          <Button disabled={busy}>Save</Button>
          {event && (
            <Button
              type="button"
              variant="danger"
              onClick={async () => {
                if (!(await ask("Delete this experience?"))) return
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
      </div>
    </form>
  )
}

function TicketTypeFields({
  type,
  fixedName,
  onChange,
  onRemove,
}: {
  type: TypeDraft
  fixedName?: boolean
  onChange: (patch: Partial<TypeDraft>) => void
  onRemove?: () => void
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 p-4">
      <div className="flex gap-3">
        <Input
          value={type.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Name, e.g. VIP"
          aria-label="Ticket type name"
          maxLength={60}
          readOnly={fixedName}
          required
        />
        <Input
          type="number"
          min="0.5"
          step="0.01"
          value={type.price}
          onChange={(e) => onChange({ price: e.target.value })}
          placeholder="Price ($)"
          aria-label={`${type.name || "Ticket type"} price in dollars`}
          className="w-36"
          required
        />
        {onRemove && (
          <button
            type="button"
            className="px-2 text-neutral-500 hover:text-red-300"
            onClick={onRemove}
            aria-label={`Remove ${type.name || "ticket type"}`}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <Input
        value={type.description}
        onChange={(e) => onChange({ description: e.target.value })}
        placeholder="Short description"
        aria-label={`${type.name || "Ticket type"} description`}
        maxLength={200}
      />
      <Textarea
        value={type.includes}
        onChange={(e) => onChange({ includes: e.target.value })}
        placeholder="What's included, one per line"
        aria-label={`What ${type.name || "this ticket"} includes`}
        className="min-h-24"
      />
    </div>
  )
}
