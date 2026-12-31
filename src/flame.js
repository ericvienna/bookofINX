import * as THREE from "three";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform float uMotion;
uniform float uOctaves;

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

// Gradient noise with a quintic fade: no grid blocks, unlike value noise.
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash2(i), f);
  float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.7 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbmN(vec2 p, float octaves) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) {
    if (float(i) >= octaves) break;
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);
  float t = uTime * uMotion * 0.4;

  // Two-stage domain warp: the smoke folds and curls instead of sliding upward as one sheet.
  vec2 q = vec2(
    fbmN(p * 1.5 + vec2(0.0, -t * 0.10), 3.0),
    fbmN(p * 1.5 + vec2(5.2, 1.3 - t * 0.13), 3.0)
  );
  vec2 r = vec2(
    fbmN(p * 2.0 + 2.6 * q + vec2(1.7, 9.2 - t * 0.21), 3.0),
    fbmN(p * 2.0 + 2.6 * q + vec2(8.3, 2.8 - t * 0.17), 3.0)
  );
  float body = fbmN(vec2(p.x * 2.3, p.y * 1.6 - t * 0.30) + 2.0 * r, uOctaves);
  float fine = fbmN(vec2(p.x * 6.5, p.y * 3.4 - t * 0.48) + 3.2 * r, uOctaves);
  float wisps = 1.0 - abs(2.0 * fine - 1.0);

  float rise = pow(clamp(1.0 - uv.y, 0.0, 1.0), 0.72);
  float flame = (body * 0.74 + wisps * 0.2 + (r.x - 0.5) * 0.3) * (0.18 + rise * 1.4);
  flame = smoothstep(0.2, 0.8, flame);

  vec3 black = vec3(0.027, 0.024, 0.031);
  vec3 green = vec3(0.224, 1.000, 0.416);
  vec3 violet = vec3(0.486, 0.361, 1.000);

  vec3 col = black;
  col = mix(col, violet * 0.5, smoothstep(0.04, 0.3, flame));
  col = mix(col, green * 0.6, smoothstep(0.24, 0.6, flame));
  col = mix(col, vec3(0.72, 1.0, 0.78), smoothstep(0.64, 0.97, flame) * 0.5);
  // Light and shadow inside the plume, from the warp field.
  col *= mix(0.62, 1.18, smoothstep(0.25, 0.75, r.y));
  col *= mix(0.8, 1.0, wisps);

  float edge = smoothstep(0.12, 0.78, abs(uv.x - 0.5) * 1.7);
  col *= mix(0.34, 1.05, edge);

  float vignette = smoothstep(1.2, 0.32, length((uv - 0.5) * vec2(aspect, 1.0)));
  col *= mix(0.7, 1.0, vignette);

  gl_FragColor = vec4(col, 1.0);
}
`;

// Embers: real point sprites over the smoke. Small sharp ones read as far, large soft ones as near.
const EMBER_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uMotion;
uniform float uDpr;
uniform vec2 uRes;
varying float vLife;
varying float vHue;
varying float vTwinkle;
varying float vDepth;
void main() {
  float t = uTime * uMotion;
  float depth = fract(aSeed.x * 7.31 + aSeed.z * 3.7);
  depth *= depth;
  float span = mix(0.3, 1.05, aSeed.w);
  float speed = mix(0.012, 0.034, aSeed.z) * mix(0.7, 1.5, depth);
  float life = fract(aSeed.y + t * speed / span);
  float sway = sin(t * 0.3 * (0.6 + aSeed.w) + aSeed.y * 40.0) * 0.04 + sin(t * 0.8 + aSeed.z * 30.0) * 0.008;
  float x = aSeed.x + sway * (0.35 + life);
  float y = -0.05 + life * span;
  gl_Position = vec4(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = mix(3.0, 30.0, depth) * (1.0 - 0.5 * life) * uDpr * clamp(uRes.y / 850.0, 0.75, 1.3);
  vLife = life;
  vHue = aSeed.z;
  vDepth = depth;
  vTwinkle = 0.7 + 0.3 * sin(t * (2.0 + aSeed.w * 5.0) + aSeed.x * 90.0);
}
`;

