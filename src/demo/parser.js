// Demo mode: a keyword parser that turns a description into a recipe without
// any API. It understands a lot less than Claude, but it means the app works
// for anyone straight away, including on a static host.
import { DEFAULT_RECIPE, OPTIONS, normalizeRecipe } from "../../shared/recipe.js";

const COLORS = {
  red: "#e63946", crimson: "#b5172e", maroon: "#7b1e2b", pink: "#ff8fab", magenta: "#d63384", rose: "#f28482",
  orange: "#f77f00", amber: "#ffb703", yellow: "#ffd60a", gold: "#e9c46a", golden: "#e9c46a",
  green: "#2a9d8f", lime: "#80ed99", emerald: "#06d6a0", olive: "#6b705c", mint: "#b8f2e6", forest: "#2d6a4f",
  blue: "#4361ee", navy: "#1d3557", sky: "#8ecae6", cyan: "#00b4d8", teal: "#118ab2", turquoise: "#48cae4",
  purple: "#7b2cbf", violet: "#9d4edd", lavender: "#cdb4db", indigo: "#3a0ca3",
  brown: "#7f5539", tan: "#d4a373", beige: "#e9d8a6", black: "#1b1b1e", white: "#f8f9fa", grey: "#8d99ae", gray: "#8d99ae",
  silver: "#c0c7d1", blonde: "#f1d18a", ginger: "#c8553d", rainbow: "#ff595e",
};
const SKIN_WORDS = { pale: "#ffe0bd", fair: "#f6d5b3", tan: "#d1a17a", brown: "#a0673f", dark: "#6b4226", green: "#7bc47f", blue: "#6ca0dc", purple: "#a78bfa", grey: "#9aa5b1", gray: "#9aa5b1", red: "#e76f51", orange: "#f4a261", yellow: "#f9d56e", pink: "#f9a8c4", white: "#f1f3f5", black: "#2b2d42", gold: "#e9c46a", silver: "#c0c7d1" };

