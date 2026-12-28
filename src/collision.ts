import type { Furniture, Point, Room, Wall } from './core';

const EPS = 1e-8;
type Rect = { center: Point; u: Point; v: Point; halfU: number; halfV: number };

const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z;

function furnitureRects(item: Furniture, x: number, z: number): Rect[] {
  const c = Math.cos(item.rotation),
    s = Math.sin(item.rotation);
  // Three.js rotation around Y maps local +X to world -Z.
  const u = { x: c, z: -s },
    v = { x: s, z: c };
  const rect = (cx: number, cz: number, width: number, depth: number): Rect => ({
    center: { x: x + u.x * cx + v.x * cz, z: z + u.z * cx + v.z * cz },
    u,
    v,
    halfU: width / 2,
    halfV: depth / 2,
  });
  const result = [rect(0, 0, item.width, item.depth)];
  if (item.type === 'sofa' && item.ottoman)
    result.push(rect(item.width * 0.32, item.depth * 0.8, item.width * 0.36, item.depth * 0.7));
  return result;
}

function wallRect(wall: Wall, thickness: number): Rect {
  const dx = wall.b.x - wall.a.x,
    dz = wall.b.z - wall.a.z;
  const length = Math.hypot(dx, dz);
  const u = length ? { x: dx / length, z: dz / length } : { x: 1, z: 0 };
  return {
    center: { x: (wall.a.x + wall.b.x) / 2, z: (wall.a.z + wall.b.z) / 2 },
    u,
    v: { x: -u.z, z: u.x },
    halfU: length / 2,
    halfV: thickness / 2,
  };
}

function allWalls(room: Room): Wall[] {
  return room.points
    .map((a, i) => ({ a, b: room.points[(i + 1) % room.points.length] }))
    .concat(room.partitions ?? []);
}

function inside(points: Point[], p: Point): boolean {
  let result = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j];
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) result = !result;
  }
  return result;
}

// Continuous separating-axis test: intersection interval during translation.
function sweep(a: Rect, b: Rect, delta: Point): { enter: number; exit: number; normal: Point } | null {
  let enter = -Infinity,
    exit = Infinity,
    normal = { x: 0, z: 0 };
  const relative = { x: a.center.x - b.center.x, z: a.center.z - b.center.z };
  for (const axis of [a.u, a.v, b.u, b.v]) {
    const radius =
      a.halfU * Math.abs(dot(a.u, axis)) +
      a.halfV * Math.abs(dot(a.v, axis)) +
      b.halfU * Math.abs(dot(b.u, axis)) +
      b.halfV * Math.abs(dot(b.v, axis));
    const position = dot(relative, axis),
      speed = dot(delta, axis);
    if (Math.abs(speed) < EPS) {
      if (Math.abs(position) >= radius - EPS) return null;
      continue;
    }
    let t1 = (-radius - position) / speed,
      t2 = (radius - position) / speed;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > enter) {
      enter = t1;
      const sign = speed > 0 ? -1 : 1;
      normal = { x: axis.x * sign, z: axis.z * sign };
    }
    exit = Math.min(exit, t2);
    if (enter >= exit - EPS) return null;
  }
  return { enter, exit, normal };
}

export function canPlace(room: Room, item: Furniture): boolean {
  if (
    room.points.length < 3 ||
    ![item.x, item.z, item.width, item.depth, item.rotation].every(Number.isFinite) ||
    item.width <= 0 ||
    item.depth <= 0 ||
    !inside(room.points, item)
  )
    return false;
  const walls = allWalls(room).map((w, i) => wallRect(w, room.wallWidths?.[i] ?? 0.12));
  return furnitureRects(item, item.x, item.z).every((rect) =>
    walls.every((wall) => !sweep(rect, wall, { x: 0, z: 0 })),
  );
}

export function constrainMove(room: Room, item: Furniture, x: number, z: number): Point {
  let pos = { x: item.x, z: item.z };
  if (![x, z, pos.x, pos.z].every(Number.isFinite) || room.points.length < 3) return pos;
  const walls = allWalls(room).map((w, i) => wallRect(w, room.wallWidths?.[i] ?? 0.12));
  let delta = { x: x - pos.x, z: z - pos.z };
  // Initially intersected walls may be exited, but not re-entered on a later slide.
  const ignored = new Set<string>();
  const initialRects = furnitureRects(item, pos.x, pos.z);
  initialRects.forEach((rect, i) =>
    walls.forEach((wall, j) => {
      if (sweep(rect, wall, { x: 0, z: 0 })) ignored.add(`${i}:${j}`);
    }),
  );
  // An imported object outside the contour may cross the first boundary to enter.
  let entering = !inside(room.points, pos);
  let entryWall: number | undefined;
  for (let step = 0; step < 4 && Math.hypot(delta.x, delta.z) > EPS; step++) {
    const rects = furnitureRects(item, pos.x, pos.z);
    let hit: { enter: number; exit: number; normal: Point; key: string; boundary: boolean } | null = null;
    rects.forEach((rect, i) =>
      walls.forEach((wall, j) => {
        const key = `${i}:${j}`,
          collision = sweep(rect, wall, delta);
        if (
          ignored.has(key) ||
          !collision ||
          collision.exit <= EPS ||
          collision.enter > 1 ||
          collision.enter < -EPS
        )
          return;
        if (!hit || collision.enter < hit.enter)
          hit = { ...collision, key, boundary: j < room.points.length };
      }),
    );
    if (!hit) {
      pos = { x: pos.x + delta.x, z: pos.z + delta.z };
      break;
    }
    const obstacle = hit as { enter: number; exit: number; normal: Point; key: string; boundary: boolean };
    const wallIndex = Number(obstacle.key.split(':')[1]);
    if (
      entering &&
      obstacle.boundary &&
      (entryWall === undefined || entryWall === wallIndex) &&
      inside(room.points, { x: pos.x + delta.x, z: pos.z + delta.z })
    ) {
      entryWall = wallIndex;
      ignored.add(obstacle.key);
      // The other rectangle of an ottoman must also be able to enter.
      continue;
    }
    const t = Math.max(0, obstacle.enter - EPS);
    pos = { x: pos.x + delta.x * t, z: pos.z + delta.z * t };
    delta = { x: delta.x * (1 - t), z: delta.z * (1 - t) };
    const into = dot(delta, obstacle.normal);
    if (into < 0) delta = { x: delta.x - obstacle.normal.x * into, z: delta.z - obstacle.normal.z * into };
    entering = !inside(room.points, pos);
    for (const key of ignored) {
      const [i, j] = key.split(':').map(Number);
      if (!sweep(furnitureRects(item, pos.x, pos.z)[i], walls[j], { x: 0, z: 0 })) ignored.delete(key);
    }
  }
  return pos;
}
