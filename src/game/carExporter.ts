import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { CarDefinition } from './types';
import { buildCarRig } from './carBuilder';

/**
 * Exports any procedural supercar from the Apex Ridge fleet into an optimized
 * binary .glb asset (glTF 2.0 PBR metallic-roughness + clearcoat) with clean
 * separate wheel pivots/meshes and Rapier collider metadata in node extras.
 */
export async function exportSupercarGlb(car: CarDefinition, colorHex: string): Promise<void> {
  // Tiny neutral 1x1 transparent contact texture placeholder excluded from export
  const dummyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  dummyTex.needsUpdate = true;

  const rig = buildCarRig(car, colorHex, dummyTex);
  rig.setDirtLevel(0);

  // Hide runtime-only additive helper planes (contact shadow, volumetric beams, nitro jets)
  const hidden: THREE.Object3D[] = [];
  rig.root.traverse((obj) => {
    if (
      obj.name === 'contact_shadow' ||
      rig.headlightBeams.includes(obj as THREE.Mesh) ||
      rig.nitroFlames.includes(obj as THREE.Mesh) ||
      rig.nitroCores.includes(obj as THREE.Mesh)
    ) {
      obj.visible = false;
      hidden.push(obj);
    }
  });

  // Replace onBeforeCompile shader hook cleanly so GLTFExporter outputs pure glTF 2.0 PBR
  rig.paintMaterial.onBeforeCompile = () => {};
  rig.paintMaterial.needsUpdate = true;

  const exporter = new GLTFExporter();
  await new Promise<void>((resolve, reject) => {
    exporter.parse(
      rig.root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${car.id}.glb`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }
        resolve();
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });

  hidden.forEach((o) => (o.visible = true));
  rig.dispose();
  dummyTex.dispose();
}
