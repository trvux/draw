// Đi đúng luồng của một client MCP bằng các hàm OAuth trong SDK chính thức.
import {
  discoverAuthorizationServerMetadata,
  discoverOAuthProtectedResourceMetadata,
  exchangeAuthorization,
  registerClient,
  startAuthorization,
} from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createApp } from "./auth"

let dir: string
let server: ReturnType<typeof Bun.serve>
let app: Awaited<ReturnType<typeof createApp>>
let base: string
let cookie: string
const redirectUri = "http://127.0.0.1:9999/callback"

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "draw-oauth-"))
  server = Bun.serve({ port: 0, fetch: (req) => app(req) })
  base = `http://127.0.0.1:${server.port}`
  const passwordHash = await Bun.password.hash("admin-test-pass", { algorithm: "bcrypt", cost: 4 })
  app = await createApp(dir, { passwordHash })
  const login = await fetch(base + "/api/login", {
    method: "POST",
    body: JSON.stringify({ name: "vux", password: "admin-test-pass" }),
  })
  cookie = login.headers.get("set-cookie")!.split(";")[0]
})
afterAll(async () => {
  server.stop(true)
  await rm(dir, { recursive: true, force: true })
})

const allow = (body: Record<string, string>, headers: Record<string, string> = { cookie }) =>
  fetch(base + "/api/authorize", { method: "POST", headers, body: JSON.stringify(body) })

/** Từ URL của server tới lúc có mã uỷ quyền trong tay, như một client thật. */
async function authorize() {
  const resource = await discoverOAuthProtectedResourceMetadata(base + "/mcp")
  const issuer = resource.authorization_servers![0]
  const metadata = (await discoverAuthorizationServerMetadata(issuer))!
  const client = await registerClient(issuer, {
    metadata,
    clientMetadata: { client_name: "Test App", redirect_uris: [redirectUri] },
  })
  const { authorizationUrl, codeVerifier } = await startAuthorization(issuer, {
    metadata,
    clientInformation: client,
    redirectUrl: redirectUri,
    state: "abc",
  })
  const params = Object.fromEntries(authorizationUrl.searchParams)
  return { issuer, metadata, client, codeVerifier, params }
}

test("a client connects with only the server URL, once the user allows it", async () => {
  const challenge = await fetch(base + "/mcp", { method: "POST" })
  expect(challenge.headers.get("www-authenticate")).toBe(
    `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`
  )
  const { issuer, metadata, client, codeVerifier, params } = await authorize()

  const shown = await fetch(`${base}/api/authorize?${new URLSearchParams(params)}`, { headers: { cookie } })
  expect(await shown.json()).toEqual({ name: "Test App", host: "127.0.0.1:9999" })

  const redirect = new URL(((await (await allow(params)).json()) as { redirect: string }).redirect)
  expect(redirect.searchParams.get("state")).toBe("abc")
  expect(redirect.searchParams.get("iss")).toBe(issuer)
  const exchange = () =>
    exchangeAuthorization(issuer, {
      metadata,
      clientInformation: client,
      authorizationCode: redirect.searchParams.get("code")!,
      codeVerifier,
      redirectUri,
      iss: redirect.searchParams.get("iss")!,
    })
  const { access_token } = await exchange()
  const tree = await fetch(base + "/api/tree", { headers: { authorization: `Bearer ${access_token}` } })
  expect(tree.status).toBe(200)
  const listed = await (await fetch(base + "/api/token", { headers: { cookie } })).json()
  expect(listed).toMatchObject([{ name: "Test App" }])
  // Mã chỉ dùng được một lần.
  expect(exchange()).rejects.toThrow()
})

test("a code is useless without the matching verifier", async () => {
  const { metadata, client, params } = await authorize()
  const redirect = new URL(((await (await allow(params)).json()) as { redirect: string }).redirect)
  const res = await fetch(metadata.token_endpoint, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: redirect.searchParams.get("code")!,
      code_verifier: "wrong",
      client_id: client.client_id,
      redirect_uri: redirectUri,
    }),
  })
  expect(res.status).toBe(400)
})

test("refuses without a signed-in user, from another site, or to an unregistered address", async () => {
  const { params } = await authorize()
  expect((await allow(params, {})).status).toBe(401)
  expect((await allow(params, { cookie, "sec-fetch-site": "cross-site" })).status).toBe(403)
  expect((await allow({ ...params, redirect_uri: "https://evil.example/x" })).status).toBe(400)
  expect((await allow({ ...params, client_id: params.client_id + "x" })).status).toBe(400)
  expect((await allow({ ...params, code_challenge_method: "plain" })).status).toBe(400)
  for (const uri of ["http://evil.example/x", "javascript:alert(1)"]) {
    const res = await fetch(base + "/oauth/register", {
      method: "POST",
      body: JSON.stringify({ redirect_uris: [uri] }),
    })
    expect(res.status).toBe(400)
  }
})
