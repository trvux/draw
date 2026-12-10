package main

import (
	"encoding/json"
	"image"
	"image/png"
	"io"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestParsePen(t *testing.T) {
	shapes, err := ParsePen(`#e03131 w3 M0 0 L10 0 h5 v5 Z
text 40,200 "Hi there" 24 #1971c2
box 1,2 30,40
arrow 0,0 50,60`)
	if err != nil || len(shapes) != 4 {
		t.Fatalf("%v %v", shapes, err)
	}
	s := shapes[0]
	if s.color != "#e03131" || s.width != 3 || len(s.points) != 5 || s.points[4] != [2]float64{0, 0} {
		t.Fatalf("a closed stroke returns to its start: %+v", s)
	}
	if s.points[3] != [2]float64{15, 5} {
		t.Fatalf("h and v are relative: %v", s.points)
	}
	short, err := ParsePen("#f00 M0 0 L1 1")
	if err != nil || short[0].color != "#ff0000" {
		t.Fatalf("a 3-digit colour expands: %+v %v", short, err)
	}
	if shapes[1].text != "Hi there" || shapes[1].size != 24 || shapes[1].color != "#1971c2" {
		t.Fatalf("%+v", shapes[1])
	}
}

func TestPenFill(t *testing.T) {
	shapes, err := ParsePen("#1e1e1e w2 f#fa0 M0 0 L9 0 L9 9 Z\nbox 1,2 30,40 f#d3f9d8\ntext 1,1 \"x\" f#fff")
	if err == nil {
		t.Fatalf("text takes no fill, but parsed: %+v", shapes)
	}
	shapes, err = ParsePen("#1e1e1e w2 f#fa0 M0 0 L9 0 L9 9 Z\nbox 1,2 30,40 f#d3f9d8")
	if err != nil || shapes[0].fill != "#ffaa00" || shapes[0].color != "#1e1e1e" || shapes[1].fill != "#d3f9d8" {
		t.Fatalf("%+v %v", shapes, err)
	}
	d := emptyDoc()
	d.addShapes(shapes, [2]float64{})
	var el map[string]any
	json.Unmarshal(d.elements[0], &el)
	if el["backgroundColor"] != "#ffaa00" || el["fillStyle"] != "solid" || el["strokeColor"] != "#1e1e1e" {
		t.Fatalf("%v", el)
	}
}

func TestPenDetail(t *testing.T) {
	shapes, err := ParsePen("ellipse 100,50 30,20 #1971c2 h#a5d8ff o40 r0\ncircle 10,10 5 f#fff\n#000 w2 o60 h#ff0 M0 0 L9 0 L9 9 Z\nbox 0,0 5,5 r2")
	if err != nil {
		t.Fatal(err)
	}
	if e := shapes[0]; e.kind != "ellipse" || e.points[0] != [2]float64{70, 30} || e.points[1] != [2]float64{60, 40} || !e.hatch || e.opacity != 40 || !e.roughSet || e.rough != 0 {
		t.Fatalf("ellipse: %+v", e)
	}
	if c := shapes[1]; c.points[0] != [2]float64{5, 5} || c.points[1] != [2]float64{10, 10} || c.fill != "#ffffff" {
		t.Fatalf("circle: %+v", c)
	}
	d := emptyDoc()
	d.addShapes(shapes, [2]float64{})
	var el map[string]any
	json.Unmarshal(d.elements[0], &el)
	if el["type"] != "ellipse" || el["fillStyle"] != "hachure" || el["backgroundColor"] != "#a5d8ff" || el["opacity"] != 40.0 || el["roughness"] != 0.0 {
		t.Fatalf("stored: %v", el)
	}
	for _, bad := range []string{"circle 1,2", "ellipse 1,2,3", "arrow 0,0 1,1 o0", "text 1,1 \"x\" h#fff", "#000 w2 r1 M0 0 L1 1"} {
		if _, err := ParsePen(bad); err == nil {
			t.Fatalf("%q must fail", bad)
		}
	}
}

func TestPenTransparent(t *testing.T) {
	shapes, err := ParsePen("transparent w1 M0 0 L9 9")
	if err != nil || shapes[0].color != "transparent" {
		t.Fatalf("%+v %v", shapes, err)
	}
}

func TestPenUse(t *testing.T) {
	shapes, err := ParsePen("use story/mona 180,440\nbox 0,0 5,5")
	if err != nil || shapes[0].kind != "use" || shapes[0].text != "story/mona" || shapes[0].points[0] != [2]float64{180, 440} {
		t.Fatalf("%+v %v", shapes, err)
	}
	if rot, err := ParsePen("use a 1,2 r90"); err != nil || math.Abs(rot[0].angle-math.Pi/2) > 1e-9 {
		t.Fatalf("rotation: %+v %v", rot, err)
	}
	if _, err := ParsePen("use a 1,2 90"); err == nil {
		t.Fatal("rotation needs the r prefix")
	}
	if _, err := ParsePen("use story/mona"); err == nil {
		t.Fatal("use without a position must fail")
	}
	src := emptyDoc()
	src.addShapes([]shape{{kind: "box", points: [][2]float64{{50, 70}, {10, 10}}}, {kind: "text", points: [][2]float64{{60, 90}}, text: "x"}}, [2]float64{})
	d := emptyDoc()
	d.lib = map[string]*doc{"story/mona": src}
	d.addShapes(shapes, [2]float64{})
	var box, label map[string]any
	json.Unmarshal(d.elements[0], &box)
	json.Unmarshal(d.elements[1], &label)
	// quarter turn about the centre of the stamped group: the box and its label swap places
	d2 := emptyDoc()
	d2.lib = d.lib
	rotated, _ := ParsePen("use story/mona 0,0 r90")
	d2.addShapes(rotated, [2]float64{})
	var b2 map[string]any
	json.Unmarshal(d2.elements[0], &b2)
	if b2["angle"] != math.Pi/2 {
		t.Fatalf("angle not stored: %v", b2)
	}
	if box["x"] != 180.0 || box["y"] != 440.0 || label["x"] != 190.0 || label["y"] != 460.0 || box["id"] == "" {
		t.Fatalf("stamped at the wrong place: %v %v", box, label)
	}
}

func TestPenCurvesEndWhereTheySay(t *testing.T) {
	for _, d := range []string{"M0 0 C10 -20 30 -20 40 0", "M0 0 Q20 -30 40 0", "M0 0 c10 -20 30 -20 40 0", "M0 0 C10 -20 30 -20 40 0 S70 20 80 0"} {
		pts, err := flatten(d)
		if err != nil || len(pts) < 10 {
			t.Fatalf("%s: %v %v", d, len(pts), err)
		}
	}
	pts, _ := flatten("M0 0 Q20 -30 40 0")
	if last := pts[len(pts)-1]; last != [2]float64{40, 0} {
		t.Fatalf("the curve must end at its end point: %v", last)
	}
	// The apex of this quadratic is at t=0.5: y = -15.
	if mid := pts[len(pts)/2]; mid[1] > -14 || mid[1] < -16 {
		t.Fatalf("not the quadratic's curve: %v", mid)
	}
}

func TestParsePenErrorsNameTheLine(t *testing.T) {
	for src, want := range map[string]string{
		"M0 0 L5 5\nM0 0 A5 5 0 0 1 9 9": "line 2: arcs",
		"L5 5":                           "line 1: a stroke starts with M",
		"text 1,2 hello":                 "line 1: text needs",
		"box 1,2 3":                      "line 1: box needs four numbers",
		"M0 0":                           "at least two points",
		"red M0 0 L5 5":                  `unknown word "red"`,
		"M0 0 L5 5 j":                    `unknown path command "j"`,
	} {
		if _, err := ParsePen(src); err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("%q: got %v, want %q", src, err, want)
		}
	}
}

