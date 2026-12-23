import { describe, expect, test } from "bun:test"
import { join } from "node:path"

// Execution reads files and runs shell commands. It must only ever run on the user's machine,
// so the hosted server, and the definitions it imports, must never reach it.
const repoRoot = join(import.meta.dir, "../../..")

async function filesImporting(directory: string, forbidden: RegExp) {
  const offenders: string[] = []
  let scanned = 0
  for await (const file of new Bun.Glob("**/*.ts").scan({ cwd: join(repoRoot, directory) })) {
    scanned += 1
    if (forbidden.test(await Bun.file(join(repoRoot, directory, file)).text())) offenders.push(file)
  }
  expect(scanned).toBeGreaterThan(0)
  return offenders
}

describe("execution stays on the client", () => {
  test("the server never imports it", async () => {
    expect(await filesImporting("apps/server/src", /(from|import)\s*\(?\s*['"][^'"]*(tools\/execut|\/execution)/)).toEqual([])
  })

  test("definitions never import it", async () => {
    expect(await filesImporting("packages/tools/src/definitions", /(from|import)\s*\(?\s*['"][^'"]*execut/)).toEqual([])
  })
})
