import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { obstacleCourse, type Frame } from "./simulation";

type Segment = { bone: THREE.Object3D; axis: THREE.Vector3; rest: THREE.Quaternion };
type PoseRig = { animate: (pose: Frame) => void };

const cloth = new THREE.Color("#263e58");
const seam = new THREE.Color("#3e8692");
const skin = new THREE.Color("#a9684f");
const shorts = new THREE.Color("#192938");
const shoes = new THREE.Color("#a8bcca");
const hair = new THREE.Color("#302322");
const irisColor = new THREE.Color("#392620");
const eyeWhite = new THREE.Color("#f0e4da");

function tintModel(model: THREE.Object3D) {
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object.name !== "SuperHero_Male" && object.name !== "Eyebrows" && object.name !== "Eyes") return;
    const position = object.geometry.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i);
      let tone = skin;
      if (object.name === "Eyebrows") tone = hair;
      else if (object.name === "Eyes") {
        const iris = Math.hypot(x - 0.034, y - 1.7) < 0.008 && z > 0.071;
        tone = iris ? irisColor : eyeWhite;
      } else if (y < 0.105) tone = shoes;
      else if (y < 0.19) tone = shorts;
      else if (y >= 0.71 && y < 1.07) tone = shorts;
      else if (y >= 1.07 && y < 1.535 && x < 0.37) tone = y > 1.435 && x > 0.17 ? seam : cloth;
      else if ((y > 1.727 && z < 0.083) || (y > 1.64 && z < -0.035)) tone = hair;
      colors.set(tone.toArray(), i * 3);
    }
    object.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const oldMaterial = object.material;
    object.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 });
    if (!Array.isArray(oldMaterial)) oldMaterial.dispose();
    object.castShadow = true;
    object.receiveShadow = true;
    object.frustumCulled = false;
  });
}

