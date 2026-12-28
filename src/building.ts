import {
  makeFurniture,
  validateProject,
  type Project,
  type Point,
  type Opening,
  type FurnitureType,
} from './core.ts';

// The active level stays in local floor coordinates. No duplicate editable copy.
export type Building = Project & { below: Project[]; above: Project[] };
export function levels(s: Building): Project[] {
  return [...s.below, { room: s.room, furniture: s.furniture }, ...s.above];
}
export function activate(all: Project[], i: number): Building {
  if (!Number.isInteger(i) || !all[i]) throw new Error('Неизвестный этаж');
  return { ...all[i], below: all.slice(0, i), above: all.slice(i + 1) };
}
export function pack(s: Building) {
  return { version: 2, levels: levels(s), active: s.below.length };
}
export function unpack(data: unknown) {
  const doc = data as ReturnType<typeof pack>;
  if (!doc?.levels) {
    const single = validateProject(data);
    if (single.room.loft || single.room.deck) throw Error('Нужны оба уровня лофта');
    return activate([single], 0);
  }
  if (!Array.isArray(doc.levels) || doc.version !== 2 || doc.levels.length > 20)
    throw new Error('Формат здания');
  const all = doc.levels.map(validateProject);
  for (const [i, p] of all.entries()) {
    if (p.room.deck && !p.room.loft) throw Error('Лестница без антресоли');
    if (
      p.room.loft &&
      !(
        (i === 0 && p.room.loft === 'hall' && all[1]?.room.loft === 'gallery') ||
        (i === 1 && p.room.loft === 'gallery' && all[0].room.loft === 'hall')
      )
    )
      throw new Error('Некорректная антресоль');
  }
  if (all[0]?.room.loft === 'hall') {
    const a = deckFor(all[0].room),
      b = deckFor(all[1].room);
    if (
      a.end !== b.end ||
      a.run !== b.run ||
      a.width !== b.width ||
      a.rise !== b.rise ||
      a.end + a.run > 4.15 ||
      Math.abs(a.rise + all[1].room.height - all[0].room.height) > 1e-6 ||
      all[1].room.points.length !== 4 ||
      all[1].room.points.some(
        (p, i) => p.x !== (i === 1 || i === 2 ? a.end : -6) || p.z !== (i < 2 ? -4.5 : 4.5),
      )
    )
      throw Error('Лестница и перекрытие не совпадают');
  }
  return activate(all, doc.active);
}
export function rectangle(w = 8, d = 6): Project {
  return {
    room: {
      height: 2.9,
      points: [
        { x: -w / 2, z: -d / 2 },
        { x: w / 2, z: -d / 2 },
        { x: w / 2, z: d / 2 },
        { x: -w / 2, z: d / 2 },
      ],
    },
    furniture: [],
  };
}
export const rise = (p: Project) =>
  p.room.loft === 'hall' ? (p.room.deck?.rise ?? p.room.height / 2) : p.room.height;
