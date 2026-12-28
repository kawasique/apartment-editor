import * as T from 'three';
import { levels, rise, stairFor } from './building';
import { walls, wallWidth } from './core';
import { buildNordicExterior } from './nordicExterior';
import { buildArchitecture } from './architecture';
import { buildFurniture } from './furniture';
import { buildLoftDetails } from './loft';

export function buildTower(state) {
  const root = new T.Group(),
    walk = state.view === 'walk',
    cad = state.cad && !walk;
  const floors = levels(state);
  let y = 0;
  for (const { room, furniture } of floors) {
    const level = new T.Group();
    const isolated = state.previewMode === 'off';
    const shell = buildArchitecture(
      room,
      false,
      cad,
      walk,
      isolated
        ? {
            limit: room.loft === 'hall' ? rise({ room }) : undefined,
            hall: room.loft === 'gallery' ? floors[0].room : undefined,
          }
        : {},
    );
    level.add(shell, buildLoftDetails(room, false, cad, isolated && room.loft === 'gallery', isolated));
    if (room.nordic && room.loft === 'hall' && !isolated) level.add(buildNordicExterior(room, cad));
    // Leave the near façade open in the axonometric overview.
    if (
      !walk &&
      ((room.loft === 'hall' && (!room.nordic || isolated)) || (room.loft === 'gallery' && isolated))
    ) {
      for (const wall of shell.children)
        if ([1, 2].includes(room.loft === 'gallery' ? wall.userData.sourceWall : wall.userData.wallIndex))
          for (const part of wall.children) part.visible = !!part.userData.balcony;
    }
    for (const f of furniture) {
      const model = buildFurniture(f, false, cad, false, false);
      model.position.set(f.x, 0, f.z);
      model.rotation.y = f.rotation;
      level.add(model);
    }
    if (walk && room.loft !== 'gallery' && !room.nordic && !isolated) {
      const lid = shell.children[0].clone();
      lid.material = new T.MeshStandardMaterial({ color: 0xe3d9ca, side: T.DoubleSide });
      lid.position.y = room.height - 0.003;
      level.add(lid);
    }
    if (root.children.length !== state.below.length) {
      level.visible = state.previewMode !== 'off';
      if (state.previewMode === 'ghost')
        level.traverse((obj) => {
          for (const mat of [].concat(obj.material ?? [])) {
            mat.transparent = true;
            mat.depthWrite = false;
            mat.opacity = 0.16;
            mat.color?.set(0x77929b);
          }
        });
    }
    level.position.y = y;
    root.add(level);
    y += rise({ room });
  }
  if (!cad)
    root.traverse((obj) => {
      if (!obj.isMesh || obj.userData.pickOnly) return;
      obj.receiveShadow = true;
      obj.castShadow =
        !obj.material.transparent && !obj.geometry.isShapeGeometry && obj.geometry.type !== 'ShapeGeometry';
    });
  return root;
}

function inside(points, x, z) {
  let value = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) value = !value;
  }
  return value;
}
function allowed(room, x, z, open = () => true) {
  let floor = inside(room.points, x, z);
  if (room.nordic && room.loft === 'hall' && x > -2.2 && x < 5.2 && z >= 4.5 && z < 6.8) floor = true;
  if (room.nordic && room.loft === 'gallery' && 6.4 - (Math.abs(x) * 1.85) / 6 < 6.4 - room.height + 1.69)
    return false;
  const segments = walls(room);
  for (const [i, { a, b }] of segments.entries()) {
    const len = Math.hypot(b.x - a.x, b.z - a.z),
      dx = (b.x - a.x) / len,
      dz = (b.z - a.z) / len;
    const offset = (x - a.x) * dx + (z - a.z) * dz,
      normal = Math.abs((z - a.z) * dx - (x - a.x) * dz);
    const doors = room.openings?.filter((o) => o.wall === i && o.type === 'door') ?? [];
    if (
      !floor &&
      doors.some(
        (o) =>
          o.balcony &&
          Math.abs(offset - o.offset) < o.balcony.width / 2 - 0.14 &&
          normal < o.balcony.depth - 0.12,
      )
    )
      floor = true;
    if (
      normal < wallWidth(room, i) / 2 + 0.09 &&
      offset > -0.08 &&
      offset < len + 0.08 &&
      !doors.some((o) => Math.abs(offset - o.offset) < o.width / 2 - 0.08 && open(room.openings.indexOf(o)))
    )
      return false;
  }
  return floor;
}
export function eyeController(camera, state, bounds, isOpen = () => true) {
  const all = levels(state),
    base = all[0].room,
    loft = base.loft === 'hall';
  const stair = stairFor(base);
  let level = state.below.length;
  let elevation = state.below.reduce((h, p) => h + rise(p), 0);
  const room = state.room;
  const eye = 1.62;
  const start =
    room.loft === 'hall'
      ? [3.76, 2.43]
      : room.loft === 'gallery'
        ? [stair.end - 0.87, 3.42]
        : [bounds.x, bounds.z];
  const yaw = room.loft === 'hall' ? 0.33 : room.loft === 'gallery' ? -0.76 : 0;
  if (!allowed(room, ...start)) {
    outer: for (let i = -9; i <= 9; i++)
      for (let j = -9; j <= 9; j++) {
        const x = bounds.x + (i * bounds.w) / 20,
          z = bounds.z + (j * bounds.d) / 20;
        if (allowed(room, x, z)) {
          start[0] = x;
          start[1] = z;
          break outer;
        }
      }
  }
  camera.position.set(start[0], eye + elevation, start[1]);
  camera.rotation.set(-0.03, yaw, 0, 'YXZ');
  function tryMove(x, z) {
    const open = (i) => isOpen(level, i);
    if (loft && level < 2 && state.previewMode !== 'off') {
      const onStair =
        Math.abs(z - stair.z) < stair.width / 2 - 0.045 && x >= stair.end - 0.25 && x <= stair.start;
      const h = rise(all[0]);
      if (onStair) {
        const y = h * T.MathUtils.clamp((stair.start - x) / (stair.start - stair.end), 0, 1);
        if (Math.abs(y - elevation) > 0.22) return;
        elevation = y;
        level = y > h / 2 ? 1 : 0;
      } else if (Math.abs(elevation - level * h) > 0.22) return;
      else elevation = level * h;
      if (!onStair && !allowed(all[level].room, x, z, open)) return;
    } else if (!allowed(room, x, z, open)) return;
    camera.position.set(x, elevation + eye, z);
  }
  return {
    look(dx, dy) {
      camera.rotation.y -= dx * 0.004;
      camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - dy * 0.004, -1.42, 1.42);
    },
    move(v) {
      const steps = Math.ceil(v.length() / 0.04);
      for (let i = 0; i < steps; i++) {
        tryMove(camera.position.x + v.x / steps, camera.position.z);
        tryMove(camera.position.x, camera.position.z + v.z / steps);
      }
    },
  };
}
