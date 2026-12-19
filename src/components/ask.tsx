import { useEffect, useId, useRef } from "react"
import { createRoot } from "react-dom/client"
import { Button } from "./ui.tsx"

// The site's own "Are you sure?" box, in place of the browser's. Resolves true when the
// person confirms. The button says what will happen ("Delete", "Remove", "Send"...).
export function ask(message: string, confirmLabel?: string): Promise<boolean> {
  const label = confirmLabel ?? /^\s*(delete|remove|email|move)\b/i.exec(message)?.[1] ?? "Continue"
  return new Promise((resolve) => {
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    const done = (yes: boolean) => {
      root.unmount()
      host.remove()
      resolve(yes)
    }
    root.render(<AskDialog message={message} label={capital(label)} onDone={done} />)
  })
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1).toLowerCase()

function AskDialog({
  message,
  label,
  onDone,
}: {
  message: string
  label: string
  onDone: (yes: boolean) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onDone(false)
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onDone(false)
      }}
      className="supper-popup fixed inset-0 m-auto h-fit w-[calc(100%-2rem)] max-w-md rounded-2xl border border-white/10 bg-[#0f1013] p-0 text-paper shadow-2xl backdrop:bg-black/70"
    >
      <div className="p-6">
        <p id={id} className="text-base leading-relaxed text-pretty">
          {message}
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button type="button" variant="ghost" onClick={() => onDone(false)} autoFocus>
            Cancel
          </Button>
          <Button type="button" onClick={() => onDone(true)}>
            {label}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
