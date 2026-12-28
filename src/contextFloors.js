import * as THREE from 'three';
import { buildArchitecture } from './architecture';
import { buildFurniture } from './furniture';
import { rise } from './building';
import { buildLoftDetails } from './loft';

// The active level is at zero; below and above are ordered bottom to top.
export function buildContext(state) {
  const root = new THREE.Group();
  if (state.contextMode !== 'ghost' && state.contextMode !== 'full') return root;

  const levels = [];
  let y = 0;
  for (let i = (state.below?.length || 0) - 1; i >= 0; i--) {
    const level = state.below[i];
    y -= rise(level);
    levels.push({ level, y, above: false });
  }
  y = rise({ room: state.room, furniture: state.furniture });
  for (const level of state.above || []) {
    levels.push({ level, y, above: true });
    y += rise(level);
  }

  const top = state.view === 'top';
  const full = state.contextMode === 'full';
  for (const entry of levels) {
    const { level, above } = entry;
    const color = above ? 0x588eaa : 0xb38a68;
    if (top) {
      // Only outlines: no neighbouring floor or opaque plan symbols can cover the active plan.
      const positions = [];
      const segment = (a, b) => positions.push(a.x, 0.02, a.z, b.x, 0.02, b.z);
      const points = level.room.points || [];
      if (points.length > 1) points.forEach((p, i) => segment(p, points[(i + 1) % points.length]));
      for (const wall of level.room.partitions || []) segment(wall.a, wall.b);

      for (const item of level.furniture || []) {
        const w = Math.max(0.05, Number(item.width) || 1);
        const d = Math.max(0.05, Number(item.depth) || 1);
        const angle = Number(item.rotation) || 0;
        const cos = Math.cos(angle),
          sin = Math.sin(angle);
        const point = (x, z) => ({
          x: (Number(item.x) || 0) + cos * x + sin * z,
          z: (Number(item.z) || 0) - sin * x + cos * z,
        });
        const outline = (vertices) => {
          vertices.forEach((p, i) => segment(point(...p), point(...vertices[(i + 1) % vertices.length])));
        };
        if (item.round && (item.type === 'table' || item.type === 'coffeeTable')) {
          const ellipse = [];
          for (let i = 0; i < 32; i++) {
            const a = (i * Math.PI) / 16;
            ellipse.push([(Math.cos(a) * w) / 2, (Math.sin(a) * d) / 2]);
          }
          outline(ellipse);
        } else {
          outline([
            [-w / 2, -d / 2],
            [w / 2, -d / 2],
            [w / 2, d / 2],
            [-w / 2, d / 2],
          ]);
        }
        if (item.type === 'sofa' && item.ottoman)
          outline([
            [w * 0.14, d * 0.45],
            [w * 0.5, d * 0.45],
            [w * 0.5, d * 1.15],
            [w * 0.14, d * 1.15],
          ]);
      }
      if (positions.length) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        const material = new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: full ? 0.65 : 0.38,
          depthWrite: false,
        });
        root.add(new THREE.LineSegments(geometry, material));
      }
      continue;
    }

    const group = new THREE.Group();
    group.position.y = entry.y;
    group.add(
      buildArchitecture(
        level.room,
        false,
        !!state.cad,
        false,
        state.room.loft === 'gallery' && level.room.loft === 'hall' ? { limit: rise(level) } : {},
      ),
    );
    if (level.room.loft !== 'hall' || state.room.loft !== 'gallery')
      group.add(buildLoftDetails(level.room, false, !!state.cad));
    for (const item of level.furniture || []) {
      const model = buildFurniture(item, false, !!state.cad, false, false);
      model.position.set(Number(item.x) || 0, 0, Number(item.z) || 0);
      model.rotation.y = Number(item.rotation) || 0;
      group.add(model);
    }
    if (!full) {
      group.traverse((object) => {
        if (!object.material || object.userData.pickOnly) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          material.color?.set(color);
          material.transparent = true;
          material.opacity = object.isLine ? 0.3 : 0.14;
          material.depthWrite = false;
        }
      });
    }
    root.add(group);
  }
  // Context is visual only and must never intercept editor picking.
  root.traverse((object) => {
    object.raycast = () => {};
  });
  return root;
}
