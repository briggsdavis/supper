import { ArrowLeft, CaretDown, DesktopTower, DeviceMobile } from "@phosphor-icons/react"
import { useMutation } from "convex/react"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { api } from "../../../convex/_generated/api"
import {
  columnItems,
  columnsOf,
  sectionsHtml,
  type Background,
  type Item,
  type Section,
} from "../../../convex/emailDesign.ts"
import { ask } from "../../components/ask.tsx"
import { Alert, Button, Field, Input, Textarea } from "../../components/ui.tsx"
import { errorText } from "../../lib.ts"
import { useUploadImage } from "../../upload.ts"
import { ButtonFields, ColorField } from "./email-controls.tsx"
import type { Design } from "./email-editor.tsx"
import { bakeMissing, PictureControls } from "./email-gradients.tsx"

type Doc = { name: string; subject: string; background: Background; sections: Section[] }

// Grey stand-in for photos not chosen yet, in the preview only.
export const PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#d9d9d9"/><text x="300" y="210" text-anchor="middle" font-family="Arial" font-size="22" fill="#8a8a8a">Photo</text></svg>`,
)}`

// An email made from a ready-made layout: every part of it as a form, grouped by section,
// with the email beside it. The layout itself stays put; "Open in builder" unlocks it.
export default function LayoutForm({ design }: { design: Design }) {
  const save = useMutation(api.emailDesigns.save)
  const upload = useUploadImage()
  const initial = useMemo<Doc>(
    () => ({
      name: design.name,
      subject: design.subject,
      background: design.background,
      sections: design.sections,
    }),
    [design],
  )
  const [doc, setDoc] = useState(initial)
  const [savedDoc, setSavedDoc] = useState(initial)
  const dirty = doc !== savedDoc
  const [urls, setUrls] = useState<Record<string, string>>(design.imageUrls)
  const [phone, setPhone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(design.sections[0]?.id ?? null)
  const addUrl = (id: string, url: string) => setUrls((u) => ({ ...u, [id]: url }))
  const pics = { urls, upload, addUrl, onError: setError }

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const editSection = (id: string, fn: (s: Section) => Section) =>
    setDoc((d) => ({ ...d, sections: d.sections.map((s) => (s.id === id ? fn(s) : s)) }))
  const editItem = (sectionId: string, item: Item) =>
    editSection(sectionId, (s) => ({
      ...s,
      layers: s.layers.map((l) => (l.id === item.id ? item : l)),
    }))

  async function persist(layout?: null) {
    setBusy(true)
    setError(null)
    try {
      const sections = await bakeMissing(doc.sections, urls, upload, addUrl)
      const next = { ...doc, sections }
      await save({ id: design._id, ...next, ...(layout === null && { layout: null }) })
      setDoc(next)
      setSavedDoc(next)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const html = useMemo(
    () =>
      sectionsHtml({
        subject: doc.subject,
        background: doc.background,
        sections: doc.sections,
        imageUrl: (id) => (id ? (urls[id] ?? null) : null),
        movie: "Ratatouille",
        link: "#",
        siteUrl: window.location.origin,
        placeholder: PLACEHOLDER,
      }),
    [doc, urls],
  )
  const width = phone ? 375 : 600

  return (
    <div className="space-y-4">
      <Link
        to="/admin/email-builder"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-paper"
      >
        <ArrowLeft size={14} aria-hidden="true" /> Email builder
      </Link>

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
          <Field label="Email name">
            <Input
              value={doc.name}
              maxLength={120}
              onChange={(e) => setDoc((d) => ({ ...d, name: e.target.value }))}
            />
          </Field>
          <Field label="Subject line">
            <Input
              value={doc.subject}
              maxLength={200}
              placeholder="Use {movie} for the movie's name"
              onChange={(e) => setDoc((d) => ({ ...d, subject: e.target.value }))}
            />
          </Field>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-white/[0.08] p-1">
          {[
            { label: "Desktop view", on: !phone, set: false, icon: DesktopTower },
            { label: "Phone view", on: phone, set: true, icon: DeviceMobile },
          ].map((v) => (
            <button
              key={v.label}
              type="button"
              aria-label={v.label}
              title={v.label}
              aria-pressed={v.on}
              onClick={() => setPhone(v.set)}
              className="grid size-8 place-items-center rounded-full text-muted aria-pressed:bg-paper aria-pressed:text-neutral-950"
            >
              <v.icon size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={async () => {
            if (
              !(await ask(
                "Open this email in the builder? You'll be able to move, add and remove anything, and it won't go back to this form.",
                "Open in builder",
              ))
            )
              return
            await persist(null)
          }}
        >
          Open in builder
        </Button>
        <Button type="button" disabled={busy || !dirty} onClick={() => void persist()}>
          {busy ? "Saving…" : dirty ? "Save" : "Saved"}
        </Button>
      </div>
      {error && <Alert>{error}</Alert>}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="space-y-3">
          <Card
            title="Email background"
            swatch={doc.background.color}
            open={open === "email"}
            onToggle={() => setOpen((o) => (o === "email" ? null : "email"))}
          >
            <ColorField
              label="Colour"
              value={doc.background.color}
              onChange={(color) =>
                setDoc((d) => ({ ...d, background: { ...d.background, color } }))
              }
            />
            <p className="text-xs text-neutral-500">
              Around the sections and behind the Scenes &amp; Supper footer.
            </p>
          </Card>
          {doc.sections.map((s) => (
            <Card
              key={s.id}
              title={s.name}
              swatch={s.color || doc.background.color}
              open={open === s.id}
              onToggle={() => setOpen((o) => (o === s.id ? null : s.id))}
            >
              <SectionFields
                section={s}
                pics={pics}
                onSection={(next) => editSection(s.id, () => next)}
                onItem={(item) => editItem(s.id, item)}
              />
            </Card>
          ))}
        </div>

        <div className="rounded-lg border border-white/[0.08] bg-neutral-900/60 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          <Preview html={html} width={width} />
        </div>
      </div>
    </div>
  )
}

function Card(p: {
  title: string
  swatch: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section className="rounded-lg border border-white/[0.08]">
      <h2>
        <button
          type="button"
          aria-expanded={p.open}
          onClick={p.onToggle}
          className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold tracking-normal text-paper normal-case hover:bg-white/[0.03]"
        >
          <span
            aria-hidden="true"
            className="size-4 shrink-0 rounded-full border border-white/30"
            style={{ backgroundColor: p.swatch }}
          />
          <span className="min-w-0 flex-1 truncate">{p.title}</span>
          <CaretDown
            size={14}
            aria-hidden="true"
            className={`shrink-0 text-muted transition-transform duration-200 ${p.open ? "rotate-180" : ""}`}
          />
        </button>
      </h2>
      {p.open && <div className="space-y-4 border-t border-white/[0.08] p-4">{p.children}</div>}
    </section>
  )
}

type Pics = {
  urls: Record<string, string>
  upload: ReturnType<typeof useUploadImage>
  addUrl: (id: string, url: string) => void
  onError: (message: string) => void
}

const group = "space-y-3 rounded-md bg-white/[0.02] p-3"
const groupTitle = "text-xs font-medium text-neutral-400"

function SectionFields({
  section: s,
  pics,
  onSection,
  onItem,
}: {
  section: Section
  pics: Pics
  onSection: (s: Section) => void
  onItem: (l: Item) => void
}) {
  const texts = s.layers.filter((l) => l.kind === "text")
  const textColor = texts[0]?.color ?? "#111111"
  const n = columnsOf(s)
  const cols = columnItems({
    ...s,
    layers: s.layers.map((l) => ({ ...l, hidden: false })),
  })
  return (
    <>
      <div className={group}>
        <p className={groupTitle}>Colours</p>
        <ColorField
          label="Background"
          value={s.color || "#ffffff"}
          onChange={(color) => onSection({ ...s, color })}
        />
        {texts.length > 0 && (
          <ColorField
            label="Text"
            value={textColor}
            onChange={(color) =>
              onSection({
                ...s,
                layers: s.layers.map((l) => (l.kind === "text" ? { ...l, color } : l)),
              })
            }
          />
        )}
      </div>
      <div className={group}>
        <p className={groupTitle}>Background photo (optional)</p>
        <PictureControls
          label="Photo"
          picture={s}
          ratio={undefined}
          {...pics}
          onChange={onSection}
          onRemove={() =>
            onSection({ ...s, imageId: undefined, bakedId: undefined, gradients: undefined })
          }
        />
      </div>
      {cols.map((list, ci) => (
        <div key={ci} className="space-y-4">
          {n > 1 && (
            <p className="border-b border-white/[0.06] pb-1.5 text-xs font-medium text-neutral-400">
              {ci === 0 ? "Left column" : ci === n - 1 ? "Right column" : "Middle column"}
            </p>
          )}
          {list.map((l) => (
            <ItemFields key={l.id} item={l} pics={pics} onChange={onItem} />
          ))}
        </div>
      ))}
    </>
  )
}

function ItemFields({
  item: l,
  pics,
  onChange,
}: {
  item: Item
  pics: Pics
  onChange: (l: Item) => void
}) {
  if (l.kind === "text") {
    const long = l.font === "body" || l.text.length > 60
    return (
      <Field
        label={l.name}
        hint={l.text.includes("{movie}") ? "{movie} becomes the movie's name" : undefined}
      >
        {long ? (
          <Textarea
            rows={3}
            value={l.text}
            maxLength={5000}
            onChange={(e) => onChange({ ...l, text: e.target.value })}
          />
        ) : (
          <Input
            value={l.text}
            maxLength={300}
            onChange={(e) => onChange({ ...l, text: e.target.value })}
          />
        )}
      </Field>
    )
  }
  if (l.kind === "image")
    return (
      <div className="space-y-1.5">
        <p className="text-sm text-neutral-300">{l.name}</p>
        <PictureControls
          label="Choose a photo"
          picture={l}
          ratio={l.ratio || undefined}
          {...pics}
          onChange={onChange}
        />
        <Field label="Link (optional)">
          <Input
            type="url"
            placeholder="https://"
            value={l.href}
            onChange={(e) => onChange({ ...l, href: e.target.value })}
          />
        </Field>
      </div>
    )
  return (
    <div className={group}>
      <p className={groupTitle}>{l.name}</p>
      <ButtonFields
        label={l.label}
        href={l.href}
        onChange={(label, href) => onChange({ ...l, label, href })}
      />
      {l.second && (
        <ButtonFields
          title="Second button"
          label={l.second.label}
          href={l.second.href}
          onChange={(label, href) => onChange({ ...l, second: { label, href } })}
        />
      )}
      <ColorField
        label="Button colour"
        value={l.fill ?? "#f4efe6"}
        onChange={(fill) => onChange({ ...l, fill })}
      />
      <ColorField
        label="Button text colour"
        value={l.ink ?? "#0a0a0a"}
        onChange={(ink) => onChange({ ...l, ink })}
      />
    </div>
  )
}

// The email as it will be sent, at the chosen view's width and as tall as it is. With fit,
// it shrinks to the width of its box.
export function Preview({ html, width, fit }: { html: string; width: number; fit?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(800)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    if (!fit || !box.current) return
    const el = box.current
    const ro = new ResizeObserver(() => setScale(el.clientWidth / width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [fit, width])
  const measure = () => {
    const body = frame.current?.contentDocument?.documentElement
    if (body) setHeight(body.scrollHeight)
  }
  return (
    <div
      ref={box}
      className="mx-auto overflow-hidden"
      style={fit ? { width: "100%", height: height * scale } : { width, height }}
    >
      <iframe
        ref={frame}
        title="Email preview"
        srcDoc={html}
        // Same origin (no scripts) so the frame's height can be read.
        sandbox="allow-same-origin"
        onLoad={() => {
          measure()
          setTimeout(measure, 400)
        }}
        className="origin-top-left border-0"
        style={{ width, height, transform: scale === 1 ? undefined : `scale(${scale})` }}
      />
    </div>
  )
}