// Words that switch a single option.
const KEYWORDS = [
  [/\brobot|android|cyborg|mech|droid\b/, { bodyType: "robot", material: "metal", ears: "antenna", eyeStyle: "visor", eyeColor: "#00e5ff", accentColor: "#00e5ff", hair: "none", nose: "none", skinColor: "#adb5bd", mouth: "neutral" }],
  [/\bcat|kitten|kitty\b/, { bodyType: "creature", ears: "cat", nose: "small", material: "fur", accessories: ["tail"], hair: "none" }],
  [/\bbunny|rabbit\b/, { bodyType: "creature", ears: "bunny", material: "fur", hair: "none", skinColor: "#f1f3f5" }],
  [/\bbear\b/, { bodyType: "creature", ears: "bear", nose: "snout", material: "fur", hair: "none", skinColor: "#8d5524", build: 1.4 }],
  [/\bpanda\b/, { bodyType: "creature", ears: "bear", nose: "snout", material: "fur", hair: "none", skinColor: "#f1f3f5", build: 1.4, eyeColor: "#1b1b1e" }],
  [/\bdog|puppy|wolf|fox\b/, { bodyType: "creature", ears: "pointy", nose: "snout", material: "fur", hair: "none", accessories: ["tail"], skinColor: "#c47e3a" }],
  [/\bbird|owl|penguin|duck|chicken\b/, { bodyType: "creature", nose: "beak", ears: "none", hair: "none", accessories: ["wings"] }],
  [/\bmonster|alien|goblin|ogre|troll\b/, { bodyType: "creature", eyeStyle: "cyclops", mouth: "fangs", ears: "pointy", skinColor: "#7bc47f", hair: "none" }],
  [/\belf|fairy\b/, { ears: "pointy" }],
  [/\bdemon|devil\b/, { headwear: "horns", headwearColor: "#2b2d42", accessories: ["tail"], skinColor: "#e76f51", mouth: "fangs" }],
  [/\bvampire|dracula\b/, { mouth: "fangs", skinColor: "#e9ecef", accessories: ["cape"], accessoryColor: "#7b1e2b", top: "suit", topColor: "#1b1b1e" }],
  [/\bangel\b/, { headwear: "halo", headwearColor: "#ffd60a", accessories: ["wings"], accessoryColor: "#f8f9fa", top: "robe", topColor: "#f8f9fa" }],
  [/\bstone|rock|golem\b/, { material: "stone", skinColor: "#8d99ae", build: 1.5 }],
  [/\bghost|spirit|glowing|neon\b/, { material: "glow" }],
  [/\bwizard|mage|sorcer/, { headwear: "wizard_hat", headwearColor: "#3a0ca3", top: "robe", topColor: "#3a0ca3", accentColor: "#ffd60a", accessories: ["staff"], facialHair: "beard", hairColor: "#dee2e6" }],
  [/\bwitch\b/, { headwear: "wizard_hat", headwearColor: "#1b1b1e", top: "dress", accessories: ["wand"] }],
  [/\bknight|warrior|soldier|paladin\b/, { top: "armor", headwear: "helmet", headwearColor: "#c0c7d1", accessories: ["sword", "shield"], shoes: "boots" }],
  [/\bking|queen|prince|princess|royal\b/, { headwear: "crown", headwearColor: "#e9c46a", accessories: ["cape"], accessoryColor: "#7b2cbf" }],
  [/\bchef|cook|baker\b/, { headwear: "chef_hat", headwearColor: "#f8f9fa", accessories: ["apron"], accessoryColor: "#f8f9fa" }],
  [/\bcowboy|cowgirl|sheriff|ranger\b/, { headwear: "cowboy_hat", headwearColor: "#7f5539", shoes: "boots", accessories: ["scarf"] }],
  [/\bpirate\b/, { accessories: ["eyepatch", "sword"], headwear: "headband", facialHair: "beard", shoes: "boots" }],
  [/\bsuperhero|hero\b/, { accessories: ["cape"], top: "tshirt" }],
  [/\bninja\b/, { headwear: "headband", top: "hoodie", topColor: "#1b1b1e", bottomColor: "#1b1b1e", accessories: ["sword"] }],
  [/\bastronaut|space\b/, { headwear: "helmet", headwearColor: "#f8f9fa", top: "hoodie", topColor: "#f8f9fa", bottomColor: "#f8f9fa", accessories: ["backpack"] }],
  [/\bbusiness|office|suit|ceo|lawyer|detective|spy\b/, { top: "suit", topColor: "#22223b", bottomColor: "#22223b", shoes: "boots", shoeColor: "#1b1b1e" }],
  [/\bgamer|dj|music|streamer\b/, { accessories: ["headphones"], top: "hoodie" }],
  [/\bstudent|hiker|traveller|traveler|explorer|adventurer\b/, { accessories: ["backpack"] }],
  [/\bscientist|nerd|professor|teacher|coder|programmer|developer\b/, { accessories: ["glasses"] }],
  [/\bcool|rockstar\b/, { accessories: ["sunglasses"] }],
  [/\bgentleman|butler|fancy\b/, { accessories: ["monocle", "bowtie"], headwear: "top_hat", top: "suit" }],
  [/\bdress|gown\b/, { top: "dress" }], [/\brobe\b/, { top: "robe" }], [/\bhoodie|sweatshirt\b/, { top: "hoodie" }],
  [/\btank top|vest\b/, { top: "tank" }], [/\barmou?r\b/, { top: "armor" }], [/\bt-?shirt|tee\b/, { top: "tshirt" }],
  [/\bshorts\b/, { bottom: "shorts" }], [/\bskirt\b/, { bottom: "skirt" }], [/\bjeans|trousers|pants\b/, { bottom: "pants" }],
  [/\bboots\b/, { shoes: "boots" }], [/\bsneakers|trainers\b/, { shoes: "sneakers" }], [/\bbarefoot\b/, { shoes: "none" }],
  [/\bcap\b/, { headwear: "cap" }], [/\btop hat\b/, { headwear: "top_hat" }], [/\bbeanie\b/, { headwear: "beanie" }], [/\bcrown\b/, { headwear: "crown", headwearColor: "#e9c46a" }],
  [/\bhorns?\b/, { headwear: "horns" }], [/\bhalo\b/, { headwear: "halo" }], [/\bhelmet\b/, { headwear: "helmet" }],
  [/\bbald\b/, { hair: "none" }], [/\blong hair\b/, { hair: "long" }], [/\bspiky\b/, { hair: "spiky" }], [/\bbun\b/, { hair: "bun" }],
  [/\bponytail\b/, { hair: "ponytail" }], [/\bmohawk|punk\b/, { hair: "mohawk" }], [/\bafro\b/, { hair: "afro" }], [/\bcurly\b/, { hair: "curly" }],
  [/\bmoustache|mustache\b/, { facialHair: "moustache" }], [/\bbeard|bearded\b/, { facialHair: "beard" }], [/\bgoatee\b/, { facialHair: "goatee" }],
  [/\bhappy|cheerful|friendly|joyful\b/, { mouth: "grin", eyeStyle: "happy", animation: "dance" }],
  [/\bgrumpy|angry|mad|evil|villain\b/, { mouth: "frown", eyeStyle: "angry" }],
  [/\bsleepy|tired|lazy\b/, { eyeStyle: "sleepy", mouth: "neutral" }],
  [/\bsurprised|shocked\b/, { mouth: "open" }],
  [/\bcute|kawaii|chibi|baby\b/, { headSize: 1.55, height: 0.8, eyeSize: 1.35, mouth: "smile" }],
  [/\btall|giant\b/, { height: 1.3, legLength: 1.2 }], [/\bshort|tiny|small|little\b/, { height: 0.75, headSize: 1.35 }],
  [/\bchunky|fat|big|strong|buff|muscular\b/, { build: 1.45 }], [/\bthin|skinny|slim\b/, { build: 0.72 }],
  [/\bbig head\b/, { headSize: 1.6 }], [/\bbig eyes\b/, { eyeSize: 1.45 }], [/\bbig nose\b/, { nose: "big" }],
  [/\bwings?\b/, { accessories: ["wings"] }], [/\btail\b/, { accessories: ["tail"] }], [/\bcape\b/, { accessories: ["cape"] }],
  [/\bglasses|spectacles\b/, { accessories: ["glasses"] }], [/\bsunglasses|shades\b/, { accessories: ["sunglasses"] }],
  [/\bscarf\b/, { accessories: ["scarf"] }], [/\bbow ?tie\b/, { accessories: ["bowtie"] }], [/\bnecklace\b/, { accessories: ["necklace"] }],
  [/\bsword\b/, { accessories: ["sword"] }], [/\bstaff\b/, { accessories: ["staff"] }], [/\bwand\b/, { accessories: ["wand"] }], [/\bshield\b/, { accessories: ["shield"] }],
  [/\bbackpack\b/, { accessories: ["backpack"] }], [/\bheadphones\b/, { accessories: ["headphones"] }], [/\bapron\b/, { accessories: ["apron"] }],
  [/\bwav(e|ing)\b/, { animation: "wave" }], [/\bdanc(e|ing|er)\b/, { animation: "dance" }], [/\bjump(ing|y)?\b/, { animation: "jump" }],
  [/\bwalk(ing)?\b/, { animation: "walk" }], [/\btalk(ing|ative)?|chatty\b/, { animation: "talk" }],
];

