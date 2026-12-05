import { Hono } from "hono"
import type { Health } from "@lightcode/shared"

const app = new Hono()

// Standardized JSON response
app.get("/", (c) => {
  return c.json({
    message: "Welcome to the Bun + Hono lightweight server!",
    status: "ok",
    timestamp: new Date().toISOString()
  })
})

app.get("/api/health", (c) => {
  const body: Health = {
    status: "healthy",
    uptime: process.uptime()
  }
  return c.json(body)
})

// Error handling
app.onError((err, c) => {
  console.error(err)
  return c.json({
    success: false,
    message: err.message || "Internal Server Error"
  }, 500)
})

// Bun runtime port configuration
const port = parseInt(process.env.PORT || "3000", 10)

console.log(`Hono server is starting on port ${port}...`)

export default {
  port,
  fetch: app.fetch
}
