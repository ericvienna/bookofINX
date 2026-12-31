// The Yard in 3D: real container models stacked from the record. Loaded only if the model file
// is present; otherwise the plain CSS stack stays. The hidden CSS boxes remain the keyboard and
// screen-reader controls, so this layer is presentation only.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { inlineImages } from "./model.js";

const LENGTH = 10; // every container is scaled to this length; height and depth follow the model

function label(entry, sealed) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 400;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.textBaseline = "top";
  ctx.font = "700 190px ui-monospace, Menlo, Consolas, monospace";
  ctx.fillText(`#${entry.id}`, 28, 18);
  ctx.font = "500 44px ui-monospace, Menlo, Consolas, monospace";
  ctx.textAlign = "right";
  const title = entry.title.replace(/ INTERNAL$/, "").replace(/^Q\d+ /, "").toUpperCase();
  const words = title.split(" ");
  const lines = [""];
  for (const word of words) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width > 430 && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  lines.slice(0, 3).forEach((line, i) => ctx.fillText(line, 996, 40 + i * 56));
  ctx.textAlign = "left";
  ctx.font = "700 46px ui-monospace, Menlo, Consolas, monospace";
  const stamp = sealed ? "SEALED" : "DRAFT";
  const width = ctx.measureText(stamp).width + 44;
  if (sealed) {
    ctx.fillStyle = "#39ff6a";
    ctx.fillRect(28, 290, width, 78);
    ctx.fillStyle = "#06140b";
  } else {
    ctx.setLineDash([14, 10]);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.strokeRect(30, 292, width, 74);
  }
  ctx.fillText(stamp, 50, 306);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function mountYard3d({ root, scene: host, entries, slots, paint, show }) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const buttons = [...host.querySelectorAll(".cbox")];

  new GLTFLoader().register(inlineImages).load("./models/container.glb", (gltf) => {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      return; // no WebGL: the CSS stack stays
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.domElement.className = "yard-canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xf2efe6, 0x0c1a10, 0.9));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
    key.position.set(6, 12, 10);
    const rim = new THREE.DirectionalLight(0x39ff6a, 1.6);
    rim.position.set(-10, 4, -8);
    const violet = new THREE.DirectionalLight(0x7c5cff, 1.2);
    violet.position.set(10, 2, -10);
    scene.add(key, rim, violet);

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 200);
    const rig = new THREE.Group(); // the whole stack; it tilts toward the pointer
    scene.add(rig);

    // Normalise the model: long axis along X, sitting on its base, LENGTH units long.
    const source = gltf.scene;
    const box = new THREE.Box3().setFromObject(source);
    const size = box.getSize(new THREE.Vector3());
    const template = new THREE.Group();
    template.add(source);
    source.position.sub(box.getCenter(new THREE.Vector3()));
    if (size.z > size.x) {
      template.rotation.y = Math.PI / 2;
      [size.x, size.z] = [size.z, size.x];
    }
    const scale = LENGTH / size.x;
    const H = size.y * scale;
    const D = size.z * scale;

    const items = entries.map((entry, index) => {
      const [column, row, driftX, driftZ] = slots[index];
      const sealed = entry.status === "anchored";
      const holder = new THREE.Group();
      const body = template.clone(true);
      body.scale.setScalar(scale);
      const tint = new THREE.Color(paint[index % paint.length]);
      tint.multiplyScalar(sealed ? 0.9 : 0.7);
      if (!sealed) tint.lerp(new THREE.Color(0x2c2f2e), 0.3);
      const materials = [];
      body.traverse((node) => {
        if (!node.isMesh) return;
        node.material = node.material.clone();
        node.material.color.copy(tint);
        node.material.metalness = Math.min(node.material.metalness, 0.35);
        if (sealed) {
          node.material.emissive = new THREE.Color(0x0f8a3c);
          node.material.emissiveIntensity = 0.22;
        }
        materials.push(node.material);
      });
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(LENGTH * 0.9, LENGTH * 0.9 * (400 / 1024)),
        new THREE.MeshBasicMaterial({ map: label(entry, sealed), transparent: true, depthWrite: false, toneMapped: false }),
      );
      sign.position.set(0, 0.05, D / 2 + 0.06);
      holder.add(body, sign);
      const home = new THREE.Vector3(column * (LENGTH / 2 + 0.12) + driftX, row * (H + 0.04) + H / 2, driftZ);
      holder.position.copy(home).setY(home.y + 26 + index * 3);
      holder.userData = { index, home, lift: 0, dim: 0, tint, materials, sign, landed: reduced.matches ? 1 : 0, delay: index * 0.13 };
      rig.add(holder);
      return holder;
    });
    rig.position.y = -(H * 1.5 + 0.04);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(LENGTH * 1.25, 48),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.scale.set(1, 0.62, 1);
    rig.add(ground);

    host.append(renderer.domElement);
    root.classList.add("has-3d");

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(2, 2);
    const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
    let hovered = -1;
    let focused = -1;
    let selected = 0;
    let started = null;
    let visible = false;
    let frame = 0;
    let last = 0;

    function resize() {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Pull back far enough that the stack fits both ways.
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = Math.max((H * 3 + 3) / (2 * half), (LENGTH * 2.25) / (2 * half * camera.aspect)) * 1.12;
      camera.position.set(distance * 0.52, distance * 0.3, distance * 0.8);
      camera.lookAt(0, 0.2, 0);
      camera.updateProjectionMatrix();
      request();
    }

    function draw(now) {
      frame = 0;
      const dt = Math.min((now - last) / 1000 || 0.016, 0.1);
      last = now;
      if (started === null) started = now;
      const still = reduced.matches;
      const ease = (rate) => (still ? 1 : 1 - Math.exp(-dt * rate));
      tilt.x += (tilt.tx - tilt.x) * ease(4);
      tilt.y += (tilt.ty - tilt.y) * ease(4);
      rig.rotation.set(tilt.y * 0.09, tilt.x * 0.22, 0);
      const active = hovered >= 0 ? hovered : focused;
      let moving = Math.abs(tilt.tx - tilt.x) + Math.abs(tilt.ty - tilt.y) > 0.002;
      for (const item of items) {
        const data = item.userData;
        const t = still ? 1 : THREE.MathUtils.clamp(((now - started) / 1000 - data.delay) / 0.9, 0, 1);
        data.landed = 1 - Math.pow(1 - t, 4); // a heavy drop that settles
        const liftGoal = data.index === active ? 1 : data.index === selected ? 0.45 : 0;
        const dimGoal = active >= 0 && data.index !== active ? 1 : 0;
        data.lift += (liftGoal - data.lift) * ease(8);
        data.dim += (dimGoal - data.dim) * ease(8);
        item.position.set(data.home.x, data.home.y + (1 - data.landed) * 30 + data.lift * 0.25, data.home.z + data.lift * 2.4);
        const shade = 1 - data.dim * 0.6;
        for (const material of data.materials) material.color.copy(data.tint).multiplyScalar(shade);
        data.sign.material.opacity = t * (1 - data.dim * 0.55);
        if (t < 1 || Math.abs(liftGoal - data.lift) > 0.002 || Math.abs(dimGoal - data.dim) > 0.002) moving = true;
      }
      renderer.render(scene, camera);
      if (moving && visible) request();
    }

    function request() {
      if (!frame && visible) frame = requestAnimationFrame(draw);
    }

    function pick(event) {
      const rect = host.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(items, true)[0];
      let node = hit?.object;
      while (node && node.userData.index === undefined) node = node.parent;
      return node ? node.userData.index : -1;
    }

    host.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      const rect = host.getBoundingClientRect();
      tilt.tx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      tilt.ty = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      hovered = pick(event);
      host.classList.toggle("is-pointing", hovered >= 0);
      request();
    });
    host.addEventListener("pointerleave", () => {
      hovered = -1;
      tilt.tx = 0;
      tilt.ty = 0;
      host.classList.remove("is-pointing");
      request();
    });
    host.addEventListener("click", (event) => {
      const index = pick(event);
      if (index < 0) return;
      show(index);
    });
    buttons.forEach((button, index) => {
      button.addEventListener("focus", () => ((focused = index), request()));
      button.addEventListener("blur", () => ((focused = -1), request()));
    });
    new MutationObserver(() => {
      selected = buttons.findIndex((button) => button.getAttribute("aria-pressed") === "true");
      request();
    }).observe(host, { attributes: true, subtree: true, attributeFilter: ["aria-pressed"] });

    new ResizeObserver(resize).observe(host);
    new IntersectionObserver(
      (seen) => {
        visible = seen.some((item) => item.isIntersecting);
        if (visible) request();
        else started ??= null;
      },
      { threshold: 0.2 },
    ).observe(host);
    resize();
  });
}
