import { useMutation, useQuery_experimental } from "convex/react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useMatch } from "react-router"
import { api } from "../convex/_generated/api"
import { useMe } from "./components/auth.tsx"
import ChromeCursor from "./components/chrome-cursor.tsx"
import { SiteFooter } from "./components/marketing.tsx"
import { pill, PillFace } from "./components/pill.tsx"
import RgbSplitFilter from "./components/rgb-split.tsx"
import { AnnouncementBar, SitePopup } from "./components/site-promotions.tsx"
import TvStatic from "./components/tv-static.tsx"
import { routeEntered } from "./route-motion.ts"
import { lockScroll, useSmoothScroll } from "./smooth-scroll.ts"

const navLink =
  "supper-aberration group inline-flex py-2 text-[1.006rem] font-sans font-bold tracking-[0.08em] text-white uppercase max-md:text-[0.8625rem]"

function NavItem({ to, end, children }: { to: string; end?: boolean; children: string }) {
  return (
    <NavLink to={to} end={end} className={navLink}>
      {children}
    </NavLink>
  )
}

const brandLayer =
  "col-start-1 row-start-1 w-auto transition-[opacity,filter,scale] duration-600 ease-site motion-reduce:transition-none"

function useScrolled() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24)
    update()
    window.addEventListener("scroll", update, { passive: true })
    return () => window.removeEventListener("scroll", update)
  }, [])
  return scrolled
}

const links = [
  ["/experiences", "Experiences"],
  ["/movies", "Movies"],
  ["/recipes", "Recipes"],
  ["/contact", "Contact"],
] as const

// The icon at the top of the page; once you scroll, it blurs out and the full wordmark blurs in.
function NavBrand({ scrolled }: { scrolled: boolean }) {
  return (
    <Link
      to="/"
      aria-label="Scenes & Supper"
      className="supper-aberration grid h-[3.45rem] w-max items-center max-md:h-[2.875rem]"
    >
      <img
        src="/mark.png"
        alt=""
        className={`${brandLayer} h-[2.5875rem] max-md:h-[1.84rem] ${scrolled ? "scale-90 opacity-0 blur-sm" : "scale-100 opacity-100 blur-none"}`}
      />
      <img
        src="/wordmark-logo.svg"
        alt=""
        width={1093}
        height={230}
        className={`${brandLayer} h-[1.9rem] max-md:h-[1.35rem] ${scrolled ? "scale-100 opacity-100 blur-none" : "pointer-events-none scale-95 opacity-0 blur-sm"}`}
      />
    </Link>
  )
}

function MenuButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const bar =
    "absolute left-1/2 h-0.5 w-5.5 -translate-x-1/2 rounded-full bg-paper transition-[top,rotate,opacity] duration-400 ease-site motion-reduce:transition-none"
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls="mobile-menu"
      aria-label={open ? "Close menu" : "Open menu"}
      className="relative -mr-2 size-11 shrink-0 md:hidden"
    >
      <span
        className={`${bar} ${open ? "top-[calc(50%-1px)] rotate-45" : "top-[calc(50%-5px)]"}`}
      />
      <span
        className={`${bar} ${open ? "top-[calc(50%-1px)] -rotate-45" : "top-[calc(50%+3px)]"}`}
      />
    </button>
  )
}

