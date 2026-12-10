import { CaptureUpdateAction } from "@excalidraw/excalidraw"
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types"
import {
  ChevronsDownIcon,
  ChevronsUpIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  MinusIcon,
} from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { BACKGROUND, STROKE } from "@/lib/palette"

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
  kinds: Set<string>
}

/** Giá trị đang hiện: của phần tử đầu trong vùng chọn, không có thì của "mục kế tiếp" mà công cụ sẽ vẽ. */
function read(api: Api): Values | null {
  const app = api.getAppState()
  const chosen = api.getSceneElements().filter((e) => app.selectedElementIds[e.id])
  const tool = app.activeTool.type
  if (chosen.length === 0 && !SHAPES.includes(tool)) return null
  const first = chosen[0]
  return {
    stroke: first?.strokeColor ?? app.currentItemStrokeColor,
    background: first?.backgroundColor ?? app.currentItemBackgroundColor,
    fill: first?.fillStyle ?? app.currentItemFillStyle,
    width: first?.strokeWidth ?? app.currentItemStrokeWidth,
    style: first?.strokeStyle ?? app.currentItemStrokeStyle,
    rough: first?.roughness ?? app.currentItemRoughness,
    round: first ? first.roundness !== null : app.currentItemRoundness === "round",
    opacity: first?.opacity ?? app.currentItemOpacity,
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
              ["hachure", "Hatch"],
              ["cross-hatch", "Cross"],
              ["solid", "Solid"],
            ]}
            onPick={(v) => change(api, { fillStyle: v }, { currentItemFillStyle: v })}
          />
        </Row>
      )}
      {!text && (
        <>
          <Row label="Stroke width">
            <Choices
              value={String(values.width)}
              options={[
                ["1", "Thin"],
                ["2", "Bold"],
                ["4", "Extra"],
              ]}
              onPick={(v) => change(api, { strokeWidth: Number(v) }, { currentItemStrokeWidth: Number(v) })}
            />
          </Row>
          <Row label="Stroke style">
            <Choices
              value={values.style}
              options={[
                ["solid", "Solid"],
                ["dashed", "Dashed"],
                ["dotted", "Dotted"],
              ]}
              onPick={(v) => change(api, { strokeStyle: v }, { currentItemStrokeStyle: v })}
            />
          </Row>
          <Row label="Sloppiness">
            <Choices
              value={String(values.rough)}
              options={[
                ["0", "Clean"],
                ["1", "Artist"],
                ["2", "Sketchy"],
              ]}
              onPick={(v) => change(api, { roughness: Number(v) }, { currentItemRoughness: Number(v) })}
            />
          </Row>
          {(closed || arrows) && (
            <Row label="Edges">
              <Choices
                value={values.round ? "round" : "sharp"}
                options={[
                  ["sharp", "Sharp"],
                  ["round", "Round"],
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
      <Row label={`Opacity ${values.opacity}`}>
        <input
          type="range"
          min={0}
          max={100}
          step={10}
          value={values.opacity}
          aria-label="Opacity"
          className="w-full accent-primary"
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
          style={c === "transparent" ? undefined : { background: c }}
        >
          {c === "transparent" && <MinusIcon className="size-4 text-muted-foreground" />}
        </button>
      ))}
    </div>
  )
}

function Choices({
  value,
  options,
  onPick,
}: {
  value: string
  options: [string, string][]
  onPick: (v: string) => void
}) {
  return (
    <div className="flex gap-1">
      {options.map(([v, label]) => (
        <Button
          key={v}
          size="sm"
          variant={value === v ? "default" : "outline"}
          aria-pressed={value === v}
          onClick={() => onPick(v)}
          className="flex-1 px-2 text-xs"
        >
          {label}
        </Button>
      ))}
    </div>
  )
}
