import { useMutation, useQuery } from "convex/react"
import { useMemo, useState } from "react"
import { useParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { EmailCopy } from "../../../convex/emailCopy.ts"
import type { EmailId } from "../../../convex/emailFields.ts"
import {
  alertHtml,
  confirmationHtml,
  encoreHtml,
  findTicketsHtml,
  signInHtml,
  ticketOrderHtml,
  waitlistHtml,
} from "../../../convex/emailTemplate.ts"
import {
  Alert,
  Button,
  Field,
  Heading,
  Input,
  Loading,
  NotFound,
  Textarea,
} from "../../components/ui.tsx"
import { errorText, TODAY } from "../../lib.ts"

type Sections = NonNullable<ReturnType<typeof useQuery<typeof api.emailCopy.get>>>

// One page per email, under Marketing → Emails. Every email reads its wording from the same
// place, so a change here shows up in every email of that kind, and any other open editor
// for it updates too.
export default function EmailTemplate() {
  const id = useParams().id
  const sections = useQuery(api.emailCopy.get)
  if (sections === undefined) return <Loading />
  const section = sections.find((s) => s.id === id)
  if (!section) return <NotFound what="email" />
  const savedText = JSON.stringify(section.fields.map((f) => f.value))
  // Remounts when the saved text changes, so the form always starts from what's saved.
  return <EmailForm key={`${section.id}:${savedText}`} section={section} />
}

function EmailForm({ section }: { section: Sections[number] }) {
  const save = useMutation(api.emailCopy.save)
  const [text, setText] = useState<Record<string, string>>(() =>
    Object.fromEntries(section.fields.map((f) => [f.key, f.value || f.fallback])),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  return (
    <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_330px]">
      <form
        className="max-w-4xl space-y-8"
        onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          setError(null)
          setSaved(false)
          try {
            await save({
              email: section.id,
              text: Object.fromEntries(
                section.fields
                  .map((f) => [f.key, (text[f.key] ?? "").trim()] as const)
                  .filter(([key, value]) => {
                    const field = section.fields.find((f) => f.key === key)
                    return value !== field?.fallback
                  }),
              ),
            })
            setSaved(true)
          } catch (err) {
            setError(errorText(err))
            setBusy(false)
          }
        }}
      >
        <div className="space-y-2">
          <Heading className="text-4xl md:text-5xl">{section.email}</Heading>
          <p className="text-sm text-muted">
            {section.about} Use {"{movie}"} for the movie's name. Clear a field to go back to the
            original text.
          </p>
        </div>
        <div className="space-y-5">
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
        </div>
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
        id={section.id as EmailId}
        name={section.email}
        text={Object.fromEntries(
          section.fields.map((f) => [f.key, text[f.key]?.trim() || f.fallback]),
        )}
      />
    </div>
  )
}

function Preview({ id, name, text }: { id: EmailId; name: string; text: Record<string, string> }) {
  const dinner = useQuery(api.events.upcoming, { after: TODAY })?.[0]
  const movie = dinner?.title?.name ?? "Ratatouille"
  const html = useMemo(() => {
    // Only this email's fields are filled in; the preview only reads those.
    const copy = Object.fromEntries(
      Object.entries(text).map(([key, value]) => [key, value.replaceAll("{movie}", movie)]),
    ) as EmailCopy
    const siteUrl = window.location.origin
    const startsAt = dinner?.startsAt ?? Date.now()
    const date = new Date(startsAt).toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    })
    const clock = new Date(startsAt).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    })
    const when = `${date}, ${clock}`
    const address = dinner?.address ?? "123 Main St, New York, NY"
    const posterUrl = dinner?.title?.posterUrl ?? null
    switch (id) {
      case "confirmation":
        return confirmationHtml({
          copy,
          siteUrl,
          name: movie,
          posterUrl,
          date,
          time: clock,
          address,
          seats: 2,
          guests: ["Jordan Lee", "Sam Rivera"],
          detailsUrl: "#",
          ticketsUrl: "#",
        })
      case "alert":
        return alertHtml({
          copy,
          siteUrl,
          name: movie,
          posterUrl,
          when,
          address,
          price: "From $95",
          ticketsUrl: "#",
        })
      case "reopened":
        return waitlistHtml({
          copy,
          siteUrl,
          name: movie,
          posterUrl,
          when,
          partySize: 2,
          ticketsUrl: "#",
        })
      case "encore":
        return encoreHtml({ copy, siteUrl, name: movie, posterUrl, when, address, ticketsUrl: "#" })
      case "find-tickets":
        return findTicketsHtml({
          copy,
          siteUrl,
          orders: [{ name: movie, when, url: "#" }],
        })
      case "sign-in":
        return signInHtml({ copy, siteUrl, link: "#", minutes: 10 })
      case "team-order":
        return ticketOrderHtml({
          copy,
          siteUrl,
          title: copy.teamSubject,
          guestsUrl: "#",
          rows: [
            ["Experience", movie],
            ["When", when],
            ["Buyer", "Jordan Lee · jordan@example.com"],
            ["Tickets", "2 × General admission"],
            ["Guests", "Jordan Lee, Sam Rivera"],
            ["Ticket total", "$190.00"],
            ["Discount", "−$19.00"],
            ["Amount paid", "$171.00"],
          ],
        })
    }
  }, [id, text, dinner, movie])
  const subject = (
    {
      confirmation: text.confirmSubject,
      alert: text.alertSubject,
      reopened: text.reopenedSubject,
      encore: text.encoreSubject,
      "find-tickets": text.findSubject,
      "sign-in": text.signInSubject,
      "team-order": text.teamSubject,
    } satisfies Record<EmailId, string | undefined>
  )[id]
  const scale = 328 / 600

  return (
    <aside aria-label="Email preview" className="xl:sticky xl:top-26">
      <p className="mb-1 text-sm text-neutral-400">Preview</p>
      <p className="mb-3 truncate text-sm text-paper">
        {(subject ?? "").replaceAll("{movie}", movie)}
      </p>
      <div className="h-[540px] w-[330px] overflow-hidden rounded-xl border border-line bg-black">
        <iframe
          title={`${name} preview`}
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
