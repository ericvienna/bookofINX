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

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) {
    if (float(i) >= uOctaves) break;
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
  float t = uTime * uMotion;

  float warp = fbm(vec2(p.x * 2.2, p.y * 1.6 - t * 0.22));
  vec2 q = vec2(p.x * 3.4 + warp * 0.55, p.y * 2.2 - t * 0.55);
  float n = fbm(q);
  float n2 = fbm(q * 1.9 + vec2(2.1, -t * 0.33));
  float tongues = fbm(vec2(p.x * 7.5, p.y * 3.4 - t * 0.85));

  float rise = pow(clamp(1.0 - uv.y, 0.0, 1.0), 0.72);
  float body = n * 0.48 + n2 * 0.28 + tongues * 0.24;
  float flame = body * (0.18 + rise * 1.35);
  flame = smoothstep(0.18, 0.78, flame);

  vec3 black = vec3(0.027, 0.024, 0.031);
  vec3 green = vec3(0.224, 1.000, 0.416);
  vec3 pink = vec3(1.000, 0.310, 0.847);
  vec3 violet = vec3(0.486, 0.361, 1.000);

  vec3 col = black;
  col = mix(col, violet * 0.55, smoothstep(0.04, 0.28, flame));
  col = mix(col, green * 0.62, smoothstep(0.22, 0.58, flame));
  col = mix(col, vec3(0.72, 1.0, 0.78), smoothstep(0.62, 0.95, flame) * 0.55);

  float emberGrid = mix(64.0, 96.0, step(700.0, uRes.x));
  vec2 eg = floor(vec2(uv.x * emberGrid * aspect, uv.y * emberGrid * 1.3) + vec2(t * 0.15, t * 2.1));
  float spark = step(0.978, hash(eg));
  float hue = hash(eg + 19.7);
  vec3 emberCol = mix(pink, violet, hue);
  col += spark * emberCol * 0.42 * rise;

  float edge = smoothstep(0.12, 0.78, abs(uv.x - 0.5) * 1.7);
  col *= mix(0.34, 1.05, edge);

  float vignette = smoothstep(1.2, 0.32, length((uv - 0.5) * vec2(aspect, 1.0)));
  col *= mix(0.7, 1.0, vignette);

  gl_FragColor = vec4(col, 1.0);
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

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uMotion: { value: 1 },
    uOctaves: { value: 5 },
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

  let frame = 0;
  let running = false;
  let start = performance.now();
  let frozenTime = 12.0;

  function capDpr() {
    const cap = isPhone() ? 1.25 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    uniforms.uOctaves.value = isPhone() ? 4 : 5;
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
