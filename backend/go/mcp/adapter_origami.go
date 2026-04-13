package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type origamiAdapter struct {
	logger     *log.Logger
	tmpDir     string
	backupRoot string
	processes  []string
}

func NewOrigamiAdapter(logger *log.Logger) VisualToolAdapter {
	tmp := os.Getenv("ORIGAMI_TEMP_ROOT")
	if tmp == "" {
		tmp = os.Getenv("TMPDIR")
	}
	if tmp == "" {
		tmp = "/tmp"
	}
	home, _ := os.UserHomeDir()
	backupRoot := filepath.Join(home, "Library", "Caches", "origami-mcp", "backups")
	return &origamiAdapter{
		logger:     logger,
		tmpDir:     tmp,
		backupRoot: backupRoot,
		processes:  []string{"Origami Studio"},
	}
}

func (a *origamiAdapter) Name() string { return "origami" }

var dirNameRE = regexp.MustCompile(`^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}-(\d+)-[0-9A-F]+$`)

func (a *origamiAdapter) Discover(ctx context.Context) ([]Document, error) {
	pids, err := a.findOrigamiPIDs(ctx)
	if err != nil {
		return nil, fmt.Errorf("find origami pids: %w", err)
	}
	if len(pids) == 0 {
		return nil, nil
	}
	pidSet := map[int]struct{}{}
	for _, p := range pids {
		pidSet[p] = struct{}{}
	}

	entries, err := os.ReadDir(a.tmpDir)
	if err != nil {
		return nil, fmt.Errorf("read tmpdir %s: %w", a.tmpDir, err)
	}

	var docs []Document
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		name := e.Name()
		if strings.HasSuffix(name, ".diamond") {
			continue
		}
		m := dirNameRE.FindStringSubmatch(name)
		if m == nil {
			continue
		}
		pid, err := strconv.Atoi(m[1])
		if err != nil {
			continue
		}
		if _, ok := pidSet[pid]; !ok {
			continue
		}
		dirPath := filepath.Join(a.tmpDir, name)
		hasJS, err := dirHasJSFiles(dirPath)
		if err != nil || !hasJS {
			continue
		}
		bundlePath := a.findClosestDiamond(name, pid)
		docs = append(docs, Document{
			ID:        name,
			Path:      bundlePath,
			BundleDir: bundlePath,
			NodesDir:  dirPath,
		})
	}
	return docs, nil
}

func (a *origamiAdapter) findOrigamiPIDs(ctx context.Context) ([]int, error) {
	cmd := exec.CommandContext(ctx, "pgrep", "-x", a.processes[0])
	out, err := cmd.Output()
	if err != nil {
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) && exitErr.ExitCode() == 1 {
			return nil, nil
		}
		return nil, err
	}
	var pids []int
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		if line == "" {
			continue
		}
		p, err := strconv.Atoi(strings.TrimSpace(line))
		if err == nil {
			pids = append(pids, p)
		}
	}
	return pids, nil
}

func dirHasJSFiles(dir string) (bool, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return false, err
	}
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".js") {
			return true, nil
		}
	}
	return false, nil
}

func (a *origamiAdapter) findClosestDiamond(nodesDirName string, pid int) string {
	entries, err := os.ReadDir(a.tmpDir)
	if err != nil {
		return ""
	}
	pidTag := fmt.Sprintf("-%d-", pid)
	var best string
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		n := e.Name()
		if !strings.HasSuffix(n, ".diamond") {
			continue
		}
		if !strings.Contains(n, pidTag) {
			continue
		}
		best = filepath.Join(a.tmpDir, n)
	}
	return best
}

var (
	patchInputRE  = regexp.MustCompile(`new\s+PatchInput\s*\(\s*"([^"]+)"\s*,\s*types\.([A-Z0-9_]+)`)
	patchOutputRE = regexp.MustCompile(`new\s+PatchOutput\s*\(\s*"([^"]+)"\s*,\s*types\.([A-Z0-9_]+)`)
	firstCommentRE = regexp.MustCompile(`^//\s*(.+)$`)
)

func (a *origamiAdapter) ListNodes(ctx context.Context, doc Document) ([]CodeNode, error) {
	entries, err := os.ReadDir(doc.NodesDir)
	if err != nil {
		return nil, fmt.Errorf("read nodes dir: %w", err)
	}
	var nodes []CodeNode
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".js") {
			continue
		}
		full := filepath.Join(doc.NodesDir, e.Name())
		body, err := os.ReadFile(full)
		if err != nil {
			a.logger.Printf("warn: read %s: %v", full, err)
			continue
		}
		nodes = append(nodes, buildCodeNode(doc.ID, full, string(body)))
	}
	return nodes, nil
}

