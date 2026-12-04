import type { EmailCopy } from "./emailCopy"

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const SANS = "'Fira Sans',Arial,sans-serif"
const MONO = "'Space Grotesk',Arial,sans-serif"
const SERIF = "'Playfair Display',Georgia,serif"
const LABEL = `color:#a9a5a0;font-family:${MONO};font-size:11px;letter-spacing:0.08em;text-transform:uppercase;`

export function confirmationHtml(o: {
  name: string
  posterUrl: string | null
  date: string
  time: string
  address: string
  seats: number
  // Per ticket type, e.g. "2 × VIP"; shown under the seat count when given.
  tickets?: string[]
  guests: string[]
  detailsUrl: string
  copy: EmailCopy
  siteUrl: string
}) {
  const SITE_URL = o.siteUrl
  const c = o.copy
  const name = escape(o.name)
  const [street, ...rest] = o.address.split(",")
  const place = rest.length
    ? `${escape(street.trim())}<br>${escape(rest.join(",").trim())}`
    : escape(o.address)
  const hero = o.posterUrl
    ? `background:#111 url('${escape(o.posterUrl)}') center 30%/cover no-repeat;background-color:#111;`
    : "background:#0c0b0d;"
  const guests = o.guests
    .map(
      (g, i) =>
        `<tr><td width="36" style="padding:8px 0;font-family:${MONO};color:#6b6864;">${String(i + 1).padStart(2, "0")}</td><td style="padding:8px 0;">${escape(g)}</td></tr>`,
    )
    .join("")
  const column = (label: string, value: string, width: string) =>
    `<td width="${width}" valign="top" style="padding-right:12px;"><div style="${LABEL}">${label}</div><div style="padding-top:4px;">${value}</div></td>`

  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<title>${escape(c.confirmSubject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500&family=Fira+Sans:wght@400;700;900&family=Playfair+Display:ital,wght@1,500&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#000;">
<div style="display:none;max-height:0;overflow:hidden;">${o.seats} seats for ${name} on ${escape(o.date)}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000;" bgcolor="#000000">
<tr><td align="center" style="padding-top:32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:${SANS};color:#f4efe6;">
  <tr><td style="${hero}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="height:380px;vertical-align:bottom;padding:0 32px 28px;background:linear-gradient(to top,#000 0%,rgba(0,0,0,0.7) 35%,rgba(0,0,0,0) 75%);">
      <div style="font-family:${SERIF};font-style:italic;font-size:22px;">${escape(c.confirmHeading)}</div>
      <div style="font-size:52px;line-height:0.95;font-weight:900;letter-spacing:-0.03em;text-transform:uppercase;">${name}</div>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:28px 32px 8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:${MONO};font-size:13px;color:#f4efe6;"><tr>
      ${column("When", `${escape(o.date)}<br>${escape(o.time)}`, "33%")}
      ${column("Where", place, "34%")}
      ${column("Seats", [String(o.seats), ...(o.tickets ?? []).map(escape)].join("<br>"), "33%")}
    </tr></table>
  </td></tr>
  <tr><td style="padding:24px 32px 0;"><div style="border-top:1px solid rgba(244,239,230,0.2);"></div></td></tr>
  <tr><td style="padding:24px 32px 0;font-size:16px;line-height:1.6;color:#d9d4cb;">${escape(c.confirmIntro)}${guests ? ` ${escape(c.confirmGuests)}` : ""}</td></tr>
  ${guests ? `<tr><td style="padding:18px 32px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;color:#f4efe6;">${guests}</table></td></tr>` : ""}
  <tr><td style="padding:32px 32px 0;">
    <a href="${SITE_URL}/account" style="display:block;text-align:center;padding:16px 0;border-radius:999px;background:#f4efe6;color:#0a0a0a;font-weight:700;font-size:14px;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;">${escape(c.confirmButton)}</a>
  </td></tr>
  <tr><td align="center" style="padding:14px 32px 0;"><a href="${escape(o.detailsUrl)}" style="font-family:${MONO};font-size:13px;color:#a9a5a0;">${escape(c.confirmDetails)}</a></td></tr>
  <tr><td align="center" style="padding:48px 32px 12px;"><img src="${SITE_URL}/email-wordmark.png" width="160" alt="Scenes &amp; Supper" style="display:block;width:160px;height:auto;"></td></tr>
  <tr><td align="center" style="padding:0 32px 40px;font-family:${SERIF};font-style:italic;font-size:15px;color:#a9a5a0;">${escape(c.confirmSignoff)}</td></tr>
</table>
</td></tr></table>
</body></html>`
}
