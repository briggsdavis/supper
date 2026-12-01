import { useEffect, useRef, type ReactNode } from "react"
import { mountPill } from "../effects/chrome-pill.ts"

// Hover: the label slides up out of view while an identical copy rolls up from below.
export function RollText({ children }: { children: ReactNode }) {
  return (
    <span className="relative inline-flex shrink-0 overflow-hidden">
      <span className="flex items-center gap-[inherit] transition-transform duration-500 ease-site group-hover:-translate-y-full group-focus-visible:-translate-y-full motion-reduce:transition-none">
        {children}
      </span>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex translate-y-full items-center gap-[inherit] transition-transform duration-500 ease-site group-hover:translate-y-0 group-focus-visible:translate-y-0 motion-reduce:transition-none"
      >
        {children}
      </span>
    </span>
  )
}

function PillCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => mountPill(ref.current!), [])
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-1 h-full w-full rounded-full"
    />
  )
}

// The 3D chrome pill behind the label, with the rolling-text hover.
export function PillFace({ children }: { children: ReactNode }) {
  return (
    <>
      <PillCanvas />
      <RollText>{children}</RollText>
    </>
  )
}

export const pill =
  "supper-pill group relative isolate inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-7 text-xs font-semibold tracking-[0.08em] whitespace-nowrap text-paper uppercase [text-shadow:0_1px_0.6rem_#000,0_0_0.2rem_#000] transition-[box-shadow,translate] duration-500 ease-site hover:-translate-y-px hover:shadow-[0_0.9rem_1.6rem_-0.6rem_#000,0_0.2rem_1.4rem_-0.2rem_rgb(244_239_230/0.14)] focus-visible:shadow-[0_0.9rem_1.6rem_-0.6rem_#000,0_0.2rem_1.4rem_-0.2rem_rgb(244_239_230/0.14)] disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-50 motion-reduce:transition-none"
