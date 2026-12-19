import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  CursorClick,
  Image as ImageIcon,
  Rectangle,
  TextT,
  Trash,
  type Icon,
} from "@phosphor-icons/react"
import { useMutation, useQuery } from "convex/react"
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from "react"
import { Link, useParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import {
  designHtml,
  FONT_NAMES,
  type Background,
  type Block,
  type BlockKind,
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

// The email builder: drag blocks from the left into the email, drag them to reorder,
// and set each one up on the right. What you see matches what's sent (designHtml).
export default function EmailEditor() {
  const id = useParams().id as Id<"emailDesigns">
  const design = useQuery(api.emailDesigns.get, { id })
  if (design === undefined) return <Loading />
  if (design === null) return <NotFound what="email" />
  return <Editor key={design._id} design={design} />
}

const PALETTE: { kind: BlockKind; name: string; icon: Icon; hint: string }[] = [
  { kind: "text", name: "Text", icon: TextT, hint: "In the emails' fonts" },
  { kind: "image", name: "Image", icon: ImageIcon, hint: "Upload a photo" },
  { kind: "button", name: "Button", icon: CursorClick, hint: "The site's pill button" },
  { kind: "gradient", name: "Gradient", icon: Rectangle, hint: "Any two colours" },
]

const newId = () => crypto.randomUUID()

function newBlock(kind: BlockKind): Block {
  switch (kind) {
    case "text":
      return {
        id: newId(),
        kind,
        text: "Your text here",
        font: "body",
        size: 16,
        color: "#d9d4cb",
        align: "left",
        space: 24,
      }
    case "image":
      return { id: newId(), kind, width: 100, align: "center", href: "", space: 24 }
    case "button":
      return { id: newId(), kind, label: "Get tickets", href: "", align: "center", space: 32 }
    case "gradient":
      return {
        id: newId(),
        kind,
        from: "#e76624",
        to: "#9887ef",
        angle: 90,
        height: 120,
        space: 24,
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

function Editor({ design }: { design: Design }) {
  const save = useMutation(api.emailDesigns.save)
  const upload = useUploadImage()
  const [name, setName] = useState(design.name)
  const [subject, setSubject] = useState(design.subject)
  const [background, setBackground] = useState<Background>(design.background)
  const [blocks, setBlocks] = useState<Block[]>(design.blocks)
  const [urls, setUrls] = useState<Record<string, string>>(design.imageUrls)
  const [selected, setSelected] = useState<string | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const canvas = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v)
      setDirty(true)
      setStatus(null)
    }
  // Always from the latest list, so quick changes in a row never drop one.
  const edit = (fn: (list: Block[]) => Block[]) => {
    setBlocks(fn)
    setDirty(true)
    setStatus(null)
  }
  const setAll = (next: Block[]) => edit(() => next)
  const current = blocks.find((b) => b.id === selected) ?? null
  const update = (block: Block) => edit((list) => list.map((b) => (b.id === block.id ? block : b)))

  function insert(kind: BlockKind, at: number) {
    const block = newBlock(kind)
    edit((list) => [...list.slice(0, at), block, ...list.slice(at)])
    setSelected(block.id)
  }
  function move(blockId: string, to: number) {
    edit((list) => {
      const from = list.findIndex((b) => b.id === blockId)
      if (from < 0) return list
      const next = list.filter((b) => b.id !== blockId)
      next.splice(to > from ? to - 1 : to, 0, list[from])
      return next
    })
  }

  // Where a drop lands: before the first block whose middle is below the pointer.
  function indexAt(y: number) {
    const items = [...(canvas.current?.querySelectorAll<HTMLElement>("[data-block]") ?? [])]
    const i = items.findIndex((el) => {
      const r = el.getBoundingClientRect()
      return y < r.top + r.height / 2
    })
    return i < 0 ? items.length : i
  }
  const onDragOver = (e: DragEvent) => {
    if (![...e.dataTransfer.types].some((t) => t.startsWith("application/x-email"))) return
    e.preventDefault()
    setDropAt(indexAt(e.clientY))
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    const at = indexAt(e.clientY)
    const kind = e.dataTransfer.getData("application/x-email-new") as BlockKind
    const moving = e.dataTransfer.getData("application/x-email-move")
    if (kind) insert(kind, at)
    else if (moving) move(moving, at)
    setDropAt(null)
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
      designHtml({
        subject,
        background,
        blocks,
        imageUrl: (imageId) => (imageId ? (urls[imageId] ?? null) : null),
        movie: "Ratatouille",
        link: "#",
        siteUrl: window.location.origin,
      }),
    [subject, background, blocks, urls],
  )

  const bgImage = background.imageId ? urls[background.imageId] : undefined

  return (
    <div className="space-y-5">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500&family=Fira+Sans:wght@400;700;900&family=Playfair+Display:ital,wght@1,500&display=swap"
      />
      <div className="flex flex-wrap items-end gap-3">
        <Link
          to="/admin/email-builder"
          className="mb-2.5 inline-flex items-center gap-1.5 text-sm text-muted hover:text-paper"
        >
          <ArrowLeft size={14} aria-hidden="true" /> Email builder
        </Link>
        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
          <Field label="Email name">
            <Input value={name} maxLength={120} onChange={(e) => change(setName)(e.target.value)} />
          </Field>
          <Field label="Subject line" hint="Use {movie} for the movie's name">
            <Input
              value={subject}
              maxLength={200}
              onChange={(e) => change(setSubject)(e.target.value)}
            />
          </Field>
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
              await save({ id: design._id, name, subject, background, blocks })
              setDirty(false)
              setStatus("Saved.")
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
      <p role="status" className="sr-only">
        {status}
      </p>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <aside aria-label="Blocks" className="space-y-2 lg:col-span-2">
          <p className="text-sm text-neutral-400">
            <span className="font-semibold text-paper">Blocks</span> · drag into the email, or click
            to add
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PALETTE.map((p) => (
              <button
                key={p.kind}
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-email-new", p.kind)
                  e.dataTransfer.effectAllowed = "copy"
                }}
                onDragEnd={() => setDropAt(null)}
                onClick={() => {
                  const at = current ? blocks.indexOf(current) + 1 : blocks.length
                  insert(p.kind, at)
                }}
                className="flex cursor-grab items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 text-left tracking-normal normal-case transition-[background-color,scale] duration-150 hover:bg-white/[0.06] active:scale-[0.97] active:cursor-grabbing"
              >
                <p.icon size={18} aria-hidden="true" className="shrink-0 text-paper" />
                <span>
                  <span className="block text-sm text-paper">{p.name}</span>
                  <span className="block text-xs text-neutral-500">{p.hint}</span>
                </span>
              </button>
            ))}
          </div>
        </aside>

        <div className="min-w-0 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#08090b] p-4">
          {/* Clicking the email's empty space picks the background to edit. */}
          <div
            ref={canvas}
            role="list"
            aria-label="Email"
            onDragOver={onDragOver}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropAt(null)
            }}
            onDrop={onDrop}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelected(null)
            }}
            className={`mx-auto min-h-[32rem] w-[600px] max-w-full pt-8 pb-12 ${selected === null ? "outline-2 outline-offset-2 outline-paper/40" : ""}`}
            style={{
              backgroundColor: background.color,
              backgroundImage: bgImage ? `url('${bgImage}')` : undefined,
              backgroundSize: "cover",
              backgroundPosition: "center top",
            }}
          >
            {blocks.length === 0 && dropAt === null && (
              <p className="pointer-events-none px-8 pt-24 text-center text-sm text-neutral-500">
                Drag blocks here from the left.
              </p>
            )}
            {blocks.map((b, i) => (
              <div key={b.id} role="listitem" data-block>
                {dropAt === i && <DropLine />}
                <div
                  draggable
                  tabIndex={0}
                  aria-label={`${PALETTE.find((p) => p.kind === b.kind)?.name} block`}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-email-move", b.id)
                    e.dataTransfer.effectAllowed = "move"
                  }}
                  onDragEnd={() => setDropAt(null)}
                  onClick={() => setSelected(b.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      setSelected(b.id)
                    }
                  }}
                  className={`relative cursor-grab outline-2 -outline-offset-1 active:cursor-grabbing ${selected === b.id ? "outline-[#338ced]" : "outline-transparent hover:outline-white/25"}`}
                  style={{ paddingTop: b.space }}
                >
                  <BlockView block={b} urls={urls} />
                </div>
              </div>
            ))}
            {dropAt === blocks.length && <DropLine />}
            <div className="flex justify-center px-8 pt-12">
              <img src="/email-wordmark.png" alt="Scenes & Supper" width={160} />
            </div>
          </div>
        </div>

        <aside
          aria-label="Settings"
          className="space-y-4 rounded-lg border border-white/[0.08] p-4 lg:sticky lg:top-22"
        >
          {current ? (
            <BlockSettings
              key={current.id}
              block={current}
              urls={urls}
              onChange={update}
              onUpload={uploadImage}
              index={blocks.indexOf(current)}
              count={blocks.length}
              onMove={(to) => move(current.id, to)}
              onDuplicate={() => {
                const copy = { ...current, id: newId() }
                const at = blocks.indexOf(current) + 1
                setAll([...blocks.slice(0, at), copy, ...blocks.slice(at)])
                setSelected(copy.id)
              }}
              onDelete={() => {
                setAll(blocks.filter((b) => b.id !== current.id))
                setSelected(null)
              }}
            />
          ) : (
            <BackgroundSettings
              background={background}
              imageUrl={bgImage}
              onChange={change(setBackground)}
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
            className="flex h-[90vh] w-[640px] max-w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-black"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3">
              <p className="truncate text-sm text-paper">
                {subject.replaceAll("{movie}", "Ratatouille") || "No subject yet"}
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

function DropLine() {
  return <div aria-hidden="true" className="mx-8 my-1 h-0.5 rounded-full bg-[#338ced]" />
}

// The block as it looks in the email (same styles as designHtml).
function BlockView({ block: b, urls }: { block: Block; urls: Record<string, string> }) {
  const pad = "px-8"
  switch (b.kind) {
    case "text":
      return (
        <p
          className={`${pad} whitespace-pre-line`}
          style={{ ...FONT_CSS[b.font], fontSize: b.size, color: b.color, textAlign: b.align }}
        >
          {b.text.replaceAll("{movie}", "Ratatouille")}
        </p>
      )
    case "image": {
      const url = b.imageId ? urls[b.imageId] : undefined
      return (
        <div className={pad} style={{ textAlign: b.align }}>
          {url ? (
            <img
              src={url}
              alt=""
              draggable={false}
              className="inline-block h-auto max-w-full"
              style={{ width: `${b.width}%` }}
            />
          ) : (
            <div className="grid h-32 place-items-center rounded border border-dashed border-white/25 text-sm text-neutral-400">
              Choose an image on the right
            </div>
          )}
        </div>
      )
    }
    case "button":
      return (
        <div className={pad} style={{ textAlign: b.align }}>
          <span className="inline-block rounded-full bg-[#f4efe6] px-9 py-4 font-['Fira_Sans',Arial,sans-serif] text-sm font-bold tracking-[0.06em] text-[#0a0a0a] uppercase">
            {b.label.replaceAll("{movie}", "Ratatouille") || "Button"}
          </span>
        </div>
      )
    case "gradient":
      return (
        <div className={pad}>
          <div
            className="rounded-xl"
            style={{
              height: Math.max(4, b.height),
              backgroundImage: `linear-gradient(${b.angle}deg, ${b.from}, ${b.to})`,
            }}
          />
        </div>
      )
  }
}

const ALIGNS = ["left", "center", "right"] as const

type AlignValue = (typeof ALIGNS)[number]

function Align({ value, onChange }: { value: AlignValue; onChange: (v: AlignValue) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-neutral-300">Alignment</legend>
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] p-1">
        {ALIGNS.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={value === a}
            onClick={() => onChange(a)}
            className="rounded-md py-1.5 text-xs tracking-normal text-muted normal-case aria-pressed:bg-paper aria-pressed:text-neutral-950"
          >
            {a[0].toUpperCase() + a.slice(1)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Range({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  unit: string
  onChange: (v: number) => void
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 flex justify-between text-neutral-300">
        {label}
        <span className="text-neutral-500 tabular-nums">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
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
  hasImage,
  onUpload,
  onRemove,
}: {
  label: string
  hasImage: boolean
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
      {hasImage && onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="text-xs text-muted normal-case underline"
        >
          Remove image
        </button>
      )}
    </div>
  )
}

function BackgroundSettings({
  background,
  imageUrl,
  onChange,
  onUpload,
}: {
  background: Background
  imageUrl?: string
  onChange: (b: Background) => void
  onUpload: (file: File, done: (id: Id<"_storage">) => void) => void
}) {
  return (
    <>
      <div>
        <p className="text-sm font-semibold text-paper">Background</p>
        <p className="mt-1 text-xs text-neutral-500">
          Click a block in the email to change it. Click the email's empty space to come back here.
        </p>
      </div>
      <ColorField
        label="Colour"
        value={background.color}
        onChange={(color) => onChange({ ...background, color })}
      />
      <ImagePicker
        label="Image (covers the colour)"
        hasImage={!!imageUrl}
        onUpload={(file) => onUpload(file, (imageId) => onChange({ ...background, imageId }))}
        onRemove={() => onChange({ color: background.color })}
      />
    </>
  )
}

function BlockSettings({
  block,
  urls,
  onChange,
  onUpload,
  index,
  count,
  onMove,
  onDuplicate,
  onDelete,
}: {
  block: Block
  urls: Record<string, string>
  onChange: (b: Block) => void
  onUpload: (file: File, done: (id: Id<"_storage">) => void) => void
  index: number
  count: number
  onMove: (to: number) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const b = block
  const icon =
    "rounded-md border border-white/[0.08] p-1.5 text-paper hover:bg-white/5 disabled:opacity-30"
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-paper">
          {PALETTE.find((p) => p.kind === b.kind)?.name}
        </p>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label="Move up"
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
            className={icon}
          >
            <ArrowUp size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Move down"
            disabled={index === count - 1}
            onClick={() => onMove(index + 2)}
            className={icon}
          >
            <ArrowDown size={14} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Duplicate" onClick={onDuplicate} className={icon}>
            <Copy size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Delete block"
            onClick={onDelete}
            className={`${icon} hover:text-red-300`}
          >
            <Trash size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {b.kind === "text" && (
        <>
          <Field label="Text" hint="Use {movie} for the movie's name">
            <Textarea
              rows={4}
              value={b.text}
              maxLength={5000}
              onChange={(e) => onChange({ ...b, text: e.target.value })}
            />
          </Field>
          <Field label="Style">
            <Select
              value={b.font}
              onChange={(e) => onChange({ ...b, font: e.target.value as typeof b.font })}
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
            value={b.size}
            min={10}
            max={72}
            unit="px"
            onChange={(size) => onChange({ ...b, size })}
          />
          <ColorField
            label="Colour"
            value={b.color}
            onChange={(color) => onChange({ ...b, color })}
          />
          <Align value={b.align} onChange={(align) => onChange({ ...b, align })} />
        </>
      )}

      {b.kind === "image" && (
        <>
          <ImagePicker
            label={b.imageId && urls[b.imageId] ? "Replace image" : "Image"}
            hasImage={!!b.imageId}
            onUpload={(file) => onUpload(file, (imageId) => onChange({ ...b, imageId }))}
          />
          <Range
            label="Width"
            value={b.width}
            min={10}
            max={100}
            unit="%"
            onChange={(width) => onChange({ ...b, width })}
          />
          <Align value={b.align} onChange={(align) => onChange({ ...b, align })} />
          <Field label="Link (optional)">
            <Input
              type="url"
              placeholder="https://"
              value={b.href}
              onChange={(e) => onChange({ ...b, href: e.target.value })}
            />
          </Field>
        </>
      )}

      {b.kind === "button" && (
        <>
          <Field label="Text">
            <Input
              value={b.label}
              maxLength={60}
              onChange={(e) => onChange({ ...b, label: e.target.value })}
            />
          </Field>
          <Field label="Goes to">
            <Select
              value={b.href ? "url" : "role"}
              onChange={(e) => onChange({ ...b, href: e.target.value === "url" ? "https://" : "" })}
            >
              <option value="role">This email's link (from its role)</option>
              <option value="url">A web address</option>
            </Select>
          </Field>
          {b.href ? (
            <Field label="Web address">
              <Input
                type="url"
                value={b.href}
                onChange={(e) => onChange({ ...b, href: e.target.value })}
              />
            </Field>
          ) : (
            <p className="text-xs text-neutral-500">
              For example the ticket page for Ticket confirmation, or the experience page for New
              experience alert.
            </p>
          )}
          <Align value={b.align} onChange={(align) => onChange({ ...b, align })} />
        </>
      )}

      {b.kind === "gradient" && (
        <>
          <ColorField label="From" value={b.from} onChange={(from) => onChange({ ...b, from })} />
          <ColorField label="To" value={b.to} onChange={(to) => onChange({ ...b, to })} />
          <Range
            label="Direction"
            value={b.angle}
            min={0}
            max={360}
            unit="°"
            onChange={(angle) => onChange({ ...b, angle })}
          />
          <Range
            label="Height"
            value={b.height}
            min={4}
            max={400}
            unit="px"
            onChange={(height) => onChange({ ...b, height })}
          />
        </>
      )}

      <Range
        label="Space above"
        value={b.space}
        min={0}
        max={120}
        unit="px"
        onChange={(space) => onChange({ ...b, space })}
      />
    </>
  )
}