// A fake server that keeps one drawing, to see what pen and img write.
func fakeStore(t *testing.T) (saved func() map[string]any) {
	var body []byte
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case "GET":
			if body == nil {
				w.WriteHeader(404)
				io.WriteString(w, `{"error":"Not found"}`)
				return
			}
			w.Write(body)
		case "PUT":
			body, _ = io.ReadAll(r.Body)
			io.WriteString(w, "{}")
		}
	}))
	t.Cleanup(server.Close)
	t.Setenv("DRAW_URL", server.URL)
	t.Setenv("DRAW_TOKEN", "x")
	return func() map[string]any {
		var m map[string]any
		if err := json.Unmarshal(body, &m); err != nil {
			t.Fatal(err)
		}
		return m
	}
}

func TestPenAppendsAndKeepsOtherKeys(t *testing.T) {
	saved := fakeStore(t)
	var out strings.Builder
	pen := func(src string, args ...string) error {
		out.Reset()
		return run(append([]string{"pen", "cat"}, args...), strings.NewReader(src), &out)
	}
	if err := pen("M0 0 L50 0 L50 40\ntext 5,5 \"x\""); err != nil {
		t.Fatal(err)
	}
	first := saved()
	first["appState"] = map[string]any{"gridSize": 20}
	if len(first["elements"].([]any)) != 2 {
		t.Fatalf("%v", first)
	}
	el := first["elements"].([]any)[0].(map[string]any)
	if el["type"] != "freedraw" || el["simulatePressure"] != true {
		t.Fatalf("%v", el)
	}
	// A second call lands to the right of what is there, not on top of it.
	if err := pen("M0 0 L10 10"); err != nil {
		t.Fatal(err)
	}
	second := saved()["elements"].([]any)
	if len(second) != 3 || second[2].(map[string]any)["x"].(float64) < 130 {
		t.Fatalf("the new stroke overlaps the old: %v", second[2])
	}
	if err := pen("M0 0 L10 10", "--at", "500,600"); err != nil {
		t.Fatal(err)
	}
	if last := saved()["elements"].([]any)[3].(map[string]any); last["x"] != 500.0 || last["y"] != 600.0 {
		t.Fatalf("--at: %v", last)
	}
	if !strings.Contains(out.String(), "1 drawn at 500,600") {
		t.Fatalf("%q", out.String())
	}
}

