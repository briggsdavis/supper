import { useMutation, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useState } from "react"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Alert, Button, Field, Heading, Loading, Select } from "../../components/ui.tsx"
import { errorText, showtime, TODAY } from "../../lib.ts"

const MAX_PINNED = 4

export default function HomepageAdmin() {
  const pinned = useQuery(api.homepage.get)
  const titles = useQuery(api.titles.list, { after: TODAY })
  if (pinned === undefined || titles === undefined) return <Loading />
  return <PinnedForm initial={pinned} titles={titles} />
}

function PinnedForm({
  initial,
  titles,
}: {
  initial: Id<"titles">[]
  titles: FunctionReturnType<typeof api.titles.list>
}) {
  const save = useMutation(api.homepage.save)
  const [ids, setIds] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const byId = new Map(titles.map((t) => [t._id, t]))
  const choices = titles
    .filter((t) => !ids.includes(t._id))
    .sort((a, b) => Number(!a.nextShow) - Number(!b.nextShow) || a.name.localeCompare(b.name))

  const change = (next: Id<"titles">[]) => {
    setSaved(false)
    setIds(next)
  }
  const move = (index: number, by: number) => {
    const next = [...ids]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    change(next)
  }

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await save({ pinnedTitleIds: ids })
      setSaved(true)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const small = "text-sm text-muted hover:text-paper disabled:opacity-30"

  return (
    <form
      className="max-w-3xl space-y-8"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="space-y-2">
        <Heading className="text-4xl md:text-5xl">Homepage</Heading>
        <p className="text-sm text-muted">
          Pin up to {MAX_PINNED} movies to the front of Now Playing, in this order. Empty spots fill
          with the movies showing soonest.
        </p>
      </div>

      {ids.length === 0 ? (
        <p className="text-sm text-muted">
          Nothing pinned. The home page shows the movies showing soonest.
        </p>
      ) : (
        <ol className="space-y-3">
          {ids.map((id, index) => {
            const title = byId.get(id)
            return (
              <li
                key={id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-line p-4"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-paper">
                    {index + 1}. {title?.name ?? "Deleted movie"}
                  </p>
                  <p className="text-sm text-muted">
                    {title?.nextShow
                      ? `Next: ${showtime(title.nextShow)}`
                      : "Hidden: no upcoming dates"}
                  </p>
                </div>
                <div className="flex shrink-0 gap-4">
                  <button
                    type="button"
                    className={small}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    Move up
                  </button>
                  <button
                    type="button"
                    className={small}
                    disabled={index === ids.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    Move down
                  </button>
                  <button
                    type="button"
                    className={small}
                    onClick={() => change(ids.filter((x) => x !== id))}
                  >
                    Remove
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {ids.length < MAX_PINNED && (
        <Field label="Pin a movie">
          <Select
            value=""
            onChange={(e) => {
              if (e.target.value) change([...ids, e.target.value as Id<"titles">])
            }}
          >
            <option value="">Choose a movie</option>
            {choices.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name}
                {t.nextShow ? "" : " (no upcoming dates)"}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {error && <Alert>{error}</Alert>}
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
        {saved && (
          <p role="status" className="text-sm text-muted">
            Saved. The home page shows the new order.
          </p>
        )}
      </div>
    </form>
  )
}
