import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react"

// Categorical order, validated for the dark surface (CVD and contrast). Assigned in order,
// never cycled: past eight, fold into "Other".
export const SERIES = [
  "#338ced",
  "#e76624",
  "#00a888",
  "#d28e05",
  "#e24d8b",
  "#0aac23",
  "#9887ef",
  "#eb6263",
]
const MAIN = SERIES[0]
const TRACK = "rgb(244 239 230 / 0.08)"

export type Point = { label: string; value: number }

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 })

function useReducedMotion() {
  const [reduced] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  )
  return reduced
}

// Counts up from zero to the value once.
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(reduced ? value : 0)
  const from = useRef(0)
  useEffect(() => {
    if (reduced) return setShown(value)
    const start = performance.now()
    const begin = from.current
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1100)
      const eased = 1 - (1 - t) ** 3
      setShown(begin + (value - begin) * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, reduced])
  return <>{format(shown)}</>
}

export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-5 ${className}`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className="text-sm font-semibold text-paper">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

// A headline number with an optional small chart under it.
export function StatTile({
  label,
  value,
  format = (n) => Math.round(n).toLocaleString("en-US"),
  detail,
  children,
}: {
  label: string
  value: number
  format?: (n: number) => string
  detail?: ReactNode
  children?: ReactNode
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-5">
      <h2 className="text-sm text-muted">{label}</h2>
      <p className="mt-1 font-display text-4xl font-semibold text-paper tabular-nums">
        <CountUp value={value} format={format} />
      </p>
      {detail && <p className="mt-1 text-xs text-muted">{detail}</p>}
      {children && <div className="mt-4">{children}</div>}
    </section>
  )
}

function Tip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-white/15 bg-neutral-950 px-2.5 py-1.5 text-xs whitespace-nowrap text-paper shadow-lg"
      style={{ left: x, top: y - 8 }}
    >
      {children}
    </div>
  )
}

// Vertical bars that grow up from the baseline. Hover a column for its value.
export function BarChart({
  data,
  format = (n) => n.toLocaleString("en-US"),
  height = 180,
  color = MAIN,
  labelEvery,
}: {
  data: Point[]
  format?: (n: number) => string
  height?: number
  color?: string
  labelEvery?: number
}) {
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const max = Math.max(1, ...data.map((d) => d.value))
  const n = data.length
  const every = labelEvery ?? Math.max(1, Math.ceil(n / 7))
  const W = useWidth(ref)
  const gap = W / n > 8 ? 2 : 1
  const bw = W / Math.max(1, n)
  if (n === 0) return <Empty />
  return (
    <div ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="block w-full"
        style={{ height }}
        aria-hidden="true"
      >
        {[0.5, 1].map((f) => (
          <line
            key={f}
            x1={0}
            x2={W}
            y1={height - f * (height - 4)}
            y2={height - f * (height - 4)}
            stroke={TRACK}
          />
        ))}
        {data.map((d, i) => {
          const h = (d.value / max) * (height - 4)
          return (
            <g key={i}>
              <rect
                x={i * bw + gap / 2}
                y={height - h}
                width={Math.max(0.5, bw - gap)}
                height={h}
                rx={Math.min(4, (bw - gap) / 2)}
                fill={color}
                opacity={hover === null || hover === i ? 1 : 0.45}
                className="viz-grow-y"
                style={{ animationDelay: `${Math.min(600, i * (600 / n))}ms` }}
              />
              <rect
                x={i * bw}
                y={0}
                width={bw}
                height={height}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
              />
            </g>
          )
        })}
      </svg>
      <div className="mt-2 flex text-[0.65rem] text-muted">
        {data.map((d, i) => (
          <span key={i} className="min-w-0 flex-1 overflow-visible text-center whitespace-nowrap">
            {i % every === 0 ? d.label : ""}
          </span>
        ))}
      </div>
      {hover !== null && ref.current && (
        <Tip x={(hover + 0.5) * bw} y={height - (data[hover].value / max) * (height - 4)}>
          <span className="text-muted">{data[hover].label}</span> · {format(data[hover].value)}
        </Tip>
      )}
      <DataTable data={data} format={format} />
    </div>
  )
}

// A line drawn left to right with a soft area under it, and a crosshair on hover.
export function LineChart({
  data,
  format = (n) => n.toLocaleString("en-US"),
  height = 180,
  color = MAIN,
}: {
  data: Point[]
  format?: (n: number) => string
  height?: number
  color?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  const W = useWidth(ref)
  const max = Math.max(1, ...data.map((d) => d.value))
  const n = data.length
  if (n === 0) return <Empty />
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W)
  const y = (v: number) => height - 4 - (v / max) * (height - 12)
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.value)}`).join(" ")
  const area = `${line} L${x(n - 1)},${height} L${x(0)},${height} Z`
  const every = Math.max(1, Math.ceil(n / 7))
  return (
    <div
      ref={ref}
      className="relative"
      onMouseLeave={() => setHover(null)}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        setHover(Math.round(((e.clientX - r.left) / r.width) * (n - 1)))
      }}
    >
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="block w-full"
        style={{ height }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.28" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.5, 1].map((f) => (
          <line key={f} x1={0} x2={W} y1={y(f * max)} y2={y(f * max)} stroke={TRACK} />
        ))}
        <path d={area} fill={`url(#${id})`} className="viz-fade" />
        <path
          d={line}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={1}
          className="viz-draw"
          style={{ ["--viz-length" as string]: 1 }}
        />
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={0} y2={height} stroke="rgb(244 239 230 / 0.35)" />
        )}
      </svg>
      {hover !== null && ref.current && (
        <>
          <span
            className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full border-2 border-neutral-950"
            style={{
              left: x(hover),
              top: y(data[hover].value),
              background: color,
            }}
          />
          <Tip x={x(hover)} y={y(data[hover].value)}>
            <span className="text-muted">{data[hover].label}</span> · {format(data[hover].value)}
          </Tip>
        </>
      )}
      <div className="mt-2 flex justify-between text-[0.65rem] text-muted">
        {data
          .filter((_, i) => i % every === 0 || i === n - 1)
          .map((d, i) => (
            <span key={i}>{d.label}</span>
          ))}
      </div>
      <DataTable data={data} format={format} />
    </div>
  )
}