func buildCodeNode(docID, path, body string) CodeNode {
	node := CodeNode{
		ID:       path,
		DocID:    docID,
		Path:     path,
		Language: "javascript",
		Name:     filepath.Base(path),
	}
	for _, line := range strings.SplitN(body, "\n", 5) {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "//==") {
			continue
		}
		m := firstCommentRE.FindStringSubmatch(trimmed)
		if m != nil && !strings.Contains(m[1], "Welcome to scripting") {
			node.Name = strings.TrimSpace(m[1])
			break
		}
	}
	for _, m := range patchInputRE.FindAllStringSubmatch(body, -1) {
		node.IOSchemaIn = append(node.IOSchemaIn, IOPort{Name: m[1], Type: m[2]})
	}
	for _, m := range patchOutputRE.FindAllStringSubmatch(body, -1) {
		node.IOSchemaOu = append(node.IOSchemaOu, IOPort{Name: m[1], Type: m[2]})
	}
	return node
}

func (a *origamiAdapter) Read(ctx context.Context, node CodeNode) (string, error) {
	body, err := os.ReadFile(node.Path)
	if err != nil {
		return "", fmt.Errorf("read %s: %w", node.Path, err)
	}
	return string(body), nil
}

func (a *origamiAdapter) Write(ctx context.Context, node CodeNode, code string) (string, error) {
	if err := a.guardPath(node.Path); err != nil {
		return "", err
	}
	existing, err := os.ReadFile(node.Path)
	if err != nil {
		return "", fmt.Errorf("read existing: %w", err)
	}
	backupPath, err := a.writeBackup(node.DocID, node.Path, existing)
	if err != nil {
		return "", fmt.Errorf("backup: %w", err)
	}
	if err := atomicWrite(node.Path, []byte(code)); err != nil {
		return backupPath, fmt.Errorf("atomic write: %w", err)
	}
	if err := waitForMtimeStable(node.Path, 200*time.Millisecond); err != nil {
		a.logger.Printf("warn: mtime did not stabilize for %s: %v", node.Path, err)
	}
	return backupPath, nil
}

func (a *origamiAdapter) guardPath(path string) error {
	st, err := os.Stat(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return errors.New("path does not exist; refusing to create new files")
		}
		return err
	}
	if st.IsDir() {
		return errors.New("path is a directory")
	}
	if !strings.HasSuffix(path, ".js") {
		return errors.New("only .js files are writable")
	}
	parent := filepath.Dir(path)
	parentName := filepath.Base(parent)
	if dirNameRE.FindStringSubmatch(parentName) == nil {
		return errors.New("path is not inside an Origami sibling-UUID directory; refusing to write")
	}
	pids, err := a.findOrigamiPIDs(context.Background())
	if err != nil {
		return fmt.Errorf("verify origami running: %w", err)
	}
	if len(pids) == 0 {
		return errors.New("no Origami Studio process found; refusing to write into a stale temp dir")
	}
	pidStr := dirNameRE.FindStringSubmatch(parentName)[1]
	pid, _ := strconv.Atoi(pidStr)
	for _, p := range pids {
		if p == pid {
			return nil
		}
	}
	return fmt.Errorf("path PID %d does not match any running Origami process", pid)
}

func (a *origamiAdapter) writeBackup(docID, originalPath string, content []byte) (string, error) {
	dir := filepath.Join(a.backupRoot, docID)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	base := filepath.Base(originalPath)
	stem := strings.TrimSuffix(base, ".js")
	ts := time.Now().UnixNano()
	backupPath := filepath.Join(dir, fmt.Sprintf("%s-%d.js", stem, ts))
	if err := os.WriteFile(backupPath, content, 0o600); err != nil {
		return "", err
	}
	return backupPath, nil
}

func atomicWrite(target string, data []byte) error {
	dir := filepath.Dir(target)
	suffix := make([]byte, 8)
	if _, err := rand.Read(suffix); err != nil {
		return err
	}
	tmp := filepath.Join(dir, fmt.Sprintf(".%s.tmp.%s", filepath.Base(target), hex.EncodeToString(suffix)))
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	if _, err := io.Copy(f, strings.NewReader(string(data))); err != nil {
		f.Close()
		os.Remove(tmp)
		return err
	}
	if err := f.Sync(); err != nil {
		f.Close()
		os.Remove(tmp)
		return err
	}
	if err := f.Close(); err != nil {
		os.Remove(tmp)
		return err
	}
	if err := os.Rename(tmp, target); err != nil {
		os.Remove(tmp)
		return err
	}
	return nil
}

func waitForMtimeStable(path string, within time.Duration) error {
	deadline := time.Now().Add(within)
	var prev time.Time
	for time.Now().Before(deadline) {
		st, err := os.Stat(path)
		if err != nil {
			return err
		}
		if !prev.IsZero() && st.ModTime().Equal(prev) {
			return nil
		}
		prev = st.ModTime()
		time.Sleep(20 * time.Millisecond)
	}
	return nil
}

func (a *origamiAdapter) Watch(ctx context.Context) (<-chan Event, error) {
	return nil, errors.New("watch not implemented in v0 (post-MVP)")
}
