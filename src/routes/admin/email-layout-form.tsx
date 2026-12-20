import { ArrowLeft, DesktopTower, DeviceMobile, PaintBucket, TextAa } from "@phosphor-icons/react"
import { useMutation } from "convex/react"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { api } from "../../../convex/_generated/api"
import {
  sectionsHtml,
  type Background,
  type Item,
  type Section,
} from "../../../convex/emailDesign.ts"
import { ask } from "../../components/ask.tsx"
import { Alert, Button, Field, Input, Select } from "../../components/ui.tsx"
import { errorText } from "../../lib.ts"
import { useUploadImage } from "../../upload.ts"
import type { Design } from "./email-editor.tsx"
import { EmailFrame, Floating, panel } from "./email-frame.tsx"
import { bakeMissing, PictureMenu } from "./email-gradients.tsx"

type Doc = { name: string; subject: string; background: Background; sections: Section[] }
type Active =
  | { kind: "text" | "img"; id: string }
  | { kind: "btn"; id: string; which: 1 | 2 }
  | { kind: "sec"; id: string }
  | null
type Box = { top: number; left: number; right: number; bottom: number }
type ButtonItem = Extract<Item, { kind: "button" }>
type ImageItem = Extract<Item, { kind: "image" }>

// Grey stand-in for photos not chosen yet, in the editor and previews only.
export const PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#d9d9d9"/><text x="300" y="210" text-anchor="middle" font-family="Arial" font-size="22" fill="#8a8a8a">Click to add a photo</text></svg>`,
)}`

const box = (el: Element | null | undefined): Box | null => {
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { top: r.top, left: r.left, right: r.right, bottom: r.bottom }
}

// An email made from a ready-made layout, edited right in the email: click text to type,
// click a photo for its menu, a button to change its words and link, and the paint icon on a
// section for its colour and background photo.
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
  // doc is the truth. frame is what the email was last drawn from: typing and colours change
  // the drawn email directly, so it's only redrawn when a photo changes.
  const [doc, setDoc] = useState(initial)
  const docRef = useRef(initial)
  const [frame, setFrame] = useState(initial)
  const [savedDoc, setSavedDoc] = useState(initial)
  const dirty = doc !== savedDoc
  const [urls, setUrls] = useState<Record<string, string>>(design.imageUrls)
  const [phone, setPhone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState<Active>(null)
  const activeRef = useRef<Active>(null)
  activeRef.current = active
  const [, setTick] = useState(0)
  const relayout = () => setTick((t) => t + 1)
  const email = useRef<Document | null>(null)
  const addUrl = (id: string, url: string) => setUrls((u) => ({ ...u, [id]: url }))

  const update = (fn: (d: Doc) => Doc, redraw = false) => {
    const next = fn(docRef.current)
    docRef.current = next
    setDoc(next)
    if (redraw) setFrame(next)
  }
  const editItem = (id: string, fn: (l: Item) => Item, redraw = false) =>
    update(
      (d) => ({
        ...d,
        sections: d.sections.map((s) => ({
          ...s,
          layers: s.layers.map((l) => (l.id === id && l.kind !== "gradient" ? fn(l) : l)),
        })),
      }),
      redraw,
    )
  const editSection = (id: string, fn: (s: Section) => Section, redraw = false) =>
    update((d) => ({ ...d, sections: d.sections.map((s) => (s.id === id ? fn(s) : s)) }), redraw)
  const find = (id: string) =>
    docRef.current.sections.flatMap((s) => s.layers).find((l) => l.id === id) as Item | undefined

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && setActive(null)
    window.addEventListener("keydown", close)
    return () => window.removeEventListener("keydown", close)
  }, [])

  // Wires the drawn email up for editing.
  function ready(d: Document) {
    email.current = d
    d.querySelectorAll<HTMLElement>("[data-text]").forEach((el) => {
      const id = el.dataset.text!
      el.contentEditable = "plaintext-only"
      el.addEventListener("focus", () => setActive({ kind: "text", id }))
      el.addEventListener("input", () => {
        const text = el.innerText.replace(/\n$/, "")
        editItem(id, (l) => (l.kind === "text" ? { ...l, text } : l))
        relayout()
      })
    })
    d.querySelectorAll<HTMLElement>("[data-btn]").forEach((el) => {
      const id = el.dataset.btn!
      const which = el.dataset.which === "2" ? 2 : 1
      el.contentEditable = "plaintext-only"
      el.addEventListener("focus", () => setActive({ kind: "btn", id, which }))
      el.addEventListener("keydown", (e) => e.key === "Enter" && e.preventDefault())
      el.addEventListener("input", () => {
        const label = el.innerText.replace(/\n/g, " ")
        editItem(id, (l) =>
          l.kind !== "button"
            ? l
            : which === 2 && l.second
              ? { ...l, second: { ...l.second, label } }
              : { ...l, label },
        )
        relayout()
      })
    })
    d.querySelectorAll<HTMLElement>("[data-img]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault()
        e.stopPropagation()
        setActive({ kind: "img", id: el.dataset.img! })
      })
    })
    // Clicking anywhere else in the email closes what's open.
    d.addEventListener("mousedown", (e) => {
      const t = e.target as Element
      if (!t.closest("[contenteditable],[data-img]")) setActive(null)
    })
    // Keeps the chosen photo marked after a redraw.
    const a = activeRef.current
    if (a?.kind === "img") d.querySelector(`[data-img="${a.id}"]`)?.classList.add("ss-picked")
    relayout()
  }

  useEffect(() => {
    const d = email.current
    if (!d) return
    d.querySelectorAll(".ss-picked").forEach((el) => el.classList.remove("ss-picked"))
    if (active?.kind === "img")
      d.querySelector(`[data-img="${active.id}"]`)?.classList.add("ss-picked")
  }, [active])

  // Colour changes go straight into the drawn email as well as the saved design.
  const paint = (selector: string, fn: (el: HTMLElement) => void) =>
    email.current?.querySelectorAll<HTMLElement>(selector).forEach(fn)

  async function persist(layout?: null) {
    setBusy(true)
    setError(null)
    try {
      const sections = await bakeMissing(docRef.current.sections, urls, upload, addUrl)
      const next = { ...docRef.current, sections }
      await save({ id: design._id, ...next, ...(layout === null && { layout: null }) })
      docRef.current = next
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
        subject: frame.subject,
        background: frame.background,
        sections: frame.sections,
        imageUrl: (id) => (id ? (urls[id] ?? null) : null),
        // Shown as typed, so {movie} stays editable.
        movie: "{movie}",
        link: "#",
        siteUrl: window.location.origin,
        placeholder: PLACEHOLDER,
        edit: true,
      }),
    [frame, urls],
  )
  const width = phone ? 375 : 600
  const pics = { urls, upload, addUrl, onError: setError }
  const d = email.current
  const activeEl =
    active && d
      ? d.querySelector(
          active.kind === "text"
            ? `[data-text="${active.id}"]`
            : active.kind === "img"
              ? `[data-img="${active.id}"]`
              : active.kind === "btn"
                ? `[data-btn="${active.id}"][data-which="${active.which}"]`
                : `[data-sec="${active.id}"]`,
        )
      : null
  const activeBox = box(activeEl)
  const item = active && active.kind !== "sec" ? find(active.id) : undefined
  const section = active?.kind === "sec" ? doc.sections.find((s) => s.id === active.id) : undefined
  // Panels open to the left when they'd run off the right of the email.
  const panelX = (left: number, w = 264) => Math.max(0, Math.min(left, width - w))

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
              onChange={(e) => {
                const name = e.target.value
                update((d) => ({ ...d, name }))
              }}
            />
          </Field>
          <Field label="Subject line">
            <Input
              value={doc.subject}
              maxLength={200}
              placeholder="Use {movie} for the movie's name"
              onChange={(e) => {
                const subject = e.target.value
                update((d) => ({ ...d, subject }))
              }}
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
              onClick={() => {
                setPhone(v.set)
                setActive(null)
              }}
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
                "Open this email in the builder? You'll be able to move, add and remove anything, and it won't go back to this editor.",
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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] px-4 py-2.5 text-sm text-muted">
        <p>
          Click any text to type. Click a photo or button for its options, and{" "}
          <PaintBucket size={14} aria-hidden="true" className="inline align-[-2px]" /> on a section
          for its colour and photo.
        </p>
        <label className="flex items-center gap-2 text-neutral-300">
          Email background
          <Swatch
            label="Email background colour"
            value={doc.background.color}
            onChange={(color) => {
              update((d) => ({ ...d, background: { ...d.background, color } }))
              const body = email.current?.body
              if (!body) return
              body.style.background = color
              const outer = body.querySelector<HTMLElement>("table")
              if (outer) {
                outer.style.backgroundColor = color
                outer.setAttribute("bgcolor", color)
              }
            }}
          />
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg bg-neutral-900/60 py-8">
        <EmailFrame html={html} width={width} onReady={ready} onLayout={relayout}>
          {/* A paint icon at each section's top right. */}
          {d &&
            doc.sections
              .filter((s) => !s.hidden)
              .map((s) => {
                const b = box(d.querySelector(`[data-sec="${s.id}"]`))
                if (!b) return null
                const open = active?.kind === "sec" && active.id === s.id
                return (
                  <Floating key={s.id} x={b.right - 40} y={b.top + 8}>
                    <button
                      type="button"
                      aria-label={`${s.name}: colour and photo`}
                      title={`${s.name}: colour and photo`}
                      aria-pressed={open}
                      onClick={() => setActive(open ? null : { kind: "sec", id: s.id })}
                      className="grid size-8 place-items-center rounded-full border border-white/25 bg-neutral-950/80 text-paper shadow-lg backdrop-blur transition-transform hover:scale-110 aria-pressed:border-[#338ced] aria-pressed:bg-[#338ced]"
                    >
                      <PaintBucket size={15} aria-hidden="true" />
                    </button>
                  </Floating>
                )
              })}

          {section && activeBox && (
            <Floating x={panelX(activeBox.right - 264)} y={activeBox.top + 48}>
              <div className={`${panel} w-66 space-y-1`}>
                <PanelTitle>{section.name}</PanelTitle>
                <ColorRow
                  label="Background colour"
                  value={section.color || "#ffffff"}
                  onChange={(color) => {
                    editSection(section.id, (s) => ({ ...s, color }))
                    paint(`[data-sec="${section.id}"]`, (el) => {
                      el.style.backgroundColor = color
                      el.setAttribute("bgcolor", color)
                    })
                  }}
                />
                <div className="mx-2 border-t border-white/[0.08]" />
                <PictureMenu
                  picture={section}
                  ratio={undefined}
                  {...pics}
                  onChange={(p) => editSection(section.id, () => p, true)}
                  onRemove={() =>
                    editSection(
                      section.id,
                      (s) => ({
                        ...s,
                        imageId: undefined,
                        bakedId: undefined,
                        gradients: undefined,
                      }),
                      true,
                    )
                  }
                />
              </div>
            </Floating>
          )}

          {/* Text: a colour swatch beside it while typing. */}
          {item?.kind === "text" && activeBox && (
            <Floating x={Math.min(activeBox.right + 8, width - 44)} y={activeBox.top - 2}>
              <div className={`${panel} flex items-center gap-1 p-1`}>
                <TextAa size={15} aria-hidden="true" className="ml-1 text-neutral-400" />
                <Swatch
                  label="Text colour"
                  value={item.color}
                  onChange={(color) => {
                    editItem(item.id, (l) => ({ ...l, color }))
                    paint(`[data-text="${item.id}"]`, (el) => (el.style.color = color))
                  }}
                />
              </div>
            </Floating>
          )}

          {item?.kind === "button" && active?.kind === "btn" && activeBox && (
            <Floating x={panelX(activeBox.left)} y={activeBox.bottom + 10}>
              <ButtonPanel
                item={item}
                which={active.which}
                onChange={(next) => {
                  editItem(item.id, () => next)
                  paint(`[data-btn="${item.id}"]`, (el) => {
                    el.style.background = next.fill ?? "#f4efe6"
                    el.style.color = next.ink ?? "#0a0a0a"
                  })
                }}
              />
            </Floating>
          )}

          {item?.kind === "image" && activeBox && (
            <Floating x={panelX(activeBox.right - 264)} y={activeBox.top + 10}>
              <ImagePanel
                item={item}
                pics={pics}
                onChange={(next, redraw) => editItem(item.id, () => next, redraw)}
              />
            </Floating>
          )}
        </EmailFrame>
      </div>
    </div>
  )
}

// A colour well that looks like a small round swatch.
export function Swatch({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <span
      className="relative inline-block size-7 shrink-0 overflow-hidden rounded-full border border-white/30"
      style={{ backgroundColor: value }}
    >
      <input
        type="color"
        aria-label={label}
        title={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </span>
  )
}

function ColorRow(p: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-sm text-paper hover:bg-white/[0.06]">
      {p.label}
      <Swatch label={p.label} value={p.value} onChange={p.onChange} />
    </label>
  )
}

function PanelTitle({ children }: { children: ReactNode }) {
  return <p className="px-2.5 pt-1 pb-1.5 text-xs font-medium text-neutral-400">{children}</p>
}

// A button's link and colours. Its words are typed on the button itself.
function ButtonPanel({
  item: l,
  which,
  onChange,
}: {
  item: ButtonItem
  which: 1 | 2
  onChange: (l: ButtonItem) => void
}) {
  const href = which === 2 && l.second ? l.second.href : l.href
  const setHref = (h: string) =>
    onChange(
      which === 2 && l.second ? { ...l, second: { ...l.second, href: h } } : { ...l, href: h },
    )
  return (
    <div className={`${panel} w-66 space-y-2`}>
      <PanelTitle>Type on the button to change its words</PanelTitle>
      <div className="space-y-2 px-2.5">
        <Field label="Goes to">
          <Select
            value={href ? "url" : "role"}
            onChange={(e) => setHref(e.target.value === "url" ? "https://" : "")}
          >
            <option value="role">This email's link (from its role)</option>
            <option value="url">A web address</option>
          </Select>
        </Field>
        {href && (
          <Field label="Web address">
            <Input type="url" value={href} onChange={(e) => setHref(e.target.value)} />
          </Field>
        )}
      </div>
      <div className="mx-2 border-t border-white/[0.08]" />
      <ColorRow
        label={l.second ? "Buttons' colour" : "Button colour"}
        value={l.fill ?? "#f4efe6"}
        onChange={(fill) => onChange({ ...l, fill })}
      />
      <ColorRow
        label="Words' colour"
        value={l.ink ?? "#0a0a0a"}
        onChange={(ink) => onChange({ ...l, ink })}
      />
    </div>
  )
}

type Pics = {
  urls: Record<string, string>
  upload: ReturnType<typeof useUploadImage>
  addUrl: (id: string, url: string) => void
  onError: (message: string) => void
}

function ImagePanel({
  item: l,
  pics,
  onChange,
}: {
  item: ImageItem
  pics: Pics
  onChange: (l: ImageItem, redraw: boolean) => void
}) {
  return (
    <div className={`${panel} w-66 space-y-1`}>
      <PictureMenu
        picture={l}
        ratio={l.ratio || undefined}
        {...pics}
        onChange={(p) => onChange(p, true)}
      />
      <div className="mx-2 border-t border-white/[0.08]" />
      <div className="px-2.5 pt-1 pb-1.5">
        <Field label="Link when clicked (optional)">
          <Input
            type="url"
            placeholder="https://"
            value={l.href}
            onChange={(e) => onChange({ ...l, href: e.target.value }, false)}
          />
        </Field>
      </div>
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
