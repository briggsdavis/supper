import { useQuery } from "convex/react"
import { Link, Outlet, useLocation } from "react-router"
import { api } from "../../../convex/_generated/api"
import { RequireAdmin } from "../../components/auth.tsx"
import { Page } from "../../components/ui.tsx"
import { EmailSignIn } from "../sign-in.tsx"

export default function AdminLayout() {
  const { pathname, search, hash } = useLocation()
  const section = pathname.split("/")[2]
  const access = useQuery(api.access.me)
  const pages = [
    {
      to: "/admin/experiences",
      name: "Experiences",
      current: !section || section === "experiences",
    },
    { to: "/admin/orders", name: "Orders", current: section === "orders" },
    ...(access && access.role !== "admin"
      ? [{ to: "/admin/analytics", name: "Analytics", current: section === "analytics" }]
      : []),
    { to: "/admin/movies", name: "Movies", current: section === "movies" },
    { to: "/admin/recipes", name: "Recipes", current: section === "recipes" },
    { to: "/admin/categories", name: "Categories", current: section === "categories" },
    {
      to: "/admin/announcement-bars",
      name: "Announcement bars",
      current: section === "announcement-bars",
    },
    {
      to: "/admin/how-it-works",
      name: "How it works",
      current: section === "how-it-works",
    },
    { to: "/admin/popups", name: "Popups", current: section === "popups" },
    {
      to: "/admin/emails",
      name: "Email signups",
      current: section === "emails",
    },
    {
      to: "/admin/email-text",
      name: "Email text",
      current: section === "email-text",
    },
    ...(access && access.role !== "admin"
      ? [{ to: "/admin/access", name: "Access", current: section === "access" }]
      : []),
  ]

  return (
    <RequireAdmin signedOut={<EmailSignIn next={pathname + search + hash} admin />}>
      <Page className="max-w-none! px-[max(6.1vw,1.25rem)]! max-md:px-4!">
        <div className="grid items-start gap-8 md:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
          <aside className="border-b border-line pb-4 md:sticky md:top-26 md:border-r md:border-b-0 md:pr-5 md:pb-0">
            <nav aria-label="Admin navigation" className="grid grid-cols-2 gap-1 md:grid-cols-1">
              {pages.map(({ to, name, current }) => (
                <Link
                  key={to}
                  to={to}
                  aria-current={current ? "page" : undefined}
                  className="rounded-lg px-3 py-2.5 text-sm text-muted hover:bg-white/5 hover:text-paper aria-[current=page]:bg-paper aria-[current=page]:font-semibold aria-[current=page]:text-neutral-950"
                >
                  {name}
                </Link>
              ))}
            </nav>
          </aside>
          <div className="min-w-0">
            <Outlet />
          </div>
        </div>
      </Page>
    </RequireAdmin>
  )
}
