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
export function inlineImages(parser) {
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

// Smoke in front of the figure: a screen-filling veil drawn last, so wisps cross his feet and
// the edges of the frame. Dark and thin, it deepens the scene without hiding him.
function frontSmoke() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uAmount: { value: 1 }, uAspect: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime, uAmount, uAspect;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + 11.7; a *= .5; } return v; }
      void main(){
        vec2 p = vec2(vUv.x * uAspect, vUv.y);
        float t = uTime * .035;
        vec2 warp = vec2(fbm(p * 1.4 + vec2(0., -t)), fbm(p * 1.4 + vec2(5.2, -t * 1.3)));
        float body = fbm(p * 2.1 + warp * 1.6 + vec2(t * .6, -t * 1.8));
        float wisps = smoothstep(.34, .74, body);
        // thick along the floor and the corners, thin where the face is
        float floorBand = smoothstep(.62, .02, vUv.y);
        float corners = smoothstep(.25, .95, length((vUv - vec2(.5, .55)) * vec2(1.15, 1.)));
        float face = 1. - .75 * smoothstep(.34, .0, length((vUv - vec2(.5, .62)) * vec2(uAspect * .9, 1.)));
        float density = wisps * (floorBand * 1.15 + corners * .8) * face * uAmount;
        vec3 color = mix(vec3(.012, .02, .016), vec3(.07, .34, .17), body * body * floorBand);
        gl_FragColor = vec4(color, clamp(density, 0., .9));
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 999;
  return mesh;
}

