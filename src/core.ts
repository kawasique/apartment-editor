export type Point = { x: number; z: number };
export const names = {
  sofa: 'Диван',
  bed: 'Кровать',
  cabinet: 'Шкаф',
  table: 'Стол',
  chair: 'Стул',
  armchair: 'Кресло',
  stool: 'Табурет',
  desk: 'Рабочий стол',
  coffeeTable: 'Журнальный стол',
  nightstand: 'Тумба',
  dresser: 'Комод',
  shelf: 'Стеллаж',
  kitchen: 'Кухня',
  fridge: 'Холодильник',
  washer: 'Стиральная машина',
  bath: 'Ванна',
  shower: 'Душевая',
  toilet: 'Унитаз',
  basin: 'Раковина',
  tv: 'ТВ с тумбой',
  plant: 'Растение',
};
export type FurnitureType = keyof typeof names;
// Metres, then the allowed width/depth interval. These are editing limits, not building codes.
const limits: Record<FurnitureType, [number, number, number, number, number, number, number, number]> = {
  sofa: [1.1, 5, 0.65, 1.4, 0.55, 1.3, 1.15, 5],
  bed: [0.7, 2.4, 1.6, 2.4, 0.35, 1.6, 0.34, 1.2],
  cabinet: [0.4, 6, 0.3, 0.9, 0.5, 3.2, 0.6, 12],
  table: [0.6, 3.6, 0.55, 1.8, 0.6, 1.15, 0.55, 4],
  chair: [0.35, 0.75, 0.36, 0.8, 0.65, 1.25, 0.65, 1.45],
  armchair: [0.56, 1.4, 0.55, 1.3, 0.55, 1.45, 0.7, 1.65],
  stool: [0.28, 0.75, 0.28, 0.75, 0.3, 0.9, 0.65, 1.55],
  desk: [0.75, 2.6, 0.42, 1.1, 0.6, 1.3, 1, 4],
  coffeeTable: [0.35, 1.8, 0.32, 1.3, 0.22, 0.65, 0.6, 3],
  nightstand: [0.28, 0.95, 0.28, 0.7, 0.28, 0.9, 0.65, 2],
  dresser: [0.55, 2.8, 0.3, 0.72, 0.45, 1.45, 1, 5],
  shelf: [0.35, 3, 0.2, 0.6, 0.4, 3, 0.9, 8],
  kitchen: [0.45, 9, 0.45, 0.9, 0.72, 1.12, 0.7, 16],
  fridge: [0.45, 1.25, 0.45, 0.92, 0.75, 2.35, 0.6, 1.85],
  washer: [0.4, 0.8, 0.32, 0.82, 0.65, 1.15, 0.65, 1.95],
  bath: [1.2, 2.25, 0.6, 1.3, 0.4, 0.85, 1.2, 3],
  shower: [0.7, 2, 0.7, 1.6, 1.7, 2.5, 0.65, 2],
  toilet: [0.32, 0.58, 0.48, 0.88, 0.4, 1.1, 0.42, 0.95],
  basin: [0.32, 1.8, 0.26, 0.72, 0.55, 1.1, 0.8, 3.5],
  tv: [0.7, 2.7, 0.22, 0.62, 0.75, 2, 1.6, 10],
  plant: [0.16, 1.1, 0.16, 1.1, 0.18, 2.8, 0.67, 1.5],
};
export type Dimension = 'width' | 'depth' | 'height';
export function dimensionRange(f: Furniture, k: Dimension) {
  const [w, W, d, D, h, H, r, R] = limits[f.type];
  const [lo, hi] =
    k === 'width'
      ? [Math.max(w, r * f.depth), Math.min(W, R * f.depth)]
      : k === 'depth'
        ? [Math.max(d, f.width / R), Math.min(D, f.width / r)]
        : [h, H];
  return { min: Math.ceil(lo * 1000 - 1e-7) / 1000, max: Math.floor(hi * 1000 + 1e-7) / 1000 };
}
export function clampSize(f: Furniture, k: Dimension, value: number) {
  const { min, max } = dimensionRange(f, k);
  return min > max || !Number.isFinite(value) ? f[k] : Math.max(min, Math.min(max, value));
}
export const ratioLimits = (type: FurnitureType) => limits[type].slice(6);
export const roles = {
  storage: 'Шкаф',
  sink: 'Мойка',
  hob: 'Плита',
  oven: 'Духовка',
  drawers: 'Ящики',
  fridge: 'Холодильник',
};
export type Role = keyof typeof roles;
export type Furniture = {
  id: string;
  type: FurnitureType;
  x: number;
  z: number;
  rotation: number;
  width: number;
  depth: number;
  height: number;
  style: string;
  ottoman?: boolean;
  round?: boolean;
  upper?: boolean;
  modules?: Record<number, Role>;
};
export function parts(f: Furniture) {
  switch (f.type) {
    case 'sofa':
      return Math.min(24, Math.max(1, Math.round((f.width - 0.22) / 0.62)));
    case 'bed':
      return f.width >= 1.35 ? 2 : 1;
    case 'cabinet':
    case 'dresser':
      return Math.min(48, Math.max(1, Math.ceil(f.width / 0.6 - 1e-6)));
    case 'kitchen':
      return Math.min(48, Math.max(1, Math.round(f.width / 0.6)));
    default:
      return 1;
  }
}
export function kitchenRole(f: Furniture, index: number): Role {
  if (f.modules?.[index]) return f.modules[index];
  if (f.modules) return 'storage';
  const n = parts(f);
  if (index === (n > 3 ? 1 : 0)) return 'sink';
  if (n >= 2 && index === (n > 4 ? n - 2 : n - 1)) return 'hob';
  return index % 2 ? 'drawers' : 'storage';
}
export type Wall = { a: Point; b: Point };
export type Opening = {
  balcony?: { width: number; depth: number; glazed: boolean };
  height?: number;
  sill?: number;
  wall: number;
  offset: number;
  width: number;
  type: 'door' | 'window';
  flip?: boolean;
};
export type Room = {
  points: Point[];
  height: number;
  partitions?: Wall[];
  openings?: Opening[];
  loft?: 'hall' | 'gallery';
  slab?: number;
  nordic?: boolean;
  wallWidths?: (number | null)[];
  deck?: { rise: number; end: number; run: number; width: number };
};
export type Project = { room: Room; furniture: Furniture[] };
export function walls(room: Room): Wall[] {
  return room.points
    .map((a, i) => ({ a, b: room.points[(i + 1) % room.points.length] }))
    .concat(room.partitions ?? []);
}
export const lengthOf = ({ a, b }: Wall) => Math.hypot(b.x - a.x, b.z - a.z);
export const snapValue = (n: number, step: number) => Math.round(Math.round(n / step) * step * 10000) / 10000;
export const wallHeight = (room: Room, index: number) =>
  room.loft === 'hall' && index >= room.points.length
    ? (room.deck?.rise ?? room.height / 2)
    : room.nordic && room.loft === 'hall'
      ? 4.55
      : room.height;
