// Xuất bản vẽ ra PNG/SVG bằng Chromium không giao diện, nên ảnh giống hệt trên web.
import puppeteer, { type Browser, type Page } from "puppeteer-core"

export type Format = "png" | "svg"

type Session = { browser: Browser; page: Page }
type RenderScene = (scene: unknown, format: Format) => Promise<string>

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

  async function once(scene: unknown, format: Format) {
    const mine = (session ??= start())
    const { page } = await mine.catch((e) => {
      if (session === mine) session = undefined
      throw e
    })
    const out = await page.evaluate(
      (s, f) => (window as unknown as { renderScene: RenderScene }).renderScene(s, f as Format),
      scene,
      format
    )
    return format === "png" ? new Blob([Buffer.from(out, "base64")], { type: "image/png" }) : out
  }

  return function render(scene: unknown, format: Format): Promise<Blob | string> {
    if (!chrome) return Promise.reject(new Error("Image export is not set up on this server"))
    const job = queue.then(async () => {
      clearTimeout(idle)
      try {
        // Trình duyệt chết giữa chừng (hết RAM, bị kill): mở lại một lần rồi mới báo lỗi.
        return await once(scene, format).catch(() => {
          reset()
          return once(scene, format)
        })
      } finally {
        idle = setTimeout(reset, 60_000)
      }
    })
    queue = job.catch(() => {})
    return job
  }
}
