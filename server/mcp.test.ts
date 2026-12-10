// Dùng đúng client MCP chính thức nói chuyện qua mạng với server thật và CLI thật.
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createApp } from "./auth"

let dir: string
let server: ReturnType<typeof Bun.serve>
let app: Awaited<ReturnType<typeof createApp>>
let cookie: string
let base: string

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "draw-mcp-"))
  const bin = join(dir, "draw-bin")
  const build = Bun.spawnSync(["go", "build", "-o", bin, "."], { cwd: join(import.meta.dir, "../cli") })
  if (build.exitCode !== 0) throw new Error(build.stderr.toString())
  server = Bun.serve({ port: 0, fetch: (req) => app(req) })
  base = `http://127.0.0.1:${server.port}`
  const passwordHash = await Bun.password.hash("admin-test-pass", { algorithm: "bcrypt", cost: 4 })
  app = await createApp(join(dir, "data"), { passwordHash, bin, internalUrl: base })
  const login = await fetch(base + "/api/login", {
    method: "POST",
    body: JSON.stringify({ name: "vux", password: "admin-test-pass" }),
  })
  cookie = login.headers.get("set-cookie")!.split(";")[0]
}, 60_000)
afterAll(async () => {
  server.stop(true)
  await rm(dir, { recursive: true, force: true })
})

const create = async (name: string) =>
  (await (
    await fetch(base + "/api/token", { method: "POST", headers: { cookie }, body: JSON.stringify({ name }) })
  ).json()) as { id: string; token: string }

async function connect(token: string) {
  const client = new Client({ name: "test", version: "1" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    })
  )
  return client
}

const text = (result: unknown) => (result as { content: { text: string }[] }).content[0].text

test("a client draws a diagram and reads it back", async () => {
  const client = await connect((await create("claude")).token)
  expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual(["get", "put"])
  const diagram = 'web "Web app" -> api : HTTPS\n'
  const put = await client.callTool({ name: "put", arguments: { path: "work/sơ đồ", diagram } })
  expect(text(put)).toBe(`${base}/#work%2Fs%C6%A1%20%C4%91%E1%BB%93`)
  expect(text(await client.callTool({ name: "get", arguments: { path: "work/sơ đồ" } }))).toBe(diagram.trim())
  expect(text(await client.callTool({ name: "get", arguments: {} }))).toBe("work/sơ đồ")

  const again = await client.callTool({ name: "put", arguments: { path: "work/sơ đồ", diagram: "a -> b" } })
  expect(again.isError).toBe(true)
  expect(text(again)).toContain("replace")
  const replaced = await client.callTool({
    name: "put",
    arguments: { path: "work/sơ đồ", diagram: "a -> b", replace: true },
  })
  expect(replaced.isError).toBeFalsy()
  const broken = await client.callTool({ name: "put", arguments: { path: "x", diagram: "a ->" } })
  expect(broken.isError).toBe(true)
  expect(text(broken)).toContain("line 1")
  await client.close()
})

test("each client has its own token, revocable on its own", async () => {
  const [one, two] = [await create("one"), await create("two")]
  const list = async () =>
    (await (await fetch(base + "/api/token", { headers: { cookie } })).json()) as { id: string; name: string }[]
  expect((await list()).map((t) => t.name)).toEqual(["claude", "one", "two"])
  expect(JSON.stringify(await list())).not.toContain(one.token)
  await fetch(`${base}/api/token?id=${one.id}`, { method: "DELETE", headers: { cookie } })
  const status = async (token: string) =>
    (await fetch(base + "/api/tree", { headers: { authorization: `Bearer ${token}` } })).status
  expect(await status(one.token)).toBe(401)
  expect(await status(two.token)).toBe(200)
})

test("MCP needs a token; a session cookie or a bad token is not enough", async () => {
  for (const headers of [{}, { cookie }, { authorization: "Bearer nope" }] as Record<string, string>[]) {
    const res = await fetch(base + "/mcp", { method: "POST", headers, body: "{}" })
    expect(res.status).toBe(401)
    expect(res.headers.get("www-authenticate")).toStartWith("Bearer ")
  }
})