// Which recipe field a colour word right before a noun should paint.
const NOUN_FIELDS = [
  [/^(hair|afro|ponytail|mohawk|bun|beard|moustache|mustache)\b/, "hairColor"],
  [/^(hat|cap|beanie|crown|helmet|headband|horns|halo)\b/, "headwearColor"],
  [/^(shirt|t-shirt|tee|hoodie|suit|dress|robe|armou?r|jacket|top|sweater|coat)\b/, "topColor"],
  [/^(pants|jeans|trousers|shorts|skirt)\b/, "bottomColor"],
  [/^(shoes|boots|sneakers|trainers)\b/, "shoeColor"],
  [/^(eyes?|visor)\b/, "eyeColor"],
  [/^(skin|fur|body|panels?|scales)\b/, "skinColor"],
  [/^(cape|scarf|backpack|apron|wings|glasses|shield|necklace|bow ?tie|tail)\b/, "accessoryColor"],
];

export function parseDescription(text, base = null) {
  const s = " " + text.toLowerCase() + " ";
  const r = base ? { ...base, accessories: [...base.accessories] } : { ...DEFAULT_RECIPE, accessories: [] };
  for (const [re, patch] of KEYWORDS) {
    if (!re.test(s)) continue;
    for (const [k, v] of Object.entries(patch)) {
      if (k === "accessories") r.accessories = [...new Set([...r.accessories, ...v])];
      else r[k] = v;
    }
  }
  // "<colour> <noun>" pairs, e.g. "red apron", "blue hair", "green skin"
  const words = s.match(/[a-z-]+/g) || [];
  let colourSet = false;
  for (let i = 0; i < words.length - 1; i++) {
    const col = COLORS[words[i]];
    if (!col) continue;
    const hit = [words[i + 1], words[i + 2]].filter(Boolean).map((w) => NOUN_FIELDS.find(([re]) => re.test(w))).find(Boolean);
    if (!hit) continue;
    r[hit[1]] = hit[1] === "skinColor" && SKIN_WORDS[words[i]] ? SKIN_WORDS[words[i]] : col;
    colourSet = true;
  }
  // A lone colour word ("a purple dragon") paints the main colour.
  if (!colourSet) {
    const lone = words.find((w) => COLORS[w]);
    if (lone) {
      if (r.bodyType === "creature" || r.bodyType === "robot") r.skinColor = SKIN_WORDS[lone] || COLORS[lone];
      else r.topColor = COLORS[lone];
    }
  }
  if (r.bodyType === "robot") r.hair = "none";
  if (/\b(girl|woman|lady|she|her|queen|princess|witch)\b/.test(s) && !/\bbeard/.test(s)) r.facialHair = "none";
  if (/\b(girl|woman|lady|princess)\b/.test(s) && r.hair === "short") r.hair = "long";
  const named = text.match(/(?:named|called)\s+([A-Z][a-zA-Z]+)/);
  r.name = named ? named[1] : base?.name || makeName(r);
  r.tagline = text.trim().slice(0, 80) || r.tagline;
  r.hdPrompt = `A stylised 3D cartoon character: ${text.trim()}. Full body, A-pose, clean topology, vibrant colours.`;
  return normalizeRecipe(r);
}

