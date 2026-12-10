import type { Member, Node, Session, Token, Trashed } from "../../server/types"

export type { Member, Node, Session, Token, Trashed }

async function request(method: string, url: string, body?: string) {
  const res = await fetch(url, {
    method,
    body,
    headers: body ? { "content-type": "application/json" } : undefined,
  })
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    // Phiên hết hạn giữa chừng: tải lại để về trang đăng nhập.
    if (data?.error === "Sign in required") location.reload()
    throw new Error(data?.error_description ?? data?.error ?? `Error ${res.status}`)
  }
  return res.json()
}

const q = encodeURIComponent
const send = (method: string, url: string, body: unknown) =>
  request(method, url, JSON.stringify(body))

export const api = {
  session: (): Promise<Session> => request("GET", "/api/session"),
  login: (name: string, password: string, turnstile: string): Promise<Member> =>
    send("POST", "/api/login", { name, password, turnstile }),
  signup: (name: string, password: string, turnstile: string): Promise<Member> =>
    send("POST", "/api/signup", { name, password, turnstile }),
  logout: () => send("POST", "/api/logout", {}),
  authorizeRequest: (search: string): Promise<{ name: string; host: string }> =>
    request("GET", `/api/authorize${search}`),
  authorize: (params: Record<string, string>): Promise<{ redirect: string }> =>
    send("POST", "/api/authorize", params),
  tokens: (): Promise<Token[]> => request("GET", "/api/token"),
  createToken: (name: string): Promise<{ token: string }> => send("POST", "/api/token", { name }),
  revokeToken: (id: string) => request("DELETE", `/api/token?id=${q(id)}`),
  members: (): Promise<Member[]> => request("GET", "/api/members"),
  removeMember: (name: string) => request("DELETE", `/api/members?name=${q(name)}`),
  tree: (): Promise<Node[]> => request("GET", "/api/tree"),
  create: (path: string, dir: boolean) => send("POST", "/api/entry", { path, dir }),
  move: (from: string, to: string) => send("PATCH", "/api/entry", { from, to }),
  remove: (path: string): Promise<{ id: string }> => request("DELETE", `/api/entry?path=${q(path)}`),
  load: (path: string) => request("GET", `/api/file?path=${q(path)}`),
  save: (path: string, json: string) => request("PUT", `/api/file?path=${q(path)}`, json),
  trash: (): Promise<Trashed[]> => request("GET", "/api/trash"),
  restore: (id: string) => send("POST", "/api/trash", { id }),
  purge: (id: string) => request("DELETE", `/api/trash?id=${q(id)}`),
}

/** Bản vẽ đang mở gắn hàm lưu vào đây, để lưu xong rồi mới đổi tên/xoá. */
export const saver = { flush: async () => {}, afterExit: () => {} }

export type SaveState = "saved" | "saving" | "error"

// Tách khỏi state của App để đổi trạng thái không render lại khung vẽ.
let state: SaveState = "saved"
const listeners = new Set<() => void>()
export const saveState = {
  get: () => state,
  set(next: SaveState) {
    state = next
    listeners.forEach((notify) => notify())
  },
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => void listeners.delete(notify)
  },
}
