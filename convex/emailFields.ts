// Shared by the Convex functions and the admin pages, so no server imports here.

// Every email's editable wording, one entry per email. The admin's email pages edit these,
// and every email the site sends reads them, so a change shows up everywhere at once.
export const EMAIL_FIELDS = [
  {
    id: "confirmation",
    email: "Ticket confirmation",
    about: "Sent to the buyer when an order is paid, with a link to their tickets.",
    fields: [
      { key: "confirmSubject", label: "Subject line", text: "You're in: {movie}" },
      { key: "confirmHeading", label: "Line above the movie title", text: "You're coming to" },
      {
        key: "confirmIntro",
        label: "Intro paragraph",
        text: "The lights go down, the film rolls, and every course arrives with the scene it came from.",
        long: true,
      },
      {
        key: "confirmGuests",
        label: "Line before the guest list",
        text: "We've saved a place for each of you:",
      },
      { key: "confirmButton", label: "Button", text: "See your tickets" },
      { key: "confirmDetails", label: "Link under the button", text: "About this dinner" },
      { key: "confirmSignoff", label: "Sign-off", text: "See you at the table." },
    ],
  },
  {
    id: "alert",
    email: "New experience alert",
    about: "Sent to members with alerts on when a new experience is published.",
    fields: [
      { key: "alertSubject", label: "Subject line", text: "New dinner: {movie}" },
      { key: "alertHeading", label: "Line above the movie title", text: "Now booking" },
      { key: "alertIntro", label: "Opening line", text: "We just opened seats for {movie}." },
      { key: "alertTickets", label: "Ticket link label", text: "Get tickets" },
      { key: "alertUnsubscribe", label: "Unsubscribe link label", text: "Turn off these emails" },
      { key: "alertSignoff", label: "Sign-off", text: "Save us a seat at the table." },
    ],
  },
  {
    id: "reopened",
    email: "Seats reopened",
    about: "Sent to a sold-out experience's waitlist when you click Offer reopened seats.",
    fields: [
      { key: "reopenedSubject", label: "Subject line", text: "Seats opened up: {movie}" },
      { key: "reopenedHeading", label: "Line above the movie title", text: "Seats opened up" },
      {
        key: "reopenedIntro",
        label: "Intro paragraph",
        text: "Seats just opened up for {movie}. They go to whoever books first, so don't wait.",
        long: true,
      },
      { key: "reopenedButton", label: "Button", text: "Book seats" },
      { key: "reopenedSignoff", label: "Sign-off", text: "See you at the table." },
    ],
  },
  {
    id: "encore",
    email: "Encore announcement",
    about: "Sent to a sold-out experience's waitlist when you announce an encore.",
    fields: [
      { key: "encoreSubject", label: "Subject line", text: "Encore: {movie}" },
      { key: "encoreHeading", label: "Line above the movie title", text: "By popular demand" },
      {
        key: "encoreIntro",
        label: "Intro paragraph",
        text: "You joined the waitlist for {movie}, so you're hearing about the encore first. Seats go to whoever books first.",
        long: true,
      },
      { key: "encoreButton", label: "Button", text: "Book the encore" },
      { key: "encoreSignoff", label: "Sign-off", text: "See you at the table." },
    ],
  },
  {
    id: "find-tickets",
    email: "Find my tickets",
    about: "Sent when someone asks for their ticket links on the Find my tickets page.",
    fields: [
      { key: "findSubject", label: "Subject line", text: "Your Scenes & Supper tickets" },
      { key: "findHeading", label: "Line above the logo text", text: "Your tickets" },
      {
        key: "findIntro",
        label: "Intro paragraph",
        text: "Here are the tickets bought with this email address. Each link opens your tickets, no sign-in needed.",
        long: true,
      },
      { key: "findButton", label: "Link label for each order", text: "See tickets" },
      { key: "findSignoff", label: "Sign-off", text: "See you at the table." },
    ],
  },
  {
    id: "sign-in",
    email: "Sign-in link",
    about: "Sent when someone signs in.",
    fields: [
      { key: "signInSubject", label: "Subject line", text: "Your Scenes & Supper sign-in link" },
      { key: "signInHeading", label: "Line above the logo text", text: "Step inside" },
      {
        key: "signInIntro",
        label: "Intro paragraph",
        text: "Tap the button below to sign in. No password needed.",
        long: true,
      },
      { key: "signInButton", label: "Button", text: "Sign in" },
      { key: "signInSignoff", label: "Sign-off", text: "See you at the table." },
    ],
  },
  {
    id: "team-order",
    email: "Team order email",
    about:
      "Sent to Logistics and anyone with ticket emails on in Team Management, for every paid order.",
    fields: [
      { key: "teamSubject", label: "Subject line", text: "New order: {movie}" },
      { key: "teamButton", label: "Button", text: "Open the guest list" },
      { key: "teamSignoff", label: "Sign-off", text: "Scenes & Supper team" },
    ],
  },
] as const

export type EmailId = (typeof EMAIL_FIELDS)[number]["id"]
