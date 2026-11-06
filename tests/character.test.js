// Builds characters in Node (no browser needed) to catch crashes in any option.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_RECIPE, OPTIONS, normalizeRecipe } from "../shared/recipe.js";
import { buildCharacter, PIVOTS } from "../src/character/builder.js";
import { buildClips, MOVE_NAMES } from "../src/character/animations.js";
import { parseDescription, randomRecipe } from "../src/demo/parser.js";

test("normalizeRecipe clamps numbers and rejects unknown values", () => {
  const r = normalizeRecipe({ height: 9, build: -3, skinColor: "red", hair: "dreadlocks", accessories: ["cape", "cape", "laser", "wings", "tail", "sword", "shield"] });
  assert.equal(r.height, 1.4);
  assert.equal(r.build, 0.6);
  assert.equal(r.skinColor, DEFAULT_RECIPE.skinColor);
  assert.equal(r.hair, DEFAULT_RECIPE.hair);
  assert.deepEqual(r.accessories, ["cape", "wings", "tail", "sword"]);
});

test("every option of every field builds, with the full rig and all moves", () => {
  const fields = ["bodyType", "material", "headShape", "ears", "nose", "eyeStyle", "mouth", "hair", "facialHair", "headwear", "top", "bottom", "shoes"];
  for (const f of fields) {
    for (const v of OPTIONS[f]) {
      for (const bodyType of OPTIONS.bodyType) {
        const c = buildCharacter({ ...DEFAULT_RECIPE, bodyType, [f]: v });
        for (const p of PIVOTS) assert.ok(c.getObjectByName(p), `${f}=${v} (${bodyType}) is missing ${p}`);
      }
    }
  }
  for (const a of OPTIONS.accessory) buildCharacter({ ...DEFAULT_RECIPE, accessories: [a] });
  const clips = buildClips(buildCharacter(DEFAULT_RECIPE));
  assert.deepEqual(clips.map((c) => c.name), MOVE_NAMES);
  for (const clip of clips) assert.ok(clip.validate(), `${clip.name} has invalid tracks`);
});

test("demo parser understands common descriptions", () => {
  const chef = parseDescription("A short grumpy robot chef with a big moustache and a red apron");
  assert.equal(chef.bodyType, "robot");
  assert.equal(chef.headwear, "chef_hat");
  assert.equal(chef.facialHair, "moustache");
  assert.ok(chef.accessories.includes("apron"));
  assert.equal(chef.accessoryColor, "#e63946");

  const knight = parseDescription("A tall knight in golden armour with a blue cape");
  assert.equal(knight.top, "armor");
  assert.equal(knight.accessoryColor, "#4361ee"); // the cape, not the helmet
  assert.notEqual(knight.headwearColor, "#4361ee");

  const pirate = parseDescription("A pirate girl with curly ginger hair");
  assert.equal(pirate.facialHair, "none");
  assert.equal(pirate.hair, "curly");
  assert.equal(pirate.hairColor, "#c8553d");
});

test("random characters always build", () => {
  for (let i = 0; i < 40; i++) buildCharacter(randomRecipe());
});
