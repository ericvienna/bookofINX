import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { DURATION, createReveal } from "./reveal.js";

const TURNS = 2; // full turns across the stage, so the figure ends facing front
const FOV = 32;
const DISTANCE = 7.2;
const HEIGHT = 2.6; // target figure height in world units

// Dev-only stand-in so the stage can be checked before the real model is in public/models/.
function standIn() {
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2622, roughness: 0.55, metalness: 0.1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9c4c0, roughness: 0.25, metalness: 0.9 });
  const figure = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.2, 6, 20), dark);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), dark);
  head.position.y = 1.3;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.02), steel);
  blade.position.set(0.1, 0.25, -0.46);
  blade.rotation.z = 0.5;
  const brim = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.3, 28), dark);
  brim.position.y = 1.62;
  figure.add(body, head, blade, brim);
  return figure;
}

// The page's Content Security Policy does not allow blob: URLs, which is how GLTFLoader
// normally reads textures packed inside a .glb. Decode those straight from their bytes
// instead, so the policy stays as strict as it is.
function inlineImages(parser) {
  const viaUrl = parser.loadImageSource.bind(parser);
  parser.loadImageSource = (index, loader) => {
    const source = parser.json.images[index];
    if (source.bufferView === undefined || typeof createImageBitmap === "undefined") {
      return viaUrl(index, loader);
    }
    if (parser.sourceCache[index] === undefined) {
      parser.sourceCache[index] = parser
        .getDependency("bufferView", source.bufferView)
        .then((bytes) =>
          createImageBitmap(new Blob([bytes], { type: source.mimeType }), {
            premultiplyAlpha: "none",
            colorSpaceConversion: "none",
          }),
        )
        .then((bitmap) => {
          const texture = new THREE.Texture(bitmap);
          texture.userData.mimeType = source.mimeType;
          texture.needsUpdate = true;
          return texture;
        });
      return parser.sourceCache[index];
    }
    return parser.sourceCache[index].then((texture) => texture.clone());
  };
  return { name: "INX_inline_images" };
}

export function createModelLayer(stage, { url, yaw = 0 }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50);
  camera.position.set(0, 0, DISTANCE);

  // Green Flames from below, violet and pink embers behind, one warm key so the face reads.
  scene.add(new THREE.HemisphereLight(0xfff4ea, 0x16301f, 1.3));
  const lights = [
    [0xfff0da, 2.2, [2, 3, 4]],
    [0x39ff6a, 1.1, [0, -3, 2.5]],
    [0x7c5cff, 3.0, [-3.5, 2, -3]],
    [0xff4fd8, 1.6, [3.5, 1, -3]],
  ];
  for (const [color, intensity, position] of lights) {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(...position);
    scene.add(light);
  }

  const pivot = new THREE.Group();
  scene.add(pivot);

  // Metal parts of the model need something to reflect, or they render black.
  function attach(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
    pixelRatio = () => renderer.getPixelRatio();
  }

  const layer = { scene, camera, visible: false, invalidate: null, replay: null, attach, resize, update };
  const size = new THREE.Vector3();
  let figure = null;
  let mixer = null;
  let angle = 0;
  let last = 0;
  let reveal = null;
  let revealStart = null; // set on the first frame the figure is on screen
  let pixelRatio = () => 1;
  let viewHeightPx = 800;

  function scalePoints() {
    reveal?.setPixelScale((viewHeightPx * pixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2))));
  }

  function fit() {
    if (!figure) return;
    const viewHeight = 2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const viewWidth = viewHeight * camera.aspect;
    const scale = Math.min(HEIGHT / size.y, (viewWidth * 0.86) / Math.max(size.x, size.z));
    pivot.scale.setScalar(scale);
  }

  function mount(object, clips = []) {
    object.traverse((node) => {
      if (node.isSkinnedMesh) node.frustumCulled = false;
    });
    const box = new THREE.Box3().setFromObject(object, true);
    box.getSize(size);
    object.position.sub(box.getCenter(new THREE.Vector3()));
    object.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    object.rotation.y += yaw;
    figure = object;
    pivot.add(object);
    reveal = createReveal({ height: size.y, radius: Math.max(size.x, size.z) });
    object.traverse((node) => {
      if (node.isMesh) reveal.apply(node);
    });
    pivot.add(reveal.group);
    scene.add(reveal.stars);
    scalePoints();
    if (clips.length) {
      mixer = new THREE.AnimationMixer(object);
      const clip = clips.find((c) => /idle|breath|stand/i.test(c.name)) || clips[0];
      mixer.clipAction(clip).play();
    }
    fit();
    stage.classList.add("is-ready");
    layer.invalidate?.();
  }

  new GLTFLoader().register(inlineImages).load(
    url,
    (gltf) => mount(gltf.scene, gltf.animations),
    undefined,
    () => {
      if (import.meta.env.DEV) mount(standIn());
      else stage.hidden = true; // no model published: fall back to the plain book
    },
  );

  function resize(width, height) {
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    viewHeightPx = height;
    scalePoints();
    fit();
  }

  // Called once per drawn frame. Scroll position sets the turn; the figure leaves with the stage.
  function update(now, reduced) {
    const rect = stage.getBoundingClientRect();
    const viewport = window.innerHeight;
    layer.visible = Boolean(figure) && !stage.hidden && rect.bottom > 0;
    if (!layer.visible) {
      last = now;
      return;
    }
    const travel = Math.max(rect.height - viewport, 1);
    const progress = THREE.MathUtils.clamp(-rect.top / travel, 0, 1);
    const target = progress * TURNS * Math.PI * 2;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    angle = reduced ? target : angle + (target - angle) * (1 - Math.exp(-dt * 7));
    pivot.rotation.y = angle;
    if (reveal) {
      if (revealStart === null) revealStart = now;
      const seconds = reduced ? DURATION : (now - revealStart) / 1000;
      const state = reveal.set(seconds, reduced ? 0 : now / 1000);
      camera.position.z = DISTANCE * (1.12 - 0.12 * state.push);
    }
    const unitsPerPixel = (2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / viewport;
    pivot.position.y = 0.12 + Math.max(0, viewport - rect.bottom) * unitsPerPixel;
    if (mixer && !reduced) mixer.update(dt);
  }

  layer.replay = () => {
    revealStart = null;
    layer.invalidate?.();
  };
  window.addEventListener("scroll", () => layer.invalidate?.(), { passive: true });
  return layer;
}
