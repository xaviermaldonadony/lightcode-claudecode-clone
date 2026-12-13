import { app } from "./app"
import { failStaleRuns } from "./session-store"

// Bun runtime port configuration
const port = parseInt(process.env.PORT || "3000", 10)

console.log(`Hono server is starting on port ${port}...`)

await failStaleRuns()

export default {
  port,
  fetch: app.fetch
}
