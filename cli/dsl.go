package main

import (
	"fmt"
	"strings"
	"unicode"
)

type Node struct{ ID, Label string }

type Edge struct{ From, To, Label string }

type Graph struct {
	Nodes []Node
	Edges []Edge
}

// Parse reads lines like `a "Label" -> b -> c : edge label`.
func Parse(src string) (Graph, error) {
	var g Graph
	nodes := map[string]int{}
	edges := map[Edge]bool{}
	for number, line := range strings.Split(src, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		fail := func(why string) (Graph, error) {
			return Graph{}, fmt.Errorf("line %d: %s: %s", number+1, why, line)
		}
		rest := line
		var chain []string
		label := ""
		for {
			rest = strings.TrimSpace(rest)
			end := wordEnd(rest)
			id := rest[:end]
			rest = strings.TrimSpace(rest[end:])
			name, after, quoted, ok := quotedPrefix(rest)
			if !ok {
				return fail("missing closing quote")
			}
			if quoted {
				rest = strings.TrimSpace(after)
				if id == "" {
					id = name
				}
			}
			if id == "" {
				return fail("expected a name")
			}
			i, seen := nodes[id]
			if !seen {
				i = len(g.Nodes)
				nodes[id] = i
				g.Nodes = append(g.Nodes, Node{id, id})
			}
			if quoted {
				g.Nodes[i].Label = name
			}
			chain = append(chain, id)
			if next, found := strings.CutPrefix(rest, "->"); found {
				rest = next
				continue
			}
			if text, found := strings.CutPrefix(rest, ":"); found {
				if len(chain) < 2 {
					return fail("a label needs an arrow")
				}
				label = unescape(strings.TrimSpace(text))
			} else if rest != "" {
				return fail("expected -> or :")
			}
			break
		}
		for i := 1; i < len(chain); i++ {
			e := Edge{From: chain[i-1], To: chain[i]}
			if i == len(chain)-1 {
				e.Label = label
			}
			if !edges[e] {
				edges[e] = true
				g.Edges = append(g.Edges, e)
			}
		}
	}
	return g, nil
}

// wordEnd returns where a bare id stops: at a space, a quote, ":", "->" or "<".
func wordEnd(s string) int {
	for i, r := range s {
		if unicode.IsSpace(r) || r == '"' || r == ':' || r == '<' || strings.HasPrefix(s[i:], "->") {
			return i
		}
	}
	return len(s)
}

func quotedPrefix(s string) (text, rest string, quoted, ok bool) {
	if !strings.HasPrefix(s, `"`) {
		return "", s, false, true
	}
	for i := 1; i < len(s); i++ {
		switch s[i] {
		case '\\':
			i++
		case '"':
			return unescape(s[1:i]), s[i+1:], true, true
		}
	}
	return "", s, false, false
}

var (
	unescaper = strings.NewReplacer(`\n`, "\n", `\"`, `"`, `\\`, `\`)
	escaper   = strings.NewReplacer("\n", `\n`, `"`, `\"`, `\`, `\\`)
)

func unescape(s string) string { return unescaper.Replace(s) }

// Format writes a graph back as the shortest source that parses to it.
func Format(g Graph) string {
	labels := map[string]string{}
	for _, n := range g.Nodes {
		labels[n.ID] = n.Label
	}
	var b strings.Builder
	named := map[string]bool{}
	ref := func(id string) string {
		if named[id] {
			return bare(id)
		}
		named[id] = true
		if labels[id] == id {
			return bare(id)
		}
		return bare(id) + ` "` + escaper.Replace(labels[id]) + `"`
	}
	for _, e := range g.Edges {
		from := ref(e.From)
		b.WriteString(from + " -> " + ref(e.To))
		if e.Label != "" {
			b.WriteString(" : " + strings.ReplaceAll(e.Label, "\n", `\n`))
		}
		b.WriteByte('\n')
	}
	for _, n := range g.Nodes {
		if !named[n.ID] {
			b.WriteString(ref(n.ID) + "\n")
		}
	}
	return b.String()
}

// bare writes an id, quoting it when it could not be read back as one word.
func bare(id string) string {
	if id != "" && wordEnd(id) == len(id) && !strings.HasPrefix(id, "#") {
		return id
	}
	return `"` + escaper.Replace(id) + `"`
}
