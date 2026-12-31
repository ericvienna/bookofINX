// The reveal: a ringed stage, a circle of green flames that builds, then the figure burns into
// view from the crown down while the camera eases in. Five seconds, played once per visit and
// again on request. Glitter dust and four-point stars sit around it.
import * as THREE from "three";

export const DURATION = 5;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (x) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};

export function sample(time) {
  const t = clamp(Number.isFinite(time) ? time : 0, 0, DURATION);
  return {
    reveal: smooth((t - 2.4) / 1.4),
    flame: 0.24 + 0.76 * smooth((t - 1.2) / 1.2) - 0.28 * smooth((t - 3.8) / 1.2),
    push: smooth(t / 4.2),
    done: t >= DURATION,
  };
}

const NOISE = `
float inxHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float inxNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(inxHash(i), inxHash(i+vec2(1.,0.)), f.x), mix(inxHash(i+vec2(0.,1.)), inxHash(i+vec2(1.,1.)), f.x), f.y); }`;

function flameMaterial(seed) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPower: { value: 0.24 }, uSeed: { value: seed } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime, uPower, uSeed; ${NOISE}
      void main(){
        float y = vUv.y;
        float bend = (inxNoise(vec2(y*3. - uTime*1.2, uSeed)) - .5) * .38 * y;
        float x = abs(vUv.x - .5 + bend);
        float width = .30 * pow(max(.001, 1. - y), .75);
        float edge = 1. - smoothstep(width*.4, width, x);
        float flow = inxNoise(vec2(vUv.x*6. + uSeed, y*6. - uTime*2.));
        float a = edge * smoothstep(0., .07, y) * pow(1. - y, .5) * (.55 + .45*flow) * uPower;
        vec3 c = mix(vec3(.05, .75, .25), vec3(.75, 1., .78), pow(1. - y, 3.));
        gl_FragColor = vec4(c * a * 1.6, a);
      }`,
  });
}

// Points drawn as soft four-point stars that twinkle out of step with each other.
function sparkleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: 600 }, uPower: { value: 1 } },
    vertexShader: `attribute float aSize; attribute float aSeed; attribute vec3 aTint;
      uniform float uTime, uPx; varying float vGlow; varying vec3 vTint;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        float tw = pow(.5 + .5 * sin(uTime * (.6 + fract(aSeed*7.3) * 1.8) + aSeed * 40.), 6.);
        vGlow = .18 + .82 * tw; vTint = aTint;
        gl_PointSize = max(1.5, aSize * (.55 + .45 * tw) * uPx / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uPower; varying float vGlow; varying vec3 vTint;
      void main(){
        vec2 p = gl_PointCoord - .5;
        float core = smoothstep(.22, 0., length(p));
        float rays = max(0., 1. - abs(p.x)*26.) * max(0., 1. - abs(p.y)*2.1) + max(0., 1. - abs(p.y)*26.) * max(0., 1. - abs(p.x)*2.1);
        float a = (core*core + rays*.7) * vGlow * uPower;
        gl_FragColor = vec4(vTint * a, a);
      }`,
  });
}

function sparkles(count, place, material, sizes) {
  const position = new Float32Array(count * 3), size = new Float32Array(count), seed = new Float32Array(count), tint = new Float32Array(count * 3);
  const warm = new THREE.Color(0xfff1d6), green = new THREE.Color(0x8dffb0), color = new THREE.Color();
  let s = 1979;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < count; i++) {
    place(rand, position, i * 3);
    const big = rand() > 0.93;
    size[i] = (big ? sizes[1] : sizes[0]) * (0.5 + rand());
    seed[i] = rand();
    color.copy(warm).lerp(green, rand() * 0.7).toArray(tint, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  geometry.setAttribute("aTint", new THREE.BufferAttribute(tint, 3));
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

// height and radius are the figure's own size, before the stage scales it to fit.
export function createReveal({ height, radius }) {
  const group = new THREE.Group(); // turns and travels with the figure
  const floor = -height / 2;
  const R = radius * 0.62;
  const flames = [];
  const dissolve = { uReveal: { value: 0 }, uLow: { value: 0 }, uHigh: { value: 1 } };

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R * 1.06, height * 0.03, 72),
    new THREE.MeshStandardMaterial({ color: 0x0b100c, roughness: 0.7, metalness: 0.1, envMapIntensity: 0.25 }),
  );
  disc.position.y = floor - height * 0.015;
  group.add(disc);

  const ringMaterial = new THREE.MeshStandardMaterial({ color: 0x4d7a57, emissive: 0x1f8a47, emissiveIntensity: 0.9, roughness: 0.6 });
  for (const r of [R * 1.14, R * 1.3]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, height * 0.004, 8, 120), ringMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = floor - height * 0.02;
    group.add(ring);
  }
  const tick = new THREE.MeshBasicMaterial({ color: 0x6f9a78 });
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const mark = new THREE.Mesh(new THREE.BoxGeometry(height * 0.003, height * 0.002, height * (i % 4 === 0 ? 0.04 : 0.014)), tick);
    mark.position.set(Math.sin(a) * R * 1.22, floor - height * 0.02, Math.cos(a) * R * 1.22);
    mark.rotation.y = a;
    group.add(mark);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const material = flameMaterial(i * 0.71);
    flames.push(material);
    for (let j = 0; j < 2; j++) {
      const flame = new THREE.Mesh(new THREE.PlaneGeometry(height * 0.085, height * 0.2), material);
      flame.position.set(Math.sin(a) * R * 1.3, floor + height * 0.08, Math.cos(a) * R * 1.3);
      flame.rotation.y = a + (j * Math.PI) / 2;
      flame.renderOrder = 2;
      group.add(flame);
    }
  }

  const sparkle = sparkleMaterial();
  const dust = sparkles(
    700,
    (rand, out, at) => {
      const a = rand() * Math.PI * 2;
      const r = R * (1.08 + rand() * 0.3 + (rand() > 0.9 ? rand() * 0.35 : 0));
      out[at] = Math.sin(a) * r;
      out[at + 1] = floor + height * (rand() * rand() * 0.07 - 0.015);
      out[at + 2] = Math.cos(a) * r;
    },
    sparkle,
    [0.035, 0.13],
  );
  dust.renderOrder = 3;
  group.add(dust);

  // A sparse field of stars behind the figure. It stays with the camera, not the turntable.
  const stars = sparkles(
    150,
    (rand, out, at) => {
      out[at] = (rand() - 0.5) * 16;
      out[at + 1] = (rand() - 0.5) * 9;
      out[at + 2] = -4 - rand() * 3;
    },
    sparkle,
    [0.05, 0.2],
  );

  // Hide a figure material above the burn line, with a hot green edge where it is being uncovered.
  function apply(mesh) {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, dissolve);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vInxP;")
          .replace("#include <project_vertex>", "#include <project_vertex>\nvInxP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\nvarying vec3 vInxP; uniform float uReveal, uLow, uHigh; ${NOISE}`)
          .replace(
            "#include <clipping_planes_fragment>",
            `#include <clipping_planes_fragment>
            float inxSpan = uHigh - uLow;
            float inxH = (vInxP.y - uLow) / inxSpan;
            float inxN = inxNoise(vInxP.xz * 16. / inxSpan + vInxP.y * 9. / inxSpan);
            float inxEdge = inxH + (inxN - .5) * .08 - (1.06 - uReveal * 1.14);
            if (uReveal < .999 && inxEdge < 0.) discard;`,
          )
          .replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>
            if (uReveal < .999) totalEmissiveRadiance += vec3(.2, 1., .42) * 4. * (1. - smoothstep(0., .05, inxEdge));`,
          );
      };
      material.needsUpdate = true;
    }
  }

  // seconds: time since the reveal began. clock: running time for flicker and twinkle.
  function set(seconds, clock, surge = 0) {
    const s = sample(seconds);
    dissolve.uReveal.value = s.reveal;
    for (const material of flames) {
      material.uniforms.uPower.value = s.flame + surge * 0.9;
      material.uniforms.uTime.value = clock;
    }
    sparkle.uniforms.uTime.value = clock;
    sparkle.uniforms.uPower.value = 0.35 + 0.65 * smooth(seconds / 1.2) + surge * 0.8;
    return s;
  }

  // The burn line is measured in world space across the whole figure, so every part of a
  // multi-mesh model (eye inlays, armour, a rig) is uncovered at the right height.
  function setBounds(low, high) {
    dissolve.uLow.value = low;
    dissolve.uHigh.value = high;
  }

  return { group, stars, apply, set, setBounds, setPixelScale: (px) => (sparkle.uniforms.uPx.value = px) };
}
