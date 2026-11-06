// Turns a character recipe into a Three.js model.
//
// Every character shares the same rig: a tree of named pivot groups (Hips, Spine,
// Chest, Neck, Head, Shoulder/Elbow, Leg/Knee). Body parts hang off those pivots,
// so any animation that rotates the pivots works on any character, and the GLB
// export carries the same node names into Blender, Unity or Unreal.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { normalizeRecipe } from "../../shared/recipe.js";

export const PIVOTS = ["Hips", "Spine", "Chest", "Neck", "Head", "ShoulderL", "ElbowL", "ShoulderR", "ElbowR", "LegL", "KneeL", "LegR", "KneeR"];

/* ------------------------------------------------------------------ materials */
const SKIN_FINISH = {
  skin: { roughness: 0.62, metalness: 0 },
  metal: { roughness: 0.28, metalness: 0.85 },
  fur: { roughness: 1, metalness: 0 },
  plastic: { roughness: 0.25, metalness: 0, clearcoat: 0.8 },
  stone: { roughness: 1, metalness: 0, flatShading: true },
  glow: { roughness: 0.4, metalness: 0, emissiveBoost: 0.55 },
};

function makeMaterials(r) {
  const cache = new Map();
  const get = (color, finish = "cloth") => {
    const key = color + finish;
    if (cache.has(key)) return cache.get(key);
    const c = new THREE.Color(color);
    let m;
    if (finish === "cloth") m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 });
    else if (finish === "shiny") m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 0.6 });
    else if (finish === "metal") m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.9 });
    else if (finish === "glow") m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.4, roughness: 0.4 });
    else if (finish === "hair") m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55, sheen: 0.6, sheenColor: c.clone().offsetHSL(0, 0, 0.25) });
    else if (finish === "dark") m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.35 });
    else {
      const f = SKIN_FINISH[finish] || SKIN_FINISH.skin;
      m = new THREE.MeshPhysicalMaterial({ color: c, roughness: f.roughness, metalness: f.metalness, clearcoat: f.clearcoat || 0, flatShading: !!f.flatShading });
      if (f.emissiveBoost) { m.emissive = c.clone(); m.emissiveIntensity = f.emissiveBoost; }
    }
    cache.set(key, m);
    return m;
  };
  const bodyFinish = r.bodyType === "robot" && r.material === "skin" ? "metal" : r.material;
  return {
    get,
    skin: get(r.skinColor, bodyFinish),
    top: get(r.topColor, r.top === "armor" ? "metal" : "cloth"),
    accent: get(r.accentColor, r.bodyType === "robot" ? "glow" : "cloth"),
    bottom: get(r.bottomColor),
    hair: get(r.hairColor, "hair"),
    hat: get(r.headwearColor, r.headwear === "crown" || r.headwear === "helmet" ? "metal" : "cloth"),
    shoe: get(r.shoeColor, "shiny"),
    acc: get(r.accessoryColor, "shiny"),
    white: get("#fbfbfb", "dark"),
    black: get("#111114", "dark"),
    eye: get(r.eyeColor, r.eyeStyle === "visor" || r.bodyType === "robot" ? "glow" : "dark"),
    mouth: get("#5a1a1f", "dark"),
  };
}

