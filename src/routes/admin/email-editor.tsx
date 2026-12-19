import {
  ArrowArcLeft,
  ArrowArcRight,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  CursorClick,
  DesktopTower,
  DeviceMobile,
  DotsSixVertical,
  Image as ImageIcon,
  Rows,
  TextT,
  Trash,
  type Icon,
} from "@phosphor-icons/react"
import { useMutation, useQuery } from "convex/react"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react"
import { Link, useParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import {
  FONT_NAMES,
  itemsOf,
  sectionsHtml,
  type Background,
  type Item,
  type ItemKind,
  type Section,
} from "../../../convex/emailDesign.ts"
import { ask } from "../../components/ask.tsx"
import {
  Alert,
  Button,
  Field,
  Input,
  Loading,
  NotFound,
  Select,
  Textarea,
} from "../../components/ui.tsx"
import { errorText } from "../../lib.ts"
import { useUploadImage } from "../../upload.ts"

type Design = NonNullable<ReturnType<typeof useQuery<typeof api.emailDesigns.get>>>
type Doc = { name: string; subject: string; background: Background; sections: Section[] }
type Selection = { section: string; item?: string } | null
type NewKind = ItemKind | "section"
type Target = { section: string | null; at: number }
type ImageItem = Extract<Item, { kind: "image" }>

// The email builder. The email is a stack of sections, each holding text, images and
// buttons top to bottom. Drag blocks in from the bar, drag items and sections to move them.
// What you see matches what's sent (sectionsHtml).
export default function EmailEditor() {
  const id = useParams().id as Id<"emailDesigns">
  const design = useQuery(api.emailDesigns.get, { id })
  if (design === undefined) return <Loading />
  if (design === null) return <NotFound what="email" />
  return <Editor key={design._id} design={design} />
}

const BLOCKS: { kind: NewKind; name: string; icon: Icon; hint: string }[] = [
  { kind: "section", name: "Section", icon: Rows, hint: "A new band of the email" },
  { kind: "text", name: "Text", icon: TextT, hint: "In the emails' fonts" },
  { kind: "image", name: "Image", icon: ImageIcon, hint: "Any size or shape" },
  { kind: "button", name: "Button", icon: CursorClick, hint: "The site's pill button" },
]

const KIND_NAMES: Record<ItemKind, string> = { text: "Text", image: "Image", button: "Button" }

// Image shapes: height as a share of the width.
const RATIOS: { label: string; value: number }[] = [
  { label: "Original", value: 0 },
  { label: "16:9", value: 9 / 16 },
  { label: "3:2", value: 2 / 3 },
  { label: "4:3", value: 3 / 4 },
  { label: "1:1", value: 1 },
  { label: "4:5", value: 5 / 4 },
  { label: "2:3", value: 3 / 2 },
]

// Drag types: a new block from the bar, an item or a section already in the email.
const NEW_TYPE = "application/x-email-new-"
const ITEM_TYPE = "application/x-email-item"
const SECTION_TYPE = "application/x-email-section"
const newId = () => crypto.randomUUID()

function newSection(n: number): Section {
  return {
    id: newId(),
    name: `Section ${n}`,
    hidden: false,
    color: "",
    height: 0,
    valign: "top",
    padding: 32,
    layers: [],
  }
}

function newItem(kind: ItemKind): Item {
  const base = { id: newId(), name: KIND_NAMES[kind], hidden: false }
  switch (kind) {
    case "text":
      return {
        ...base,
        kind,
        text: "Your text here",
        font: "body",
        size: 16,
        color: "#f4efe6",
        align: "left",
        space: 16,
      }
    case "image":
      return {
        ...base,
        kind,
        fill: false,
        width: 100,
        ratio: 0,
        bleed: true,
        align: "center",
        href: "",
        space: 16,
      }
    case "button":
      return { ...base, kind, label: "Get tickets", href: "", align: "center", space: 24 }
  }
}

const FONT_CSS: Record<string, CSSProperties> = {
  body: { fontFamily: "'Fira Sans',Arial,sans-serif", fontWeight: 400, lineHeight: 1.6 },
  title: {
    fontFamily: "'Fira Sans',Arial,sans-serif",
    fontWeight: 900,
    lineHeight: 0.95,
    letterSpacing: "-0.03em",
    textTransform: "uppercase",
  },
  italic: { fontFamily: "'Playfair Display',Georgia,serif", fontStyle: "italic", lineHeight: 1.3 },
  label: {
    fontFamily: "'Space Grotesk',Arial,sans-serif",
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    lineHeight: 1.5,
  },
}

// Undo history: each change is a step, except a run of changes to one thing (typing in a
// field, dragging a slider or a resize handle), which joins into one.
function useHistory(initial: Doc) {
  const [state, setState] = useState({ doc: initial, past: [] as Doc[], future: [] as Doc[] })
  const last = useRef<{ key: string; at: number } | null>(null)
  const commit = useCallback((fn: (d: Doc) => Doc, key?: string) => {
    const now = Date.now()
    const join = !!key && last.current?.key === key && now - last.current.at < 1200
    last.current = key ? { key, at: now } : null
    setState((s) => ({
      doc: fn(s.doc),
      past: join ? s.past : [...s.past.slice(-99), s.doc],
      future: [],
    }))
  }, [])
  const undo = useCallback(() => {
    last.current = null
    setState((s) =>
      s.past.length
        ? {
            doc: s.past[s.past.length - 1],
            past: s.past.slice(0, -1),
            future: [s.doc, ...s.future],
          }
        : s,
    )
  }, [])
  const redo = useCallback(() => {
    last.current = null
    setState((s) =>
      s.future.length
        ? { doc: s.future[0], past: [...s.past, s.doc], future: s.future.slice(1) }
        : s,
    )
  }, [])
  return { ...state, commit, undo, redo }
}

const insertAt = <T,>(list: T[], at: number, item: T) => {
  const i = at < 0 || at > list.length ? list.length : at
  return [...list.slice(0, i), item, ...list.slice(i)]
}

const dragKind = (e: DragEvent) => {
  const types = [...e.dataTransfer.types]
  if (types.includes(ITEM_TYPE)) return "item" as const
  if (types.includes(SECTION_TYPE)) return "section-move" as const
  return types.find((t) => t.startsWith(NEW_TYPE))?.slice(NEW_TYPE.length) as NewKind | undefined
}

function Editor({ design }: { design: Design }) {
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
  const { doc, past, future, commit, undo, redo } = useHistory(initial)
  const [savedDoc, setSavedDoc] = useState(initial)
  const dirty = doc !== savedDoc
  const [urls, setUrls] = useState<Record<string, string>>(design.imageUrls)
  const [selected, setSelected] = useState<Selection>(null)
  const [phone, setPhone] = useState(false)
  const [drop, setDrop] = useState<Target | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const canvas = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  // Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z, except while typing (fields keep their own undo).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return
      if ((e.target as HTMLElement).closest("input, textarea, select")) return
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [undo, redo])

  const sections = doc.sections
  const setSections = (fn: (s: Section[]) => Section[], key?: string) =>
    commit((d) => ({ ...d, sections: fn(d.sections) }), key)
  const editSection = (id: string, fn: (s: Section) => Section, key?: string) =>
    setSections((list) => list.map((s) => (s.id === id ? fn(s) : s)), key)
  const editItem = (sectionId: string, item: Item, key?: string) =>
    editSection(
      sectionId,
      (s) => ({ ...s, layers: s.layers.map((l) => (l.id === item.id ? item : l)) }),
      key,
    )

  const section = sections.find((s) => s.id === selected?.section) ?? null
  const item = (section && itemsOf(section).find((l) => l.id === selected?.item)) ?? null

  // Adds a block. A section goes where it was dropped, or after the chosen one. An item
  // goes where it was dropped, after the chosen item, or at the end of the chosen (or last)
  // section; a new section is made if there is none.
  function add(kind: NewKind, target?: Target) {
    if (kind === "section") {
      const s = newSection(sections.length + 1)
      const at =
        target && target.section === null
          ? target.at
          : section
            ? sections.indexOf(section) + 1
            : sections.length
      setSections((list) => insertAt(list, at, s))
      setSelected({ section: s.id })
      return
    }
    const l = newItem(kind)
    const into =
      target?.section ?? (target ? null : (section?.id ?? sections[sections.length - 1]?.id))
    if (!into) {
      const s = { ...newSection(sections.length + 1), layers: [l] }
      setSections((list) => insertAt(list, target ? target.at : list.length, s))
      setSelected({ section: s.id, item: l.id })
      return
    }
    editSection(into, (s) => {
      const visible = itemsOf(s)
      let at: number
      if (target && target.section === into) at = layerIndex(s, visible[target.at]?.id)
      else if (item && s.id === section?.id) at = s.layers.indexOf(item) + 1
      else at = s.layers.length
      return { ...s, layers: insertAt(s.layers, at, l) }
    })
    setSelected({ section: into, item: l.id })
  }

  // Moves an item to a spot among a section's visible items (or a new section).
  function moveItem(itemId: string, target: Target) {
    const moving = sections.flatMap((s) => s.layers).find((l) => l.id === itemId)
    if (!moving) return
    if (target.section === null) {
      const s = { ...newSection(sections.length + 1), layers: [moving] }
      setSections((list) =>
        insertAt(
          list.map((x) => ({ ...x, layers: x.layers.filter((l) => l.id !== itemId) })),
          target.at,
          s,
        ),
      )
      setSelected({ section: s.id, item: itemId })
      return
    }
    const to = sections.find((s) => s.id === target.section)
    const before = to && itemsOf(to)[target.at]?.id
    if (before === itemId) return
    setSections((list) =>
      list.map((s) => {
        const layers = s.layers.filter((l) => l.id !== itemId)
        if (s.id !== target.section) return { ...s, layers }
        const at = before ? layers.findIndex((l) => l.id === before) : layers.length
        return { ...s, layers: insertAt(layers, at, moving) }
      }),
    )
    setSelected({ section: target.section, item: itemId })
  }

  function moveSection(sectionId: string, at: number) {
    setSections((list) => {
      const from = list.findIndex((s) => s.id === sectionId)
      if (from < 0) return list
      const rest = list.filter((s) => s.id !== sectionId)
      return insertAt(rest, at > from ? at - 1 : at, list[from])
    })
  }

  // Where a drag over the email lands: a slot between sections, or a spot in a section.
  function dropTarget(e: DragEvent, betweenSections: boolean): Target {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-section]")
    if (betweenSections || !el) {
      const all = [...(canvas.current?.querySelectorAll<HTMLElement>("[data-section]") ?? [])]
      const i = all.findIndex((s) => {
        const r = s.getBoundingClientRect()
        return e.clientY < r.top + r.height / 2
      })
      const id = all[i]?.dataset.section
      return { section: null, at: id ? sections.findIndex((s) => s.id === id) : sections.length }
    }
    const items = [...el.querySelectorAll<HTMLElement>("[data-item]")]
    const i = items.findIndex((c) => {
      const r = c.getBoundingClientRect()
      return e.clientY < r.top + r.height / 2
    })
    return { section: el.dataset.section!, at: i < 0 ? items.length : i }
  }

  async function uploadImage(file: File, done: (id: Id<"_storage">) => void) {
    setError(null)
    try {
      const up = await upload(file)
      if (!up.id) return
      const storageId = up.id
      if (up.url) setUrls((u) => ({ ...u, [storageId]: up.url! }))
      done(storageId)
    } catch (e) {
      setError(errorText(e))
    }
  }

  const html = useMemo(
    () =>
      preview
        ? sectionsHtml({
            subject: doc.subject,
            background: doc.background,
            sections: doc.sections,
            imageUrl: (id) => (id ? (urls[id] ?? null) : null),
            movie: "Ratatouille",
            link: "#",
            siteUrl: window.location.origin,
          })
        : "",
    [preview, doc, urls],
  )
  const bgImage = doc.background.imageId ? (urls[doc.background.imageId] ?? null) : null
  const width = phone ? 375 : 600
  const side = phone ? 20 : 32

  return (
    <div className="space-y-4">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500&family=Fira+Sans:wght@400;700;900&family=Playfair+Display:ital,wght@1,500&display=swap"
      />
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
                commit((d) => ({ ...d, name }), "name")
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
                commit((d) => ({ ...d, subject }), "subject")
              }}
            />
          </Field>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-white/[0.08] p-1">
          <IconToggle label="Desktop view" pressed={!phone} onClick={() => setPhone(false)}>
            <DesktopTower size={16} aria-hidden="true" />
          </IconToggle>
          <IconToggle label="Phone view" pressed={phone} onClick={() => setPhone(true)}>
            <DeviceMobile size={16} aria-hidden="true" />
          </IconToggle>
        </div>
        <div className="flex items-center gap-1">
          <IconButton label="Undo" disabled={!past.length} onClick={undo}>
            <ArrowArcLeft size={16} aria-hidden="true" />
          </IconButton>
          <IconButton label="Redo" disabled={!future.length} onClick={redo}>
            <ArrowArcRight size={16} aria-hidden="true" />
          </IconButton>
        </div>
        <Button type="button" variant="ghost" onClick={() => setPreview(true)}>
          Preview
        </Button>
        <Button
          type="button"
          disabled={busy || !dirty}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              await save({ id: design._id, ...doc })
              setSavedDoc(doc)
            } catch (e) {
              setError(errorText(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? "Saving…" : dirty ? "Save" : "Saved"}
        </Button>
      </div>
      {error && <Alert>{error}</Alert>}

      <div role="group" aria-label="Blocks" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {BLOCKS.map((b) => (
          <button
            key={b.kind}
            type="button"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(NEW_TYPE + b.kind, b.kind)
              e.dataTransfer.effectAllowed = "copy"
            }}
            onDragEnd={() => setDrop(null)}
            onClick={() => add(b.kind)}
            className="flex cursor-grab items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 text-left tracking-normal normal-case transition-[background-color,scale] duration-150 hover:bg-white/[0.06] active:scale-[0.97] active:cursor-grabbing"
          >
            <b.icon size={18} aria-hidden="true" className="shrink-0 text-paper" />
            <span className="min-w-0">
              <span className="block text-sm text-paper">{b.name}</span>
              <span className="block truncate text-xs text-neutral-500">{b.hint}</span>
            </span>
          </button>
        ))}
        {/* Not a block: opens the email's background settings. */}
        <button
          type="button"
          aria-pressed={selected === null}
          onClick={() => setSelected(null)}
          className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 text-left tracking-normal normal-case transition-[background-color,scale] duration-150 hover:bg-white/[0.06] active:scale-[0.97] aria-pressed:border-[#338ced]/60"
        >
          <span
            aria-hidden="true"
            className="size-[18px] shrink-0 rounded-full border border-white/30"
            style={{ backgroundColor: doc.background.color }}
          />
          <span className="min-w-0">
            <span className="block text-sm text-paper">Background</span>
            <span className="block truncate text-xs text-neutral-500">The email's colour</span>
          </span>
        </button>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        {/* The email itself. Clicking around the sections picks the email's background. */}
        <div className="min-w-0 overflow-x-auto py-2">
          <div
            ref={canvas}
            aria-label="Email"
            onDragOver={(e) => {
              const kind = dragKind(e)
              if (!kind) return
              e.preventDefault()
              setDrop(dropTarget(e, kind === "section" || kind === "section-move"))
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null)
            }}
            onDrop={(e) => {
              const kind = dragKind(e)
              if (!kind) return
              e.preventDefault()
              setDrop(null)
              if (kind === "item") {
                moveItem(e.dataTransfer.getData(ITEM_TYPE), dropTarget(e, false))
              } else if (kind === "section-move") {
                moveSection(e.dataTransfer.getData(SECTION_TYPE), dropTarget(e, true).at)
              } else {
                add(kind, dropTarget(e, kind === "section"))
              }
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelected(null)
            }}
            className={`mx-auto min-h-[36rem] pb-12 outline-2 outline-offset-4 transition-[width] duration-300 ${selected === null ? "outline-[#338ced]/60" : "outline-transparent"}`}
            style={{
              width,
              maxWidth: "100%",
              backgroundColor: doc.background.color,
              backgroundImage: bgImage ? `url('${bgImage}')` : undefined,
              backgroundSize: "cover",
              backgroundPosition: "center top",
            }}
          >
            {sections.length === 0 && !drop && (
              <p className="pointer-events-none px-8 pt-40 text-center text-sm text-neutral-500">
                Drag a block here, or click one above.
              </p>
            )}
            {sections.map((s, si) => {
              const line = drop?.section === null && drop.at === si && <DropLine />
              if (s.hidden) return <div key={s.id}>{line}</div>
              const items = itemsOf(s)
              const picked = selected?.section === s.id && !selected.item
              return (
                <div key={s.id}>
                  {line}
                  <div
                    data-section={s.id}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelected({ section: s.id })
                    }}
                    className={`group/section relative flex cursor-pointer flex-col outline-2 -outline-offset-2 ${picked ? "outline-[#338ced]" : "outline-transparent hover:outline-white/20"}`}
                    style={{
                      minHeight: s.height || undefined,
                      padding: `${s.padding}px 0`,
                      justifyContent:
                        s.valign === "middle"
                          ? "center"
                          : s.valign === "bottom"
                            ? "flex-end"
                            : "flex-start",
                      backgroundColor: s.color || undefined,
                    }}
                  >
                    <span
                      draggable
                      title="Drag to move this section"
                      aria-hidden="true"
                      onDragStart={(e) => {
                        e.stopPropagation()
                        e.dataTransfer.setData(SECTION_TYPE, s.id)
                        e.dataTransfer.effectAllowed = "move"
                      }}
                      onDragEnd={() => setDrop(null)}
                      className={`absolute top-1 -left-7 cursor-grab rounded p-0.5 text-neutral-500 hover:text-paper ${picked ? "" : "opacity-0 group-hover/section:opacity-100"}`}
                    >
                      <DotsSixVertical size={18} />
                    </span>
                    {items.length === 0 && (
                      <p className="pointer-events-none py-6 text-center text-xs text-white/40">
                        {s.name}: drop text, images or buttons here
                      </p>
                    )}
                    {items.map((l, li) => (
                      <div key={l.id} data-item>
                        {drop?.section === s.id && drop.at === li && <DropLine />}
                        <div
                          role="button"
                          tabIndex={0}
                          draggable
                          aria-label={`${KIND_NAMES[l.kind]}: drag to move`}
                          onDragStart={(e) => {
                            e.stopPropagation()
                            e.dataTransfer.setData(ITEM_TYPE, l.id)
                            e.dataTransfer.effectAllowed = "move"
                          }}
                          onDragEnd={() => setDrop(null)}
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelected({ section: s.id, item: l.id })
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault()
                              setSelected({ section: s.id, item: l.id })
                            }
                          }}
                          className={`relative cursor-grab outline-2 -outline-offset-1 active:cursor-grabbing ${selected?.item === l.id ? "outline-[#338ced]" : "outline-transparent hover:outline-white/25"}`}
                          style={{
                            marginTop: l.space,
                            padding: l.kind === "image" && l.bleed ? 0 : `0 ${side}px`,
                          }}
                        >
                          {l.kind === "image" ? (
                            <ImageView
                              item={l}
                              url={l.imageId ? urls[l.imageId] : undefined}
                              picked={selected?.item === l.id}
                              onResize={(next) => editItem(s.id, next, `resize-${l.id}`)}
                            />
                          ) : (
                            <ContentView item={l} />
                          )}
                        </div>
                      </div>
                    ))}
                    {drop?.section === s.id && drop.at === items.length && <DropLine />}
                  </div>
                </div>
              )
            })}
            {drop?.section === null && drop.at === sections.length && <DropLine />}
            <div className="pointer-events-none flex justify-center px-8 pt-12">
              <img src="/email-wordmark.png" alt="Scenes & Supper" width={160} />
            </div>
          </div>
        </div>

        <aside
          aria-label="Settings"
          className="space-y-4 rounded-lg border border-white/[0.08] p-4 lg:sticky lg:top-4"
        >
          {section && item ? (
            <ItemSettings
              key={item.id}
              item={item}
              urls={urls}
              onChange={(l, key) => editItem(section.id, l, key)}
              onUpload={uploadImage}
              onMove={(dir) => {
                const visible = itemsOf(section)
                const i = visible.findIndex((l) => l.id === item.id)
                if (dir < 0 ? i === 0 : i === visible.length - 1) return
                moveItem(item.id, { section: section.id, at: dir < 0 ? i - 1 : i + 2 })
              }}
              onDuplicate={() => {
                const copy = { ...item, id: newId() }
                editSection(section.id, (s) => ({
                  ...s,
                  layers: insertAt(s.layers, s.layers.findIndex((l) => l.id === item.id) + 1, copy),
                }))
                setSelected({ section: section.id, item: copy.id })
              }}
              onDelete={() => {
                editSection(section.id, (s) => ({
                  ...s,
                  layers: s.layers.filter((l) => l.id !== item.id),
                }))
                setSelected({ section: section.id })
              }}
            />
          ) : section ? (
            <SectionSettings
              key={section.id}
              section={section}
              onChange={(s, key) => editSection(section.id, () => s, key)}
              onMove={(dir) => {
                const i = sections.indexOf(section)
                if (dir < 0 ? i === 0 : i === sections.length - 1) return
                moveSection(section.id, dir < 0 ? i - 1 : i + 2)
              }}
              onDuplicate={() => {
                const copy = {
                  ...section,
                  id: newId(),
                  name: `${section.name} copy`,
                  layers: section.layers.map((l) => ({ ...l, id: newId() })),
                }
                setSections((list) =>
                  insertAt(list, list.findIndex((s) => s.id === section.id) + 1, copy),
                )
                setSelected({ section: copy.id })
              }}
              onDelete={async () => {
                if (
                  section.layers.length &&
                  !(await ask(`Delete this section and the ${section.layers.length} items in it?`))
                )
                  return
                setSections((list) => list.filter((s) => s.id !== section.id))
                setSelected(null)
              }}
            />
          ) : (
            <BackgroundSettings
              background={doc.background}
              hasImage={!!bgImage}
              onChange={(background, key) => commit((d) => ({ ...d, background }), key)}
              onUpload={uploadImage}
            />
          )}
        </aside>
      </div>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Email preview"
          className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4"
          onClick={() => setPreview(false)}
        >
          <div
            className="flex h-[90vh] max-w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-black"
            style={{ width: Math.max(width + 2, 420) }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3">
              <p className="truncate text-sm text-paper">
                {doc.subject.replaceAll("{movie}", "Ratatouille") || "No subject yet"}
              </p>
              <Button type="button" variant="ghost" onClick={() => setPreview(false)} autoFocus>
                Close
              </Button>
            </div>
            {/* Exactly the chosen view's width, so phone rules apply as in the editor. */}
            <iframe
              title="Email preview"
              srcDoc={html}
              sandbox=""
              className="mx-auto max-w-full flex-1 border-0"
              style={{ width }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

// Where a visible item sits among all of a section's layers (end if not given).
function layerIndex(s: Section, id: string | undefined) {
  const i = id ? s.layers.findIndex((l) => l.id === id) : -1
  return i < 0 ? s.layers.length : i
}

function DropLine() {
  return <div aria-hidden="true" className="my-1 h-0.5 rounded-full bg-[#338ced]" />
}

function IconButton({
  label,
  children,
  ...props
}: { label: string; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="grid size-9 place-items-center rounded-full border border-white/[0.08] text-paper transition-[background-color,scale] hover:bg-white/5 active:scale-95 disabled:opacity-30"
      {...props}
    >
      {children}
    </button>
  )
}

function IconToggle({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string
  pressed: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-full text-muted aria-pressed:bg-paper aria-pressed:text-neutral-950"
    >
      {children}
    </button>
  )
}

// An image as it looks in the email. When chosen, its corner handle resizes it: across
// for the width, down for the shape.
function ImageView({
  item: l,
  url,
  picked,
  onResize,
}: {
  item: ImageItem
  url: string | undefined
  picked: boolean
  onResize: (l: ImageItem) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const ratio = l.ratio ?? 0

  function startResize(e: ReactPointerEvent) {
    e.preventDefault()
    e.stopPropagation()
    const frame = box.current?.parentElement
    const img = box.current
    if (!frame || !img) return
    const full = frame.clientWidth - parseFloat(getComputedStyle(frame).paddingLeft) * 2
    const r = img.getBoundingClientRect()
    const startX = e.clientX
    const startY = e.clientY
    const handle = e.currentTarget as HTMLElement
    handle.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      // Centered images grow both ways, so the pointer moves half as far.
      const grow = (ev.clientX - startX) * (l.align === "center" ? 2 : 1)
      const w = Math.max(40, Math.min(full, r.width + grow))
      const h = Math.max(30, r.height + (ev.clientY - startY))
      onResize({
        ...l,
        width: Math.round((w / full) * 100),
        ratio: Math.round((h / w) * 100) / 100,
      })
    }
    const up = () => {
      handle.removeEventListener("pointermove", move)
      handle.removeEventListener("pointerup", up)
    }
    handle.addEventListener("pointermove", move)
    handle.addEventListener("pointerup", up)
  }

  return (
    <div style={{ textAlign: l.align }}>
      <div
        ref={box}
        className="relative inline-block max-w-full align-top"
        style={{ width: `${l.width}%` }}
      >
        {url ? (
          <img
            src={url}
            alt=""
            draggable={false}
            className="block h-auto w-full object-cover"
            style={{ aspectRatio: ratio ? `1 / ${ratio}` : undefined }}
          />
        ) : (
          <div
            className="grid min-h-28 w-full place-items-center border border-dashed border-white/25 text-sm text-neutral-400"
            style={{ aspectRatio: ratio ? `1 / ${ratio}` : undefined }}
          >
            Choose an image in Settings
          </div>
        )}
        {picked && (
          <span
            role="presentation"
            title="Drag to resize"
            onPointerDown={startResize}
            onDragStart={(e) => e.preventDefault()}
            className="absolute -right-1.5 -bottom-1.5 size-4 cursor-nwse-resize rounded-sm border-2 border-[#338ced] bg-white"
          />
        )}
      </div>
    </div>
  )
}

// A text or button item as it looks in the email.
function ContentView({ item: l }: { item: Item }) {
  if (l.kind === "text")
    return (
      <p
        className="whitespace-pre-line"
        style={{ ...FONT_CSS[l.font], fontSize: l.size, color: l.color, textAlign: l.align }}
      >
        {l.text.replaceAll("{movie}", "Ratatouille")}
      </p>
    )
  if (l.kind === "button")
    return (
      <div style={{ textAlign: l.align }}>
        <span className="inline-block rounded-full bg-[#f4efe6] px-9 py-4 font-['Fira_Sans',Arial,sans-serif] text-sm font-bold tracking-[0.06em] text-[#0a0a0a] uppercase">
          {l.label.replaceAll("{movie}", "Ratatouille") || "Button"}
        </span>
      </div>
    )
  return null
}

const ALIGNS = ["left", "center", "right"] as const

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { label: string; value: T }[]
  onChange: (v: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-neutral-300">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-lg border border-white/[0.08] p-1">
        {options.map((o) => (
          <button
            key={o.label}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className="min-w-12 flex-1 rounded-md px-2 py-1.5 text-xs tracking-normal text-muted normal-case aria-pressed:bg-paper aria-pressed:text-neutral-950"
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

const named = <T extends string>(list: readonly T[]) =>
  list.map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))

function Range(p: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  note?: string
  onChange: (v: number) => void
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 flex justify-between text-neutral-300">
        {p.label}
        <span className="text-neutral-500 tabular-nums">
          {p.note ?? `${p.value}${p.unit ?? ""}`}
        </span>
      </span>
      <input
        type="range"
        min={p.min}
        max={p.max}
        step={p.step}
        value={p.value}
        onChange={(e) => p.onChange(Number(e.target.value))}
        className="w-full accent-[#f4efe6]"
      />
    </label>
  )
}

function Toggle(p: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm text-neutral-300">
      {p.label}
      <input
        type="checkbox"
        checked={p.checked}
        onChange={(e) => p.onChange(e.target.checked)}
        className="size-4 accent-[#f4efe6]"
      />
    </label>
  )
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm text-neutral-300">
      {label}
      <span className="flex items-center gap-2">
        <span className="font-mono text-xs text-neutral-500 uppercase">{value}</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-10 cursor-pointer rounded border border-white/10 bg-transparent"
        />
      </span>
    </label>
  )
}

function ImagePicker({
  label,
  onUpload,
  onRemove,
}: {
  label: string
  onUpload: (file: File) => void
  onRemove?: () => void
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm text-neutral-300">
        {label}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="mt-1.5 block w-full text-xs text-neutral-400 file:mr-3 file:rounded-full file:border file:border-line file:bg-transparent file:px-3 file:py-1.5 file:text-paper"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onUpload(file)
            e.target.value = ""
          }}
        />
      </label>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="text-xs tracking-normal text-muted normal-case underline"
        >
          Remove image
        </button>
      )}
    </div>
  )
}