function MobileMenu({
  open,
  account,
  onClose,
}: {
  open: boolean
  account: readonly [string, string] | null
  onClose: () => void
}) {
  useEffect(() => {
    if (!open) return
    lockScroll(true)
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => {
      lockScroll(false)
      window.removeEventListener("keydown", onKey)
    }
  }, [open, onClose])

  const items = account ? [...links, account] : links
  return (
    <div
      id="mobile-menu"
      inert={!open}
      className={`fixed inset-0 z-30 flex flex-col bg-black/85 px-6 pt-28 pb-10 backdrop-blur-xl transition-[opacity,visibility] duration-500 ease-site motion-reduce:transition-none md:hidden ${open ? "visible opacity-100" : "invisible opacity-0"}`}
    >
      <nav aria-label="Mobile navigation" className="flex flex-col">
        {items.map(([to, label], i) => (
          <NavLink
            key={to}
            to={to}
            onClick={onClose}
            style={{ transitionDelay: open ? `${80 + i * 50}ms` : "0ms" }}
            className={({ isActive }) =>
              `border-b border-white/10 py-4 font-display text-4xl font-black tracking-tight uppercase transition-[opacity,translate,filter] duration-600 ease-site motion-reduce:transition-none ${isActive ? "text-paper" : "text-paper/60"} ${open ? "translate-y-0 opacity-100 blur-none" : "translate-y-3 opacity-0 blur-sm"}`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <Link
        to="/experiences"
        onClick={onClose}
        className={`${pill} mt-auto min-h-14 w-full text-sm`}
      >
        <PillFace>Buy tickets</PillFace>
      </Link>
    </div>
  )
}

// A random id this browser keeps, so a visitor is counted once a day. Nothing personal.
function visitorId() {
  try {
    let id = localStorage.getItem("supper:visitor")
    if (!id) {
      id = crypto.randomUUID().replaceAll("-", "").slice(0, 24)
      localStorage.setItem("supper:visitor", id)
    }
    return id
  } catch {
    return crypto.randomUUID().replaceAll("-", "").slice(0, 24)
  }
}

function referrerHost() {
  try {
    const host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : ""
    return host && host !== window.location.hostname.replace(/^www\./, "") ? host : ""
  } catch {
    return ""
  }
}

export default function App() {
  useSmoothScroll()
  const { me, loading } = useMe()
  const scrolled = useScrolled()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const account = me ? (["/account", "Account"] as const) : (["/sign-in", "Sign in"] as const)
  const home = useMatch("/")
  const contact = useMatch("/contact")
  const { pathname, key } = useLocation()
  // Runs after the scroll reset and before paint, so new blocks start hidden.
  useLayoutEffect(() => routeEntered(pathname), [pathname, key])
  // The Meta Pixel snippet in index.html fires PageView on first load; this is a
  // single-page app, so fire one on each client-side navigation after that too.
  const track = useMutation(api.analytics.track)
  const firstView = useRef(true)
  useEffect(() => {
    if (pathname.startsWith("/admin")) return
    // A visit starts on the first page a tab opens, not on every reload.
    let first = firstView.current
    firstView.current = false
    try {
      if (sessionStorage.getItem("supper:visit")) first = false
      sessionStorage.setItem("supper:visit", "1")
    } catch {}
    track({
      path: pathname,
      visitor: visitorId(),
      device: window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop",
      // Where the visit came from, on its first page only: another site's host, or direct.
      referrer: first ? referrerHost() : undefined,
    }).catch(() => {})
  }, [pathname, key, track])
  const firstRoute = useRef(true)
  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false
      return
    }
    window.fbq?.("track", "PageView")
  }, [pathname, key])
  const publicPage =
    !!home || !!contact || /^\/(experiences|movies|recipes|faq)(\/|$)/.test(pathname)
  const promotionQuery = useQuery_experimental({
    query: api.promotions.current,
    args: publicPage ? {} : "skip",
  })
  const promotions = promotionQuery.status === "success" ? promotionQuery.data : undefined
  const [barHeight, setBarHeight] = useState(0)
  // Admin pages have their own bar (admin/layout.tsx) instead of the site's navigation.
  const admin = pathname.startsWith("/admin")

  return (
    <>
      <div className="supper-site flex min-h-screen flex-col overflow-x-clip text-neutral-300 selection:bg-paper selection:text-neutral-950">
        <TvStatic />
        <RgbSplitFilter />
        <div
          className="supper-header pointer-events-none fixed inset-x-0 top-0 z-40"
          hidden={admin}
        >
          {promotions?.announcement && (
            <AnnouncementBar bar={promotions.announcement} onHeightChange={setBarHeight} />
          )}
          <header
            className={`grid min-h-[6.18rem] grid-cols-[1fr_auto_1fr] items-center gap-3 px-[max(6.1vw,1.25rem)] font-sans text-paper transition-[background-color] duration-500 ease-site [text-shadow:0_1px_0.75rem_#0009] *:pointer-events-auto max-md:min-h-16 max-md:grid-cols-[1fr_auto] max-md:px-4 ${menuOpen ? "max-md:bg-transparent" : scrolled ? "max-md:bg-black/70 max-md:backdrop-blur-md" : ""}`}
          >
            <NavBrand scrolled={scrolled || menuOpen} />
            <nav className="flex items-center gap-9 max-md:hidden" aria-label="Main navigation">
              {links.map(([to, label]) => (
                <NavItem key={to} to={to}>
                  {label}
                </NavItem>
              ))}
            </nav>
            <div className="flex items-center gap-9 justify-self-end max-md:gap-2">
              {!loading && (
                <span className="max-md:hidden">
                  <NavItem to={account[0]}>{account[1]}</NavItem>
                </span>
              )}
              <Link
                to="/experiences"
                className={`${pill} min-h-11 px-6 text-[0.86rem] max-md:min-h-9 max-md:px-4 max-md:text-[0.75rem] ${menuOpen ? "max-md:invisible" : ""}`}
              >
                <PillFace>Buy tickets</PillFace>
              </Link>
              <MenuButton open={menuOpen} onToggle={() => setMenuOpen((o) => !o)} />
            </div>
          </header>
        </div>
        <MobileMenu
          open={menuOpen && !admin}
          account={loading ? null : account}
          onClose={closeMenu}
        />
        <main
          data-route-root
          className={`flex-1 transition-[margin-top] duration-700 ease-site motion-reduce:transition-none ${home || contact || admin ? "" : "pt-20 md:pt-24"}`}
          style={promotions?.announcement ? { marginTop: barHeight } : undefined}
        >
          <Outlet />
        </main>
        {publicPage && <SiteFooter />}
        {promotions?.popup && <SitePopup key={promotions.popup._id} popup={promotions.popup} />}
        <ScrollRestoration />
        <ChromeCursor />
      </div>
    </>
  )
}
