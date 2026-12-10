package main

import (
	"encoding/json"
	"fmt"
	"math"
	"strconv"
	"strings"
)

// ReadPen turns a drawing back into pen lines (the inverse of `draw pen`), so an LLM can read what it drew,
// edit the text and send it back. Coordinates start at 0,0 at the top-left of the content.
// Images are skipped and a turned element comes back unturned, because pen has no word for either.
func ReadPen(data []byte) (string, error) {
	var scene struct{ Elements []map[string]any }
	if err := json.Unmarshal(data, &scene); err != nil {
		return "", fmt.Errorf("not an Excalidraw file: %w", err)
	}
	var els []map[string]any
	minX, minY := math.Inf(1), math.Inf(1)
	for _, e := range scene.Elements {
		if e["isDeleted"] == true {
			continue
		}
		switch e["type"] {
		case "freedraw", "line", "text", "rectangle", "diamond", "ellipse", "arrow":
		default:
			continue
		}
		els = append(els, e)
		minX, minY = math.Min(minX, f(e, "x")), math.Min(minY, f(e, "y"))
	}
	var b strings.Builder
	for _, e := range els {
		x, y := f(e, "x")-minX, f(e, "y")-minY
		w, h := f(e, "width"), f(e, "height")
		style := styleOf(e)
		switch e["type"] {
		case "freedraw", "line":
			pts, _ := e["points"].([]any)
			if len(pts) == 0 {
				continue
			}
			fmt.Fprintf(&b, "%s", style(true))
			for i, p := range pts {
				xy, _ := p.([]any)
				if len(xy) != 2 {
					continue
				}
				px, _ := xy[0].(float64)
				py, _ := xy[1].(float64)
				op := "L"
				if i == 0 {
					op = "M"
				}
				fmt.Fprintf(&b, "%s%s %s ", op, n(x+px), n(y+py))
			}
			b.WriteString("\n")
		case "text":
			text, _ := e["originalText"].(string)
			if text == "" {
				text, _ = e["text"].(string)
			}
			size := f(e, "fontSize")
			fmt.Fprintf(&b, "text %s,%s %s %s", n(x), n(y), strconv.Quote(text), n(size))
			if c, _ := e["strokeColor"].(string); c != "" && c != "#1e1e1e" {
				b.WriteString(" " + c)
			}
			b.WriteString("\n")
		case "rectangle", "diamond":
			fmt.Fprintf(&b, "box %s,%s %s,%s%s\n", n(x), n(y), n(w), n(h), style(false))
		case "ellipse":
			fmt.Fprintf(&b, "ellipse %s,%s %s,%s%s\n", n(x+w/2), n(y+h/2), n(w/2), n(h/2), style(false))
		case "arrow":
			pts, _ := e["points"].([]any)
			ex, ey := w, h
			if len(pts) >= 2 {
				if xy, _ := pts[len(pts)-1].([]any); len(xy) == 2 {
					ex, _ = xy[0].(float64)
					ey, _ = xy[1].(float64)
				}
			}
			fmt.Fprintf(&b, "arrow %s,%s %s,%s%s\n", n(x), n(y), n(x+ex), n(y+ey), style(false))
		}
	}
	return b.String(), nil
}

func f(e map[string]any, k string) float64 {
	v, _ := e[k].(float64)
	return v
}

// n prints a number with at most one decimal, no trailing zero.
func n(v float64) string { return strconv.FormatFloat(math.Round(v*10)/10, 'f', -1, 64) }

// styleOf returns the style tokens of an element; stroke lines start with them, shapes carry them after the numbers.
func styleOf(e map[string]any) func(stroke bool) string {
	return func(stroke bool) string {
		var t []string
		if c, _ := e["strokeColor"].(string); c != "" && c != "#1e1e1e" && c != "transparent" {
			t = append(t, c)
		} else if c == "transparent" {
			t = append(t, "transparent")
		}
		if w := f(e, "strokeWidth"); stroke && w > 0 {
			t = append(t, "w"+n(w))
		}
		if bg, _ := e["backgroundColor"].(string); bg != "" && bg != "transparent" {
			if fs, _ := e["fillStyle"].(string); fs == "solid" {
				t = append(t, "f"+bg)
			} else {
				t = append(t, "h"+bg)
			}
		}
		if o := f(e, "opacity"); o > 0 && o < 100 {
			t = append(t, "o"+n(o))
		}
		if r, ok := e["roughness"].(float64); ok && r != 1 && !stroke {
			t = append(t, "r"+n(r))
		}
		s := strings.Join(t, " ")
		if stroke {
			if s != "" {
				s += " "
			}
			return s
		}
		if s != "" {
			s = " " + s
		}
		return s
	}
}