export const wallWidth = (room: Room, index: number) => room.wallWidths?.[index] ?? 0.12;
export function fits(room: Room, o: Opening, skip = -1) {
  const { bottom, height } = openingDimensions(room, o);
  const wall = walls(room)[o.wall];
  const balcony = o.balcony;
  if (
    balcony !== undefined &&
    (!balcony ||
      !wall ||
      o.wall >= room.points.length ||
      !Number.isFinite(balcony.width) ||
      !Number.isFinite(balcony.depth) ||
      typeof balcony.glazed !== 'boolean' ||
      balcony.depth < 0.5 ||
      balcony.depth > 4 ||
      balcony.width < o.width ||
      balcony.width / 2 > Math.min(o.offset, lengthOf(wall) - o.offset) + 1e-6 ||
      room.openings?.some(
        (p, i) =>
          i !== skip &&
          p.wall === o.wall &&
          p.balcony &&
          Math.abs(p.offset - o.offset) < (p.balcony.width + balcony.width) / 2,
      ))
  )
    return false;
  return (
    !!wall &&
    Number.isInteger(o.wall) &&
    ['door', 'window'].includes(o.type) &&
    Number.isFinite(o.offset) &&
    Number.isFinite(o.width) &&
    o.width >= 0.3 &&
    Number.isFinite(bottom) &&
    bottom >= 0 &&
    Number.isFinite(height) &&
    height > 0 &&
    bottom + height <= wallHeight(room, o.wall) + 0.00001 &&
    o.offset >= o.width / 2 &&
    o.offset + o.width / 2 <= lengthOf(wall) + 1e-6 &&
    !(room.openings ?? []).some(
      (other, i) =>
        i !== skip &&
        other.wall === o.wall &&
        openingDimensions(room, other).bottom < bottom + height + 0.02 &&
        bottom < openingDimensions(room, other).bottom + openingDimensions(room, other).height + 0.02 &&
        Math.abs(other.offset - o.offset) < (other.width + o.width) / 2 + 0.02,
    )
  );
}
export function openingDimensions(room: Room, o: Opening) {
  const available = wallHeight(room, o.wall);
  const bottom = o.type === 'window' ? (o.sill ?? Math.min(0.9, available * 0.35)) : 0;
  const height = o.height ?? Math.min(o.type === 'window' ? 1.2 : 2.1, available - bottom);
  return { bottom, height };
}
export function openingRange(room: Room, o: Opening, k: 'width' | 'height') {
  const { bottom, height } = openingDimensions(room, o);
  const [w, W, h, H, r, R] =
    o.type === 'door' ? [0.55, 1.6, 1.8, 3, 0.26, 0.85] : [0.35, 5, 0.35, 8, 0.18, 5];
  const [lo, hi] =
    k === 'width'
      ? [Math.max(w, r * height), Math.min(W, R * height, o.balcony?.width ?? Infinity)]
      : [Math.max(h, o.width / R), Math.min(H, o.width / r, wallHeight(room, o.wall) - bottom)];
  return { min: Math.ceil(lo * 1000 - 1e-7) / 1000, max: Math.floor(hi * 1000 + 1e-7) / 1000 };
}
export type View = '3d' | 'top' | 'front' | 'building' | 'walk';
const defaults: Record<FurnitureType, [number, number, number]> = {
  sofa: [2, 0.85, 0.8],
  bed: [1.6, 2, 0.65],
  cabinet: [1.2, 0.6, 2.1],
  table: [1.4, 0.8, 0.75],
  chair: [0.46, 0.5, 0.86],
  armchair: [0.82, 0.8, 0.88],
  stool: [0.4, 0.4, 0.46],
  desk: [1.35, 0.7, 0.76],
  coffeeTable: [1.05, 0.56, 0.42],
  nightstand: [0.45, 0.38, 0.52],
  dresser: [1.35, 0.46, 0.85],
  shelf: [0.95, 0.32, 2],
  kitchen: [3.6, 0.62, 0.9],
  fridge: [0.65, 0.68, 2],
  washer: [0.6, 0.58, 0.85],
  bath: [1.7, 0.75, 0.57],
  shower: [0.9, 0.9, 2],
  toilet: [0.4, 0.68, 0.78],
  basin: [0.65, 0.48, 0.85],
  tv: [1.68, 0.4, 1.32],
  plant: [0.42, 0.42, 1.05],
};
export function makeFurniture(type: FurnitureType, id: string = crypto.randomUUID()): Furniture {
  const [width, depth, height] = defaults[type];
  return {
    id,
    type,
    x: 0,
    z: 0,
    rotation: 0,
    width,
    depth,
    height,
    style: 'scandi',
    ...(type === 'kitchen' ? { upper: true } : {}),
  };
}
export function initialProject(): Project {
  const p = (x: number, z: number) => ({ x, z });
  const partitions: Wall[] = [
    [-2.3, -4, -2.3, -0.65],
    [0.9, -4, 0.9, 2.45],
    [-5.4, -0.65, 0.9, -0.65],
    [-3.25, 0.65, 0.9, 0.65],
    [-3.25, 0.65, -3.25, 2.45],
    [-1.7, 0.65, -1.7, 2.45],
    [4, -4, 4, -0.4],
    [4, -0.4, 5.4, -0.4],
  ].map(([x, z, u, v]) => ({ a: p(x, z), b: p(u, v) }));
  const door = (wall: number, offset: number, width = 0.85, flip = false): Opening => ({
    wall,
    offset,
    width,
    type: 'door',
    flip,
  });
  const win = (wall: number, offset: number, width = 1.45): Opening => ({
    wall,
    offset,
    width,
    type: 'window',
  });
  const furniture: Furniture[] = [];
  function place(
    type: FurnitureType,
    x: number,
    z: number,
    width: number,
    depth: number,
    rotation = 0,
    height?: number,
  ) {
    const f = makeFurniture(type, `demo-${furniture.length}`);
    const item = { ...f, x, z, width, depth, rotation, height: height ?? f.height };
    furniture.push(item);
    return item;
  }
  const right = Math.PI / 2,
    left = -right,
    back = Math.PI;
  // Спальня, затем детская с рабочим местом.
  place('bed', -4.29, -2.32, 1.6, 2, right, 0.94).style = 'classic';
  for (const z of [-3.39, -1.26]) place('nightstand', -5.07, z, 0.4, 0.43, right);
  place('plant', -2.7, -3.62, 0.42, 0.42, 0, 1.35);
  place('dresser', -2.62, -2.33, 1.25, 0.4, left);
  place('bed', -1.69, -2.84, 0.95, 2, 0, 0.82);
  place('desk', 0.45, -2.77, 1.58, 0.66, left).style = 'loft';
  place('chair', -0.26, -2.76, 0.5, 0.52, right);
  place('cabinet', -0.13, -1.04, 1.77, 0.55, back);
  place('shelf', -0.65, -3.75, 0.89, 0.29);
  // Гостиная и застеклённая лоджия.
  place('sofa', 2.45, -3.41, 2.34, 0.92).style = 'classic';
  place('coffeeTable', 2.49, -2.09, 1.14, 0.59, right).round = true;
  place('armchair', 3.47, -1.31, 0.74, 0.72, left - 0.35);
  place('tv', 1.21, -2.33, 1.54, 0.39, right, 1.27).style = 'loft';
  place('plant', 4.4, -3.57, 0.43, 0.43);
  place('armchair', 4.85, -2.91, 0.69, 0.69, 0.22);
  place('coffeeTable', 4.92, -2.18, 0.46, 0.46).round = true;
  place('shelf', 4.71, -0.67, 1.04, 0.33, back, 1.06);
  // Кухня: рабочая линия, холодильник и обеденная группа.
  place('kitchen', 3.13, 2.04, 4.12, 0.62, back).modules = {
    0: 'drawers',
    1: 'sink',
    2: 'storage',
    3: 'drawers',
    4: 'hob',
    5: 'oven',
    6: 'fridge',
  };
  place('table', 3.07, 0.31, 1.37, 0.76);
  for (const x of [2.71, 3.43]) {
    place('chair', x, -0.38, 0.44, 0.48);
    place('chair', x, 1, 0.44, 0.48, back);
  }
  place('dresser', 4.7, -0.06, 1.09, 0.44);
  // Прихожая и два санузла.
  place('cabinet', -5.01, 0.88, 2.62, 0.54, right);
  place('stool', -4.97, 2.66, 0.42, 0.42);
  place('dresser', -3.61, 3.04, 1.04, 0.4, left);
  place('toilet', -2.78, 1.98, 0.41, 0.68, back);
  place('basin', -2.01, 1.34, 0.55, 0.39, left);
  place('bath', 0.39, 1.55, 1.57, 0.73, left);
  place('toilet', -1.29, 1.99, 0.4, 0.68, back);
  place('washer', -1.27, 1.05, 0.58, 0.57);
  place('basin', -0.51, 2.08, 0.76, 0.5, back);
  return {
    room: {
      height: 2.8,
      points: [p(-5.4, -4), p(5.4, -4), p(5.4, 2.45), p(-3.25, 2.45), p(-3.25, 4.375), p(-5.4, 4.375)],
      partitions,
      openings: [
        win(0, 1.5),
        win(0, 4.64),
        win(0, 7.8),
        { ...win(1, 1.78, 2.85), sill: 0.08, height: 2.49 },
        win(1, 5.15),
        door(4, 1, 0.95),
        door(8, 2.45, 0.84, true),
        door(8, 3.84, 0.84, true),
        door(7, 4),
        door(9, 0.76, 0.72),
        door(9, 2.68, 0.74),
        door(12, 2.26),
        { ...win(12, 0.99, 1.48), sill: 0.12, height: 2.17 },
      ],
    },
    furniture,
  };
}
export function validContour(points: Point[]): boolean {
  if (points.length < 3) return false;
  const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  const on = (a: Point, b: Point, p: Point) =>
    Math.abs(cross(a, b, p)) < 1e-9 &&
    p.x >= Math.min(a.x, b.x) - 1e-9 &&
    p.x <= Math.max(a.x, b.x) + 1e-9 &&
    p.z >= Math.min(a.z, b.z) - 1e-9 &&
    p.z <= Math.max(a.z, b.z) + 1e-9;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    if (Math.hypot(a.x - b.x, a.z - b.z) < 0.01) return false;
    for (let j = i + 1; j < points.length; j++) {
      if (j === i + 1 || (i === 0 && j === points.length - 1)) continue;
      const c = points[j],
        d = points[(j + 1) % points.length],
        ab1 = cross(a, b, c),
        ab2 = cross(a, b, d),
        cd1 = cross(c, d, a),
        cd2 = cross(c, d, b);
      if ((ab1 * ab2 < 0 && cd1 * cd2 < 0) || on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b))
        return false;
    }
  }
  return (
    Math.abs(
      points.reduce((sum, p, i) => {
        const q = points[(i + 1) % points.length];
        return sum + p.x * q.z - q.x * p.z;
      }, 0),
    ) >= 0.02
  );
}
export function validateProject(value: unknown): Project {
  const p = value as Project;
  if (
    !p?.room ||
    !Array.isArray(p.room.points) ||
    !Array.isArray(p.furniture) ||
    !Number.isFinite(p.room.height) ||
    p.room.height <= 0 ||
    (p.room.nordic !== undefined && typeof p.room.nordic !== 'boolean') ||
    (p.room.wallWidths !== undefined &&
      (!Array.isArray(p.room.wallWidths) ||
        p.room.wallWidths.some((v) => v !== null && (!Number.isFinite(v) || v < 0.05 || v > 0.6)))) ||
    (p.room.slab !== undefined &&
      (!Number.isFinite(p.room.slab) || p.room.slab < 0.08 || p.room.slab > 0.5)) ||
    (p.room.deck !== undefined &&
      (!p.room.deck ||
        ![p.room.deck.rise, p.room.deck.end, p.room.deck.run, p.room.deck.width].every(Number.isFinite) ||
        p.room.deck.rise < 2.2 ||
        p.room.deck.rise > 6 ||
        p.room.deck.end < -2.5 ||
        p.room.deck.end > 1 ||
        p.room.deck.width < 0.8 ||
        p.room.deck.width > 1.4 ||
        p.room.deck.run < 3 ||
        p.room.deck.run > 6)) ||
    !p.room.points.every((v) => v && Number.isFinite(v.x) && Number.isFinite(v.z)) ||
    !validContour(p.room.points)
  )
    throw new Error('Некорректный контур или размеры помещения');
  if (
    (p.room.partitions !== undefined &&
      (!Array.isArray(p.room.partitions) ||
        p.room.partitions.some(
          (w) => !w?.a || !w.b || ![w.a.x, w.a.z, w.b.x, w.b.z].every(Number.isFinite) || lengthOf(w) < 0.05,
        ))) ||
    (p.room.openings !== undefined &&
      (!Array.isArray(p.room.openings) ||
        p.room.openings.some((o) => !o) ||
        p.room.openings.some((o, i) => !fits(p.room, o, i))))
  )
    throw new Error('Проверьте перегородки и проёмы');
  const ids = new Set<string>();
  for (const f of p.furniture) {
    if (
      !f ||
      typeof f.id !== 'string' ||
      !f.id ||
      ids.has(f.id) ||
      !Object.keys(defaults).includes(f.type) ||
      (f.modules !== undefined &&
        (!f.modules ||
          typeof f.modules !== 'object' ||
          Object.values(f.modules).some((role) => !Object.hasOwn(roles, role)))) ||
      ![f.x, f.z, f.rotation, f.width, f.depth, f.height].every(Number.isFinite) ||
      Math.min(f.width, f.depth, f.height) <= 0
    )
      throw new Error('Некорректные данные мебели');
    ids.add(f.id);
  }
  return { room: p.room, furniture: p.furniture };
}
