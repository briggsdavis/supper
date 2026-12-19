import { useMutation, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useState } from "react"
import { api } from "../../../convex/_generated/api"
import { MASTER_EMAILS } from "../../../convex/masters.ts"
import { ask } from "../../components/ask.tsx"
import { Alert, Button, Empty, Field, Input, Loading, Select } from "../../components/ui.tsx"
import { errorText } from "../../lib.ts"

type Role = "super" | "admin" | "logistics"
type Member = FunctionReturnType<typeof api.access.list>[number]

export const ROLE_LABEL: Record<Role, string> = {
  super: "Website super",
  admin: "Website regular",
  logistics: "Logistics",
}

const ROLE_HINT: Record<Role, string> = {
  super: "Everything, including analytics.",
  admin: "Everything except analytics and Team Management.",
  logistics: "Experiences (guest lists and check-in) and Orders only. Always gets ticket emails.",
}

export default function Team() {
  const me = useQuery(api.access.me)
  const rows = useQuery(api.access.list)
  if (me === undefined || rows === undefined) return <Loading />
  if (me?.role !== "master") return <Empty>Only the master account can manage the team.</Empty>

  return (
    <section className="max-w-4xl space-y-8">
      <div>
        <h1 className="font-display text-4xl text-paper">Team Management</h1>
        <p className="mt-3 text-muted">
          Everyone on the team signs in to the admin with their email. Ticket emails go out for
          every paid order.
        </p>
      </div>
      <MemberForm />
      <div>
        <h2 className="mb-3 text-lg font-semibold text-paper">
          Team ({rows.length + MASTER_EMAILS.length})
        </h2>
        <ul className="divide-y divide-line border-y border-line">
          {MASTER_EMAILS.map((email) => (
            <li key={email} className="flex flex-wrap items-center gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-paper">Master account{email === me.email ? " (you)" : ""}</p>
                <p className="truncate text-sm text-muted">{email}</p>
              </div>
              <span className="rounded-full bg-paper px-3 py-1 text-xs font-semibold text-neutral-950">
                Master
              </span>
            </li>
          ))}
          {rows.map((row) => (
            <MemberRow key={row._id} member={row} />
          ))}
        </ul>
        {rows.length === 0 && (
          <p className="mt-4 text-sm text-muted">No one else is on the team yet.</p>
        )}
      </div>
    </section>
  )
}

function RoleFields({
  role,
  ticketEmails,
  onRole,
  onTicketEmails,
}: {
  role: Role
  ticketEmails: boolean
  onRole: (role: Role) => void
  onTicketEmails: (on: boolean) => void
}) {
  return (
    <>
      <Field label="Access level" hint={ROLE_HINT[role]}>
        <Select value={role} onChange={(e) => onRole(e.target.value as Role)}>
          {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
      </Field>
      <label className="flex items-center gap-3 self-center text-sm text-neutral-300">
        <input
          type="checkbox"
          checked={role === "logistics" || ticketEmails}
          disabled={role === "logistics"}
          onChange={(e) => onTicketEmails(e.target.checked)}
          className="size-4 accent-[#f4efe6]"
        />
        Gets ticket emails
      </label>
    </>
  )
}

function MemberForm() {
  const add = useMutation(api.access.add)
  const [f, setF] = useState({ name: "", email: "", role: "admin" as Role, ticketEmails: false })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="space-y-4 rounded-2xl border border-line p-5"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          await add(f)
          setF({ name: "", email: "", role: "admin", ticketEmails: false })
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}
    >
      <h2 className="text-lg font-semibold text-paper">Add someone</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        </Field>
        <Field label="Email">
          <Input
            type="email"
            placeholder="name@example.com"
            value={f.email}
            onChange={(e) => setF({ ...f, email: e.target.value })}
            required
          />
        </Field>
        <RoleFields
          role={f.role}
          ticketEmails={f.ticketEmails}
          onRole={(role) => setF({ ...f, role })}
          onTicketEmails={(ticketEmails) => setF({ ...f, ticketEmails })}
        />
      </div>
      {error && <Alert>{error}</Alert>}
      <Button disabled={busy}>Add to team</Button>
    </form>
  )
}

function MemberRow({ member }: { member: Member }) {
  const update = useMutation(api.access.update)
  const remove = useMutation(api.access.remove)
  const [editing, setEditing] = useState(false)
  const [f, setF] = useState({
    name: member.name,
    role: member.role as Role,
    ticketEmails: member.ticketEmails,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!editing)
    return (
      <li className="flex flex-wrap items-center gap-4 py-4">
        <div className="min-w-0 flex-1">
          <p className={member.name ? "text-paper" : "text-muted italic"}>
            {member.name || "No name yet"}
          </p>
          <p className="truncate text-sm text-muted">{member.email}</p>
        </div>
        {member.ticketEmails && (
          <span className="rounded-full border border-line px-3 py-1 text-xs text-neutral-300">
            Ticket emails
          </span>
        )}
        <span
          className={`rounded-full px-3 py-1 text-xs ${
            member.role === "super"
              ? "bg-paper font-semibold text-neutral-950"
              : member.role === "logistics"
                ? "bg-sky-400/15 text-sky-200"
                : "bg-white/5 text-neutral-300"
          }`}
        >
          {ROLE_LABEL[member.role as Role]}
        </span>
        <Button type="button" variant="ghost" onClick={() => setEditing(true)}>
          Edit
        </Button>
      </li>
    )

  return (
    <li className="py-4">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError(null)
          try {
            await update({ id: member._id, ...f })
            setEditing(false)
          } catch (err) {
            setError(errorText(err))
          } finally {
            setBusy(false)
          }
        }}
      >
        <p className="text-sm text-muted">{member.email}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          </Field>
          <div className="hidden sm:block" />
          <RoleFields
            role={f.role}
            ticketEmails={f.ticketEmails}
            onRole={(role) => setF({ ...f, role })}
            onTicketEmails={(ticketEmails) => setF({ ...f, ticketEmails })}
          />
        </div>
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={busy}>Save</Button>
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={busy}
            className="ml-auto"
            onClick={async () => {
              if (
                !(await ask(
                  `Remove ${member.name || member.email} from the team? They'll be signed out.`,
                ))
              )
                return
              try {
                await remove({ id: member._id })
              } catch (err) {
                setError(errorText(err))
              }
            }}
          >
            Remove
          </Button>
        </div>
      </form>
    </li>
  )
}
