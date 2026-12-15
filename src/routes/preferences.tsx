import { Check } from "@phosphor-icons/react"
import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { Navigate, useNavigate, useSearchParams } from "react-router"
import { api } from "../../convex/_generated/api"
import type { Id } from "../../convex/_generated/dataModel"
import { RequireAuth, useMe } from "../components/auth.tsx"
import { Alert, Button, Heading, Loading, Page } from "../components/ui.tsx"
import { errorText, TODAY } from "../lib.ts"

export default function Preferences() {
  return (
    <RequireAuth>
      <PreferencesPage />
    </RequireAuth>
  )
}

// Asked right after sign-in (once), and reachable from the account page to edit.
function PreferencesPage() {
  const [params] = useSearchParams()
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/account"
  const onboarding = params.has("onboarding")
  const { me } = useMe()
  const titles = useQuery(api.titles.list, { after: TODAY })

  if (!me || titles === undefined) return <Loading />
  // Already answered: don't ask again after a later sign-in.
  if (onboarding && me.likedTitles !== null) return <Navigate to={next} replace />
  return <Picker titles={titles} initial={me.likedTitles ?? []} next={next} />
}

function Picker({
  titles,
  initial,
  next,
}: {
  titles: { _id: Id<"titles">; name: string; year?: number; posterUrl: string | null }[]
  initial: Id<"titles">[]
  next: string
}) {
  const save = useMutation(api.users.setLikedTitles)
  const navigate = useNavigate()
  const [picked, setPicked] = useState(() => new Set(initial))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const finish = async (ids: Id<"titles">[]) => {
    setBusy(true)
    setError(null)
    try {
      await save({ titleIds: ids })
      navigate(next, { replace: true })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }
  const toggle = (id: Id<"titles">) =>
    setPicked((old) => {
      const set = new Set(old)
      if (set.has(id)) set.delete(id)
      else set.add(id)
      return set
    })

  return (
    <Page wide className="max-sm:px-4">
      <div className="text-center">
        <Heading>What do you like to watch?</Heading>
        <p className="mx-auto mt-4 max-w-xl text-neutral-400">
          Pick the movies you love. We'll use them to tell you about dinners you'll enjoy.
        </p>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {titles.map((t) => {
          const on = picked.has(t._id)
          return (
            <button
              key={t._id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(t._id)}
              className={`group relative overflow-hidden rounded-media border text-left transition ${on ? "border-paper" : "border-white/10 hover:border-white/40"}`}
            >
              <div className="aspect-4/5 bg-neutral-900">
                {t.posterUrl && (
                  <img
                    src={t.posterUrl}
                    alt=""
                    loading="lazy"
                    className={`h-full w-full object-cover transition ${on ? "opacity-100" : "opacity-60 group-hover:opacity-90"}`}
                  />
                )}
              </div>
              <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black to-transparent px-3 pt-10 pb-3 text-sm text-paper uppercase">
                {t.name}
                {t.year ? <span className="text-muted"> · {t.year}</span> : null}
              </span>
              {on && (
                <span className="absolute top-2.5 right-2.5 grid size-7 place-items-center rounded-full bg-paper text-neutral-950">
                  <Check size={16} weight="bold" aria-hidden="true" />
                </span>
              )}
            </button>
          )
        })}
      </div>
      {error && <div className="mt-6">{<Alert>{error}</Alert>}</div>}
      <div className="sticky bottom-4 mt-10 flex justify-center gap-3">
        <Button
          variant="ghost"
          className="bg-[#050505]"
          disabled={busy}
          onClick={() => void finish([])}
        >
          Skip
        </Button>
        <Button disabled={busy} onClick={() => void finish([...picked])}>
          Save {picked.size > 0 ? `(${picked.size})` : ""}
        </Button>
      </div>
    </Page>
  )
}
