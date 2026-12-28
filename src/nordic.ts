import { skyLoft, type Building } from './building.ts';
import { makeFurniture, type FurnitureType, type Project } from './core.ts';

export function nordicHouse(): Building {
  const house = skyLoft();
  const hall = house;
  const gallery = house.above[0];
  // Room.nordic is also used by the exterior renderer on both levels.
  hall.room = {
    ...hall.room,
    nordic: true,
    openings: [
      { wall: 0, offset: 2.2, width: 1.5, type: 'window', sill: 0.85, height: 1.5 },
      { wall: 0, offset: 5.2, width: 1.6, type: 'window', sill: 0.85, height: 1.5 },
      { wall: 0, offset: 9.4, width: 2.2, type: 'window', sill: 0.05, height: 2.65 },
      { wall: 1, offset: 2.1, width: 2.1, type: 'window', sill: 0.05, height: 2.8 },
      { wall: 1, offset: 6.5, width: 1.55, type: 'window', sill: 1, height: 1.45 },
      { wall: 2, offset: 1.62, width: 1.1, type: 'door', height: 2.3 },
      { wall: 2, offset: 5, width: 1.8, type: 'window', sill: 0.05, height: 2.65 },
      { wall: 2, offset: 9.8, width: 1.1, type: 'window', sill: 1.1, height: 1.1 },
      { wall: 3, offset: 3.4, width: 1.4, type: 'window', sill: 0.9, height: 1.4 },
      { wall: 0, offset: 3.15, width: 2.35, type: 'window', sill: 3.51, height: 0.91 },
      { wall: 2, offset: 9.55, width: 1.95, type: 'window', sill: 3.59, height: 0.81 },
      { wall: 3, offset: 5.8, width: 2.2, type: 'window', sill: 3.68, height: 0.7 },
      { wall: 5, offset: 1.42, width: 0.89, type: 'door', height: 2.1 },
    ],
  };
  gallery.room.nordic = true;
  hall.furniture = [];
  gallery.furniture = [];
  function add(level: Project, type: FurnitureType, x: number, z: number, rotation = 0, options = {}) {
    level.furniture.push({
      ...makeFurniture(type, `nordic-${level.room.loft}-${level.furniture.length}`),
      x,
      z,
      rotation,
      style: 'scandi',
      ...options,
    });
  }
  const r = Math.PI / 2;
  add(hall, 'kitchen', -5.59, -0.7, r, {
    width: 3.6,
    modules: { 0: 'fridge', 1: 'oven', 2: 'hob', 3: 'drawers', 4: 'sink', 5: 'storage' },
  });
  add(hall, 'table', -3.15, -1.5, r, { width: 1.8, depth: 0.9 });
  for (const z of [-2.05, -0.95]) {
    add(hall, 'chair', -4.08, z, r);
    add(hall, 'chair', -2.22, z, -r);
  }
  add(hall, 'sofa', 1.5, 0.5, Math.PI, { width: 2.8 });
  add(hall, 'coffeeTable', 1.5, -0.85, 0, { width: 1.1, depth: 0.7, round: true });
  add(hall, 'armchair', 3.8, -1.35, -1.1);
  add(hall, 'tv', 1.5, -3.85, 0, { width: 1.8 });
  add(hall, 'plant', 5.05, -3.5, 0, { height: 1.7 });
  add(hall, 'shelf', -1.6, 2, r, { width: 1.4 });
  add(hall, 'dresser', 5.5, 2.55, -r);
  add(hall, 'shower', -5.26, 2.34, 0, { width: 1.2, depth: 1.2 });
  add(hall, 'toilet', -3.96, 2.09);
  add(hall, 'basin', -4.81, 4.09, Math.PI, { width: 1.2 });
  add(gallery, 'bed', -4.78, -1.08, r, { width: 1.8, depth: 2.1 });
  for (const z of [-2.44, 0.28]) add(gallery, 'nightstand', -5.57, z, r);
  add(gallery, 'dresser', -5.53, 2.59, r, { width: 1.85, height: 1.08 });
  add(gallery, 'desk', -2.88, -3.92, 0, { width: 1.6 });
  add(gallery, 'chair', -2.88, -3.08, Math.PI);
  add(gallery, 'plant', -1.59, -3.82, 0, { height: 1.4 });
  add(gallery, 'armchair', -2.23, 1.73, 2.46);
  add(gallery, 'coffeeTable', -3.24, 1.7, 0, { width: 0.53, depth: 0.53, round: true });
  return house;
}