/* ------------------------------------------------------------------ helpers */
function mesh(geo, mat, parent, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function pivot(name, parent, pos = [0, 0, 0]) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(...pos);
  parent.add(g);
  return g;
}
const sphere = (r, w = 32, h = 24, ...arc) => new THREE.SphereGeometry(r, w, h, ...arc);
const capsule = (r, len) => new THREE.CapsuleGeometry(r, Math.max(0.001, len), 8, 20);
const cyl = (rt, rb, h, seg = 28, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
const box = (w, h, d, rad = 0.04) => new RoundedBoxGeometry(w, h, d, 4, Math.min(rad, w / 2, h / 2, d / 2) * 0.999);
const cone = (r, h, seg = 24) => new THREE.ConeGeometry(r, h, seg);
const torus = (r, tube, arc = Math.PI * 2) => new THREE.TorusGeometry(r, tube, 12, 40, arc);

// A limb segment hanging down (-y) from its pivot.
function limb(parent, len, radius, mat, robot) {
  if (robot) mesh(box(radius * 2, len, radius * 2, radius * 0.5), mat, parent, [0, -len / 2, 0]);
  else mesh(capsule(radius, len - radius * 2), mat, parent, [0, -len / 2, 0]);
}

/* ------------------------------------------------------------------ build */
export function buildCharacter(input) {
  const r = normalizeRecipe(input);
  const M = makeMaterials(r);
  const robot = r.bodyType === "robot";
  const creature = r.bodyType === "creature";

  // Proportions (the whole character is roughly 2 units tall at height 1).
  const H = r.height;
  const legLen = 0.78 * r.legLength * H;
  const torsoH = 0.68 * H * (creature ? 0.92 : 1);
  const torsoW = 0.46 * r.build * (creature ? 1.15 : 1);
  const torsoD = torsoW * (robot ? 0.7 : 0.62);
  const headR = 0.3 * r.headSize;
  const armLen = 0.62 * r.armLength * H;
  const armR = 0.055 * Math.sqrt(r.build) * (robot ? 1.15 : 1);
  const legR = 0.075 * Math.sqrt(r.build) * (robot ? 1.1 : 1);
  const footH = 0.07;

  const root = new THREE.Group();
  root.name = "Character";
  root.userData.recipe = r;

  const hips = pivot("Hips", root, [0, legLen + footH, 0]);
  const spine = pivot("Spine", hips, [0, 0, 0]);
  const chest = pivot("Chest", spine, [0, torsoH * 0.5, 0]);
  const neck = pivot("Neck", chest, [0, torsoH * 0.5, 0]);
  const head = pivot("Head", neck, [0, headR * 0.95 + 0.04, 0]);

  /* ---------------- torso (the top is the torso's own surface) */
  const topMat = r.top === "none" ? M.skin : M.top;
  const torsoGeo = robot
    ? box(torsoW, torsoH, torsoD, 0.07)
    : creature
      ? sphere(0.5)
      : capsule(torsoW / 2, Math.max(0.01, torsoH - torsoW));
  const torso = mesh(torsoGeo, topMat, spine, [0, torsoH / 2, 0]);
  if (!robot) torso.scale.set(1, creature ? torsoH : 1, torsoD / torsoW);
  if (creature) torso.scale.set(torsoW, torsoH, torsoD);

  // Belly patch for creatures, panel and lights for robots.
  if (creature && (r.top === "none" || r.top === "tank")) {
    const belly = "#" + new THREE.Color(r.skinColor).lerp(new THREE.Color("#ffffff"), 0.45).getHexString();
    mesh(sphere(0.5), M.get(belly, r.material), spine, [0, torsoH * 0.45, torsoD * 0.12], [0, 0, 0], [torsoW * 0.7, torsoH * 0.7, torsoD * 0.85]);
  }
  if (robot) {
    mesh(box(torsoW * 0.6, torsoH * 0.38, 0.03, 0.01), M.black, spine, [0, torsoH * 0.6, torsoD / 2]);
    for (let i = 0; i < 3; i++) mesh(sphere(0.025, 12, 8), M.accent, spine, [(i - 1) * torsoW * 0.15, torsoH * 0.6, torsoD / 2 + 0.02]);
    mesh(cyl(torsoW * 0.32, torsoW * 0.32, 0.08), M.get("#2b2d42", "metal"), spine, [0, -0.02, 0]);
  }

  // Clothing details on the torso.
  const front = torsoD / 2;
  if (r.top === "hoodie") {
    mesh(torus(torsoW * 0.32, 0.06, Math.PI), M.top, chest, [0, torsoH * 0.45, -front * 0.5], [0, 0, 0]);
    mesh(box(torsoW * 0.55, torsoH * 0.18, 0.04), M.top, spine, [0, torsoH * 0.25, front * 0.98]);
    mesh(cyl(0.01, 0.01, 0.16, 8), M.accent, chest, [-0.05, torsoH * 0.33, front]);
    mesh(cyl(0.01, 0.01, 0.16, 8), M.accent, chest, [0.05, torsoH * 0.33, front]);
  } else if (r.top === "suit") {
    mesh(cone(0.09, 0.22, 3), M.white, chest, [0, torsoH * 0.36, front * 0.93], [Math.PI, 0, 0], [1, 1, 0.3]);
    mesh(box(0.05, torsoH * 0.42, 0.03, 0.01), M.accent, chest, [0, torsoH * 0.12, front * 0.98]);
    for (let i = 0; i < 2; i++) mesh(sphere(0.018, 10, 8), M.black, spine, [0.06, torsoH * (0.3 + i * 0.16), front]);
  } else if (r.top === "armor") {
    mesh(box(torsoW * 0.8, torsoH * 0.55, 0.06, 0.03), M.get(r.accentColor, "metal"), chest, [0, torsoH * 0.05, front * 0.95]);
    for (const s of [-1, 1]) mesh(sphere(armR * 2.4, 20, 14), M.top, chest, [s * (torsoW / 2 + armR * 0.6), torsoH * 0.4, 0], [0, 0, 0], [1, 0.7, 1]);
  } else if (r.top === "tshirt" || r.top === "tank") {
    mesh(torus(torsoW * 0.2, 0.02), M.accent, chest, [0, torsoH * 0.47, 0], [Math.PI / 2, 0, 0], [1, torsoD / torsoW, 1]);
  }
  if (r.top === "dress" || r.top === "robe") {
    const len = r.top === "robe" ? legLen * 0.95 : legLen * 0.55;
    mesh(cyl(torsoW * (creature ? 0.42 : 0.5), torsoW * (r.top === "robe" ? 0.8 : 0.95), len, 32, false), M.top, hips, [0, -len / 2 + (creature ? 0.12 : 0.02), 0], [0, 0, 0], [1, 1, torsoD / torsoW + 0.1]).material.side = THREE.DoubleSide;
    mesh(torus(torsoW * 0.5, 0.025), M.accent, spine, [0, torsoH * 0.22, 0], [Math.PI / 2, 0, 0], [1.02, torsoD / torsoW + 0.06, 1]);
  }

  /* ---------------- arms */
  const sleeveFull = ["hoodie", "suit", "robe", "armor"].includes(r.top);
  const sleeveShort = r.top === "tshirt" || r.top === "dress";
  const shoulderY = torsoH * 0.3;
  // half-width of the torso at shoulder height (capsule torsos narrow towards the top)
  const shoulderAbs = torsoH * 0.5 + shoulderY, capR = torsoW / 2, capC = torsoH - capR;
  const torsoHalfAtShoulder = robot || creature ? torsoW / 2 * (creature ? 0.85 : 1) : shoulderAbs > capC ? Math.sqrt(Math.max(0, capR * capR - (shoulderAbs - capC) ** 2)) : capR;
  const arms = {};
  for (const [side, s] of [["L", 1], ["R", -1]]) {
    const sh = pivot("Shoulder" + side, chest, [s * (torsoHalfAtShoulder + armR * 0.55), shoulderY, 0]);
    const upperMat = robot ? M.skin : sleeveFull || sleeveShort ? M.top : M.skin;
    const lowerMat = robot ? M.skin : sleeveFull ? M.top : M.skin;
    limb(sh, armLen / 2, armR * (sleeveFull || sleeveShort ? 1.12 : 1), upperMat, robot);
    const el = pivot("Elbow" + side, sh, [0, -armLen / 2, 0]);
    limb(el, armLen / 2, armR * (sleeveFull ? 1.08 : 0.95), lowerMat, robot);
    if (!robot) {
      mesh(sphere(armR * (sleeveFull || sleeveShort ? 1.3 : 1.15), 16, 12), upperMat, sh); // shoulder ball
      mesh(sphere(armR * (sleeveFull ? 1.08 : 0.98), 14, 10), sleeveShort ? M.skin : lowerMat, el); // elbow
    }
    if (robot) { mesh(sphere(armR * 1.25, 16, 12), M.accent, sh); mesh(sphere(armR * 1.15, 16, 12), M.accent, el); }
    const hand = pivot("Hand" + side, el, [0, -armLen / 2, 0]);
    if (robot) {
      mesh(box(armR * 2.2, armR * 1.6, armR * 2, 0.02), M.skin, hand, [0, -armR * 0.8, 0]);
      for (const f of [-1, 1]) mesh(box(armR * 0.5, armR * 1.5, armR * 0.5, 0.01), M.get("#2b2d42", "metal"), hand, [f * armR * 0.6, -armR * 2.1, 0]);
    } else mesh(sphere(armR * (creature ? 1.6 : 1.4), 18, 14), M.skin, hand, [0, -armR * 0.6, 0]);
    arms[side] = { shoulder: sh, elbow: el, hand };
  }

  /* ---------------- legs and shoes */
  const legsCovered = r.bottom === "pants" && r.top !== "robe";
  const thighCovered = legsCovered || r.bottom === "shorts";
  for (const [side, s] of [["L", 1], ["R", -1]]) {
    const leg = pivot("Leg" + side, hips, [s * torsoW * 0.24, 0, 0]);
    limb(leg, legLen / 2, legR * (thighCovered ? 1.1 : 1), robot ? M.skin : thighCovered ? M.bottom : M.skin, robot);
    const knee = pivot("Knee" + side, leg, [0, -legLen / 2, 0]);
    limb(knee, legLen / 2, legR * 0.95, robot ? M.skin : legsCovered ? M.bottom : M.skin, robot);
    if (!robot) mesh(sphere(legR * (legsCovered ? 1.05 : 0.97), 14, 10), legsCovered ? M.bottom : M.skin, knee);
    if (robot) mesh(sphere(legR * 1.2, 16, 12), M.accent, knee);
    const foot = pivot("Foot" + side, knee, [0, -legLen / 2, 0]);
    if (r.shoes === "boots") {
      mesh(cyl(legR * 1.35, legR * 1.4, 0.22, 20), M.shoe, foot, [0, 0.05, 0]);
      mesh(box(legR * 2.7, footH, legR * 3.6, 0.03), M.shoe, foot, [0, -footH / 2, legR * 0.6]);
    } else if (r.shoes === "sneakers") {
      mesh(box(legR * 2.5, footH, legR * 3.6, 0.035), M.shoe, foot, [0, -footH / 2 + 0.01, legR * 0.6]);
      mesh(box(legR * 2.6, footH * 0.35, legR * 3.7, 0.01), M.get("#e9ecef", "cloth"), foot, [0, -footH + 0.01, legR * 0.6]);
      mesh(box(legR * 1.6, 0.012, legR * 1.2, 0.004), M.get(r.accentColor), foot, [0, footH * 0.15, legR * 1.2]);
    } else mesh(sphere(legR * 1.4, 18, 12), M.skin, foot, [0, -footH * 0.4, legR * 0.6], [0, 0, 0], [1, 0.55, 1.5]);
  }
  if (r.bottom === "skirt" && r.top !== "dress" && r.top !== "robe") {
    const len = legLen * 0.42;
    mesh(cyl(torsoW * 0.5, torsoW * 0.85, len, 32, false), M.bottom, hips, [0, -len / 2 + 0.03, 0], [0, 0, 0], [1, 1, torsoD / torsoW + 0.12]).material.side = THREE.DoubleSide;
  }
  if (r.bottom !== "none" && r.top !== "robe" && r.top !== "dress") mesh(cyl(torsoW * 0.5, torsoW * 0.5, 0.05), M.get(r.accentColor === r.bottomColor ? "#222" : "#2b2b33"), spine, [0, 0.03, 0], [0, 0, 0], [1.02, 1, torsoD / torsoW + 0.04]);

  /* ---------------- neck and head */
  mesh(cyl(headR * 0.32, headR * 0.36, 0.12, 16), robot ? M.get("#2b2d42", "metal") : M.skin, neck, [0, 0.03, 0]);
  const headShape = robot && r.headShape === "round" ? "square" : r.headShape;
  let hw = headR, hh = headR; // half width and half height of the head
  const sz = 0.98;
  if (headShape === "square") {
    hh = headR * 0.925;
    mesh(box(headR * 2, headR * 1.85, headR * 1.85, headR * 0.35), M.skin, head);
  } else {
    const sy = headShape === "oval" ? 1.15 : headShape === "egg" ? 1.22 : 1;
    const sx = headShape === "egg" ? 0.92 : 1;
    hh = headR * sy; hw = headR * sx;
    mesh(sphere(headR, 40, 30), M.skin, head, [0, 0, 0], [0, 0, 0], [sx, sy, sz]);
    if (headShape === "egg") mesh(sphere(headR * 0.85, 30, 20), M.skin, head, [0, -headR * 0.35, 0.02], [0, 0, 0], [1.05, 0.8, 1]);
  }
  // z of the face surface at (x, y), so features sit on the skin whatever the head shape.
  const surf = (x, y) => {
    if (headShape === "square") {
      const d = headR * 0.925, rr = headR * 0.35;
      const ex = Math.max(0, Math.abs(x) - (hw - rr)), ey = Math.max(0, Math.abs(y) - (hh - rr));
      const e = Math.min(rr, Math.hypot(ex, ey));
      return d - rr + Math.sqrt(rr * rr - e * e);
    }
    const k = 1 - (x / hw) ** 2 - (y / hh) ** 2;
    return headR * sz * Math.sqrt(Math.max(0.02, k));
  };
  const face = pivot("Face", head, [0, 0, 0]);
  const fz = surf(0, 0);

  /* eyes */
  const eyeY = hh * 0.1, eyeX = hw * 0.36, eR = headR * 0.17 * r.eyeSize;
  const eyes = r.eyeStyle === "cyclops" ? [0] : [-1, 1];
  const browMat = r.hair === "none" ? M.get("#2b2b2b", "dark") : M.hair;
  if (r.eyeStyle === "visor") {
    mesh(box(hw * 1.75, eR * 1.5, eR * 0.9, eR * 0.4), M.eye, face, [0, eyeY, surf(0, eyeY) - eR * 0.1]);
    mesh(box(hw * 1.9, eR * 1.9, eR * 0.6, eR * 0.3), M.get("#1b1c22", "metal"), face, [0, eyeY, surf(0, eyeY) - eR * 0.35]);
  } else {
    for (const s of eyes) {
      const x = s * eyeX * (r.eyeStyle === "cyclops" ? 0 : 1);
      const z = surf(x, eyeY);
      const R = r.eyeStyle === "cyclops" ? eR * 1.7 : eR;
      if (r.eyeStyle === "happy") {
        mesh(torus(R * 0.7, R * 0.17, Math.PI), M.black, face, [x, eyeY - R * 0.2, z + R * 0.05]);
      } else if (r.eyeStyle === "button") {
        mesh(cyl(R * 0.75, R * 0.75, R * 0.3, 20), M.black, face, [x, eyeY, z + R * 0.05], [Math.PI / 2, 0, 0]);
        mesh(sphere(R * 0.18, 8, 6), M.white, face, [x + R * 0.25, eyeY + R * 0.25, z + R * 0.22]);
      } else {
        mesh(sphere(R, 24, 18), M.white, face, [x, eyeY, z - R * 0.15], [0, 0, 0], [1, 1.12, 0.7]);
        mesh(sphere(R * 0.62, 20, 14), M.eye, face, [x, eyeY - R * 0.05, z + R * 0.38], [0, 0, 0], [1, 1.05, 0.5]);
        mesh(sphere(R * 0.32, 16, 12), M.black, face, [x, eyeY - R * 0.05, z + R * 0.6], [0, 0, 0], [1, 1, 0.5]);
        mesh(sphere(R * 0.14, 8, 6), M.white, face, [x + R * 0.22, eyeY + R * 0.2, z + R * 0.68]);
        if (r.eyeStyle === "sleepy") mesh(sphere(R * 1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.skin, face, [x, eyeY, z - R * 0.12], [0.45, 0, 0], [1.05, 1.15, 0.78]);
      }
      const by = eyeY + R * 1.45, bz = surf(x, by) + R * 0.08;
      if (r.eyeStyle === "angry") mesh(box(R * 1.8, R * 0.34, R * 0.4, 0.02), browMat, face, [x, by - R * 0.15, bz], [0, 0, -s * 0.4]);
      else if (!robot && r.eyeStyle !== "cyclops") mesh(box(R * 1.5, R * 0.24, R * 0.3, 0.02), browMat, face, [x, by, bz], [0, 0, s * 0.08]);
    }
  }

  /* nose */
  const noseY = -hh * 0.14, noseZ = surf(0, noseY);
  if (r.nose === "small") mesh(sphere(headR * 0.075, 14, 10), M.skin, face, [0, noseY, noseZ]);
  else if (r.nose === "big") mesh(sphere(headR * 0.15, 18, 14), M.skin, face, [0, noseY, noseZ + headR * 0.02], [0, 0, 0], [1, 0.9, 1]);
  else if (r.nose === "snout") {
    mesh(sphere(headR * 0.3, 24, 18), M.skin, face, [0, noseY - headR * 0.08, noseZ - headR * 0.06], [0, 0, 0], [1.1, 0.75, 0.9]);
    mesh(sphere(headR * 0.09, 14, 10), M.black, face, [0, noseY - headR * 0.02, noseZ + headR * 0.2], [0, 0, 0], [1.3, 0.8, 0.8]);
  } else if (r.nose === "beak") mesh(cone(headR * 0.16, headR * 0.4, 20), M.get("#f4a261", "shiny"), face, [0, noseY - headR * 0.05, noseZ + headR * 0.15], [Math.PI / 2, 0, 0]);

  /* mouth (in its own group so "talk" can open and close it) */
  const mouthY = -hh * (r.nose === "snout" || r.nose === "beak" ? 0.5 : 0.42);
  const beardLift = r.facialHair === "beard" ? headR * 0.07 : 0;
  const mouth = pivot("Mouth", face, [0, mouthY, surf(0, mouthY) + beardLift]);
  const mw = headR * 0.24, mt = headR * 0.035;
  if (r.mouth === "smile") mesh(torus(mw, mt, Math.PI), M.mouth, mouth, [0, mw * 0.5, 0], [0, 0, Math.PI]);
  else if (r.mouth === "grin") {
    mesh(sphere(mw * 1.2, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.mouth, mouth, [0, mw * 0.25, -mw * 0.1], [0, 0, 0], [1.1, 0.75, 0.45]);
    mesh(box(mw * 1.9, mw * 0.28, mw * 0.2, 0.01), M.white, mouth, [0, mw * 0.12, mw * 0.08]);
  } else if (r.mouth === "neutral") mesh(box(mw * 1.3, mt * 1.3, mt * 1.5, mt * 0.5), M.mouth, mouth);
  else if (r.mouth === "frown") mesh(torus(mw * 0.8, mt, Math.PI), M.mouth, mouth, [0, -mw * 0.45, 0]);
  else if (r.mouth === "open" || r.mouth === "fangs") {
    mesh(sphere(mw * 0.75, 20, 14), M.mouth, mouth, [0, 0, -mw * 0.1], [0, 0, 0], [1.2, 0.85, 0.45]);
    if (r.mouth === "fangs") for (const s of [-1, 1]) mesh(cone(mw * 0.14, mw * 0.4, 10), M.white, mouth, [s * mw * 0.45, mw * 0.35, mw * 0.18], [Math.PI, 0, 0]);
  }
  if (robot && r.mouth !== "none") for (let i = -2; i <= 2; i++) mesh(box(mw * 0.18, mw * 0.4, mw * 0.15, 0.005), M.accent, mouth, [i * mw * 0.32, 0, mw * 0.05]);

  /* facial hair */
  if (r.facialHair === "moustache" || r.facialHair === "beard") {
    const my = (noseY + mouthY) / 2 + headR * 0.02;
    for (const s of [-1, 1]) mesh(capsule(headR * 0.065, headR * 0.24), M.hair, face, [s * headR * 0.15, my, surf(s * headR * 0.15, my) + beardLift + headR * 0.03], [0, 0, s * 1.25]);
  }
  // Beard: the lower front of the head only, so the cheeks and mouth stay visible.
  if (r.facialHair === "beard") mesh(sphere(headR * 1.04, 32, 16, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.6, Math.PI * 0.36), M.hair, head, [0, -headR * 0.02, 0.02], [0, 0, 0], [hw / headR, hh / headR * 1.12, 1.06]);
  if (r.facialHair === "goatee") mesh(cone(headR * 0.1, headR * 0.28, 12), M.hair, face, [0, -hh * 0.7, surf(0, -hh * 0.7)], [Math.PI, 0, 0]);

  /* ears */
  const earY = hh * 0.05;
  for (const s of [-1, 1]) {
    if (r.ears === "human") mesh(sphere(headR * 0.16, 16, 12), M.skin, head, [s * hw * 0.97, earY, 0], [0, 0, 0], [0.45, 1, 0.75]);
    else if (r.ears === "pointy") mesh(cone(headR * 0.12, headR * 0.6, 12), M.skin, head, [s * hw * 1.08, earY + headR * 0.12, -headR * 0.05], [0, 0, -s * 1.15], [1, 1, 0.45]);
    else if (r.ears === "cat") {
      mesh(cone(headR * 0.25, headR * 0.5, 4), M.skin, head, [s * hw * 0.55, hh * 0.92, 0], [0, Math.PI / 4, -s * 0.35], [1, 1, 0.5]);
      mesh(cone(headR * 0.14, headR * 0.3, 4), M.get("#ffadad"), head, [s * hw * 0.55, hh * 0.92, headR * 0.06], [0, Math.PI / 4, -s * 0.35], [1, 1, 0.3]);
    } else if (r.ears === "bunny") {
      mesh(capsule(headR * 0.13, headR * 0.75), M.skin, head, [s * hw * 0.35, hh + headR * 0.5, -headR * 0.05], [0, 0, -s * 0.18], [1, 1, 0.5]);
      mesh(capsule(headR * 0.07, headR * 0.6), M.get("#ffadad"), head, [s * hw * 0.35, hh + headR * 0.5, headR * 0.0], [0, 0, -s * 0.18], [1, 1, 0.4]);
    } else if (r.ears === "bear") mesh(sphere(headR * 0.26, 18, 14), M.skin, head, [s * hw * 0.68, hh * 0.78, -headR * 0.05], [0, 0, 0], [1, 1, 0.6]);
    else if (r.ears === "antenna") {
      mesh(cyl(0.012, 0.012, headR * 0.6, 8), M.get("#adb5bd", "metal"), head, [s * hw * 0.45, hh + headR * 0.25, 0], [0, 0, -s * 0.2]);
      mesh(sphere(headR * 0.08, 12, 10), M.accent, head, [s * (hw * 0.45 + headR * 0.12), hh + headR * 0.55, 0]);
    }
  }

  /* hair */
  const hairCap = (scale = 1.07, cover = 0.52) =>
    mesh(new THREE.SphereGeometry(headR, 40, 20, 0, Math.PI * 2, 0, Math.PI * cover), M.hair, head, [0, headR * 0.02, -headR * 0.03],
      [-0.25, 0, 0], [hw / headR * scale, hh / headR * scale, scale]);
  if (r.hair !== "none" && r.headwear !== "helmet") {
    if (["short", "long", "bun", "ponytail", "curly", "spiky"].includes(r.hair)) {
      hairCap();
      // back and sides reach lower than the fringe
      mesh(new THREE.SphereGeometry(headR, 36, 20, Math.PI * 0.92, Math.PI * 1.16, 0, Math.PI * 0.7), M.hair, head, [0, 0, -headR * 0.02], [0, 0, 0], [hw / headR * 1.06, hh / headR * 1.05, 1.06]);
      // a few fringe tufts
      for (const fx of [-0.45, -0.15, 0.2, 0.5]) {
        const y = hh * 0.62, x = fx * hw;
        mesh(sphere(headR * 0.2, 12, 10), M.hair, head, [x, y, surf(x, y) * 0.98], [0.5, 0, fx], [1.1, 0.6, 0.6]);
      }
    }
    if (r.hair === "long") mesh(capsule(headR * 0.8, headR * 1.1), M.hair, head, [0, -headR * 0.55, -headR * 0.42], [0.12, 0, 0], [hw / headR * 1.15, 1, 0.55]);
    if (r.hair === "bun") mesh(sphere(headR * 0.36, 20, 16), M.hair, head, [0, hh * 0.95, -headR * 0.45]);
    if (r.hair === "ponytail") {
      mesh(sphere(headR * 0.15, 12, 10), M.accent, head, [0, hh * 0.35, -headR * 1.0]);
      mesh(capsule(headR * 0.18, headR * 0.9), M.hair, head, [0, -headR * 0.2, -headR * 1.12], [0.25, 0, 0]);
    }
    if (r.hair === "spiky") for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, tilt = 0.75;
      const dir = new THREE.Vector3(Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt) - 0.25).normalize();
      const sp = mesh(cone(headR * 0.18, headR * 0.6, 8), M.hair, head, dir.clone().multiplyScalar(headR * 1.05).toArray());
      sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    }
    if (r.hair === "mohawk") for (let i = 0; i < 6; i++) {
      const a = -0.5 + i * 0.42;
      mesh(cone(headR * 0.13, headR * 0.55, 6), M.hair, head, [0, Math.cos(a) * hh * 1.1, Math.sin(a) * -headR * 1.1 + headR * 0.15], [-a + 0.2, 0, 0], [0.6, 1, 1.4]);
    }
    if (r.hair === "afro") {
      mesh(sphere(headR * 1.25, 28, 20), M.hair, head, [0, hh * 0.35, -headR * 0.18]);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996, y = 1 - (i / 25) * 1.4;
        const rr = Math.sqrt(Math.max(0, 1 - y * y));
        mesh(sphere(headR * 0.32, 10, 8), M.hair, head, [Math.cos(a) * rr * headR * 1.2, hh * 0.35 + y * headR * 1.15, Math.sin(a) * rr * headR * 1.2 - headR * 0.18]);
      }
    }
    if (r.hair === "curly") for (let i = 0; i < 22; i++) {
      const a = i * 2.39996, t = 0.15 + (i / 21) * 0.65;
      const dir = new THREE.Vector3(Math.cos(a) * Math.sin(t * Math.PI * 0.8), Math.cos(t * Math.PI * 0.8), Math.sin(a) * Math.sin(t * Math.PI * 0.8));
      if (dir.z > 0.15 && dir.y < 0.62) continue; // keep the face clear
      mesh(sphere(headR * 0.22, 10, 8), M.hair, head, [dir.x * hw * 1.02, dir.y * hh * 1.02 + headR * 0.05, dir.z * headR * 1.02 - headR * 0.05]);
    }
  }

  /* headwear */
  const hat = pivot("Hat", head, [0, hh * (r.headwear === "helmet" ? 0.72 : 0.62), -headR * 0.04]);
  hat.scale.setScalar(r.headwearSize);
  hat.rotation.x = -0.12;
  const hr = Math.max(hw, headR) * 1.02;
  switch (r.headwear) {
    case "cap":
      mesh(new THREE.SphereGeometry(hr, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.hat, hat, [0, -hr * 0.28, 0]);
      mesh(cyl(hr * 0.75, hr * 0.75, 0.02, 32), M.hat, hat, [0, -hr * 0.25, hr * 0.7], [0.12, 0, 0], [1, 1, 0.9]);
      mesh(sphere(hr * 0.08, 10, 8), M.accent, hat, [0, hr * 0.72, 0]);
      break;
    case "top_hat":
      mesh(cyl(hr * 1.25, hr * 1.25, 0.025, 36), M.hat, hat, [0, 0, 0]);
      mesh(cyl(hr * 0.72, hr * 0.78, hr * 1.25, 36), M.hat, hat, [0, hr * 0.62, 0]);
      mesh(cyl(hr * 0.79, hr * 0.79, hr * 0.2, 36), M.accent, hat, [0, hr * 0.12, 0]);
      break;
    case "beanie":
      mesh(new THREE.SphereGeometry(hr * 1.04, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.hat, hat, [0, -hr * 0.3, 0], [0, 0, 0], [1, 1.1, 1]);
      mesh(torus(hr * 1.0, hr * 0.12), M.hat, hat, [0, -hr * 0.28, 0], [Math.PI / 2, 0, 0]);
      mesh(sphere(hr * 0.22, 14, 12), M.accent, hat, [0, hr * 0.85, 0]);
      break;
    case "crown":
      mesh(cyl(hr * 0.78, hr * 0.72, hr * 0.32, 40, true), M.hat, hat, [0, hr * 0.06, 0]).material.side = THREE.DoubleSide;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        mesh(cone(hr * 0.12, hr * 0.38, 4), M.hat, hat, [Math.sin(a) * hr * 0.75, hr * 0.4, Math.cos(a) * hr * 0.75]);
        mesh(sphere(hr * 0.06, 10, 8), M.accent, hat, [Math.sin(a) * hr * 0.79, hr * 0.06, Math.cos(a) * hr * 0.79]);
      }
      break;
    case "chef_hat":
      mesh(cyl(hr * 0.78, hr * 0.8, hr * 0.7, 32), M.hat, hat, [0, hr * 0.2, 0]);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; mesh(sphere(hr * 0.45, 18, 14), M.hat, hat, [Math.sin(a) * hr * 0.4, hr * 0.75, Math.cos(a) * hr * 0.4]); }
      mesh(sphere(hr * 0.5, 18, 14), M.hat, hat, [0, hr * 0.9, 0]);
      break;
    case "wizard_hat":
      mesh(cyl(hr * 1.4, hr * 1.4, 0.03, 40), M.hat, hat);
      mesh(cone(hr * 0.78, hr * 1.9, 36), M.hat, hat, [0, hr * 0.92, -hr * 0.08], [-0.15, 0, 0.1]);
      for (let i = 0; i < 4; i++) mesh(new THREE.OctahedronGeometry(hr * 0.09), M.accent, hat, [Math.sin(i * 1.7) * hr * 0.45, hr * (0.4 + i * 0.35), hr * 0.62 - i * hr * 0.12]);
      break;
    case "helmet":
      mesh(new THREE.SphereGeometry(hr * 1.16, 36, 12, 0, Math.PI * 2, 0, Math.PI * 0.3), M.hat, hat, [0, -hr * 0.55, -hr * 0.02]);
      mesh(new THREE.SphereGeometry(hr * 1.16, 36, 20, Math.PI * 0.82, Math.PI * 1.36, Math.PI * 0.28, Math.PI * 0.42), M.hat, hat, [0, -hr * 0.55, -hr * 0.02]).material.side = THREE.DoubleSide;
      mesh(box(hr * 0.2, hr * 0.35, hr * 1.9, 0.04), M.accent, hat, [0, hr * 0.62, -hr * 0.05]);
      break;
    case "cowboy_hat": {
      const brim = mesh(torus(hr * 1.15, hr * 0.28), M.hat, hat, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.22]);
      brim.scale.set(1, 1.05, 0.22);
      mesh(cyl(hr * 1.0, hr * 1.0, 0.03, 40), M.hat, hat);
      mesh(sphere(hr * 0.8, 28, 16), M.hat, hat, [0, hr * 0.32, 0], [0, 0, 0], [1, 0.75, 0.9]);
      mesh(cyl(hr * 0.78, hr * 0.78, hr * 0.14, 36), M.accent, hat, [0, hr * 0.1, 0]);
      break;
    }
    case "headband":
      mesh(torus(hr * 1.0, hr * 0.08), M.hat, head, [0, hh * 0.35, 0], [Math.PI / 2 - 0.15, 0, 0], [hw / headR, 1, 1]);
      break;
    case "horns":
      for (const s of [-1, 1]) {
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * hr * 0.5, hr * 0.4, 0), new THREE.Vector3(s * hr * 0.35, hr * 0.95, -hr * 0.15));
        const g = new THREE.TubeGeometry(curve, 16, hr * 0.12, 10);
        const pos = g.attributes.position, tmp = new THREE.Vector3();
        // taper the tube towards the tip
        for (let i = 0; i < pos.count; i++) {
          const seg = Math.floor(i / 11) / 16;
          const c = curve.getPoint(Math.min(1, seg));
          tmp.fromBufferAttribute(pos, i).sub(c).multiplyScalar(1 - seg * 0.85).add(c);
          pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
        }
        g.computeVertexNormals();
        mesh(g, M.hat, hat, [s * hr * 0.5, -hr * 0.1, 0]);
      }
      break;
    case "halo":
      mesh(torus(hr * 0.7, hr * 0.06), M.get(r.headwearColor, "glow"), hat, [0, hr * 0.55, 0], [Math.PI / 2, 0, 0]);
      break;
  }

  /* ---------------- accessories */
  const has = (a) => r.accessories.includes(a);
  const eyeZ = surf(eyeX, eyeY) + eR * 0.55;
  if (has("glasses") || has("sunglasses")) {
    const dark = has("sunglasses");
    for (const s of [-1, 1]) {
      mesh(torus(eR * 1.35, eR * 0.16), dark ? M.black : M.acc, face, [s * eyeX, eyeY, eyeZ + eR * 0.3]);
      if (dark) mesh(cyl(eR * 1.3, eR * 1.3, 0.01, 24), M.get("#141420", "shiny"), face, [s * eyeX, eyeY, eyeZ + eR * 0.3], [Math.PI / 2, 0, 0]);
      mesh(box(hw * 0.6, eR * 0.2, eR * 0.2, 0.01), dark ? M.black : M.acc, face, [s * hw * 0.82, eyeY, eyeZ * 0.55], [0, s * 1.3, 0]);
    }
    mesh(box(eyeX * 0.6, eR * 0.16, eR * 0.16, 0.01), dark ? M.black : M.acc, face, [0, eyeY + eR * 0.2, eyeZ + eR * 0.35]);
  }
  if (has("monocle")) {
    mesh(torus(eR * 1.4, eR * 0.14), M.get("#d4a017", "metal"), face, [-eyeX, eyeY, eyeZ + eR * 0.35]);
    mesh(cyl(0.004, 0.004, headR * 0.9, 6), M.get("#d4a017", "metal"), face, [-eyeX - eR, eyeY - headR * 0.5, eyeZ], [0, 0, 0.2]);
  }
  if (has("eyepatch")) {
    mesh(cyl(eR * 1.3, eR * 1.3, 0.03, 20), M.black, face, [eyeX, eyeY, eyeZ + eR * 0.3], [Math.PI / 2, 0, 0]);
  }
  if (has("headphones")) {
    mesh(torus(hw * 1.12, headR * 0.06, Math.PI), M.acc, head, [0, headR * 0.02, 0]);
    for (const s of [-1, 1]) mesh(cyl(headR * 0.28, headR * 0.28, headR * 0.22, 24), M.acc, head, [s * hw * 1.05, 0, 0], [0, 0, Math.PI / 2]);
  }
  if (has("scarf")) {
    mesh(torus(headR * 0.42, headR * 0.12), M.acc, neck, [0, 0.02, 0], [Math.PI / 2, 0, 0], [1, torsoD / torsoW + 0.1, 1]);
    mesh(box(headR * 0.3, torsoH * 0.45, 0.05, 0.02), M.acc, chest, [torsoW * 0.18, torsoH * 0.22, front + 0.03], [0, 0, 0.1]);
  }
  if (has("bowtie")) for (const s of [-1, 1]) mesh(cone(headR * 0.13, headR * 0.3, 4), M.acc, chest, [s * headR * 0.13, torsoH * 0.44, front * 0.95], [0, 0, s * Math.PI / 2], [1, 1, 0.4]);
  if (has("necklace")) {
    mesh(torus(torsoW * 0.26, 0.012), M.get("#e9c46a", "metal"), chest, [0, torsoH * 0.38, front * 0.25], [Math.PI / 2 - 0.5, 0, 0]);
    mesh(new THREE.OctahedronGeometry(0.035), M.acc, chest, [0, torsoH * 0.25, front * 0.98]);
  }
  if (has("cape")) {
    const capeLen = torsoH + legLen * 0.75;
    const g = new THREE.PlaneGeometry(torsoW * 1.25, capeLen, 6, 12);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); p.setZ(i, -Math.pow((capeLen / 2 - y) / capeLen, 1.4) * 0.25 - Math.cos(x / torsoW * 2) * 0.04); p.setX(i, x * (1 + (capeLen / 2 - y) / capeLen * 0.5)); }
    g.computeVertexNormals();
    const cm = M.get(r.accessoryColor, "cloth").clone(); cm.side = THREE.DoubleSide;
    mesh(g, cm, chest, [0, torsoH * 0.45 - capeLen / 2, -torsoD / 2 - 0.03]);
  }
  if (has("backpack")) {
    mesh(box(torsoW * 0.75, torsoH * 0.62, torsoD * 0.55, 0.06), M.acc, chest, [0, torsoH * 0.02, -torsoD / 2 - torsoD * 0.22]);
    mesh(box(torsoW * 0.55, torsoH * 0.22, 0.06, 0.03), M.get(r.accentColor), chest, [0, -torsoH * 0.1, -torsoD / 2 - torsoD * 0.5]);
  }
  if (has("wings")) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.bezierCurveTo(0.25, 0.35, 0.65, 0.45, 0.85, 0.3); shape.bezierCurveTo(0.7, 0.15, 0.62, 0.0, 0.7, -0.18); shape.bezierCurveTo(0.45, -0.1, 0.2, -0.15, 0, 0);
    const wg = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 });
    for (const s of [-1, 1]) {
      const w = pivot("Wing" + (s > 0 ? "L" : "R"), chest, [s * torsoW * 0.15, torsoH * 0.12, -torsoD / 2 - 0.02]);
      mesh(wg, M.acc, w, [0, 0, 0], [0, s > 0 ? -0.35 : Math.PI + 0.35, 0], [H, H, 1]);
    }
  }
  if (has("tail")) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.15, -0.25), new THREE.Vector3(0, 0.05, -0.5), new THREE.Vector3(0, 0.3, -0.6)].map((v) => v.multiplyScalar(H)));
    mesh(new THREE.TubeGeometry(curve, 24, 0.045 * Math.sqrt(r.build), 10), creature ? M.skin : M.acc, hips, [0, 0.05, -torsoD / 2 + 0.02]);
    mesh(sphere(0.07, 14, 10), creature ? M.skin : M.acc, hips, [0, 0.05 + 0.3 * H, -torsoD / 2 - 0.6 * H]);
  }
  if (has("apron")) {
    mesh(box(torsoW * 0.75, torsoH * 0.55 + legLen * 0.4, 0.02, 0.01), M.acc, spine, [0, torsoH * 0.32 - legLen * 0.2, front + 0.02]);
    mesh(box(torsoW * 0.3, torsoH * 0.12, 0.02, 0.01), M.get(r.accentColor), spine, [0, torsoH * 0.18, front + 0.04]);
  }
  const handR = arms.R.hand, handL = arms.L.hand;
  if (has("sword")) {
    const sw = pivot("Sword", handR, [0, -armR * 0.7, 0]);
    sw.rotation.x = Math.PI / 2;
    mesh(cyl(0.02, 0.02, 0.14, 10), M.get("#5c3d2e"), sw, [0, -0.02, 0]);
    mesh(box(0.2, 0.03, 0.04, 0.01), M.acc, sw, [0, 0.06, 0]);
    mesh(box(0.06, 0.62, 0.015, 0.005), M.get("#dee2e6", "metal"), sw, [0, 0.38, 0]);
  }
  if (has("staff") || has("wand")) {
    const wand = has("wand");
    const st = pivot("Staff", has("sword") ? handL : handR, [0, -armR * 0.7, 0]);
    st.rotation.x = wand ? Math.PI / 2.4 : 0;
    const len = wand ? 0.32 : 1.5 * H;
    mesh(cyl(wand ? 0.012 : 0.025, wand ? 0.012 : 0.03, len, 10), M.get(wand ? "#2b2d42" : "#7f5539"), st, [0, wand ? len / 2 : 0.15, 0]);
    if (wand) mesh(new THREE.OctahedronGeometry(0.05), M.get(r.accessoryColor, "glow"), st, [0, len + 0.03, 0]);
    else mesh(sphere(0.09, 20, 16), M.get(r.accessoryColor, "glow"), st, [0, 0.15 + len / 2 + 0.06, 0]);
  }
  if (has("shield")) {
    const sh = pivot("Shield", arms.L.elbow, [armR * 1.6, -armLen * 0.22, 0]);
    mesh(cyl(0.24 * H, 0.24 * H, 0.04, 36), M.acc, sh, [0, 0, 0], [0, 0, Math.PI / 2]);
    mesh(cyl(0.08 * H, 0.08 * H, 0.06, 24), M.get(r.accentColor, "metal"), sh, [0.02, 0, 0], [0, 0, Math.PI / 2]);
  }

  // Rest pose: arms hang slightly away from the body.
  arms.L.shoulder.rotation.z = 0.12;
  arms.R.shoulder.rotation.z = -0.12;
  arms.L.elbow.rotation.x = -0.08;
  arms.R.elbow.rotation.x = -0.08;
  if (has("staff") && !has("wand")) arms.R.elbow.rotation.x = -0.9;

  root.userData.rest = {};
  root.traverse((o) => { if (o.name) root.userData.rest[o.name] = { q: o.quaternion.clone(), p: o.position.clone(), s: o.scale.clone() }; });
  root.userData.height = legLen + footH + torsoH + headR * 2 + 0.1;
  return root;
}
