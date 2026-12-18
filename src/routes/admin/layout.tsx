import { CaretDown } from "@phosphor-icons/react"
import { useQuery } from "convex/react"
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react"
import { Link, Navigate, Outlet, useLocation, useNavigation } from "react-router"
import { api } from "../../../convex/_generated/api"
import { EMAIL_FIELDS } from "../../../convex/emailFields.ts"
import { RequireAdmin } from "../../components/auth.tsx"
import { Page } from "../../components/ui.tsx"
import { EmailSignIn } from "../sign-in.tsx"

export default function AdminLayout() {
  const { pathname, search, hash } = useLocation()
  const section = pathname.split("/")[2]
  // The page being opened, so the highlight moves on click, before the page has loaded.
  const pending = useNavigation().location?.pathname
  const targetPath = pending?.startsWith("/admin") ? pending : pathname
  const target = targetPath.split("/")[2]
  const access = useQuery(api.access.me)
  const isSuper = access?.role === "master" || access?.role === "super"
  const isLogistics = access?.role === "logistics"
  const page = (to: string, name: string) => ({
    to,
    name,
    current: section === to.split("/")[2],
    highlighted: target === to.split("/")[2],
  })
  const groups = [
    {
      title: "Website management",
      pages: [
        page("/admin/movies", "Movies"),
        page("/admin/recipes", "Recipes"),
        page("/admin/categories", "Categories"),
        page("/admin/homepage", "Homepage"),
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
      ],
      // The Emails dropdown: campaigns, then one page per email.
      menu: {
        name: "Emails",
        pages: [
          { to: "/admin/email-campaigns", name: "Email campaigns" },
          ...EMAIL_FIELDS.map((e) => ({ to: `/admin/email-templates/${e.id}`, name: e.email })),
        ].map(({ to, name }) => ({
          to,
          name,
          current: pathname === to,
          highlighted: targetPath === to,
        })),
      },
    },
    {
      title: "Event management",
      pages: [
        {
          ...page("/admin/experiences", "Experiences"),
          current: !section || section === "experiences",
          highlighted: !target || target === "experiences",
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

  const inEmails = target === "email-campaigns" || target === "email-templates"
  const [emailsOpen, setEmailsOpen] = useState(inEmails)
  const emailsShown = emailsOpen || inEmails

  const nav = useRef<HTMLElement>(null)
  const indicator = useHighlight(nav, targetPath, emailsShown)
  const linkClass =
    "relative rounded-lg px-3 py-2.5 text-sm text-muted transition-[color,background-color,scale] duration-150 select-none hover:bg-white/5 hover:text-paper active:scale-[0.96] active:bg-white/10 active:duration-75 data-highlighted:font-semibold data-highlighted:text-neutral-950 data-highlighted:hover:bg-transparent data-highlighted:active:bg-transparent motion-reduce:active:scale-100"
  const navLink = ({
    to,
    name,
    current,
    highlighted,
  }: (typeof groups)[number]["pages"][number]) => (
    <Link
      key={to}
      to={to}
      aria-current={current ? "page" : undefined}
      data-highlighted={highlighted || undefined}
      className={linkClass}
    >
      {name}
    </Link>
  )

  return (
    <RequireAdmin signedOut={<EmailSignIn next={pathname + search + hash} admin />}>
      <Page className="max-w-none! px-[max(6.1vw,1.25rem)]! max-md:px-4!">
        <div className="grid items-start gap-8 md:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
          <aside className="border-b border-line pb-4 md:sticky md:top-26 md:border-r md:border-b-0 md:pr-5 md:pb-0">
            <nav ref={nav} aria-label="Admin navigation" className="relative">
              <span
                aria-hidden="true"
                className="admin-nav-indicator pointer-events-none absolute top-0 left-0 rounded-lg bg-paper"
                style={indicator}
              />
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
                    {group.pages.map(navLink)}
                  </div>
                  {"menu" in group && group.menu && (
                    <div className="mt-1">
                      <button
                        type="button"
                        aria-expanded={emailsShown}
                        aria-controls={`admin-nav-menu-${i}`}
                        disabled={inEmails}
                        onClick={() => setEmailsOpen(!emailsOpen)}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm tracking-normal text-muted normal-case transition-[color,background-color,scale] duration-150 select-none hover:bg-white/5 hover:text-paper active:scale-[0.96] active:bg-white/10 active:duration-75 disabled:cursor-default disabled:text-paper disabled:hover:bg-transparent disabled:active:scale-100 motion-reduce:active:scale-100"
                      >
                        {group.menu.name}
                        <CaretDown
                          size={14}
                          weight="bold"
                          aria-hidden="true"
                          className={`transition-transform duration-200 ${emailsShown ? "rotate-180" : ""}`}
                        />
                      </button>
                      {/* Always rendered so it can slide open and shut; inert while shut. */}
                      <div
                        id={`admin-nav-menu-${i}`}
                        inert={!emailsShown}
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${emailsShown ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                      >
                        <div className="overflow-hidden">
                          <div className="mt-1 ml-3 grid grid-cols-1 gap-1 border-l border-line pl-2">
                            {group.menu.pages.map(navLink)}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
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

// Places one highlight behind the chosen link. When the choice changes it slides there
// (styles in index.css); the first placement and resizes jump without animating.
function useHighlight(
  nav: RefObject<HTMLElement | null>,
  target: string | undefined,
  layout: unknown,
) {
  const [style, setStyle] = useState<CSSProperties>({ opacity: 0 })
  const placed = useRef(false)
  useLayoutEffect(() => {
    const el = nav.current
    if (!el) return
    const place = (animate: boolean) => {
      const link = el.querySelector<HTMLElement>("[data-highlighted]")
      if (!link) return setStyle({ opacity: 0 })
      const box = el.getBoundingClientRect()
      const r = link.getBoundingClientRect()
      setStyle({
        width: r.width,
        height: r.height,
        transform: `translate(${r.left - box.left}px, ${r.top - box.top}px)`,
        opacity: 1,
        transition: animate ? undefined : "none",
      })
    }
    place(placed.current)
    placed.current = true
    const ro = new ResizeObserver(() => place(false))
    ro.observe(el)
    return () => ro.disconnect()
  }, [nav, target, layout])
  return style
}