export const stair = { start: 3.65, end: -1, z: 3.7, width: 1.13 };
export function stairFor(room: Project['room']) {
  const d = room.deck;
  return d ? { ...stair, end: d.end, start: d.end + d.run, width: d.width } : stair;
}
export function deckFor(room: Project['room']) {
  return (
    room.deck ?? {
      rise: room.loft === 'hall' ? room.height / 2 : room.height,
      end: stair.end,
      run: stair.start - stair.end,
      width: stair.width,
    }
  );
}
export function resizeGallery(s: Building, patch: Partial<ReturnType<typeof deckFor>>) {
  const all = levels(s),
    [hall, gallery] = all;
  if (hall.room.loft !== 'hall' || gallery?.room.loft !== 'gallery') throw Error();
  const deck = { ...deckFor(hall.room), ...patch };
  if (deck.end + deck.run > 4.15 || hall.room.height - deck.rise < 2.2) throw Error();
  const points = gallery.room.points.map((p, i) => (i === 1 || i === 2 ? { ...p, x: deck.end } : p));
  all[0] = validateProject({ ...hall, room: { ...hall.room, deck } });
  all[1] = validateProject({
    ...gallery,
    room: { ...gallery.room, deck, points, height: hall.room.height - deck.rise },
  });
  return activate(all, s.below.length);
}
export function skyLoft() {
  const hall = rectangle(12, 9),
    gallery = rectangle(5, 9);
  const p = (x: number, z: number): Point => ({ x, z });
  const win = (wall: number, offset: number, width: number): Opening => ({
    wall,
    offset,
    width,
    type: 'window',
    sill: 0,
    height: 6.02,
  });
  const door = (wall: number, offset: number, width = 1): Opening => ({
    wall,
    offset,
    width,
    type: 'door',
    height: 2.35,
  });
  hall.room = {
    ...hall.room,
    height: 6.4,
    loft: 'hall',
    partitions: [
      { a: p(-6, 1.6), b: p(-3.35, 1.6) },
      { a: p(-3.35, 1.6), b: p(-3.35, 4.5) },
    ],
    openings: [
      win(0, 2.4, 4.25),
      win(0, 6.4, 3.24),
      win(0, 10, 3.35),
      win(1, 1.55, 2.65),
      { ...door(1, 3.75, 1.22), balcony: { width: 4.3, depth: 1.6, glazed: false } },
      win(1, 5.9, 2.62),
      door(2, 1.06, 1.12),
      door(5, 1.42, 0.89),
      { ...win(3, 7.1, 2.65), height: 2.74 },
    ],
  };
  gallery.room = { loft: 'gallery', height: 3.2, points: [p(-6, -4.5), p(-1, -4.5), p(-1, 4.5), p(-6, 4.5)] };
  function add(level: Project, type: FurnitureType, x: number, z: number, yaw = 0, dimensions = {}) {
    const item = {
      ...makeFurniture(type, `loft-${level.room.loft}-${level.furniture.length}`),
      x,
      z,
      rotation: yaw,
      style: 'loft',
      ...dimensions,
    };
    level.furniture.push(item);
    return item;
  }
  const r = Math.PI / 2;
  // Kitchen and dining below the gallery; the high bay is reserved for the lounge.
  add(hall, 'kitchen', -5.59, -0.57, r, {
    width: 3.78,
    modules: { 0: 'fridge', 1: 'oven', 2: 'hob', 3: 'drawers', 4: 'sink', 5: 'storage' },
  });
  add(hall, 'table', -3.14, -1.45, r, { width: 2.12, depth: 0.94 });
  for (const z of [-2.25, -1.45, -0.65]) {
    add(hall, 'chair', -4.05, z, r, { style: 'classic' });
    add(hall, 'chair', -2.23, z, -r, { style: 'classic' });
  }
  add(hall, 'plant', -5.12, -3.79, 0, { height: 1.72, width: 0.71, depth: 0.71 });
  add(hall, 'sofa', 1.65, 0.72, Math.PI, { width: 3.3, depth: 1.04, style: 'classic', ottoman: true });
  add(hall, 'coffeeTable', 1.85, -1.02, 0, { width: 1.42, depth: 0.78, round: true });
  add(hall, 'armchair', 3.97, -1.48, -1.12, { style: 'scandi' });
  add(hall, 'tv', 1.65, -3.85, 0, { width: 2.17, depth: 0.44, height: 1.46 });
  add(hall, 'plant', 4.96, -3.61, 0, { height: 2, width: 0.78, depth: 0.78 });
  add(hall, 'shelf', -1.5, 2.19, r, { width: 1.52, height: 2.35 });
  add(hall, 'dresser', 5.55, 3.76, -r, { width: 1.16 });
  add(hall, 'shower', -5.26, 2.34, 0, { width: 1.2, depth: 1.2 });
  add(hall, 'toilet', -3.96, 2.09);
  add(hall, 'basin', -4.81, 4.09, Math.PI, { width: 1.5 });
  add(gallery, 'bed', -4.78, -1.08, r, { width: 1.86, depth: 2.14, height: 1.03, style: 'classic' });
  for (const z of [-2.44, 0.28]) add(gallery, 'nightstand', -5.57, z, r);
  add(gallery, 'cabinet', -5.53, 2.59, r, { width: 3.06, height: 2.46 });
  add(gallery, 'desk', -2.88, -3.92, 0, { width: 1.96 });
  add(gallery, 'chair', -2.88, -3.08, Math.PI);
  add(gallery, 'plant', -1.59, -3.82, 0, { height: 1.52 });
  add(gallery, 'armchair', -2.23, 1.73, 2.46, { style: 'classic' });
  add(gallery, 'coffeeTable', -3.24, 1.7, 0, { width: 0.53, depth: 0.53, round: true });
  return activate([hall, gallery], 0);
}
