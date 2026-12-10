import { createContext, useContext } from "react"

import type { Member } from "../../server/types"

export const SessionContext = createContext<Member | null>(null)

/** Người đang đăng nhập. Chỉ dùng bên trong AuthGate. */
export const useUser = () => useContext(SessionContext)!
