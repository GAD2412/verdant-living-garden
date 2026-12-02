// Shared materials. Vegetation sways in the vertex shader: displacement grows with height above the root (quadratic),
// so roots stay anchored, and each plant gets its own phase from its world position so nothing moves in lockstep.

import * as THREE from 'three';

export const uniforms = {
  uTime: { value: 0 },
  uWind: { value: 0.4 },
  uSeason: { value: 0 },
};

const WIND_VERT = /* glsl */ `
  uniform float uTime; uniform float uWind;
  vec3 windDisplace(vec3 p, vec3 root, float strength) {
    float h = max(p.y, 0.0);
    float ph = root.x * 0.9 + root.z * 1.3;
    float gust = sin(uTime * 0.6 + root.x * 0.15 + root.z * 0.1) * 0.5 + 0.5;
    float a = (sin(uTime * 1.7 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7) * 0.4) * (0.35 + gust * 0.9) * uWind * strength;
    float bend = h * h * 0.16;
    return vec3(a * bend, -abs(a) * bend * 0.12, a * bend * 0.6 + sin(uTime * 1.3 + ph) * h * 0.012 * uWind);
  }
`;

// Vegetation: vertex colours, double sided, wind sway. `instanced` meshes read the root from instanceMatrix.
export function vegMaterial({ emissive = 0, instanced = false, strength = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, emissive: new THREE.Color(0xffffff), emissiveIntensity: emissive });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime; sh.uniforms.uWind = uniforms.uWind;
    sh.vertexShader = WIND_VERT + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `vec3 transformed = vec3(position);
       ${instanced ? 'vec3 root = (instanceMatrix * vec4(0.0,0.0,0.0,1.0)).xyz;' : 'vec3 root = (modelMatrix * vec4(0.0,0.0,0.0,1.0)).xyz;'}
       transformed += windDisplace(position, root, ${strength.toFixed(2)});`
    );
    if (emissive > 0) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = vColor.rgb * emissiveIntensity;');
  };
  return m;
}

export function standard(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...opts });
}
export const vertexStandard = (opts = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, ...opts });

// Water: animated ripples and a flow stripe along each channel tile's flow direction (attribute aFlow = dx,dz,amount).
export function waterMaterial({ channel = false } = {}) {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTime: uniforms.uTime, uDeep: { value: new THREE.Color(0x2f8aa0) }, uShallow: { value: new THREE.Color(0x8ad6d0) }, uLight: { value: new THREE.Vector3(0.5, 0.8, 0.3) } },
    vertexShader: /* glsl */ `
      attribute vec3 aFlow; varying vec3 vFlow; varying vec3 vW; varying vec2 vUv;
      void main(){ vFlow = aFlow; vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; varying vec3 vFlow; varying vec3 vW; varying vec2 vUv;
      float ring(vec2 p, vec2 c, float t){ float d = length(p-c); return sin(d*9.0 - t*2.4) * exp(-d*0.5); }
      void main(){
        vec2 p = vW.xz;
        float flow = vFlow.z;
        vec2 dir = vFlow.xy;
        float stripes = 0.0;
        if (${channel ? 'true' : 'false'}) {
          float s = dot(p, dir) * 6.0 - uTime * (0.8 + flow * 2.2);
          stripes = smoothstep(0.55, 1.0, sin(s)) * (0.25 + 0.5 * flow);
        }
        float rip = sin(p.x*3.1 + uTime*1.2) * sin(p.y*2.7 - uTime*0.9) * 0.5 + 0.5;
        rip += ring(p, vec2(floor(p.x/4.0)*4.0+2.0, floor(p.y/4.0)*4.0+2.0), uTime) * 0.35;
        vec3 c = mix(uDeep, uShallow, 0.35 + 0.35 * rip + stripes);
        c += vec3(0.25) * smoothstep(0.82, 1.0, rip);
        gl_FragColor = vec4(c, ${channel ? '0.88' : '0.92'});
      }`,
  });
  return m;
}
