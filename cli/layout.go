package main

import (
	"cmp"
	"slices"
	"strings"
	"unicode/utf8"
)

const (
	fontSize   = 20.0
	lineHeight = 1.25
	charWidth  = fontSize * 0.6
	columnGap  = 100.0
	rowGap     = 40.0
)

type box struct{ x, y, w, h float64 }

func textSize(s string) (w, h float64) {
	lines := strings.Split(s, "\n")
	longest := 0
	for _, l := range lines {
		longest = max(longest, utf8.RuneCountInString(l))
	}
	return float64(longest) * charWidth, float64(len(lines)) * fontSize * lineHeight
}

// layout places nodes in columns from left to right, following the arrows.
func layout(g Graph) (boxes []box, column []int) {
	n := len(g.Nodes)
	index := make(map[string]int, n)
	for i, node := range g.Nodes {
		index[node.ID] = i
	}
	out := make([][]int, n)
	for _, e := range g.Edges {
		out[index[e.From]] = append(out[index[e.From]], index[e.To])
	}

	// Depth-first order, ignoring arrows that close a cycle.
	state := make([]int8, n)
	forward := make([][]int, n)
	order := make([]int, 0, n)
	var visit func(int)
	visit = func(v int) {
		state[v] = 1
		for _, w := range out[v] {
			if state[w] == 1 {
				continue
			}
			forward[v] = append(forward[v], w)
			if state[w] == 0 {
				visit(w)
			}
		}
		state[v] = 2
		order = append(order, v)
	}
	for v := range n {
		if state[v] == 0 {
			visit(v)
		}
	}
	slices.Reverse(order)

	column = make([]int, n)
	parents := make([][]int, n)
	columns := 0
	for _, v := range order {
		columns = max(columns, column[v]+1)
		for _, w := range forward[v] {
			column[w] = max(column[w], column[v]+1)
			parents[w] = append(parents[w], v)
		}
	}

	boxes = make([]box, n)
	rows := make([][]int, columns)
	widths := make([]float64, columns)
	for i, node := range g.Nodes {
		w, h := textSize(node.Label)
		boxes[i] = box{w: max(120, w+40), h: max(60, h+30)}
		rows[column[i]] = append(rows[column[i]], i)
		widths[column[i]] = max(widths[column[i]], boxes[i].w)
	}
	// Leave room between two columns for the longest arrow label there.
	gaps := make([]float64, columns)
	for _, e := range g.Edges {
		if c := column[index[e.From]]; column[index[e.To]] == c+1 {
			w, _ := textSize(e.Label)
			gaps[c] = max(gaps[c], w+60)
		}
	}

	x := 0.0
	row := make([]float64, n)
	for c, members := range rows {
		// Put each node near the nodes that point to it, to avoid crossings.
		weight := func(v int) float64 {
			if len(parents[v]) == 0 {
				return row[v]
			}
			sum := 0.0
			for _, p := range parents[v] {
				sum += boxes[p].y + boxes[p].h/2
			}
			return sum / float64(len(parents[v]))
		}
		if c > 0 {
			slices.SortStableFunc(members, func(a, b int) int { return cmp.Compare(weight(a), weight(b)) })
		}
		height := -rowGap
		for _, v := range members {
			height += boxes[v].h + rowGap
		}
		y := -height / 2
		for _, v := range members {
			boxes[v].x, boxes[v].y = x+(widths[c]-boxes[v].w)/2, y
			y += boxes[v].h + rowGap
		}
		x += widths[c] + max(columnGap, gaps[c])
	}
	return boxes, column
}
