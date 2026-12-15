// Shared by the Convex functions and the site, so no server imports here.

export const MIN_SEATS = 1
export const MAX_PER_PERSON = 6
// A "coming soon" dinner has no date yet; this keeps it last in date order and always upcoming.
export const COMING_SOON_AT = Date.UTC(2100, 0, 1)

export type TicketType = {
  id: string
  name: string
  priceCents: number
  description?: string
  includes?: string[]
}

// The ticket type added when an experience has children's tickets switched on.
export const CHILD_TICKET_ID = "children"
export const CHILD_TICKET_NAME = "Children's ticket"

export const seatsLeft = (event: { capacity: number; sold: number }) =>
  Math.max(0, event.capacity - event.sold)
export type TicketLine = { typeId: string; name: string; priceCents: number; quantity: number }

// Dinners made before ticket types existed have one price; treat it as General admission.
export function ticketTypesOf(event: { ticketTypes?: TicketType[]; priceCents: number }) {
  return event.ticketTypes?.length
    ? event.ticketTypes
    : [{ id: "general", name: "General admission", priceCents: event.priceCents }]
}

export const isComingSoon = (event: { comingSoon?: boolean }) => event.comingSoon === true

export function linesSummary(lines: TicketLine[] | undefined) {
  return (lines ?? [])
    .filter((l) => l.quantity > 0)
    .map((l) => `${l.quantity} × ${l.name}`)
    .join(", ")
}
