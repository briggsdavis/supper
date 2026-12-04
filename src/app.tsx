import { useQuery_experimental } from "convex/react"
import { useEffect, useLayoutEffect, useState } from "react"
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
import { useSmoothScroll } from "./smooth-scroll.ts"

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

// The icon at the top of the page; once you scroll, it blurs out and the full wordmark blurs in.
function NavBrand() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24)
    update()
    window.addEventListener("scroll", update, { passive: true })
    return () => window.removeEventListener("scroll", update)
  }, [])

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

export default function App() {
  useSmoothScroll()
  const { me, loading } = useMe()
  const home = useMatch("/")
  const contact = useMatch("/contact")
  const { pathname, key } = useLocation()
  // Runs after the scroll reset and before paint, so new blocks start hidden.
  useLayoutEffect(() => routeEntered(pathname), [pathname, key])
  const publicPage =
    !!home || !!contact || /^\/(experiences|movies|recipes|faq)(\/|$)/.test(pathname)
  const promotionQuery = useQuery_experimental({
    query: api.promotions.current,
    args: publicPage ? {} : "skip",
  })
  const promotions = promotionQuery.status === "success" ? promotionQuery.data : undefined
  const [barHeight, setBarHeight] = useState(0)

  return (
    <>
      <div className="supper-site flex min-h-screen flex-col text-neutral-300 selection:bg-paper selection:text-neutral-950">
        <TvStatic />
        <RgbSplitFilter />
        <div className="supper-header pointer-events-none fixed inset-x-0 top-0 z-40">
          {promotions?.announcement && (
            <AnnouncementBar bar={promotions.announcement} onHeightChange={setBarHeight} />
          )}
          <header className="grid min-h-[6.18rem] grid-cols-[1fr_auto_1fr] items-center gap-3 px-[max(6.1vw,1.25rem)] font-sans text-paper [text-shadow:0_1px_0.75rem_#0009] *:pointer-events-auto max-md:grid-cols-[1fr_auto] max-md:gap-1.25 max-md:px-3 max-md:pt-2">
            <NavBrand />
            <nav
              className="flex items-center gap-9 max-md:col-span-full max-md:row-start-2 max-md:gap-4 max-md:justify-self-center"
              aria-label="Main navigation"
            >
              <NavItem to="/experiences">Experiences</NavItem>
              <NavItem to="/movies">Movies</NavItem>
              <NavItem to="/recipes">Recipes</NavItem>
              <NavItem to="/contact">Contact</NavItem>
            </nav>
            <div className="flex items-center gap-9 justify-self-end max-md:gap-4">
              {!loading && (
                <NavItem to={me ? "/account" : "/sign-in"}>{me ? "Account" : "Sign in"}</NavItem>
              )}
              <Link
                to="/experiences"
                className={`${pill} min-h-11 px-6 text-[0.86rem] max-md:min-h-9 max-md:px-4 max-md:text-[0.75rem]`}
              >
                <PillFace>Buy tickets</PillFace>
              </Link>
            </div>
          </header>
        </div>
        <main
          data-route-root
          className={`flex-1 transition-[margin-top] duration-700 ease-site motion-reduce:transition-none ${home || contact ? "" : "pt-32 md:pt-24"}`}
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