// Ranked horizontal bars that grow from the left, labels and values in text ink.
export function RankBars({
  data,
  format = (n) => n.toLocaleString("en-US"),
  color = MAIN,
}: {
  data: Point[]
  format?: (n: number) => string
  color?: string
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  if (data.length === 0) return <Empty />
  return (
    <ol className="space-y-2.5">
      {data.map((d, i) => (
        <li key={d.label} className="text-sm">
          <div className="flex justify-between gap-3">
            <span className="min-w-0 truncate text-neutral-300" title={d.label}>
              {d.label}
            </span>
            <span className="shrink-0 text-paper tabular-nums">{format(d.value)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full" style={{ background: TRACK }}>
            <div
              className="viz-grow-x h-full rounded-full"
              style={{
                width: `${(d.value / max) * 100}%`,
                background: color,
                animationDelay: `${i * 70}ms`,
              }}
            />
          </div>
        </li>
      ))}
    </ol>
  )
}

// A ring that fills round, one segment per category, with a legend that names each one.
export function Donut({
  data,
  format = (n) => n.toLocaleString("en-US"),
  center,
}: {
  data: Point[]
  format?: (n: number) => string
  center?: ReactNode
}) {
  const [hover, setHover] = useState<number | null>(null)
  const folded =
    data.length > 8
      ? [
          ...data.slice(0, 7),
          { label: "Other", value: data.slice(7).reduce((n, d) => n + d.value, 0) },
        ]
      : data
  const total = folded.reduce((n, d) => n + d.value, 0)
  if (total === 0) return <Empty />
  const R = 42
  const C = 2 * Math.PI * R
  const gap = folded.filter((d) => d.value > 0).length > 1 ? 1.2 : 0
  let offset = 0
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx={50} cy={50} r={R} fill="none" stroke={TRACK} strokeWidth={12} />
          {folded.map((d, i) => {
            const len = (d.value / total) * C
            const seg = (
              <circle
                key={d.label}
                cx={50}
                cy={50}
                r={R}
                fill="none"
                stroke={SERIES[i]}
                strokeWidth={hover === i ? 14 : 12}
                strokeDasharray={`${Math.max(0, len - gap)} ${C}`}
                strokeDashoffset={-offset}
                className="viz-draw transition-[stroke-width]"
                style={{ ["--viz-length" as string]: `${len}` }}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            )
            offset += len
            return seg
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div className="text-sm">
            {hover !== null ? (
              <>
                <p className="font-semibold text-paper tabular-nums">
                  {format(folded[hover].value)}
                </p>
                <p className="text-xs text-muted">
                  {Math.round((folded[hover].value / total) * 100)}%
                </p>
              </>
            ) : (
              center
            )}
          </div>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {folded.map((d, i) => (
          <li
            key={d.label}
            className="flex items-center gap-2"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: SERIES[i] }} />
            <span className="min-w-0 flex-1 truncate text-neutral-300">{d.label}</span>
            <span className="text-paper tabular-nums">{format(d.value)}</span>
            <span className="w-10 text-right text-xs text-muted tabular-nums">
              {Math.round((d.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// Part of a whole as a ring that fills to its share, the percentage in the middle.
export function Gauge({ value, total, label }: { value: number; total: number; label: string }) {
  const R = 42
  const C = 2 * Math.PI * R
  const share = total > 0 ? Math.min(1, value / total) : 0
  return (
    <div className="flex items-center gap-4">
      <div className="relative size-24 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx={50} cy={50} r={R} fill="none" stroke={TRACK} strokeWidth={10} />
          <circle
            cx={50}
            cy={50}
            r={R}
            fill="none"
            stroke={MAIN}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={`${share * C} ${C}`}
            className="viz-draw"
            style={{ ["--viz-length" as string]: `${share * C}` }}
          />
        </svg>
        <p className="absolute inset-0 grid place-items-center text-lg font-semibold text-paper tabular-nums">
          <CountUp value={share * 100} format={(n) => `${Math.round(n)}%`} />
        </p>
      </div>
      <p className="text-sm text-muted">
        <span className="text-paper tabular-nums">{value.toLocaleString("en-US")}</span> of{" "}
        <span className="tabular-nums">{total.toLocaleString("en-US")}</span> {label}
      </p>
    </div>
  )
}

// The element's width in CSS pixels, so SVG strokes stay crisp at any size.
function useWidth(ref: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(1, entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return width
}

function Empty() {
  return <p className="py-8 text-center text-sm text-muted">No data yet.</p>
}

// The numbers behind a chart, for screen readers.
function DataTable({ data, format }: { data: Point[]; format: (n: number) => string }) {
  return (
    <table className="sr-only">
      <tbody>
        {data.map((d, i) => (
          <tr key={i}>
            <th>{d.label}</th>
            <td>{format(d.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export const formatCompact = (n: number) => compact.format(Math.round(n))
