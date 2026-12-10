package main

import (
	"encoding/json"
	"fmt"
	"math"
	"strconv"
)

type binding struct {
	ElementID string  `json:"elementId"`
	Focus     float64 `json:"focus"`
	Gap       float64 `json:"gap"`
}

type bound struct {
	ID   string `json:"id"`
	Type string `json:"type"`
}

type roundness struct {
	Type int `json:"type"`
}

type custom struct {
	ID string `json:"id,omitempty"`
}

// element holds only what Excalidraw cannot fill in by itself when it loads a file.
type element struct {
	ID            string       `json:"id"`
	Type          string       `json:"type"`
	X             float64      `json:"x"`
	Y             float64      `json:"y"`
	Width         float64      `json:"width"`
	Height        float64      `json:"height"`
	Seed          int          `json:"seed"`
	IsDeleted     bool         `json:"isDeleted,omitempty"`
	Roundness     *roundness   `json:"roundness,omitempty"`
	BoundElements []bound      `json:"boundElements,omitempty"`
	CustomData    *custom      `json:"customData,omitempty"`
	Text          string       `json:"text,omitempty"`
	OriginalText  string       `json:"originalText,omitempty"`
	ContainerID   string       `json:"containerId,omitempty"`
	FontSize      float64      `json:"fontSize,omitempty"`
	FontFamily    int          `json:"fontFamily,omitempty"`
	TextAlign     string       `json:"textAlign,omitempty"`
	VerticalAlign string       `json:"verticalAlign,omitempty"`
	LineHeight    float64      `json:"lineHeight,omitempty"`
	Points        [][2]float64 `json:"points,omitempty"`
	StartBinding  *binding     `json:"startBinding,omitempty"`
	EndBinding    *binding     `json:"endBinding,omitempty"`
	EndArrowhead  string       `json:"endArrowhead,omitempty"`
}

func label(id, container, text string, cx, cy float64) element {
	w, h := textSize(text)
	return element{
		ID: id, Type: "text", X: cx - w/2, Y: cy - h/2, Width: w, Height: h,
		Text: text, OriginalText: text, ContainerID: container,
		FontSize: fontSize, FontFamily: 5, TextAlign: "center", VerticalAlign: "middle", LineHeight: lineHeight,
	}
}

// Scene turns a graph into an Excalidraw file.
func Scene(g Graph) []byte {
	boxes, column := layout(g)
	elements := make([]element, 0, 2*(len(g.Nodes)+len(g.Edges)))
	index := map[string]int{}
	shapes := make([]int, len(g.Nodes))
	bottom := math.Inf(-1)
	for i, n := range g.Nodes {
		index[n.ID] = i
		b := boxes[i]
		bottom = max(bottom, b.y+b.h)
		id := "n" + strconv.Itoa(i)
		shapes[i] = len(elements)
		elements = append(elements, element{
			ID: id, Type: "rectangle", X: b.x, Y: b.y, Width: b.w, Height: b.h,
			Roundness: &roundness{3}, CustomData: &custom{n.ID},
			BoundElements: []bound{{id + "t", "text"}},
		}, label(id+"t", id, n.Label, b.x+b.w/2, b.y+b.h/2))
	}
	detours := 0
	for i, e := range g.Edges {
		from, to := index[e.From], index[e.To]
		a, b := boxes[from], boxes[to]
		id := "e" + strconv.Itoa(i)
		// Straight from right side to left side; otherwise go around underneath everything,
		// down and up through the empty space between columns.
		path := [][2]float64{{a.x + a.w, a.y + a.h/2}, {b.x, b.y + b.h/2}}
		middle := [2]float64{(path[0][0] + path[1][0]) / 2, (path[0][1] + path[1][1]) / 2}
		curve := &roundness{2}
		if column[to] <= column[from] || crosses(path[0], path[1], boxes, from, to) {
			low := bottom + 40*float64(detours+1)
			aside := 20 + 8*float64(detours%5)
			detours++
			_, right := span(boxes, column, column[from])
			left, _ := span(boxes, column, column[to])
			out, in := right+aside, left-aside
			start, end := a.y+a.h*3/4, b.y+b.h*3/4
			path = [][2]float64{{a.x + a.w, start}, {out, start}, {out, low}, {in, low}, {in, end}, {b.x, end}}
			middle = [2]float64{(out + in) / 2, low}
			curve = nil
		}
		points := make([][2]float64, len(path))
		var minX, maxX, minY, maxY float64
		for j, p := range path {
			points[j] = [2]float64{p[0] - path[0][0], p[1] - path[0][1]}
			minX, maxX = min(minX, points[j][0]), max(maxX, points[j][0])
			minY, maxY = min(minY, points[j][1]), max(maxY, points[j][1])
		}
		arrow := element{
			ID: id, Type: "arrow", X: path[0][0], Y: path[0][1], Width: maxX - minX, Height: maxY - minY,
			Points: points, EndArrowhead: "arrow", Roundness: curve,
			StartBinding: &binding{ElementID: elements[shapes[from]].ID, Gap: 1},
			EndBinding:   &binding{ElementID: elements[shapes[to]].ID, Gap: 1},
		}
		for _, end := range []int{from, to} {
			s := &elements[shapes[end]]
			s.BoundElements = append(s.BoundElements, bound{id, "arrow"})
			if from == to {
				break
			}
		}
		if e.Label == "" {
			elements = append(elements, arrow)
			continue
		}
		arrow.BoundElements = []bound{{id + "t", "text"}}
		elements = append(elements, arrow, label(id+"t", id, e.Label, middle[0], middle[1]))
	}
	for i := range elements {
		elements[i].Seed = i + 1
	}
	data, err := json.Marshal(map[string]any{
		"type": "excalidraw", "version": 2, "elements": elements, "appState": map[string]any{}, "files": map[string]any{},
	})
	if err != nil {
		panic(err)
	}
	return data
}

