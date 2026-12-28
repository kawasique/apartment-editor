import { create } from 'zustand';
import { canPlace, constrainMove } from './collision';
import { fits, walls, lengthOf, snapValue, clampSize, openingRange, type Opening } from './core';
import {
  initialProject,
  makeFurniture,
  validContour,
  validateProject,
  type Furniture,
  type FurnitureType,
  type Point,
  type Project,
  type View,
} from './core';

import { activate, levels, pack, unpack, skyLoft, resizeGallery, type Building } from './building';
const KEY = 'plan-editor-project-v2';
type Visibility = {
  outer: boolean;
  inner: boolean;
  furniture: boolean;
  focus: 'selected' | 'all' | 'center';
};
export const defaultVisibility: Visibility = { outer: true, inner: true, furniture: true, focus: 'selected' };
let recoveryMessage = '';
function load(): Building {
  let data: string | null = null;
  try {
    data = localStorage.getItem(KEY) ?? localStorage.getItem('plan-editor-project-v1');
    return data ? unpack(JSON.parse(data)) : skyLoft();
  } catch {
    if (data) {
      try {
        localStorage.setItem(`${KEY}-recovery-${Date.now()}`, data);
        recoveryMessage =
          'Сохранённый проект не открылся. Исходный JSON оставлен в резервной копии браузера.';
      } catch {
        recoveryMessage = 'Недоступно хранилище браузера. Экспортируйте проект в JSON.';
      }
    }
    return skyLoft();
  }
}
const clear = {
  selectedId: null,
  opening: -1,
  placement: null,
  drawing: false,
  partition: false,
  draftPoints: [],
  wall: -1,
  message: '',
};
type Editor = Building & {
  facade: { wall: number; opening?: number } | null;
  contextMode: 'off' | 'ghost' | 'full';
  previewMode: 'off' | 'ghost' | 'full';
  changeDeck: (patch: Parameters<typeof resizeGallery>[1]) => void;
  showContext: boolean;
  workspace: 'plan' | 'furniture';
  partition: boolean;
  wall: number;
  chooseFloor: (i: number) => void;
  addFloor: () => void;
  removeFloor: () => void;
  editWall: (end: 'a' | 'b', p: Point) => void;
  deleteWall: () => void;
  beginPartition: () => void;
  visibility: Visibility;
  wallLock: boolean;
  grid: boolean;
  step: number;
  snap: boolean;
  display: 'auto' | 'solid' | 'walls' | 'plan';
  placement: Opening['type'] | 'balcony' | 'loggia' | null;
  opening: number;
  message: string;
  place: (x: number, z: number) => void;
  changeOpening: (patch: Partial<Opening> | null) => void;
  selectedId: string | null;
  view: View;
  cad: boolean;
  showZones: boolean;
  drawing: boolean;
  draftPoints: Point[];
  select: (id: string | null) => void;
  move: (id: string, x: number, z: number) => void;
  addPoint: (x: number, z: number) => void;
  setView: (view: View) => void;
  setCad: (value: boolean) => void;
  setZones: (value: boolean) => void;
  startDrawing: () => void;
  cancelDrawing: () => void;
  finishDrawing: () => boolean;
  addFurniture: (type: FurnitureType) => void;
  updateFurniture: (id: string, patch: Partial<Furniture>) => void;
  deleteFurniture: (id: string) => void;
  setRoomHeight: (height: number) => void;
  importProject: (project: unknown) => void;
};
export const useEditorStore = create<Editor>((set, get) => ({
  ...load(),
  facade: null,
  contextMode: 'ghost',
  previewMode: 'full',
  changeDeck: (patch) => {
    try {
      set({ ...resizeGallery(get(), patch), message: '' });
    } catch {
      set({
        message:
          'Проверьте размеры: лестница должна заканчиваться до входа, высота каждого уровня — от 2,2 м.',
      });
    }
  },
  workspace: 'furniture',
  showContext: false,
  partition: false,
  wall: -1,
  chooseFloor: (i) => {
    if (get().draftPoints.length)
      return set({ message: 'Завершите построение или отмените его перед сменой этажа.' });
    set({ ...activate(levels(get()), i), ...clear });
  },
  addFloor: () => {
    if (get().draftPoints.length)
      return set({ message: 'Завершите построение или отмените его перед добавлением этажа.' });
    const all = levels(get());
    if (all.length >= 20) return set({ message: 'Не более 20 этажей.' });
    const room = all.at(-1)!.room;
    all.push({ room: { points: room.points.map((p) => ({ ...p })), height: room.height }, furniture: [] });
    set({ ...activate(all, all.length - 1), ...clear, view: 'top', workspace: 'plan' });
  },
  removeFloor: () => {
    const s = get(),
      all = levels(s),
      i = s.below.length;
    if (all.length < 2) return;
    all.splice(i, 1);
    if (s.room.loft)
      all[0] = { ...all[0], room: { ...all[0].room, loft: undefined, deck: undefined, nordic: undefined } };
    set({ ...activate(all, Math.min(all.length - 1, i)), ...clear, view: 'top' });
  },
  editWall: (end, p) => {
    const { room, wall } = get(),
      n = room.points.length;
    if (wall < 0) return;
    const next = { ...room };
    if (wall < n) {
      if (room.loft) return set({ message: 'Внешний контур лофта связан с лестницей и антресолью.' });
      next.points = room.points.map((pt, i) => (i === (wall + (end === 'b' ? 1 : 0)) % n ? p : pt));
    } else
      next.partitions = room.partitions?.map((part, i) => (i === wall - n ? { ...part, [end]: p } : part));
    try {
      validateProject({ room: next, furniture: [] });
    } catch {
      return set({ message: 'Нельзя пересекать контур или сокращать стену за границу проёма.' });
    }
    set({ room: next, message: '' });
  },
  deleteWall: () => {
    const { room, wall } = get(),
      n = room.points.length;
    if (wall < n) return;
    const partitions = room.partitions?.filter((_, i) => i !== wall - n);
    const openings = room.openings
      ?.filter((o) => o.wall !== wall)
      .map((o) => (o.wall > wall ? { ...o, wall: o.wall - 1 } : o));
    const wallWidths = room.wallWidths?.slice();
    wallWidths?.splice(wall, 1);
    set({ room: { ...room, partitions, openings, wallWidths }, ...clear });
  },
  beginPartition: () => set({ ...clear, drawing: true, partition: true, view: 'top' }),
  selectedId: null,
  view: 'top',
  cad: false,
  showZones: false,
  drawing: false,
  draftPoints: [],
  grid: true,
  wallLock: false,
  step: 0.1,
  snap: true,
  display: 'auto',
  visibility: defaultVisibility,
  placement: null,
  opening: -1,
  message: recoveryMessage,
  select: (id) => set({ selectedId: id, opening: -1, wall: -1, message: '' }),
  place: (x, z) => {
    const { room, placement: type, snap, step } = get();
    if (!type) return;
    const nearest = walls(room)
      .map((w, wall) => {
        const l = lengthOf(w),
          dx = (w.b.x - w.a.x) / l,
          dz = (w.b.z - w.a.z) / l;
        const t = Math.min(l, Math.max(0, (x - w.a.x) * dx + (z - w.a.z) * dz));
        return {
          wall,
          offset: snap ? snapValue(t, step) : +t.toFixed(2),
          distance: Math.hypot(w.a.x + dx * t - x, w.a.z + dz * t - z),
        };
      })
      .sort((a, b) => a.distance - b.distance)[0];
    const balcony = type === 'balcony' || type === 'loggia';
    const o: Opening = {
      wall: nearest.wall,
      offset: nearest.offset,
      width: type === 'door' ? 0.8 : 1.2,
      type: balcony ? 'door' : type,
    };
    if (balcony) {
      if (nearest.distance > 0.35 || o.wall >= room.points.length || room.loft === 'gallery')
        return set({ message: 'Выберите наружную стену основного этажа.' });
      const openings = [...(room.openings ?? [])];
      const index = openings.findIndex(
        (p) => p.wall === o.wall && Math.abs(p.offset - o.offset) <= p.width / 2,
      );
      const existing = openings[index];
      const offset = existing?.offset ?? nearest.offset;
      const width = Math.min(3, 2 * offset, 2 * (lengthOf(walls(room)[o.wall]) - offset));
      const next: Opening = {
        ...(existing?.type === 'door' ? existing : o),
        offset,
        width: existing?.type === 'door' ? existing.width : 1,
        balcony: {
          width: existing?.balcony?.width ?? Math.max(width, existing?.width ?? 0),
          depth: existing?.balcony?.depth ?? 1.5,
          glazed: type === 'loggia',
        },
      };
      if (!fits(room, next, index))
        return set({ message: 'Балкон не помещается. Выберите место дальше от угла или другого балкона.' });
      const opening = index < 0 ? openings.length : index;
      openings[opening] = next;
      return set({ ...clear, room: { ...room, openings }, opening });
    }
    if (room.loft === 'gallery' && o.wall < room.points.length)
      return set({ message: 'Окна внешнего контура редактируются на нижнем этаже.' });
    if (nearest.distance > 0.35 || !fits(room, o))
      return set({ message: 'Выберите свободный участок стены подальше от угла.' });
    const openings = [...(room.openings ?? []), o];
    set({ room: { ...room, openings }, placement: null, opening: openings.length - 1, message: '' });
  },
  changeOpening: (patch) => {
    const { room, opening: i } = get(),
      openings = [...(room.openings ?? [])];
    if (!openings[i]) return;
    if (!patch) openings.splice(i, 1);
    else {
      const next = { ...openings[i], ...patch };
      for (const k of ['width', 'height'] as const)
        if (patch[k] !== undefined) {
          const { min, max } = openingRange(room, next, k);
          if (min > max) return set({ message: 'Недостаточно места для проёма с этими пропорциями.' });
          next[k] = Math.max(min, Math.min(max, patch[k]));
        }
      if (!fits(room, next, i))
        return set({
          message: 'Проверьте размеры проёма, балкона и расстояние до угла или соседнего проёма.',
        });
      openings[i] = next;
    }
    set({ room: { ...room, openings }, opening: patch ? i : -1, message: '' });
  },
  move: (id, x, z) =>
    set((s) => ({
      furniture: s.furniture.map((f) => (f.id === id ? { ...f, x, z } : f)),
      message: '',
    })),
  addPoint: (x, z) => {
    const s = get(),
      pts = s.draftPoints,
      b = { x: +x.toFixed(3), z: +z.toFixed(3) };
    if (s.partition && pts.length) {
      const wall = { a: pts[0], b };
      if (lengthOf(wall) < 0.1) return set({ message: 'Минимальная длина перегородки 10 см.' });
      const partitions = [...(s.room.partitions ?? []), wall];
      return set({
        ...clear,
        room: { ...s.room, partitions },
        wall: s.room.points.length + partitions.length - 1,
      });
    }
    if (pts.length >= 3 && Math.hypot(x - pts[0].x, z - pts[0].z) < 0.1) {
      s.finishDrawing();
      return;
    }
    set({ draftPoints: [...pts, b], message: '' });
  },
  setView: (view) =>
    set(
      view === 'walk' || view === 'building'
        ? { view, ...clear }
        : { view, placement: null, drawing: false, partition: false, draftPoints: [], message: '' },
    ),
  setCad: (cad) => set({ cad }),
  setZones: (showZones) => set({ showZones }),
  startDrawing: () =>
    set({
      ...clear,
      drawing: true,
      draftPoints: [],
      view: 'top',
      selectedId: null,
      placement: null,
      opening: -1,
      message: '',
    }),
  cancelDrawing: () => set({ drawing: false, partition: false, draftPoints: [] }),
  finishDrawing: () => {
    const points = get().draftPoints;
    if (get().room.loft || !validContour(points)) {
      set({ message: 'Нужен простой контур без пересечений.' });
      return false;
    }
    set((s) => ({
      room: { height: s.room.height, slab: s.room.slab, points },
      drawing: false,
      draftPoints: [],
    }));
    return true;
  },
  addFurniture: (type) => {
    const f = makeFurniture(type);
    const { room, wallLock } = get();
    {
      const others = get().furniture;
      const xs = room.points.map((p) => p.x),
        zs = room.points.map((p) => p.z);
      const x0 = Math.min(...xs),
        z0 = Math.min(...zs);
      const dx = Math.max(...xs) - x0,
        dz = Math.max(...zs) - z0;
      let best = Infinity;
      for (let i = 1; i < 40; i++)
        for (let j = 1; j < 40; j++) {
          const x = snapValue(x0 + (dx * i) / 40, 0.05),
            z = snapValue(z0 + (dz * j) / 40, 0.05);
          const score = (x - (x0 + dx / 2)) ** 2 + (z - (z0 + dz / 2)) ** 2;
          if (score >= best) continue;
          const overlap = others.some((o) => {
            const c = Math.abs(Math.cos(o.rotation)),
              s = Math.abs(Math.sin(o.rotation));
            return (
              Math.abs(x - o.x) < (f.width + c * o.width + s * o.depth) / 2 + 0.04 &&
              Math.abs(z - o.z) < (f.depth + s * o.width + c * o.depth) / 2 + 0.04
            );
          });
          const cost = score + (overlap ? 1e5 : 0);
          if (cost < best && canPlace(room, { ...f, x, z })) {
            f.x = x;
            f.z = z;
            best = cost;
          }
        }
      if (wallLock && !Number.isFinite(best))
        return set({ message: 'Нет свободного от стен места для такого размера.' });
    }
    set((s) => ({
      furniture: [...s.furniture, f],
      selectedId: f.id,
      opening: -1,
      placement: null,
      drawing: false,
      message: '',
    }));
  },
  updateFurniture: (id, patch) => {
    const { room, furniture, wallLock } = get(),
      item = furniture.find((f) => f.id === id);
    if (!item) return;
    const next = { ...item, ...patch };
    for (const k of ['width', 'depth', 'height'] as const) {
      if (patch[k] !== undefined) next[k] = clampSize(next, k, patch[k]);
    }
    if (Object.keys(patch).every((k) => item[k as keyof Furniture] === next[k as keyof Furniture])) return;
    if (
      wallLock &&
      Object.keys(patch).some((k) => ['x', 'z', 'width', 'depth', 'rotation', 'ottoman'].includes(k))
    ) {
      if (next.x !== item.x || next.z !== item.z) {
        const to = constrainMove(room, item, next.x, next.z);
        if (Math.hypot(to.x - next.x, to.z - next.z) > 0.00001)
          return set({ message: 'На пути стена. Измените положение или отключите барьер.' });
      }
      if (!canPlace(room, next)) return set({ message: 'Мебель пересекает стену. Изменение отменено.' });
    }
    set({ furniture: furniture.map((f) => (f.id === id ? next : f)), message: '' });
  },
  deleteFurniture: (id) =>
    set((s) => ({
      furniture: s.furniture.filter((f) => f.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    })),
  setRoomHeight: (height) => {
    if (get().room.loft) return set({ message: 'Высоту уровней лофта меняет «Отметка плиты» в планировке.' });
    if (!Number.isFinite(height) || height <= 0) return;
    const room = { ...get().room, height };
    if (room.openings?.some((o, i) => !fits(room, o, i))) return set({ message: 'Проём выше новой стены.' });
    set({ room, message: '' });
  },
  importProject: (project) =>
    set({
      ...unpack(project),
      ...clear,
      selectedId: null,
      drawing: false,
      draftPoints: [],
      opening: -1,
      placement: null,
      message: '',
      view: 'top',
    }),
}));
useEditorStore.subscribe((state, prev) => {
  if (
    state.room === prev.room &&
    state.furniture === prev.furniture &&
    state.below === prev.below &&
    state.above === prev.above
  )
    return;
  try {
    localStorage.setItem(KEY, JSON.stringify(pack(state)));
  } catch {
    useEditorStore.setState({ message: 'Не удалось сохранить в браузере. Экспортируйте JSON.' });
  }
});
