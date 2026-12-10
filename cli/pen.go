package main

import (
	"errors"
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
)

// A pen script is one drawing instruction per line:
//
//	#e03131 w3 f#ffd8a8 M10 10 C20 0 40 0 50 10 Z   a freehand stroke (SVG path data; colour, width and solid fill optional)
//	text 40,200 "Hello" 24 #1971c2          text at x,y (size and colour optional)
//	use folder/name 40,60 [r30]             stamp another drawing here (top-left on x,y, optionally turned r degrees clockwise about its centre)
//	box 10,10 200,80 #2f9e44 f#d3f9d8       a rectangle at x,y with width,height (fill optional)
//	arrow 10,10 120,60 #e03131              an arrow from x,y to x,y
//	ellipse 60,40 30,20 #1971c2 f#a5d8ff    an ellipse: centre x,y and radii rx,ry;  circle 60,40 25 is the same with one radius
//
// Any line takes: o40 (opacity 1-100: shadows, glass), h#ffd8a8 (hatched fill instead of solid: shading, texture),
// r0 (roughness 0-2 on box/ellipse/arrow: r0 is clean and precise, r2 is sketchy).

type shape struct {
	kind     string // stroke, text, box, arrow
	points   [][2]float64
	text     string
	size     float64
	color    string
	fill     string
	width    float64
	opacity  float64 // 1-100, 0 = default (100)
	hatch    bool    // fill with hatching instead of solid
	rough    int     // roughness 0-2 when roughSet
	roughSet bool
	angle    float64 // radians, only for "use"
}

var token = regexp.MustCompile(`[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?`)

// ParsePen reads a pen script. Errors name the line, so an LLM can fix just that line.
func ParsePen(src string) ([]shape, error) {
	var shapes []shape
	for n, line := range strings.Split(src, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		s, err := parseLine(line)
		if err != nil {
			return nil, fmt.Errorf("line %d: %w", n+1, err)
		}
		shapes = append(shapes, s)
	}
	return shapes, nil
}

var colour = regexp.MustCompile(`^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$`)

