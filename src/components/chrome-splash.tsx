import { useEffect } from "react"

// A small burst of liquid chrome wherever you click: an iridescent ring plus a few droplets.
export default function ChromeSplash() {
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    const onDown = (event: PointerEvent) => {
      if (motion.matches || event.button !== 0) return
      const splash = document.createElement("span")
      splash.className = "supper-splash"
      splash.setAttribute("aria-hidden", "true")
      splash.style.left = `${event.clientX}px`
      splash.style.top = `${event.clientY}px`
      splash.style.setProperty("--spin", `${Math.round(Math.random() * 360)}deg`)
      const ring = document.createElement("span")
      ring.className = "supper-splash-ring"
      splash.append(ring)
      const drops = 7
      for (let i = 0; i < drops; i++) {
        const drop = document.createElement("span")
        drop.className = "supper-splash-drop"
        const angle = (i / drops) * Math.PI * 2 + Math.random() * 0.6
        const reach = 22 + Math.random() * 18
        drop.style.setProperty("--dx", `${(Math.cos(angle) * reach).toFixed(1)}px`)
        drop.style.setProperty("--dy", `${(Math.sin(angle) * reach).toFixed(1)}px`)
        drop.style.setProperty("--size", `${(4 + Math.random() * 5).toFixed(1)}px`)
        splash.append(drop)
      }
      document.body.append(splash)
      setTimeout(() => splash.remove(), 750)
    }
    window.addEventListener("pointerdown", onDown, { passive: true })
    return () => window.removeEventListener("pointerdown", onDown)
  }, [])
  return null
}
