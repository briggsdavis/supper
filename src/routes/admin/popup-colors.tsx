import { useLayoutEffect, useRef, useState } from "react"
import { PopupContent, type PopupLook } from "../../components/site-promotions.tsx"
import { Input } from "../../components/ui.tsx"

// The look a popup has when no colour has been changed.
export const POPUP_DEFAULTS = {
  backgroundColor: "#050505",
  textColor: "#f4efe6",
  buttonTextColor: "#f4efe6",
}

// Admin colour choices. An empty string means "use the default".
export type PopupColors = {
  backgroundColor: string
  textColor: string
  titleColor: string
  buttonColor: string
  buttonTextColor: string
}

const full = (value: string) => {
  const hex = value.trim().replace(/^#/, "")
  if (/^[\da-f]{6}$/i.test(hex)) return "#" + hex.toLowerCase()
  if (/^[\da-f]{3}$/i.test(hex))
    return (
      "#" +
      [...hex]
        .map((d) => d.repeat(2))
        .join("")
        .toLowerCase()
    )
  return null
}

// What visitors will actually see for each colour, defaults filled in.
export function effectiveColors(c: PopupColors) {
  const textColor = full(c.textColor) ?? POPUP_DEFAULTS.textColor
  return {
    backgroundColor: full(c.backgroundColor) ?? POPUP_DEFAULTS.backgroundColor,
    textColor,
    titleColor: full(c.titleColor) ?? textColor,
    buttonColor: full(c.buttonColor) ?? undefined,
    buttonTextColor: full(c.buttonTextColor) ?? undefined,
  }
}

function luminance(hex: string) {
  const [r, g, b] = (hex.match(/[\da-f]{2}/gi) ?? ["00", "00", "00"]).map((pair) => {
    const c = Number.parseInt(pair, 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

// Plain-language warnings shown under the colour fields.
export function readabilityWarnings(c: PopupColors) {
  const e = effectiveColors(c)
  return {
    textColor:
      contrast(e.textColor, e.backgroundColor) < 4.5
        ? "This text may be hard to read on the background. Try a lighter or darker colour."
        : null,
    titleColor:
      contrast(e.titleColor, e.backgroundColor) < 3
        ? "The title may be hard to read on the background."
        : null,
    // The chrome keeps its own light and shade, so judge button text against a mid-tone
    // version of the tint rather than the exact colour.
    buttonTextColor:
      e.buttonColor &&
      contrast(e.buttonTextColor ?? POPUP_DEFAULTS.buttonTextColor, e.buttonColor) < 2.2
        ? "The button text may blend into the button. Try a lighter or darker text colour."
        : null,
  }
}

// One colour setting: a short explanation, then either "default" with a button to choose a
// colour, or a picker and hex box with a way back to the default.
export function ColorChoice({
  label,
  hint,
  value,
  defaultLabel,
  swatchFallback,
  warning,
  onChange,
}: {
  label: string
  hint: string
  value: string
  defaultLabel: string
  swatchFallback: string
  warning?: string | null
  onChange: (value: string) => void
}) {
  const custom = value !== ""
  const swatch = full(value) ?? swatchFallback
  return (
    <div className="space-y-2 rounded-xl border border-line p-4">
      <div>
        <p className="font-semibold text-paper">{label}</p>
        <p className="mt-0.5 text-sm text-muted">{hint}</p>
      </div>
      {custom ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="color"
            value={swatch}
            aria-label={`Pick the ${label.toLowerCase()}`}
            className="h-10 w-12 shrink-0 cursor-pointer rounded-md border border-line bg-neutral-900 p-1"
            onChange={(event) => onChange(event.target.value)}
          />
          <Input
            value={value}
            aria-label={`${label} hex code`}
            placeholder="#171717"
            className="max-w-32 font-mono"
            pattern="#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})"
            title="A hex colour code, like #f4efe6"
            onChange={(event) => onChange(event.target.value)}
          />
          <button
            type="button"
            className="ml-1 text-sm text-muted underline underline-offset-4 hover:text-paper"
            onClick={() => onChange("")}
          >
            Back to default
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <span
            aria-hidden="true"
            className="size-10 shrink-0 rounded-md border border-line"
            style={{ backgroundColor: swatchFallback }}
          />
          <span className="text-sm text-neutral-300">Default: {defaultLabel}</span>
          <button
            type="button"
            className="rounded-full border border-line px-3 py-1.5 text-sm text-paper hover:bg-white/5"
            onClick={() => onChange(swatchFallback)}
          >
            Choose a colour
          </button>
        </div>
      )}
      {custom && !full(value) && (
        <p className="text-sm text-amber-300">
          Enter a 3 or 6 digit hex code, like #f4efe6, or use the picker.
        </p>
      )}
      {warning && <p className="text-sm text-amber-300">{warning}</p>}
    </div>
  )
}

const FRAME = 1024 // the popup's full width on a desktop screen

// The popup as visitors will see it, scaled down to fit the column. Nothing in it is clickable.
export function PopupPreview({ popup }: { popup: PopupLook }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ scale: 0.4, height: 300 })

  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const measure = () => {
      const scale = o.clientWidth / FRAME
      setSize({ scale, height: i.offsetHeight * scale })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(o)
    observer.observe(i)
    measure()
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={outer} className="w-full overflow-hidden" style={{ height: size.height }}>
      <div
        ref={inner}
        inert
        aria-hidden="true"
        className="relative origin-top-left overflow-hidden rounded-3xl border border-current/15"
        style={{
          width: FRAME,
          transform: `scale(${size.scale})`,
          backgroundColor: popup.backgroundColor,
          color: popup.textColor,
        }}
      >
        <PopupContent popup={popup} />
      </div>
    </div>
  )
}
