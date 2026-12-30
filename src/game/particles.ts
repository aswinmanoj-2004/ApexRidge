import * as THREE from 'three';

interface ParticleItem {
  active: boolean;
  age: number;
  maxAge: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  startSize: number;
  endSize: number;
  r: number;
  g: number;
  b: number;
  gravity: number;
}

const MAX_PARTICLES = 280;

export class ParticlePool {
  public readonly mesh: THREE.Points;
  private readonly items: ParticleItem[] = [];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private cursor = 0;

  constructor(spriteTexture: THREE.Texture) {
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 3);
    this.sizes = new Float32Array(MAX_PARTICLES);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.items.push({
        active: false,
        age: 0,
        maxAge: 1,
        px: 0,
        py: -999,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startSize: 1,
        endSize: 0.1,
        r: 1,
        g: 1,
        b: 1,
        gravity: 0,
      });
      this.positions[i * 3 + 1] = -999;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1));

    const mat = new THREE.PointsMaterial({
      map: spriteTexture,
      size: 1.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      vertexColors: true,
    });

    this.mesh = new THREE.Points(geo, mat);
    this.mesh.frustumCulled = false;
  }

  public emit(
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    startSize: number,
    endSize: number,
    maxAge: number,
    gravity = 0
  ): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.age = 0;
    p.maxAge = maxAge;
    p.px = px;
    p.py = py;
    p.pz = pz;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.r = r;
    p.g = g;
    p.b = b;
    p.startSize = startSize;
    p.endSize = endSize;
    p.gravity = gravity;
  }

  public emitBurstSparks(x: number, y: number, z: number, count = 10): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 11;
      this.emit(
        x,
        y,
        z,
        Math.cos(a) * spd,
        2.5 + Math.random() * 5.5,
        Math.sin(a) * spd,
        1.0,
        0.58 + Math.random() * 0.35,
        0.15,
        0.65,
        0.1,
        0.22 + Math.random() * 0.16,
        -16
      );
    }
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.positions[i * 3 + 1] = -999;
        continue;
      }
      p.vy += p.gravity * dt;
      p.px += p.vx * dt;
      p.py += p.vy * dt;
      p.pz += p.vz * dt;
      const t = p.age / p.maxAge;
      const fade = 1 - t;
      this.positions[i * 3] = p.px;
      this.positions[i * 3 + 1] = p.py;
      this.positions[i * 3 + 2] = p.pz;
      this.colors[i * 3] = p.r * fade;
      this.colors[i * 3 + 1] = p.g * fade;
      this.colors[i * 3 + 2] = p.b * fade;
      this.sizes[i] = p.startSize + (p.endSize - p.startSize) * t;
    }
    if (dirty) {
      this.mesh.geometry.attributes.position.needsUpdate = true;
      this.mesh.geometry.attributes.color.needsUpdate = true;
      this.mesh.geometry.attributes.size.needsUpdate = true;
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.items[i].active = false;
      this.positions[i * 3 + 1] = -999;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
