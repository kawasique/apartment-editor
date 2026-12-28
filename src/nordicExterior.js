import * as THREE from 'three';
import { walls, wallWidth, openingDimensions } from './core';

// All dimensions are in the lower floor's local coordinates.
export function buildNordicExterior(room, cad = false) {
  const group = new THREE.Group();
  group.name = 'nordic-exterior';
  const material = (color, roughness = 0.8, metalness = 0) =>
    cad
      ? new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
  const roof = material(0x345d7a, 0.52, 0.24);
  const seam = material(0x182f40, 0.5, 0.45);
  const white = material(0xecebe2);
  const wood = material(0x9c7959);
  const dark = material(0x263d4b);
  const siding = material(0x274e69);
  const glass = cad
    ? material(0x9dbec5)
    : new THREE.MeshStandardMaterial({
        color: 0x8eb3be,
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
  const box = (w, h, d, x, y, z, mat) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const bar = (a, b, size, mat) => {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b);
    const mesh = box(size, start.distanceTo(end), size, 0, 0, 0, mat);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
    return mesh;
  };
  // The ridge runs along Z. Eaves extend beyond the rectangular wall.
  const pitch = 1.85 / 6;
  for (const side of [-1, 1]) {
    const half = 6.55;
    const slope = Math.hypot(half, half * pitch);
    const panel = box(slope, 0.14, 10.1, (side * half) / 2, 6.4 - (half * pitch) / 2, 0, roof);
    panel.rotation.z = -side * Math.atan(pitch);
    for (let z = -4.9; z <= 4.91; z += 0.55) {
      bar([0, 6.48, z], [side * half, 6.48 - half * pitch, z], 0.026, seam);
    }
    for (const z of [-5.04, 5.04]) bar([0, 6.43, z], [side * half, 6.43 - half * pitch, z], 0.12, white);
    box(0.11, 0.18, 10.15, side * half, 6.4 - half * pitch, 0, white);
  }
  box(0.16, 0.12, 10.2, 0, 6.45, 0, seam);
  // Fully glazed triangular gables do not cover any rectangular wall openings.
  for (const z of [-4.51, 4.51]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-6, 4.55, z, 6, 4.55, z, 0, 6.4, z], 3),
    );
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, glass));
    bar([-6, 4.55, z], [6, 4.55, z], 0.1, white);
    bar([-6, 4.55, z], [0, 6.4, z], 0.1, white);
    bar([0, 6.4, z], [6, 4.55, z], 0.1, white);
    for (const x of [-4, -2, 0, 2, 4]) bar([x, 4.55, z], [x, 6.4 - Math.abs(x) * pitch, z], 0.055, white);
  }
  // Battens follow the wall faces, leaving both rows of windows clear.
  walls(room)
    .slice(0, 4)
    .forEach(({ a, b }, index) => {
      const length = Math.hypot(b.x - a.x, b.z - a.z),
        dx = (b.x - a.x) / length,
        dz = (b.z - a.z) / length;
      const offset = wallWidth(room, index) / 2 + 0.023;
      const trim = (x, y, w, h, mat) => {
        const part = box(w, h, 0.048, a.x + dx * x + dz * offset, y, a.z + dz * x - dx * offset, mat);
        part.rotation.y = -Math.atan2(dz, dx);
      };
      const holes = room.openings
        .filter((o) => o.wall === index)
        .map((o) => ({ ...o, ...openingDimensions(room, o) }))
        .sort((a, b) => a.bottom - b.bottom);
      for (let x = 0.2; x < length - 0.1; x += 0.21) {
        let y = 0;
        for (const o of holes) {
          if (Math.abs(o.offset - x) > o.width / 2 + 0.09) continue;
          if (o.bottom > y + 0.1) trim(x, (o.bottom + y) / 2, 0.027, o.bottom - y, siding);
          y = o.bottom + o.height;
        }
        if (y < 4.54) trim(x, (4.55 + y) / 2, 0.027, 4.55 - y, siding);
      }
      for (const o of holes) {
        for (const sign of [-1, 1])
          trim(
            o.offset + sign * (o.width / 2 + 0.036),
            o.bottom + o.height / 2,
            0.078,
            o.height + 0.08,
            white,
          );
        trim(o.offset, o.bottom + o.height + 0.04, o.width + 0.2, 0.085, white);
        if (o.bottom > 0.08) trim(o.offset, o.bottom - 0.04, o.width + 0.2, 0.085, white);
      }
      for (const x of [0, length]) trim(x, 2.275, 0.17, 4.55, white);
      trim(length / 2, 0.065, length, 0.13, white);
    });
  // Porch is independent of the wall, so openings remain unobstructed.
  box(7.7, 0.2, 2.5, 1.5, -0.12, 5.75, wood);
  for (let x = -2.25; x <= 5.26; x += 0.16) box(0.012, 0.008, 2.45, x, -0.015, 5.75, dark);
  box(7.9, 0.12, 2.65, 1.5, 2.85, 5.75, roof);
  box(7.96, 0.14, 0.1, 1.5, 2.83, 7.08, white);
  for (let x = -2.3; x < 5.45; x += 0.45) box(0.024, 0.032, 2.65, x, 2.92, 5.75, seam);
  for (const x of [-2.3, 5.3]) {
    box(0.13, 2.85, 0.13, x, 1.42, 6.95, white);
    bar([x, 2.5, 6.95], [x, 2.85, 6.55], 0.09, white);
  }
  // Rails leave an entrance in front of the veranda door.
  for (const [x, width] of [
    [0.6, 5.8],
    [5.22, 0.16],
  ]) {
    box(width, 0.08, 0.08, x, 0.95, 6.95, white);
    for (let p = x - width / 2 + 0.1; p < x + width / 2; p += 0.22)
      box(0.045, 0.9, 0.045, p, 0.48, 6.95, white);
  }
  box(1.8, 0.14, 0.65, 4.34, -0.2, 7.25, wood);
  box(0.62, 1.75, 0.62, -3.3, 6.17, -1.8, dark);
  box(0.76, 0.12, 0.76, -3.3, 7.08, -1.8, seam);
  return group;
}

export function buildGarden() {
  const group = new THREE.Group();
  group.name = 'nordic-garden';
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(180, 64),
    new THREE.MeshStandardMaterial({ color: 0x718765, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.23;
  group.add(ground);
  const trunk = new THREE.MeshStandardMaterial({ color: 0x69513d, roughness: 1 });
  const needles = [
    new THREE.MeshStandardMaterial({ color: 0x294c3f, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x385c48, roughness: 1 }),
  ];
  let seed = 72931;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 120; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 13 + random() * 100;
    const x = Math.cos(angle) * radius,
      z = Math.sin(angle) * radius;
    const height = 5 + random() * 7;
    const tree = new THREE.Group();
    tree.position.set(x, -0.22, z);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, height * 0.7, 7), trunk);
    stem.position.y = height * 0.35;
    tree.add(stem);
    for (let j = 0; j < 3; j++) {
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(height * (0.19 - j * 0.025), height * 0.48, 8),
        needles[i % 2],
      );
      crown.position.y = height * (0.48 + j * 0.2);
      tree.add(crown);
    }
    group.add(tree);
  }
  return group;
}