func parseLine(line string) (shape, error) {
	s := shape{kind: "stroke"}
	if word, rest, _ := strings.Cut(line, " "); word == "use" {
		f := strings.Fields(rest)
		if len(f) < 2 || len(f) > 3 || len(numbers(f[1])) != 2 {
			return s, errors.New("use needs a drawing and a position: use folder/name x,y [rDEGREES]")
		}
		xy := numbers(f[1])
		use := shape{kind: "use", text: f[0], points: [][2]float64{{xy[0], xy[1]}}}
		if len(f) == 3 {
			deg := numbers(f[2][1:])
			if f[2][0] != 'r' || len(deg) != 1 {
				return s, fmt.Errorf("use: %q is not a rotation like r30 (degrees, clockwise)", f[2])
			}
			use.angle = deg[0] * math.Pi / 180
		}
		return use, nil
	}
	switch word, rest, _ := strings.Cut(line, " "); word {
	case "text", "box", "arrow", "ellipse", "circle":
		s.kind, line = word, strings.TrimSpace(rest)
	}
	if s.kind == "text" {
		start := strings.IndexByte(line, '"')
		end := strings.LastIndexByte(line, '"')
		if start < 0 || end <= start {
			return s, fmt.Errorf(`text needs "quoted text"`)
		}
		s.text = strings.ReplaceAll(line[start+1:end], `\n`, "\n")
		line = line[:start] + " " + line[end+1:]
	}
	var rest []string
	for _, f := range strings.Fields(line) {
		switch {
		case f == "transparent":
			s.color = f // invisible stroke: pins a figure's bounding box so poses line up
		case colour.MatchString(f):
			s.color = expand(f)
		case len(f) > 1 && f[0] == 'f' && colour.MatchString(f[1:]) && (s.kind == "stroke" || s.kind == "box" || s.kind == "ellipse" || s.kind == "circle"):
			s.fill = expand(f[1:])
		case len(f) > 1 && f[0] == 'h' && colour.MatchString(f[1:]) && (s.kind == "stroke" || s.kind == "box" || s.kind == "ellipse" || s.kind == "circle"):
			s.fill, s.hatch = expand(f[1:]), true
		case len(f) > 1 && f[0] == 'o' && numbers(f[1:]) != nil && len(numbers(f[1:])) == 1:
			o := numbers(f[1:])[0]
			if o < 1 || o > 100 {
				return s, fmt.Errorf("opacity %q must be o1 to o100", f)
			}
			s.opacity = o
		case len(f) == 2 && f[0] == 'r' && f[1] >= '0' && f[1] <= '2' && s.kind != "stroke" && s.kind != "text":
			s.rough, s.roughSet = int(f[1]-'0'), true
		case len(f) > 1 && (f[0] == 'f' || f[0] == 'h') && colour.MatchString(f[1:]):
			return s, fmt.Errorf("%s takes no fill: f#rrggbb and h#rrggbb are for strokes, boxes and ellipses", s.kind)
		case len(f) > 1 && f[0] == 'w' && s.kind == "stroke":
			w, err := strconv.ParseFloat(f[1:], 64)
			if err != nil {
				return s, fmt.Errorf("bad width %q", f)
			}
			s.width = w
		default:
			rest = append(rest, f)
		}
	}
	body := strings.Join(rest, " ")
	switch s.kind {
	case "stroke":
		if first := strings.TrimLeft(body, " "); first != "" && !strings.ContainsRune("MmLlHhVvCcSsQqTtZzAa", rune(first[0])) {
			word, _, _ := strings.Cut(first, " ")
			return s, fmt.Errorf("unknown word %q: a colour is #rrggbb, a width is w3, a stroke starts with M", word)
		}
		pts, err := flatten(body)
		if err != nil {
			return s, err
		}
		s.points = pts
	case "text":
		nums := numbers(body)
		if len(nums) < 2 || len(nums) > 3 {
			return s, fmt.Errorf("text needs x,y and optionally a size")
		}
		s.points = [][2]float64{{nums[0], nums[1]}}
		if len(nums) == 3 {
			s.size = nums[2]
		}
	case "circle":
		nums := numbers(body)
		if len(nums) != 3 {
			return s, fmt.Errorf("circle needs x,y and a radius")
		}
		s.kind = "ellipse"
		s.points = [][2]float64{{nums[0] - nums[2], nums[1] - nums[2]}, {2 * nums[2], 2 * nums[2]}}
	case "ellipse":
		nums := numbers(body)
		if len(nums) != 4 {
			return s, fmt.Errorf("ellipse needs centre x,y and radii rx,ry")
		}
		s.points = [][2]float64{{nums[0] - nums[2], nums[1] - nums[3]}, {2 * nums[2], 2 * nums[3]}}
	default:
		nums := numbers(body)
		if len(nums) != 4 {
			return s, fmt.Errorf("%s needs four numbers", s.kind)
		}
		s.points = [][2]float64{{nums[0], nums[1]}, {nums[2], nums[3]}}
	}
	return s, nil
}

// expand turns #rgb into #rrggbb.
func expand(c string) string {
	if len(c) != 4 {
		return c
	}
	return "#" + strings.Repeat(string(c[1]), 2) + strings.Repeat(string(c[2]), 2) + strings.Repeat(string(c[3]), 2)
}

func numbers(s string) []float64 {
	var out []float64
	for _, t := range token.FindAllString(s, -1) {
		if v, err := strconv.ParseFloat(t, 64); err == nil {
			out = append(out, v)
		}
	}
	return out
}

