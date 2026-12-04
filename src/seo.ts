import { useEffect } from "react"
import { fullTitle, metaText } from "./page-meta.ts"

function setMeta(selector: string, attr: "name" | "property", key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(selector)
  if (!tag) {
    tag = document.createElement("meta")
    tag.setAttribute(attr, key)
    document.head.append(tag)
  }
  tag.content = content
}

// Per-page title and description. Updates the tags already in index.html so there are never
// duplicates, and restores the defaults when the page unmounts.
export function usePageMeta(title: string | undefined, description?: string) {
  useEffect(() => {
    if (title === undefined) return
    const full = fullTitle(title)
    const text = metaText(description)
    document.title = full
    setMeta('meta[name="description"]', "name", "description", text)
    setMeta('meta[property="og:title"]', "property", "og:title", full)
    setMeta('meta[property="og:description"]', "property", "og:description", text)
  }, [title, description])
}

// Structured data for search engines (recipes, events, FAQs).
export function jsonLd(data: object) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") }
}
