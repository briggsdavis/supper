import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

export const vKind = v.union(v.literal("movie"), v.literal("show"))
export const vCourse = v.object({ course: v.string(), dish: v.string() })
export const vTicketType = v.object({
  id: v.string(),
  name: v.string(),
  priceCents: v.number(),
})
export const vTicketLine = v.object({
  typeId: v.string(),
  name: v.string(),
  priceCents: v.number(),
  quantity: v.number(),
})
export const vHowItWorksStep = v.object({
  title: v.string(),
  text: v.string(),
  imageId: v.optional(v.id("_storage")),
  // Outside image (the original stock photos) when nothing was uploaded.
  imageUrl: v.optional(v.string()),
})
export const vOrderStatus = v.union(v.literal("pending"), v.literal("paid"), v.literal("expired"))
export const vPopupLayout = v.union(
  v.literal("left"),
  v.literal("right"),
  v.literal("top"),
  v.literal("none"),
)
export const vAnnouncementFields = {
  text: v.string(),
  color: v.string(),
  link: v.optional(v.string()),
  active: v.boolean(),
}
export const vPopupFields = {
  title: v.string(),
  text: v.string(),
  backgroundColor: v.string(),
  textColor: v.string(),
  // Optional overrides; left out, the popup keeps the original look (title in the text
  // colour, plain chrome buttons with light text).
  titleColor: v.optional(v.string()),
  buttonColor: v.optional(v.string()),
  buttonTextColor: v.optional(v.string()),
  layout: vPopupLayout,
  captureEmail: v.boolean(),
  button: v.optional(v.object({ text: v.string(), color: v.string(), link: v.string() })),
  active: v.boolean(),
}

export default defineSchema({
  adminAccess: defineTable({
    email: v.string(),
    role: v.union(v.literal("super"), v.literal("admin")),
    addedBy: v.string(),
  })
    .index("by_email", ["email"])
    .index("by_addedBy", ["addedBy"]),
  announcementBars: defineTable(vAnnouncementFields).index("by_active", ["active"]),
  howItWorks: defineTable({ steps: v.array(vHowItWorksStep) }),
  emailCopy: defineTable({ text: v.record(v.string(), v.string()) }),
  popups: defineTable({
    ...vPopupFields,
    imageId: v.optional(v.id("_storage")),
  }).index("by_active", ["active"]),
  popupSignups: defineTable({
    popupId: v.optional(v.id("popups")),
    popupTitle: v.string(),
    email: v.string(),
  }).index("by_popupId_and_email", ["popupId", "email"]),

  users: defineTable({
    name: v.optional(v.string()),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    alerts: v.optional(v.boolean()),
    likedTitles: v.optional(v.array(v.id("titles"))),
  }).index("by_alerts", ["alerts"]),

  titles: defineTable({
    slug: v.string(),
    name: v.string(),
    kind: vKind,
    year: v.optional(v.number()),
    synopsis: v.string(),
    experience: v.optional(v.string()),
    posterId: v.optional(v.id("_storage")),
  })
    .index("by_slug", ["slug"])
    .searchIndex("search_name", { searchField: "name" }),

  titleMedia: defineTable({
    titleId: v.id("titles"),
    storageId: v.id("_storage"),
    kind: v.union(v.literal("image"), v.literal("video")),
    order: v.number(),
  }).index("by_titleId_and_order", ["titleId", "order"]),

  recipes: defineTable({
    titleId: v.id("titles"),
    slug: v.string(),
    name: v.string(),
    summary: v.string(),
    course: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
    videoUrl: v.optional(v.string()),
    sceneVideoUrl: v.optional(v.string()),
    sourceUrl: v.optional(v.string()),
    ingredients: v.array(v.string()),
    steps: v.array(v.string()),
  })
    .index("by_slug", ["slug"])
    .index("by_titleId", ["titleId"]),

  events: defineTable({
    slug: v.string(),
    titleId: v.id("titles"),
    startsAt: v.number(),
    comingSoon: v.optional(v.boolean()),
    venue: v.optional(v.string()),
    address: v.string(),
    // Lowest ticket price, for "from $X" listings.
    priceCents: v.number(),
    capacity: v.number(),
    ticketTypes: v.optional(v.array(vTicketType)),
    sold: v.number(),
    menu: v.array(vCourse),
    note: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
    published: v.boolean(),
  })
    .index("by_slug", ["slug"])
    .index("by_titleId", ["titleId"])
    .index("by_startsAt", ["startsAt"])
    .index("by_published_and_startsAt", ["published", "startsAt"]),

  orders: defineTable({
    userId: v.id("users"),
    eventId: v.id("events"),
    quantity: v.number(),
    items: v.optional(v.array(vTicketLine)),
    guests: v.optional(v.array(v.object({ firstName: v.string(), lastName: v.string() }))),
    dietary: v.optional(v.string()),
    amountCents: v.number(),
    status: vOrderStatus,
    squareOrderId: v.optional(v.string()),
    paymentLinkId: v.optional(v.string()),
    paymentId: v.optional(v.string()),
    checkedIn: v.boolean(),
  })
    .index("by_userId", ["userId"])
    .index("by_eventId", ["eventId"])
    .index("by_userId_and_eventId", ["userId", "eventId"])
    .index("by_squareOrderId", ["squareOrderId"]),

  suggestions: defineTable({
    userId: v.id("users"),
    movie: v.string(),
    food: v.string(),
  }),
})
