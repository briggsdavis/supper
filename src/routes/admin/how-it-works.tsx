import { useMutation, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useEffect, useState } from "react"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { MAX_STEPS, MIN_STEPS } from "../../../convex/howItWorksDefaults.ts"
import { Alert, Button, Field, Heading, Input, Loading, Textarea } from "../../components/ui.tsx"
import { shrinkImage } from "../../image.ts"
import { errorText } from "../../lib.ts"

type Saved = FunctionReturnType<typeof api.howItWorks.get>[number]
type Step = {
  key: number
  title: string
  text: string
  imageId?: Id<"_storage">
  imageUrl?: string
  shownUrl: string | null
  file?: File
}

let nextKey = 0
const toStep = (step: Saved): Step => ({
  key: nextKey++,
  title: step.title,
  text: step.text,
  imageId: step.imageId,
  imageUrl: step.imageId ? undefined : (step.imageUrl ?? undefined),
  shownUrl: step.imageUrl,
})

export default function HowItWorksAdmin() {
  const steps = useQuery(api.howItWorks.get)
  if (steps === undefined) return <Loading />
  return <StepsForm initial={steps} />
}

function StepsForm({ initial }: { initial: Saved[] }) {
  const save = useMutation(api.howItWorks.save)
  const upload = useMutation(api.howItWorks.uploadImage)
  const [steps, setSteps] = useState(() => initial.map(toStep))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const update = (key: number, patch: Partial<Step>) => {
    setSaved(false)
    setSteps((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)))
  }
  const move = (index: number, by: number) => {
    setSaved(false)
    setSteps((all) => {
      const next = [...all]
      ;[next[index], next[index + by]] = [next[index + by], next[index]]
      return next
    })
  }

  async function submit() {
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const uploaded = await Promise.all(
        steps.map(async (step) => {
          if (!step.file) return step
          const small = await shrinkImage(step.file, 1600)
          const response = await fetch(await upload(), {
            method: "POST",
            headers: { "Content-Type": small.type },
            body: small,
          })
          if (!response.ok) throw new Error("Image upload failed")
          const { storageId } = (await response.json()) as {
            storageId: Id<"_storage">
          }
          return {
            ...step,
            imageId: storageId,
            imageUrl: undefined,
            file: undefined,
          }
        }),
      )
      await save({
        steps: uploaded.map(({ title, text, imageId, imageUrl }) => ({
          title,
          text,
          imageId,
          imageUrl,
        })),
      })
      setSteps(uploaded)
      setSaved(true)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="max-w-2xl space-y-8"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="space-y-2">
        <Heading className="text-4xl md:text-5xl">How it works</Heading>
        <p className="text-sm text-muted">
          The steps on the home page, in order. Use {MIN_STEPS} to {MAX_STEPS} steps.
        </p>
      </div>
      {steps.map((step, index) => (
        <StepFields
          key={step.key}
          step={step}
          index={index}
          count={steps.length}
          onChange={(patch) => update(step.key, patch)}
          onMove={(by) => move(index, by)}
          onRemove={() => {
            setSaved(false)
            setSteps((all) => all.filter((s) => s.key !== step.key))
          }}
        />
      ))}
      {steps.length < MAX_STEPS && (
        <button
          type="button"
          className="text-sm text-paper underline underline-offset-4"
          onClick={() =>
            setSteps((all) => [...all, { key: nextKey++, title: "", text: "", shownUrl: null }])
          }
        >
          Add a step
        </button>
      )}
      {error && <Alert>{error}</Alert>}
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
        {saved && (
          <p role="status" className="text-sm text-muted">
            Saved. The home page shows the new steps.
          </p>
        )}
      </div>
    </form>
  )
}

function StepFields({
  step,
  index,
  count,
  onChange,
  onMove,
  onRemove,
}: {
  step: Step
  index: number
  count: number
  onChange: (patch: Partial<Step>) => void
  onMove: (by: number) => void
  onRemove: () => void
}) {
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => {
    if (!step.file) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(step.file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [step.file])
  const image = preview ?? step.shownUrl
  const small = "text-sm text-muted hover:text-paper disabled:opacity-30"

  return (
    <fieldset className="space-y-4 rounded-2xl border border-line p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xl font-semibold text-paper">Step {index + 1}</h3>
        <div className="flex gap-4">
          <button type="button" className={small} disabled={index === 0} onClick={() => onMove(-1)}>
            Move up
          </button>
          <button
            type="button"
            className={small}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            Move down
          </button>
          <button type="button" className={small} disabled={count <= MIN_STEPS} onClick={onRemove}>
            Remove
          </button>
        </div>
      </div>
      <Field label="Title">
        <Input
          value={step.title}
          maxLength={60}
          required
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </Field>
      <Field label="Text">
        <Textarea
          rows={3}
          value={step.text}
          maxLength={400}
          onChange={(e) => onChange({ text: e.target.value })}
        />
      </Field>
      <Field label="Image" hint="Wide photos work best (4:3).">
        <Input
          type="file"
          accept="image/*"
          required={!image}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onChange({ file })
          }}
        />
      </Field>
      {image && (
        <img
          src={image}
          alt={`Step ${index + 1} image preview`}
          className="aspect-4/3 w-64 rounded-xl object-cover"
        />
      )}
    </fieldset>
  )
}
