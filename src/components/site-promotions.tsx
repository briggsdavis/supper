import { X } from "@phosphor-icons/react"
import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"
import { Link } from "react-router"
import { api } from "../../convex/_generated/api"
import { errorText } from "../lib.ts"
import { pill, PillFace } from "./pill.tsx"

type Promotions = FunctionReturnType<typeof api.promotions.current>
type Popup = NonNullable<Promotions["popup"]>
// What the popup needs to draw itself; the admin preview passes the form's current values.
export type PopupLook = Pick<
  Popup,
  | "title"
  | "text"
  | "layout"
  | "captureEmail"
  | "button"
  | "backgroundColor"
  | "textColor"
  | "titleColor"
  | "buttonColor"
  | "buttonTextColor"
> & { _id?: Popup["_id"]; imageUrl: string | null | undefined }
const sessionKey = "supper:popup-shown"
let shownInMemory = false

function wasPopupShown() {
  try {
    return shownInMemory || sessionStorage.getItem(sessionKey) === "1"
  } catch {
    return shownInMemory
  }
}

function markPopupShown() {
  shownInMemory = true
  try {
    sessionStorage.setItem(sessionKey, "1")
  } catch {
    // Keep the in-memory flag when storage is unavailable.
  }
}

// Runs `then` once the first-visit hero intro (html.supper-intro) has finished, or right away
// when there is no intro. Returns a cleanup.
function afterIntro(then: () => void) {
  const root = document.documentElement
  if (!root.classList.contains("supper-intro")) {
    then()
    return () => {}
  }
  const observer = new MutationObserver(() => {
    if (root.classList.contains("supper-intro")) return
    observer.disconnect()
    then()
  })
  observer.observe(root, { attributes: true, attributeFilter: ["class"] })
  return () => observer.disconnect()
}

const SITE_BLACK = "#050505"

// Counts a view, click or close for Marketing analytics. Views count once per visit.
function useTrackPromo(kind: "popup" | "bar", id: string | undefined) {
  const track = useMutation(api.analytics.trackPromo)
  return useCallback(
    (event: "view" | "click" | "close") => {
      if (!id) return
      if (event === "view") {
        const key = `supper:promo-seen:${id}`
        try {
          if (sessionStorage.getItem(key)) return
          sessionStorage.setItem(key, "1")
        } catch {
          // Count it anyway when storage is unavailable.
        }
      }
      track({ kind, id, event }).catch(() => {})
    },
    [track, kind, id],
  )
}

