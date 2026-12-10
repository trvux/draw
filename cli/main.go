// Command draw puts box-and-arrow diagrams into a draw server from a few lines of text.
package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func main() {
	if err := run(os.Args[1:], os.Stdin, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "draw:", err)
		os.Exit(1)
	}
}

type client struct{ base, token string }

func list(out io.Writer, entries []entry) {
	for _, e := range entries {
		if e.Children == nil {
			fmt.Fprintln(out, e.Path)
		} else {
			list(out, *e.Children)
		}
	}
}

func run(args []string, in io.Reader, out io.Writer) error {
	force := false
	opt := map[string]string{"--format": "png"}
	var rest []string
	for i := 0; i < len(args); i++ {
		switch a := args[i]; a {
		case "--force":
			force = true
		case "--check", "--pen":
			opt[a] = "1"
		case "--format", "-o", "--at", "--width", "--step", "--base", "--tween", "--ease", "--fps":
			if i+1 == len(args) {
				return fmt.Errorf("%s needs a value", a)
			}
			i++
			opt[a] = args[i]
		default:
			rest = append(rest, a)
		}
	}
	command, path := "", ""
	if len(rest) > 0 {
		command = rest[0]
	}
	if len(rest) > 1 {
		path = rest[1]
	}
	query := "/api/file?path=" + url.QueryEscape(path)

	switch {
	case command == "login" && len(rest) == 1:
		return login(in, out)

	case command == "put" && len(rest) == 2:
		source, err := io.ReadAll(in)
		if err != nil {
			return err
		}
		graph, err := Parse(string(source))
		if err != nil {
			return err
		}
		if len(graph.Nodes) == 0 {
			return errors.New("nothing to draw: send the diagram on stdin")
		}
		c, err := newClient()
		if err != nil {
			return err
		}
		if err := c.save(query, Scene(graph), force); err != nil {
			var failed apiError
			if errors.As(err, &failed) && failed.status == http.StatusConflict {
				return fmt.Errorf("%q already exists. Add --force to replace it", path)
			}
			return err
		}
		fmt.Fprintf(out, "%s/#%s\n", c.base, strings.ReplaceAll(url.QueryEscape(path), "+", "%20"))
		return nil

	case command == "down" && len(rest) == 2:
		return down(out, path, opt["--format"], opt["-o"])

	case command == "pen" && len(rest) == 2:
		source, err := io.ReadAll(in)
		if err != nil {
			return err
		}
		shapes, err := ParsePen(string(source))
		if err != nil {
			return err
		}
		if len(shapes) == 0 {
			return errors.New("nothing to draw: send pen lines on stdin")
		}
		return edit(out, path, opt["--at"], opt["--base"], func(d *doc, o [2]float64) (string, error) {
			if err := d.loadUses(shapes); err != nil {
				return "", err
			}
			d.addShapes(shapes, o)
			return fmt.Sprintf("%d drawn at %.0f,%.0f", len(shapes), o[0], o[1]), nil
		})

	case command == "img" && len(rest) == 3:
		return edit(out, path, opt["--at"], opt["--base"], func(d *doc, o [2]float64) (string, error) {
			w, h, err := d.addImage(rest[2], o, num(opt["--width"]))
			return fmt.Sprintf("image at %.0f,%.0f size %.0fx%.0f", o[0], o[1], w, h), err
		})

	case command == "video" && len(rest) >= 2:
		step := "0.8"
		if v := opt["--step"]; v != "" {
			step = v
		}
		c, err := newClient()
		if err != nil {
			return err
		}
		web.Timeout = 3 * time.Minute // encoding a video takes seconds, not milliseconds
		query := "/api/video?step=" + url.QueryEscape(step)
		for _, p := range rest[1:] {
			query += "&path=" + url.QueryEscape(p)
		}
		for _, k := range []string{"tween", "ease", "fps"} {
			if opt["--"+k] != "" {
				query += "&" + k + "=" + url.QueryEscape(opt["--"+k])
			}
		}
		data, err := c.call("GET", query, nil)
		if err != nil {
			return err
		}
		return saveTo(out, data, opt["-o"], filepath.Base(path)+".mp4")

	case command == "anim" && len(rest) == 1:
		script, err := io.ReadAll(in)
		if err != nil {
			return err
		}
		if strings.TrimSpace(string(script)) == "" {
			return errors.New("nothing to animate: send the anim script on stdin")
		}
		c, err := newClient()
		if err != nil {
			return err
		}
		web.Timeout = 5 * time.Minute // simulating and encoding take seconds
		if _, check := opt["--check"]; check {
			data, err := c.call("POST", "/api/anim?check=1", script)
			if err != nil {
				return err
			}
			_, err = out.Write(data)
			return err
		}
		data, err := c.call("POST", "/api/anim", script)
		if err != nil {
			return err
		}
		return saveTo(out, data, opt["-o"], "anim.mp4")

	case command == "rm" && len(rest) == 2:
		c, err := newClient()
		if err != nil {
			return err
		}
		// The server moves it to the trash (recoverable from the app), it does not erase it.
		if _, err := c.call("DELETE", "/api/entry?path="+url.QueryEscape(path), nil); err != nil {
			return err
		}
		fmt.Fprintf(out, "%s moved to the trash (restore it from the app's trash)\n", path)
		return nil
	case command == "get" && len(rest) <= 2:
		c, err := newClient()
		if err != nil {
			return err
		}
		if path == "" {
			data, err := c.call("GET", "/api/tree", nil)
			if err != nil {
				return err
			}
			var entries []entry
			if err := json.Unmarshal(data, &entries); err != nil {
				return err
			}
			list(out, entries)
			return nil
		}
		data, err := c.call("GET", query, nil)
		if err != nil {
			return err
		}
		if _, pen := opt["--pen"]; pen {
			text, err := ReadPen(data)
			if err != nil {
				return err
			}
			fmt.Fprint(out, text)
			return nil
		}
		graph, err := Read(data)
		if err != nil {
			return err
		}
		fmt.Fprint(out, Format(graph))
		return nil
	}
	fmt.Fprint(out, usage)
	if command == "" || command == "help" || command == "--help" {
		return nil
	}
	return errors.New("unknown command")
}

