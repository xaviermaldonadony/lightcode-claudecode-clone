export type Health = {
  status: "healthy"
  uptime: number
}

export function formatAppLabel(appName: string): string {
  return `LightCode ${appName}`
}
