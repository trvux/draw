package main

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"math"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// doc is an Excalidraw file that keeps every field it does not know about, so hand edits survive.
type doc struct {
	raw      map[string]json.RawMessage
	elements []json.RawMessage
	files    map[string]any
	lib      map[string]*doc // drawings that "use" lines stamp
}

func emptyDoc() *doc {
	return &doc{raw: map[string]json.RawMessage{"type": []byte(`"excalidraw"`), "version": []byte("2")}, files: map[string]any{}}
}

// load reads a drawing, or returns an empty one when it does not exist yet.
func (c client) load(path string) (d *doc, exists bool, err error) {
	data, err := c.call("GET", "/api/file?path="+url.QueryEscape(path), nil)
	var failed apiError
	if errors.As(err, &failed) && failed.status == http.StatusNotFound {
		return emptyDoc(), false, nil
	}
	if err != nil {
		return nil, false, err
	}
	d = &doc{files: map[string]any{}}
	if err := json.Unmarshal(data, &d.raw); err != nil {
		return nil, false, fmt.Errorf("the drawing is not valid JSON: %w", err)
	}
	json.Unmarshal(d.raw["elements"], &d.elements)
	if f := d.raw["files"]; f != nil {
		json.Unmarshal(f, &d.files)
	}
	return d, true, nil
}

func (c client) store(path string, d *doc, exists bool) error {
	d.raw["elements"], _ = json.Marshal(d.elements)
	d.raw["files"], _ = json.Marshal(d.files)
	// A drawing opened only from stdin-built content keeps its other keys (appState, thumbnail).
	data, err := json.Marshal(d.raw)
	if err != nil {
		return err
	}
	query := "/api/file?path=" + url.QueryEscape(path)
	if !exists {
		query += "&new"
	}
	_, err = c.call("PUT", query, data)
	return err
}

type extent struct {
	minX, minY, maxX, maxY float64
	count                  int
	image                  *[2]float64 // top-left of the last image
}

func (d *doc) extent() extent {
	e := extent{minX: math.Inf(1), minY: math.Inf(1), maxX: math.Inf(-1), maxY: math.Inf(-1)}
	for _, raw := range d.elements {
		var el struct {
			Type                string
			X, Y, Width, Height float64
			IsDeleted           bool
		}
		if json.Unmarshal(raw, &el) != nil || el.IsDeleted {
			continue
		}
		e.count++
		e.minX, e.minY = min(e.minX, el.X), min(e.minY, el.Y)
		e.maxX, e.maxY = max(e.maxX, el.X+el.Width), max(e.maxY, el.Y+el.Height)
		if el.Type == "image" {
			e.image = &[2]float64{el.X, el.Y}
		}
	}
	return e
}

// origin resolves --at: "x,y", "image" (top-left of the last image), or by default the free space right of the content.
func (d *doc) origin(at string) ([2]float64, error) {
	e := d.extent()
	switch {
	case at == "image":
		if e.image == nil {
			return [2]float64{}, errors.New("--at image: this drawing has no image")
		}
		return *e.image, nil
	case at != "":
		xy := numbers(at)
		if len(xy) != 2 {
			return [2]float64{}, fmt.Errorf("--at needs x,y or image, got %q", at)
		}
		return [2]float64{xy[0], xy[1]}, nil
	case e.count == 0:
		return [2]float64{}, nil
	}
	return [2]float64{e.maxX + 80, e.minY}, nil
}

