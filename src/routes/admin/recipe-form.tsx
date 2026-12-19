import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Doc, Id } from "../../../convex/_generated/dataModel"
import { ask } from "../../components/ask.tsx"
import { Alert, Button, Field, Input, Loading, Select, Textarea } from "../../components/ui.tsx"
import { shrinkImage } from "../../image.ts"
import { errorText, recipeImage } from "../../lib.ts"

const COURSES = ["To start", "Main", "Dessert", "Drink"]

export default function AdminRecipeForm() {
  const id = useParams().id as Id<"recipes"> | undefined
  const [params] = useSearchParams()
  const recipe = useQuery(api.recipes.byId, id ? { id } : "skip")
  const titles = useQuery(api.titles.all)
  const events = useQuery(api.events.all)
  if ((id && recipe === undefined) || titles === undefined || events === undefined)
    return <Loading />
  const fromMovie = params.get("title") as Id<"titles"> | null
  return (
    <Form
      key={id ?? "new"}
      recipe={recipe ?? null}
      titles={titles}
      events={events}
      initialTitleId={recipe?.titleId ?? fromMovie ?? ""}
      backTo={fromMovie ? `/admin/movies/${fromMovie}` : "/admin/recipes"}
    />
  )
}

const lines = (s: string) => s.split("\n")

function Form({
  recipe,
  titles,
  events,
  initialTitleId,
  backTo,
}: {
  recipe: (Doc<"recipes"> & { imageUrl: string | null }) | null
  titles: Doc<"titles">[]
  events: (Doc<"events"> & { title: Doc<"titles"> | null })[]
  initialTitleId: string
  backTo: string
}) {
  const save = useMutation(api.recipes.save)
  const remove = useMutation(api.recipes.remove)
  const uploadUrl = useMutation(api.titles.uploadUrl)
  const navigate = useNavigate()
  const [f, setF] = useState({
    titleId: initialTitleId,
    eventId: recipe?.eventId ?? "",
    name: recipe?.name ?? "",
    summary: recipe?.summary ?? "",
    course: recipe?.course ?? "",
    videoUrl: recipe?.videoUrl ?? "",
    sceneVideoUrl: recipe?.sceneVideoUrl ?? "",
    sourceUrl: recipe?.sourceUrl ?? "",
    ingredients: recipe?.ingredients.join("\n") ?? "",
    steps: recipe?.steps.join("\n") ?? "",
  })
  const [image, setImage] = useState<{ id?: Id<"_storage">; url: string | null }>({
    id: recipe?.imageId,
    url: recipe?.imageUrl ?? null,
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }))
  const back = () => navigate(backTo)
  const shownImage = recipeImage({
    imageUrl: image.url,
    sceneVideoUrl: f.sceneVideoUrl,
    videoUrl: f.videoUrl,
  })

  const upload = async (original: File) => {
    setBusy(true)
    try {
      const file = await shrinkImage(original, 1600)
      const res = await fetch(await uploadUrl(), {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      })
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> }
      setImage({ id: storageId, url: URL.createObjectURL(file) })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="max-w-4xl space-y-6"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          await save({
            id: recipe?._id,
            titleId: (f.titleId || undefined) as Id<"titles"> | undefined,
            eventId: (f.eventId || undefined) as Id<"events"> | undefined,
            name: f.name,
            summary: f.summary,
            course: f.course,
            imageId: image.id,
            videoUrl: f.videoUrl,
            sceneVideoUrl: f.sceneVideoUrl,
            sourceUrl: f.sourceUrl,
            ingredients: lines(f.ingredients),
            steps: lines(f.steps),
          })
          back()
        } catch (err) {
          setError(errorText(err))
          setBusy(false)
        }
      }}
    >
      <h1 className="font-display text-4xl text-paper">{recipe ? "Edit recipe" : "New recipe"}</h1>
      <Field label="Movie or show" hint="Optional">
        <Select value={f.titleId} onChange={(e) => set({ titleId: e.target.value })}>
          <option value="">None (standalone recipe)</option>
          {titles.map((t) => (
            <option key={t._id} value={t._id}>
              {t.name}
              {t.year ? ` (${t.year})` : ""}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Experience" hint="Optional. Links the recipe to the dinner it was served at.">
        <Select
          value={f.eventId}
          onChange={(e) => {
            const event = events.find((ev) => ev._id === e.target.value)
            set({
              eventId: e.target.value,
              ...(event && !f.titleId ? { titleId: event.titleId } : {}),
            })
          }}
        >
          <option value="">None</option>
          {events.map((ev) => (
            <option key={ev._id} value={ev._id}>
              {ev.title?.name ?? "Experience"} ·{" "}
              {ev.comingSoon
                ? "Coming soon"
                : new Date(ev.startsAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Name">
        <Input value={f.name} onChange={(e) => set({ name: e.target.value })} required />
      </Field>
      <Field label="Summary">
        <Input value={f.summary} onChange={(e) => set({ summary: e.target.value })} />
      </Field>
      <Field label="Course">
        <Select value={f.course} onChange={(e) => set({ course: e.target.value })}>
          <option value="">None</option>
          {COURSES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Photo"
        hint="Without a photo, the page uses the scene clip's thumbnail, then the cooking video's."
      >
        <Input
          type="file"
          accept="image/*"
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
      </Field>
      {shownImage && (
        <div className="flex items-end gap-4">
          <img
            src={shownImage}
            alt=""
            className="aspect-video w-64 rounded-media bg-neutral-900 object-cover"
          />
          {image.id && (
            <Button type="button" variant="ghost" onClick={() => setImage({ url: null })}>
              Remove photo
            </Button>
          )}
        </div>
      )}
      <Field label="Video URL" hint="The cooking video. YouTube links are embedded on the page.">
        <Input type="url" value={f.videoUrl} onChange={(e) => set({ videoUrl: e.target.value })} />
      </Field>
      <Field label="Scene clip URL" hint="An official YouTube clip of the scene with the food.">
        <Input
          type="url"
          value={f.sceneVideoUrl}
          onChange={(e) => set({ sceneVideoUrl: e.target.value })}
        />
      </Field>
      <Field label="Source URL">
        <Input
          type="url"
          value={f.sourceUrl}
          onChange={(e) => set({ sourceUrl: e.target.value })}
        />
      </Field>
      <Field label="Ingredients" hint="One per line.">
        <Textarea
          value={f.ingredients}
          onChange={(e) => set({ ingredients: e.target.value })}
          className="min-h-40"
        />
      </Field>
      <Field label="Steps" hint="One per line.">
        <Textarea
          value={f.steps}
          onChange={(e) => set({ steps: e.target.value })}
          className="min-h-48"
        />
      </Field>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-3">
        <Button disabled={busy}>Save</Button>
        <Button type="button" variant="ghost" onClick={back}>
          Cancel
        </Button>
        {recipe && (
          <Button
            type="button"
            variant="danger"
            onClick={async () => {
              if (!(await ask("Delete this recipe?"))) return
              await remove({ id: recipe._id })
              back()
            }}
          >
            Delete
          </Button>
        )}
      </div>
    </form>
  )
}
