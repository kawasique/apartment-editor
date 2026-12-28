// Node 22.6+: node --experimental-strip-types --test tests/geometry.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  names,
  makeFurniture,
  parts,
  ratioLimits,
  clampSize,
  initialProject,
  validateProject,
  kitchenRole,
  openingRange,
} from '../src/core.ts';
import { canPlace, constrainMove } from '../src/collision.ts';
import { nordicHouse } from '../src/nordic.ts';
import {
  pack,
  unpack,
  levels,
  activate,
  skyLoft,
  rectangle,
  resizeGallery,
  stairFor,
  rise,
} from '../src/building.ts';
test('Nordic house preserves high and low windows on shared façades', () => {
  const home = nordicHouse();
  const copy = unpack(JSON.parse(JSON.stringify(pack(home))));
  assert.ok(copy.room.nordic && copy.above[0].room.nordic);
  assert.ok(copy.room.openings.some((o) => o.sill >= rise(copy)));
  assert.ok(copy.room.openings.some((o) => o.sill < 0.1));
  const upper = copy.room.openings.find((o) => o.sill >= rise(copy));
  upper.sill = 1;
  assert.throws(() => unpack(pack(copy)));
});
test('Wall thickness affects placement and survives JSON', () => {
  const home = rectangle(8, 6);
  const f = { ...makeFurniture('table', 'desk'), width: 1, depth: 1, x: 0, z: -2.34 };
  assert.equal(canPlace(home.room, f), true);
  home.room.wallWidths = [0.4];
  assert.equal(canPlace(unpack(home).room, f), false);
  home.room.wallWidths = [-0.1];
  assert.throws(() => unpack(home));
});
test('Gallery, floor heights and stairs stay aligned after edits and reload', () => {
  const start = skyLoft();
  const edit = resizeGallery(activate(levels(start), 1), { rise: 3.4, end: -0.8, width: 1.2, run: 4.5 });
  const restored = unpack(JSON.parse(JSON.stringify(pack(edit))));
  const [hall, gallery] = levels(restored);
  assert.equal(restored.below.length, 1);
  assert.equal(rise(hall), 3.4);
  assert.equal(rise(hall) + rise(gallery), hall.room.height);
  assert.deepEqual(stairFor(hall.room), stairFor(gallery.room));
  assert.equal(gallery.room.points[1].x, stairFor(hall.room).end);
  assert.equal(start.above[0].room.points[1].x, -1);
  assert.throws(() => resizeGallery(start, { run: 6 }));
  assert.throws(() => unpack({ ...pack(edit), levels: [hall, start.above[0]] }));
});
test('Legacy, multi-level and loft projects round trip without duplicate active floors', () => {
  const one = rectangle();
  assert.deepEqual(levels(unpack(one)), [one]);
  const loft = skyLoft();
  const all = levels(loft);
  assert.equal(all.length, 2);
  for (const project of all) for (const f of project.furniture) assert.ok(canPlace(project.room, f), f.id);
  const second = activate(all, 1);
  const copy = unpack(JSON.parse(JSON.stringify(pack(second))));
  assert.equal(copy.below.length, 1);
  assert.deepEqual(pack(copy), pack(second));
  assert.throws(() => unpack({ ...pack(loft), active: 2 }));
  assert.throws(() => unpack({ ...pack(loft), levels: [all[0]] }));
});

test('Every default and every furnished example respects the editing limits', () => {
  const project = validateProject(JSON.parse(JSON.stringify(initialProject())));
  for (const f of project.furniture) assert.ok(canPlace(project.room, f), f.id);
  for (const item of [...project.furniture, ...Object.keys(names).map((k) => makeFurniture(k, k))]) {
    const [lo, hi] = ratioLimits(item.type);
    for (const k of ['width', 'depth', 'height']) {
      assert.equal(clampSize(item, k, item[k]), item[k], `${item.type}.${k}`);
      for (const v of [-10, 1000]) {
        const f = { ...item, [k]: clampSize(item, k, v) };
        assert.ok(f[k] > 0 && f[k] < 10);
        assert.ok(f.width / f.depth >= lo - 1e-8 && f.width / f.depth <= hi + 1e-8);
      }
    }
  }
});
test('Parametric models change their part counts and preserve explicit roles', () => {
  const count = (type, width) => parts({ ...makeFurniture(type, type), width });
  assert.equal(count('cabinet', 1.2), 2);
  assert.equal(count('cabinet', 2.5), 5);
  assert.equal(count('sofa', 2.7), 4);
  assert.equal(count('bed', 0.9), 1);
  assert.equal(count('bed', 1.6), 2);
  const k = makeFurniture('kitchen', 'k');
  assert.equal(parts(k), 6);
  assert.equal(kitchenRole(k, 1), 'sink');
  assert.equal(kitchenRole({ ...k, width: 4.2, modules: { 1: 'oven' } }, 1), 'oven');
});
test('Floor window, balcony and swept wall collision', () => {
  const p = initialProject(),
    o = p.room.openings[0];
  o.sill = 0;
  o.height = 2.62;
  o.balcony = { width: 2.2, depth: 1.2, glazed: true };
  validateProject(p);
  assert.equal(openingRange(p.room, o, 'width').max, 2.2);
  const bed = p.furniture[0];
  assert.ok(constrainMove(p.room, bed, 3, bed.z).x < -3.35);
});
