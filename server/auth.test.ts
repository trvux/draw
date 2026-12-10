import { afterAll, beforeAll, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createApp } from "./auth"

let dir: string
let app: Awaited<ReturnType<typeof createApp>>
let admin: string
let passwordHash: string

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "draw-auth-"))
  // Dữ liệu của bản một người, để kiểm tra việc chuyển kho.
  await mkdir(join(dir, "old project"))
  await writeFile(join(dir, "old project", "plan.excalidraw"), "{}")
  passwordHash = await Bun.password.hash("admin-test-pass", { algorithm: "bcrypt", cost: 4 })
  app = await createApp(dir, { passwordHash, verifyHuman: async (t) => t !== "bot" })
})
afterAll(() => rm(dir, { recursive: true, force: true }))

const call = (method: string, url: string, body?: unknown, cookie = "", ip = "1.1.1.1") =>
  app(
    new Request("http://x" + url, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { cookie },
    }),
    ip
  )
const session = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]
const names = async (cookie: string) =>
  ((await (await call("GET", "/api/tree", undefined, cookie)).json()) as { name: string }[]).map((n) => n.name)

test("drawings need a session", async () => {
  expect((await call("GET", "/api/tree")).status).toBe(401)
  expect((await call("GET", "/api/tree", undefined, "session=vux.9999999999999.forged")).status).toBe(401)
})

test("signs in, rejects bots and wrong passwords", async () => {
  const login = { name: "vux", password: "admin-test-pass" }
  expect((await call("POST", "/api/login", { ...login, turnstile: "bot" })).status).toBe(403)
  expect((await call("POST", "/api/login", { ...login, password: "nope" })).status).toBe(401)
  const res = await call("POST", "/api/login", login)
  expect(res.status).toBe(200)
  expect(res.headers.get("set-cookie")).toContain("HttpOnly")
  admin = session(res)
})

test("old drawings move into the admin's space", async () => {
  expect(await names(admin)).toEqual(["old project"])
})

test("anyone can sign up and starts with an empty space", async () => {
  const account = { name: "An", password: "member-pass-1" }
  expect((await call("POST", "/api/signup", { ...account, turnstile: "bot" }, "", "2.2.2.2")).status).toBe(403)
  const res = await call("POST", "/api/signup", account, "", "2.2.2.2")
  expect(res.status).toBe(200)
  expect((await call("POST", "/api/signup", account, "", "2.2.2.2")).status).toBe(409)
  expect((await call("POST", "/api/signup", { ...account, name: "vux" }, "", "2.2.2.2")).status).toBe(409)
  const member = session(res)
  expect(await names(member)).toEqual([])
  await call("POST", "/api/entry", { path: "mine", dir: true }, member)
  expect(await names(member)).toEqual(["mine"])
  expect(await names(admin)).toEqual(["old project"])
  expect((await call("GET", "/api/members", undefined, member)).status).toBe(403)
  expect((await call("DELETE", "/api/members?name=an", undefined, admin)).status).toBe(200)
  expect((await call("GET", "/api/tree", undefined, member)).status).toBe(401)
})

test("one address can create only a few accounts a day", async () => {
  const make = (name: string) => call("POST", "/api/signup", { name, password: "member-pass-1" }, "", "4.4.4.4")
  for (const name of ["u1", "u2", "u3"]) expect((await make(name)).status).toBe(200)
  expect((await make("u4")).status).toBe(429)
})

test("locks an address after five wrong passwords", async () => {
  const wrong = { name: "vux", password: "nope" }
  for (let i = 0; i < 5; i++) expect((await call("POST", "/api/login", wrong, "", "3.3.3.3")).status).toBe(401)
  expect((await call("POST", "/api/login", wrong, "", "3.3.3.3")).status).toBe(429)
})

test("an API token reaches drawings and nothing else", async () => {
  const create = async () =>
    ((await (await call("POST", "/api/token", {}, admin)).json()) as { token: string }).token
  const bearer = (method: string, url: string, token: string, body?: unknown) =>
    app(
      new Request("http://x" + url, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: { authorization: `Bearer ${token}` },
      })
    )
  expect((await call("POST", "/api/token", {})).status).toBe(401)
  const token = await create()
  expect((await bearer("GET", "/api/tree", token)).status).toBe(200)
  expect((await bearer("POST", "/api/entry", token, { path: "a/b" })).status).toBe(200)
  expect((await bearer("GET", "/api/tree", token + "x")).status).toBe(401)
  expect((await bearer("GET", "/api/members", token)).status).toBe(401)
  expect((await bearer("POST", "/api/token", token, {})).status).toBe(401)
  expect((await bearer("GET", "/api/trash", token)).status).toBe(401)
  await create()
  expect((await bearer("GET", "/api/tree", token)).status).toBe(401)
  await bearer("DELETE", "/api/entry?path=a", token)
})

test("changing the admin password ends old sessions", async () => {
  app = await createApp(dir, { passwordHash: await Bun.password.hash("new-admin-pass") })
  expect((await call("GET", "/api/tree", undefined, admin)).status).toBe(401)
})

test("without any account nothing is readable and sign-up is closed", async () => {
  const empty = await mkdtemp(join(tmpdir(), "draw-none-"))
  const bare = await createApp(empty, {})
  expect((await bare(new Request("http://x/api/tree"))).status).toBe(401)
  const signup = new Request("http://x/api/signup", { method: "POST", body: "{}" })
  expect((await bare(signup)).status).toBe(403)
  await rm(empty, { recursive: true })
})
