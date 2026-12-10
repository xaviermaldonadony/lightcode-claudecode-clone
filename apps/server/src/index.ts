import { app } from "./app"

// Bun runtime port configuration
const port = parseInt(process.env.PORT || "3000", 10)

console.log(`Hono server is starting on port ${port}...`)

export default {
  port,
  fetch: app.fetch
}