function rigHuman(model: THREE.Group, stage: THREE.Group): PoseRig {
  tintModel(model);
  const body = new THREE.Group();
  stage.add(body);
  body.add(model);
  model.rotation.y = Math.PI / 2;
  model.scale.setScalar(1.1);
  body.updateMatrixWorld(true);

  function bone(name: string) {
    const object = model.getObjectByName(name);
    if (!object) throw new Error(`Missing human rig bone ${name}`);
    return object;
  }
  function segment(name: string, childName: string): Segment {
    const object = bone(name);
    return { bone: object, axis: bone(childName).position.clone().normalize(), rest: object.quaternion.clone() };
  }

  const origin = bone("pelvis").getWorldPosition(new THREE.Vector3());
  model.position.sub(origin);
  body.updateMatrixWorld(true);
  const figure = (["l", "r"] as const).map(side => ({
    side,
    thigh: segment(`thigh_${side}`, `calf_${side}`),
    shin: segment(`calf_${side}`, `foot_${side}`),
    foot: bone(`foot_${side}`),
    footRest: bone(`foot_${side}`).getWorldQuaternion(new THREE.Quaternion()),
    upperArm: segment(`upperarm_${side}`, `lowerarm_${side}`),
    forearm: segment(`lowerarm_${side}`, `hand_${side}`),
    upperLength: bone(`thigh_${side}`).getWorldPosition(new THREE.Vector3()).distanceTo(bone(`calf_${side}`).getWorldPosition(new THREE.Vector3())),
    lowerLength: bone(`calf_${side}`).getWorldPosition(new THREE.Vector3()).distanceTo(bone(`foot_${side}`).getWorldPosition(new THREE.Vector3())),
  }));

  const parentRotation = new THREE.Quaternion();
  const delta = new THREE.Quaternion();
  const desired = new THREE.Vector3();
  const axis = new THREE.Vector3();
  function aim(limb: Segment, direction: THREE.Vector3) {
    limb.bone.parent?.getWorldQuaternion(parentRotation);
    desired.copy(direction).normalize().applyQuaternion(parentRotation.invert());
    axis.copy(limb.axis).applyQuaternion(limb.rest);
    limb.bone.quaternion.copy(delta.setFromUnitVectors(axis, desired)).multiply(limb.rest);
    limb.bone.updateWorldMatrix(false, true);
  }

  const hip = new THREE.Vector3(), ankle = new THREE.Vector3(), knee = new THREE.Vector3();
  const offset = new THREE.Vector3(), toward = new THREE.Vector3(), bend = new THREE.Vector3();
  const elbowDirection = new THREE.Vector3();

  function animate(pose: Frame) {
    body.position.set(pose.x, pose.height - pose.crouch * 0.16, 0);
    body.rotation.z = -pose.pitch - pose.crouch * 0.14;
    body.updateMatrixWorld(true);

    figure.forEach((limbs, index) => {
      const contact = pose.feet[index]!;
      limbs.thigh.bone.getWorldPosition(hip);
      ankle.set(contact.x - 0.04, contact.y + 0.092, hip.z);
      offset.subVectors(ankle, hip);
      const actual = offset.length();
      const length = THREE.MathUtils.clamp(actual, 0.09, limbs.upperLength + limbs.lowerLength - 0.002);
      toward.copy(offset).normalize();
      bend.set(-toward.y, toward.x, 0).normalize();
      const along = (limbs.upperLength ** 2 - limbs.lowerLength ** 2 + length ** 2) / (2 * length);
      const height = Math.sqrt(Math.max(0, limbs.upperLength ** 2 - along ** 2));
      knee.copy(hip).addScaledVector(toward, along).addScaledVector(bend, height);
      if (knee.y < 0.10) {
        knee.copy(hip).addScaledVector(toward, along).addScaledVector(bend, -height);
      }
      ankle.copy(hip).addScaledVector(toward, length);
      aim(limbs.thigh, offset.subVectors(knee, hip));
      aim(limbs.shin, offset.subVectors(ankle, knee));
      limbs.foot.parent?.getWorldQuaternion(parentRotation);
      limbs.foot.quaternion.copy(parentRotation.invert()).multiply(limbs.footRest);

      const swing = THREE.MathUtils.clamp((pose.x - contact.x) * 0.82, -0.55, 0.55);
      const lateral = limbs.side === "l" ? -0.16 : 0.16;
      const brace = THREE.MathUtils.smoothstep(Math.abs(pose.pitch), 0.78, 1.47);
      elbowDirection.set(swing + brace * 0.58, -1 + brace * 0.3, lateral);
      aim(limbs.upperArm, elbowDirection);
      elbowDirection.set(0.48 + swing + brace * 0.48, -0.76 + brace * 0.31, lateral * 0.4);
      aim(limbs.forearm, elbowDirection);
    });
  }

  return { animate };
}

function disposeScene(scene: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  scene.traverse(object => {
    if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
      object.geometry.dispose();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
    }
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
  });
  for (const material of materials) material.dispose();
}

