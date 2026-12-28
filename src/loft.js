import * as THREE from 'three';
import { stairFor } from './building';

export function buildLoftDetails(room, top, cad, showDescent = false, cut = false) {
  const group = new THREE.Group();
  const stair = stairFor(room);
  if (!top && room.loft !== 'gallery') {
    const shape = new THREE.Shape(room.points.map((p) => new THREE.Vector2(p.x, -p.z)));
    const plate = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: room.slab ?? 0.16, bevelEnabled: false }),
      new THREE.MeshBasicMaterial({ color: cad ? 0xb5bbc0 : 0xaba69f }),
    );
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = -(room.slab ?? 0.16) - 0.003;
    group.add(plate);
  }
  if (!room.loft) return group;

  const material = (color, roughness = 0.8, metalness = 0) =>
    cad
      ? new THREE.MeshBasicMaterial({ color })
      : new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const steel = material(cad ? 0x343b40 : 0x303438, 0.55, 0.55);
  const wood = material(cad ? 0xaaa49b : 0xa87950);
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x343b40 });
  const box = (w, h, d, x, y, z, mat) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const line = (points) => {
    group.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
        lineMaterial,
      ),
    );
  };
  const barBetween = (a, b, width, mat) => {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const bar = box(width, start.distanceTo(end), width, 0, 0, 0, mat);
    bar.position.copy(start).add(end).multiplyScalar(0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
  };

  const zMin = Math.min(...room.points.map((p) => p.z));
  const zMax = Math.max(...room.points.map((p) => p.z));
  const railEnd = stair.z - stair.width / 2 - 0.055;
  if (top) {
    const y = 0.025;
    if (room.loft === 'hall' || room.loft === 'gallery') {
      const near = stair.z - stair.width / 2;
      const far = stair.z + stair.width / 2;
      const count = Math.round((room.deck?.rise ?? 3.2) / 0.18);
      box(
        stair.start - stair.end,
        0.01,
        stair.width,
        (stair.start + stair.end) / 2,
        0.01,
        stair.z,
        material(0xd6e6e3),
      );
      line([
        [stair.start, y, near],
        [stair.end, y, near],
      ]);
      line([
        [stair.start, y, far],
        [stair.end, y, far],
      ]);
      for (let i = 0; i <= count; i++) {
        const x = stair.start + ((stair.end - stair.start) * i) / count;
        line([
          [x, y, near],
          [x, y, far],
        ]);
      }
      const x = (stair.start + stair.end) / 2;
      line([
        [x + 0.75, y + 0.002, stair.z],
        [x - 0.75, y + 0.002, stair.z],
      ]);
      line([
        [x - 0.48, y + 0.002, stair.z - 0.16],
        [x - 0.75, y + 0.002, stair.z],
        [x - 0.48, y + 0.002, stair.z + 0.16],
      ]);
    }
    for (const part of group.children) part.userData.stair = true;
    if (room.loft === 'gallery') {
      line([
        [stair.end, y, zMin],
        [stair.end, y, railEnd],
      ]);
    }
    return group;
  }

  if (room.loft === 'hall' || showDescent) {
    const rise = room.deck?.rise ?? (room.loft === 'gallery' ? room.height : room.height / 2);
    const first = group.children.length;
    const count = Math.round(rise / 0.18);
    const run = stair.start - stair.end;
    const stepRun = run / count;
    for (let i = 0; i < count; i++) {
      const x = stair.start - (i + 0.5) * stepRun;
      const height = (rise * (i + 1)) / count;
      box(stepRun + 0.015, 0.055, stair.width, x, height - 0.0275, stair.z, wood);
    }
    // The open-side handrail and its slender stringer stay outside the walking width.
    const side = stair.z - stair.width / 2 - 0.025;
    barBetween([stair.start, 0.04, side], [stair.end, rise - 0.06, side], 0.065, steel);
    barBetween([stair.start, 0.95, side], [stair.end, rise + 0.95, side], 0.04, steel);
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      const x = stair.start - run * t;
      const y = rise * t;
      box(0.035, 0.95, 0.035, x, y + 0.475, side, steel);
    }
    const wallSide = stair.z + stair.width / 2 - 0.07;
    barBetween([stair.start, 0.04, wallSide], [stair.end, rise - 0.06, wallSide], 0.06, steel);
    for (const part of group.children.slice(first)) {
      part.userData.stair = true;
      if (room.loft === 'gallery') part.position.y -= rise;
      else if (cut && part.isMesh) {
        part.updateMatrix();
        part.geometry.applyMatrix4(part.matrix);
        part.position.set(0, 0, 0);
        part.quaternion.identity();
        const pos = part.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setY(i, Math.min(rise, pos.getY(i)));
        part.geometry.computeVertexNormals();
      }
    }
  }

  if (room.loft === 'hall') {
    const rise = room.deck?.rise ?? room.height / 2;
    // Beams are below the gallery slab, clear of the double-height windows.
    for (const z of [-3.4, 0.3, 2.9]) {
      box(stair.end + 5.9, 0.15, 0.1, (-6 + stair.end) / 2, rise - 0.215, z, steel);
    }
    const rug = material(cad ? 0xe2e0db : 0xb7a99b);
    box(2.7, 0.012, 1.9, 1.85, 0.012, -1.02, rug);

    if (cut) return group;
    const shade = material(cad ? 0x777777 : 0x484440, 0.7, 0.2);
    const diffuser = material(cad ? 0xe5e5e5 : 0xffe2b8);
    for (const [x, z, drop] of [
      [0.75, -0.6, 1.3],
      [1.7, -1.05, 1.65],
      [2.65, -0.6, 1.15],
    ]) {
      const bottom = room.height - drop;
      box(0.015, drop, 0.015, x, room.height - drop / 2, z, steel);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.24, 20, 1, true), shade);
      lamp.position.set(x, bottom - 0.12, z);
      group.add(lamp);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), diffuser);
      bulb.position.set(x, bottom - 0.2, z);
      group.add(bulb);
    }
  } else if (room.loft === 'gallery') {
    const xMin = Math.min(...room.points.map((p) => p.x));
    const xMax = Math.max(...room.points.map((p) => p.x));
    const slab = material(cad ? 0xd8d8d6 : 0xc7bbae);
    const thickness = room.slab ?? 0.14;
    box(
      xMax - xMin,
      thickness,
      zMax - zMin,
      (xMin + xMax) / 2,
      -thickness / 2 - 0.002,
      (zMin + zMax) / 2,
      slab,
    );
    const length = railEnd - zMin;
    if (length > 0) {
      box(0.045, 0.045, length, stair.end, 1.05, (zMin + railEnd) / 2, steel);
      const count = Math.ceil(length / 0.8);
      for (let i = 0; i <= count; i++) {
        const z = zMin + (length * i) / count;
        box(0.035, 1.05, 0.035, stair.end, 0.525, z, steel);
      }
      box(0.025, 0.025, length, stair.end, 0.53, (zMin + railEnd) / 2, steel);
    }
    if (!room.nordic)
      for (const z of [-3.2, 2.35]) box(0.09, room.height, 0.09, xMin + 0.12, room.height / 2, z, steel);
  }
  return group;
}
