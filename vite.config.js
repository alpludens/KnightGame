import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TUNING_CONFIG_PATH = path.resolve(__dirname, 'src/config/tuning.json');

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function toolboxPersistencePlugin() {
  let lastSelfWriteMs = 0;

  return {
    name: 'dev-toolbox-tuning-persistence',
    apply: 'serve',
    handleHotUpdate(ctx) {
      if (
        path.resolve(ctx.file) === TUNING_CONFIG_PATH &&
        Date.now() - lastSelfWriteMs < 2000
      ) {
        for (const mod of ctx.modules) {
          ctx.server.moduleGraph.invalidateModule(mod);
        }
        return [];
      }
      return undefined;
    },
    configureServer(server) {
      server.middlewares.use('/__toolbox/save', async (req, res, next) => {
        if (req.method !== 'POST') return next();
        try {
          const payload = await readJsonBody(req);
          const nextDefaults = payload?.defaults;
          if (!nextDefaults || typeof nextDefaults !== 'object' || Array.isArray(nextDefaults)) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Missing defaults object' }));
            return;
          }

          let current = {};
          try {
            current = JSON.parse(fs.readFileSync(TUNING_CONFIG_PATH, 'utf8'));
          } catch {
            current = {};
          }

          const merged = { ...current };
          for (const [key, val] of Object.entries(nextDefaults)) {
            if (key in current) {
              const expectedType = typeof current[key];
              if (typeof val === expectedType) {
                merged[key] = val;
              }
            } else if (
              typeof val === 'number' ||
              typeof val === 'boolean' ||
              typeof val === 'string'
            ) {
              merged[key] = val;
            }
          }

          const formatted = `${JSON.stringify(merged, null, 2)}\n`;
          const tmpPath = `${TUNING_CONFIG_PATH}.tmp`;
          lastSelfWriteMs = Date.now();
          fs.writeFileSync(tmpPath, formatted, 'utf8');
          fs.renameSync(tmpPath, TUNING_CONFIG_PATH);

          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, target: 'src/config/tuning.json' }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [toolboxPersistencePlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false
  }
});
