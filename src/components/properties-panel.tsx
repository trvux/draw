import { CaptureUpdateAction } from "@excalidraw/excalidraw"
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types"
import {
  ChevronsDownIcon,
  ChevronsUpIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  MinusIcon,
  PlusIcon,
} from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { EDGES, FILL, HEAD, ROUGH, STYLE, WIDTH } from "@/components/prop-icons"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { BACKGROUND, SHADES, STROKE } from "@/lib/palette"

type Api = ExcalidrawImperativeAPI
type Els = ReturnType<Api["getSceneElementsIncludingDeleted"]>
type El = Els[number]

const SHAPES = ["rectangle", "diamond", "ellipse", "arrow", "line", "freedraw", "text"]

type Values = {
  stroke: string
  background: string
  fill: string
  width: number
  style: string
  rough: number
  round: boolean
  opacity: number
  family: number
  size: number
  align: string
  start: string
  end: string
  kinds: Set<string>
}

/** Giá trị đang hiện: của phần tử đầu trong vùng chọn, không có thì của "mục kế tiếp" mà công cụ sẽ vẽ. */
function read(api: Api): Values | null {
  const app = api.getAppState()
  const chosen = api.getSceneElements().filter((e) => app.selectedElementIds[e.id])
  const tool = app.activeTool.type
  if (chosen.length === 0 && !SHAPES.includes(tool)) return null
  const first = chosen[0]
  const arrow = chosen.find((e) => e.type === "arrow") as (El & { startArrowhead: string | null; endArrowhead: string | null }) | undefined
  const text = chosen.find((e) => e.type === "text") as (El & { fontFamily: number; fontSize: number; textAlign: string }) | undefined
  return {
    stroke: first?.strokeColor ?? app.currentItemStrokeColor,
    background: first?.backgroundColor ?? app.currentItemBackgroundColor,
    fill: first?.fillStyle ?? app.currentItemFillStyle,
    width: first?.strokeWidth ?? app.currentItemStrokeWidth,
    style: first?.strokeStyle ?? app.currentItemStrokeStyle,
    rough: first?.roughness ?? app.currentItemRoughness,
    round: first ? first.roundness !== null : app.currentItemRoundness === "round",
    opacity: first?.opacity ?? app.currentItemOpacity,
    family: text?.fontFamily ?? app.currentItemFontFamily,
    size: text?.fontSize ?? app.currentItemFontSize,
    align: text?.textAlign ?? app.currentItemTextAlign,
    start: String(arrow?.startArrowhead ?? (first ? "none" : app.currentItemStartArrowhead ?? "none")),
    end: String(arrow?.endArrowhead ?? (first ? "none" : app.currentItemEndArrowhead ?? "arrow")),
    kinds: new Set(chosen.length ? chosen.map((e) => e.type) : [tool]),
  }
}

/** Đổi thuộc tính của các phần tử đang chọn và của mục kế tiếp, vào lịch sử để undo được. */
function change(api: Api, props: Record<string, unknown>, next: Record<string, unknown>) {
  const selected = api.getAppState().selectedElementIds
  api.updateScene({
    elements: api.getSceneElementsIncludingDeleted().map((e) =>
      selected[e.id]
        ? ({ ...e, ...props, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() } as El)
        : e
    ),
    appState: next as never,
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  })
}

const FAMILY: Record<number, string> = { 1: "Virgil", 2: "Helvetica", 3: "Cascadia", 5: "Excalifont", 6: "Nunito", 8: "Comic Shanns" }

