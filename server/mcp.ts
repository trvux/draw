// MCP cho các client AI không chạy được lệnh: hai tool, bên trong gọi đúng CLI `draw` bằng token của người gọi.
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server"
import * as z from "zod/v4"

export type Cli = {
  /** Đường dẫn binary `draw`. */
  bin: string
  /** Địa chỉ server nhìn từ chính nó, để CLI gọi ngược vào. */
  internalUrl: string
}

async function run(cli: Cli, token: string, args: string[], stdin = "") {
  const proc = Bun.spawn([cli.bin, ...args], {
    env: { DRAW_URL: cli.internalUrl, DRAW_TOKEN: token },
    stdin: Buffer.from(stdin),
    stdout: "pipe",
    stderr: "pipe",
    timeout: 15_000,
  })
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  return { ok: code === 0, text: (code === 0 ? out : err.replace(/^draw: /, "")).trim() }
}

const reply = (text: string, isError = false) => ({ content: [{ type: "text" as const, text }], isError })

export function serveMcp(req: Request, token: string, publicUrl: string, cli: Cli) {
  return createMcpHandler(() => {
    const server = new McpServer({ name: "draw", version: "1.0.0" })
    server.registerTool(
      "put",
      {
        description:
          "Draw a box-and-arrow diagram into the user's draw and return its link. One edge per line: " +
          '`a "Label A" -> b "Label B" : edge label`. Chains work: `a -> b -> c`. ' +
          'Give a label only the first time. Layout is automatic. Lines starting with # are comments.',
        inputSchema: z.object({
          path: z.string().describe("folder/name of the drawing"),
          diagram: z.string().max(20_000),
          replace: z.boolean().optional().describe("overwrite an existing drawing"),
        }),
      },
      async ({ path, diagram, replace }) => {
        // CLI đọc "--force" ở bất cứ đâu, nên không để tên bản vẽ giả làm cờ.
        if (path.startsWith("-")) return reply("A name cannot start with -", true)
        const result = await run(cli, token, ["put", path, ...(replace ? ["--force"] : [])], diagram)
        return result.ok
          ? reply(result.text.replace(cli.internalUrl, publicUrl))
          : reply(result.text.replace("Add --force", "Set replace=true"), true)
      }
    )
    server.registerTool(
      "get",
      {
        description: "Read a drawing as diagram text (same syntax as put). Without a path, list all drawings.",
        inputSchema: z.object({ path: z.string().optional() }),
      },
      async ({ path }) => {
        if (path?.startsWith("-")) return reply("A name cannot start with -", true)
        const result = await run(cli, token, path ? ["get", path] : ["get"])
        return reply(result.text, !result.ok)
      }
    )
    return server
  }).fetch(req)
}
