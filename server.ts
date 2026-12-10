import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const envPort = Number(process.env.PORT);
const nginxPort = Number(process.env.NGINX_PORT || 8080);
const PORT =
  envPort && envPort !== nginxPort ? envPort : Number(process.env.DEFAULT_APP_PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '2mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Authoritative server-side time endpoint (prevents client clock spoofing)
  app.get('/api/server-time', (req, res) => {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    res.json({
      iso: new Date().toISOString(),
      istDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()),
      ip,
    });
  });

  // Server-side Gemini AI Insights proxy (mirrors supabase/functions/ai-insights)
  app.post('/api/ai-insights', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings -> Secrets to enable AI Insights.',
        });
        return;
      }

      const { query, mode = 'qa', hrContext } = req.body ?? {};
      if (!query || typeof query !== 'string') {
        res.status(400).json({ error: 'Query string is required.' });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction =
        mode === 'monthly_report'
          ? 'You are a Senior College HR Director in India. Write a concise, executive monthly HR report covering attendance compliance, late mark patterns by department, leave utilization, and payroll readiness in INR. Use structured Markdown headings and bullet points.'
          : 'You are the CollegeHR Pro Analytics Assistant for an Indian Senior College (Arts, Science & Commerce). Answer HR questions using the provided college HR snapshot accurately and concisely in clean Markdown.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `College HR Snapshot:\n${JSON.stringify(hrContext ?? {}, null, 2)}\n\nQuestion:\n${query}`,
        config: { systemInstruction },
      });

      res.json({ answer: response.text ?? 'No insights generated.' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI insights';
      res.status(500).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }

    // Start preparing Vite dev middleware immediately, while binding port 3000 without blocking.
    const viteReady = (async () => {
      const { createServer: createViteServer } = await import('vite');
      return createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
          watch: null,
        },
        appType: 'spa',
      });
    })();

    viteReady.catch((err) => {
      console.error('Failed to initialize Vite middleware:', err);
    });

    if (process.env.DISABLE_HMR === 'true') {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const vite = await viteReady;
          const transformed = await vite.transformRequest('/@vite/client');
          if (transformed?.code) {
            const patched = transformed.code
              .replace(/transport\.connect\([^\n;]*\);/g, '/* HMR WebSocket disabled */')
              .replace(/else throw new SendBeforeConnectError\([^\n;]*\);/g, 'else return;');
            res.setHeader('Content-Type', 'application/javascript');
            res.setHeader('Cache-Control', 'no-cache');
            res.send(patched);
            return;
          }
        } catch {
          // Fall through to default Vite middleware
        }
        next();
      });
    }

    app.use(async (req, res, next) => {
      try {
        const vite = await viteReady;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CollegeHR Pro server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
