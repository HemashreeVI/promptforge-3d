// PromptForge 3D server: keeps API keys off the browser and serves the app.
// `npm run dev` runs Vite inside this server (hot reload); `npm start` serves the built app.
import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { claudeEnabled, designCharacter } from "./claude.js";
import { meshyEnabled, startText, refineText, startImage, getTask } from "./meshy.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const dev = process.argv.includes("--dev");
const port = Number(process.env.PORT) || 5173;

const app = express();
app.use(express.json({ limit: "12mb" }));

const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    let status = err.status || 500;
    let message = err.message || "Something went wrong";
    if (err instanceof Anthropic.AuthenticationError) message = "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY in .env.";
    else if (err instanceof Anthropic.RateLimitError) message = "Claude is rate limited right now. Wait a moment and try again.";
    else if (err instanceof Anthropic.APIConnectionError) { status = 502; message = "Could not reach the Claude API."; }
    if (status >= 500) console.error(err);
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
};

app.get("/api/status", (_req, res) => res.json({ claude: claudeEnabled(), hd: meshyEnabled() }));

// Description, photo or refinement -> recipe
app.post("/api/character", wrap(async (req, res) => {
  if (!claudeEnabled()) return res.status(503).json({ error: "No ANTHROPIC_API_KEY set; the app is in demo mode." });
  const { prompt = "", image = null, base = null } = req.body || {};
  if (!prompt.trim() && !image) return res.status(400).json({ error: "Describe the character or add a photo." });
  if (prompt.length > 2000) return res.status(400).json({ error: "Please keep the description under 2000 characters." });
  const recipe = await designCharacter({ prompt: prompt.trim(), image, base });
  res.json({ recipe });
}));

// HD mode (Meshy)
app.post("/api/hd", wrap(async (req, res) => {
  if (!meshyEnabled()) return res.status(503).json({ error: "HD mode needs MESHY_API_KEY in .env." });
  const { prompt, image } = req.body || {};
  if (image) return res.json(await startImage(image));
  if (prompt) return res.json(await startText(prompt));
  res.status(400).json({ error: "Send a prompt or an image." });
}));
app.post("/api/hd/refine", wrap(async (req, res) => res.json(await refineText(String(req.body?.previewId || "")))));
app.get("/api/hd/:kind/:id", wrap(async (req, res) => res.json(await getTask(req.params.kind, req.params.id))));
// Proxy the finished model so the browser can load it without CORS trouble.
app.get("/api/hd/:kind/:id/model.glb", wrap(async (req, res) => {
  const task = await getTask(req.params.kind, req.params.id);
  if (!task.glb) return res.status(404).json({ error: "Model not ready yet." });
  const r = await fetch(task.glb);
  if (!r.ok) return res.status(502).json({ error: "Could not download the model." });
  res.setHeader("Content-Type", "model/gltf-binary");
  res.send(Buffer.from(await r.arrayBuffer()));
}));

if (dev) {
  const { createServer } = await import("vite");
  const vite = await createServer({ root, server: { middlewareMode: true }, appType: "spa" });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(root, "dist")));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(root, "dist", "index.html")));
}

app.listen(port, () => {
  console.log(`PromptForge 3D on http://localhost:${port}`);
  console.log(`  Claude: ${claudeEnabled() ? "on" : "off (demo mode: keyword parser)"}   HD mode: ${meshyEnabled() ? "on" : "off"}`);
});
