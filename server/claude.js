// Claude turns a description, a photo, or a change request into a character recipe.
import Anthropic from "@anthropic-ai/sdk";
import { RECIPE_SCHEMA, OPTIONS, normalizeRecipe } from "../shared/recipe.js";

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const EFFORT = process.env.CLAUDE_EFFORT || "low"; // a recipe is a quick creative call; raise for more considered designs

let client = null;
export const claudeEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const getClient = () => (client ??= new Anthropic());

const SYSTEM = `You are the character designer inside PromptForge 3D, a tool that builds stylised, animatable 3D cartoon characters from simple parts.
You never draw meshes yourself. You fill in a character recipe (a JSON object) and the app builds the 3D model from it.

How to design well:
- Read the request for who the character is, then pick body type, proportions, face, hair, clothes, colours and accessories that make that obvious at a glance.
- Only use the options in the schema. When the exact thing does not exist, choose the closest option and express the rest through colour (e.g. "lab coat" -> top "suit" in white; "dragon" -> creature with horns, tail and wings).
- Cartoon characters read best with a slightly big head (headSize 1.1 to 1.4) and a clear colour palette of 3 or 4 main colours that contrast with each other.
- Robots: bodyType "robot", material "metal" or "plastic", eyeStyle "visor" or "cyclops" often looks right, hair "none".
- Animals and monsters: bodyType "creature", pick ears, nose (snout/beak), and tail or wings as needed.
- Pick the animation that best shows their personality.
- hdPrompt: a vivid, specific paragraph for an AI text-to-3D generator describing this exact character in full body, A-pose.
Available accessories: ${OPTIONS.accessory.join(", ")}.`;

/**
 * @param {{prompt?: string, image?: string, base?: object}} input
 *   prompt: description or change request; image: data URL of a photo; base: current recipe when refining
 */
export async function designCharacter({ prompt = "", image = null, base = null }) {
  const content = [];
  if (image) {
    const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(image);
    if (!m) throw Object.assign(new Error("The image must be a PNG, JPEG, WebP or GIF."), { status: 400 });
    content.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } });
  }
  let task;
  if (base) {
    task = `Here is the current character recipe:\n${JSON.stringify(base)}\n\nApply this change and return the full updated recipe. Keep everything the user did not ask to change exactly as it is.\nChange: ${prompt}`;
  } else if (image) {
    task = `Design a stylised 3D cartoon character based on the ${prompt ? "picture and this note" : "picture"}. If it shows a person, capture their hair style and colour, skin tone, clothes and colours, glasses and other features so the character is recognisably them. If it shows an animal, object or drawing, turn it into a character.${prompt ? `\nNote: ${prompt}` : ""}`;
  } else {
    task = `Design this character: ${prompt}`;
  }
  content.push({ type: "text", text: task });

  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    output_config: { effort: EFFORT, format: { type: "json_schema", schema: RECIPE_SCHEMA } },
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") {
    throw Object.assign(new Error("Claude declined to design this character. Try describing it differently."), { status: 422 });
  }
  if (response.stop_reason === "max_tokens") {
    throw Object.assign(new Error("The design was cut off before it finished. Please try again."), { status: 502 });
  }
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw Object.assign(new Error("Claude's reply was not a valid recipe. Please try again."), { status: 502 });
  }
  return normalizeRecipe(parsed);
}
