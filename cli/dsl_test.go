package main

import (
	"reflect"
	"strings"
	"testing"
)

func TestParse(t *testing.T) {
	g, err := Parse("# note\nweb \"Web app\"->api -> db \"Postgres\" : SQL\napi -> db : SQL\nlone\n\"Quoted only\"\n")
	if err != nil {
		t.Fatal(err)
	}
	want := Graph{
		Nodes: []Node{{"web", "Web app"}, {"api", "api"}, {"db", "Postgres"}, {"lone", "lone"}, {"Quoted only", "Quoted only"}},
		Edges: []Edge{{"web", "api", ""}, {"api", "db", "SQL"}},
	}
	if !reflect.DeepEqual(g, want) {
		t.Fatalf("got %+v", g)
	}
}

func TestParseErrorsNameTheLine(t *testing.T) {
	for _, bad := range []string{"a -> ", "-> b", "a b", "a \"x", "a : label", "a <- b"} {
		_, err := Parse("ok\n" + bad)
		if err == nil || !strings.Contains(err.Error(), "line 2") {
			t.Errorf("%q: got %v", bad, err)
		}
	}
}

func TestFormatRoundTrip(t *testing.T) {
	src := "web \"Web app\" -> api : HTTPS\napi -> db \"Cơ sở\\ndữ liệu\"\ndb -> api\nlone\n"
	g, err := Parse(src)
	if err != nil {
		t.Fatal(err)
	}
	if got := Format(g); got != src {
		t.Fatalf("got:\n%s", got)
	}
}
