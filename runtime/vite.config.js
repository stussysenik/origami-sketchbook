import { defineConfig } from 'vite';
import { resolve, extname, join, relative, sep } from 'node:path';
import { promises as fs, existsSync, statSync } from 'node:fs';

const PORT = Number(process.env.ORIGAMI_SKETCHBOOK_PORT ?? 5173);
const here = import.meta.dirname;
const projectRoot = resolve(here, '..');
const prototypesDir = resolve(projectRoot, 'prototypes');

const MIME = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

function sketchbookPlugin() {
  return {
    name: 'sketchbook-prototypes',
    configureServer(server) {
      // List endpoint: /__sketchbook_list → { sketches: [{name, goal, ...}] }
      server.middlewares.use('/__sketchbook_list', async (req, res, next) => {
        if (req.method !== 'GET') return next();
        try {
          let entries = [];
          if (existsSync(prototypesDir)) {
            entries = await fs.readdir(prototypesDir, { withFileTypes: true });
          }
          const sketches = [];
          for (const e of entries) {
            if (!e.isDirectory()) continue;
            const jsonPath = resolve(prototypesDir, e.name, 'sketch.json');
            if (!existsSync(jsonPath)) continue;
            try {
              const raw = await fs.readFile(jsonPath, 'utf8');
              const data = JSON.parse(raw);
              sketches.push({
                name: data.name ?? e.name,
                goal: data.goal ?? '',
                lastTouchedAt: new Date(statSync(jsonPath).mtimeMs).toISOString(),
                patchCount: Array.isArray(data.patches) ? data.patches.length : 0,
                layerCount: Array.isArray(data.layers) ? data.layers.length : 0,
              });
            } catch (err) {
              server.config.logger.warn(
                `[sketchbook] failed to read ${jsonPath}: ${err.message}`,
              );
            }
          }
          sketches.sort((a, b) => b.lastTouchedAt.localeCompare(a.lastTouchedAt));
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ sketches }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err.message }));
        }
      });

      // Static serve /prototypes/<name>/** from projectRoot/prototypes/<name>/**
      server.middlewares.use('/prototypes', async (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const urlPath = decodeURIComponent((req.url ?? '').split('?')[0]);
        // Drop leading slash so join resolves correctly.
        const safePath = urlPath.replace(/^\/+/, '');
        const absPath = resolve(prototypesDir, safePath);
        // Path traversal guard: the resolved absolute path must stay inside prototypesDir.
        const rel = relative(prototypesDir, absPath);
        if (rel.startsWith('..' + sep) || rel === '..') {
          res.statusCode = 403;
          res.end('forbidden');
          return;
        }
        if (!existsSync(absPath)) {
          res.statusCode = 404;
          res.end('not found');
          return;
        }
        const st = statSync(absPath);
        if (!st.isFile()) {
          res.statusCode = 404;
          res.end('not a file');
          return;
        }
        const ext = extname(absPath);
        const mime = MIME[ext] ?? 'application/octet-stream';
        try {
          const body = await fs.readFile(absPath);
          res.setHeader('Content-Type', mime);
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('ETag', `"${st.mtimeMs}-${st.size}"`);
          res.end(body);
        } catch (err) {
          res.statusCode = 500;
          res.end(err.message);
        }
      });
    },
  };
}

export default defineConfig({
  root: here,
  publicDir: false,
  server: {
    host: '127.0.0.1',
    port: PORT,
    strictPort: true,
    fs: {
      // Allow Vite's own transform pipeline to reach files under the project root
      // (not strictly required given our middleware, but cheap to allow).
      allow: [projectRoot],
    },
  },
  preview: {
    host: '127.0.0.1',
    port: PORT,
  },
  plugins: [sketchbookPlugin()],
  clearScreen: false,
});