function readableText(hex: string) {
  const channels = (hex.match(/[\da-f]{2}/gi) ?? []).map((pair) => {
    const channel = Number.parseInt(pair, 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const light = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  return light > 0.179 ? "#000000" : "#ffffff"
}

function PromotionLink({
  href,
  children,
  className,
  style,
  onClick,
}: {
  href: string
  children: ReactNode
  className: string
  style?: CSSProperties
  onClick?: () => void
}) {
  if (href.startsWith("/")) {
    return (
      <Link to={href} className={className} style={style} onClick={onClick}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} className={className} style={style} onClick={onClick}>
      {children}
    </a>
  )
}

export function AnnouncementBar({
  bar,
  onHeightChange,
}: {
  bar: NonNullable<Promotions["announcement"]>
  onHeightChange: (height: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  const track = useTrackPromo("bar", bar._id)
  useEffect(() => {
    if (shown) track("view")
  }, [shown, track])

  // Drop in once the first-visit hero intro (html.supper-intro) has finished.
  useEffect(() => {
    const root = document.documentElement
    let timer: ReturnType<typeof setTimeout> | undefined
    const reveal = () => {
      timer = setTimeout(() => setShown(true), 250)
    }
    if (!root.classList.contains("supper-intro")) {
      reveal()
      return () => clearTimeout(timer)
    }
    const observer = new MutationObserver(() => {
      if (root.classList.contains("supper-intro")) return
      observer.disconnect()
      reveal()
    })
    observer.observe(root, { attributes: true, attributeFilter: ["class"] })
    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [])

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => onHeightChange(shown ? element.getBoundingClientRect().height : 0)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [bar.text, onHeightChange, shown])

  return (
    <div
      className={`grid transition-[grid-template-rows] duration-700 ease-site motion-reduce:transition-none ${shown ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
    >
      <div className="overflow-hidden">
        <div
          ref={ref}
          className={`pointer-events-auto text-center text-sm leading-snug font-medium transition-transform duration-700 ease-site motion-reduce:transition-none ${shown ? "translate-y-0" : "-translate-y-full"}`}
          style={{ backgroundColor: bar.color, color: readableText(bar.color) }}
        >
          {bar.link ? (
            <PromotionLink
              href={bar.link}
              onClick={() => track("click")}
              className="block px-4 py-2.5 wrap-break-word underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2"
            >
              {bar.text}
            </PromotionLink>
          ) : (
            <p className="px-4 py-2.5 wrap-break-word">{bar.text}</p>
          )}
        </div>
      </div>
    </div>
  )
}

export function SitePopup({ popup }: { popup: Popup }) {
  const [show, setShow] = useState(false)
  // Wait for the hero intro to finish, then give the page 3 seconds before interrupting.
  useEffect(() => {
    if (wasPopupShown()) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = afterIntro(() => {
      timer = setTimeout(() => {
        if (!wasPopupShown()) setShow(true)
      }, 3000)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [])
  return show ? <PopupDialog popup={popup} onClose={() => setShow(false)} /> : null
}

function PopupDialog({ popup, onClose }: { popup: Popup; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const [closing, setClosing] = useState(false)
  const backdropPress = useRef(false)
  const track = useTrackPromo("popup", popup._id)
  const acted = useRef(false)
  const imageUrl = popup.layout !== "none" ? popup.imageUrl : null

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const previousOverflow = document.body.style.overflow
    dialog.showModal()
    markPopupShown()
    track("view")
    closeButton.current?.focus({ preventScroll: true })
    document.body.style.overflow = "hidden"
    return () => {
      dialog.close()
      document.body.style.overflow = previousOverflow
    }
  }, [track])

  useEffect(() => {
    if (!closing) return
    // Keep close usable even if animations have been disabled by browser settings.
    const timeout = window.setTimeout(onClose, 300)
    return () => window.clearTimeout(timeout)
  }, [closing, onClose])

  function dismiss() {
    if (!acted.current) track("close")
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) onClose()
    else setClosing(true)
  }

  return (
    <dialog
      ref={ref}
      className="supper-popup fixed inset-0 m-auto h-fit w-[calc(100%-2rem)] max-w-5xl overflow-visible rounded-3xl border border-current/15 p-0 shadow-2xl"
      data-layout={imageUrl ? popup.layout : "none"}
      data-closing={closing || undefined}
      aria-labelledby={titleId}
      aria-describedby={popup.text ? descriptionId : undefined}
      style={{ backgroundColor: popup.backgroundColor || SITE_BLACK, color: popup.textColor }}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
      onPointerDown={(event) => {
        backdropPress.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (backdropPress.current && event.target === event.currentTarget) dismiss()
      }}
      onAnimationEnd={(event) => {
        if (
          closing &&
          event.currentTarget === event.target &&
          event.animationName === "supper-popup-out"
        )
          onClose()
      }}
    >
      <PopupContent
        popup={popup}
        onDismiss={dismiss}
        onAction={() => {
          acted.current = true
          track("click")
        }}
        closeRef={closeButton}
        titleId={titleId}
        descriptionId={descriptionId}
      />
    </dialog>
  )
}

type ButtonLook = { tint?: string; style?: CSSProperties }

// Everything inside the popup frame. Shared by the live popup and the admin preview.
export function PopupContent({
  popup,
  onDismiss,
  onAction,
  closeRef,
  titleId,
  descriptionId,
}: {
  popup: PopupLook
  onDismiss?: () => void
  // The popup's own button was used (before it closes).
  onAction?: () => void
  closeRef?: React.Ref<HTMLButtonElement>
  titleId?: string
  descriptionId?: string
}) {
  const imageUrl = popup.layout !== "none" ? popup.imageUrl : null
  const button: ButtonLook = {
    tint: popup.buttonColor,
    style: popup.buttonTextColor ? { color: popup.buttonTextColor } : undefined,
  }
  return (
    <>
      <div className="absolute top-5 right-5 z-10 max-sm:top-3 max-sm:right-3">
        <button
          ref={closeRef}
          aria-label="Close popup"
          type="button"
          className={`${pill} size-14 min-h-0 px-0 max-sm:size-11`}
          onClick={onDismiss}
        >
          <PillFace>
            <X size={22} aria-hidden="true" className="block" />
          </PillFace>
        </button>
      </div>
      <div className="max-h-[min(90dvh,60rem)] overflow-y-auto overscroll-contain rounded-3xl">
        <div
          className={
            imageUrl && popup.layout !== "top" ? "grid sm:grid-cols-[1fr_1.2fr]" : undefined
          }
        >
          {imageUrl && (
            <img
              src={imageUrl}
              alt=""
              className={
                popup.layout === "top"
                  ? "max-h-[26rem] w-full object-cover"
                  : `h-72 w-full object-cover sm:h-full ${popup.layout === "right" ? "sm:col-start-2 sm:row-start-1" : ""}`
              }
            />
          )}
          <div
            className={`min-w-0 space-y-8 px-8 pt-20 pb-14 sm:px-14 ${imageUrl && popup.layout === "right" ? "sm:col-start-1 sm:row-start-1" : ""}`}
          >
            <h2
              id={titleId}
              style={popup.titleColor ? { color: popup.titleColor } : undefined}
              className="text-4xl leading-[0.95] font-black tracking-tight wrap-break-word uppercase sm:text-5xl"
            >
              {popup.title}
            </h2>
            {popup.text && (
              <p id={descriptionId} className="text-xl/relaxed wrap-break-word whitespace-pre-line">
                {popup.text}
              </p>
            )}
            {popup.captureEmail && <PopupSignup id={popup._id} button={button} />}
            {popup.button && (
              <PromotionLink
                href={popup.button.link}
                className={`${pill} min-h-16 px-10 text-sm`}
                style={button.style}
                onClick={() => {
                  onAction?.()
                  onDismiss?.()
                }}
              >
                <PillFace tint={button.tint}>{popup.button.text}</PillFace>
              </PromotionLink>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function PopupSignup({ id, button }: { id?: Popup["_id"]; button: ButtonLook }) {
  const signup = useMutation(api.promotions.signup)
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (done)
    return (
      <p role="status" className="font-semibold">
        Thanks for signing up.
      </p>
    )
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true)
        setError(null)
        try {
          if (!id) return // Admin preview: nothing to sign up to.
          await signup({ popupId: id, email })
          setDone(true)
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}
    >
      <label className="block text-base font-medium" htmlFor="supper-popup-email">
        Email address
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id="supper-popup-email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="min-h-16 min-w-48 flex-1 rounded-full border border-current/30 bg-transparent px-6 text-lg"
        />
        <button
          type="submit"
          disabled={busy}
          className={`${pill} min-h-16 shrink-0 px-10 text-sm`}
          style={button.style}
        >
          <PillFace tint={button.tint}>{busy ? "Saving…" : "Sign up"}</PillFace>
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium">
          {error}
        </p>
      )}
    </form>
  )
}
