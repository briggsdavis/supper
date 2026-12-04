import { useEffect, useRef } from "react"
import { createStatic, SCALE, type StaticMessage } from "../effects/tv-static-noise"

export default function TvStatic() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = ref.current
    if (!host) return
    const canvas = document.createElement("canvas")
    canvas.className = "h-full w-full"
    host.append(canvas)

    let worker: Worker | undefined
    let send: ((m: StaticMessage) => void) | null
    if ("transferControlToOffscreen" in canvas) {
      const offscreen = canvas.transferControlToOffscreen()
      worker = new Worker(new URL("../effects/tv-static.worker.ts", import.meta.url), {
        type: "module",
      })
      worker.postMessage({ canvas: offscreen }, [offscreen])
      send = (m) => worker!.postMessage(m)
    } else {
      send = createStatic(canvas)
    }
    if (!send) return

    const still = window.matchMedia("(prefers-reduced-motion: reduce)")
    const size = () =>
      send!({
        width: Math.ceil(innerWidth * SCALE),
        height: Math.ceil(innerHeight * SCALE),
      })
    const run = () => send!({ playing: !still.matches && !document.hidden })

    size()
    run()
    window.addEventListener("resize", size)
    document.addEventListener("visibilitychange", run)
    still.addEventListener("change", run)
    return () => {
      send!({ playing: false })
      worker?.terminate()
      canvas.remove()
      window.removeEventListener("resize", size)
      document.removeEventListener("visibilitychange", run)
      still.removeEventListener("change", run)
    }
  }, [])

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div ref={ref} className="absolute inset-0 opacity-[0.143] [contain:strict]" />
      <div className="absolute inset-x-0 top-0 h-[35vh] bg-linear-to-b from-transparent via-white/10 to-transparent will-change-transform motion-safe:animate-hum motion-reduce:hidden" />
    </div>
  )
}