func newID() string {
	b := make([]byte, 6)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func (d *doc) push(el map[string]any) {
	el["id"] = newID()
	el["seed"] = int(time.Now().UnixNano() % 2000000000)
	raw, _ := json.Marshal(el)
	d.elements = append(d.elements, raw)
}

func shift(pts [][2]float64, o [2]float64) [][2]float64 {
	out := make([][2]float64, len(pts))
	for i, p := range pts {
		out[i] = [2]float64{p[0] + o[0], p[1] + o[1]}
	}
	return out
}

func (d *doc) addShapes(shapes []shape, o [2]float64) {
	for _, s := range shapes {
		pts := shift(s.points, o)
		if s.kind == "use" {
			d.stamp(d.lib[s.text], pts[0], s.angle)
			continue
		}
		el := map[string]any{}
		if s.color != "" {
			el["strokeColor"] = s.color
		}
		if s.fill != "" {
			el["backgroundColor"], el["fillStyle"] = s.fill, "solid"
			if s.hatch {
				el["fillStyle"] = "hachure"
			}
		}
		if s.opacity > 0 {
			el["opacity"] = s.opacity
		}
		if s.roughSet {
			el["roughness"] = s.rough
		}
		minX, minY, maxX, maxY := bounds(pts)
		switch s.kind {
		case "stroke":
			rel := make([][2]float64, len(pts))
			for i, p := range pts {
				rel[i] = [2]float64{p[0] - pts[0][0], p[1] - pts[0][1]}
			}
			el["type"], el["x"], el["y"] = "freedraw", pts[0][0], pts[0][1]
			el["width"], el["height"] = maxX-minX, maxY-minY
			el["points"], el["pressures"], el["simulatePressure"] = rel, []float64{}, true
			if s.width > 0 {
				el["strokeWidth"] = s.width
			}
		case "text":
			size := s.size
			if size == 0 {
				size = fontSize
			}
			w, h := textSize(s.text)
			el["type"], el["x"], el["y"] = "text", pts[0][0], pts[0][1]
			el["width"], el["height"] = w*size/fontSize, h*size/fontSize
			el["text"], el["originalText"], el["fontSize"] = s.text, s.text, size
			el["fontFamily"], el["lineHeight"] = 5, lineHeight
		case "box":
			el["type"], el["x"], el["y"] = "rectangle", pts[0][0], pts[0][1]
			el["width"], el["height"] = s.points[1][0], s.points[1][1]
			el["roundness"] = roundness{3}
		case "ellipse":
			el["type"], el["x"], el["y"] = "ellipse", pts[0][0], pts[0][1]
			el["width"], el["height"] = s.points[1][0], s.points[1][1]
		case "arrow":
			el["type"], el["x"], el["y"] = "arrow", pts[0][0], pts[0][1]
			el["width"], el["height"] = math.Abs(pts[1][0]-pts[0][0]), math.Abs(pts[1][1]-pts[0][1])
			el["points"] = [][2]float64{{0, 0}, {pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]}}
			el["endArrowhead"] = "arrow"
		}
		d.push(el)
	}
}

// stamp copies every element of src so that its top-left corner lands on at, turned by angle (radians,
// clockwise) about the centre of src. Each element is turned about the group centre and carries the angle itself.
func (d *doc) stamp(src *doc, at [2]float64, angle float64) {
	e := src.extent()
	gx, gy := (e.minX+e.maxX)/2, (e.minY+e.maxY)/2
	cos, sin := math.Cos(angle), math.Sin(angle)
	for _, raw := range src.elements {
		var el map[string]any
		if json.Unmarshal(raw, &el) != nil || el["isDeleted"] == true {
			continue
		}
		x, _ := el["x"].(float64)
		y, _ := el["y"].(float64)
		w, _ := el["width"].(float64)
		h, _ := el["height"].(float64)
		dx, dy := x+w/2-gx, y+h/2-gy
		cx, cy := gx+dx*cos-dy*sin, gy+dx*sin+dy*cos
		el["x"], el["y"] = cx-w/2-e.minX+at[0], cy-h/2-e.minY+at[1]
		if angle != 0 {
			old, _ := el["angle"].(float64)
			el["angle"] = old + angle
		}
		d.push(el)
	}
}

// addImage embeds an image file and returns the size it is drawn at.
func (d *doc) addImage(file string, o [2]float64, width float64) (w, h float64, err error) {
	data, err := os.ReadFile(file)
	if err != nil {
		return 0, 0, err
	}
	cfg, format, err := image.DecodeConfig(strings.NewReader(string(data)))
	if err != nil {
		return 0, 0, fmt.Errorf("%s: PNG, JPEG or GIF only", filepath.Base(file))
	}
	w = width
	if w == 0 {
		w = math.Min(float64(cfg.Width), 900)
	}
	h = math.Round(w * float64(cfg.Height) / float64(cfg.Width))
	fileID := newID()
	mime := "image/" + format
	d.files[fileID] = map[string]any{
		"id": fileID, "mimeType": mime, "created": time.Now().UnixMilli(),
		"dataURL": "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(data),
	}
	d.push(map[string]any{
		"type": "image", "x": o[0], "y": o[1], "width": w, "height": h,
		"fileId": fileID, "status": "saved", "scale": []int{1, 1},
	})
	return w, h, nil
}

func num(s string) float64 {
	v, _ := strconv.ParseFloat(s, 64)
	return v
}
