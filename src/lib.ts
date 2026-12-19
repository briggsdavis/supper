import { ConvexError } from "convex/values"

export const TZ = "America/New_York"

export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 ? 2 : 0,
  })

export const longDate = (ts: number) =>
  new Date(ts).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: TZ,
  })

export const shortDate = (ts: number) =>
  new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: TZ })

export const time = (ts: number) =>
  new Date(ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ })

export const weekday = (ts: number) =>
  new Date(ts).toLocaleDateString("en-US", { weekday: "short", timeZone: TZ })

type When = { startsAt: number; comingSoon?: boolean }
// "Sat Dec 19 · 7:30 PM", or "Coming soon" for a dinner without a date yet.
export const showtime = (e: When) =>
  e.comingSoon
    ? "Coming soon"
    : `${weekday(e.startsAt)} ${shortDate(e.startsAt)} · ${time(e.startsAt)}`
export const longWhen = (e: When) =>
  e.comingSoon ? "Coming soon" : `${longDate(e.startsAt)} · ${time(e.startsAt)}`
// One price, or "From $X" when a dinner has several ticket types.
export const priceLabel = (e: { priceCents: number; ticketTypes?: { priceCents: number }[] }) =>
  new Set(e.ticketTypes?.map((t) => t.priceCents)).size > 1
    ? `From ${money(e.priceCents)}`
    : money(e.priceCents)

export const TODAY = (() => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
})()

const offset = (ts: number) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(ts)
      .map((p) => [p.type, p.value]),
  )
  return (
    Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) -
    ts
  )
}

export function fromZonedInput(value: string) {
  const [d, t] = value.split("T")
  const [y, m, day] = d.split("-").map(Number)
  const [h, min] = t.split(":").map(Number)
  const guess = Date.UTC(y, m - 1, day, h, min)
  const first = guess - offset(guess)
  return guess - offset(first)
}

export function toZonedInput(ts: number) {
  const z = new Date(ts + offset(ts))
  return z.toISOString().slice(0, 16)
}

export function youtubeId(url?: string) {
  if (!url) return null
  const m = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/,
  )
  return m ? m[1] : null
}

export function youtubeThumb(url?: string) {
  const id = youtubeId(url)
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null
}

export function recipeImage(r: {
  imageUrl?: string | null
  sceneVideoUrl?: string
  videoUrl?: string
}) {
  return r.imageUrl ?? youtubeThumb(r.sceneVideoUrl) ?? youtubeThumb(r.videoUrl)
}

export function errorText(e: unknown) {
  if (e instanceof ConvexError) return String(e.data)
  console.error(e)
  return "Something went wrong. Try again."
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)

export function printHtml(title: string, css: string, body: string) {
  const w = window.open("", "_blank")
  if (!w) return
  w.document.write(`<!doctype html><title>${escapeHtml(title)}</title>
<style>body{font:12px system-ui,sans-serif;margin:24px}h1{font-size:18px}${css}</style>
<h1>${escapeHtml(title)}</h1>${body}`)
  w.document.close()
  w.focus()
  w.print()
}

export const NEXT_KEY = "supper:next"

export function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}
