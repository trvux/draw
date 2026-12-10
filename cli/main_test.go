package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestPut(t *testing.T) {
	var calls []string
	exists := false
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		creating := r.URL.Query().Has("new")
		calls = append(calls, r.Method)
		if creating && exists {
			w.WriteHeader(http.StatusConflict)
		} else if !creating && !exists {
			w.WriteHeader(http.StatusNotFound)
		}
		io.WriteString(w, "{}")
	}))
	defer server.Close()
	t.Setenv("DRAW_URL", server.URL)
	t.Setenv("DRAW_TOKEN", "x")
	put := func(src string, args ...string) (string, error) {
		calls = nil
		var out strings.Builder
		err := run(append([]string{"put", "dự án/a b"}, args...), strings.NewReader(src), &out)
		return out.String(), err
	}

	out, err := put("a -> b")
	if len(calls) != 1 {
		t.Fatalf("a new drawing takes one request: %v", calls)
	}
	if want := server.URL + "/#d%E1%BB%B1%20%C3%A1n%2Fa%20b\n"; err != nil || out != want {
		t.Fatalf("%q %v", out, err)
	}
	if _, err := put("a ->"); err == nil || len(calls) != 0 {
		t.Fatalf("a bad diagram must not reach the server: %v %v", err, calls)
	}
	if _, err := put("a -> b", "--force"); err != nil || len(calls) != 2 {
		t.Fatalf("--force on a missing drawing creates it: %v %v", err, calls)
	}
	exists = true
	if _, err := put("a -> b"); err == nil || len(calls) != 1 {
		t.Fatalf("must not overwrite: %v %v", err, calls)
	}
	if _, err := put("a -> b", "--force"); err != nil || len(calls) != 1 {
		t.Fatalf("--force: %v %v", err, calls)
	}
}

func TestDown(t *testing.T) {
	var asked string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		asked = r.URL.Path + "?" + r.URL.RawQuery
		io.WriteString(w, "BYTES")
	}))
	defer server.Close()
	t.Setenv("DRAW_URL", server.URL)
	t.Setenv("DRAW_TOKEN", "x")
	dir := t.TempDir()
	t.Chdir(dir)

	var out strings.Builder
	if err := run([]string{"down", "dự án/a"}, strings.NewReader(""), &out); err != nil {
		t.Fatal(err)
	}
	if want := "/api/render?format=png&path=d%E1%BB%B1+%C3%A1n%2Fa"; asked != want {
		t.Fatalf("asked %q", asked)
	}
	if got, err := os.ReadFile("a.png"); err != nil || string(got) != "BYTES" {
		t.Fatalf("file %q %v", got, err)
	}
	if !strings.HasSuffix(strings.TrimSpace(out.String()), "a.png") {
		t.Fatalf("it should print the saved path: %q", out.String())
	}

	out.Reset()
	if err := run([]string{"down", "a", "--format", "excalidraw", "-o", "-"}, strings.NewReader(""), &out); err != nil {
		t.Fatal(err)
	}
	if asked != "/api/file?path=a" || out.String() != "BYTES" {
		t.Fatalf("raw file to stdout: %q %q", asked, out.String())
	}
	if err := run([]string{"down", "a", "--format", "gif"}, strings.NewReader(""), &out); err == nil {
		t.Fatal("an unknown format must fail")
	}
}

func TestAnim(t *testing.T) {
	var asked, body string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		data, _ := io.ReadAll(r.Body)
		asked, body = r.Method+" "+r.URL.RequestURI(), string(data)
		io.WriteString(w, "MP4")
	}))
	defer server.Close()
	t.Setenv("DRAW_URL", server.URL)
	t.Setenv("DRAW_TOKEN", "x")
	t.Chdir(t.TempDir())

	script := "time 2\nlayer a = x/y\n"
	var out strings.Builder
	if err := run([]string{"anim", "-o", "a.mp4"}, strings.NewReader(script), &out); err != nil {
		t.Fatal(err)
	}
	if asked != "POST /api/anim" || body != script {
		t.Fatalf("asked %q body %q", asked, body)
	}
	if got, err := os.ReadFile("a.mp4"); err != nil || string(got) != "MP4" {
		t.Fatalf("file %q %v", got, err)
	}
	out.Reset()
	if err := run([]string{"anim", "--check"}, strings.NewReader(script), &out); err != nil || asked != "POST /api/anim?check=1" || out.String() != "MP4" {
		t.Fatalf("check: %q %q %v", asked, out.String(), err)
	}
	if err := run([]string{"anim"}, strings.NewReader("  \n"), &out); err == nil {
		t.Fatal("an empty script must fail before any request")
	}
}

func TestVideo(t *testing.T) {
	var asked string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		asked = r.URL.Path + "?" + r.URL.RawQuery
		io.WriteString(w, "MP4")
	}))
	defer server.Close()
	t.Setenv("DRAW_URL", server.URL)
	t.Setenv("DRAW_TOKEN", "x")
	t.Chdir(t.TempDir())

	var out strings.Builder
	if err := run([]string{"video", "sys/design", "--step", "1.5"}, strings.NewReader(""), &out); err != nil {
		t.Fatal(err)
	}
	if asked != "/api/video?step=1.5&path=sys%2Fdesign" {
		t.Fatalf("asked %q", asked)
	}
	if got, err := os.ReadFile("design.mp4"); err != nil || string(got) != "MP4" {
		t.Fatalf("file %q %v", got, err)
	}
	if err := run([]string{"video", "story/a", "story/b", "-o", "s.mp4"}, strings.NewReader(""), &out); err != nil {
		t.Fatal(err)
	}
	if asked != "/api/video?step=0.8&path=story%2Fa&path=story%2Fb" {
		t.Fatalf("scenes: %q", asked)
	}
}

func TestRm(t *testing.T) {
	var asked string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		asked = r.Method + " " + r.URL.RequestURI()
		io.WriteString(w, "{}")
	}))
	defer server.Close()
	t.Setenv("DRAW_URL", server.URL)
	t.Setenv("DRAW_TOKEN", "x")
	var out strings.Builder
	if err := run([]string{"rm", "_selftest/ball"}, strings.NewReader(""), &out); err != nil {
		t.Fatal(err)
	}
	if asked != "DELETE /api/entry?path=_selftest%2Fball" || !strings.Contains(out.String(), "trash") {
		t.Fatalf("asked %q, said %q", asked, out.String())
	}
	if err := run([]string{"rm"}, strings.NewReader(""), &out); err == nil {
		t.Fatal("rm without a path must fail")
	}
}