// span returns the left and right edge of a column.
func span(boxes []box, column []int, c int) (left, right float64) {
	left, right = math.Inf(1), math.Inf(-1)
	for i, b := range boxes {
		if column[i] == c {
			left, right = min(left, b.x), max(right, b.x+b.w)
		}
	}
	return left, right
}

// crosses reports whether the line from p to q runs through a box other than its two ends.
func crosses(p, q [2]float64, boxes []box, from, to int) bool {
	for i, b := range boxes {
		if i == from || i == to {
			continue
		}
		for step := 1; step < 40; step++ {
			t := float64(step) / 40
			x, y := p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t
			if x > b.x && x < b.x+b.w && y > b.y && y < b.y+b.h {
				return true
			}
		}
	}
	return false
}

// Read gets the graph out of any drawing: shapes are nodes, arrows joining two shapes are edges.
func Read(data []byte) (Graph, error) {
	var scene struct{ Elements []element }
	if err := json.Unmarshal(data, &scene); err != nil {
		return Graph{}, fmt.Errorf("not an Excalidraw file: %w", err)
	}
	texts := map[string]string{}
	for _, e := range scene.Elements {
		if e.Type == "text" && e.ContainerID != "" && !e.IsDeleted {
			text := e.OriginalText
			if text == "" {
				text = e.Text
			}
			texts[e.ContainerID] = text
		}
	}
	var g Graph
	ids := map[string]string{} // element id -> node id
	used := map[string]bool{}
	unnamed := 0
	for _, e := range scene.Elements {
		if e.IsDeleted || (e.Type != "rectangle" && e.Type != "ellipse" && e.Type != "diamond") {
			continue
		}
		text := texts[e.ID]
		id := ""
		if e.CustomData != nil {
			id = e.CustomData.ID
		}
		if id == "" && text != "" && wordEnd(text) == len(text) {
			id = text
		}
		// A copied shape keeps its customData, so ids have to be made unique.
		for id == "" || used[id] {
			unnamed++
			id = "n" + strconv.Itoa(unnamed)
		}
		used[id] = true
		ids[e.ID] = id
		if text == "" {
			text = id
		}
		g.Nodes = append(g.Nodes, Node{id, text})
	}
	for _, e := range scene.Elements {
		if e.IsDeleted || e.Type != "arrow" || e.StartBinding == nil || e.EndBinding == nil {
			continue
		}
		from, to := ids[e.StartBinding.ElementID], ids[e.EndBinding.ElementID]
		if from != "" && to != "" {
			g.Edges = append(g.Edges, Edge{from, to, texts[e.ID]})
		}
	}
	return g, nil
}
