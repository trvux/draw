import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types"
import {
  ArrowUpRightIcon,
  CircleIcon,
  DiamondIcon,
  EraserIcon,
  FrameIcon,
  HandIcon,
  ImageIcon,
  LockIcon,
  LockOpenIcon,
  MinusIcon,
  MousePointer2Icon,
  PencilIcon,
  PointerIcon,
  SquareIcon,
  TypeIcon,
  ZapIcon,
} from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

type Api = ExcalidrawImperativeAPI
type Tool = Exclude<Parameters<Api["setActiveTool"]>[0]["type"], "custom" | "magicframe" | "embeddable">

/** Trả tiêu điểm cho khung vẽ để phím tắt (1-9, H, F...) dùng được ngay sau khi bấm nút. */
const focusCanvas = () => document.querySelector<HTMLElement>(".excalidraw")?.focus()

const GROUPS: { type: Tool; label: string; key: string; icon: typeof HandIcon }[][] = [
  [
    { type: "hand", label: "Hand", key: "H", icon: HandIcon },
    { type: "selection", label: "Select", key: "1", icon: MousePointer2Icon },
  ],
  [
    { type: "rectangle", label: "Rectangle", key: "2", icon: SquareIcon },
    { type: "diamond", label: "Diamond", key: "3", icon: DiamondIcon },
    { type: "ellipse", label: "Ellipse", key: "4", icon: CircleIcon },
    { type: "arrow", label: "Arrow", key: "5", icon: ArrowUpRightIcon },
    { type: "line", label: "Line", key: "6", icon: MinusIcon },
    { type: "freedraw", label: "Draw", key: "7", icon: PencilIcon },
  ],
  [
    { type: "text", label: "Text", key: "8", icon: TypeIcon },
    { type: "image", label: "Image", key: "9", icon: ImageIcon },
    { type: "eraser", label: "Eraser", key: "0", icon: EraserIcon },
  ],
]

const MORE: { type: Tool; label: string; key: string; icon: typeof HandIcon }[] = [
  { type: "frame", label: "Frame", key: "F", icon: FrameIcon },
  { type: "laser", label: "Laser pointer", key: "K", icon: ZapIcon },
]

/** Thanh công cụ của app thay hàng công cụ gốc của Excalidraw (bản gốc bị ẩn bằng CSS). Điều khiển qua API. */
export function Toolbar({ api }: { api: Api | null }) {
  const [state, setState] = useState<{ tool: string; locked: boolean }>({ tool: "selection", locked: false })

  useEffect(() => {
    if (!api) return
    const read = () => {
      const { activeTool } = api.getAppState()
      setState((old) =>
        old.tool === activeTool.type && old.locked === activeTool.locked ? old : { tool: activeTool.type, locked: activeTool.locked }
      )
    }
    read()
    return api.onChange(read)
  }, [api])

  const pick = (type: Tool) => {
    // Công cụ ảnh: chọn file xong đặt thẳng giữa màn hình, khỏi bấm thêm.
    if (type === "image") api?.setActiveTool({ type, insertOnCanvasDirectly: true })
    else api?.setActiveTool({ type })
    focusCanvas()
  }

  return (
    <div className="pointer-events-auto flex h-(--float-size) items-center gap-0.5 rounded-full bg-popover px-0.5 font-sans text-popover-foreground shadow-island">
      <Tip label={state.locked ? "Unlock tool" : "Keep tool active"} keys="Q">
        <Button
          variant={state.locked ? "default" : "ghost"}
          size="icon-sm"
          aria-label="Keep tool active"
          aria-pressed={state.locked}
          onClick={() => {
            api?.setActiveTool({ type: state.tool as Tool, locked: !state.locked })
            focusCanvas()
          }}
        >
          {state.locked ? <LockIcon /> : <LockOpenIcon />}
        </Button>
      </Tip>
      {GROUPS.map((group, i) => (
        <div key={i} className="flex items-center gap-0.5">
          <Separator orientation="vertical" className="mx-1 h-5" />
          {group.map((tool) => (
            <Tip key={tool.type} label={tool.label} keys={tool.key}>
              <Button
                variant={state.tool === tool.type ? "default" : "ghost"}
                size="icon-sm"
                aria-label={tool.label}
                aria-pressed={state.tool === tool.type}
                data-testid={`tool-${tool.type}`}
                onClick={() => pick(tool.type)}
              >
                <tool.icon />
              </Button>
            </Tip>
          ))}
        </div>
      ))}
      <Separator orientation="vertical" className="mx-1 h-5" />
      <DropdownMenu>
        <Tip label="More tools">
          <DropdownMenuTrigger asChild>
            <Button
              variant={MORE.some((t) => t.type === state.tool) ? "default" : "ghost"}
              size="icon-sm"
              aria-label="More tools"
            >
              <PointerIcon />
            </Button>
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent align="end" className="w-44">
          {MORE.map((tool) => (
            <DropdownMenuItem key={tool.type} onSelect={() => pick(tool.type)}>
              <tool.icon />
              {tool.label}
              <Kbd className="ml-auto">{tool.key}</Kbd>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function Tip({ label, keys, children }: { label: string; keys?: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom" className="flex items-center gap-2">
        {label}
        {keys && <Kbd>{keys}</Kbd>}
      </TooltipContent>
    </Tooltip>
  )
}
