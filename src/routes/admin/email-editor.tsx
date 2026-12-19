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
  Eye,
  EyeSlash,
  Image as ImageIcon,
  Rectangle,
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
  type ReactNode,
} from "react"
import { Link, useParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import {
  fillCss,
  FONT_NAMES,
  isFill,
  rgba,
  sectionsHtml,
  type Background,
  type Layer,
  type LayerKind,
  type Section,
} from "../../../convex/emailDesign.ts"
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
type Selection = { section: string; layer?: string } | null
type NewKind = LayerKind | "section"
type Target = { section: string | null; at: number }

// The email builder. The email is a stack of sections; each section holds layers. Fill
// layers (gradients, fill images) cover the section in layer order; text, buttons and
// smaller images sit on top. What you see matches what's sent (sectionsHtml).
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
  { kind: "image", name: "Image", icon: ImageIcon, hint: "A photo, or a fill" },
  { kind: "button", name: "Button", icon: CursorClick, hint: "The site's pill button" },
  { kind: "gradient", name: "Gradient", icon: Rectangle, hint: "Colour to colour or clear" },
]

const KIND_NAMES: Record<LayerKind, string> = {
  text: "Text",
  image: "Image",
  button: "Button",
  gradient: "Gradient",
}

const NEW_TYPE = "application/x-email-new-"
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