function makeName(r) {
  const a = { robot: ["Bolt", "Gizmo", "Sprocket", "Chip", "Unit-7"], creature: ["Mochi", "Bramble", "Pip", "Nibbles", "Grub"], human: ["Remy", "Juno", "Kai", "Mira", "Ollie"] }[r.bodyType];
  return a[Math.floor(Math.random() * a.length)];
}

const rand = (a) => a[Math.floor(Math.random() * a.length)];
const randColor = () => "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0");

export function randomRecipe() {
  const bodyType = rand(["human", "human", "robot", "creature"]);
  const r = {
    ...DEFAULT_RECIPE,
    bodyType,
    height: 0.75 + Math.random() * 0.5, build: 0.75 + Math.random() * 0.7, headSize: 1 + Math.random() * 0.55,
    legLength: 0.8 + Math.random() * 0.4, eyeSize: 0.85 + Math.random() * 0.5,
    skinColor: bodyType === "human" ? rand(["#ffe0bd", "#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#5c3a21"]) : randColor(),
    material: bodyType === "robot" ? rand(["metal", "plastic"]) : bodyType === "creature" ? rand(["fur", "skin", "plastic", "glow"]) : "skin",
    headShape: rand(OPTIONS.headShape), ears: bodyType === "human" ? "human" : rand(OPTIONS.ears),
    nose: bodyType === "robot" ? "none" : rand(OPTIONS.nose), eyeStyle: rand(OPTIONS.eyeStyle), eyeColor: randColor(),
    mouth: rand(OPTIONS.mouth.slice(0, 6)), hair: bodyType === "robot" ? "none" : rand(OPTIONS.hair), hairColor: rand(["#1b1b1e", "#3a2416", "#7f5539", "#f1d18a", "#c8553d", randColor()]),
    facialHair: Math.random() < 0.2 ? rand(OPTIONS.facialHair) : "none",
    headwear: Math.random() < 0.55 ? rand(OPTIONS.headwear) : "none", headwearColor: randColor(), headwearSize: 1,
    top: rand(OPTIONS.top.slice(0, 7)), topColor: randColor(), accentColor: randColor(),
    bottom: rand(OPTIONS.bottom), bottomColor: randColor(), shoes: rand(OPTIONS.shoes.slice(0, 2)), shoeColor: randColor(),
    accessories: [...new Set([rand(OPTIONS.accessory), ...(Math.random() < 0.4 ? [rand(OPTIONS.accessory)] : [])])],
    accessoryColor: randColor(), animation: rand(OPTIONS.animation),
  };
  r.name = makeName(r);
  r.tagline = "Rolled by the dice";
  r.hdPrompt = `A stylised 3D cartoon ${bodyType} character, full body, A-pose.`;
  return normalizeRecipe(r);
}

