import { Plus } from "@phosphor-icons/react"
import { useMutation, useQuery } from "convex/react"
import { useEffect, useRef, useState } from "react"
import { Link, useNavigate } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { sectionsHtml } from "../../../convex/emailDesign.ts"
import { LAYOUTS } from "../../../convex/emailLayouts.ts"
import { ask } from "../../components/ask.tsx"
import { Alert, Button, Heading, Loading, Select } from "../../components/ui.tsx"
import { errorText } from "../../lib.ts"
import { PLACEHOLDER, Preview } from "./email-layout-form.tsx"

// Every email the site can send: the built-in ones and the ones made in the builder.
// A role is when an email is sent. Giving a designed email a role makes it replace the
// built-in email for that role.
export default function EmailBuilderList() {
  const data = useQuery(api.emailDesigns.list)
  const create = useMutation(api.emailDesigns.create)
  const remove = useMutation(api.emailDesigns.remove)
  const duplicate = useMutation(api.emailDesigns.duplicate)
  const setRole = useMutation(api.emailDesigns.setRole)
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  if (data === undefined) return <Loading />

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Heading className="text-4xl md:text-5xl">Email builder</Heading>
          <p className="max-w-2xl text-sm text-muted">
            A role is when an email is sent. Give an email you made a role and it's sent in place of
            the built-in email for that role.
          </p>
        </div>
        <Button type="button" onClick={() => setChoosing(true)}>
          Create new
        </Button>
      </div>
      {error && <Alert>{error}</Alert>}
      {choosing && (
        <LayoutChooser
          onClose={() => setChoosing(false)}
          onPick={(layout) =>
            run(async () => navigate(`/admin/email-builder/${await create({ layout })}`))
          }
        />
      )}
      <div className="overflow-x-auto rounded-lg border border-white/[0.08]">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="border-b border-white/[0.08] text-neutral-500">
            <tr>
              <th className="px-4 py-3 font-normal">Email</th>
              <th className="px-4 py-3 font-normal">Role</th>
              <th className="px-4 py-3 font-normal">Status</th>
              <th className="px-4 py-3 text-right font-normal">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {data.builtIn.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-3">
                  <p className="text-paper">{e.name}</p>
                  <p className="text-xs text-neutral-500">Built-in</p>
                </td>
                <td className="px-4 py-3 text-neutral-300">{e.roleName}</td>
                <td className="px-4 py-3">
                  <Status active={e.active} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <Link
                      to={`/admin/email-templates/${e.id}`}
                      className="rounded-full border border-line px-4 py-1.5 text-xs text-paper hover:bg-white/5"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      disabled
                      title="Built-in emails can't be deleted"
                      className="rounded-full border border-line px-4 py-1.5 text-xs text-neutral-600"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {data.designs.map((d) => (
              <tr key={d._id}>
                <td className="px-4 py-3">
                  <p className="text-paper">{d.name}</p>
                  <p className="text-xs text-neutral-500">Made in the builder</p>
                </td>
                <td className="px-4 py-3">
                  <Select
                    aria-label={`Role for ${d.name}`}
                    value={d.role ?? ""}
                    onChange={async (e) => {
                      const role = e.target.value || null
                      const taken = data.designs.find((o) => o.role === role && o._id !== d._id)
                      if (
                        taken &&
                        !(await ask(`"${taken.name}" has this role now. Move it to "${d.name}"?`))
                      )
                        return
                      void run(() => setRole({ id: d._id as Id<"emailDesigns">, role }))
                    }}
                  >
                    <option value="">No role (not sent)</option>
                    {data.roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                </td>
                <td className="px-4 py-3">
                  <Status active={d.active} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <Link
                      to={`/admin/email-builder/${d._id}`}
                      className="rounded-full border border-line px-4 py-1.5 text-xs text-paper hover:bg-white/5"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        void run(async () =>
                          navigate(
                            `/admin/email-builder/${await duplicate({ id: d._id as Id<"emailDesigns"> })}`,
                          ),
                        )
                      }
                      className="rounded-full border border-line px-4 py-1.5 text-xs text-paper hover:bg-white/5"
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (
                          !(await ask(
                            `Are you sure you want to delete "${d.name}"? This can't be undone.${d.role ? ` The built-in ${d.roleName} email will be sent again.` : ""}`,
                            "Delete",
                          ))
                        )
                          return
                        void run(() => remove({ id: d._id as Id<"emailDesigns"> }))
                      }}
                      className="rounded-full border border-line px-4 py-1.5 text-xs text-paper hover:border-red-400/60 hover:text-red-300"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Status({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${active ? "bg-emerald-400/10 text-emerald-300" : "bg-white/5 text-neutral-400"}`}
    >
      <span
        aria-hidden="true"
        className={`size-1.5 rounded-full ${active ? "bg-emerald-300" : "bg-neutral-500"}`}
      />
      {active ? "Active" : "Not active"}
    </span>
  )
}

// Start from a ready-made layout (filled in with a form) or a blank email (the builder).
function LayoutChooser({
  onClose,
  onPick,
}: {
  onClose: () => void
  onPick: (layout: string | undefined) => Promise<void>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => ref.current?.showModal(), [])
  const pick = async (layout: string | undefined) => {
    setBusy(true)
    await onPick(layout)
    setBusy(false)
    ref.current?.close()
  }
  const card =
    "group flex flex-col overflow-hidden rounded-lg border border-white/[0.08] text-left tracking-normal normal-case transition-[border-color,scale] hover:border-white/30 active:scale-[0.98] disabled:opacity-50"
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="chooser-title"
      className="m-auto max-h-[calc(100vh-2rem)] w-[min(72rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-white/10 bg-neutral-950 p-0 text-paper backdrop:bg-black/80"
    >
      <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
        <div>
          <h2 id="chooser-title" className="text-lg font-semibold text-paper">
            Start a new email
          </h2>
          <p className="mt-1 text-sm text-muted">
            Pick a layout and fill it in, or start blank and build it yourself.
          </p>
        </div>
        <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>
          Cancel
        </Button>
      </div>
      <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-5">
        <button type="button" disabled={busy} onClick={() => pick(undefined)} className={card}>
          <span className="grid h-72 place-items-center border-b border-white/[0.08] bg-white/[0.02]">
            <Plus size={28} aria-hidden="true" className="text-muted group-hover:text-paper" />
          </span>
          <span className="p-3">
            <span className="block text-sm font-semibold text-paper">Blank</span>
            <span className="mt-0.5 block text-xs text-neutral-500">
              Build it yourself, layer by layer.
            </span>
          </span>
        </button>
        {LAYOUTS.map((l) => (
          <button
            key={l.id}
            type="button"
            disabled={busy}
            onClick={() => pick(l.id)}
            className={card}
          >
            <span className="pointer-events-none block h-72 overflow-hidden border-b border-white/[0.08] bg-black">
              <Preview
                width={600}
                fit
                html={sectionsHtml({
                  subject: "",
                  background: l.background,
                  sections: l.sections(),
                  imageUrl: () => null,
                  movie: "Ratatouille",
                  link: "#",
                  siteUrl: window.location.origin,
                  placeholder: PLACEHOLDER,
                })}
              />
            </span>
            <span className="p-3">
              <span className="block text-sm font-semibold text-paper">{l.name}</span>
              <span className="mt-0.5 block text-xs text-neutral-500">{l.description}</span>
            </span>
          </button>
        ))}
      </div>
    </dialog>
  )
}
