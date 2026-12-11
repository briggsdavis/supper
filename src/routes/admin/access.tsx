import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { api } from "../../../convex/_generated/api"
import {
  Alert,
  Button,
  Empty,
  Field,
  Heading,
  Input,
  Loading,
  Select,
} from "../../components/ui.tsx"

type Role = "super" | "admin"

const ROLE_LABEL: Record<Role, string> = { super: "Super admin", admin: "Admin" }

export default function Access() {
  const me = useQuery(api.access.me)
  const rows = useQuery(api.access.list)
  const add = useMutation(api.access.add)
  const remove = useMutation(api.access.remove)
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<Role>("admin")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError("")
    try {
      await fn()
      return true
    } catch (err) {
      const data = (err as { data?: unknown }).data
      setError(typeof data === "string" ? data : "Something went wrong. Try again.")
      return false
    } finally {
      setBusy(false)
    }
  }

  if (me === undefined || rows === undefined) return <Loading />
  if (!me || me.role === "admin") return <Empty>You don't have access to this page.</Empty>

  return (
    <section className="space-y-6">
      <Heading className="text-4xl md:text-5xl">Access</Heading>
      <p className="max-w-2xl text-muted">
        Approve an email so that person can use the admin dashboard after signing in. Super admins
        can also approve other admins.
      </p>
      <form
        className="flex flex-col gap-4 rounded-2xl border border-line p-5 sm:flex-row sm:items-end"
        onSubmit={async (event) => {
          event.preventDefault()
          if (await run(() => add({ email, role }))) setEmail("")
        }}
      >
        <div className="flex-1">
          <Field label="Email">
            <Input
              type="email"
              required
              placeholder="name@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
        </div>
        <Field label="Role">
          <Select value={role} onChange={(event) => setRole(event.target.value as Role)}>
            <option value="admin">Admin</option>
            <option value="super">Super admin</option>
          </Select>
        </Field>
        <Button type="submit" disabled={busy || !email}>
          Add access
        </Button>
      </form>
      {error && <Alert>{error}</Alert>}
      {rows.length === 0 ? (
        <Empty>
          {me.role === "master" ? "No one has access yet." : "You haven't added anyone yet."}
        </Empty>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {rows.map((row) => (
            <li key={row._id} className="flex items-center gap-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-paper">{row.email}</p>
                {me.role === "master" && (
                  <p className="truncate text-xs text-muted">Added by {row.addedBy}</p>
                )}
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs ${
                  row.role === "super"
                    ? "bg-paper font-semibold text-neutral-950"
                    : "bg-white/5 text-muted"
                }`}
              >
                {ROLE_LABEL[row.role]}
              </span>
              {row.canRemove ? (
                <Button
                  type="button"
                  variant="danger"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Remove access for ${row.email}? They'll be signed out.`)) {
                      void run(() => remove({ id: row._id }))
                    }
                  }}
                >
                  Remove
                </Button>
              ) : (
                <span className="w-[5.5rem]" />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