/** Đổi chữ: phải đo lại khung chữ (updateScene không tự đo), nên tải font rồi đo bằng canvas. */
async function retext(api: Api, props: { fontFamily?: number; fontSize?: number; textAlign?: string }, next: Record<string, unknown>) {
  const selected = api.getAppState().selectedElementIds
  const measure = document.createElement("canvas").getContext("2d")!
  const elements = [...api.getSceneElementsIncludingDeleted()]
  for (let i = 0; i < elements.length; i++) {
    const e = elements[i] as El & { type: string; text?: string; fontSize?: number; fontFamily?: number; lineHeight?: number; containerId?: string | null }
    if (!selected[e.id] || e.type !== "text") continue
    const size = props.fontSize ?? e.fontSize ?? 20
    const family = props.fontFamily ?? e.fontFamily ?? 5
    const font = `${size}px ${FAMILY[family] ?? "Excalifont"}`
    await document.fonts.load(font).catch(() => [])
    measure.font = font
    const lines = (e.text ?? "").split("\n")
    const width = e.containerId ? e.width : Math.max(...lines.map((l) => measure.measureText(l).width))
    const height = lines.length * size * (e.lineHeight ?? 1.25)
    elements[i] = { ...e, ...props, width, height, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() } as El
  }
  api.updateScene({ elements, appState: next as never, captureUpdate: CaptureUpdateAction.IMMEDIATELY })
}

function reorder(api: Api, move: "back" | "backward" | "forward" | "front") {
  const selected = api.getAppState().selectedElementIds
  const all = [...api.getSceneElementsIncludingDeleted()]
  const picked = all.filter((e) => selected[e.id])
  const rest = all.filter((e) => !selected[e.id])
  let out: El[]
  if (move === "back") out = [...picked, ...rest]
  else if (move === "front") out = [...rest, ...picked]
  else {
    out = [...all]
    const order = move === "forward" ? [...picked].reverse() : picked
    for (const e of order) {
      const i = out.indexOf(e)
      const j = move === "forward" ? i + 1 : i - 1
      if (j < 0 || j >= out.length || selected[out[j].id]) continue
      ;[out[i], out[j]] = [out[j], out[i]]
    }
  }
  api.updateScene({ elements: out, captureUpdate: CaptureUpdateAction.IMMEDIATELY })
}

