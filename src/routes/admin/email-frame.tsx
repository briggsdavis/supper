import { useEffect, useRef, useState, type ReactNode } from "react"

// Outlines that show what can be clicked and edited inside the email.
const EDIT_CSS = `
[contenteditable]{cursor:text;outline:none;border-radius:2px}
[data-text]:hover,[data-field]:hover,[data-btn]:hover,[data-img]:hover{outline:2px dashed rgba(51,140,237,.75);outline-offset:3px}
[contenteditable]:focus{outline:2px solid #338ced;outline-offset:3px}
[data-img]{cursor:pointer}
[data-img].ss-picked{outline:2px solid #338ced;outline-offset:2px}
a{cursor:pointer}
`

// An email shown exactly as it's sent, at a given width and as tall as it is. The page
// reaches into it (same origin, no scripts of its own) to make parts editable; children are
// drawn over it, positioned from the email's own layout.
export function EmailFrame({
  html,
  width,
  onReady,
  onLayout,
  children,
}: {
  html: string
  width: number
  onReady: (doc: Document) => void
  onLayout?: () => void
  children?: ReactNode
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(900)
  const ready = useRef(onReady)
  ready.current = onReady
  const layout = useRef(onLayout)
  layout.current = onLayout

  useEffect(() => {
    const el = frame.current
    if (!el) return
    let ro: ResizeObserver | null = null
    const load = () => {
      const doc = el.contentDocument
      if (!doc) return
      const style = doc.createElement("style")
      style.textContent = EDIT_CSS
      doc.head.append(style)
      // The page scrolls with the mouse over the email (its smooth scrolling listens on the page).
      doc.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault()
          el.dispatchEvent(
            new WheelEvent("wheel", {
              deltaX: e.deltaX,
              deltaY: e.deltaY,
              deltaMode: e.deltaMode,
              clientX: e.clientX + el.getBoundingClientRect().left,
              clientY: e.clientY + el.getBoundingClientRect().top,
              bubbles: true,
              cancelable: true,
            }),
          )
        },
        { passive: false },
      )
      // Select all picks just the text being edited.
      doc.addEventListener("keydown", (e) => {
        const t = e.target as HTMLElement
        if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "a" || !t.isContentEditable) return
        e.preventDefault()
        const range = doc.createRange()
        range.selectNodeContents(t)
        const sel = doc.getSelection()
        sel?.removeAllRanges()
        sel?.addRange(range)
      })
      // Links never leave the editor.
      doc.addEventListener("click", (e) => {
        if ((e.target as Element).closest("a")) e.preventDefault()
      })
      ready.current(doc)
      ro?.disconnect()
      ro = new ResizeObserver(() => {
        setHeight(doc.documentElement.scrollHeight)
        layout.current?.()
      })
      ro.observe(doc.documentElement)
      setHeight(doc.documentElement.scrollHeight)
    }
    el.addEventListener("load", load)
    return () => {
      el.removeEventListener("load", load)
      ro?.disconnect()
    }
  }, [])

  return (
    <div className="relative mx-auto" style={{ width, height }}>
      <iframe
        ref={frame}
        title="Email"
        srcDoc={html}
        className="block border-0"
        style={{ width, height }}
      />
      <div className="pointer-events-none absolute inset-0">{children}</div>
    </div>
  )
}

// A small panel floating over the email (pointer events back on).
export function Floating({
  x,
  y,
  children,
  className = "",
}: {
  x: number
  y: number
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={`pointer-events-auto absolute z-10 ${className}`}
      style={{ left: x, top: y }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  )
}

export const panel =
  "rounded-lg border border-white/10 bg-neutral-950/95 p-2 text-paper shadow-2xl shadow-black/60 backdrop-blur"
