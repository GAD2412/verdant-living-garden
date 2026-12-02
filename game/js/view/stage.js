// Renderer, orthographic oblique camera with limited orbit and zoom, lights and shadows.
// The camera shows the whole terraced garden at zoom 1 and glides toward the gardener as the player zooms in.

import * as THREE from 'three';
import { clamp, lerp } from '../sim/rng.js';
import { W, H } from '../sim/layout.js';

export const CENTER = new THREE.Vector3(W / 2, 1.2, H / 2 + 0.5);
const PITCH = 0.62; // radians above the horizon: a warm diorama angle
const DIST = 90;

export function buildStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 400);
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x8a9a6a, 0.95); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d0, 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  const sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 120;
  scene.add(sun, sun.target);
  const stage = {
    renderer, scene, camera, hemi, sun, yaw: 0.35, yawGoal: 0.35, zoom: 1, zoomGoal: 1, focus: CENTER.clone(), follow: new THREE.Vector3(),
    size: { w: 1, h: 1 }, shadowOn: true,
  };
  stage.resize = () => {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); stage.size = { w, h };
  };
  stage.setLook = (look, dayPhase = 0.35) => {
    hemi.color.setHex(look.hemiS); hemi.groundColor.setHex(look.hemiG); sun.color.setHex(look.sun); sun.intensity = look.sunI;
  };
  stage.update = (dt) => {
    stage.yaw = lerp(stage.yaw, stage.yawGoal, 1 - Math.exp(-dt * 6));
    stage.zoom = lerp(stage.zoom, stage.zoomGoal, 1 - Math.exp(-dt * 8));
    const z = stage.zoom, amount = clamp((z - 1) / 0.9, 0, 1);
    const tgt = CENTER.clone().lerp(stage.follow, amount * 0.9);
    stage.focus.lerp(tgt, 1 - Math.exp(-dt * 5));
    const cy = Math.cos(PITCH), sy = Math.sin(PITCH);
    camera.position.set(stage.focus.x + Math.sin(stage.yaw) * cy * DIST, stage.focus.y + sy * DIST, stage.focus.z + Math.cos(stage.yaw) * cy * DIST);
    camera.lookAt(stage.focus);
    const aspect = stage.size.w / stage.size.h, half = 14.6 / z;
    camera.left = -half * aspect; camera.right = half * aspect; camera.top = half; camera.bottom = -half; camera.updateProjectionMatrix();
    sun.position.set(stage.focus.x + 34, 52, stage.focus.z - 14); sun.target.position.copy(stage.focus); sun.target.updateMatrixWorld();
  };
  stage.rotate = (d) => { stage.yawGoal = clamp(stage.yawGoal + d, -0.75, 0.95); };
  stage.zoomBy = (f) => { stage.zoomGoal = clamp(stage.zoomGoal * f, 0.8, 2.4); };
  stage.render = () => renderer.render(scene, camera);
  stage.resize();
  return stage;
}
