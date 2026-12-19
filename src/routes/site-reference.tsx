import { useQuery } from "convex/react"
import { Link } from "react-router"
import { api } from "../../convex/_generated/api"
import { Page } from "../components/ui.tsx"
import { PAGES } from "../page-meta.ts"
import { usePageMeta } from "../seo.ts"
import { referenceBlocks, type Line } from "../site-reference.ts"

const h2 = "scroll-mt-28 pt-10 text-xl font-semibold text-paper"
const p = "mt-3 text-sm leading-[1.8] text-neutral-400"
const ul =
  "mt-3 list-disc space-y-1.5 pl-5 text-sm leading-[1.7] text-neutral-400 marker:text-muted"
const a = "text-paper underline underline-offset-4"

function Item({ line }: { line: Line }) {
  const { text, href, note } = line
  const label = !href ? (
    text
  ) : href.startsWith("/") ? (
    <Link to={href} className={a}>
      {text}
    </Link>
  ) : (
    <a
      href={href}
      className={a}
      {...(href.startsWith("http") && { target: "_blank", rel: "noreferrer" })}
    >
      {text}
    </a>
  )
  return (
    <li>
      {label}
      {note && <span className="text-muted"> — {note}</span>}
    </li>
  )
}

export default function SiteReference() {
  usePageMeta(...PAGES["/site-reference"])
  const data = useQuery(api.seo.reference)
  const blocks = referenceBlocks(data)
  return (
    <Page className="max-w-3xl py-16">
      <h1 className="text-4xl font-black tracking-tight text-paper uppercase md:text-5xl">
        Site reference
      </h1>
      <p className={p}>Scenes &amp; Supper: dinner and a movie in Pittsburgh, PA.</p>
      <nav aria-label="On this page" className="mt-8 rounded-media border border-line p-5">
        <ol className="grid gap-1.5 text-sm sm:grid-cols-2">
          {blocks.map((b, i) => (
            <li key={b.id}>
              <a href={`#${b.id}`} className="text-neutral-300 hover:text-paper">
                {i + 1}. {b.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {blocks.map((b) => (
        <section key={b.id} aria-labelledby={b.id}>
          <h2 id={b.id} className={h2}>
            {b.title}
          </h2>
          {b.paragraphs?.map((text) => (
            <p key={text} className={p}>
              {text}
            </p>
          ))}
          {!!b.lines?.length && (
            <ul className={ul}>
              {b.lines.map((line) => (
                <Item key={line.text + (line.href ?? "")} line={line} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </Page>
  )
}
