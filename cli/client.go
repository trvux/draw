package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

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