func TestImgThenAnnotateOnImage(t *testing.T) {
	saved := fakeStore(t)
	dir := t.TempDir()
	t.Chdir(dir)
	f, _ := os.Create("code.png")
	png.Encode(f, image.NewRGBA(image.Rect(0, 0, 400, 200)))
	f.Close()

	var out strings.Builder
	if err := run([]string{"img", "doc", "code.png", "--at", "100,50"}, strings.NewReader(""), &out); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out.String(), "image at 100,50 size 400x200") {
		t.Fatalf("%q", out.String())
	}
	if err := run([]string{"pen", "doc", "--at", "image"}, strings.NewReader("box 10,10 100,20"), &out); err != nil {
		t.Fatal(err)
	}
	d := saved()
	els := d["elements"].([]any)
	if box := els[1].(map[string]any); box["x"] != 110.0 || box["y"] != 60.0 {
		t.Fatalf("annotation is placed relative to the image: %v", box)
	}
	if len(d["files"].(map[string]any)) != 1 {
		t.Fatalf("the image must be embedded: %v", d["files"])
	}
	fakeStore(t) // a different, empty drawing
	if err := run([]string{"pen", "nope", "--at", "image"}, strings.NewReader("box 1,1 2,2"), &out); err == nil {
		t.Fatal("--at image without an image must fail")
	}
}

func TestReadPenRoundTrip(t *testing.T) {
	src := `#e03131 w3 f#ffd8a8 M10 10 L50 10 L50 40 Z
box 5,60 100,40 #2f9e44 f#d3f9d8 r0
ellipse 60,120 30,20 h#a5d8ff o40
arrow 0,150 80,170 #e03131
text 20,190 "Hello" 24 #1971c2
`
	shapes, err := ParsePen(src)
	if err != nil {
		t.Fatal(err)
	}
	d := emptyDoc()
	d.addShapes(shapes, [2]float64{0, 0})
	scene, _ := json.Marshal(map[string]any{"elements": d.elements})
	got, err := ReadPen(scene)
	if err != nil {
		t.Fatal(err)
	}
	again, err := ParsePen(got)
	if err != nil {
		t.Fatalf("read-back is not valid pen: %v\n%s", err, got)
	}
	if len(again) != len(shapes) {
		t.Fatalf("%d shapes back, want %d:\n%s", len(again), len(shapes), got)
	}
	for i := range shapes {
		a, b := shapes[i], again[i]
		if a.kind != b.kind || a.color != b.color || a.fill != b.fill || a.hatch != b.hatch || a.opacity != b.opacity {
			t.Errorf("shape %d: %+v became %+v", i, a, b)
		}
	}
	// Coordinates come back relative to the top-left of the content (here 10 px higher: the first stroke starts at y=10).
	if !strings.Contains(got, `text 20,180 "Hello" 24 #1971c2`) || !strings.Contains(got, "ellipse 60,110 30,20 h#a5d8ff o40") {
		t.Errorf("unexpected read-back:\n%s", got)
	}
}
