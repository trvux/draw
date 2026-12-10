import { afterAll, beforeAll, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHandler } from "./api"

let dir: string
let handle: ReturnType<typeof createHandler>
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "draw-"))
  handle = createHandler(dir)
})
afterAll(() => rm(dir, { recursive: true, force: true }))

const call = (method: string, url: string, body?: unknown) =>
  handle(
    new Request("http://x" + url, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "content-type": "application/json" },
    })
  )
const tree = async () => (await call("GET", "/api/tree")).json()
const file = (p: string) => "/api/file?path=" + encodeURIComponent(p)

test("create, save and read a drawing in a nested folder", async () => {
  expect((await call("POST", "/api/entry", { path: "dự án", dir: true })).status).toBe(200)
  expect((await call("POST", "/api/entry", { path: "dự án/sơ đồ" })).status).toBe(200)
  expect((await call("PUT", file("dự án/sơ đồ"), { elements: [1] })).status).toBe(200)
  expect(await (await call("GET", file("dự án/sơ đồ"))).json()).toEqual({ elements: [1] })
  expect(await tree()).toEqual([
    {
      name: "dự án",
      path: "dự án",
      children: [{ name: "sơ đồ", path: "dự án/sơ đồ", updated: expect.any(Number) }],
    },
  ])
})

test("serves the thumbnail stored inside a drawing", async () => {
  const thumb = "/api/thumb?path=" + encodeURIComponent("dự án/sơ đồ")
  expect((await call("GET", thumb)).status).toBe(404)
  await call("PUT", file("dự án/sơ đồ"), { thumbnail: "data:image/webp;base64," + btoa("img") })
  const res = await call("GET", thumb)
  expect(res.headers.get("content-type")).toBe("image/webp")
  expect(await res.text()).toBe("img")
  await call("PUT", file("dự án/sơ đồ"), { elements: [1] })
})

test("never overwrites an existing entry", async () => {
  expect((await call("POST", "/api/entry", { path: "dự án/sơ đồ" })).status).toBe(409)
  await call("POST", "/api/entry", { path: "khác" })
  expect((await call("PATCH", "/api/entry", { from: "khác", to: "dự án/sơ đồ" })).status).toBe(409)
})

test("creates a drawing with its content in one request, never over another", async () => {
  const made = file("mới/một lần") + "&new"
  expect((await call("PUT", made, { elements: [2] })).status).toBe(200)
  expect((await call("PUT", made, { elements: [3] })).status).toBe(409)
  expect(await (await call("GET", file("mới/một lần"))).json()).toEqual({ elements: [2] })
  expect((await call("PUT", file("dự án") + "&new", {})).status).toBe(409)
  await call("DELETE", "/api/entry?path=" + encodeURIComponent("mới"))
  const [item] = await (await call("GET", "/api/trash")).json()
  await call("DELETE", "/api/trash?id=" + encodeURIComponent(item.id))
})

test("saving to a moved drawing does not bring it back", async () => {
  await call("PATCH", "/api/entry", { from: "khác", to: "dự án/khác" })
  expect((await call("PUT", file("khác"), {})).status).toBe(404)
})

test("rejects paths that leave the data folder or touch hidden files", async () => {
  for (const p of ["../x", "a/../../x", "/etc/passwd", ".trash/x", ""]) {
    expect((await call("GET", file(p))).status).toBe(400)
    expect((await call("POST", "/api/entry", { path: p })).status).toBe(400)
  }
})

test("delete goes to trash, restore brings it back, purge removes it", async () => {
  await call("DELETE", "/api/entry?path=" + encodeURIComponent("dự án"))
  expect(await tree()).toEqual([])
  const [item] = await (await call("GET", "/api/trash")).json()
  expect(item).toMatchObject({ path: "dự án", dir: true })
  await call("POST", "/api/trash", { id: item.id })
  expect((await tree())[0].children.length).toBe(2)
  await call("DELETE", "/api/entry?path=" + encodeURIComponent("dự án"))
  const [again] = await (await call("GET", "/api/trash")).json()
  await call("DELETE", "/api/trash?id=" + encodeURIComponent(again.id))
  expect(await (await call("GET", "/api/trash")).json()).toEqual([])
})