export function createModelLayer(stage, { url, yaw = 0, dock = null, work = null, onProgress = null, onSettled = null }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50);
  camera.position.set(0, 0, DISTANCE);

  // Green Flames from below, violet and pink embers behind, one warm key so the face reads.
  // Low key: most of the figure falls into shadow and the coloured rims carve him out.
  scene.add(new THREE.HemisphereLight(0xcfd8d0, 0x07140c, 0.42));
  const lights = [
    [0xffe9cf, 1.15, [2.2, 3.4, 3.6]],
    [0x39ff6a, 1.7, [0, -3, 2.2]],
    [0x7c5cff, 3.4, [-3.5, 2, -3]],
    [0xff4fd8, 1.5, [3.5, 1, -3]],
  ];
  for (const [color, intensity, position] of lights) {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(...position);
    scene.add(light);
  }

  const pivot = new THREE.Group();
  scene.add(pivot);
  const smoke = frontSmoke();
  scene.add(smoke);

  // Metal parts of the model need something to reflect, or they render black.
  function attach(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.22;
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
  let revealStart = null; // set on the first frame after the page lets the show begin
  let armed = false;
  let baseScale = 1;
  let scrollPrev = window.scrollY;
  let velocity = 0; // smoothed scroll speed, signed, about -1..1
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const place = { x: 0, y: 0.12, k: 1 }; // where the figure sits now: centre stage or the dock
  let pixelRatio = () => 1;
  let viewHeightPx = 800;

  function scalePoints() {
    reveal?.setPixelScale((viewHeightPx * pixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2))));
  }

  function fit() {
    if (!figure) return;
    const viewHeight = 2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const viewWidth = viewHeight * camera.aspect;
    baseScale = Math.min(HEIGHT / size.y, (viewWidth * 0.86) / Math.max(size.x, size.z));
    pivot.scale.setScalar(baseScale * place.k);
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
    onSettled?.(true);
    layer.invalidate?.();
  }

  new GLTFLoader().register(inlineImages).load(
    url,
    (gltf) => mount(gltf.scene, gltf.animations),
    (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    },
    () => {
      if (import.meta.env.DEV) mount(standIn());
      else {
        stage.hidden = true; // no model published: fall back to the plain book
        onSettled?.(false);
      }
    },
  );

  function resize(width, height) {
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    smoke.material.uniforms.uAspect.value = camera.aspect;
    viewHeightPx = height;
    scalePoints();
    fit();
  }

  // Called once per drawn frame. Scroll sets the turn. On wide screens the figure then moves to
  // a dock beside The Work and stays there; on phones it leaves with the stage.
  function update(now, reduced) {
    const rect = stage.getBoundingClientRect();
    const viewport = window.innerHeight;
    const slot = dock && dock.offsetParent !== null ? dock.getBoundingClientRect() : null;
    const onStage = !stage.hidden && rect.bottom > 0;
    const onDock = Boolean(slot) && slot.bottom > 0 && slot.top < viewport;
    layer.visible = Boolean(figure) && !stage.hidden && (onStage || onDock);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const scrollNow = window.scrollY;
    const speed = dt > 0 ? THREE.MathUtils.clamp((scrollNow - scrollPrev) / dt / 2600, -1, 1) : 0;
    scrollPrev = scrollNow;
    if (!layer.visible) return;
    const ease = (rate) => (reduced ? 1 : 1 - Math.exp(-dt * rate));
    velocity = reduced ? 0 : velocity + (speed - velocity) * ease(6);
    pointer.x += (pointer.tx - pointer.x) * ease(4);
    pointer.y += (pointer.ty - pointer.y) * ease(4);

    const unitsPerPixel = (2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / viewport;
    const travel = Math.max(rect.height - viewport, 1);
    const progress = THREE.MathUtils.clamp(-rect.top / travel, 0, 1);
    let turn = progress * TURNS * Math.PI * 2;
    const goal = { x: 0, y: 0.12, k: 1 };
    let hero = THREE.MathUtils.clamp(rect.bottom / viewport, 0, 1); // 1 on the hero, 0 once it has gone
    if (slot) {
      // Blend from centre stage to the dock while the stage's last screen scrolls away.
      const blend = THREE.MathUtils.smoothstep(viewport - rect.bottom, 0, viewport * 0.7);
      const k = THREE.MathUtils.clamp((slot.height * 0.62 * unitsPerPixel) / HEIGHT, 0.35, 0.8);
      goal.x = THREE.MathUtils.lerp(0, (slot.left + slot.width / 2 - window.innerWidth / 2) * unitsPerPixel, blend);
      goal.y = THREE.MathUtils.lerp(0.12, (viewport / 2 - (slot.top + slot.height * 0.47)) * unitsPerPixel, blend);
      goal.k = THREE.MathUtils.lerp(1, k, blend);
      hero = 1 - blend;
      if (work) {
        const box = work.getBoundingClientRect();
        turn += THREE.MathUtils.clamp(-box.top / Math.max(box.height - viewport, 1), 0, 1) * Math.PI * 2;
      }
    } else {
      goal.y += Math.max(0, viewport - rect.bottom) * unitsPerPixel;
    }
    place.x += (goal.x - place.x) * ease(9);
    place.y += (goal.y - place.y) * ease(slot ? 9 : 60);
    place.k += (goal.k - place.k) * ease(9);
    angle += (turn - angle) * ease(7);
    pivot.position.set(place.x, place.y, 0);
    pivot.scale.setScalar(baseScale * place.k);
    pivot.rotation.set(-velocity * 0.07, angle + pointer.x * 0.3, 0);
    camera.position.x = -pointer.x * 0.22;
    camera.position.y = pointer.y * 0.12;
    smoke.material.uniforms.uTime.value = reduced ? 0 : now / 1000;
    smoke.material.uniforms.uAmount.value = 0.25 + 0.75 * hero;
    if (reveal) {
      const half = (size.y * baseScale * place.k) / 2;
      reveal.setBounds(place.y - half, place.y + half);
      if (armed && revealStart === null) revealStart = now;
      const seconds = reduced ? DURATION : revealStart === null ? 0 : (now - revealStart) / 1000;
      const state = reveal.set(seconds, reduced ? 0 : now / 1000, Math.abs(velocity));
      camera.position.z = DISTANCE * (1.12 - 0.12 * state.push);
    }
    if (mixer && !reduced) mixer.update(dt);
  }

  // The page calls this when its loader has cleared, so the reveal is seen from the start.
  layer.arm = () => {
    armed = true;
    layer.invalidate?.();
  };
  if (window.matchMedia("(pointer: fine)").matches) {
    window.addEventListener(
      "pointermove",
      (event) => {
        pointer.tx = (event.clientX / window.innerWidth) * 2 - 1;
        pointer.ty = (event.clientY / window.innerHeight) * 2 - 1;
      },
      { passive: true },
    );
  }
  layer.replay = () => {
    revealStart = null;
    layer.invalidate?.();
  };
  window.addEventListener("scroll", () => layer.invalidate?.(), { passive: true });
  return layer;
}