function Actions(p: {
  title: string
  onMove: (dir: -1 | 1) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const icon = "rounded-md border border-white/[0.08] p-1.5 text-paper hover:bg-white/5"
  const buttons: [string, ReactNode, () => void, string?][] = [
    ["Move up", <ArrowUp size={14} aria-hidden="true" />, () => p.onMove(-1)],
    ["Move down", <ArrowDown size={14} aria-hidden="true" />, () => p.onMove(1)],
    ["Duplicate", <Copy size={14} aria-hidden="true" />, p.onDuplicate],
    ["Delete", <Trash size={14} aria-hidden="true" />, p.onDelete, "hover:text-red-300"],
  ]
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-sm font-semibold text-paper">{p.title}</p>
      <div className="flex gap-1">
        {buttons.map(([label, glyph, onClick, extra]) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            className={`${icon} ${extra ?? ""}`}
          >
            {glyph}
          </button>
        ))}
      </div>
    </div>
  )
}

function BackgroundSettings({
  background,
  hasImage,
  onChange,
  onUpload,
}: {
  background: Background
  hasImage: boolean
  onChange: (b: Background, key?: string) => void
  onUpload: (file: File, done: (id: Id<"_storage">) => void) => void
}) {
  return (
    <>
      <div>
        <p className="text-sm font-semibold text-paper">Email background</p>
        <p className="mt-1 text-xs text-neutral-500">
          Behind every section. Click a section or item in the email to change it instead.
        </p>
      </div>
      <ColorField
        label="Colour"
        value={background.color}
        onChange={(color) => onChange({ ...background, color }, "bg-color")}
      />
      <ImagePicker
        label="Image (covers the colour)"
        onUpload={(file) => onUpload(file, (imageId) => onChange({ ...background, imageId }))}
        onRemove={hasImage ? () => onChange({ color: background.color }) : undefined}
      />
    </>
  )
}

