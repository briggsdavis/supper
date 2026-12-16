// Shared by the Convex functions and the site, so no server imports here.

// Master accounts: full access, and the only ones who manage the team.
export const MASTER_EMAILS = ["info@socialsatisfaction.agency", "max@socialsatisfaction.agency"]

export const isMasterEmail = (email: string) => MASTER_EMAILS.includes(email.trim().toLowerCase())
