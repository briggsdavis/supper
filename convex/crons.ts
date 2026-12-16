import { cronJobs } from "convex/server"
import { internal } from "./_generated/api"

const crons = cronJobs()

crons.interval("give older orders a ticket link", { hours: 1 }, internal.orders.backfill, {})

export default crons
