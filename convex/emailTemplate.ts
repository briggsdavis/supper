import type { EmailCopy } from "./emailCopy"

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const SANS = "'Fira Sans',Arial,sans-serif"
const MONO = "'Space Grotesk',Arial,sans-serif"
const SERIF = "'Playfair Display',Georgia,serif"
const LABEL = `color:#a9a5a0;font-family:${MONO};font-size:11px;letter-spacing:0.08em;text-transform:uppercase;`

// The site's RGB split on italic words (rgb-split.tsx), rebuilt for email. Mail apps don't run
// SVG filters, so the site's three channel copies become text shadows at the same pixel offsets:
// red 2.5px left, green 1px right, blue 2.5px right. The site adds the channels like light, which
// shadows can't, so overlaps read slightly less bright; the fringes and offsets match.
const RGB = "text-shadow:-2.5px 0.5px 0 #ff0000,2.5px 0.5px 0 #0000ff,1px -0.5px 0 #00ff00;"
const LEAD = `font-family:${SANS};font-style:normal;font-weight:900;`
// Sentence case: first letter capital, the rest lowercase.
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
// Eyebrow line: the lead-in words in Fira Sans Heavy, sentence case, the last word italic with the split.
function splitLast(line: string) {
  const words = line.trim().split(/\s+/)
  const last = words.pop() ?? ""
  const lead = words.length
    ? `<span style="${LEAD}">${escape(sentence(words.join(" ")))}</span> `
    : ""
  return `${lead}<span style="${RGB}">${escape(last)}</span>`
}

const RULE = `<tr><td style="padding:24px 32px 0;"><div style="border-top:1px solid rgba(244,239,230,0.2);"></div></td></tr>`

const column = (label: string, value: string, width: string) =>
  `<td width="${width}" valign="top" style="padding-right:12px;"><div style="${LABEL}">${label}</div><div style="padding-top:4px;">${value}</div></td>`

const button = (href: string, label: string) =>
  `<tr><td style="padding:32px 32px 0;">
    <a href="${escape(href)}" style="display:block;text-align:center;padding:16px 0;border-radius:999px;background:#f4efe6;color:#0a0a0a;font-weight:700;font-size:14px;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;">${escape(label)}</a>
  </td></tr>`

const smallLink = (href: string, label: string) =>
  `<tr><td align="center" style="padding:14px 32px 0;"><a href="${escape(href)}" style="font-family:${MONO};font-size:13px;color:#a9a5a0;">${escape(label)}</a></td></tr>`

// Poster (or plain black) with an italic line over the big uppercase name.
const heroRow = (background: string, line: string, name: string) =>
  `<tr><td style="${background}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="height:380px;vertical-align:bottom;padding:0 32px 28px;background:linear-gradient(to top,#000 0%,rgba(0,0,0,0.7) 35%,rgba(0,0,0,0) 75%);">
      <div style="font-family:${SERIF};font-style:italic;font-size:22px;">${splitLast(line)}</div>
      <div style="font-size:52px;line-height:0.95;font-weight:900;letter-spacing:-0.03em;text-transform:uppercase;">${name}</div>
    </td></tr></table>
  </td></tr>`

const posterBackground = (posterUrl: string | null) =>
  posterUrl
    ? `background:#111 url('${escape(posterUrl)}') center 30%/cover no-repeat;background-color:#111;`
    : "background:#0c0b0d;"