const EMBER_FRAG = /* glsl */ `
precision highp float;
varying float vLife;
varying float vHue;
varying float vTwinkle;
varying float vDepth;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  vec3 green = vec3(0.224, 1.000, 0.416);
  vec3 pink = vec3(1.000, 0.310, 0.847);
  vec3 violet = vec3(0.486, 0.361, 1.000);
  vec3 tint = vHue < 0.3 ? green : mix(pink, violet, fract(vHue * 3.7));
  float core = smoothstep(mix(0.3, 0.75, vDepth), 0.0, d);      // white-hot centre, softer when near
  float halo = pow(1.0 - d, 2.4);
  vec3 col = tint * halo * 0.6 + mix(vec3(0.9, 1.0, 0.9), tint, 0.35) * core * mix(1.0, 0.3, vDepth);
  float fade = smoothstep(0.0, 0.07, vLife) * pow(1.0 - vLife, 1.3);
  gl_FragColor = vec4(col * fade * vTwinkle * mix(1.0, 0.55, vDepth), 1.0);
}
`;

function isPhone() {
  return window.matchMedia("(max-width: 720px), (pointer: coarse)").matches;
}

// layer (optional): { scene, camera, visible, update(now, reduced), resize(w, h), invalidate } drawn over the flames
// in the same renderer and the same loop.
export function startFlames(canvas, layer = null) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: Boolean(layer),
    alpha: false,
    powerPreference: "low-power",
    stencil: false,
    depth: Boolean(layer),
  });
  layer?.attach?.(renderer);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uMotion: { value: 1 },
    uOctaves: { value: 5 },
    uDpr: { value: 1 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  scene.add(mesh);

  const emberCount = isPhone() ? 150 : 300;
  const seeds = new Float32Array(emberCount * 4);
  let seed = 1030;
  for (let i = 0; i < seeds.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    seeds[i] = seed / 4294967296;
  }
  const emberGeometry = new THREE.BufferGeometry();
  emberGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(emberCount * 3), 3));
  emberGeometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  const embers = new THREE.Points(
    emberGeometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: EMBER_VERT,
      fragmentShader: EMBER_FRAG,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  embers.frustumCulled = false;
  embers.renderOrder = 1;
  scene.add(embers);

  let frame = 0;
  let running = false;
  let start = performance.now();
  let frozenTime = 12.0;

  function capDpr() {
    const cap = isPhone() ? 1.25 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    uniforms.uOctaves.value = isPhone() ? 4 : 5;
    uniforms.uDpr.value = renderer.getPixelRatio();
  }

  function resize() {
    capDpr();
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    uniforms.uRes.value.set(w, h);
    layer?.resize(w, h);
    draw(performance.now());
  }

  function motionScale() {
    if (reduceMotion.matches) return 0;
    return 1;
  }

  function draw(now) {
    const motion = motionScale();
    uniforms.uMotion.value = motion;
    if (motion === 0) {
      uniforms.uTime.value = frozenTime;
    } else {
      uniforms.uTime.value = (now - start) / 1000;
    }
    renderer.render(scene, camera);
    if (layer) {
      layer.update(now, motion === 0);
      if (layer.visible) {
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(layer.scene, layer.camera);
        renderer.autoClear = true;
      }
    }
  }

  function loop(now) {
    if (!running) return;
    draw(now);
    frame = requestAnimationFrame(loop);
  }

  function play() {
    if (running || document.hidden) return;
    if (reduceMotion.matches) {
      draw(performance.now());
      return;
    }
    running = true;
    frame = requestAnimationFrame(loop);
  }

  function pause() {
    running = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  // Redraw one frame on demand when the loop is not running (reduced motion).
  if (layer) layer.invalidate = () => {
    if (!running && !document.hidden) draw(performance.now());
  };

  resize();
  play();

  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
    else play();
  });
  reduceMotion.addEventListener("change", () => {
    pause();
    play();
  });

  return { pause, play, resize };
}
