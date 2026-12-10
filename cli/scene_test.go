package main

import (
	"encoding/json"
	"reflect"
	"testing"
)

const sample = `web "Web app" -> api -> db "Postgres" : SQL
api -> auth : verify
auth -> web : cookie
web -> db : skips a column
api -> api : retry
lone
`

func parsed(t testing.TB, src string) Graph {
	g, err := Parse(src)
	if err != nil {
		t.Fatal(err)
	}
	return g
}

func TestSceneReadsBack(t *testing.T) {
	g := parsed(t, sample)
	got, err := Read(Scene(g))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, g) {
		t.Fatalf("got %+v\nwant %+v", got, g)
	}
}

func TestBoxesDoNotOverlap(t *testing.T) {
	var scene struct{ Elements []element }
	if err := json.Unmarshal(Scene(parsed(t, sample+"a -> b\nc -> b\nd -> b\nb -> a")), &scene); err != nil {
		t.Fatal(err)
	}
	var boxes []element
	for _, e := range scene.Elements {
		if e.Type == "rectangle" {
			boxes = append(boxes, e)
		}
	}
	for i, a := range boxes {
		for _, b := range boxes[i+1:] {
			if a.X < b.X+b.Width && b.X < a.X+a.Width && a.Y < b.Y+b.Height && b.Y < a.Y+a.Height {
				t.Errorf("%s overlaps %s", a.ID, b.ID)
			}
		}
	}
}

func TestReadHandDrawn(t *testing.T) {
	g, err := Read([]byte(`{"elements":[
		{"id":"x1","type":"ellipse"},
		{"id":"t1","type":"text","containerId":"x1","originalText":"User"},
		{"id":"x2","type":"diamond"},
		{"id":"t2","type":"text","containerId":"x2","originalText":"Is it ok?"},
		{"id":"x3","type":"rectangle","isDeleted":true},
		{"id":"a","type":"arrow","startBinding":{"elementId":"x1"},"endBinding":{"elementId":"x2"}},
		{"id":"b","type":"arrow","startBinding":{"elementId":"x1"},"endBinding":null}
	]}`))
	if err != nil {
		t.Fatal(err)
	}
	if want := "User -> n1 \"Is it ok?\"\n"; Format(g) != want {
		t.Fatalf("got %q", Format(g))
	}
}

func BenchmarkCompile(b *testing.B) {
	for b.Loop() {
		g, _ := Parse(sample)
		Scene(g)
	}
}
