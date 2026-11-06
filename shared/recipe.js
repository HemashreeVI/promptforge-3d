// The "character recipe": everything the 3D builder needs to make a character.
// Claude fills this in from a description or a photo; the demo parser and the
// sliders edit the same object. Shared by the server (as the JSON schema Claude
// must follow) and the browser (defaults + clamping).

export const OPTIONS = {
  bodyType: ["human", "robot", "creature"],
  material: ["skin", "metal", "fur", "plastic", "stone", "glow"],
  headShape: ["round", "oval", "square", "egg"],
  ears: ["none", "human", "pointy", "cat", "bunny", "bear", "antenna"],
  nose: ["none", "small", "big", "snout", "beak"],
  eyeStyle: ["round", "happy", "sleepy", "angry", "visor", "cyclops", "button"],
  mouth: ["smile", "grin", "neutral", "frown", "open", "fangs", "none"],
  hair: ["none", "short", "long", "spiky", "bun", "ponytail", "mohawk", "afro", "curly"],
  facialHair: ["none", "moustache", "beard", "goatee"],
  headwear: ["none", "cap", "top_hat", "beanie", "crown", "chef_hat", "wizard_hat", "helmet", "cowboy_hat", "headband", "horns", "halo"],
  top: ["tshirt", "hoodie", "suit", "dress", "armor", "robe", "tank", "none"],
  bottom: ["pants", "shorts", "skirt", "none"],
  shoes: ["sneakers", "boots", "none"],
  accessory: ["glasses", "sunglasses", "monocle", "eyepatch", "headphones", "scarf", "bowtie", "necklace", "cape", "backpack", "wings", "tail", "apron", "sword", "staff", "wand", "shield"],
  animation: ["idle", "wave", "walk", "dance", "jump", "talk"],
};

// Number ranges, applied with clamp() after Claude or a slider sets them.
export const RANGES = {
  height: [0.6, 1.4],
  build: [0.6, 1.6],
  headSize: [0.7, 1.7],
  legLength: [0.6, 1.4],
  armLength: [0.7, 1.3],
  eyeSize: [0.6, 1.6],
  headwearSize: [0.6, 1.8],
};

export const DEFAULT_RECIPE = {
  name: "Pixel",
  tagline: "A friendly little hero",
  bodyType: "human",
  height: 1,
  build: 1,
  headSize: 1.15,
  legLength: 1,
  armLength: 1,
  skinColor: "#f1c27d",
  material: "skin",
  headShape: "round",
  ears: "human",
  nose: "small",
  eyeStyle: "round",
  eyeColor: "#3b2a20",
  eyeSize: 1,
  mouth: "smile",
  hair: "short",
  hairColor: "#3a2416",
  facialHair: "none",
  headwear: "none",
  headwearColor: "#e63946",
  headwearSize: 1,
  top: "tshirt",
  topColor: "#4361ee",
  accentColor: "#ffffff",
  bottom: "pants",
  bottomColor: "#22223b",
  shoes: "sneakers",
  shoeColor: "#f8f9fa",
  accessories: [],
  accessoryColor: "#ffd166",
  animation: "idle",
  hdPrompt: "A friendly stylised cartoon character in a blue t-shirt, full body, T-pose",
};

const color = (description) => ({ type: "string", description: `${description} Hex colour like #a1b2c3.` });
const pick = (key, description) => ({ type: "string", enum: OPTIONS[key], description });
const num = (key, description) => ({ type: "number", description: `${description} Range ${RANGES[key][0]} to ${RANGES[key][1]}, 1 is normal.` });

// JSON schema handed to Claude's structured outputs, so the reply always fits the builder.
export const RECIPE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: "string", description: "A short, fun name for the character." },
    tagline: { type: "string", description: "One short line describing who they are." },
    bodyType: pick("bodyType", "human: person-like. robot: mechanical joints and boxy parts. creature: animal or monster."),
    height: num("height", "Overall height."),
    build: num("build", "Body width: thin below 1, chunky above 1."),
    headSize: num("headSize", "Head size relative to the body; cartoon characters look best around 1.1 to 1.4."),
    legLength: num("legLength", "Leg length."),
    armLength: num("armLength", "Arm length."),
    skinColor: color("Skin, fur or body panel colour."),
    material: pick("material", "What the body is made of."),
    headShape: pick("headShape", "Head shape."),
    ears: pick("ears", "Ear style."),
    nose: pick("nose", "Nose style."),
    eyeStyle: pick("eyeStyle", "Eye style; visor and cyclops suit robots."),
    eyeColor: color("Iris or visor colour."),
    eyeSize: num("eyeSize", "Eye size."),
    mouth: pick("mouth", "Mouth expression."),
    hair: pick("hair", "Hair style."),
    hairColor: color("Hair colour."),
    facialHair: pick("facialHair", "Facial hair."),
    headwear: pick("headwear", "Hat or headgear."),
    headwearColor: color("Headwear colour."),
    headwearSize: num("headwearSize", "Headwear size."),
    top: pick("top", "Upper-body clothing."),
    topColor: color("Main top colour."),
    accentColor: color("Accent colour for trims, buttons, collars and robot lights."),
    bottom: pick("bottom", "Lower-body clothing."),
    bottomColor: color("Lower-body clothing colour."),
    shoes: pick("shoes", "Footwear."),
    shoeColor: color("Footwear colour."),
    accessories: { type: "array", items: pick("accessory", "An accessory."), description: "Zero to four accessories." },
    accessoryColor: color("Main colour for accessories."),
    animation: pick("animation", "The move that best shows their personality."),
    hdPrompt: { type: "string", description: "A detailed one-paragraph prompt for an AI text-to-3D model generator describing this character, full body, A-pose, stylised." },
  },
  required: Object.keys(DEFAULT_RECIPE),
};

const clampNum = (v, [lo, hi], d) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const okColor = (v, d) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : d);

// Fill gaps and pull every value back into a range the builder can handle.
export function normalizeRecipe(input = {}) {
  const r = { ...DEFAULT_RECIPE };
  for (const [k, d] of Object.entries(DEFAULT_RECIPE)) {
    const v = input[k];
    if (v === undefined) continue;
    if (k in RANGES) r[k] = clampNum(v, RANGES[k], d);
    else if (k.endsWith("Color")) r[k] = okColor(v, d);
    else if (k === "accessories") r[k] = Array.isArray(v) ? [...new Set(v.filter((a) => OPTIONS.accessory.includes(a)))].slice(0, 4) : d;
    else if (typeof d === "string" && typeof v === "string") {
      const key = { bodyType: "bodyType", material: "material", headShape: "headShape", ears: "ears", nose: "nose", eyeStyle: "eyeStyle", mouth: "mouth", hair: "hair", facialHair: "facialHair", headwear: "headwear", top: "top", bottom: "bottom", shoes: "shoes", animation: "animation" }[k];
      r[k] = key ? (OPTIONS[key].includes(v) ? v : d) : v.slice(0, 600);
    }
  }
  return r;
}
