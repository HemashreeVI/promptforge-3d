// Procedural animation clips. Each move is a function of time that returns
// joint rotations; we sample it into a regular THREE.AnimationClip so it plays
// through AnimationMixer and also exports inside the .glb file.
import * as THREE from "three";

const TAU = Math.PI * 2;
const FPS = 30;

// Each pose function gets t in [0, 1) over the loop and returns
// { Joint: [rx, ry, rz] } offsets added to the rest pose, plus optional
// hips: [x, y, z] offset and mouth: openness (0..1).
const MOVES = {
  idle: {
    duration: 4,
    pose: (t) => {
      const b = Math.sin(t * TAU);
      return {
        Chest: [b * 0.025, 0, 0],
        Head: [Math.sin(t * TAU * 2) * 0.03, Math.sin(t * TAU) * 0.25, 0],
        ShoulderL: [0, 0, b * 0.04],
        ShoulderR: [0, 0, -b * 0.04],
        hips: [0, b * 0.01, 0],
      };
    },
  },
  wave: {
    duration: 1.6,
    pose: (t) => {
      const w = Math.sin(t * TAU * 2);
      return {
        ShoulderR: [0, 0, -2.6],
        ElbowR: [0, 0, 0.1 + w * 0.35],
        ShoulderL: [0, 0, 0.05],
        Head: [0.05, -0.15, -0.08],
        Chest: [0, 0, 0.05],
        hips: [0, Math.abs(Math.sin(t * TAU)) * 0.01, 0],
      };
    },
  },
  walk: {
    duration: 1.1,
    pose: (t) => {
      const s = Math.sin(t * TAU), c = Math.cos(t * TAU);
      return {
        LegL: [-s * 0.55, 0, 0],
        LegR: [s * 0.55, 0, 0],
        KneeL: [Math.max(0, c) * 0.8, 0, 0],
        KneeR: [Math.max(0, -c) * 0.8, 0, 0],
        ShoulderL: [s * 0.5, 0, 0],
        ShoulderR: [-s * 0.5, 0, 0],
        ElbowL: [-0.3, 0, 0],
        ElbowR: [-0.3, 0, 0],
        Spine: [0.05, s * 0.08, 0],
        Head: [0, -s * 0.06, 0],
        hips: [0, Math.abs(Math.sin(t * TAU)) * 0.05 - 0.02, 0],
      };
    },
  },
  dance: {
    duration: 1.6,
    pose: (t) => {
      const s = Math.sin(t * TAU), d = Math.sin(t * TAU * 2);
      return {
        Spine: [0, s * 0.25, s * 0.12],
        Chest: [0, 0, -s * 0.1],
        Head: [Math.abs(d) * 0.15 - 0.05, -s * 0.2, s * 0.1],
        ShoulderL: [0, 0, 2.3 + d * 0.35],
        ShoulderR: [0, 0, -2.3 + d * 0.35],
        ElbowL: [0, 0, 0.6 + d * 0.3],
        ElbowR: [0, 0, -0.6 + d * 0.3],
        LegL: [-Math.max(0, d) * 0.3, 0, 0.08],
        LegR: [-Math.max(0, -d) * 0.3, 0, -0.08],
        KneeL: [Math.max(0, d) * 0.6, 0, 0],
        KneeR: [Math.max(0, -d) * 0.6, 0, 0],
        hips: [s * 0.06, -Math.abs(d) * 0.05, 0],
      };
    },
  },
  jump: {
    duration: 1.3,
    pose: (t) => {
      // crouch (0-0.25), launch and air (0.25-0.75), land (0.75-1)
      const crouch = t < 0.25 ? Math.sin((t / 0.25) * Math.PI / 2) : t > 0.8 ? Math.sin(((1 - t) / 0.2) * Math.PI) * 0.7 : 0;
      const air = t >= 0.25 && t <= 0.8 ? Math.sin(((t - 0.25) / 0.55) * Math.PI) : 0;
      return {
        LegL: [-crouch * 0.7 - air * 0.2, 0, 0],
        LegR: [-crouch * 0.7 - air * 0.4, 0, 0],
        KneeL: [crouch * 1.3 + air * 0.4, 0, 0],
        KneeR: [crouch * 1.3 + air * 0.8, 0, 0],
        Spine: [crouch * 0.3, 0, 0],
        Head: [-crouch * 0.2 - air * 0.15, 0, 0],
        ShoulderL: [crouch * 0.6, 0, air * 2.4],
        ShoulderR: [crouch * 0.6, 0, -air * 2.4],
        hips: [0, -crouch * 0.22 + air * 0.55, 0],
      };
    },
  },
  talk: {
    duration: 2.4,
    pose: (t) => {
      const s = Math.sin(t * TAU), g = Math.sin(t * TAU * 2);
      const words = Math.max(0, Math.sin(t * TAU * 6) * Math.sin(t * TAU * 1.5 + 0.6));
      return {
        Head: [Math.sin(t * TAU * 3) * 0.06, s * 0.15, s * 0.05],
        Chest: [0, s * 0.06, 0],
        ShoulderR: [-0.5 - g * 0.15, 0, -0.25],
        ElbowR: [-1.1 - g * 0.25, 0, 0],
        ShoulderL: [-0.3 + g * 0.12, 0, 0.25],
        ElbowL: [-0.9 + g * 0.2, 0, 0],
        hips: [0, 0, 0],
        mouth: words,
      };
    },
  },
};

export const MOVE_NAMES = Object.keys(MOVES);

const JOINTS = ["Spine", "Chest", "Neck", "Head", "ShoulderL", "ElbowL", "ShoulderR", "ElbowR", "LegL", "KneeL", "LegR", "KneeR"];

// Build every clip for one character. Every clip writes every joint (falling back
// to the rest pose), so switching moves never leaves a limb stuck mid-pose.
export function buildClips(character) {
  const rest = character.userData.rest;
  const e = new THREE.Euler(), q = new THREE.Quaternion();
  const clips = [];
  for (const [name, move] of Object.entries(MOVES)) {
    const frames = Math.round(move.duration * FPS);
    const times = [];
    const rot = Object.fromEntries(JOINTS.filter((j) => rest[j]).map((j) => [j, []]));
    const hipsPos = [], mouthScale = [];
    for (let f = 0; f <= frames; f++) {
      const t = f / frames;
      times.push(t * move.duration);
      const p = move.pose(t % 1);
      for (const j of Object.keys(rot)) {
        const off = p[j] || [0, 0, 0];
        e.set(off[0], off[1], off[2]);
        q.copy(rest[j].q).multiply(new THREE.Quaternion().setFromEuler(e));
        rot[j].push(q.x, q.y, q.z, q.w);
      }
      const hp = rest.Hips.p, ho = p.hips || [0, 0, 0];
      hipsPos.push(hp.x + ho[0], hp.y + ho[1], hp.z + ho[2]);
      const m = p.mouth || 0;
      mouthScale.push(1 + m * 0.25, 1 + m * 1.8, 1);
    }
    const tracks = Object.entries(rot).map(([j, v]) => new THREE.QuaternionKeyframeTrack(`${j}.quaternion`, times, v));
    tracks.push(new THREE.VectorKeyframeTrack("Hips.position", times, hipsPos));
    if (rest.Mouth) tracks.push(new THREE.VectorKeyframeTrack("Mouth.scale", times, mouthScale));
    clips.push(new THREE.AnimationClip(name, move.duration, tracks));
  }
  return clips;
}
