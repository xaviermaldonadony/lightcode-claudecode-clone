import { describe, expect, test } from "bun:test"
import { z } from "zod"
import { isToolName, toolDefinitions } from "./index"

describe("toolDefinitions", () => {
  test("lists the seven tools", () => {
    expect(Object.keys(toolDefinitions).sort()).toEqual(
      ["bash", "edit_file", "glob", "grep", "list_dir", "read_file", "write_file"],
    )
  })

  test("each has a description and an object input schema", () => {
    for (const [name, definition] of Object.entries(toolDefinitions)) {
      expect(definition.description.length, name).toBeGreaterThan(0)
      expect(z.toJSONSchema(definition.inputSchema).type, name).toBe("object")
    }
  })
})

describe("isToolName", () => {
  test("accepts defined tools only", () => {
    expect(isToolName("read_file")).toBe(true)
    expect(isToolName("constructor")).toBe(false)
    expect(isToolName("toString")).toBe(false)
    expect(isToolName("rm_rf")).toBe(false)
  })
})
