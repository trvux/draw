// Xuất bản vẽ ra PNG/SVG bằng Chromium không giao diện, nên ảnh giống hệt trên web.
import { between } from "./video"
import puppeteer, { type Browser, type Page } from "puppeteer-core"

export type Format = "png" | "svg"

type Session = { browser: Browser; page: Page }

export function createRenderer(pageUrl: string, chrome: string | undefined) {
  let session: Promise<Session> | undefined
  let idle: ReturnType<typeof setTimeout> | undefined
  // Một trang dùng chung, mỗi lần chỉ một bản vẽ: khỏi mở lại trang và Excalidraw mỗi lần xuất.
  let queue: Promise<unknown> = Promise.resolve()

  async function start(): Promise<Session> {
    const browser = await puppeteer.launch({
      executablePath: chrome,
      headless: true,
      // Trong container không có sandbox của người dùng; Chromium chỉ mở trang của chính server này.
      // SwiftShader (GPU giả bằng phần mềm): `--disable-gpu` làm trang hoạt hình chết sau vài chục khung 1080p.
      args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
    })
    try {
      const page = await browser.newPage()
      await page.goto(pageUrl, { waitUntil: "load" })
      await page.waitForFunction("document.documentElement.dataset.ready === '1'")
      return { browser, page }
    } catch (e) {
      await browser.close().catch(() => {})
      throw e
    }
  }

  const reset = () => {
    const old = session
    session = undefined
    void old?.then((s) => s.browser.close(), () => {})
  }

  async function once<T>(call: (page: Page) => Promise<T>) {
    const mine = (session ??= start())
    const { page } = await mine.catch((e) => {
      if (session === mine) session = undefined
      throw e
    })
    return call(page)
  }

  function enqueue<T>(call: (page: Page) => Promise<T>): Promise<T> {
    if (!chrome) return Promise.reject(new Error("Image export is not set up on this server"))
    const job = queue.then(async () => {
      clearTimeout(idle)
      try {
        // Trình duyệt chết giữa chừng (hết RAM, bị kill): mở lại một lần rồi mới báo lỗi.
        return await once(call).catch((e) => {
          console.error("render failed, starting a fresh browser:", e)
          reset()
          return once(call)
        })
      } finally {
        idle = setTimeout(reset, 60_000)
      }
    })
    queue = job.catch(() => {})
    return job
  }

  type Win = {
    renderScene: (s: unknown, f: string, k?: number) => Promise<string>
    revealStart: (s: unknown) => Promise<number>
    revealFrame: (k: number) => Promise<string>
    animStart: (spec: unknown, drawings: unknown) => Promise<number>
    animFrames: (from: number, count: number) => Promise<string[]>
    animVideo: () => Promise<number | null>
    animVideoPart: (index: number) => string
    animTrace: () => { t: number; bodies: { x: number; y: number; angle: number }[] }[]
  }
  const png = (b64: string) => new Blob([Buffer.from(b64, "base64")], { type: "image/png" })
  const jpeg = (b64: string) => new Blob([Buffer.from(b64, "base64")], { type: "image/jpeg" })

  return {
    async image(scene: unknown, format: Format, scale?: number): Promise<Blob | string> {
      const out = await enqueue((page) => page.evaluate((s, f, k) => (window as unknown as Win).renderScene(s, f, k), scene, format, scale))
      return format === "png" ? png(out) : out
    },
    /**
     * Mỗi bản vẽ một cảnh (trạng thái cuối). tween > 0: thêm tween khung chuyển động giữa hai cảnh cùng cấu trúc.
     * Cảnh chính được giữ `hold` khung; khung chuyển động chỉ một.
     */
    async finals(scenes: unknown[], limit: number, tween = 0, hold = 1, smooth = false): Promise<Blob[]> {
      const plan: { scene: unknown; key: boolean }[] = []
      scenes.forEach((scene, i) => {
        plan.push({ scene, key: true })
        const next = scenes[i + 1]
        for (let j = 1; next !== undefined && j <= tween; j++) {
          const mid = between(scene as never, next as never, j / (tween + 1), smooth ? { before: scenes[i - 1] as never, after: scenes[i + 2] as never } : undefined)
          if (!mid) break
          plan.push({ scene: mid, key: false })
        }
      })
      // Mọi khung chung một khung hình: không thì người đi ra mép làm cả cảnh co giãn từng khung.
      const boxes = plan.flatMap(({ scene }) => ((scene as { elements?: Record<string, number>[] }).elements ?? []).filter((e) => !e.isDeleted))
      if (boxes.length > 0) {
        const x0 = Math.min(...boxes.map((e) => e.x!))
        const y0 = Math.min(...boxes.map((e) => e.y!))
        const x1 = Math.max(...boxes.map((e) => e.x! + (e.width ?? 0)))
        const y1 = Math.max(...boxes.map((e) => e.y! + (e.height ?? 0)))
        for (const item of plan) {
          const sc = item.scene as { elements: Record<string, unknown>[] }
          const first = sc.elements.find((e) => !e.isDeleted)
          if (!first) continue
          const frame = { ...first, id: "__frame", type: "rectangle", x: x0, y: y0, width: x1 - x0, height: y1 - y0, angle: 0, strokeColor: "transparent", backgroundColor: "transparent", points: undefined, boundElements: null }
          item.scene = { ...sc, elements: [...sc.elements, frame] }
        }
      }
      if (plan.length > limit) throw new Error(`At most ${limit} frames to draw per video (got ${plan.length})`)
      return enqueue(async (page) => {
        const frames: Blob[] = []
        let reloads = 0
        for (let i = 0; i < plan.length; i++) {
          const { scene, key } = plan[i]!
          let frame: Blob
          try {
            const count = await page.evaluate((s) => (window as unknown as Win).revealStart(s), scene)
            frame = png(await page.evaluate((k) => (window as unknown as Win).revealFrame(k), count))
          } catch (e) {
            // Chromium đôi khi tự tải lại trang sau vài chục khung: đợi trang sẵn sàng rồi vẽ lại đúng khung đó.
            if (++reloads > 5) throw e
            await page.waitForFunction("document.documentElement.dataset.ready === '1'")
            i--
            continue
          }
          for (let h = key ? hold : 1; h > 0; h--) frames.push(frame)
        }
        return frames
      })
    },
    /** Chỉ mô phỏng, không vẽ: vị trí từng vật theo thời gian, để LLM kiểm tra và chỉnh trước khi dựng. */
    async trace(spec: unknown, drawings: unknown) {
      return enqueue(async (page) => {
        await page.evaluate((s, d) => (window as unknown as Win).animStart(s, d), spec, drawings)
        return page.evaluate(() => (window as unknown as Win).animTrace())
      })
    },
    /** Mô phỏng vật lý rồi ghép lớp trong trang: một file IVF (VP8) nếu trình duyệt mã hoá được, không thì mỗi khung một JPEG. */
    async anim(spec: unknown, drawings: unknown): Promise<Blob[] | Blob> {
      return enqueue(async (page) => {
        const start = () => page.evaluate((s, d) => (window as unknown as Win).animStart(s, d), spec, drawings)
        const total = await start()
        let reloads = 0
        // Đường nhanh: trang tự mã hoá VP8 (WebCodecs) và trả về một file IVF.
        for (;;) {
          try {
            const size = await page.evaluate(() => (window as unknown as Win).animVideo())
            if (size === null) break
            const parts: Buffer[] = []
            for (let i = 0; i * 3 * 1024 * 1024 < size; i++) {
              parts.push(Buffer.from(await page.evaluate((n) => (window as unknown as Win).animVideoPart(n), i), "base64"))
            }
            return new Blob(parts.map((b) => new Uint8Array(b)), { type: "video/x-ivf" })
          } catch (e) {
            if (++reloads > 5) throw e
            await page.waitForFunction("document.documentElement.dataset.ready === '1'")
            await start()
          }
        }
        const frames: Blob[] = []
        while (frames.length < total) {
          try {
            const batch = await page.evaluate((from, n) => (window as unknown as Win).animFrames(from, n), frames.length, Math.min(12, total - frames.length))
            for (const b64 of batch) frames.push(jpeg(b64))
          } catch (e) {
            // Trang tải lại giữa chừng: mô phỏng lại từ đầu (cho cùng kết quả) rồi làm tiếp từ khung đang dở.
            if (++reloads > 5) throw e
            await page.waitForFunction("document.documentElement.dataset.ready === '1'")
            await start()
          }
        }
        return frames
      })
    },
    /** Một ảnh PNG cho mỗi bước hiện dần của bản vẽ. */
    async frames(scene: unknown, limit: number): Promise<Blob[]> {
      return enqueue(async (page) => {
        const count = await page.evaluate((s) => (window as unknown as Win).revealStart(s), scene)
        if (count > limit) throw new Error(`At most ${limit} steps per video, this drawing has ${count}`)
        const frames: Blob[] = []
        let reloads = 0
        for (let k = 1; k <= count; k++) {
          try {
            frames.push(png(await page.evaluate((k) => (window as unknown as Win).revealFrame(k), k)))
          } catch (e) {
            // Chromium đôi khi tự tải lại trang sau vài chục khung: nạp lại cảnh rồi làm tiếp đúng khung đó.
            if (++reloads > 5) throw e
            await page.waitForFunction("document.documentElement.dataset.ready === '1'")
            await page.evaluate((s) => (window as unknown as Win).revealStart(s), scene)
            k--
          }
        }
        return frames
      })
    },
  }
}