// The dark page every email shares: fonts, black background, 600px column, wordmark and
// sign-off at the bottom. `body` is the rows that go inside the column.
function shell(o: {
  title: string
  preheader: string
  body: string
  siteUrl: string
  signoff: string
  footer?: string
}) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<title>${escape(o.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500&family=Fira+Sans:wght@400;700;900&family=Playfair+Display:ital,wght@1,500&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#000;">
<div style="display:none;max-height:0;overflow:hidden;">${escape(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000;" bgcolor="#000000">
<tr><td align="center" style="padding-top:32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:${SANS};color:#f4efe6;">
  ${o.body}
  <tr><td align="center" style="padding:48px 32px 12px;"><img src="${o.siteUrl}/email-wordmark.png" width="160" alt="Scenes &amp; Supper" style="display:block;width:160px;height:auto;"></td></tr>
  <tr><td align="center" style="padding:0 32px ${o.footer ? "16px" : "40px"};font-family:${SERIF};font-style:italic;font-size:15px;color:#a9a5a0;">${escape(o.signoff)}</td></tr>
  ${o.footer ? `<tr><td align="center" style="padding:0 32px 40px;font-family:${MONO};font-size:12px;line-height:1.6;color:#6b6864;">${o.footer}</td></tr>` : ""}
</table>
</td></tr></table>
</body></html>`
}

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
  // The order's private ticket page.
  ticketsUrl: string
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
  const hero = posterBackground(o.posterUrl)
  const guests = o.guests
    .map(
      (g, i) =>
        `<tr><td width="36" style="padding:8px 0;font-family:${MONO};color:#6b6864;">${String(i + 1).padStart(2, "0")}</td><td style="padding:8px 0;">${escape(g)}</td></tr>`,
    )
    .join("")

  return shell({
    title: c.confirmSubject,
    preheader: `${o.seats} seats for ${o.name} on ${o.date}.`,
    siteUrl: SITE_URL,
    signoff: c.confirmSignoff,
    body: `
  ${heroRow(hero, c.confirmHeading, name)}
  <tr><td style="padding:28px 32px 8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:${MONO};font-size:13px;color:#f4efe6;"><tr>
      ${column("When", `${escape(o.date)}<br>${escape(o.time)}`, "33%")}
      ${column("Where", place, "34%")}
      ${column("Seats", [String(o.seats), ...(o.tickets ?? []).map(escape)].join("<br>"), "33%")}
    </tr></table>
  </td></tr>
  ${RULE}
  <tr><td style="padding:24px 32px 0;font-size:16px;line-height:1.6;color:#d9d4cb;">${escape(c.confirmIntro)}${guests ? ` ${escape(c.confirmGuests)}` : ""}</td></tr>
  ${guests ? `<tr><td style="padding:18px 32px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;color:#f4efe6;">${guests}</table></td></tr>` : ""}
  ${button(o.ticketsUrl, c.confirmButton)}
  ${smallLink(o.detailsUrl, c.confirmDetails)}`,
  })
}

export function alertHtml(o: {
  name: string
  posterUrl: string | null
  when: string
  address: string
  price: string
  ticketsUrl: string
  copy: EmailCopy
  siteUrl: string
}) {
  const c = o.copy
  const [street, ...rest] = o.address.split(",")
  const place = rest.length
    ? `${escape(street.trim())}<br>${escape(rest.join(",").trim())}`
    : escape(o.address)
  return shell({
    title: c.alertSubject,
    preheader: c.alertIntro,
    siteUrl: o.siteUrl,
    signoff: c.alertSignoff,
    footer: `<a href="${o.siteUrl}/account" style="color:#6b6864;">${escape(c.alertUnsubscribe)}</a>`,
    body: `
  ${heroRow(posterBackground(o.posterUrl), c.alertHeading, escape(o.name))}
  <tr><td style="padding:28px 32px 8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:${MONO};font-size:13px;color:#f4efe6;"><tr>
      ${column("When", escape(o.when), "33%")}
      ${column("Where", place, "34%")}
      ${column("Tickets", escape(o.price), "33%")}
    </tr></table>
  </td></tr>
  ${RULE}
  <tr><td style="padding:24px 32px 0;font-size:16px;line-height:1.6;color:#d9d4cb;">${escape(c.alertIntro)}</td></tr>
  ${button(o.ticketsUrl, c.alertTickets)}`,
  })
}

export function signInHtml(o: { link: string; copy: EmailCopy; siteUrl: string; minutes: number }) {
  const c = o.copy
  return shell({
    title: c.signInSubject,
    preheader: c.signInIntro,
    siteUrl: o.siteUrl,
    signoff: c.signInSignoff,
    footer: `This link works once, for ${o.minutes} minutes, and only in the browser you asked for it from.<br>If you didn't ask to sign in, you can ignore this email.`,
    body: `
  <tr><td style="padding:56px 32px 0;">
    <div style="font-family:${SERIF};font-style:italic;font-size:22px;">${splitLast(c.signInHeading)}</div>
    <div style="padding-top:6px;font-size:52px;line-height:0.95;font-weight:900;letter-spacing:-0.03em;text-transform:uppercase;">Scenes &amp; Supper</div>
  </td></tr>
  ${RULE}
  <tr><td style="padding:24px 32px 0;font-size:16px;line-height:1.6;color:#d9d4cb;">${escape(c.signInIntro)}</td></tr>
  ${button(o.link, c.signInButton)}`,
  })
}

// Seats opened up for someone on an experience's waitlist.
export function waitlistHtml(o: {
  name: string
  posterUrl: string | null
  when: string
  partySize: number
  ticketsUrl: string
  copy: EmailCopy
  siteUrl: string
}) {
  const c = o.copy
  return shell({
    title: c.reopenedSubject,
    preheader: c.reopenedIntro,
    siteUrl: o.siteUrl,
    signoff: c.reopenedSignoff,
    body: `
  ${heroRow(posterBackground(o.posterUrl), c.reopenedHeading, escape(o.name))}
  <tr><td style="padding:28px 32px 8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:${MONO};font-size:13px;color:#f4efe6;"><tr>
      ${column("When", escape(o.when), "50%")}
      ${column("Party", escape(String(o.partySize)), "50%")}
    </tr></table>
  </td></tr>
  ${RULE}
  <tr><td style="padding:24px 32px 0;font-size:16px;line-height:1.6;color:#d9d4cb;">${escape(c.reopenedIntro)}</td></tr>
  ${button(o.ticketsUrl, c.reopenedButton)}`,
  })
}

// A sold-out experience's waitlist hears about its encore (another experience, same movie).
export function encoreHtml(o: {
  name: string
  posterUrl: string | null
  when: string
  address: string
  ticketsUrl: string
  copy: EmailCopy
  siteUrl: string
}) {
  const c = o.copy
  const [street, ...rest] = o.address.split(",")
  const place = rest.length
    ? `${escape(street.trim())}<br>${escape(rest.join(",").trim())}`
    : escape(o.address)
  return shell({
    title: c.encoreSubject,
    preheader: c.encoreIntro,
    siteUrl: o.siteUrl,
    signoff: c.encoreSignoff,
    body: `
  ${heroRow(posterBackground(o.posterUrl), c.encoreHeading, escape(o.name))}
  <tr><td style="padding:28px 32px 8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:${MONO};font-size:13px;color:#f4efe6;"><tr>
      ${column("When", escape(o.when), "50%")}
      ${column("Where", place, "50%")}
    </tr></table>
  </td></tr>
  ${RULE}
  <tr><td style="padding:24px 32px 0;font-size:16px;line-height:1.6;color:#d9d4cb;">${escape(c.encoreIntro)}</td></tr>
  ${button(o.ticketsUrl, c.encoreButton)}`,
  })
}

// Every order bought with one email address, each with its private ticket link.
export function findTicketsHtml(o: {
  orders: { name: string; when: string; url: string }[]
  copy: EmailCopy
  siteUrl: string
}) {
  const c = o.copy
  const cell = "border-top:1px solid rgba(244,239,230,0.15);"
  return shell({
    title: c.findSubject,
    preheader: c.findIntro,
    siteUrl: o.siteUrl,
    signoff: c.findSignoff,
    footer: "If you didn't ask for this, you can ignore this email.",
    body: `
  <tr><td style="padding:56px 32px 0;">
    <div style="font-family:${SERIF};font-style:italic;font-size:22px;">${splitLast(c.findHeading)}</div>
    <div style="padding-top:6px;font-size:52px;line-height:0.95;font-weight:900;letter-spacing:-0.03em;text-transform:uppercase;">Scenes &amp; Supper</div>
  </td></tr>
  ${RULE}
  <tr><td style="padding:24px 32px 0;font-size:16px;line-height:1.6;color:#d9d4cb;">${escape(c.findIntro)}</td></tr>
  <tr><td style="padding:20px 32px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.5;color:#f4efe6;">
      ${o.orders
        .map(
          (order) =>
            `<tr><td valign="top" style="padding:14px 16px 14px 0;${cell}"><div style="font-weight:700;">${escape(order.name)}</div><div style="font-family:${MONO};font-size:13px;color:#a9a5a0;">${escape(order.when)}</div></td><td align="right" valign="middle" style="padding:14px 0;${cell}"><a href="${escape(order.url)}" style="color:#f4efe6;font-weight:700;">${escape(c.findButton)}</a></td></tr>`,
        )
        .join("")}
    </table>
  </td></tr>`,
  })
}

// Sent to the team for each paid order.
export function ticketOrderHtml(o: {
  title: string
  rows: [string, string][]
  guestsUrl: string
  copy: EmailCopy
  siteUrl: string
}) {
  const cell = "border-top:1px solid rgba(244,239,230,0.15);"
  return shell({
    title: o.title,
    preheader: o.title,
    siteUrl: o.siteUrl,
    signoff: o.copy.teamSignoff,
    body: `
  <tr><td style="padding:8px 32px 0;font-size:28px;font-weight:900;line-height:1.15;">${escape(o.title)}</td></tr>
  <tr><td style="padding:20px 32px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.5;color:#f4efe6;">
      ${o.rows
        .map(
          ([k, val]) =>
            `<tr><td valign="top" style="${LABEL}padding:8px 16px 8px 0;width:140px;${cell}">${escape(k)}</td><td valign="top" style="padding:8px 0;${cell}">${escape(val)}</td></tr>`,
        )
        .join("")}
    </table>
  </td></tr>
  ${button(o.guestsUrl, o.copy.teamButton)}`,
  })
}
