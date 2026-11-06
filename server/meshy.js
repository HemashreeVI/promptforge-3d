// HD mode: sends the description or photo to Meshy's text/image-to-3D API and
// polls until a realistic, textured .glb is ready.
// Docs: https://docs.meshy.ai
const BASE = "https://api.meshy.ai/openapi";

export const meshyEnabled = () => Boolean(process.env.MESHY_API_KEY);

const ENDPOINTS = {
  text: `${BASE}/v2/text-to-3d`,
  image: `${BASE}/v1/image-to-3d`,
};

async function call(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.MESHY_API_KEY}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.message || `Meshy returned ${res.status}`), { status: res.status === 401 ? 401 : 502 });
  return body;
}

// Text: Meshy makes an untextured "preview" mesh first, then a "refine" pass adds texture.
export async function startText(prompt) {
  const body = await call(ENDPOINTS.text, {
    method: "POST",
    body: JSON.stringify({ mode: "preview", prompt: prompt.slice(0, 600), art_style: "realistic", should_remesh: true }),
  });
  return { id: body.result, kind: "text", stage: "preview" };
}

export async function refineText(previewId) {
  const body = await call(ENDPOINTS.text, {
    method: "POST",
    body: JSON.stringify({ mode: "refine", preview_task_id: previewId, enable_pbr: true }),
  });
  return { id: body.result, kind: "text", stage: "refine" };
}

// Image: one task returns a textured model. Meshy accepts data URIs.
export async function startImage(dataUrl) {
  const body = await call(ENDPOINTS.image, {
    method: "POST",
    body: JSON.stringify({ image_url: dataUrl, enable_pbr: true, should_texture: true, should_remesh: true }),
  });
  return { id: body.result, kind: "image", stage: "final" };
}

export async function getTask(kind, id) {
  if (!ENDPOINTS[kind]) throw Object.assign(new Error("Unknown task kind"), { status: 400 });
  const t = await call(`${ENDPOINTS[kind]}/${encodeURIComponent(id)}`);
  return {
    id: t.id,
    status: t.status, // PENDING | IN_PROGRESS | SUCCEEDED | FAILED | CANCELED
    progress: t.progress ?? 0,
    glb: t.model_urls?.glb || null,
    thumbnail: t.thumbnail_url || null,
    error: t.task_error?.message || null,
  };
}
