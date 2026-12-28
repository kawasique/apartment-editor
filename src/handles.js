import * as THREE from 'three';
import { fits, openingDimensions, snapValue, clampSize, openingRange } from './core';
import { canPlace } from './collision';
import { buildFurniture } from './furniture';
import './handles.css';

export function createHandles(container, invalidate, previewOpening, previewFurniture) {
  const root = document.createElement('div');
  root.className = 'editor-handles';
  container.append(root);
  const abort = new AbortController();
  let state, camera, object, mark, drag;
  const nodes = new Map();
  const placed = [];
  let hub;
  const vector = (x, y, z) => new THREE.Vector3(x, y, z);
  const project = (point) => {
    const p = point.clone().project(camera);
    return {
      x: ((p.x + 1) * container.clientWidth) / 2,
      y: ((1 - p.y) * container.clientHeight) / 2,
      visible: p.z >= -1 && p.z <= 1 && Number.isFinite(p.x) && Number.isFinite(p.y),
    };
  };
  function node(key, text, label, className = '') {
    let el = nodes.get(key);
    if (!el) {
      el = document.createElement('button');
      el.type = 'button';
      el.className = `editor-handle ${className}`;
      el.dataset.handle = key;
      el.setAttribute('aria-label', label);
      el.title = label;
      root.append(el);
      nodes.set(key, el);
    }
    el.textContent = text;
    return el;
  }
  function show(key, text, label, point, className = '', offsetX = 0, offsetY = 0) {
    const el = node(key, text, label, className),
      p = project(point);
    el.hidden = !p.visible;
    if (hub && className === 'editor-handle--square') {
      const dx = p.x - hub.x,
        dy = p.y - hub.y,
        d = Math.hypot(dx, dy);
      if (d < 0.6 && key !== 'height-1') {
        el.hidden = true;
        return p;
      }
      if (d > 0.6) {
        let radius = Math.max(26, d);
        while (
          radius < d + 110 &&
          placed.some(
            (q) => Math.hypot(hub.x + (dx * radius) / d - q.x, hub.y + (dy * radius) / d - q.y) < 24,
          )
        )
          radius += 5;
        offsetX = dx * (radius / d - 1);
        offsetY = dy * (radius / d - 1);
      }
      placed.push({ x: p.x + offsetX, y: p.y + offsetY });
      if (Math.hypot(offsetX, offsetY) > 1) {
        const id = `lead-${key}`;
        if (!nodes.has(id)) {
          const lead = document.createElement('span');
          lead.className = 'handle-lead';
          nodes.set(id, lead);
          root.prepend(lead);
        }
        const lead = nodes.get(id);
        lead.hidden = el.hidden;
        Object.assign(lead.style, {
          left: `${p.x}px`,
          top: `${p.y}px`,
          width: `${Math.hypot(offsetX, offsetY)}px`,
          transform: `rotate(${Math.atan2(offsetY, offsetX)}rad)`,
        });
      }
    }
    el.style.left = `${p.x + offsetX}px`;
    el.style.top = `${p.y + offsetY}px`;
    return p;
  }
  function rounded(value) {
    return `${value.toFixed(2)} м`;
  }
  function positionLabel(key, text, point, x = 0, y = -20) {
    let el = nodes.get(key);
    if (!el) {
      el = document.createElement('span');
      el.className = 'editor-handle-label';
      root.append(el);
      nodes.set(key, el);
    }
    const p = project(point);
    el.hidden = !p.visible;
    el.textContent = text;
    el.style.left = `${p.x + x}px`;
    el.style.top = `${p.y + y}px`;
  }
  function resetPreview(d) {
    if (d.originalChildren) {
      for (const child of d.target.children.slice()) disposeTree(child);
      if (d.target.parent) d.target.add(...d.originalChildren);
      else for (const child of d.originalChildren) disposeTree(child);
    }
    if (d.target) {
      d.target.position.copy(d.position);
      d.target.rotation.copy(d.rotation);
      d.target.scale.copy(d.scale);
      d.target.updateMatrixWorld(true);
    }
  }
  function disposeTree(root) {
    root.removeFromParent();
    const resources = new Set();
    root.traverse((part) => {
      if (part.geometry) resources.add(part.geometry);
      for (const material of [].concat(part.material ?? [])) {
        resources.add(material);
        if (material.map) resources.add(material.map);
      }
    });
    resources.forEach((resource) => resource.dispose());
  }
  function finish(commit) {
    if (!drag) return;
    const d = drag;
    drag = undefined;
    resetPreview(d);
    if (d.kind === 'opening') previewOpening?.(null);
    else previewFurniture?.(null);
    if (commit && d.patch) {
      if (d.kind === 'furniture') state.updateFurniture(d.id, d.patch);
      else state.changeOpening(d.patch);
    }
    invalidate();
  }
  function update(next, nextCamera, nextObject, nextMark, hide) {
    if (
      drag &&
      (hide ||
        next.selectedId !== drag.selectedId ||
        next.opening !== drag.opening ||
        (drag.kind === 'furniture' ? nextObject !== drag.target : nextMark !== drag.target))
    )
      finish(false);
    state = next;
    camera = nextCamera;
    object = nextObject;
    mark = nextMark;
    for (const el of nodes.values()) el.hidden = true;
    placed.length = 0;
    hub = null;
    if (hide || !camera || state.drawing || state.placement) return;
    const selectedFurniture = state.furniture.find((item) => item.id === state.selectedId);
    const f =
      selectedFurniture && drag?.kind === 'furniture' && drag.dimension !== 'rotate'
        ? { ...selectedFurniture, ...drag.patch }
        : selectedFurniture;
    const o = state.room.openings?.[state.opening];
    if (o && mark) {
      mark.updateWorldMatrix(true, false);
      const flat = mark.scale.y < 0.05;
      const half = o.width / 2;
      hub = project(mark.position);
      for (const sign of [-1, 1])
        show(
          `opening-width-${sign}`,
          '',
          'Изменить ширину проёма',
          mark.localToWorld(vector(sign * half, 0, 0)),
          'editor-handle--square',
        );
      const width = drag?.kind === 'opening' && drag.patch?.width !== undefined ? drag.patch.width : o.width;
      const edge = project(mark.localToWorld(vector(half, 0, 0)));
      const vertical = Math.abs(edge.y - hub.y) > Math.abs(edge.x - hub.x);
      positionLabel(
        'opening-size',
        rounded(width),
        mark.localToWorld(vector(0, 0, 0)),
        vertical ? -43 : 0,
        vertical ? 0 : flat ? -24 : 22,
      );
      if (
        !flat &&
        state.view !== 'top' &&
        !(
          state.contextMode === 'off' &&
          state.room.loft === 'hall' &&
          openingDimensions(state.room, o).height > mark.scale.y + 0.001 &&
          !drag
        )
      ) {
        show(
          'opening-height',
          '',
          'Изменить высоту проёма',
          mark.localToWorld(vector(0, 0.5, 0)),
          'editor-handle--square',
        );
        const height =
          drag?.kind === 'opening' && drag.patch?.height !== undefined
            ? drag.patch.height
            : openingDimensions(state.room, o).height;
        positionLabel('opening-height-label', rounded(height), mark.localToWorld(vector(0, 0.5, 0)), 0, -25);
      }
      if (o.type === 'door')
        show(
          'flip',
          '↻',
          'Развернуть дверь',
          mark.localToWorld(vector(0, 0, 0)),
          'editor-handle--action',
          vertical ? 32 : flat ? 0 : 43,
          vertical ? 0 : flat ? 30 : -27,
        );
      return;
    }
    if (!f || !object) return;
    object.updateWorldMatrix(true, false);
    const flat = object.children[1]?.visible || state.view === 'top' || state.display === 'plan';
    const y = flat ? 0.08 : f.height;
    hub = project(object.localToWorld(vector(0, y, 0)));
    if (drag?.key !== 'rotate') {
      for (const [axis, size] of [
        ['width', f.width],
        ['depth', f.depth],
      ]) {
        for (const sign of [-1, 1]) {
          const p = axis === 'width' ? vector((sign * size) / 2, y, 0) : vector(0, y, (sign * size) / 2);
          show(
            `${axis}-${sign}`,
            '',
            axis === 'width' ? 'Изменить ширину' : 'Изменить глубину',
            object.localToWorld(p),
            'editor-handle--square',
          );
        }
        const val = drag?.patch?.[axis] ?? f[axis];
        const p = axis === 'width' ? vector(0, y, -f.depth / 2) : vector(f.width / 2, y, 0);
        if (drag?.dimension === axis)
          positionLabel(
            `${axis}-label`,
            rounded(val),
            object.localToWorld(p),
            axis === 'depth' ? 30 : 0,
            -22,
          );
      }
      if (!flat) {
        show(
          'height-1',
          '',
          'Изменить высоту',
          object.localToWorld(vector(0, f.height, 0)),
          'editor-handle--square',
        );
        if (drag?.dimension === 'height')
          positionLabel(
            'height-label',
            rounded(drag?.patch?.height ?? f.height),
            object.localToWorld(vector(0, f.height, 0)),
            34,
            -18,
          );
      }
    }
    if (!drag || drag.key === 'rotate') {
      const center = object.localToWorld(vector(0, y, 0));
      const origin = project(center);
      const corners = [-1, 1].flatMap((a) =>
        [-1, 1].map((b) => project(object.localToWorld(vector((a * f.width) / 2, y, (b * f.depth) / 2)))),
      );
      const radius = drag?.radius ?? Math.max(60, origin.y - Math.min(...corners.map((p) => p.y)) + 34);
      const theta = drag?.turns ?? 0;
      const p = show(
        'rotate',
        '↻',
        'Повернуть предмет',
        center,
        'editor-handle--rotate',
        radius * Math.sin(theta),
        -radius * Math.cos(theta),
      );
      if (!drag) return;
      positionLabel(
        'rotation-label',
        `${Math.round(((drag?.patch?.rotation ?? f.rotation) * 180) / Math.PI)}°`,
        center,
        0,
        0,
      );
      const ring = node('ring', '', 'Поворот', 'editor-handle--ring');
      ring.style.width = ring.style.height = `${2 * radius}px`;
      ring.disabled = true;
      ring.hidden = !p.visible;
      ring.style.left = `${p.x}px`;
      ring.style.top = `${p.y}px`;
    }
  }
  function down(e) {
    const key = e.target.dataset.handle;
    if (!key || e.button !== 0 || drag) return;
    e.preventDefault();
    e.stopPropagation();
    const o = state.room.openings?.[state.opening];
    if (key === 'flip') {
      state.changeOpening({ flip: !o.flip });
      invalidate();
      return;
    }
    const opening = key.startsWith('opening-');
    const target = opening ? mark : object;
    const item = opening ? o : state.furniture.find((f) => f.id === state.selectedId);
    if (!target || !item) return;
    const dimension = opening ? (key === 'opening-height' ? 'height' : 'width') : key.split('-')[0];
    const sign = key.endsWith('--1') ? -1 : 1;
    const base =
      opening && dimension === 'height' ? openingDimensions(state.room, item).height : item[dimension];
    target.updateWorldMatrix(true, false);
    const center = target.localToWorld(
      vector(
        0,
        opening
          ? 0
          : object.children[1]?.visible || state.view === 'top' || state.display === 'plan'
            ? 0.08
            : item.height,
        0,
      ),
    );
    const axis =
      dimension === 'width' ? vector(1, 0, 0) : dimension === 'depth' ? vector(0, 0, 1) : vector(0, 1, 0);
    // Ignore preview scale when measuring screen pixels per metre.
    const worldAxis = axis.transformDirection(target.matrixWorld);
    const a = project(center),
      b = project(center.clone().add(worldAxis));
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const rect = container.getBoundingClientRect();
    a.x += rect.left;
    a.y += rect.top;
    if (key !== 'rotate' && dx * dx + dy * dy < 9) return;
    drag = {
      key,
      kind: opening ? 'opening' : 'furniture',
      target,
      item: { ...item },
      id: item.id,
      selectedId: state.selectedId,
      opening: state.opening,
      position: target.position.clone(),
      rotation: target.rotation.clone(),
      scale: target.scale.clone(),
      dimension,
      sign,
      base,
      dx,
      dy,
      x: e.clientX,
      y: e.clientY,
      center: a,
      pointer: e.pointerId,
      angle: Math.atan2(e.clientY - a.y, e.clientX - a.x),
      lastAngle: Math.atan2(e.clientY - a.y, e.clientX - a.x),
      turns: 0,
    };
    drag.radius = Math.hypot(e.clientX - a.x, e.clientY - a.y);
    e.target.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const d = drag;
    if (!d || e.pointerId !== d.pointer) return;
    e.preventDefault();
    e.stopPropagation();
    let patch;
    if (d.key === 'rotate') {
      const angle = Math.atan2(e.clientY - d.center.y, e.clientX - d.center.x);
      let delta = angle - d.lastAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      d.turns += delta;
      d.lastAngle = angle;
      const direction = camera.getWorldDirection(vector(0, 0, 0)).y < 0 ? -1 : 1;
      let rotation = d.item.rotation + d.turns * direction;
      if (state.snap) rotation = (Math.round((rotation * 12) / Math.PI) * Math.PI) / 12;
      patch = { rotation };
      if (state.wallLock && !canPlace(state.room, { ...d.item, ...patch })) return;
      d.target.rotation.y = rotation;
    } else {
      const distance = ((e.clientX - d.x) * d.dx + (e.clientY - d.y) * d.dy) / (d.dx * d.dx + d.dy * d.dy);
      const multiplier = d.dimension === 'height' ? 1 : 2 * d.sign;
      let value = d.base + distance * multiplier;
      value = Math.max(
        d.kind === 'opening' && d.dimension === 'width' ? 0.3 : 0.1,
        snapValue(value, state.snap ? state.step : 0.001),
      );
      if (d.kind === 'furniture') value = clampSize(d.item, d.dimension, value);
      else {
        const { min, max } = openingRange(state.room, d.item, d.dimension);
        if (min > max) return;
        value = Math.min(max, Math.max(min, value));
      }
      patch = { [d.dimension]: value };
      if (d.kind === 'opening') {
        if (!fits(state.room, { ...d.item, ...patch }, d.opening)) return;
        if (d.dimension === 'width') d.target.scale.x = (d.scale.x * value) / d.base;
        else {
          d.target.scale.y = value;
          d.target.position.y = d.position.y + (value - d.base) / 2;
        }
        previewOpening?.(patch);
      } else {
        if (state.wallLock && !canPlace(state.room, { ...d.item, ...patch })) return;
        const item = { ...d.item, ...patch };
        const zones = state.showZones && (!state.selectedId || d.id === state.selectedId);
        const models = [
          buildFurniture(item, false, state.cad, zones, true),
          buildFurniture(item, true, true, zones, true),
        ];
        models.forEach((model, i) => (model.visible = d.target.children[i].visible));
        if (!d.originalChildren) {
          d.originalChildren = d.target.children.slice();
          d.target.remove(...d.originalChildren);
        } else {
          for (const child of d.target.children.slice()) disposeTree(child);
        }
        d.target.add(...models);
      }
    }
    d.patch = patch;
    if (d.kind === 'furniture') previewFurniture?.({ ...d.item, ...patch });
    d.target.updateMatrixWorld(true);
    invalidate();
  }
  root.addEventListener('pointerdown', down, { signal: abort.signal });
  root.addEventListener('pointermove', move, { signal: abort.signal });
  root.addEventListener(
    'pointerup',
    (e) => {
      if (drag?.pointer === e.pointerId) {
        e.stopPropagation();
        finish(true);
      }
    },
    { signal: abort.signal },
  );
  root.addEventListener(
    'pointercancel',
    (e) => {
      if (drag?.pointer === e.pointerId) finish(false);
    },
    { signal: abort.signal },
  );
  root.addEventListener(
    'lostpointercapture',
    (e) => {
      if (drag?.pointer === e.pointerId) finish(false);
    },
    { signal: abort.signal },
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && drag) {
        e.preventDefault();
        e.stopPropagation();
        finish(false);
      }
    },
    { capture: true, signal: abort.signal },
  );
  window.addEventListener('blur', () => finish(false), { signal: abort.signal });
  return {
    update,
    dispose() {
      finish(false);
      abort.abort();
      root.remove();
    },
    get active() {
      return !!drag;
    },
  };
}
