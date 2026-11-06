import { Viewer } from "./viewer.js";
import { MOVE_NAMES } from "./character/animations.js";
import { OPTIONS, RANGES, DEFAULT_RECIPE, normalizeRecipe } from "../shared/recipe.js";
import { parseDescription, randomRecipe, recipeFromImageColours } from "./demo/parser.js";

const $ = (s) => document.querySelector(s);
const viewer = new Viewer($("#view"));
const state = { recipe: null, claude: false, hd: false, photo: null, lastSource: null };

const EXAMPLES = [
  "A short grumpy robot chef with a big moustache and a red apron",
  "A cheerful purple cat wizard with a staff",
  "A tall knight in golden armour with a blue cape",
  "A sleepy panda in a green hoodie and headphones",
  "A pirate girl with curly ginger hair and boots",
  "A tiny cute alien with big eyes and a backpack",
];

/* ------------------------------------------------------------ status line */
let statusTimer;
function status(msg, kind = "busy") {
  const el = $("#status");
  clearTimeout(statusTimer);
  if (!msg) { el.hidden = true; return; }
  el.textContent = msg;
  el.className = "status" + (kind === "error" ? " error" : "");
  el.hidden = false;
  if (kind === "error") statusTimer = setTimeout(() => (el.hidden = true), 5000);
}

async function api(path, body) {
  const res = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

/* ------------------------------------------------------------ applying a recipe */
function show(recipe, { pop = true } = {}) {
  state.recipe = normalizeRecipe(recipe);
  viewer.setRecipe(state.recipe, { pop });
  $("#charName").textContent = state.recipe.name;
  $("#charTag").textContent = state.recipe.tagline;
  renderMoves();
  renderTweaks();
  $("#viewSwitch").hidden = true;
}

function renderMoves() {
  $("#moves").innerHTML = MOVE_NAMES.map((m) => `<button data-move="${m}" class="${m === viewer.currentMove ? "active" : ""}">${m}</button>`).join("");
}
$("#moves").addEventListener("click", (e) => {
  const b = e.target.closest("[data-move]");
  if (!b) return;
  viewer.play(b.dataset.move);
  renderMoves();
});

/* ------------------------------------------------------------ describe */
$("#examples").innerHTML = EXAMPLES.map((x) => `<button class="chip" type="button">${x}</button>`).join("");
$("#examples").addEventListener("click", (e) => {
  const c = e.target.closest(".chip");
  if (c) { $("#prompt").value = c.textContent; create(); }
});

async function create() {
  const prompt = $("#prompt").value.trim();
  if (!prompt) { $("#prompt").focus(); return; }
  state.lastSource = { prompt };
  if (!state.claude) { show(parseDescription(prompt)); return; }
  busy(true, "Designing your character…");
  try {
    const { recipe } = await api("/api/character", { prompt });
    show(recipe);
    status(null);
  } catch (err) {
    status(err.message, "error");
  } finally {
    busy(false);
  }
}
$("#btnCreate").addEventListener("click", create);
$("#prompt").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) create(); });
$("#btnRandom").addEventListener("click", () => { state.lastSource = null; show(randomRecipe()); });

/* ------------------------------------------------------------ photo */
const fileInput = $("#file"), drop = $("#drop");
fileInput.addEventListener("change", () => fileInput.files[0] && loadPhoto(fileInput.files[0]));
["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) loadPhoto(f); });

// Shrink the photo before sending it: faster uploads, and well under Claude's image limits.
async function loadPhoto(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { status("Please use a PNG, JPEG or WebP image.", "error"); return; }
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = URL.createObjectURL(file);
  });
  const max = 1024, k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  state.photo = { dataUrl: c.toDataURL("image/jpeg", 0.88), img };
  $("#photoPreview").src = state.photo.dataUrl;
  $("#photoPreview").hidden = false;
  $("#dropText").hidden = true;
  $("#btnPhoto").disabled = false;
}

$("#btnPhoto").addEventListener("click", async () => {
  if (!state.photo) return;
  const note = $("#photoNote").value.trim();
  state.lastSource = { image: state.photo.dataUrl, prompt: note };
  if (!state.claude) {
    const r = await recipeFromImageColours(state.photo.img);
    show(note ? parseDescription(note, r) : r);
    return;
  }
  busy(true, "Studying your photo…");
  try {
    const { recipe } = await api("/api/character", { image: state.photo.dataUrl, prompt: note });
    show(recipe);
    status(null);
  } catch (err) {
    status(err.message, "error");
  } finally {
    busy(false);
  }
});

