import Faq from "../components/faq.tsx"
import { PAGES } from "../page-meta.ts"
import { usePageMeta } from "../seo.ts"

export default function FaqPage() {
  usePageMeta(...PAGES["/faq"])
  return (
    <div className="pt-8">
      <Faq page />
    </div>
  )
}
