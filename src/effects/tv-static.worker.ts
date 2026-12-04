import { createStatic, type StaticMessage } from "./tv-static-noise"

let handle: ((m: StaticMessage) => void) | null = null

self.onmessage = (e: MessageEvent<StaticMessage>) => {
  if (e.data.canvas) handle = createStatic(e.data.canvas)
  handle?.(e.data)
}
