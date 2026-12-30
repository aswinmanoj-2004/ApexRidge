import * as THREE from 'three';
import { CarDefinition } from './types';
import { VehiclePbrSet } from './textures';
import { buildSuvRig } from './suvBuilder';
import { buildFleetCarRig } from './fleetBuilder';
import { buildGt3Rig } from './gt3Builder';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // receives suspension pitch, roll, heave
  paintMaterial: THREE.MeshPhysicalMaterial;
  headlightMaterial: THREE.MeshStandardMaterial;
  brakeMaterial: THREE.MeshStandardMaterial;
  headlightBeams: THREE.Mesh[];
  wheelPivots: THREE.Group[]; // steering pivots [FL, FR]
  wheelMeshes: THREE.Group[]; // spinning assemblies (4 or 6 wheels)
  nitroFlames: THREE.Mesh[];
  nitroCores: THREE.Mesh[];
  steeringWheel: THREE.Group;
  setPaintColor: (hex: string) => void;
  setRimColor: (hex: string) => void;
  setCaliperColor: (hex: string) => void;
  setBraking: (active: boolean) => void;
  setNitroVisual: (active: boolean, time: number) => void;
  setLighting: (nightFactor: number, tunnelFactor: number) => void;
  setDashboard: (rpmRatio: number, nitroActive: boolean, nightFactor: number) => void;
  setDirtLevel: (level: number) => void;
  dispose: () => void;
}

export function buildCarRig(
  car: CarDefinition,
  overrideColor: string | undefined,
  contactShadowTex: THREE.Texture,
  pbr?: VehiclePbrSet
): CarRig {
  if (car.bodyStyle === 'suv') {
    return buildSuvRig(car, overrideColor, contactShadowTex, pbr);
  }
  if (car.bodyStyle === 'gt3') {
    return buildGt3Rig(car, overrideColor, contactShadowTex, pbr);
  }
  return buildFleetCarRig(car, overrideColor, contactShadowTex, pbr);
}
