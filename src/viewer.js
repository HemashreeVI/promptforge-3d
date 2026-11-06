// The 3D stage: renderer, lights, camera, ground, the spawn effect, and exports.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildCharacter } from "./character/builder.js";
import { buildClips } from "./character/animations.js";

export class Viewer {
  constructor(canvas) {
    this.canvas = canvas;
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: true }));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = (this.scene = new THREE.Scene());
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.05, 100);
    this.camera.position.set(1.6, 1.6, 5.2);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 1, 0);
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 12;
    this.controls.maxPolarAngle = Math.PI * 0.53;
    this.controls.autoRotateSpeed = 2.2;

    const key = new THREE.DirectionalLight(0xfff1e0, 2.4);
    key.position.set(2.5, 5, 3.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = key.shadow.camera.bottom = -3;
    key.shadow.camera.right = key.shadow.camera.top = 3;
    key.shadow.bias = -0.0004;
    key.shadow.radius = 6;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8f7bff, 2.2);
    rim.position.set(-3, 3, -4);
    scene.add(rim);
    scene.add(new THREE.HemisphereLight(0xc8c0ff, 0x2a1f2f, 0.6));

    // Ground: a soft disc that catches the shadow, with a glowing ring.
    const ground = new THREE.Mesh(new THREE.CircleGeometry(2.2, 64), new THREE.ShadowMaterial({ opacity: 0.35 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const ring = (this.ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.12, 96), new THREE.MeshBasicMaterial({ color: 0xff7a59, transparent: true, opacity: 0.55 })));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.002;
    scene.add(ring);
    this.sparks = this.#makeSparks();
    scene.add(this.sparks);

    this.clock = new THREE.Clock();
    this.mixer = null;
    this.character = null;
    this.hdModel = null;
    this.spawnT = 1;
    this.currentMove = "idle";

    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    renderer.setAnimationLoop(() => this.#tick());
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  #makeSparks() {
    const n = 160, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) vel.push(new THREE.Vector3());
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.05, color: 0xffc857, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    p.userData.vel = vel;
    return p;
  }
  #burst() {
    const pos = this.sparks.geometry.attributes.position, vel = this.sparks.userData.vel;
    for (let i = 0; i < vel.length; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * 0.6;
      pos.setXYZ(i, Math.cos(a) * r, Math.random() * 0.2, Math.sin(a) * r);
      vel[i].set(Math.cos(a) * (0.5 + Math.random()), 1.5 + Math.random() * 2.5, Math.sin(a) * (0.5 + Math.random()));
    }
    pos.needsUpdate = true;
    this.sparks.material.opacity = 1;
  }

  /** Build (or rebuild) the stylised character from a recipe. */
  setRecipe(recipe, { pop = true } = {}) {
    const prevMove = this.currentMove;
    if (this.character) {
      this.scene.remove(this.character);
      this.character.traverse((o) => o.geometry?.dispose());
    }
    const c = (this.character = buildCharacter(recipe));
    this.scene.add(c);
    this.mixer = new THREE.AnimationMixer(c);
    this.clips = buildClips(c);
    c.animations = this.clips;
    this.action = null;
    this.play(pop ? recipe.animation : prevMove, 0);
    // Frame the camera on the new height.
    const h = c.userData.height;
    this.controls.target.set(0, h * 0.5, 0);
    if (pop) {
      // Pull the camera back far enough to fit the whole character (taller ones need more room).
      const fit = (h * 0.5 * 1.3) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) + 0.4;
      const dir = this.camera.position.clone().sub(this.controls.target).normalize();
      this.camera.position.copy(this.controls.target).addScaledVector(dir, fit);
      this.spawnT = 0;
      this.spawnStart = performance.now();
      this.#burst();
    }
    this.showHD(false);
  }

  play(name, fade = 0.35) {
    if (!this.mixer) return;
    const clip = this.clips.find((c) => c.name === name) || this.clips[0];
    const next = this.mixer.clipAction(clip);
    if (this.action === next) return;
    next.reset().play();
    if (this.action && fade) this.action.crossFadeTo(next, fade, false);
    else if (this.action) this.action.stop();
    this.action = next;
    this.currentMove = clip.name;
  }

  setAutoRotate(on) { this.controls.autoRotate = on; }

  #tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.mixer?.update(dt);
    if (this.character && this.spawnT < 1) {
      // real time, so a slow device still finishes the pop-in facing the camera
      this.spawnT = Math.min(1, (performance.now() - this.spawnStart) / 650);
      const t = this.spawnT;
      // elastic pop-in
      const s = t === 1 ? 1 : 1 - Math.pow(2, -10 * t) * Math.cos(t * 10 * 0.9);
      this.character.scale.setScalar(Math.max(0.001, s));
      this.character.rotation.y = (1 - t) * (1 - t) * Math.PI * 1.5;
    }
    if (this.sparks.material.opacity > 0) {
      const pos = this.sparks.geometry.attributes.position, vel = this.sparks.userData.vel;
      for (let i = 0; i < vel.length; i++) {
        vel[i].y -= 4 * dt;
        pos.setXYZ(i, pos.getX(i) + vel[i].x * dt, Math.max(0, pos.getY(i) + vel[i].y * dt), pos.getZ(i) + vel[i].z * dt);
      }
      pos.needsUpdate = true;
      this.sparks.material.opacity = Math.max(0, this.sparks.material.opacity - dt * 1.3);
    }
    this.ring.material.opacity = 0.35 + Math.sin(performance.now() / 600) * 0.15;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /* ---------------- HD model */
  async loadHD(url) {
    const gltf = await new GLTFLoader().loadAsync(url);
    if (this.hdModel) this.scene.remove(this.hdModel);
    const m = (this.hdModel = gltf.scene);
    // Scale to the same height as the stylised character and stand it on the ground.
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
    const target = this.character?.userData.height || 2;
    m.scale.setScalar(target / Math.max(size.y, 1e-3));
    const box2 = new THREE.Box3().setFromObject(m), c = box2.getCenter(new THREE.Vector3());
    m.position.set(-c.x, -box2.min.y, -c.z);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(m);
    this.showHD(true);
  }
  showHD(on) {
    this.hdOn = on && !!this.hdModel;
    if (this.hdModel) this.hdModel.visible = this.hdOn;
    if (this.character) this.character.visible = !this.hdOn;
  }

  /* ---------------- exports */
  async exportGLB(name) {
    const obj = this.hdOn ? this.hdModel : this.character;
    if (!obj) return;
    const saved = obj.scale.clone(), rot = obj.rotation.y;
    obj.scale.setScalar(1);
    obj.rotation.y = 0;
    this.mixer?.stopAllAction(); // export from the rest pose
    const data = await new GLTFExporter().parseAsync(obj, { binary: true, animations: this.hdOn ? [] : this.clips });
    obj.scale.copy(saved);
    obj.rotation.y = rot;
    this.action = null;
    this.play(this.currentMove, 0);
    download(new Blob([data], { type: "model/gltf-binary" }), `${slug(name)}.glb`);
  }

  screenshot(name) {
    this.renderer.render(this.scene, this.camera);
    this.canvas.toBlob((b) => b && download(b, `${slug(name)}.png`), "image/png");
  }

  /** Record one full turn around the character as a WebM video. */
  recordTurntable(name, seconds = 6, onDone) {
    if (!this.canvas.captureStream || typeof MediaRecorder === "undefined") {
      onDone?.(new Error("Video recording is not supported in this browser."));
      return;
    }
    const stream = this.canvas.captureStream(30);
    const type = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6e6 } : {});
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const wasAuto = this.controls.autoRotate, speed = this.controls.autoRotateSpeed;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 60 / seconds; // 2 = 30s per turn
    rec.onstop = () => {
      this.controls.autoRotate = wasAuto;
      this.controls.autoRotateSpeed = speed;
      const ext = (rec.mimeType || "video/webm").includes("mp4") ? "mp4" : "webm";
      download(new Blob(chunks, { type: rec.mimeType || "video/webm" }), `${slug(name)}-turntable.${ext}`);
      onDone?.();
    };
    rec.start();
    setTimeout(() => rec.stop(), seconds * 1000);
  }
}

function slug(s) { return (s || "character").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "character"; }
function download(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
