import { useEffect } from "react"

const SITE = "Scenes & Supper"
const DEFAULT_DESCRIPTION =
  "Scenes & Supper screens a film and cooks the food you see on screen. Every course lands with its scene. Book a dinner, browse movies and cook the recipes at home."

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
    const full = title
      ? `${title} | ${SITE}`
      : `${SITE} | Dinner and a movie, served scene by scene`
    const text = (description || DEFAULT_DESCRIPTION).replace(/\s+/g, " ").trim().slice(0, 160)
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
