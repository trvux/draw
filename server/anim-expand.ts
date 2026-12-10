// Mở rộng script hoạt hình trước khi đọc: `repeat`, `seed`, biểu thức `{...}`.
// Nhờ vậy một cảnh trăm vật chỉ cần vài dòng, không phải viết máy sinh script bên ngoài.
//
//   seed 7
//   repeat 30 as i
//     body ball{i} = fac/ball_{pick(a,b,c)} at {100+i%10*88},{-120-floor(i/10)*90} circle restitution {rand(0.2,0.9)}
//     at {3+i*0.1} drop ball{i}
//   end
//
// Biểu thức: số, biến vòng lặp, + - * / %, ngoặc, pi, và hàm floor round abs min max sin cos rand(a,b) pick(a,b,...).
// rand cho số lẻ từ `seed` (mặc định 1), nên cùng script luôn ra cùng một cảnh.

export type Line = { text: string; n: number } // n: số dòng trong script gốc, để báo lỗi đúng chỗ

const MAX_LINES = 5000

export function expand(source: string): Line[] {
  const raw = source.split("\n").map((text, i) => ({ text: text.replace(/\/\/.*$/, "").trim(), n: i + 1 }))
  let state = 1
  const rng = () => {
    // mulberry32: nhỏ, nhanh, đủ cho việc rải vật
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const out: Line[] = []

  function run(lines: Line[], vars: Record<string, number>) {
    for (let k = 0; k < lines.length; k++) {
      const { text, n } = lines[k]!
      if (!text) continue
      const fail = (msg: string): never => {
        throw new Error(`line ${n}: ${msg}`)
      }
      const t = text.split(/\s+/)
      if (t[0] === "seed") {
        const v = Number(t[1])
        if (!Number.isFinite(v)) fail("seed needs a number")
        state = Math.trunc(v)
        continue
      }
      if (t[0] === "repeat") {
        const count = Number(subst(t[1] ?? "", vars, fail))
        if (!Number.isInteger(count) || count < 0 || count > 1000) fail("repeat needs a whole number from 0 to 1000")
        if (t[2] !== undefined && (t[2] !== "as" || !/^[a-z_]\w*$/i.test(t[3] ?? ""))) fail("repeat N [as name]")
        let depth = 1, end = -1
        for (let j = k + 1; j < lines.length; j++) {
          const w = lines[j]!.text.split(/\s+/)[0]
          if (w === "repeat") depth++
          else if (w === "end" && --depth === 0) { end = j; break }
        }
        if (end < 0) fail("repeat without end")
        const body = lines.slice(k + 1, end)
        for (let i = 0; i < count; i++) run(body, { ...vars, [t[3] ?? "i"]: i, n: count })
        k = end
        continue
      }
      if (t[0] === "end") fail("end without repeat")
      if (out.length >= MAX_LINES) fail(`script expands to more than ${MAX_LINES} lines`)
      out.push({ text: subst(text, vars, fail), n })
    }
  }

  function subst(text: string, vars: Record<string, number>, fail: (m: string) => never): string {
    return text.replace(/\{([^{}]*)\}/g, (_, expr: string) => {
      try {
        return String(evaluate(expr, vars))
      } catch (e) {
        return fail(`{${expr}}: ${(e as Error).message}`)
      }
    })
  }

  function evaluate(expr: string, vars: Record<string, number>): number | string {
    let p = 0
    const s = expr
    const ws = () => { while (s[p] === " ") p++ }
    const peek = () => (ws(), s[p])
    function primary(): number {
      ws()
      if (s[p] === "(") { p++; const v = sum(); if (peek() !== ")") throw new Error("missing )"); p++; return v }
      if (s[p] === "-") { p++; return -primary() }
      const num = /^\d+\.?\d*|^\.\d+/.exec(s.slice(p))
      if (num) { p += num[0].length; return Number(num[0]) }
      const id = /^[a-z_]\w*/i.exec(s.slice(p))
      if (!id) throw new Error(`unexpected ${JSON.stringify(s[p] ?? "end")}`)
      p += id[0].length
      if (peek() !== "(") {
        if (id[0] === "pi") return Math.PI
        if (id[0] in vars) return vars[id[0]]!
        throw new Error(`unknown name ${id[0]}`)
      }
      p++
      const start = p
      let depth = 1
      while (p < s.length && depth > 0) { if (s[p] === "(") depth++; else if (s[p] === ")") depth--; p++ }
      if (depth) throw new Error("missing )")
      const args = splitTop(s.slice(start, p - 1))
      const nums = () => args.map((a) => evaluate(a, vars) as number)
      switch (id[0]) {
        case "rand": { const [a = 0, b = 1] = nums(); return a + rng() * (b - a) }
        case "pick": { if (!args.length) throw new Error("pick needs choices"); pickedText = args[Math.floor(rng() * args.length)]!.trim(); return NaN }
        case "floor": return Math.floor(nums()[0]!)
        case "round": return Math.round(nums()[0]!)
        case "abs": return Math.abs(nums()[0]!)
        case "min": return Math.min(...nums())
        case "max": return Math.max(...nums())
        case "sin": return Math.sin(nums()[0]!)
        case "cos": return Math.cos(nums()[0]!)
      }
      throw new Error(`unknown function ${id[0]}`)
    }
    function product(): number {
      let v = primary()
      for (;;) {
        const c = peek()
        if (c === "*") { p++; v *= primary() } else if (c === "/") { p++; v /= primary() } else if (c === "%") { p++; v %= primary() } else return v
      }
    }
    function sum(): number {
      let v = product()
      for (;;) {
        const c = peek()
        if (c === "+") { p++; v += product() } else if (c === "-") { p++; v -= product() } else return v
      }
    }
    let pickedText = null as string | null
    const v = sum()
    if (peek() !== undefined) throw new Error(`unexpected ${JSON.stringify(s[p])}`)
    if (pickedText !== null && Number.isNaN(v)) return pickedText.replace(/\{|\}/g, "")
    if (!Number.isFinite(v)) throw new Error("not a finite number")
    return Number(v.toFixed(3))
  }

  run(raw, {})
  return out
}

function splitTop(s: string): string[] {
  const parts: string[] = []
  let depth = 0, last = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++
    else if (s[i] === ")") depth--
    else if (s[i] === "," && depth === 0) { parts.push(s.slice(last, i)); last = i + 1 }
  }
  parts.push(s.slice(last))
  return parts
}
