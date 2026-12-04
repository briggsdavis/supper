import { useMutation, useQuery } from "convex/react"
import { useMemo, useState } from "react"
import { api } from "../../../convex/_generated/api"
import type { EmailCopy } from "../../../convex/emailCopy.ts"
import { confirmationHtml } from "../../../convex/emailTemplate.ts"
import { Alert, Button, Field, Heading, Input, Loading, Textarea } from "../../components/ui.tsx"
import { errorText, TODAY } from "../../lib.ts"

export default function EmailText() {
  const sections = useQuery(api.emailCopy.get)
  if (sections === undefined) return <Loading />
  return <EmailTextForm sections={sections} />
}

function EmailTextForm({
  sections,
}: {
  sections: NonNullable<ReturnType<typeof useQuery<typeof api.emailCopy.get>>>
}) {
  const save = useMutation(api.emailCopy.save)
  const [text, setText] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      sections.flatMap((s) => s.fields.map((f) => [f.key, f.value || f.fallback])),
    ),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  return (
    <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_330px]">
      <form
        className="max-w-2xl space-y-10"
        onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          setError(null)
          setSaved(false)
          try {
            const fallbacks = Object.fromEntries(
              sections.flatMap((s) => s.fields.map((f) => [f.key, f.fallback])),
            )
            await save({
              text: Object.fromEntries(
                Object.entries(text).filter(([key, value]) => value.trim() !== fallbacks[key]),
              ),
            })
            setSaved(true)
          } catch (err) {
            setError(errorText(err))
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className="space-y-2">
          <Heading className="text-4xl md:text-5xl">Email text</Heading>
          <p className="text-sm text-muted">
            Change the wording of the emails guests get. Use {"{movie}"} for the movie's name. Clear
            a field to go back to the original text.
          </p>
        </div>
        {sections.map((section) => (
          <fieldset key={section.email} className="space-y-5">
            <legend className="mb-4 text-xl font-semibold text-paper">{section.email}</legend>
            {section.fields.map((f) => {
              const props = {
                value: text[f.key] ?? "",
                placeholder: f.fallback,
                maxLength: 1000,
                onChange: (e: { target: { value: string } }) => {
                  setSaved(false)
                  setText({ ...text, [f.key]: e.target.value })
                },
              }
              return (
                <Field key={f.key} label={f.label}>
                  {f.long ? <Textarea rows={3} {...props} /> : <Input {...props} />}
                </Field>
              )
            })}
          </fieldset>
        ))}
        {error && <Alert>{error}</Alert>}
        <div className="flex items-center gap-4">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
          {saved && (
            <p role="status" className="text-sm text-muted">
              Saved. New emails will use this text.
            </p>
          )}
        </div>
      </form>
      <Preview
        text={Object.fromEntries(
          sections.flatMap((s) => s.fields.map((f) => [f.key, text[f.key]?.trim() || f.fallback])),
        )}
      />
    </div>
  )
}

function Preview({ text }: { text: Record<string, string> }) {
  const dinner = useQuery(api.events.upcoming, { after: TODAY })?.[0]
  const movie = dinner?.title?.name ?? "Ratatouille"
  const html = useMemo(() => {
    const copy = Object.fromEntries(
      Object.entries(text).map(([key, value]) => [key, value.replaceAll("{movie}", movie)]),
    ) as EmailCopy
    const startsAt = dinner?.startsAt ?? Date.now()
    return confirmationHtml({
      copy,
      siteUrl: window.location.origin,
      name: movie,
      posterUrl: dinner?.title?.posterUrl ?? null,
      date: new Date(startsAt).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
      time: new Date(startsAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      address: dinner?.address ?? "123 Main St, New York, NY",
      seats: 2,
      guests: ["Jordan Lee", "Sam Rivera"],
      detailsUrl: "#",
    })
  }, [text, dinner, movie])
  const scale = 328 / 600

  return (
    <aside aria-label="Email preview" className="xl:sticky xl:top-26">
      <p className="mb-1 text-sm text-neutral-400">Preview</p>
      <p className="mb-3 truncate text-sm text-paper">{copyLine(text.confirmSubject, movie)}</p>
      <div className="h-[540px] w-[330px] overflow-hidden rounded-xl border border-line bg-black">
        <iframe
          title="Ticket confirmation email preview"
          srcDoc={html}
          sandbox=""
          tabIndex={-1}
          className="pointer-events-none origin-top-left border-0"
          style={{ width: 600, height: 538 / scale, transform: `scale(${scale})` }}
        />
      </div>
    </aside>
  )
}

const copyLine = (value: string | undefined, movie: string) =>
  (value ?? "").replaceAll("{movie}", movie)
