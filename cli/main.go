// Command draw puts box-and-arrow diagrams into a draw server from a few lines of text.
package main

import (
	"bytes"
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

const usage = `draw put <folder/name> [--force]   draw the diagram read from stdin
draw get [folder/name]             print a diagram as text, or list drawings
draw down <folder/name> [-o file] [--format png|svg|excalidraw]
                                   save a drawing as an image or file (png by default; -o - prints it)
draw pen <folder/name> [--at x,y|image] [--base other]
                                   add pen strokes, text, boxes, arrows from stdin (see below)
draw img <folder/name> <file> [--at x,y|image] [--width N]
                                   put a PNG/JPEG/GIF on the canvas, then annotate it with pen --at image
draw video <folder/name>... [-o file] [--step seconds] [--tween N] [--ease smooth] [--fps N]
                                   mp4: one drawing revealed step by step, or several as scenes (0.8 s each);
                                   --tween N adds N moving frames between scenes of the same structure;
                                   --ease smooth curves the motion through the scenes (no stop at each), --fps 5-30
draw anim [-o file] [--check]      physics animation from a script on stdin: layers, bodies (mass, friction,
                                   bounce), ropes, camera; --check only prints where things end up (see below)
draw login                         save the API token read from stdin

  web "Web app" -> api -> db "Postgres" : SQL
  api -> auth : verify

pen lines (coordinates are relative to --at; default is free space right of the content):
  #e03131 w3 f#ffd8a8 M10 10 C20 0 40 0 50 10 Z   stroke: SVG path data; colour, width, fill (f#rrggbb) optional
  text 40,200 "Hello" 24 #1971c2           text x,y, size, colour
  box 10,10 200,80 f#d3f9d8                rectangle x,y,width,height (fill optional)
  use folder/name 40,60 r30                stamp another drawing at x,y, turned 30 degrees clockwise (r optional)
  arrow 10,10 120,60                       arrow from x,y to x,y
  ellipse 60,40 30,20 h#a5d8ff             ellipse centre x,y radii rx,ry; circle 60,40 25 too
  any line also takes: o40 (opacity), h#rrggbb (hatched fill), r0 (roughness 0-2: clean to sketchy)

anim script (one command per line, // comments; units: pixels, seconds, gravity in m/s2 with scale px per metre):
  size 1280,720   fps 30   hz 240   time 6   gravity 9.81   scale 100   background #0b1330
        (hz = physics steps per second: 60, 120, 240 or 480; fps must divide it. up to 300 bodies, 300 joints)
  layer sky = folder/sky [fit] [at x,y] [scale s] [parallax 0.5]    a drawing behind or in front, in this order
  body ball = folder/ball at 300,60 [circle] [density 1] [friction 0.5] [restitution 0.8] [vel 160,0] [rot 30]
        [scale s] [lock] [hold] [damping d] [attach hand=93,12]    a rigid body: at = its centre; hold keeps it fixed until "drop"
  pose ball dent = folder/ball2                                     another look for the same body
  point A = 225,250                                                 a fixed anchor
  ground 640 [friction f] [restitution r]      wall x,y,w,h [friction f] [restitution r]
  rope web = ball.hand A [len 230] [color #fff] [width 3]           also: pin (hinge) [motor rad/s] [force f], spring [stiffness k] [damping d]
  at 1.5 cut web   at 1.5 pose ball dent   at 1.5 kick ball 120,-300   at 2 rope web2 = ball.hand B
  repeat 30 as i ... end   seed 7   {expr} in any line: {i*0.1+3} {rand(0.2,0.9)} {pick(a,b,c)} {floor(i/10)} (+ - * / % pi sin cos min max abs)
  body plat = folder/p at 400,500 kinematic vel 90,0       a moving platform (not pushed by anything); at 2 move plat -90,0 [spin rad/s]
  at 3 drop ball (releases a held body)   at 1 spin axle -4.7 (new motor speed: gears, conveyor rollers, arms)
  camera follow ball [lag 0.2] [zoom 1]    camera at x,y [zoom 1]
`

func main() {
	if err := run(os.Args[1:], os.Stdin, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "draw:", err)
		os.Exit(1)
	}
}

type client struct{ base, token string }

func tokenFile() (string, error) {
	home, err := os.UserHomeDir()
	return filepath.Join(home, ".config", "draw", "token"), err
}

func newClient() (client, error) {
	c := client{base: strings.TrimRight(os.Getenv("DRAW_URL"), "/"), token: os.Getenv("DRAW_TOKEN")}
	if c.base == "" {
		c.base = "https://draw.phren.dev"
	}
	if c.token == "" {
		path, err := tokenFile()
		if err != nil {
			return c, err
		}
		saved, err := os.ReadFile(path)
		if err != nil {
			return c, errors.New("no token. Create one in draw (account menu → Connect apps), then run: draw login")
		}
		c.token = strings.TrimSpace(string(saved))
	}
	return c, nil
}

type apiError struct {
	status  int
	message string
}

func (e apiError) Error() string { return e.message }

var web = &http.Client{
	Timeout: 20 * time.Second,
	// A redirect would turn a write into a read and report success.
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
}

func (c client) call(method, path string, body []byte) ([]byte, error) {
	req, err := http.NewRequest(method, c.base+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Content-Type", "application/json")
	res, err := web.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	data, err := io.ReadAll(res.Body)
	if err != nil {
		return nil, err
	}
	if res.StatusCode != http.StatusOK {
		var reply struct{ Error string }
		json.Unmarshal(data, &reply)
		switch {
		case res.StatusCode == http.StatusUnauthorized:
			reply.Error = "the token was not accepted. Create a new one in draw, then run: draw login"
		case reply.Error == "":
			reply.Error = res.Status
		}
		return nil, apiError{res.StatusCode, reply.Error}
	}
	return data, nil
}

// save creates the drawing in one request. With force it replaces an existing one first.
func (c client) save(query string, scene []byte, force bool) error {
	if force {
		_, err := c.call("PUT", query, scene)
		var failed apiError
		if !errors.As(err, &failed) || failed.status != http.StatusNotFound {
			return err
		}
	}
	_, err := c.call("PUT", query+"&new", scene)
	return err
}

type entry struct {
	Path     string
	Children *[]entry
}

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
		case "--check":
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