/* ------------------------------------------------------------ refine */
$("#refineForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const change = $("#refine").value.trim();
  if (!change || !state.recipe) return;
  if (!state.claude) {
    show(parseDescription(change, state.recipe), { pop: false });
    $("#refine").value = "";
    return;
  }
  busy(true, "Applying your change…");
  try {
    const { recipe } = await api("/api/character", { prompt: change, base: state.recipe });
    show(recipe, { pop: false });
    $("#refine").value = "";
    status(null);
  } catch (err) {
    status(err.message, "error");
  } finally {
    busy(false);
  }
});

function busy(on, msg) {
  document.querySelectorAll("#btnCreate, #btnPhoto, #refineForm button, #btnRandom").forEach((b) => (b.disabled = on || (b.id === "btnPhoto" && !state.photo)));
  if (on) status(msg);
}

/* ------------------------------------------------------------ tabs */
document.querySelector(".tabs").addEventListener("click", (e) => {
  const t = e.target.closest(".tab");
  if (!t) return;
  document.querySelectorAll(".tab").forEach((x) => { x.classList.toggle("active", x === t); x.setAttribute("aria-selected", x === t); });
  document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("active", p.id === "pane-" + t.dataset.tab));
});

/* ------------------------------------------------------------ tweak panel */
const LABELS = {
  height: "Height", build: "Build", headSize: "Head", legLength: "Legs", armLength: "Arms", eyeSize: "Eyes", headwearSize: "Hat size",
  skinColor: "Skin / body", topColor: "Top", accentColor: "Accent", bottomColor: "Bottom", hairColor: "Hair", eyeColor: "Eyes",
  headwearColor: "Hat", shoeColor: "Shoes", accessoryColor: "Accessories",
};
const GROUPS = [
  ["Body", ["bodyType", "material", "height", "build", "headSize", "legLength", "armLength"]],
  ["Face", ["headShape", "eyeStyle", "eyeSize", "mouth", "nose", "ears", "hair", "facialHair"]],
  ["Outfit", ["top", "bottom", "shoes", "headwear", "headwearSize"]],
  ["Colours", ["skinColor", "hairColor", "eyeColor", "topColor", "accentColor", "bottomColor", "shoeColor", "headwearColor", "accessoryColor"]],
];
const nice = (s) => s.replace(/_/g, " ");

function renderTweaks() {
  const r = state.recipe;
  let html = "";
  for (const [title, keys] of GROUPS) {
    html += `<div class="tw-group"><h3>${title}</h3>`;
    for (const k of keys) {
      const label = LABELS[k] || nice(k.replace(/([A-Z])/g, " $1")).replace(/^./, (c) => c.toUpperCase());
      if (k in RANGES) {
        const [lo, hi] = RANGES[k];
        html += `<label class="tw"><span>${label}</span><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="0.01" value="${r[k]}"><span class="val">${r[k].toFixed(2)}</span></label>`;
      } else if (k.endsWith("Color")) {
        html += `<label class="tw"><span>${label}</span><span></span><input type="color" data-k="${k}" value="${r[k]}"></label>`;
      } else {
        html += `<label class="tw"><span>${label}</span><select data-k="${k}">${OPTIONS[k].map((o) => `<option value="${o}" ${o === r[k] ? "selected" : ""}>${nice(o)}</option>`).join("")}</select></label>`;
      }
    }
    html += `</div>`;
  }
  html += `<div class="tw-group"><h3>Accessories</h3><div class="acc-grid">${OPTIONS.accessory.map((a) => `<button type="button" class="chip ${r.accessories.includes(a) ? "on" : ""}" data-acc="${a}">${a}</button>`).join("")}</div></div>`;
  $("#tweaks").innerHTML = html;
}

