import { Field, Input, Select } from "../../components/ui.tsx"

// Small form controls shared by the email builder, the layout form and the gradient tool.

export const ALIGNS = ["left", "center", "right"] as const

export function Segmented<T extends string | number>({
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

export const named = <T extends string>(list: readonly T[]) =>
  list.map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))

export function Range(p: {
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

export function Toggle(p: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label
      className={`flex items-center justify-between gap-3 text-sm text-neutral-300 ${p.disabled ? "opacity-40" : ""}`}
    >
      {p.label}
      <input
        type="checkbox"
        checked={p.checked}
        disabled={p.disabled}
        onChange={(e) => p.onChange(e.target.checked)}
        className="size-4 accent-[#f4efe6]"
      />
    </label>
  )
}

export function ColorField({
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

export function ImagePicker({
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

// A button's text and where it goes: the email's own link (set by its role) or an address.
export function ButtonFields(p: {
  title?: string
  label: string
  href: string
  onChange: (label: string, href: string) => void
}) {
  return (
    <div className="space-y-3">
      {p.title && <p className="text-sm text-neutral-300">{p.title}</p>}
      <Field label="Button text">
        <Input
          value={p.label}
          maxLength={60}
          onChange={(e) => p.onChange(e.target.value, p.href)}
        />
      </Field>
      <Field label="Goes to">
        <Select
          value={p.href ? "url" : "role"}
          onChange={(e) => p.onChange(p.label, e.target.value === "url" ? "https://" : "")}
        >
          <option value="role">This email's link (from its role)</option>
          <option value="url">A web address</option>
        </Select>
      </Field>
      {p.href && (
        <Field label="Web address">
          <Input type="url" value={p.href} onChange={(e) => p.onChange(p.label, e.target.value)} />
        </Field>
      )}
    </div>
  )
}
