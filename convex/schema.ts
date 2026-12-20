import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"
import { vBackground, vBlock, vSection } from "./emailDesign"

export const vKind = v.union(v.literal("movie"), v.literal("show"))
export const vCourse = v.object({
  course: v.string(),
  dish: v.string(),
  imageId: v.optional(v.id("_storage")),
  // Set once the course has been published as a recipe.
  recipeId: v.optional(v.id("recipes")),
})
export const vTicketType = v.object({
  id: v.string(),
  name: v.string(),
  priceCents: v.number(),
  description: v.optional(v.string()),
  // "What's included" bullet points, shown under Learn more.
  includes: v.optional(v.array(v.string())),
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
  // The team. "admin" is a website regular; logistics only sees experiences and orders.
  adminAccess: defineTable({
    email: v.string(),
    name: v.optional(v.string()),
    role: v.union(v.literal("super"), v.literal("admin"), v.literal("logistics")),
    // Gets an email for every paid ticket order. Always on for logistics.
    ticketEmails: v.optional(v.boolean()),
    addedBy: v.string(),
  })
    .index("by_email", ["email"])
    .index("by_addedBy", ["addedBy"]),
  announcementBars: defineTable(vAnnouncementFields).index("by_active", ["active"]),
  howItWorks: defineTable({ steps: v.array(vHowItWorksStep) }),
  // Movies pinned to the front of the home page's Now Playing list, in order.
  homepage: defineTable({ pinnedTitleIds: v.array(v.id("titles")) }),
  emailCopy: defineTable({ text: v.record(v.string(), v.string()) }),
  // Emails made in the email builder. `role` is when it's sent (one of the built-in emails'
  // ids); a design with a role replaces that built-in email.
  emailDesigns: defineTable({
    name: v.string(),
    subject: v.string(),
    background: vBackground,
    // Older designs; new ones use `sections`.
    blocks: v.optional(v.array(vBlock)),
    sections: v.optional(v.array(vSection)),
    // Made from a ready-made layout: opens in the fill-in form instead of the builder.
    layout: v.optional(v.string()),
    role: v.optional(v.string()),
  }).index("by_role", ["role"]),
  popups: defineTable({
    ...vPopupFields,
    imageId: v.optional(v.id("_storage")),
  }).index("by_active", ["active"]),
  // Every pop-up and announcement bar that was ever saved or shown, kept after it's deleted so
  // its numbers stay in Marketing analytics. `removed`: taken out of analytics by an admin.
  promoHistory: defineTable({
    kind: v.union(v.literal("popup"), v.literal("bar")),
    promoId: v.string(),
    title: v.string(),
    removed: v.optional(v.boolean()),
  }).index("by_promoId", ["promoId"]),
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
    categories: v.optional(v.array(v.string())),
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
    // Both optional: a recipe can stand alone.
    titleId: v.optional(v.id("titles")),
    eventId: v.optional(v.id("events")),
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
    .index("by_titleId", ["titleId"])
    .index("by_eventId", ["eventId"]),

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
    // Guest guide.
    runtimeMinutes: v.optional(v.number()),
    ageGuidance: v.optional(v.string()),
    accessibility: v.optional(v.string()),
    nonAlcoholic: v.optional(v.string()),
    // On: a "Children's ticket" type is offered. Off: children need a regular ticket.
    childTickets: v.optional(v.boolean()),
    sellingFast: v.optional(v.boolean()),
    greatForKids: v.optional(v.boolean()),
    // Link preview image; the movie poster when not set.
    shareImageId: v.optional(v.id("_storage")),
  })
    .index("by_slug", ["slug"])
    .index("by_titleId", ["titleId"])
    .index("by_startsAt", ["startsAt"])
    .index("by_published_and_startsAt", ["published", "startsAt"]),

  orders: defineTable({
    // Unset for guest checkout. The buyer's email is always on `email`.
    userId: v.optional(v.id("users")),
    email: v.optional(v.string()),
    // The private ticket link (/tickets/<token>), so the tickets open without signing in.
    token: v.optional(v.string()),
    resentAt: v.optional(v.number()),
    eventId: v.id("events"),
    quantity: v.number(),
    items: v.optional(v.array(vTicketLine)),
    guests: v.optional(v.array(v.object({ firstName: v.string(), lastName: v.string() }))),
    dietary: v.optional(v.string()),
    allergies: v.optional(v.string()),
    seating: v.optional(v.string()),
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
    .index("by_email", ["email"])
    .index("by_email_and_eventId", ["email", "eventId"])
    .index("by_token", ["token"])
    .index("by_squareOrderId", ["squareOrderId"]),
  // When someone last asked Find my tickets for an email, to limit how often it sends.
  ticketLookups: defineTable({ email: v.string(), sentAt: v.number() }).index("by_email", [
    "email",
  ]),

  waitlist: defineTable({
    eventId: v.id("events"),
    email: v.string(),
    partySize: v.number(),
    offeredAt: v.optional(v.number()),
    encoreAt: v.optional(v.number()),
  })
    .index("by_eventId", ["eventId"])
    .index("by_eventId_and_email", ["eventId", "email"]),

  comments: defineTable({
    titleId: v.id("titles"),
    userId: v.id("users"),
    text: v.string(),
  }).index("by_titleId", ["titleId"]),

  // One document: which categories show as filters on the site.
  categorySettings: defineTable({ filters: v.array(v.string()) }),

  // First-party analytics, counted per day: views and visitors, plus views by page,
  // referrer and device. `day` is YYYY-MM-DD in New York time.
  analyticsDaily: defineTable({
    day: v.string(),
    metric: v.union(
      v.literal("views"),
      v.literal("visitors"),
      v.literal("page"),
      v.literal("referrer"),
      v.literal("device"),
      // Pop-ups and announcement bars: key is "<popup|bar>:<id>:<view|click|close>".
      v.literal("promo"),
    ),
    key: v.string(),
    count: v.number(),
  }).index("by_day_and_metric_and_key", ["day", "metric", "key"]),
  // Which anonymous browser ids were already counted on a day.
  analyticsVisitors: defineTable({ visitor: v.string(), day: v.string() }).index(
    "by_visitor_and_day",
    ["visitor", "day"],
  ),

  suggestions: defineTable({
    userId: v.id("users"),
    movie: v.string(),
    food: v.string(),
  }),
})
