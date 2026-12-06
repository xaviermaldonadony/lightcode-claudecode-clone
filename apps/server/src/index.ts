import { routes } from "./app"

// Error handling
routes.onError((err, c) => {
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
  fetch: routes.fetch
}
