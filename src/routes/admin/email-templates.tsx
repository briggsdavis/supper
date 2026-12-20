import { ArrowLeft } from "@phosphor-icons/react"
import { useMutation, useQuery } from "convex/react"
import { useMemo, useRef, useState } from "react"
import { Link, useParams } from "react-router"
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
import { Alert, Button, Field, Heading, Input, Loading, NotFound } from "../../components/ui.tsx"
import { errorText, TODAY } from "../../lib.ts"
import { EmailFrame } from "./email-frame.tsx"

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

type Dinner = NonNullable<ReturnType<typeof useQuery<typeof api.events.upcoming>>>[number]

// Each field's place in the drawn email, found again once it's drawn.
const marker = (i: number) => `\uE000${i}\uE001`
const MARKER = /\uE000(\d+)\uE001/

// The built-in email, edited right in it: click any of its wording to change it.
function EmailForm({ section }: { section: Sections[number] }) {
  const save = useMutation(api.emailCopy.save)
  const dinner = useQuery(api.events.upcoming, { after: TODAY })?.[0]
  const [text, setText] = useState<Record<string, string>>(() =>
    Object.fromEntries(section.fields.map((f) => [f.key, f.value || f.fallback])),
  )
  const textRef = useRef(text)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const subject = section.fields.find((f) => f.key.endsWith("Subject"))
  const set = (key: string, value: string) => {
    textRef.current = { ...textRef.current, [key]: value }
    setText(textRef.current)
    setSaved(false)
  }

  // Drawn once with a marker for each field, then the markers become editable text.
  const html = useMemo(
    () =>
      emailHtml(
        section.id as EmailId,
        Object.fromEntries(section.fields.map((f, i) => [f.key, marker(i)])) as EmailCopy,
        dinner,
      ),
    [section, dinner],
  )

  function ready(doc: Document) {
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
    const found: Text[] = []
    while (walker.nextNode())
      if (MARKER.test(walker.currentNode.nodeValue ?? "")) found.push(walker.currentNode as Text)
    for (const node of found) {
      let rest: Text = node
      let m: RegExpExecArray | null
      while ((m = MARKER.exec(rest.nodeValue ?? ""))) {
        const field = section.fields[Number(m[1])]
        const after = rest.splitText(m.index)
        rest = after.splitText(m[0].length)
        const span = doc.createElement("span")
        span.dataset.field = field.key
        span.contentEditable = "plaintext-only"
        span.textContent = textRef.current[field.key] ?? ""
        span.title = field.label
        span.addEventListener("input", () => set(field.key, span.innerText.replace(/\n$/, "")))
        // An emptied field goes back to the original wording.
        span.addEventListener("blur", () => {
          if (!span.innerText.trim()) {
            span.textContent = field.fallback
            set(field.key, field.fallback)
          }
        })
        after.replaceWith(span)
      }
    }
  }

  return (
    <div className="space-y-6">
      <Link
        to="/admin/email-builder"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-paper"
      >
        <ArrowLeft size={14} aria-hidden="true" /> Email builder
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <Heading className="text-4xl md:text-5xl">{section.email}</Heading>
          <p className="text-sm text-muted">
            {section.about} Click any of the wording in the email to change it. Use {"{movie}"} for
            the movie's name; empty a line to go back to the original.
          </p>
        </div>
        <div className="flex items-center gap-4">
          {saved && (
            <p role="status" className="text-sm text-muted">
              Saved. New emails will use this text.
            </p>
          )}
          <Button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setError(null)
              setSaved(false)
              try {
                await save({
                  email: section.id,
                  text: Object.fromEntries(
                    section.fields
                      .map((f) => [f, (textRef.current[f.key] ?? "").trim()] as const)
                      .filter(([f, value]) => value && value !== f.fallback)
                      .map(([f, value]) => [f.key, value]),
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
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
      {subject && (
        <Field label="Subject line">
          <Input
            value={text[subject.key] ?? ""}
            placeholder={subject.fallback}
            maxLength={1000}
            onChange={(e) => set(subject.key, e.target.value)}
          />
        </Field>
      )}
      {error && <Alert>{error}</Alert>}
      <div className="overflow-x-auto rounded-lg bg-neutral-900/60 py-8">
        <EmailFrame html={html} width={600} onReady={ready} />
      </div>
    </div>
  )
}

// The built-in email with sample details: the next dinner, or made-up ones.
function emailHtml(id: EmailId, copy: EmailCopy, dinner: Dinner | undefined) {
  const movie = dinner?.title?.name ?? "Ratatouille"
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
}