// Photo in demo mode: no vision model, so read the photo's colours instead.
// Skin comes from skin-toned pixels, hair from the darkest band above the face,
// clothes from below it. Rough, but it gives a recognisable palette.
export async function recipeFromImageColours(img) {
  const W = 64, H = Math.max(32, Math.round(64 * (img.height / img.width)));
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const px = (x, y) => { const i = (y * W + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const isSkin = ([r, g, b]) => r > 95 && g > 40 && b > 20 && r > g && r > b && r - Math.min(g, b) > 15 && Math.abs(r - g) > 12;
  const hex = (a) => "#" + a.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const mean = (list, fallback) => {
    if (!list.length) return fallback;
    const s = list.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]);
    return hex(s.map((v) => v / list.length));
  };
  // Face: skin pixels in the middle columns; their rows tell us where the face is.
  const skin = [];
  let top = H, bottom = 0;
  for (let y = 0; y < H; y++) for (let x = Math.floor(W * 0.2); x < W * 0.8; x++) {
    const p = px(x, y);
    if (isSkin(p)) { skin.push(p); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  const faceBottom = skin.length ? Math.min(H - 1, top + Math.round((bottom - top) * 0.45)) : Math.round(H * 0.35);
  const hairRows = [], clothes = [], legs = [];
  for (let x = Math.floor(W * 0.3); x < W * 0.7; x++) {
    for (let y = Math.max(0, top - 6); y < Math.min(H, top + 3); y++) { const p = px(x, y); if (!isSkin(p)) hairRows.push(p); }
    for (let y = faceBottom + 4; y < Math.min(H, faceBottom + Math.round(H * 0.3)); y++) { const p = px(x, y); if (!isSkin(p)) clothes.push(p); }
    for (let y = Math.round(H * 0.82); y < H; y++) legs.push(px(x, y));
  }
  // Hair: keep the darkest quarter of the candidates (background is usually lighter).
  hairRows.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const r = {
    ...DEFAULT_RECIPE,
    name: "Photo Twin",
    tagline: "Colours read from your photo (demo mode)",
    skinColor: mean(skin, DEFAULT_RECIPE.skinColor),
    hairColor: mean(hairRows.slice(0, Math.ceil(hairRows.length / 4)), DEFAULT_RECIPE.hairColor),
    topColor: mean(clothes, DEFAULT_RECIPE.topColor),
    bottomColor: mean(legs, DEFAULT_RECIPE.bottomColor),
    hair: "long",
    mouth: "smile",
  };
  return normalizeRecipe(r);
}
