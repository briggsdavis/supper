import { Plus, Trash } from "@phosphor-icons/react"
import { Image as ImageIcon, Sparkle } from "@phosphor-icons/react"
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import type { Id } from "../../../convex/_generated/dataModel"
import type { Gradient, Item, Section } from "../../../convex/emailDesign.ts"
import { Button } from "../../components/ui.tsx"
import { ColorField, ImagePicker, Range, Toggle } from "./email-controls.tsx"

// Gradients over a photo. They're drawn into a copy of the photo (bake), so the email only
// ever sends one flat image and no email app can break them. The tool previews with the
// same drawing code, so what you see is what's saved.

type Uploader = (file: File) => Promise<{ id?: Id<"_storage">; url: string | null }>
type Picture = { imageId?: Id<"_storage">; bakedId?: Id<"_storage">; gradients?: Gradient[] }

const newId = () => crypto.randomUUID()

export function newGradient(): Gradient {
  return {
    id: newId(),
    from: "#000000",
    fromAlpha: 80,
    to: "#000000",
    toAlpha: 0,
    x1: 0.5,
    y1: 1,
    x2: 0.5,
    y2: 0.35,
  }
}

const rgba = (hex: string, alpha: number) => {
  const h = hex.replace("#", "")
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6)
  const n = parseInt(full, 16) || 0
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha / 100})`
}

const loaded = new Map<string, Promise<HTMLImageElement>>()
function loadImage(url: string) {
  let p = loaded.get(url)
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = "anonymous"
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error("Couldn't load the photo."))
      img.src = url
    })
    loaded.set(url, p)
  }
  return p
}

// The part of the photo the email shows: all of it, or the middle cut to a shape
// (height as a share of the width).
function crop(img: HTMLImageElement, ratio: number | undefined) {
  const w = img.naturalWidth
  const h = img.naturalHeight
  if (!ratio) return { sx: 0, sy: 0, sw: w, sh: h }
  if (h / w > ratio) {
    const sh = w * ratio
    return { sx: 0, sy: (h - sh) / 2, sw: w, sh }
  }
  const sw = h / ratio
  return { sx: (w - sw) / 2, sy: 0, sw, sh: h }
}

function draw(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  gradients: Gradient[],
  ratio: number | undefined,
  maxWidth: number,
) {
  const { sx, sy, sw, sh } = crop(img, ratio)
  const scale = Math.min(1, maxWidth / sw)
  const W = Math.round(sw * scale)
  const H = Math.round(sh * scale)
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H)
  for (const g of gradients) {
    const fill = ctx.createLinearGradient(g.x1 * W, g.y1 * H, g.x2 * W, g.y2 * H)
    fill.addColorStop(0, rgba(g.from, g.fromAlpha))
    fill.addColorStop(1, rgba(g.to, g.toAlpha))
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, W, H)
  }
}

// Draws the photo with its gradients and uploads the result.
export async function bake(
  url: string,
  gradients: Gradient[],
  ratio: number | undefined,
  upload: Uploader,
) {
  const img = await loadImage(url)
  const canvas = document.createElement("canvas")
  draw(canvas, img, gradients, ratio, 1600)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9))
  if (!blob) throw new Error("Couldn't save the gradient.")
  return upload(new File([blob], "photo.jpg", { type: "image/jpeg" }))
}

// Before saving: any photo with gradients but no saved copy (its photo or shape changed)
// gets one.
export async function bakeMissing(
  sections: Section[],
  urls: Record<string, string>,
  upload: Uploader,
  addUrl: (id: string, url: string) => void,
) {
  const redo = async <T extends Picture>(p: T, ratio?: number): Promise<T> => {
    if (!p.gradients?.length || p.bakedId || !p.imageId || !urls[p.imageId]) return p
    const up = await bake(urls[p.imageId], p.gradients, ratio, upload)
    if (!up.id) return p
    if (up.url) addUrl(up.id, up.url)
    return { ...p, bakedId: up.id }
  }
  const out: Section[] = []
  for (const s of sections) {
    const layers = []
    for (const l of s.layers)
      layers.push(l.kind === "image" ? await redo(l, l.ratio || undefined) : l)
    out.push({ ...(await redo(s)), layers })
  }
  return out
}

// A photo's settings change: the saved copy no longer matches, so it's dropped.
export const unbaked = <T extends Picture>(p: T): T => ({ ...p, bakedId: undefined })

type ImageItem = Extract<Item, { kind: "image" }>
export const pictureRatio = (p: Section | ImageItem) =>
  "kind" in p ? p.ratio || undefined : undefined

// The gradient tool: the photo with its gradients, handles to drag each fade's start and
// end, and a list of fades with their colours.
export function GradientDialog({
  url,
  ratio,
  initial,
  onApply,
  onClose,
}: {
  url: string
  ratio: number | undefined
  initial: Gradient[]
  onApply: (gradients: Gradient[]) => Promise<void>
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [list, setList] = useState<Gradient[]>(initial.length ? initial : [newGradient()])
  const [picked, setPicked] = useState<string | null>(list[0]?.id ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ref.current?.showModal()
    loadImage(url).then(setImg, (e: Error) => setError(e.message))
  }, [url])

  useEffect(() => {
    if (img && canvas.current) draw(canvas.current, img, list, ratio, 1200)
  }, [img, list, ratio])

  const edit = (id: string, fn: (g: Gradient) => Gradient) =>
    setList((l) => l.map((g) => (g.id === id ? fn(g) : g)))
  const g = list.find((x) => x.id === picked) ?? null
  const box = img && crop(img, ratio)
  const aspect = box ? box.sw / box.sh : 1.5

  // Angle in degrees, measured on the photo as shown (0 is left to right, 90 top to bottom).
  const angleOf = (x: Gradient) =>
    Math.round((Math.atan2((x.y2 - x.y1) / aspect, x.x2 - x.x1) * 180) / Math.PI + 360) % 360
  const setAngle = (x: Gradient, deg: number) => {
    const mx = (x.x1 + x.x2) / 2
    const my = (x.y1 + x.y2) / 2
    const dx = x.x2 - x.x1
    const dy = (x.y2 - x.y1) / aspect
    const half = Math.hypot(dx, dy) / 2 || 0.25
    const a = (deg * Math.PI) / 180
    const cx = Math.cos(a) * half
    const cy = Math.sin(a) * half * aspect
    return { ...x, x1: mx - cx, y1: my - cy, x2: mx + cx, y2: my + cy }
  }

  function drag(e: ReactPointerEvent, end: 1 | 2) {
    if (!g) return
    e.preventDefault()
    const frame = (e.currentTarget as SVGElement).ownerSVGElement!.getBoundingClientRect()
    const handle = e.currentTarget as SVGElement
    handle.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      // Handles may go past the photo's edges, for fades that start or end outside it.
      const x = Math.max(-0.5, Math.min(1.5, (ev.clientX - frame.left) / frame.width))
      const y = Math.max(-0.5, Math.min(1.5, (ev.clientY - frame.top) / frame.height))
      edit(g.id, (o) => (end === 1 ? { ...o, x1: x, y1: y } : { ...o, x2: x, y2: y }))
    }
    const up = () => {
      handle.removeEventListener("pointermove", move)
      handle.removeEventListener("pointerup", up)
    }
    handle.addEventListener("pointermove", move)
    handle.addEventListener("pointerup", up)
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label="Gradients"
      className="m-auto w-[min(64rem,calc(100vw-2rem))] rounded-xl border border-white/10 bg-neutral-950 p-0 text-paper backdrop:bg-black/80"
    >
      <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="grid place-items-center rounded-lg bg-black/60 p-6">
          <div
            className="relative"
            style={{ aspectRatio: aspect, width: `min(100%, calc(70vh * ${aspect}))` }}
          >
            <canvas ref={canvas} className="block h-full w-full" />
            {g && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full overflow-visible"
              >
                <line
                  x1={g.x1 * 100}
                  y1={g.y1 * 100}
                  x2={g.x2 * 100}
                  y2={g.y2 * 100}
                  stroke="white"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  vectorEffect="non-scaling-stroke"
                />
                {([1, 2] as const).map((end) => (
                  <g key={end}>
                    <ellipse
                      cx={(end === 1 ? g.x1 : g.x2) * 100}
                      cy={(end === 1 ? g.y1 : g.y2) * 100}
                      rx={1.6}
                      ry={1.6 * aspect}
                      fill={end === 1 ? g.from : g.to}
                      stroke="white"
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                      className="cursor-grab"
                      onPointerDown={(e) => drag(e, end)}
                    >
                      <title>{end === 1 ? "Start: drag to move" : "End: drag to move"}</title>
                    </ellipse>
                  </g>
                ))}
              </svg>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col gap-4">
          <div>
            <p className="text-sm font-semibold text-paper">Gradients</p>
            <p className="mt-1 text-xs text-neutral-500">
              Drag the two dots on the photo to set where each fade starts and ends. Saved into the
              photo, so every email app shows it.
            </p>
          </div>
          <ul className="space-y-1.5">
            {list.map((x, i) => (
              <li key={x.id}>
                <div
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${x.id === picked ? "border-[#338ced]/70 bg-white/[0.04]" : "border-white/[0.08]"}`}
                >
                  <button
                    type="button"
                    onClick={() => setPicked(x.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-sm tracking-normal text-paper normal-case"
                  >
                    <span
                      aria-hidden="true"
                      className="h-4 w-10 shrink-0 rounded-sm border border-white/20"
                      style={{
                        background: `linear-gradient(90deg, ${rgba(x.from, x.fromAlpha)}, ${rgba(x.to, x.toAlpha)}), repeating-conic-gradient(#666 0 25%, #999 0 50%) 0 0/8px 8px`,
                      }}
                    />
                    Gradient {i + 1}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete gradient ${i + 1}`}
                    title="Delete"
                    onClick={() => {
                      setList((l) => l.filter((o) => o.id !== x.id))
                      if (picked === x.id) setPicked(list.find((o) => o.id !== x.id)?.id ?? null)
                    }}
                    className="rounded p-1 text-muted hover:text-red-300"
                  >
                    <Trash size={14} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              const n = newGradient()
              setList((l) => [...l, n])
              setPicked(n.id)
            }}
            className="inline-flex items-center gap-1.5 self-start text-sm tracking-normal text-paper normal-case hover:underline"
          >
            <Plus size={14} aria-hidden="true" /> Add gradient
          </button>

          {g && (
            <div className="space-y-3 border-t border-white/[0.08] pt-4">
              <ColorField
                label="Start colour"
                value={g.from}
                onChange={(from) => edit(g.id, (o) => ({ ...o, from }))}
              />
              <Range
                label="Start opacity"
                value={g.fromAlpha}
                min={0}
                max={100}
                unit="%"
                onChange={(fromAlpha) => edit(g.id, (o) => ({ ...o, fromAlpha }))}
              />
              <Toggle
                label="Fade to transparent"
                checked={g.toAlpha === 0}
                onChange={(on) =>
                  edit(g.id, (o) => ({ ...o, toAlpha: on ? 0 : 100, to: on ? o.from : o.to }))
                }
              />
              {g.toAlpha > 0 && (
                <>
                  <ColorField
                    label="End colour"
                    value={g.to}
                    onChange={(to) => edit(g.id, (o) => ({ ...o, to }))}
                  />
                  <Range
                    label="End opacity"
                    value={g.toAlpha}
                    min={1}
                    max={100}
                    unit="%"
                    onChange={(toAlpha) => edit(g.id, (o) => ({ ...o, toAlpha }))}
                  />
                </>
              )}
              <Range
                label="Angle"
                value={angleOf(g)}
                min={0}
                max={359}
                unit="°"
                onChange={(deg) => edit(g.id, (o) => setAngle(o, deg))}
              />
            </div>
          )}

          {error && <p className="text-sm text-red-300">{error}</p>}
          <div className="mt-auto flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy || !img}
              onClick={async () => {
                setBusy(true)
                setError(null)
                try {
                  await onApply(list)
                  ref.current?.close()
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Couldn't save the gradient.")
                } finally {
                  setBusy(false)
                }
              }}
            >
              {busy ? "Saving…" : "Apply"}
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  )
}

// A photo field: the photo, a button to add or replace it, and the gradient tool.
export function PictureControls<T extends Picture>({
  label,
  picture,
  ratio,
  urls,
  upload,
  addUrl,
  onChange,
  onRemove,
  onError,
}: {
  label: string
  picture: T
  ratio: number | undefined
  urls: Record<string, string>
  upload: Uploader
  addUrl: (id: string, url: string) => void
  onChange: (p: T) => void
  onRemove?: () => void
  onError: (message: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const raw = picture.imageId ? urls[picture.imageId] : undefined
  const shown = (picture.bakedId && urls[picture.bakedId]) || raw
  const count = picture.gradients?.length ?? 0

  const bakeInto = async (p: T, url: string) => {
    if (!p.gradients?.length) return { ...p, bakedId: undefined }
    const up = await bake(url, p.gradients, ratio, upload)
    if (up.id && up.url) addUrl(up.id, up.url)
    return { ...p, bakedId: up.id }
  }

  return (
    <div className="space-y-2.5">
      {shown && (
        <img
          src={shown}
          alt=""
          className="max-h-36 w-full rounded-md border border-white/[0.08] object-cover"
        />
      )}
      <ImagePicker
        label={raw ? `Replace ${label.toLowerCase()}` : label}
        onUpload={async (file) => {
          setBusy(true)
          try {
            const up = await upload(file)
            if (!up.id || !up.url) return
            addUrl(up.id, up.url)
            onChange(await bakeInto({ ...picture, imageId: up.id }, up.url))
          } catch (e) {
            onError(e instanceof Error ? e.message : "Upload failed")
          } finally {
            setBusy(false)
          }
        }}
        onRemove={raw && onRemove ? onRemove : undefined}
      />
      {raw && (
        <button
          type="button"
          disabled={busy}
          onClick={() => setOpen(true)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-sm tracking-normal text-paper normal-case hover:bg-white/5 disabled:opacity-40"
        >
          <Sparkle size={14} aria-hidden="true" />
          {count ? `Gradients (${count})` : "Add a gradient"}
        </button>
      )}
      {busy && <p className="text-xs text-neutral-500">Saving the photo…</p>}
      {open && raw && (
        <GradientDialog
          url={raw}
          ratio={ratio}
          initial={picture.gradients ?? []}
          onClose={() => setOpen(false)}
          onApply={async (gradients) => onChange(await bakeInto({ ...picture, gradients }, raw))}
        />
      )}
    </div>
  )
}

// Compact photo actions for the click-to-edit email: replace the photo, its gradients, and
// remove it. Used in the small menus on photos and section backgrounds.
export function PictureMenu<T extends Picture>({
  picture,
  ratio,
  urls,
  upload,
  addUrl,
  onChange,
  onRemove,
  onError,
}: {
  picture: T
  ratio: number | undefined
  urls: Record<string, string>
  upload: Uploader
  addUrl: (id: string, url: string) => void
  onChange: (p: T) => void
  onRemove?: () => void
  onError: (message: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const raw = picture.imageId ? urls[picture.imageId] : undefined
  const count = picture.gradients?.length ?? 0
  const bakeInto = async (p: T, url: string) => {
    if (!p.gradients?.length) return { ...p, bakedId: undefined }
    const up = await bake(url, p.gradients, ratio, upload)
    if (up.id && up.url) addUrl(up.id, up.url)
    return { ...p, bakedId: up.id }
  }
  const item =
    "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm tracking-normal text-paper normal-case hover:bg-white/[0.06] disabled:opacity-40"
  return (
    <div className="space-y-0.5">
      <label className={`${item} cursor-pointer`}>
        <ImageIcon size={15} aria-hidden="true" />
        {busy ? "Saving the photo…" : raw ? "Replace photo" : "Add a photo"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ""
            if (!file) return
            setBusy(true)
            try {
              const up = await upload(file)
              if (!up.id || !up.url) return
              addUrl(up.id, up.url)
              onChange(await bakeInto({ ...picture, imageId: up.id }, up.url))
            } catch (err) {
              onError(err instanceof Error ? err.message : "Upload failed")
            } finally {
              setBusy(false)
            }
          }}
        />
      </label>
      {raw && (
        <button type="button" disabled={busy} onClick={() => setOpen(true)} className={item}>
          <Sparkle size={15} aria-hidden="true" />
          {count ? `Gradients (${count})` : "Add a gradient"}
        </button>
      )}
      {raw && onRemove && (
        <button
          type="button"
          disabled={busy}
          onClick={onRemove}
          className={`${item} hover:text-red-300`}
        >
          <Trash size={15} aria-hidden="true" />
          Remove photo
        </button>
      )}
      {open && raw && (
        <GradientDialog
          url={raw}
          ratio={ratio}
          initial={picture.gradients ?? []}
          onClose={() => setOpen(false)}
          onApply={async (gradients) => onChange(await bakeInto({ ...picture, gradients }, raw))}
        />
      )}
    </div>
  )
}
