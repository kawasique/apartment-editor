import * as THREE from 'three';
import { walls, snapValue } from './core';
import './wallTools.css';

export function createWallTools(container, canvas, invalidate) {
  const root = document.createElement('div');
  root.className = 'wall-tools';
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.classList.add('wall-tools__drawing');
  root.append(svg);
  const handles = {};
  for (const end of ['a', 'b']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wall-tools__handle';
    button.dataset.end = end;
    button.setAttribute('aria-label', end === 'a' ? 'Переместить начало стены' : 'Переместить конец стены');
    button.title = button.getAttribute('aria-label');
    button.hidden = true;
    root.append(button);
    handles[end] = button;
  }
  container.append(root);

  const abort = new AbortController();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let state, camera, drag, cursor;
  const enabled = (s) => s && s.workspace === 'plan' && s.view === 'top';
  function project(point) {
    const p = new THREE.Vector3(point.x, 0, point.z).project(camera);
    const rect = canvas.getBoundingClientRect();
    const parent = container.getBoundingClientRect();
    return {
      x: rect.left - parent.left + (p.x + 1) * rect.width / 2,
      y: rect.top - parent.top + (1 - p.y) * rect.height / 2,
      visible: p.z >= -1 && p.z <= 1 && Number.isFinite(p.x) && Number.isFinite(p.y),
    };
  }
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    if (!camera || !rect.width || !rect.height) return null;
    ray.setFromCamera(new THREE.Vector2(
      2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height,
    ), camera);
    const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit) return null;
    const snap = state.snap && Number.isFinite(state.step) && state.step > 0;
    return { x: snap ? snapValue(hit.x, state.step) : hit.x, z: snap ? snapValue(hit.z, state.step) : hit.z };
  }
  function element(name, attrs, className, text) {
    const el = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
    if (className) el.setAttribute('class', className);
    if (text !== undefined) el.textContent = text;
    svg.append(el);
  }
  function segment(a, b, className) {
    element('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y }, className);
  }
  function dimension(a, b, length) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const size = Math.hypot(dx, dy);
    if (size < 64 || !a.visible || !b.visible) return;
    const nx = -dy / size, ny = dx / size;
    const offset = 18;
    const p = { x: a.x + nx * offset, y: a.y + ny * offset };
    const q = { x: b.x + nx * offset, y: b.y + ny * offset };
    segment(p, q, 'wall-tools__dimension');
    for (const end of [p, q]) {
      segment({ x: end.x - nx * 4, y: end.y - ny * 4 }, { x: end.x + nx * 4, y: end.y + ny * 4 }, 'wall-tools__dimension');
    }
    const x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
    element('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central' },
      'wall-tools__label', `${length.toFixed(2)} м`);
  }
  function finish(commit) {
    if (!drag) return;
    const current = drag;
    drag = undefined;
    if (handles[current.end].hasPointerCapture(current.pointer)) handles[current.end].releasePointerCapture(current.pointer);
    if (commit && current.point) state.editWall(current.end, current.point);
    invalidate();
  }
  function update(next, nextCamera) {
    if (drag && (!enabled(next) || next.drawing || next.placement || next.opening !== -1 ||
      next.wall !== drag.wall || next.room !== drag.room)) finish(false);
    state = next;
    camera = nextCamera;
    svg.replaceChildren();
    if (!enabled(state) || !camera) {
      for (const handle of Object.values(handles)) handle.hidden = true;
      cursor = undefined;
      return;
    }
    if (!state.drawing) cursor = undefined;
    let showHandles = false;
    const segments = walls(state.room);
    segments.forEach((wall, index) => {
      const a = project(drag?.wall === index && drag.end === 'a' && drag.point ? drag.point : wall.a);
      const b = project(drag?.wall === index && drag.end === 'b' && drag.point ? drag.point : wall.b);
      const aWorld = drag?.wall === index && drag.end === 'a' && drag.point ? drag.point : wall.a;
      const bWorld = drag?.wall === index && drag.end === 'b' && drag.point ? drag.point : wall.b;
      dimension(a, b, Math.hypot(bWorld.x - aWorld.x, bWorld.z - aWorld.z));
      if (index === state.wall && !state.drawing && a.visible && b.visible) {
        segment(a, b, 'wall-tools__selected');
        const locked = state.room.loft && index < state.room.points.length;
        if (!locked && !state.placement && state.opening === -1) {
          showHandles = true;
          for (const [end, p] of [['a', a], ['b', b]]) {
            handles[end].style.left = `${p.x}px`;
            handles[end].style.top = `${p.y}px`;
          }
        }
      }
    });
    for (const handle of Object.values(handles)) handle.hidden = !showHandles;
    if (state.drawing && state.draftPoints.length && cursor) {
      const first = state.draftPoints[0];
      const last = state.draftPoints[state.draftPoints.length - 1];
      const closing = !state.partition && state.draftPoints.length >= 3 &&
        Math.hypot(cursor.x - first.x, cursor.z - first.z) < 0.1;
      const target = closing ? first : cursor;
      const a = project(last), b = project(target);
      if (a.visible && b.visible) {
        segment(a, b, closing ? 'wall-tools__preview wall-tools__preview--close' : 'wall-tools__preview');
        element('circle', { cx: b.x, cy: b.y, r: closing ? 7 : 3 }, closing ? 'wall-tools__close' : 'wall-tools__point');
        const length = Math.hypot(target.x - last.x, target.z - last.z);
        element('text', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 10, 'text-anchor': 'middle' },
          'wall-tools__label wall-tools__label--preview', `${length.toFixed(2)} м`);
      }
    }
  }
  function onDown(event) {
    const end = event.currentTarget.dataset.end;
    if (event.button !== 0 || drag || !enabled(state) || state.drawing) return;
    event.preventDefault();
    event.stopPropagation();
    drag = { end, pointer: event.pointerId, wall: state.wall, room: state.room };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onMove(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    event.preventDefault();
    event.stopPropagation();
    drag.point = point(event);
    invalidate();
  }
  for (const handle of Object.values(handles)) {
    handle.addEventListener('pointerdown', onDown, { signal: abort.signal });
    handle.addEventListener('pointermove', onMove, { signal: abort.signal });
    handle.addEventListener('pointerup', (event) => {
      if (drag?.pointer === event.pointerId) {
        event.stopPropagation();
        finish(true);
      }
    }, { signal: abort.signal });
    handle.addEventListener('pointercancel', (event) => {
      if (drag?.pointer === event.pointerId) finish(false);
    }, { signal: abort.signal });
    handle.addEventListener('lostpointercapture', (event) => {
      if (drag?.pointer === event.pointerId) finish(false);
    }, { signal: abort.signal });
  }
  canvas.addEventListener('pointermove', (event) => {
    if (!enabled(state) || !state.drawing || drag) return;
    cursor = point(event);
    invalidate();
  }, { signal: abort.signal });
  canvas.addEventListener('pointerleave', () => {
    if (cursor) {
      cursor = undefined;
      invalidate();
    }
  }, { signal: abort.signal });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drag) {
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    }
  }, { capture: true, signal: abort.signal });
  window.addEventListener('blur', () => finish(false), { signal: abort.signal });
  return {
    update,
    dispose() {
      finish(false);
      abort.abort();
      root.remove();
    },
  };
}
