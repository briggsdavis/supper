import { useQuery } from "convex/react"
import { Link, Navigate, Outlet, useLocation } from "react-router"
import { api } from "../../../convex/_generated/api"
import { RequireAdmin } from "../../components/auth.tsx"
import { Page } from "../../components/ui.tsx"
import { EmailSignIn } from "../sign-in.tsx"

export default function AdminLayout() {
  const { pathname, search, hash } = useLocation()
  const section = pathname.split("/")[2]
  const access = useQuery(api.access.me)
  const isSuper = access?.role === "master" || access?.role === "super"
  const isLogistics = access?.role === "logistics"
  const page = (to: string, name: string) => ({ to, name, current: section === to.split("/")[2] })
  const groups = [
    {
      title: "Website management",
      pages: [
        page("/admin/movies", "Movies"),
        page("/admin/recipes", "Recipes"),
        page("/admin/categories", "Categories"),
        page("/admin/how-it-works", "How it works"),
        page("/admin/emails", "Email signups"),
        ...(access?.role === "master" ? [page("/admin/team", "Team Management")] : []),
      ],
    },
    {
      title: "Marketing",
      pages: [
        page("/admin/announcement-bars", "Announcement bars"),
        page("/admin/popups", "Popups"),
        page("/admin/email-text", "Email text"),
      ],
    },
    {
      title: "Event management",
      pages: [
        {
          ...page("/admin/experiences", "Experiences"),
          current: !section || section === "experiences",
        },
        page("/admin/orders", "Orders"),
        ...(isSuper ? [page("/admin/analytics", "Analytics")] : []),
      ],
    },
  ]

  // Logistics only sees experiences (guest lists) and orders.
  const shown = isLogistics
    ? [
        {
          title: "Event management",
          pages: groups[2].pages.filter((p) => p.to !== "/admin/analytics"),
        },
      ]
    : groups
  const blocked =
    isLogistics &&
    !(
      ["experiences", "orders", undefined].includes(section) &&
      !/^\/admin\/experiences\/(new|[^/]+)$/.test(pathname)
    )

  return (
    <RequireAdmin signedOut={<EmailSignIn next={pathname + search + hash} admin />}>
      <Page className="max-w-none! px-[max(6.1vw,1.25rem)]! max-md:px-4!">
        <div className="grid items-start gap-8 md:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
          <aside className="border-b border-line pb-4 md:sticky md:top-26 md:border-r md:border-b-0 md:pr-5 md:pb-0">
            <nav aria-label="Admin navigation">
              {shown.map((group, i) => (
                <section
                  key={group.title}
                  aria-labelledby={`admin-nav-${i}`}
                  className={i > 0 ? "mt-5 border-t border-line pt-5" : ""}
                >
                  <h2 id={`admin-nav-${i}`} className="mb-2 px-3 text-sm font-semibold text-paper">
                    {group.title}
                  </h2>
                  <div className="grid grid-cols-2 gap-1 md:grid-cols-1">
                    {group.pages.map(({ to, name, current }) => (
                      <Link
                        key={to}
                        to={to}
                        aria-current={current ? "page" : undefined}
                        className="rounded-lg px-3 py-2.5 text-sm text-muted hover:bg-white/5 hover:text-paper aria-[current=page]:bg-paper aria-[current=page]:font-semibold aria-[current=page]:text-neutral-950"
                      >
                        {name}
                      </Link>
                    ))}
                  </div>
                </section>
              ))}
            </nav>
          </aside>
          <div className="min-w-0">
            {blocked ? <Navigate to="/admin/experiences" replace /> : <Outlet />}
          </div>
        </div>
      </Page>
    </RequireAdmin>
  )
}
