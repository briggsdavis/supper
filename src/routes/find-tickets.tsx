import { useMutation } from "convex/react"
import { useState } from "react"
import { Link } from "react-router"
import { api } from "../../convex/_generated/api"
import { Alert, Button, Field, Heading, Input, Page } from "../components/ui.tsx"
import { errorText } from "../lib.ts"
import { usePageMeta } from "../seo.ts"

// For guests who lost their confirmation email: we email the ticket links for an address.
// The answer is the same whether or not the address bought anything.
export default function FindTickets() {
  usePageMeta("Find my tickets")
  const find = useMutation(api.orders.findTickets)
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  return (
    <Page className="max-w-md py-24">
      {sentTo ? (
        <div className="space-y-4">
          <Heading className="text-center">Check your email</Heading>
          <p className="text-neutral-300">
            If tickets were bought with <span className="text-paper">{sentTo}</span>, we sent their
            links there. It can take a minute, so check your spam folder too.
          </p>
          <Button variant="ghost" onClick={() => setSentTo(null)}>
            Use another email
          </Button>
        </div>
      ) : (
        <form
          className="space-y-6"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError(null)
            try {
              await find({ email })
              setSentTo(email.trim())
            } catch (err) {
              setError(errorText(err))
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="space-y-3 text-center">
            <Heading>Find my tickets</Heading>
            <p className="text-neutral-400">
              Enter the email you bought tickets with and we'll send you their links again.
            </p>
          </div>
          <Field label="Email">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              disabled={busy}
              autoFocus
            />
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Sending" : "Email me my tickets"}
          </Button>
          <p className="text-center text-sm text-neutral-400">
            Have an account?{" "}
            <Link to="/sign-in?next=/account" className="text-paper underline underline-offset-4">
              Sign in
            </Link>{" "}
            to see all your tickets.
          </p>
        </form>
      )}
    </Page>
  )
}
