import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createHandles } from './handles';
import { buildTower, eyeController } from './tour';
import { createDoors } from './doorInteraction';
import { buildContext } from './contextFloors';
import { stairFor } from './building';
import { buildLoftDetails } from './loft';
import { buildCity } from './environment';
import { createWallTools } from './wallTools';
import { buildArchitecture } from './architecture';
import { createHover } from './hover';
import { buildGarden } from './nordicExterior';
import { buildFurniture } from './furniture';
import { snapValue, walls, fits, openingDimensions } from './core';
import { constrainMove } from './collision';

function disposeTree(root) {
  if (!root) return;
  root.removeFromParent();
  const resources = new Set();
  root.traverse((o) => {
    if (o.geometry) resources.add(o.geometry);
    for (const m of [].concat(o.material ?? [])) {
      resources.add(m);
      if (m.map) resources.add(m.map);
    }
  });
  resources.forEach((r) => r.dispose());
}
export function createViewport(container, cb) {
  const scene = new T.Scene(),
    renderer = new T.WebGLRenderer({ antialias: true });
  const el = renderer.domElement;
  container.append(el);
  const work = new T.Group();
  scene.add(work);
  let city, tower, details, eye, looking, doors, context;
  const hint = document.createElement('div');
  hint.className = 'door-hint';
  container.append(hint);
  function lock() {
    if (document.pointerLockElement === el) return;
    try {
      el.requestPointerLock?.()?.catch(() => invalidate());
    } catch {
      invalidate();
    }
  }
  function unlock() {
    if (document.pointerLockElement === el) document.exitPointerLock();
  }
  const designing = () => state.workspace === 'plan';
  const touring = () => state.view === 'walk' || state.view === 'building';
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setClearColor(0xe9eeef);
  const sun = new T.DirectionalLight(0xfff4e6, 1.65);
  sun.position.set(-4, 10, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 0.1, far: 50 });
  sun.shadow.normalBias = 0.018;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  scene.add(sun, new T.HemisphereLight(0xffffff, 0xb4becb, 1.85));
  const perspective = new T.PerspectiveCamera(38, 1, 0.05, 500);
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 500);
  const ray = new T.Raycaster(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const objects = new Map(),
    keys = new Set(),
    abort = new AbortController();
  const listen = (target, name, fn, capture = false) =>
    target.addEventListener(name, fn, { capture, signal: abort.signal });
  let state,
    architecture,
    wallPlan,
    grid,
    draft,
    openingMark,
    camera,
    controls,
    bounds,
    drag,
    frame,
    dirty = true,
    previous = 0;
  const invalidate = () => {
    dirty = true;
  };
  const hover = createHover(container, work, invalidate);
  const handles = createHandles(container, invalidate, previewOpening, cb.onFurniturePreview);
  let previewed = false;
  function rebuildWalls(room) {
    hover.clear();
    disposeTree(architecture);
    disposeTree(wallPlan);
    const hall = room.loft === 'gallery' ? state.below[0]?.room : null;
    const limit =
      room.loft === 'hall' && (state.contextMode === 'off' || state.view === 'top')
        ? (room.deck?.rise ?? room.height / 2)
        : undefined;
    architecture = buildArchitecture(room, false, state.cad, false, { hall, limit });
    wallPlan = buildArchitecture(room, true, true, false, { hall, limit });
    work.add(architecture, wallPlan);
    invalidate();
  }
  function previewOpening(patch) {
    if (!patch && !previewed) return;
    previewed = !!patch;
    const room = state.room;
    rebuildWalls(
      patch
        ? { ...room, openings: room.openings.map((o, i) => (i === state.opening ? { ...o, ...patch } : o)) }
        : room,
    );
  }
  const wallTools = createWallTools(container, el, invalidate);
  const selected = () => state.furniture.find((f) => f.id === state.selectedId);
  const snap = (n) => snapValue(n, state.snap ? state.step : 0.001);
  function resize() {
    if (!bounds) return;
    const w = container.clientWidth || 1,
      h = container.clientHeight || 1,
      a = w / h;
    renderer.setSize(w, h, false);
    const half =
      Math.max(
        bounds.w / a,
        state.view === 'front'
          ? state.room.height +
              (state.room.loft === 'gallery' ? (state.below[0].room.deck?.rise ?? state.room.height) : 0)
          : bounds.d,
      ) * (state.room.loft && state.view === 'top' ? 0.635 : 0.59);
    Object.assign(ortho, { left: -half * a, right: half * a, top: half, bottom: -half });
    perspective.aspect = a;
    perspective.updateProjectionMatrix();
    ortho.updateProjectionMatrix();
    invalidate();
  }
  function fit() {
    controls?.dispose();
    const top = state.view === 'top',
      three = state.view === '3d' || touring();
    camera = three ? perspective : ortho;
    camera.up.set(0, top ? 0 : 1, top ? -1 : 0);
    camera.zoom = 1;
    perspective.fov = state.view === 'walk' ? 71 : 38;
    perspective.updateProjectionMatrix();
    eye = looking = null;
    keys.clear();
    if (state.view === 'walk') {
      controls = null;
      eye = eyeController(camera, state, bounds, (level, i) => doors?.isOpen(level, i));
      resize();
      return;
    }
    camera.rotation.order = 'XYZ';
    const { x, z, w, d } = bounds;
    const isolated = state.contextMode === 'off' && state.room.loft;
    const target = new T.Vector3(
      x,
      top
        ? 0
        : (isolated && state.room.loft === 'hall'
            ? (state.room.deck?.rise ?? state.room.height / 2)
            : state.room.height) * 0.35,
      z,
    );
    if (!top && state.room.loft === 'gallery') target.y = 0.22;
    if (state.view === 'building') {
      const box = new T.Box3().setFromObject(tower);
      box.getCenter(target);
    }
    const dist =
      (Math.max(w, d) * (state.room.loft === 'gallery' ? 1.99 : 1.91)) / Math.min(1, perspective.aspect);
    camera.position
      .copy(target)
      .add(
        three
          ? new T.Vector3(0.48, 0.85, 1).normalize().multiplyScalar(dist)
          : top
            ? new T.Vector3(0, 60, 0)
            : new T.Vector3(0, 0, 60),
      );
    camera.lookAt(target);
    if (state.view === 'building') {
      const radius = new T.Box3().setFromObject(tower).getBoundingSphere(new T.Sphere()).radius;
      camera.position
        .copy(target)
        .add(
          new T.Vector3(0.54, state.room.nordic && state.previewMode === 'full' ? 0.27 : 0.7, 1)
            .normalize()
            .multiplyScalar((radius * (state.room.nordic ? 2.26 : 2.91)) / Math.min(1, perspective.aspect)),
        );
      camera.lookAt(target);
    }
    controls = new OrbitControls(camera, el);
    controls.target.copy(target);
    controls.enableRotate = three;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.zoomToCursor = true;
    controls.minZoom = 0.15;
    controls.maxZoom = 35;
    controls.minDistance = 0.4;
    controls.maxDistance = 160;
    controls.addEventListener('change', invalidate);
    controls.update();
    resize();
  }
  function makeGrid() {
    disposeTree(grid);
    grid = new T.Group();
    work.add(grid);
    if (!state.grid) return;
    const size = Math.min(100, Math.max(20, 2 * Math.ceil(Math.max(bounds.w, bounds.d) * 0.8)));
    for (const step of [state.step, 1]) {
      const g = new T.GridHelper(size, Math.round(size / step), 0x60989c, 0x658b94);
      g.material.transparent = true;
      g.material.opacity = step === 1 ? 0.23 : 0.074;
      g.material.depthWrite = false;
      g.position.set(Math.round(bounds.x), 0.004, Math.round(bounds.z));
      if (state.view === 'front') {
        g.rotation.x = Math.PI / 2;
        g.position.z = bounds.z + bounds.d / 2 + 0.08;
      }
      grid.add(g);
    }
  }
  function update(next) {
    hover.clear();
    const old = state;
    state = next;
    if (drag?.opening !== undefined && state.opening !== drag.opening) drag = null;
    if (drag?.id && drag.id !== state.selectedId) drag = null;
    const reset =
      old?.view !== state.view ||
      old?.below.length !== state.below.length ||
      old?.previewMode !== state.previewMode ||
      (old?.room.points !== state.room.points && state.wall === -1);
    const style = old?.cad !== state.cad;
    const preview = touring();
    renderer.clippingPlanes =
      !preview && state.contextMode === 'off'
        ? [
            new T.Plane(
              new T.Vector3(0, -1, 0),
              (state.room.loft === 'hall'
                ? (state.room.deck?.rise ?? state.room.height / 2)
                : state.room.height) + 0.001,
            ),
          ]
        : [];
    if (state.view !== 'walk' && old?.view === 'walk') {
      unlock();
      hint.textContent = '';
    }
    if (
      reset ||
      style ||
      old?.above !== state.above ||
      old?.contextMode !== state.contextMode ||
      old?.room !== state.room
    ) {
      disposeTree(context);
      context = null;
      if (!preview && state.contextMode !== 'off') {
        context = buildContext(state);
        work.add(context);
      }
    }
    sun.position.set(...(preview ? (state.room.nordic ? [6, 10, 12] : [8, 11, -12]) : [-4, 10, 5]));
    renderer.shadowMap.enabled = preview && (!state.cad || state.view === 'walk');
    renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
    work.visible = !preview;
    const garden = state.below[0]?.room.nordic ?? state.room.nordic;
    if (city && city.userData.garden !== garden) {
      disposeTree(city);
      city = null;
    }
    const surroundings =
      state.view === 'walk' ||
      (garden && state.view === 'building' && state.previewMode === 'full' && !state.cad);
    if (surroundings && !city) {
      city = garden ? buildGarden() : buildCity();
      city.userData.garden = garden;
      scene.add(city);
    }
    if (city) city.visible = surroundings;
    scene.fog = surroundings ? (garden ? new T.Fog(0xe9eeef, 24, 85) : new T.Fog(0xc3b2ac, 120, 440)) : null;
    if (
      !preview ||
      reset ||
      style ||
      old?.room !== state.room ||
      old?.furniture !== state.furniture ||
      old?.above !== state.above
    ) {
      disposeTree(tower);
      tower = null;
      doors = null;
      if (preview) {
        tower = buildTower(state);
        scene.add(tower);
        if (state.view === 'walk') doors = createDoors(tower, perspective);
      }
    }
    if (
      style ||
      state.room !== old?.room ||
      reset ||
      old?.contextMode !== state.contextMode ||
      old?.below !== state.below
    ) {
      rebuildWalls(state.room);
      const xs = state.room.points.map((p) => p.x),
        zs = state.room.points.map((p) => p.z);
      for (const group of wallPlan.children) {
        if (!state.room.openings?.some((o) => o.wall === group.userData.wallIndex && o.balcony)) continue;
        const box = new T.Box3().setFromObject(group);
        xs.push(box.min.x, box.max.x);
        zs.push(box.min.z, box.max.z);
      }
      if (state.room.loft === 'gallery') xs.push(...state.below[0].room.points.map((p) => p.x));
      bounds = {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        z: (Math.min(...zs) + Math.max(...zs)) / 2,
        w: Math.max(1, Math.max(...xs) - Math.min(...xs)),
        d: Math.max(1, Math.max(...zs) - Math.min(...zs)),
      };
      resize();
    }
    if (
      reset ||
      style ||
      old?.room !== state.room ||
      old?.display !== state.display ||
      old?.contextMode !== state.contextMode
    ) {
      disposeTree(details);
      details = buildLoftDetails(
        state.room,
        state.view === 'top' || state.display === 'plan',
        state.cad,
        state.room.loft === 'gallery',
        state.contextMode === 'off',
      );
      work.add(details);
    }
    if (
      state.workspace !== old?.workspace ||
      state.wall !== old?.wall ||
      details.userData.focused === undefined
    ) {
      const focused = designing() && state.wall === -2;
      details.userData.focused = focused;
      for (const part of details.children)
        if (part.userData.stair) {
          if (!part.userData.baseColor) part.userData.baseColor = part.material.color.clone();
          part.material.color.copy(part.userData.baseColor);
          if (focused) part.material.color.lerp(new T.Color(0x008db5), 0.52);
        }
    }
    if (reset) fit();
    if (reset || old?.grid !== state.grid || old?.step !== state.step) makeGrid();
    for (const [id, g] of objects)
      if (!state.furniture.some((f) => f.id === id)) {
        disposeTree(g);
        objects.delete(id);
      }
    for (const f of state.furniture) {
      let g = objects.get(f.id);
      const active = f.id === state.selectedId;
      const zones = state.showZones && (!state.selectedId || active);
      const key = [
        f.type,
        f.width,
        f.depth,
        f.height,
        f.ottoman,
        f.upper,
        f.round,
        JSON.stringify(f.modules),
        f.style,
        active,
        zones,
        zones ? f.rotation : 0,
      ].join('/');
      if (style || g?.userData.key !== key) {
        disposeTree(g);
        g = new T.Group();
        g.add(
          buildFurniture(f, false, state.cad, zones, active),
          buildFurniture(f, true, true, zones, active),
        );
        g.userData.key = key;
        g.userData.id = f.id;
        work.add(g);
        objects.set(f.id, g);
      }
      g.position.set(f.x, 0, f.z);
      g.rotation.set(0, f.rotation, 0);
      g.scale.setScalar(1);
      g.visible = !designing() || state.showContext;
    }
    disposeTree(draft);
    disposeTree(openingMark);
    const opening = state.room.openings?.[state.opening];
    wallPlan.traverse((part) => {
      if (part.userData.doorSector)
        part.material.opacity =
          part.userData.opening === state.opening && !part.parent.userData.upper ? 0.24 : 0;
    });
    if (opening) {
      const { a, b } = walls(state.room)[opening.wall];
      const theta = Math.atan2(b.z - a.z, b.x - a.x);
      openingMark = new T.Mesh(
        new T.BoxGeometry(opening.width, 1, 0.22),
        new T.MeshBasicMaterial({ color: 0x028bcc, transparent: true, opacity: 0.35, depthWrite: false }),
      );
      openingMark.position.set(
        a.x + opening.offset * Math.cos(theta),
        state.view === 'top' ? 0.09 : 1.05,
        a.z + opening.offset * Math.sin(theta),
      );
      openingMark.rotation.y = -theta;
      work.add(openingMark);
    }
    if (state.drawing && state.draftPoints.length) {
      const pts = state.draftPoints.map((p) => new T.Vector3(p.x, 0.12, p.z));
      draft = new T.Group();
      work.add(draft);
      const geo = new T.BufferGeometry().setFromPoints(pts);
      draft.add(
        new T.Line(geo, new T.LineBasicMaterial({ color: 0x00886a, depthTest: false })),
        new T.Points(
          geo,
          new T.PointsMaterial({ color: 0x00886a, size: 7, sizeAttenuation: false, depthTest: false }),
        ),
      );
      draft.children.forEach((o) => (o.renderOrder = 20));
    }
    el.style.cursor = eye ? 'grab' : state.drawing || state.placement ? 'crosshair' : 'default';
    invalidate();
  }
  function point(e) {
    const r = el.getBoundingClientRect();
    ray.setFromCamera(
      { x: (2 * (e.clientX - r.left)) / r.width - 1, y: 1 - (2 * (e.clientY - r.top)) / r.height },
      camera,
    );
    return ray.ray.intersectPlane(plane, new T.Vector3());
  }
  function down(e) {
    if (e.button !== 0 || !state) return;
    if (eye) {
      if (document.pointerLockElement === el) {
        doors?.toggle();
        invalidate();
        return;
      }
      lock();
      looking = { x: e.clientX, y: e.clientY, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
      return;
    }
    if (touring()) return;
    const p = point(e);
    if (state.drawing || state.placement) {
      e.stopImmediatePropagation();
      if (p) state.drawing ? cb.onAddPoint(snap(p.x), snap(p.z)) : cb.onPlace(p.x, p.z);
      return;
    }
    hover.clear();
    const hit = hover.pick(ray, state, architecture, wallPlan, details, objects);
    if (hit?.wall?.userData.upper) {
      e.stopImmediatePropagation();
      cb.onFacade(hit.wall.userData.sourceWall, hit.kind === 'opening' ? hit.index : undefined);
      return;
    }
    if (hit?.kind === 'stair') {
      e.stopImmediatePropagation();
      cb.onWall(-2);
      return;
    }
    if (hit?.kind === 'wall') {
      cb.onWall(hit.index);
      return;
    }
    const obj = hit?.group;
    if (hit?.kind === 'opening' || hit?.kind === 'balcony') {
      e.stopImmediatePropagation();
      const index = hit.index;
      const opening = state.room.openings[index];
      const { a, b } = walls(state.room)[opening.wall];
      const axis = new T.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
      const start = hit.point;
      const delta = start.clone().add(axis).project(camera).sub(start.clone().project(camera));
      const dx = (delta.x * el.clientWidth) / 2,
        dy = (-delta.y * el.clientHeight) / 2;
      drag = { opening: index, axis, dx, dy, x: e.clientX, y: e.clientY, pointer: e.pointerId };
      el.setPointerCapture(e.pointerId);
      cb.onOpening(index, hit.kind === 'balcony');
      return;
    }
    if (!obj) {
      if (designing() && p && state.view !== 'front') {
        const segments = walls(state.room);
        const index = (state.room.openings ?? []).findIndex((o) => {
          if (state.view !== 'top' && !wallPlan.children[o.wall].visible) return false;
          const { a, b } = segments[o.wall],
            angle = Math.atan2(b.z - a.z, b.x - a.x);
          const x = p.x - a.x,
            z = p.z - a.z;
          return (
            Math.abs(x * Math.cos(angle) + z * Math.sin(angle) - o.offset) < o.width / 2 &&
            Math.abs(z * Math.cos(angle) - x * Math.sin(angle)) < 0.14
          );
        });
        if (index >= 0) {
          cb.onOpening(index);
          return;
        }
      }
      if (designing()) {
        cb.onWall(-1);
        return;
      }
      cb.onSelect(null);
      return;
    }
    e.stopImmediatePropagation();
    const id = obj.userData.id;
    if (p || state.view === 'front') {
      drag = { id, start: p, origin: obj.position.clone(), pointer: e.pointerId, screenX: e.clientX };
      el.setPointerCapture(e.pointerId);
    }
    cb.onSelect(id);
    invalidate();
  }
  function move(e) {
    if (!touring() && !drag && !handles.active && !state.placement && !state.drawing) {
      if (e.buttons) {
        hover.clear();
        return;
      }
      point(e);
      const hit = hover.pick(ray, state, architecture, wallPlan, details, objects);
      hover.show(hit, e);
      el.style.cursor = hit ? 'pointer' : 'default';
      return;
    }
    if (eye && document.pointerLockElement === el) return;
    if (eye && looking?.id === e.pointerId) {
      eye.look(e.clientX - looking.x, e.clientY - looking.y);
      looking.x = e.clientX;
      looking.y = e.clientY;
      invalidate();
      return;
    }
    if (!drag || e.pointerId !== drag.pointer) return;
    if (drag.opening !== undefined) {
      const { dx, dy, x, y, axis, opening } = drag;
      const denom = dx * dx + dy * dy;
      if (denom < 9 || !openingMark || Math.hypot(e.clientX - x, e.clientY - y) < 3) return;
      const o = state.room.openings[opening];
      const offset = snap(o.offset + ((e.clientX - x) * dx + (e.clientY - y) * dy) / denom);
      if (!fits(state.room, { ...o, offset }, opening)) return;
      const { a } = walls(state.room)[o.wall];
      openingMark.position.x = a.x + offset * axis.x;
      openingMark.position.z = a.z + offset * axis.z;
      if (offset !== drag.lastPreview) {
        previewOpening({ offset });
        drag.lastPreview = offset;
      }
      drag.offset = offset;
      invalidate();
      return;
    }
    const g = objects.get(drag.id);
    if (!g) return;
    const place = (x, z) => {
      const f = state.furniture.find((item) => item.id === drag.id);
      const next = state.wallLock
        ? constrainMove(state.room, { ...f, x: g.position.x, z: g.position.z }, x, z)
        : { x, z };
      g.position.set(next.x, 0, next.z);
      invalidate();
    };
    if (state.view === 'front') {
      const shift = ((e.clientX - drag.screenX) * (ortho.right - ortho.left)) / el.clientWidth / ortho.zoom;
      place(snap(drag.origin.x + shift), drag.origin.z);
      return;
    }
    const p = point(e);
    if (!p) return;
    const v = p.sub(drag.start).add(drag.origin);
    place(snap(v.x), snap(v.z));
  }
  function up(e) {
    if (eye) {
      looking = null;
      el.style.cursor = 'grab';
      return;
    }
    if (!drag || e.pointerId !== drag.pointer) return;
    if (e.type === 'pointercancel') {
      drag = null;
      previewOpening(null);
      update(state);
      return;
    }
    if (drag.opening !== undefined) {
      const { offset } = drag;
      drag = null;
      previewOpening(null);
      if (offset !== undefined) cb.onOffset(offset);
      invalidate();
      return;
    }
    const { id, origin: dragOrigin } = drag;
    drag = null;
    const o = objects.get(id);
    if (o && !o.position.equals(dragOrigin)) cb.onMove(id, o.position.x, o.position.z);
    invalidate();
  }
  listen(el, 'pointerdown', down, true);
  listen(el, 'pointermove', move);
  listen(el, 'pointerleave', hover.clear);
  listen(el, 'pointerup', up);
  listen(el, 'pointercancel', up);
  listen(document, 'pointerlockchange', () => {
    if (document.pointerLockElement === el && !eye) unlock();
    looking = null;
    keys.clear();
    invalidate();
  });
  listen(document, 'mousemove', (e) => {
    if (eye && document.pointerLockElement === el) {
      eye.look(e.movementX, e.movementY);
      invalidate();
    }
  });
  listen(window, 'keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]'))
      return;
    if (/^Key[WASD]$/.test(e.code)) keys.add(e.code);
    if (eye && e.code === 'KeyE' && !e.repeat) {
      doors?.toggle();
      invalidate();
    }
    if (e.code === 'KeyF' && !e.repeat) fit();
  });
  listen(window, 'keyup', (e) => keys.delete(e.code));
  listen(window, 'blur', () => keys.clear());
  function walk(dt) {
    const dir = camera.getWorldDirection(new T.Vector3());
    dir.y = 0;
    if (state.view === 'top') dir.set(0, 0, -1);
    if (state.view === 'front') dir.set(0, 1, 0);
    const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const d = dir
      .normalize()
      .multiplyScalar(Number(keys.has('KeyW')) - Number(keys.has('KeyS')))
      .addScaledVector(right, Number(keys.has('KeyD')) - Number(keys.has('KeyA')));
    d.normalize().multiplyScalar((dt * (eye ? 2.35 : 4)) / camera.zoom);
    if (eye) {
      eye.move(d);
      invalidate();
      return;
    }
    controls.target.add(d);
    camera.position.add(d);
    controls.update();
    invalidate();
  }
  // Test the actual wall segments, frames and leaves, not the infinite wall planes.
  const probe = new T.Raycaster();
  function cutaway() {
    const auto = state.display === 'auto' && (!designing() || state.view === 'top');
    const flat =
      state.display === 'plan' || (designing() && state.view === 'top' && state.display === 'auto');
    const options = state.visibility;
    const overhead = auto && camera.getWorldDirection(new T.Vector3()).y < -0.985;
    const drawWalls = flat || state.display === 'walls';
    const blocked = new Set();
    const active = options.focus === 'selected' ? selected() : null;
    if (auto && !overhead) {
      const targets = active ? [active] : options.focus === 'center' ? [] : state.furniture;
      const obstacles = [];
      for (const wall of architecture.children) {
        if (wall.userData.wallIndex !== undefined)
          obstacles.push(...wall.children.filter((m) => m.isMesh && !m.userData.pickOnly));
      }
      if (active && options.furniture) {
        for (const [id, g] of objects)
          if (id !== active.id)
            obstacles.push(...g.children[0].children.filter((m) => m.isMesh && !m.userData.zone));
      }
      architecture.updateMatrixWorld(true);
      if (active) for (const g of objects.values()) g.updateMatrixWorld(true);
      function trace(target) {
        const origin = camera.isOrthographicCamera
          ? new T.Vector3(target.x, target.y, camera.position.z)
          : camera.position;
        const delta = target.clone().sub(origin);
        probe.far = delta.length() - 0.03;
        probe.set(origin, delta.normalize());
        for (const hit of probe.intersectObjects(obstacles, false)) {
          const parent = hit.object.parent;
          blocked.add(parent.userData.wallIndex !== undefined ? parent : parent.parent);
        }
      }
      for (const f of targets) {
        const obj = objects.get(f.id);
        const center = obj.position.clone();
        center.y = f.height * obj.scale.y * 0.55;
        trace(center);
        if (active) {
          for (const sign of [-1, 1]) {
            trace(obj.localToWorld(new T.Vector3(sign * f.width * 0.38, f.height * 0.35, 0)));
            trace(obj.localToWorld(new T.Vector3(0, f.height * 0.35, sign * f.depth * 0.38)));
          }
        }
      }
      if (!active) trace(new T.Vector3(controls.target.x, 0.35, controls.target.z));
    }
    for (const g of architecture.children) {
      const i = g.userData.wallIndex;
      if (i === undefined) {
        if (!state.cad) g.material.color.setHex(flat ? 0xffffff : 0xded7cb);
        continue;
      }
      const eligible = g.userData.upper || i < state.room.points.length ? options.outer : options.inner;
      g.visible = !(drawWalls || (eligible && (overhead || blocked.has(g))));
      wallPlan.children[i].visible = !g.visible;
      if (!handles.active && openingMark && state.room.openings?.[state.opening]?.wall === i) {
        const { height, bottom } = openingDimensions(state.room, state.room.openings[state.opening]);
        const clipped =
          state.contextMode === 'off' && state.room.loft === 'hall'
            ? Math.min(height, (state.room.deck?.rise ?? state.room.height / 2) - bottom)
            : height;
        openingMark.visible = clipped > 0;
        openingMark.scale.y = g.visible ? Math.max(0.001, clipped) : 0.012;
        openingMark.position.y = g.visible ? bottom + clipped / 2 : 0.035;
      }
    }
    for (const g of objects.values()) {
      g.children[1].visible = flat || blocked.has(g);
      g.children[0].visible = !g.children[1].visible;
    }
  }
  function render(now) {
    frame = requestAnimationFrame(render);
    if (doors?.update(Math.min(0.08, (now - previous) / 1000))) {
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    }
    if (keys.size && !drag && !handles.active) walk(Math.min(0.04, (now - previous) / 1000));
    previous = now;
    if (!dirty || !state) return;
    dirty = false;
    if (!touring()) cutaway();
    renderer.render(scene, camera);
    if (doors)
      hint.textContent =
        doors.hint() || (document.pointerLockElement === el ? '' : 'Клик — захватить мышь · Esc — выйти');
    const f = selected(),
      g = objects.get(state.selectedId);
    wallTools.update(state, camera);
    handles.update(
      state,
      camera,
      g,
      openingMark,
      touring() || !!drag || state.drawing || !!state.placement || openingMark?.visible === false,
    );
    if (!g || drag || handles.active) return cb.onAnchor(null);
    const pos = g.position.clone();
    pos.y = g.children[1].visible ? 0.08 : f.height;
    pos.project(camera);
    const lower = Math.max(
      ...[-1, 1].flatMap((x) =>
        [-1, 1]
          .map((z) => g.localToWorld(new T.Vector3((x * f.width) / 2, 0, (z * f.depth) / 2)).project(camera))
          .map((p) => ((1 - p.y) * el.clientHeight) / 2),
      ),
    );
    cb.onAnchor({
      x: ((pos.x + 1) * el.clientWidth) / 2,
      y: Math.min(el.clientHeight - 39, lower + 90),
      visible: Math.max(Math.abs(pos.x), Math.abs(pos.y), Math.abs(pos.z)) <= 1,
    });
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  frame = requestAnimationFrame(render);
  return {
    update,
    lock,
    fit,
    dispose() {
      abort.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      controls?.dispose();
      sun.shadow.dispose();
      handles.dispose();
      hover.dispose();
      wallTools.dispose();
      unlock();
      hint.remove();
      [tower, city, details, context].forEach(disposeTree);
      [architecture, wallPlan, grid, draft, openingMark, ...objects.values()].forEach(disposeTree);
      renderer.dispose();
      el.remove();
    },
  };
}
