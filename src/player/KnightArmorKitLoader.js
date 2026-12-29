import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const ARMOR_KIT_URL = '/models/knight_armor_kit.glb';

let kitPromise = null;
let cachedParts = null;

function resolveMaterial(matName, materialMap) {
  if (!matName || !materialMap) return null;
  const n = matName.toLowerCase();
  if (n.includes('mat_steel')) return materialMap.steel ?? null;
  if (n.includes('mat_accent')) return materialMap.accent ?? null;
  if (n.includes('mat_darkiron')) return materialMap.dark ?? materialMap.steel ?? null;
  if (n.includes('mat_trim')) return materialMap.trim ?? materialMap.steel ?? null;
  if (n.includes('mat_chainmail')) return materialMap.chainmail ?? materialMap.dark ?? null;
  if (n.includes('mat_cloth')) return materialMap.cloth ?? materialMap.accent ?? null;
  if (n.includes('mat_leather')) return materialMap.leather ?? materialMap.dark ?? null;
  if (n.includes('mat_visor')) return materialMap.visor ?? materialMap.dark ?? null;
  return materialMap.steel ?? null;
}

export function loadKnightArmorKit() {
  if (cachedParts) return Promise.resolve(cachedParts);
  if (kitPromise) return kitPromise;

  const loader = new GLTFLoader();
  kitPromise = new Promise((resolve, reject) => {
    loader.load(
      ARMOR_KIT_URL,
      (gltf) => {
        const parts = new Map();
        gltf.scene.traverse((child) => {
          // Blender multi-material meshes are exported by glTF as either a Mesh or a Group containing primitive Meshes
          if (child.parent === gltf.scene && child.name) {
            parts.set(child.name, child);
          }
        });
        cachedParts = parts;
        resolve(parts);
      },
      undefined,
      (err) => {
        console.error('[KnightArmorKitLoader] Failed to load armor kit GLB:', err);
        reject(err);
      }
    );
  });
  return kitPromise;
}

export function getCachedArmorKit() {
  return cachedParts;
}

export function cloneArmorPart(partsMap, partName, materialMap) {
  const proto = partsMap?.get(partName);
  if (!proto) return null;

  const clone = proto.clone(true);
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);

  clone.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;

    const srcMat = node.material;
    if (Array.isArray(srcMat)) {
      node.material = srcMat.map((m) => resolveMaterial(m?.name, materialMap) || m);
    } else if (srcMat) {
      const mapped = resolveMaterial(srcMat.name, materialMap);
      if (mapped) node.material = mapped;
    }
  });

  return clone;
}
