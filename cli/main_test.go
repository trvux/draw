package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPut(t *testing.T) {
	var calls []string
	exists := false
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls = append(calls, r.Method)
		if r.Method == "POST" && exists {
			w.WriteHeader(http.StatusConflict)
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
	if want := server.URL + "/#d%E1%BB%B1%20%C3%A1n%2Fa%20b\n"; err != nil || out != want {
		t.Fatalf("%q %v", out, err)
	}
	if _, err := put("a ->"); err == nil || len(calls) != 0 {
		t.Fatalf("a bad diagram must not reach the server: %v %v", err, calls)
	}
	exists = true
	if _, err := put("a -> b"); err == nil || len(calls) != 1 {
		t.Fatalf("must not overwrite: %v %v", err, calls)
	}
	if _, err := put("a -> b", "--force"); err != nil || len(calls) != 2 {
		t.Fatalf("--force: %v %v", err, calls)
	}
}