function newLayer(kind: LayerKind): Layer {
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
      return { ...base, kind, fill: false, width: 100, align: "center", href: "", space: 16 }
    case "button":
      return { ...base, kind, label: "Get tickets", href: "", align: "center", space: 24 }
    case "gradient":
      return {
        ...base,
        kind,
        from: "#000000",
        fromOpacity: 100,
        to: "#000000",
        toOpacity: 0,
        angle: 0,
      }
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

// Undo history: each change is a step, except typing in one field, which joins into one.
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
  const editLayer = (sectionId: string, layer: Layer, key?: string) =>
    editSection(
      sectionId,
      (s) => ({ ...s, layers: s.layers.map((l) => (l.id === layer.id ? layer : l)) }),
      key,
    )

  const section = sections.find((s) => s.id === selected?.section) ?? null
  const layer = section?.layers.find((l) => l.id === selected?.layer) ?? null

  // Adds a block. A section goes after the chosen one (or where it was dropped). A layer
  // goes into a section, made if there is none: gradients in front of the fills, the rest
  // where dropped, after the chosen layer, or at the end.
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
    const l = newLayer(kind)
    const into =
      target?.section ?? (target ? null : (section?.id ?? sections[sections.length - 1]?.id))
    if (!into) {
      const s = { ...newSection(sections.length + 1), layers: [l] }
      const at = target ? target.at : sections.length
      setSections((list) => insertAt(list, at, s))
      setSelected({ section: s.id, layer: l.id })
      return
    }
    editSection(into, (s) => {
      let at: number
      if (kind === "gradient") at = 0
      else if (target && target.section === into) at = contentIndexToLayerIndex(s, target.at)
      else if (layer && s.id === section?.id) at = s.layers.indexOf(layer) + 1
      else at = s.layers.length
      return { ...s, layers: insertAt(s.layers, at, l) }
    })
    setSelected({ section: into, layer: l.id })
  }

  function moveLayer(layerId: string, toSection: string, before: string | null) {
    setSections((list) => {
      const moving = list.flatMap((s) => s.layers).find((l) => l.id === layerId)
      if (!moving) return list
      return list.map((s) => {
        const layers = s.layers.filter((l) => l.id !== layerId)
        if (s.id !== toSection) return { ...s, layers }
        const at = before ? layers.findIndex((l) => l.id === before) : layers.length
        return { ...s, layers: insertAt(layers, at, moving) }
      })
    })
    setSelected({ section: toSection, layer: layerId })
  }

  function moveSection(sectionId: string, before: string | null) {
    setSections((list) => {
      const moving = list.find((s) => s.id === sectionId)
      if (!moving) return list
      const rest = list.filter((s) => s.id !== sectionId)
      return insertAt(rest, before ? rest.findIndex((s) => s.id === before) : rest.length, moving)
    })
  }

  // Where a block dropped on the email lands: a section slot, or a spot in a section.
  function dropTarget(e: DragEvent, kind: string): Target {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-section]")
    if (kind === "section" || !el) {
      const all = [...(canvas.current?.querySelectorAll<HTMLElement>("[data-section]") ?? [])]
      const i = all.findIndex((s) => {
        const r = s.getBoundingClientRect()
        return e.clientY < r.top + r.height / 2
      })
      const at = i < 0 ? all.length : i
      // Map visible sections back to positions in the full list (hidden ones aren't drawn).
      const id = all[at]?.dataset.section
      return { section: null, at: id ? sections.findIndex((s) => s.id === id) : sections.length }
    }
    const items = [...el.querySelectorAll<HTMLElement>("[data-content]")]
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

  const imageUrl = (id: string | undefined) => (id ? (urls[id] ?? null) : null)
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
  const bgImage = imageUrl(doc.background.imageId)
  const width = phone ? 375 : 600
  const sidePad = phone ? 20 : 32
  const newKind = (e: DragEvent) =>
    [...e.dataTransfer.types].find((t) => t.startsWith(NEW_TYPE))?.slice(NEW_TYPE.length) as
      | NewKind
      | undefined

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
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)_17rem]">
        <LayersPanel
          sections={sections}
          selected={selected}
          urls={urls}
          onSelect={setSelected}
          onRenameSection={(id, name) => editSection(id, (s) => ({ ...s, name }), `name-${id}`)}
          onRenameLayer={(sid, l, name) => editLayer(sid, { ...l, name }, `name-${l.id}`)}
          onToggleSection={(id) => editSection(id, (s) => ({ ...s, hidden: !s.hidden }))}
          onToggleLayer={(sid, l) => editLayer(sid, { ...l, hidden: !l.hidden })}
          onDeleteSection={(id) => {
            setSections((list) => list.filter((s) => s.id !== id))
            setSelected(null)
          }}
          onDeleteLayer={(sid, id) => {
            editSection(sid, (s) => ({ ...s, layers: s.layers.filter((l) => l.id !== id) }))
            setSelected({ section: sid })
          }}
          onMoveLayer={moveLayer}
          onMoveSection={moveSection}
        />

        {/* The email itself. Clicking around the sections picks the email's background. */}
        <div className="min-w-0 overflow-x-auto">
          <div
            ref={canvas}
            aria-label="Email"
            onDragOver={(e) => {
              const kind = newKind(e)
              if (!kind) return
              e.preventDefault()
              setDrop(dropTarget(e, kind))
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null)
            }}
            onDrop={(e) => {
              const kind = newKind(e)
              if (!kind) return
              e.preventDefault()
              add(kind, dropTarget(e, kind))
              setDrop(null)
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
              const fills = fillCss(s, imageUrl)
              const content = s.layers.filter((l) => !l.hidden && !isFill(l))
              const picked = selected?.section === s.id && !selected.layer
              return (
                <div key={s.id}>
                  {line}
                  <div
                    data-section={s.id}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelected({ section: s.id })
                    }}
                    className={`relative flex cursor-pointer flex-col outline-2 -outline-offset-2 ${picked ? "outline-[#338ced]" : "outline-transparent hover:outline-white/20"}`}
                    style={{
                      minHeight: s.height || undefined,
                      padding: `${s.padding}px ${sidePad}px`,
                      justifyContent:
                        s.valign === "middle"
                          ? "center"
                          : s.valign === "bottom"
                            ? "flex-end"
                            : "flex-start",
                      backgroundColor: s.color || undefined,
                      backgroundImage: fills.image || undefined,
                      backgroundSize: fills.size || undefined,
                      backgroundPosition: "center",
                      backgroundRepeat: "no-repeat",
                    }}
                  >
                    {content.length === 0 && (
                      <p className="pointer-events-none py-6 text-center text-xs text-white/40">
                        {s.name}: drop text, buttons or images here
                      </p>
                    )}
                    {content.map((l, li) => (
                      <div key={l.id} data-content>
                        {drop?.section === s.id && drop.at === li && <DropLine />}
                        <div
                          role="button"
                          tabIndex={0}
                          aria-label={`${l.name} layer`}
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelected({ section: s.id, layer: l.id })
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault()
                              setSelected({ section: s.id, layer: l.id })
                            }
                          }}
                          className={`outline-2 -outline-offset-1 ${selected?.layer === l.id ? "outline-[#338ced]" : "outline-transparent hover:outline-white/25"}`}
                          style={{ paddingTop: l.kind === "gradient" ? 0 : l.space }}
                        >
                          <ContentView layer={l} urls={urls} />
                        </div>
                      </div>
                    ))}
                    {drop?.section === s.id && drop.at === content.length && <DropLine />}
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
          {section && layer ? (
            <LayerSettings
              key={layer.id}
              layer={layer}
              urls={urls}
              onChange={(l, key) => editLayer(section.id, l, key)}
              onUpload={uploadImage}
              onMove={(dir) => {
                const i = section.layers.indexOf(layer)
                if (dir < 0 ? i === 0 : i === section.layers.length - 1) return
                const before = dir < 0 ? section.layers[i - 1] : section.layers[i + 2]
                moveLayer(layer.id, section.id, before?.id ?? null)
              }}
              onDuplicate={() => {
                const copy = { ...layer, id: newId(), name: `${layer.name} copy` }
                editSection(section.id, (s) => ({
                  ...s,
                  layers: insertAt(
                    s.layers,
                    s.layers.findIndex((l) => l.id === layer.id) + 1,
                    copy,
                  ),
                }))
                setSelected({ section: section.id, layer: copy.id })
              }}
              onDelete={() => {
                editSection(section.id, (s) => ({
                  ...s,
                  layers: s.layers.filter((l) => l.id !== layer.id),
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
                const before = dir < 0 ? sections[i - 1] : sections[i + 2]
                moveSection(section.id, before?.id ?? null)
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
              onDelete={() => {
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
            style={{ width: width + 40 }}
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
            <iframe title="Email preview" srcDoc={html} sandbox="" className="flex-1 border-0" />
          </div>
        </div>
      )}
    </div>
  )
}

// A spot among a section's text, buttons and images, as an index into all its layers.
function contentIndexToLayerIndex(s: Section, contentAt: number) {
  let seen = 0
  for (let i = 0; i < s.layers.length; i++) {
    if (isFill(s.layers[i])) continue
    if (seen === contentAt) return i
    seen++
  }
  return s.layers.length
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

// A text, button or (non-fill) image layer as it looks in the email.
function ContentView({ layer: l, urls }: { layer: Layer; urls: Record<string, string> }) {
  switch (l.kind) {
    case "text":
      return (
        <p
          className="whitespace-pre-line"
          style={{ ...FONT_CSS[l.font], fontSize: l.size, color: l.color, textAlign: l.align }}
        >
          {l.text.replaceAll("{movie}", "Ratatouille")}
        </p>
      )
    case "image": {
      const url = l.imageId ? urls[l.imageId] : undefined
      return (
        <div style={{ textAlign: l.align }}>
          {url ? (
            <img
              src={url}
              alt=""
              draggable={false}
              className="inline-block h-auto max-w-full"
              style={{ width: `${l.width}%` }}
            />
          ) : (
            <div className="grid h-28 place-items-center rounded border border-dashed border-white/25 text-sm text-neutral-400">
              Choose an image in Settings
            </div>
          )}
        </div>
      )
    }
    case "button":
      return (
        <div style={{ textAlign: l.align }}>
          <span className="inline-block rounded-full bg-[#f4efe6] px-9 py-4 font-['Fira_Sans',Arial,sans-serif] text-sm font-bold tracking-[0.06em] text-[#0a0a0a] uppercase">
            {l.label.replaceAll("{movie}", "Ratatouille") || "Button"}
          </span>
        </div>
      )
    default:
      return null
  }
}

const THUMB =
  "grid h-7 w-10 shrink-0 place-items-center overflow-hidden rounded border border-white/10 bg-[#1a1b1f]"

// The small picture beside each row in the Layers panel.
function Thumb({
  layer,
  section,
  urls,
}: {
  layer?: Layer
  section?: Section
  urls: Record<string, string>
}) {
  if (section) {
    const fills = fillCss(section, (id) => (id ? (urls[id] ?? null) : null))
    return (
      <span
        aria-hidden="true"
        className={THUMB}
        style={{
          backgroundColor: section.color || undefined,
          backgroundImage: fills.image || undefined,
          backgroundSize: fills.size || undefined,
          backgroundPosition: "center",
        }}
      >
        {!fills.image && !section.color && <Rows size={14} className="text-neutral-500" />}
      </span>
    )
  }
  if (!layer) return null
  switch (layer.kind) {
    case "gradient":
      return (
        <span
          aria-hidden="true"
          className={THUMB}
          style={{
            backgroundImage: `linear-gradient(${layer.angle}deg, ${rgba(layer.from, layer.fromOpacity)}, ${rgba(layer.to, layer.toOpacity)}), repeating-conic-gradient(#555 0 25%, #2a2a2a 0 50%)`,
            backgroundSize: "100% 100%, 8px 8px",
          }}
        />
      )
    case "image": {
      const url = layer.imageId ? urls[layer.imageId] : undefined
      return (
        <span aria-hidden="true" className={THUMB}>
          {url ? (
            <img src={url} alt="" className="size-full object-cover" />
          ) : (
            <ImageIcon size={14} className="text-neutral-500" />
          )}
        </span>
      )
    }
    case "text":
      return (
        <span
          aria-hidden="true"
          className={THUMB}
          style={{ ...FONT_CSS[layer.font], color: layer.color, fontSize: 12 }}
        >
          Aa
        </span>
      )
    case "button":
      return (
        <span aria-hidden="true" className={THUMB}>
          <span className="h-2.5 w-6 rounded-full bg-[#f4efe6]" />
        </span>
      )
  }
}

// Sections with their layers. Higher in a section = in front (fills) and first (content).
// Drag rows to reorder; drop a layer on another section to move it there.
function LayersPanel(p: {
  sections: Section[]
  selected: Selection
  urls: Record<string, string>
  onSelect: (s: Selection) => void
  onRenameSection: (id: string, name: string) => void
  onRenameLayer: (sectionId: string, layer: Layer, name: string) => void
  onToggleSection: (id: string) => void
  onToggleLayer: (sectionId: string, layer: Layer) => void
  onDeleteSection: (id: string) => void
  onDeleteLayer: (sectionId: string, id: string) => void
  onMoveLayer: (layerId: string, toSection: string, before: string | null) => void
  onMoveSection: (id: string, before: string | null) => void
}) {
  const [over, setOver] = useState<string | null>(null)
  const has = (e: DragEvent, type: string) => e.dataTransfer.types.includes(type)

  return (
    <aside
      aria-label="Layers"
      className="rounded-lg border border-white/[0.08] p-2 lg:sticky lg:top-4"
    >
      <p className="px-2 pt-1 pb-2 text-sm font-semibold text-paper">Layers</p>
      {p.sections.length === 0 && (
        <p className="px-2 pb-2 text-xs text-neutral-500">Nothing yet. Add a block above.</p>
      )}
      <ul className="space-y-1">
        {p.sections.map((s) => (
          <li key={s.id}>
            <Row
              id={`s:${s.id}`}
              over={over}
              setOver={setOver}
              picked={p.selected?.section === s.id && !p.selected.layer}
              hidden={s.hidden}
              thumb={<Thumb section={s} urls={p.urls} />}
              name={s.name}
              bold
              onSelect={() => p.onSelect({ section: s.id })}
              onRename={(name) => p.onRenameSection(s.id, name)}
              onToggle={() => p.onToggleSection(s.id)}
              onDelete={() => {
                if (
                  s.layers.length &&
                  !confirm(`Delete "${s.name}" and its ${s.layers.length} layers?`)
                )
                  return
                p.onDeleteSection(s.id)
              }}
              onDragStart={(e) => e.dataTransfer.setData("application/x-section", s.id)}
              accepts={(e) => has(e, "application/x-layer") || has(e, "application/x-section")}
              onDrop={(e) => {
                const layerId = e.dataTransfer.getData("application/x-layer")
                const sectionId = e.dataTransfer.getData("application/x-section")
                if (layerId) p.onMoveLayer(layerId, s.id, s.layers[0]?.id ?? null)
                else if (sectionId && sectionId !== s.id) p.onMoveSection(sectionId, s.id)
              }}
            />
            {s.layers.length > 0 && (
              <ul className="mt-1 ml-4 space-y-1 border-l border-white/[0.08] pl-2">
                {s.layers.map((l) => (
                  <li key={l.id}>
                    <Row
                      id={`l:${l.id}`}
                      over={over}
                      setOver={setOver}
                      picked={p.selected?.layer === l.id}
                      hidden={l.hidden}
                      thumb={<Thumb layer={l} urls={p.urls} />}
                      name={l.name}
                      tag={isFill(l) ? "Fill" : undefined}
                      onSelect={() => p.onSelect({ section: s.id, layer: l.id })}
                      onRename={(name) => p.onRenameLayer(s.id, l, name)}
                      onToggle={() => p.onToggleLayer(s.id, l)}
                      onDelete={() => p.onDeleteLayer(s.id, l.id)}
                      onDragStart={(e) => e.dataTransfer.setData("application/x-layer", l.id)}
                      accepts={(e) => has(e, "application/x-layer")}
                      onDrop={(e) => {
                        const layerId = e.dataTransfer.getData("application/x-layer")
                        if (layerId && layerId !== l.id) p.onMoveLayer(layerId, s.id, l.id)
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {p.sections.length > 0 && (
        <p className="px-2 pt-3 text-xs text-neutral-500">
          Drag rows to reorder. Higher in a section is in front.
        </p>
      )}
    </aside>
  )
}

function Row(r: {
  id: string
  over: string | null
  setOver: (id: string | null) => void
  picked: boolean
  hidden: boolean
  thumb: ReactNode
  name: string
  bold?: boolean
  tag?: string
  onSelect: () => void
  onRename: (name: string) => void
  onToggle: () => void
  onDelete: () => void
  onDragStart: (e: DragEvent) => void
  accepts: (e: DragEvent) => boolean
  onDrop: (e: DragEvent) => void
}) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.stopPropagation()
        e.dataTransfer.effectAllowed = "move"
        r.onDragStart(e)
      }}
      onDragOver={(e) => {
        if (!r.accepts(e)) return
        e.preventDefault()
        e.stopPropagation()
        r.setOver(r.id)
      }}
      onDragLeave={() => {
        if (r.over === r.id) r.setOver(null)
      }}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        r.setOver(null)
        r.onDrop(e)
      }}
      onDragEnd={() => r.setOver(null)}
      onClick={r.onSelect}
      className={`flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 ${r.picked ? "bg-white/10" : "hover:bg-white/5"} ${r.over === r.id ? "shadow-[inset_0_2px_0_#338ced]" : ""} ${r.hidden ? "opacity-50" : ""}`}
    >
      <DotsSixVertical
        size={14}
        aria-hidden="true"
        className="shrink-0 cursor-grab text-neutral-600"
      />
      {r.thumb}
      <input
        aria-label="Layer name"
        value={r.name}
        maxLength={60}
        onChange={(e) => r.onRename(e.target.value)}
        onClick={(e) => e.stopPropagation()}
        onFocus={r.onSelect}
        className={`min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm text-paper focus:border-white/20 focus:outline-none ${r.bold ? "font-semibold" : ""}`}
      />
      {r.tag && <span className="text-[0.65rem] text-neutral-500">{r.tag}</span>}
      <button
        type="button"
        aria-label={r.hidden ? `Show ${r.name}` : `Hide ${r.name}`}
        title={r.hidden ? "Show" : "Hide"}
        onClick={(e) => {
          e.stopPropagation()
          r.onToggle()
        }}
        className="rounded p-1 text-neutral-400 hover:text-paper"
      >
        {r.hidden ? (
          <EyeSlash size={14} aria-hidden="true" />
        ) : (
          <Eye size={14} aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        aria-label={`Delete ${r.name}`}
        title="Delete"
        onClick={(e) => {
          e.stopPropagation()
          r.onDelete()
        }}
        className="rounded p-1 text-neutral-400 hover:text-red-300"
      >
        <Trash size={14} aria-hidden="true" />
      </button>
    </div>
  )
}

const ALIGNS = ["left", "center", "right"] as const

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly T[]
  onChange: (v: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-neutral-300">{label}</legend>
      <div
        className="grid gap-1 rounded-lg border border-white/[0.08] p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={value === o}
            onClick={() => onChange(o)}
            className="rounded-md py-1.5 text-xs tracking-normal text-muted normal-case aria-pressed:bg-paper aria-pressed:text-neutral-950"
          >
            {o[0].toUpperCase() + o.slice(1)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Range(p: {
  label: string
  value: number
  min: number
  max: number
  unit: string
  note?: string
  onChange: (v: number) => void
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 flex justify-between text-neutral-300">
        {p.label}
        <span className="text-neutral-500 tabular-nums">{p.note ?? `${p.value}${p.unit}`}</span>
      </span>
      <input
        type="range"
        min={p.min}
        max={p.max}
        value={p.value}
        onChange={(e) => p.onChange(Number(e.target.value))}
        className="w-full accent-[#f4efe6]"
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
  const icon =
    "rounded-md border border-white/[0.08] p-1.5 text-paper hover:bg-white/5 disabled:opacity-30"
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-sm font-semibold text-paper">{p.title}</p>
      <div className="flex gap-1">
        <button
          type="button"
          aria-label="Move up"
          title="Move up"
          onClick={() => p.onMove(-1)}
          className={icon}
        >
          <ArrowUp size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Move down"
          title="Move down"
          onClick={() => p.onMove(1)}
          className={icon}
        >
          <ArrowDown size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Duplicate"
          title="Duplicate"
          onClick={p.onDuplicate}
          className={icon}
        >
          <Copy size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Delete"
          title="Delete"
          onClick={p.onDelete}
          className={`${icon} hover:text-red-300`}
        >
          <Trash size={14} aria-hidden="true" />
        </button>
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
          Behind every section. Click a section or layer to change it instead.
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
        Add gradients or fill images to layer over the section's colour. Text, buttons and images
        sit on top.
      </p>
      <label className="flex items-center justify-between gap-3 text-sm text-neutral-300">
        See-through (no colour)
        <input
          type="checkbox"
          checked={!s.color}
          onChange={(e) => onChange({ ...s, color: e.target.checked ? "" : "#111111" })}
          className="size-4 accent-[#f4efe6]"
        />
      </label>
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
        options={["top", "middle", "bottom"] as const}
        onChange={(valign) => onChange({ ...s, valign })}
      />
      <Range
        label="Padding"
        value={s.padding}
        min={0}
        max={120}
        unit="px"
        onChange={(padding) => onChange({ ...s, padding }, `p-${s.id}`)}
      />
    </>
  )
}

function LayerSettings({
  layer: l,
  urls,
  onChange,
  onUpload,
  onMove,
  onDuplicate,
  onDelete,
}: {
  layer: Layer
  urls: Record<string, string>
  onChange: (l: Layer, key?: string) => void
  onUpload: (file: File, done: (id: Id<"_storage">) => void) => void
  onMove: (dir: -1 | 1) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const k = (field: string) => `${l.id}-${field}`
  const space = (space: number) => onChange({ ...l, space } as Layer, k("space"))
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
          <Segmented
            label="Alignment"
            value={l.align}
            options={ALIGNS}
            onChange={(align) => onChange({ ...l, align })}
          />
          <Range label="Space above" value={l.space} min={0} max={160} unit="px" onChange={space} />
        </>
      )}

      {l.kind === "image" && (
        <>
          <ImagePicker
            label={l.imageId && urls[l.imageId] ? "Replace image" : "Image"}
            onUpload={(file) => onUpload(file, (imageId) => onChange({ ...l, imageId }))}
          />
          <label className="flex items-center justify-between gap-3 text-sm text-neutral-300">
            Fill the section (behind content)
            <input
              type="checkbox"
              checked={l.fill}
              onChange={(e) => onChange({ ...l, fill: e.target.checked })}
              className="size-4 accent-[#f4efe6]"
            />
          </label>
          {!l.fill && (
            <>
              <Range
                label="Width"
                value={l.width}
                min={10}
                max={100}
                unit="%"
                onChange={(width) => onChange({ ...l, width }, k("width"))}
              />
              <Segmented
                label="Alignment"
                value={l.align}
                options={ALIGNS}
                onChange={(align) => onChange({ ...l, align })}
              />
              <Field label="Link (optional)">
                <Input
                  type="url"
                  placeholder="https://"
                  value={l.href}
                  onChange={(e) => onChange({ ...l, href: e.target.value }, k("href"))}
                />
              </Field>
              <Range
                label="Space above"
                value={l.space}
                min={0}
                max={160}
                unit="px"
                onChange={space}
              />
            </>
          )}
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
          <Segmented
            label="Alignment"
            value={l.align}
            options={ALIGNS}
            onChange={(align) => onChange({ ...l, align })}
          />
          <Range label="Space above" value={l.space} min={0} max={160} unit="px" onChange={space} />
        </>
      )}

      {l.kind === "gradient" && (
        <>
          <p className="text-xs text-neutral-500">
            Covers the whole section. Drag it above an image in Layers to sit on top of it.
          </p>
          <ColorField
            label="From"
            value={l.from}
            onChange={(from) => onChange({ ...l, from }, k("from"))}
          />
          <Range
            label="From opacity"
            value={l.fromOpacity}
            min={0}
            max={100}
            unit="%"
            note={l.fromOpacity === 0 ? "Clear" : undefined}
            onChange={(fromOpacity) => onChange({ ...l, fromOpacity }, k("from-o"))}
          />
          <ColorField label="To" value={l.to} onChange={(to) => onChange({ ...l, to }, k("to"))} />
          <Range
            label="To opacity"
            value={l.toOpacity}
            min={0}
            max={100}
            unit="%"
            note={l.toOpacity === 0 ? "Clear" : undefined}
            onChange={(toOpacity) => onChange({ ...l, toOpacity }, k("to-o"))}
          />
          <Range
            label="Direction"
            value={l.angle}
            min={0}
            max={360}
            unit="°"
            onChange={(angle) => onChange({ ...l, angle }, k("angle"))}
          />
        </>
      )}
    </>
  )
}
