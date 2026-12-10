// Xuất bản vẽ ra PNG/SVG bằng Chromium không giao diện, nên ảnh giống hệt trên web.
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
      args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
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
    renderScene: (s: unknown, f: string) => Promise<string>
    revealStart: (s: unknown) => Promise<number>
    revealFrame: (k: number) => Promise<string>
  }
  const png = (b64: string) => new Blob([Buffer.from(b64, "base64")], { type: "image/png" })

  return {
    async image(scene: unknown, format: Format): Promise<Blob | string> {
      const out = await enqueue((page) => page.evaluate((s, f) => (window as unknown as Win).renderScene(s, f), scene, format))
      return format === "png" ? png(out) : out
    },
    /** Một ảnh PNG cho mỗi bước hiện dần của bản vẽ. */
    /** Mỗi bản vẽ một khung (trạng thái cuối): làm hoạt hình tĩnh từ nhiều bản vẽ. */
    async finals(scenes: unknown[], limit: number): Promise<Blob[]> {
      if (scenes.length > limit) throw new Error(`At most ${limit} scenes per video`)
      return enqueue(async (page) => {
        const frames: Blob[] = []
        for (const scene of scenes) {
          const count = await page.evaluate((s) => (window as unknown as Win).revealStart(s), scene)
          frames.push(png(await page.evaluate((k) => (window as unknown as Win).revealFrame(k), count)))
        }
        return frames
      })
    },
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
