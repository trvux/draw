# draw CLI (#36)

**Why:** Claude/LLMs should put architecture and box-and-arrow diagrams into draw, cheaply and fast.

**Goals:** very low token use; CLI's own work in microseconds; minimal cover (nothing redundant or derivable is written).
End-to-end microseconds is not a goal: process start is ~1 ms and the network is milliseconds.
**Not now:** groups/frames, design-system sheets, MCP server, thumbnails.

## Approaches
1. Go CLI with a tiny edge language (chosen): costs tokens only when used.
2. MCP server: its tool descriptions cost tokens in every session.
3. LLM writes Excalidraw JSON: far more tokens.

## Language
    web "Web app" -> api -> db "Postgres" : SQL
    # comment
Node ids need no declaration; `id "Label"` names one. A label after ` : ` belongs to the last arrow of the line.
Repeated edges merge.

## Commands
`draw put <path> [--force]` (source on stdin, prints the link), `draw get [path]` (no path: list drawings),
`draw login` (token on stdin). `put` never overwrites without `--force`.
`get` derives the text from shapes and bound arrows, so hand edits are read too.

## Token
One per user, created in the account menu, shown once, stored hashed. A new one replaces the old.
It reaches only the drawing endpoints, not members or tokens.

## Known limit
An editor that has the drawing open autosaves over a `--force` write.