/** Bảng thuộc tính của app thay bảng gốc của Excalidraw (bản gốc bị ẩn bằng CSS). */
export function PropertiesPanel({ api }: { api: Api | null }) {
  const [values, setValues] = useState<Values | null>(null)

  useEffect(() => {
    if (!api) return
    const sync = () => setValues(read(api))
    sync()
    return api.onChange(sync)
  }, [api])

  if (!api || !values) return null
  const { kinds } = values
  const closed = [...kinds].some((k) => ["rectangle", "diamond", "ellipse", "line", "freedraw"].includes(k))
  const text = [...kinds].every((k) => k === "text")
  const arrows = [...kinds].every((k) => k === "arrow" || k === "line")

  return (
    <div className="pointer-events-auto flex max-h-full w-56 flex-col gap-4 overflow-y-auto rounded-xl bg-popover p-3 font-sans text-sm text-popover-foreground shadow-island">
      <Row label="Stroke">
        <Swatches
          colors={STROKE}
          value={values.stroke}
          onPick={(c) => change(api, { strokeColor: c }, { currentItemStrokeColor: c })}
        />
      </Row>
      {closed && !text && (
        <Row label="Background">
          <Swatches
            colors={BACKGROUND}
            value={values.background}
            onPick={(c) => change(api, { backgroundColor: c }, { currentItemBackgroundColor: c })}
          />
        </Row>
      )}
      {closed && !text && values.background !== "transparent" && (
        <Row label="Fill">
          <Choices
            value={values.fill}
            options={[
              ["hachure", "Hatch", FILL.hachure],
              ["cross-hatch", "Cross-hatch", FILL["cross-hatch"]],
              ["solid", "Solid", FILL.solid],
            ]}
            onPick={(v) => change(api, { fillStyle: v }, { currentItemFillStyle: v })}
          />
        </Row>
      )}
      {kinds.has("text") && (
        <>
          <Row label="Font">
            <Choices
              value={String(values.family)}
              options={[
                ["5", "Hand"],
                ["6", "Normal"],
                ["8", "Code"],
              ]}
              onPick={(v) => void retext(api, { fontFamily: Number(v) }, { currentItemFontFamily: Number(v) })}
            />
          </Row>
          <Row label="Size">
            <Choices
              value={String(values.size)}
              options={[
                ["16", "S"],
                ["20", "M"],
                ["28", "L"],
                ["36", "XL"],
              ]}
              onPick={(v) => void retext(api, { fontSize: Number(v) }, { currentItemFontSize: Number(v) })}
            />
          </Row>
          <Row label="Align">
            <Choices
              value={values.align}
              options={[
                ["left", "Left"],
                ["center", "Center"],
                ["right", "Right"],
              ]}
              onPick={(v) => void retext(api, { textAlign: v }, { currentItemTextAlign: v })}
            />
          </Row>
        </>
      )}
      {!text && (
        <>
          <Row label="Stroke width">
            <Choices
              value={String(values.width)}
              options={[
                ["1", "Thin", WIDTH(1)],
                ["2", "Bold", WIDTH(2.5)],
                ["4", "Extra bold", WIDTH(4.5)],
              ]}
              onPick={(v) => change(api, { strokeWidth: Number(v) }, { currentItemStrokeWidth: Number(v) })}
            />
          </Row>
          <Row label="Stroke style">
            <Choices
              value={values.style}
              options={[
                ["solid", "Solid", STYLE.solid],
                ["dashed", "Dashed", STYLE.dashed],
                ["dotted", "Dotted", STYLE.dotted],
              ]}
              onPick={(v) => change(api, { strokeStyle: v }, { currentItemStrokeStyle: v })}
            />
          </Row>
          <Row label="Sloppiness">
            <Choices
              value={String(values.rough)}
              options={[
                ["0", "Architect", ROUGH["0"]],
                ["1", "Artist", ROUGH["1"]],
                ["2", "Cartoonist", ROUGH["2"]],
              ]}
              onPick={(v) => change(api, { roughness: Number(v) }, { currentItemRoughness: Number(v) })}
            />
          </Row>
          {(closed || arrows) && (
            <Row label="Edges">
              <Choices
                value={values.round ? "round" : "sharp"}
                options={[
                  ["sharp", "Sharp", EDGES.sharp],
                  ["round", "Round", EDGES.round],
                ]}
                onPick={(v) =>
                  change(
                    api,
                    { roundness: v === "round" ? { type: arrows ? 2 : 3 } : null },
                    { currentItemRoundness: v }
                  )
                }
              />
            </Row>
          )}
        </>
      )}
      {kinds.has("arrow") && (
        <>
          {(["start", "end"] as const).map((side) => (
            <Row key={side} label={side === "start" ? "Arrow start" : "Arrow end"}>
              <Choices
                value={values[side]}
                options={[
                  ["none", "None", HEAD.none],
                  ["arrow", "Arrow", HEAD.arrow],
                  ["bar", "Bar", HEAD.bar],
                  ["dot", "Dot", HEAD.dot],
                  ["triangle", "Triangle", HEAD.triangle],
                ]}
                onPick={(v) => {
                  const head = v === "none" ? null : v
                  const key = side === "start" ? "startArrowhead" : "endArrowhead"
                  change(api, { [key]: head }, { [side === "start" ? "currentItemStartArrowhead" : "currentItemEndArrowhead"]: head })
                }}
              />
            </Row>
          ))}
        </>
      )}
      <Row label={`Opacity ${values.opacity}`}>
        <input
          type="range"
          min={0}
          max={100}
          step={10}
          value={values.opacity}
          aria-label="Opacity"
          className="w-full accent-foreground"
          onChange={(e) => change(api, { opacity: Number(e.target.value) }, { currentItemOpacity: Number(e.target.value) })}
        />
      </Row>
      {Object.keys(api.getAppState().selectedElementIds).length > 0 && (
        <Row label="Layers">
          <div className="flex gap-1">
            {(
              [
                ["back", ChevronsDownIcon, "Send to back"],
                ["backward", ChevronDownIcon, "Send backward"],
                ["forward", ChevronUpIcon, "Bring forward"],
                ["front", ChevronsUpIcon, "Bring to front"],
              ] as const
            ).map(([move, Icon, label]) => (
              <Button key={move} variant="ghost" size="icon-sm" title={label} aria-label={label} onClick={() => reorder(api, move)}>
                <Icon />
              </Button>
            ))}
          </div>
        </Row>
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

function Swatches({ colors, value, onPick }: { colors: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="flex gap-1.5">
      {colors.map((c) => (
        <button
          key={c}
          aria-label={c === "transparent" ? "Transparent" : c}
          aria-pressed={value === c}
          onClick={() => onPick(c)}
          className="grid size-7 place-items-center rounded-lg border outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:ring-2 aria-pressed:ring-ring"
        >
          {c === "transparent" ? (
            <MinusIcon className="size-4 text-muted-foreground" />
          ) : (
            // Excalidraw đảo màu nét ở chế độ tối; ô mẫu đảo theo để khớp màu thấy trên canvas.
            <span className="size-full rounded-lg dark:[filter:invert(93%)_hue-rotate(180deg)]" style={{ background: c }} />
          )}
        </button>
      ))}
      <ColourPicker value={value} custom={!colors.includes(value) && value !== "transparent"} onPick={onPick} />
    </div>
  )
}

function ColourPicker({ value, custom, onPick }: { value: string; custom: boolean; onPick: (c: string) => void }) {
  // draft: chữ đang gõ dở; null thì hiện đúng màu hiện tại.
  const [draft, setDraft] = useState<string | null>(null)
  const hex = draft ?? value
  const valid = /^#[0-9a-f]{6}$/i.test(hex)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          aria-label="More colours"
          aria-pressed={custom}
          className="grid size-7 place-items-center overflow-hidden rounded-lg border text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:ring-2 aria-pressed:ring-ring"
        >
          {custom ? (
            <span className="size-full dark:[filter:invert(93%)_hue-rotate(180deg)]" style={{ background: value }} />
          ) : (
            <PlusIcon className="size-4" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent side="right" align="start" className="w-auto gap-3 p-3">
        <div className="grid grid-cols-9 gap-1">
          {SHADES.map((col) =>
            col.map((c) => (
              <button
                key={c}
                aria-label={c}
                aria-pressed={value === c}
                onClick={() => onPick(c)}
                className="size-6 overflow-hidden rounded-lg border outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:ring-2 aria-pressed:ring-ring"
              >
                <span className="block size-full dark:[filter:invert(93%)_hue-rotate(180deg)]" style={{ background: c }} />
              </button>
            ))
          )}
        </div>
        <Input
          value={hex}
          aria-label="Hex colour"
          aria-invalid={!valid}
          maxLength={7}
          className="h-8 font-mono text-xs"
          onBlur={() => setDraft(null)}
          onChange={(e) => {
            const v = e.target.value.startsWith("#") ? e.target.value : "#" + e.target.value
            setDraft(v)
            if (/^#[0-9a-f]{6}$/i.test(v)) onPick(v.toLowerCase())
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

function Choices({
  value,
  options,
  onPick,
}: {
  value: string
  options: [string, string, ReactNode?][]
  onPick: (v: string) => void
}) {
  return (
    <div role="group" className="flex gap-0.5 rounded-full bg-muted p-0.5">
      {options.map(([v, label, icon]) => (
        <Button
          key={v}
          size="sm"
          variant="toggle"
          aria-pressed={value === v}
          aria-label={label}
          title={label}
          onClick={() => onPick(v)}
          className="h-7 flex-1 px-1 text-xs"
        >
          {icon ?? label}
        </Button>
      ))}
    </div>
  )
}
