import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { useLocation } from "react-router"
import { api } from "../../convex/_generated/api"
import type { Id } from "../../convex/_generated/dataModel"
import { errorText } from "../lib.ts"
import { ask } from "./ask.tsx"
import { useMe } from "./auth.tsx"
import { Alert, Button, ButtonLink, Textarea } from "./ui.tsx"

const when = (ts: number) =>
  new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })

export default function Comments({ titleId }: { titleId: Id<"titles"> }) {
  const comments = useQuery(api.comments.list, { titleId })
  const add = useMutation(api.comments.add)
  const remove = useMutation(api.comments.remove)
  const { isAuthenticated, loading } = useMe()
  const { pathname } = useLocation()
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <section className="mt-16 max-w-2xl border-t border-white/10 pt-12">
      <h2 className="font-display text-3xl text-paper">
        Comments{comments && comments.length > 0 ? ` (${comments.length})` : ""}
      </h2>
      {loading ? null : isAuthenticated ? (
        <form
          className="mt-6 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError(null)
            try {
              await add({ titleId, text })
              setText("")
            } catch (err) {
              setError(errorText(err))
            } finally {
              setBusy(false)
            }
          }}
        >
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What did you think?"
            aria-label="Your comment"
            maxLength={1000}
            required
          />
          {error && <Alert>{error}</Alert>}
          <Button disabled={busy || !text.trim()}>Post comment</Button>
        </form>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-4 rounded-xl border border-line p-4">
          <p className="text-neutral-300">Sign in to leave a comment.</p>
          <ButtonLink to={`/sign-in?next=${encodeURIComponent(pathname)}`} variant="ghost">
            Sign in
          </ButtonLink>
        </div>
      )}
      {comments && comments.length > 0 && (
        <ul className="mt-8 divide-y divide-white/10">
          {comments.map((c) => (
            <li key={c._id} className="py-5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold text-paper">
                  {c.author}{" "}
                  <span className="text-sm font-normal text-neutral-500">
                    {when(c._creationTime)}
                  </span>
                </p>
                {c.canDelete && (
                  <button
                    onClick={async () =>
                      (await ask("Delete this comment?")) && remove({ id: c._id })
                    }
                    className="text-sm text-neutral-500 hover:text-red-300"
                  >
                    Delete
                  </button>
                )}
              </div>
              <p className="mt-1.5 whitespace-pre-line text-neutral-300">{c.text}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
