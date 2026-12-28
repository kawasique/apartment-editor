import * as THREE from 'three';

import { names } from './core';
export function createHover(container, work, invalidate) {
  const label = document.createElement('div');
  Object.assign(label.style, {
    position: 'fixed',
    display: 'none',
    pointerEvents: 'none',
    zIndex: '1000',
    padding: '4px 8px',
    borderRadius: '5px',
    background: 'rgba(30, 43, 52, 0.92)',
    color: '#fff',
    font: '12px sans-serif',
    whiteSpace: 'nowrap',
  });
  container.append(label);

  let overlay, current;
  function visible(object) {
    for (let part = object; part; part = part.parent) if (!part.visible) return false;
    return true;
  }
  function drawable(object) {
    return (object.isMesh || object.isLine) && object.geometry && visible(object);
  }
  function materialVisible(object) {
    return [].concat(object.material ?? []).some((material) => material.visible);
  }
  function pick(ray, state, architecture, wallPlan, details, objects) {
    const candidates = new Map();
    const add = (part, data) => {
      if (drawable(part) && (part.userData.pickOnly || materialVisible(part))) candidates.set(part, data);
    };
    if (state.workspace === 'plan')
      for (const layer of [architecture, wallPlan]) {
        if (!layer) continue;
        for (const wall of layer.children) {
          if (wall.userData.wallIndex === undefined || !visible(wall)) continue;
          for (const part of wall.children) {
            const index = part.userData.opening;
            const data =
              index !== undefined
                ? { kind: part.userData.balcony ? 'balcony' : 'opening', index, wall }
                : { kind: 'wall', index: wall.userData.wallIndex, wall };
            part.traverse((child) => add(child, data));
          }
        }
      }
    if (state.workspace === 'plan' && details) {
      for (const stair of details.children) {
        if (!stair.userData.stair) continue;
        stair.traverse((part) => add(part, { kind: 'stair', index: 0, details }));
      }
    }
    if (state.workspace === 'furniture' && objects) {
      for (const [id, group] of objects) {
        group.traverse((part) => {
          for (let parent = part; parent && parent !== group; parent = parent.parent)
            if (parent.userData.zone) return;
          add(part, { kind: 'furniture', id, group });
        });
      }
    }
    const lineThreshold = ray.params.Line.threshold;
    ray.params.Line.threshold = 0.065;
    let hit;
    try {
      hit = ray.intersectObjects([...candidates.keys()], false)[0];
    } finally {
      ray.params.Line.threshold = lineThreshold;
    }
    if (!hit) return null;
    const data = candidates.get(hit.object);
    return {
      ...data,
      name:
        data.kind === 'furniture' ? names[state.furniture.find((f) => f.id === data.id)?.type] : undefined,
      point: hit.point.clone(),
      object: hit.object,
      openingType:
        data.kind === 'opening'
          ? (data.wall.userData.upper ? state.below[0].room : state.room).openings?.[data.index]?.type
          : undefined,
    };
  }
  function clear() {
    current = null;
    label.style.display = 'none';
    if (overlay) {
      overlay.removeFromParent();
      overlay.traverse((part) => {
        if (part.material) part.material.dispose();
      });
      overlay = undefined;
      invalidate();
    }
  }
  function show(hit, event) {
    if (!hit) {
      clear();
      return;
    }
    label.style.left = `${event.clientX + 12}px`;
    label.style.top = `${event.clientY + 12}px`;
    if (
      current &&
      current.kind === hit.kind &&
      current.index === hit.index &&
      current.id === hit.id &&
      current.wall === hit.wall
    )
      return;
    clear();
    current = hit;
    const titles = {
      stair: 'Лестница',
      balcony: 'Балкон',
      opening: hit.openingType === 'door' ? 'Дверь' : hit.openingType === 'window' ? 'Окно' : 'Проём',
      wall: 'Стена',
      furniture: 'Мебель',
    };
    label.textContent = hit.name ?? titles[hit.kind];
    label.style.display = 'block';

    const parts = [];
    const collect = (root) =>
      root?.traverse((part) => {
        if (
          drawable(part) &&
          (part.userData.fillTarget || (!part.userData.pickOnly && materialVisible(part)))
        )
          parts.push(part);
      });
    if (hit.kind === 'furniture') {
      hit.group.traverse((part) => {
        for (let parent = part; parent && parent !== hit.group; parent = parent.parent)
          if (parent.userData.zone) return;
        if (drawable(part) && !part.userData.pickOnly && materialVisible(part)) parts.push(part);
      });
    } else if (hit.kind === 'stair') {
      for (const part of hit.details.children) if (part.userData.stair) collect(part);
    } else {
      for (const part of hit.wall.children) {
        const opening = part.userData.opening;
        if (
          (hit.kind === 'wall' && opening === undefined) ||
          (hit.kind === 'opening' && opening === hit.index && !part.userData.balcony) ||
          (hit.kind === 'balcony' && opening === hit.index && part.userData.balcony)
        )
          collect(part);
      }
    }
    work.updateWorldMatrix(true, false);
    const inverse = new THREE.Matrix4().copy(work.matrixWorld).invert();
    overlay = new THREE.Group();
    for (const part of parts) {
      part.updateWorldMatrix(true, false);
      const material = part.isLine
        ? new THREE.LineBasicMaterial({ color: 0x19a6df, transparent: true, opacity: 0.8, depthWrite: false })
        : new THREE.MeshBasicMaterial({
            color: 0x19a6df,
            transparent: true,
            opacity: 0.35,
            depthWrite: false,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          });
      const copy = part.isLineSegments
        ? new THREE.LineSegments(part.geometry, material)
        : part.isLineLoop
          ? new THREE.LineLoop(part.geometry, material)
          : part.isLine
            ? new THREE.Line(part.geometry, material)
            : new THREE.Mesh(part.geometry, material);
      copy.matrixAutoUpdate = false;
      copy.matrix.multiplyMatrices(inverse, part.matrixWorld);
      copy.renderOrder = 10;
      overlay.add(copy);
    }
    work.add(overlay);
    invalidate();
  }
  return {
    pick,
    show,
    clear,
    dispose() {
      clear();
      label.remove();
    },
  };
}
