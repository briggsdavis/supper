import { useAction, useQuery } from "convex/react"
import { useEffect } from "react"
import { useSearchParams } from "react-router"
import { api } from "../../convex/_generated/api"
import { linesSummary } from "../../convex/tickets.ts"
import { RequireAuth } from "../components/auth.tsx"
import { ButtonLink, Heading, Loading, Page } from "../components/ui.tsx"
import { longWhen } from "../lib.ts"

// Square sends buyers back here. New orders come back with their ticket link (?t=), so guests
// see it without signing in; checkouts started before guest checkout still use ?ref=.
export default function CheckoutSuccess() {
  const [params] = useSearchParams()
  const token = params.get("t")
  if (token) return <Success token={token} />
  return (
    <RequireAuth>
      <Success refId={params.get("ref") ?? ""} />
    </RequireAuth>
  )
}

function Success({ token, refId }: { token?: string; refId?: string }) {
  const confirm = useAction(api.square.confirm)
  const byToken = useQuery(api.orders.byToken, token ? { token } : "skip")
  const byRef = useQuery(api.orders.byRef, token ? "skip" : { ref: refId ?? "" })
  const order = token ? byToken : byRef

  useEffect(() => {
    confirm(token ? { token } : { ref: refId }).catch(console.error)
  }, [token, refId, confirm])

  if (order === undefined) return <Loading />
  if (order === null) {
    return (
      <Page className="max-w-xl py-24">
        <Heading>Order not found</Heading>
        <ButtonLink to="/account" className="mt-8">
          Your tickets
        </ButtonLink>
      </Page>
    )
  }
  const paid = order.status === "paid"

  return (
    <Page className="max-w-xl py-24">
      <Heading className="font-black uppercase">{order.title?.name ?? "Dinner"}</Heading>
      {order.event && (
        <p className="mt-6 text-lg text-neutral-300">
          {linesSummary(order.items) ||
            `${order.quantity} ${order.quantity === 1 ? "seat" : "seats"}`}{" "}
          · {longWhen(order.event)}
          <br />
          <span className="text-neutral-400">{order.event.address}</span>
        </p>
      )}
      <p className="mt-6 text-neutral-400">
        {paid
          ? `You're in. We emailed your tickets${order.email ? ` to ${order.email}` : ""}.`
          : "Confirming your payment. This takes a few seconds."}
      </p>
      <div className="mt-8 flex gap-3">
        <ButtonLink to={token ? `/tickets/${token}` : "/account"}>Your tickets</ButtonLink>
        {order.event && (
          <ButtonLink to={`/experiences/${order.event.slug}`} variant="ghost">
            Dinner details
          </ButtonLink>
        )}
      </div>
    </Page>
  )
}