let tweakFrame = 0;
$("#tweaks").addEventListener("input", (e) => {
  const k = e.target.dataset.k;
  if (!k) return;
  state.recipe[k] = e.target.type === "range" ? parseFloat(e.target.value) : e.target.value;
  if (e.target.type === "range") e.target.nextElementSibling.textContent = state.recipe[k].toFixed(2);
  cancelAnimationFrame(tweakFrame);
  tweakFrame = requestAnimationFrame(() => viewer.setRecipe(state.recipe, { pop: false }));
});
$("#tweaks").addEventListener("click", (e) => {
  const b = e.target.closest("[data-acc]");
  if (!b) return;
  const a = b.dataset.acc, list = state.recipe.accessories;
  state.recipe.accessories = list.includes(a) ? list.filter((x) => x !== a) : [...list, a].slice(-4);
  viewer.setRecipe(state.recipe, { pop: false });
  renderTweaks();
});

/* ------------------------------------------------------------ tools */
$("#btnSpin").addEventListener("click", function () {
  const on = this.getAttribute("aria-pressed") !== "true";
  this.setAttribute("aria-pressed", on);
  viewer.setAutoRotate(on);
});
$("#btnShot").addEventListener("click", () => viewer.screenshot(state.recipe?.name));
$("#btnGLB").addEventListener("click", () => viewer.exportGLB(state.recipe?.name));
$("#btnVideo").addEventListener("click", function () {
  this.classList.add("rec");
  this.disabled = true;
  status("Recording a 6 second turntable…");
  viewer.recordTurntable(state.recipe?.name, 6, (err) => {
    this.classList.remove("rec");
    this.disabled = false;
    status(err ? err.message : null, err ? "error" : undefined);
  });
});

/* ------------------------------------------------------------ HD mode */
$("#btnHD").addEventListener("click", async () => {
  if (!state.hd) {
    status("HD mode needs a MESHY_API_KEY on the server. See the README.", "error");
    return;
  }
  const src = state.lastSource?.image ? { image: state.lastSource.image } : { prompt: state.recipe?.hdPrompt || $("#prompt").value };
  const btn = $("#btnHD"), bar = $("#hdBar"), fill = bar.querySelector("i");
  btn.disabled = true;
  bar.hidden = false;
  fill.style.width = "2%";
  const say = (t) => ($("#hdText").textContent = t);
  try {
    let task = await api("/api/hd", src);
    let stageBase = 0, stageSpan = task.kind === "text" ? 50 : 100;
    say(task.kind === "text" ? "Step 1 of 2: sculpting the shape…" : "Building a textured model from your photo…");
    for (;;) {
      await new Promise((r) => setTimeout(r, 4000));
      const t = await api(`/api/hd/${task.kind}/${task.id}`);
      fill.style.width = `${Math.max(2, stageBase + (t.progress / 100) * stageSpan)}%`;
      if (t.status === "FAILED" || t.status === "CANCELED") throw new Error(t.error || "The HD generator could not make this model.");
      if (t.status !== "SUCCEEDED") continue;
      if (task.stage === "preview") {
        task = await api("/api/hd/refine", { previewId: task.id });
        stageBase = 50;
        say("Step 2 of 2: painting textures…");
        continue;
      }
      await viewer.loadHD(`/api/hd/${task.kind}/${task.id}/model.glb`);
      $("#viewSwitch").hidden = false;
      setView("hd");
      say("Done. Switch between the stylised and HD versions at the top right.");
      break;
    }
  } catch (err) {
    say(err.message);
  } finally {
    btn.disabled = false;
    setTimeout(() => (bar.hidden = true), 1500);
  }
});
function setView(v) {
  viewer.showHD(v === "hd");
  document.querySelectorAll("#viewSwitch button").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
  $("#moves").style.visibility = v === "hd" ? "hidden" : "";
}
$("#viewSwitch").addEventListener("click", (e) => { const b = e.target.closest("[data-view]"); if (b) setView(b.dataset.view); });

/* ------------------------------------------------------------ start */
(async () => {
  show({ ...DEFAULT_RECIPE, animation: "wave" });
  try {
    const s = await api("/api/status");
    state.claude = s.claude;
    state.hd = s.hd;
  } catch {
    /* static hosting: no server, stay in demo mode */
  }
  const mode = $("#mode");
  mode.textContent = state.claude ? "● Claude" : "● Demo mode";
  mode.classList.toggle("on", state.claude);
  mode.title = state.claude ? "Descriptions and photos are designed by Claude" : "No API key: using the built-in keyword parser. Add ANTHROPIC_API_KEY to .env for full power.";
  $("#hdBadge").textContent = state.hd ? "ready" : "needs key";
  $("#hdBadge").classList.toggle("on", state.hd);
})();