function SectionSettings({
  section: s,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
}: {
  section: Section
  onChange: (s: Section, key?: string) => void
  onMove: (dir: -1 | 1) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  return (
    <>
      <Actions title="Section" onMove={onMove} onDuplicate={onDuplicate} onDelete={onDelete} />
      <p className="text-xs text-neutral-500">
        Drag the handle beside a section to move it, or drag items between sections.
      </p>
      <Toggle
        label="See-through (no colour)"
        checked={!s.color}
        onChange={(on) => onChange({ ...s, color: on ? "" : "#111111" })}
      />
      {s.color && (
        <ColorField
          label="Colour"
          value={s.color}
          onChange={(color) => onChange({ ...s, color }, `c-${s.id}`)}
        />
      )}
      <Range
        label="Height"
        value={s.height}
        min={0}
        max={900}
        unit="px"
        note={s.height ? undefined : "Fits content"}
        onChange={(height) => onChange({ ...s, height }, `h-${s.id}`)}
      />
      <Segmented
        label="Content position"
        value={s.valign}
        options={named(["top", "middle", "bottom"] as const)}
        onChange={(valign) => onChange({ ...s, valign })}
      />
      <Range
        label="Space above and below"
        value={s.padding}
        min={0}
        max={120}
        unit="px"
        onChange={(padding) => onChange({ ...s, padding }, `p-${s.id}`)}
      />
    </>
  )
}

function ItemSettings({
  item: l,
  urls,
  onChange,
  onUpload,
  onMove,
  onDuplicate,
  onDelete,
}: {
  item: Item
  urls: Record<string, string>
  onChange: (l: Item, key?: string) => void
  onUpload: (file: File, done: (id: Id<"_storage">) => void) => void
  onMove: (dir: -1 | 1) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const k = (field: string) => `${l.id}-${field}`
  const space = (space: number) => onChange({ ...l, space }, k("space"))
  const spaceRange = (
    <Range label="Space above" value={l.space} min={0} max={160} unit="px" onChange={space} />
  )
  const align = (
    <Segmented
      label="Alignment"
      value={l.align}
      options={named(ALIGNS)}
      onChange={(align) => onChange({ ...l, align })}
    />
  )
  return (
    <>
      <Actions
        title={KIND_NAMES[l.kind]}
        onMove={onMove}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
      />

      {l.kind === "text" && (
        <>
          <Field label="Text" hint="Use {movie} for the movie's name">
            <Textarea
              rows={4}
              value={l.text}
              maxLength={5000}
              onChange={(e) => onChange({ ...l, text: e.target.value }, k("text"))}
            />
          </Field>
          <Field label="Style">
            <Select
              value={l.font}
              onChange={(e) => onChange({ ...l, font: e.target.value as typeof l.font })}
            >
              {Object.entries(FONT_NAMES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Range
            label="Size"
            value={l.size}
            min={10}
            max={96}
            unit="px"
            onChange={(size) => onChange({ ...l, size }, k("size"))}
          />
          <ColorField
            label="Colour"
            value={l.color}
            onChange={(color) => onChange({ ...l, color }, k("color"))}
          />
          {align}
          {spaceRange}
        </>
      )}

      {l.kind === "image" && (
        <>
          <ImagePicker
            label={l.imageId && urls[l.imageId] ? "Replace image" : "Image"}
            onUpload={(file) => onUpload(file, (imageId) => onChange({ ...l, imageId }))}
          />
          <Toggle
            label="Edge to edge"
            checked={!!l.bleed}
            onChange={(bleed) => onChange({ ...l, bleed })}
          />
          <Range
            label="Width"
            value={l.width}
            min={10}
            max={100}
            unit="%"
            onChange={(width) => onChange({ ...l, width }, k("width"))}
          />
          <Segmented
            label="Shape"
            value={RATIOS.find((r) => Math.abs(r.value - (l.ratio ?? 0)) < 0.01)?.value ?? -1}
            options={RATIOS}
            onChange={(ratio) => onChange({ ...l, ratio })}
          />
          <Range
            label="Height"
            value={Math.round((l.ratio || 0) * 100)}
            min={0}
            max={200}
            note={l.ratio ? `${Math.round(l.ratio * 100)}% of the width` : "Photo's own shape"}
            onChange={(h) => onChange({ ...l, ratio: h / 100 }, k("ratio"))}
          />
          <p className="text-xs text-neutral-500">
            Or drag the corner of the chosen image. A new shape crops the photo to fit.
          </p>
          {l.width < 100 && align}
          <Field label="Link (optional)">
            <Input
              type="url"
              placeholder="https://"
              value={l.href}
              onChange={(e) => onChange({ ...l, href: e.target.value }, k("href"))}
            />
          </Field>
          {spaceRange}
        </>
      )}

      {l.kind === "button" && (
        <>
          <Field label="Text">
            <Input
              value={l.label}
              maxLength={60}
              onChange={(e) => onChange({ ...l, label: e.target.value }, k("label"))}
            />
          </Field>
          <Field label="Goes to">
            <Select
              value={l.href ? "url" : "role"}
              onChange={(e) => onChange({ ...l, href: e.target.value === "url" ? "https://" : "" })}
            >
              <option value="role">This email's link (from its role)</option>
              <option value="url">A web address</option>
            </Select>
          </Field>
          {l.href ? (
            <Field label="Web address">
              <Input
                type="url"
                value={l.href}
                onChange={(e) => onChange({ ...l, href: e.target.value }, k("href"))}
              />
            </Field>
          ) : (
            <p className="text-xs text-neutral-500">
              For example the ticket page for Ticket confirmation, or the experience page for New
              experience alert.
            </p>
          )}
          {align}
          {spaceRange}
        </>
      )}
    </>
  )
}
