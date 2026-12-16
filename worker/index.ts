import {
  DEFAULT_DESCRIPTION,
  eventTitle,
  fullTitle,
  metaText,
  PAGES,
  recipeTitle,
  SITE,
} from "../src/page-meta.ts"

type Env = { ASSETS: { fetch: (req: Request | string) => Promise<Response> }; CONVEX_URL?: string }

type Meta = {
  kind: "event" | "title" | "recipe"
  name: string
  movie: string | null
  startsAt: number | null
  description: string
  imageUrl: string | null
}

const DEFAULT_IMAGE = "/og.png"
const HOME = { title: "", description: DEFAULT_DESCRIPTION, image: null }
const ROUTES = { experiences: "event", movies: "title", recipes: "recipe" } as const
const STATIC = ["/", "/experiences", "/movies", "/recipes", "/faq", "/contact", "/refund-policy"]
const APP_PATHS = [
  /^\/$/,
  /^\/(experiences|movies|recipes)(\/[^/]+)?$/,
  /^\/(contact|faq|refund-policy|find-tickets|sign-in|sign-in-with-link|preferences|chromatic|morphs)$/,
  /^\/(dinners|events|titles)(\/[^/]+)?$/,
  /^\/account(\/tickets\/[^/]+)?$/,
  /^\/checkout\/success$/,
  /^\/tickets\/[^/]+$/,
  /^\/admin(\/.*)?$/,
]

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)

const longDate = (ts: number) =>
  new Date(ts).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "America/New_York",
  })

async function convex<T>(env: Env, path: string, args: object): Promise<T | undefined> {
  if (!env.CONVEX_URL) return undefined
  try {
    const res = await fetch(`${env.CONVEX_URL}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, args, format: "json" }),
      cf: { cacheTtl: 300, cacheEverything: true },
    } as RequestInit)
    if (!res.ok) return undefined
    const body = (await res.json()) as { status: string; value: T }
    return body.status === "success" ? body.value : undefined
  } catch {
    return undefined
  }
}

async function pageMeta(env: Env, path: string) {
  const fixed = PAGES[path as keyof typeof PAGES]
  if (fixed) return { title: fixed[0], description: fixed[1], image: null, found: true }
  if (path === "/") return { ...HOME, found: true }
  const [, section, slug] = path.split("/")
  const kind = ROUTES[section as keyof typeof ROUTES]
  if (!kind || !slug) return null
  const meta = await convex<Meta | null>(env, "seo:meta", { kind, slug: decodeURIComponent(slug) })
  if (meta === undefined) return null
  if (meta === null) return { ...HOME, found: false }
  const title =
    meta.kind === "event"
      ? eventTitle(
          meta.movie ?? undefined,
          meta.startsAt === null ? "Coming soon" : longDate(meta.startsAt),
        )
      : meta.kind === "recipe"
        ? recipeTitle(meta.name, meta.movie ?? undefined)
        : meta.name
  return { title, description: meta.description, image: meta.imageUrl, found: true }
}

function rewrite(
  html: string,
  origin: string,
  path: string,
  meta: NonNullable<Awaited<ReturnType<typeof pageMeta>>>,
) {
  const title = escape(fullTitle(meta.title))
  const description = escape(metaText(meta.description))
  const image = escape(meta.image ?? origin + DEFAULT_IMAGE)
  const url = escape(origin + (path === "/" ? "/" : path))
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escape(SITE)}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    meta.found
      ? `<link rel="canonical" href="${url}" />`
      : `<meta name="robots" content="noindex" />`,
  ].join("\n    ")
  return html
    .replace(/<title>[\s\S]*?<\/title>/, "")
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, "")
    .replace(/<meta\s+property="og:[^"]+"[\s\S]*?\/>/g, "")
    .replace(/<meta\s+name="twitter:card"[\s\S]*?\/>/, "")
    .replace("</head>", `  ${tags}\n  </head>`)
    .replace(/\n\s*\n(\s*\n)+/g, "\n")
}

async function sitemap(env: Env, origin: string) {
  const items = (await convex<{ path: string; updated: number }[]>(env, "seo:sitemap", {})) ?? []
  const urls = [
    ...STATIC.map((path) => `<url><loc>${origin}${path}</loc></url>`),
    ...items.map(
      (i) =>
        `<url><loc>${escape(origin + i.path)}</loc><lastmod>${new Date(i.updated).toISOString().slice(0, 10)}</lastmod></url>`,
    ),
  ]
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
    },
  )
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname.replace(/\/+$/, "") || "/"
    if (path === "/sitemap.xml") return sitemap(env, url.origin)

    const isApp = APP_PATHS.some((re) => re.test(path))
    if (!isApp) {
      const asset = await env.ASSETS.fetch(req)
      if (asset.status !== 404) return asset
    }
    const res = await env.ASSETS.fetch(new Request(new URL("/", url), req))
    const meta = isApp
      ? ((await pageMeta(env, path)) ?? { ...HOME, found: true })
      : { ...HOME, found: false }
    const headers = new Headers(res.headers)
    headers.delete("Content-Length")
    headers.delete("ETag")
    // Private ticket links are never indexed.
    if (!meta.found || path.startsWith("/tickets/")) headers.set("X-Robots-Tag", "noindex")
    return new Response(rewrite(await res.text(), url.origin, path, meta), {
      status: meta.found ? 200 : 404,
      headers,
    })
  },
}