// flatten turns SVG path data into a polyline. Curves are sampled; arcs are not supported.
func flatten(d string) ([][2]float64, error) {
	toks := token.FindAllString(d, -1)
	var pts [][2]float64
	var cmd byte
	var cur, start, lastCtl [2]float64
	i := 0
	next := func() (float64, error) {
		if i >= len(toks) {
			return 0, fmt.Errorf("path ends too early")
		}
		v, err := strconv.ParseFloat(toks[i], 64)
		if err != nil {
			return 0, fmt.Errorf("expected a number, got %q", toks[i])
		}
		i++
		return v, nil
	}
	pair := func(rel bool) ([2]float64, error) {
		x, err := next()
		if err != nil {
			return cur, err
		}
		y, err := next()
		if rel {
			x, y = x+cur[0], y+cur[1]
		}
		return [2]float64{x, y}, err
	}
	for i < len(toks) {
		if t := toks[i]; len(t) == 1 && strings.ContainsAny(t, "MmLlHhVvCcSsQqTtZzAa") {
			cmd = t[0]
			i++
			if cmd == 'A' || cmd == 'a' {
				return nil, fmt.Errorf("arcs (A) are not supported: use C or Q")
			}
			if len(pts) == 0 && cmd|0x20 != 'm' {
				return nil, fmt.Errorf("a stroke starts with M")
			}
			if cmd == 'Z' || cmd == 'z' {
				if len(pts) > 0 {
					pts = append(pts, start)
					cur = start
				}
				continue
			}
		} else if cmd == 0 {
			return nil, fmt.Errorf("a stroke starts with M")
		} else if len(toks[i]) == 1 && toks[i][0] >= 'A' {
			return nil, fmt.Errorf("unknown path command %q", toks[i])
		}
		rel := cmd >= 'a'
		var err error
		switch cmd | 0x20 {
		case 'm', 'l':
			var p [2]float64
			if p, err = pair(rel); err == nil {
				cur = p
				pts = append(pts, p)
				if cmd|0x20 == 'm' {
					start = p
					cmd = map[bool]byte{true: 'l', false: 'L'}[rel]
				}
			}
		case 'h', 'v':
			var v float64
			if v, err = next(); err == nil {
				k := 0
				if cmd|0x20 == 'v' {
					k = 1
				}
				if rel {
					v += cur[k]
				}
				cur[k] = v
				pts = append(pts, cur)
			}
		case 'c', 's', 'q', 't':
			var c1, c2, end [2]float64
			cubic := cmd|0x20 == 'c' || cmd|0x20 == 's'
			smooth := cmd|0x20 == 's' || cmd|0x20 == 't'
			if smooth {
				c1 = [2]float64{2*cur[0] - lastCtl[0], 2*cur[1] - lastCtl[1]}
			} else if c1, err = pair(rel); err != nil {
				break
			}
			if cubic {
				if c2, err = pair(rel); err != nil {
					break
				}
			}
			if end, err = pair(rel); err != nil {
				break
			}
			if cubic {
				pts = append(pts, bezier(cur, c1, c2, end, 14)...)
				lastCtl = c2
			} else {
				// A quadratic Bézier is the cubic with these two controls.
				a := [2]float64{cur[0] + 2*(c1[0]-cur[0])/3, cur[1] + 2*(c1[1]-cur[1])/3}
				b := [2]float64{end[0] + 2*(c1[0]-end[0])/3, end[1] + 2*(c1[1]-end[1])/3}
				pts = append(pts, bezier(cur, a, b, end, 10)...)
				lastCtl = c1
			}
			cur = end
		}
		if err != nil {
			return nil, err
		}
	}
	if len(pts) < 2 {
		return nil, fmt.Errorf("a stroke needs at least two points")
	}
	return pts, nil
}

// bezier walks a cubic Bézier.
func bezier(p0, c1, c2, p3 [2]float64, n int) [][2]float64 {
	out := make([][2]float64, 0, n)
	for k := 1; k <= n; k++ {
		t := float64(k) / float64(n)
		u := 1 - t
		out = append(out, [2]float64{
			u*u*u*p0[0] + 3*u*u*t*c1[0] + 3*u*t*t*c2[0] + t*t*t*p3[0],
			u*u*u*p0[1] + 3*u*u*t*c1[1] + 3*u*t*t*c2[1] + t*t*t*p3[1],
		})
	}
	return out
}

func bounds(pts [][2]float64) (minX, minY, maxX, maxY float64) {
	minX, minY, maxX, maxY = math.Inf(1), math.Inf(1), math.Inf(-1), math.Inf(-1)
	for _, p := range pts {
		minX, minY = min(minX, p[0]), min(minY, p[1])
		maxX, maxY = max(maxX, p[0]), max(maxY, p[1])
	}
	return
}