// login checks the token before saving it. It is read from stdin to stay out of shell history.
func login(in io.Reader, out io.Writer) error {
	fmt.Fprint(os.Stderr, "Paste your API token: ")
	var token string
	if _, err := fmt.Fscan(in, &token); err != nil {
		return errors.New("no token given")
	}
	os.Setenv("DRAW_TOKEN", token)
	c, err := newClient()
	if err != nil {
		return err
	}
	if _, err := c.call("GET", "/api/tree", nil); err != nil {
		return err
	}
	path, err := tokenFile()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	if err := os.WriteFile(path, []byte(token+"\n"), 0o600); err != nil {
		return err
	}
	fmt.Fprintln(out, "Saved to", path)
	return nil
}

// edit loads a drawing (or starts one), lets change add to it, saves it and reports what it did and the link.
func edit(out io.Writer, path, at, base string, change func(d *doc, origin [2]float64) (string, error)) error {
	c, err := newClient()
	if err != nil {
		return err
	}
	d, exists, err := c.load(path)
	if err != nil {
		return err
	}
	if base != "" && !exists {
		// A new drawing starts as a copy of another one: scenes share a background without resending it.
		if d, _, err = c.load(base); err != nil {
			return err
		}
	}
	o, err := d.origin(at)
	if err != nil {
		return err
	}
	report, err := change(d, o)
	if err != nil {
		return err
	}
	if err := c.store(path, d, exists); err != nil {
		return err
	}
	fmt.Fprintf(out, "%s\n%s/#%s\n", report, c.base, strings.ReplaceAll(url.QueryEscape(path), "+", "%20"))
	return nil
}

// loadUses fetches the drawings that "use" lines refer to.
func (d *doc) loadUses(shapes []shape) error {
	c, err := newClient()
	if err != nil {
		return err
	}
	d.lib = map[string]*doc{}
	for _, s := range shapes {
		if s.kind != "use" || d.lib[s.text] != nil {
			continue
		}
		src, exists, err := c.load(s.text)
		if err != nil {
			return err
		}
		if !exists {
			return fmt.Errorf("use %s: no such drawing", s.text)
		}
		d.lib[s.text] = src
	}
	return nil
}

// down saves a drawing as an image (rendered by the server so it looks like the web) or as the raw file.
func down(out io.Writer, path, format, output string) error {
	endpoint, ext := "/api/render?format="+url.QueryEscape(format)+"&path="+url.QueryEscape(path), format
	switch format {
	case "png", "svg":
	case "excalidraw":
		endpoint = "/api/file?path=" + url.QueryEscape(path)
	default:
		return fmt.Errorf("unknown format %q: use png, svg or excalidraw", format)
	}
	c, err := newClient()
	if err != nil {
		return err
	}
	data, err := c.call("GET", endpoint, nil)
	if err != nil {
		return err
	}
	return saveTo(out, data, output, filepath.Base(path)+"."+ext)
}

// saveTo writes data to the file named by -o (or the default name) and prints where; "-" prints the data itself.
func saveTo(out io.Writer, data []byte, output, fallback string) error {
	if output == "-" {
		_, err := out.Write(data)
		return err
	}
	if output == "" {
		output = fallback
	}
	if err := os.WriteFile(output, data, 0o644); err != nil {
		return err
	}
	abs, err := filepath.Abs(output)
	fmt.Fprintln(out, abs)
	return err
}
