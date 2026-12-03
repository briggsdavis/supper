import { useEffect, useId, useRef } from "react"

// A small chrome arrow that leans a few pixels toward the pointer while it's over the card.
export default function ChromeArrow({ className = "" }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const id = useId()

  useEffect(() => {
    const arrow = ref.current
    const card = arrow?.closest("a")
    if (!arrow || !card || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let frame = 0
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const box = arrow.getBoundingClientRect()
        const dx = event.clientX - (box.left + box.width / 2)
        const dy = event.clientY - (box.top + box.height / 2)
        const reach = Math.hypot(dx, dy) || 1
        const pull = Math.min(1, reach / 300) * 3
        const tilt = Math.max(-12, Math.min(12, (dy / reach) * 12))
        arrow.style.transform = `translate(${((dx / reach) * pull).toFixed(2)}px, ${((dy / reach) * pull).toFixed(2)}px) rotate(${tilt.toFixed(1)}deg)`
      })
    }
    const onLeave = () => {
      cancelAnimationFrame(frame)
      arrow.style.transform = ""
    }
    card.addEventListener("pointermove", onMove)
    card.addEventListener("pointerleave", onLeave)
    return () => {
      cancelAnimationFrame(frame)
      card.removeEventListener("pointermove", onMove)
      card.removeEventListener("pointerleave", onLeave)
    }
  }, [])

  return (
    <svg
      ref={ref}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`size-[0.9em] shrink-0 transition-transform duration-500 ease-site ${className}`}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.3" stopColor="#9fb6dd" />
          <stop offset="0.5" stopColor="#1a2233" />
          <stop offset="0.72" stopColor="#6f86b0" />
          <stop offset="0.9" stopColor="#c98a4a" />
          <stop offset="1" stopColor="#f4efe6" />
        </linearGradient>
      </defs>
      <path
        d="M3 10.5h13.2l-4.6-4.6L13.7 3.8 21.9 12l-8.2 8.2-2.1-2.1 4.6-4.6H3z"
        fill={`url(#${id})`}
        stroke="rgb(255 255 255 / 0.35)"
        strokeWidth="0.6"
      />
    </svg>
  )
}