export function createHumanScene(canvas: HTMLCanvasElement, onReady: () => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#ffffff");
  scene.fog = new THREE.Fog("#ffffff", 13, 28);
  const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 55);
  const stage = new THREE.Group();
  scene.add(stage);
  scene.add(new THREE.HemisphereLight("#ffffff", "#a5a7ad", 1.6));
  const key = new THREE.DirectionalLight("#fffaf1", 2.1);
  key.position.set(1.8, 5, 3.7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -4;
  key.shadow.camera.right = 4;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  key.shadow.normalBias = 0.025;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight("#edf1ff", 0.8);
  fill.position.set(-4, 2, -2);
  scene.add(fill);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 12), new THREE.MeshStandardMaterial({ color: "#eeefef", roughness: 0.94 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.x = 9;
  floor.receiveShadow = true;
  scene.add(floor);

  const track = new THREE.Mesh(new THREE.PlaneGeometry(40, 1.8), new THREE.MeshStandardMaterial({ color: "#e1e4e9", roughness: 0.91 }));
  track.rotation.x = -Math.PI / 2;
  track.position.set(9, 0.004, 0);
  track.receiveShadow = true;
  scene.add(track);

  const lines: number[] = [];
  for (let x = -10; x <= 28; x++) lines.push(x, 0.011, -4.5, x, 0.011, 4.5);
  for (let z = -4.5; z <= 4.5; z += 0.9) lines.push(-10, 0.011, z, 28, 0.011, z);
  const grid = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  scene.add(new THREE.LineSegments(grid, new THREE.LineBasicMaterial({ color: "#7c8292", opacity: 0.42, transparent: true })));
  const border = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(
    [-10, 0.014, -0.9, 28, 0.014, -0.9, -10, 0.014, 0.9, 28, 0.014, 0.9], 3,
  ));
  scene.add(new THREE.LineSegments(border, new THREE.LineBasicMaterial({ color: "#777d91" })));

  const hurdles = new THREE.Group();
  scene.add(hurdles);
  const hurdleMaterial = new THREE.MeshStandardMaterial({ color: "#c57b3c", roughness: 0.68 });
  const stripeMaterial = new THREE.MeshStandardMaterial({ color: "#f3dfb8", roughness: 0.72 });
  const postMaterial = new THREE.MeshStandardMaterial({ color: "#53606b", roughness: 0.82 });
  for (const obstacle of obstacleCourse) {
    const hurdle = new THREE.Mesh(new THREE.BoxGeometry(obstacle.width, obstacle.height, 0.11), hurdleMaterial);
    hurdle.position.set(obstacle.x, obstacle.height / 2, 0);
    hurdle.castShadow = true;
    hurdle.receiveShadow = true;
    hurdles.add(hurdle);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(obstacle.width + 0.012, obstacle.height * 0.14, 0.116), stripeMaterial);
    stripe.position.set(obstacle.x, obstacle.height * 0.75, 0);
    stripe.castShadow = true;
    hurdles.add(stripe);

    for (const z of [-0.09, 0.09]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, obstacle.height + 0.18, 0.07), postMaterial);
      post.position.set(obstacle.x, (obstacle.height + 0.18) / 2, z);
      post.castShadow = true;
      post.receiveShadow = true;
      hurdles.add(post);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.18), postMaterial);
      base.position.set(obstacle.x, 0.018, z);
      base.castShadow = true;
      base.receiveShadow = true;
      hurdles.add(base);
    }
  }

  let rig: PoseRig | undefined;
  let disposed = false;
  let lastWidth = 0, lastHeight = 0, lastDpr = 0;
  void new GLTFLoader().loadAsync("/models/locomotion-human.glb").then(({ scene: model }) => {
    if (disposed) {
      disposeScene(model);
      return;
    }
    rig = rigHuman(model, stage);
    onReady();
  }).catch(() => {
    // The viewport keeps its simulation-driven canvas illustration as a fallback.
  });

  return {
    render(width: number, height: number, pose: Frame, orbit: number, obstaclesEnabled: boolean) {
      if (!rig) return false;
      hurdles.visible = obstaclesEnabled;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (width !== lastWidth || height !== lastHeight || dpr !== lastDpr) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        lastWidth = width;
        lastHeight = height;
        lastDpr = dpr;
      }
      const distance = width / height < 1.25 ? 4.9 : 4.1;
      camera.position.set(
        pose.x + 0.41 - Math.sin(orbit) * distance,
        1.6 + (orbit ? 0.45 : 0),
        Math.cos(orbit) * distance,
      );
      camera.lookAt(pose.x + 0.41, 0.85, 0);
      key.position.x = pose.x + 1.8;
      key.target.position.x = pose.x;
      rig.animate(pose);
      renderer.render(scene, camera);
      return true;
    },
    dispose() {
      disposed = true;
      key.shadow.dispose();
      disposeScene(scene);
      renderer.dispose();
    },
  };
}
