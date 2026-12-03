import Faq from "../components/faq.tsx"
import { usePageMeta } from "../seo.ts"

export default function FaqPage() {
  usePageMeta(
    "FAQ",
    "How Scenes & Supper dinners work: tickets, dietary needs, refunds and private screenings.",
  )
  return (
    <div className="pt-8">
      <Faq page />
    </div>
  )
}
