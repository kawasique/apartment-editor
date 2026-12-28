import * as THREE from 'three';
import { openingDimensions, wallWidth, wallHeight as availableHeight } from './core';

export function buildArchitecture(room, top, cad, interactive = false, slice = {}) {
  const result = new THREE.Group();
  const points = room.points || [];
  const height = Math.max(0.1, Number(room.height) || 2.8);
  const makeMaterial = (color, roughness = 0.85) =>
    cad ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness });
  const floorMaterial = makeMaterial(cad ? 0xffffff : 0xded7cb);
  floorMaterial.side = THREE.DoubleSide;

  if (!top && !slice.upper && points.length >= 3) {
    const shape = new THREE.Shape();
    shape.moveTo(points[0].x, -points[0].z);
    points.slice(1).forEach((point) => shape.lineTo(point.x, -point.z));
    shape.closePath();
    const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    result.add(floor);
  }

  const walls = points
    .map((a, i) => ({ a, b: points[(i + 1) % points.length] }))
    .concat(room.partitions || []);
  walls.forEach(({ a, b }, index) => {
    if (slice.upper && index >= points.length) return;
    const thickness = wallWidth(room, index);
    const group = new THREE.Group();
    group.userData.wallIndex = index;
    if (slice.upper) group.userData.upper = true;
    const exterior = index < points.length;
    const galleryEdge = room.loft === 'gallery' && exterior;
    const base = slice.upper ?? 0;
    const actualHeight = Math.max(0, Math.min(availableHeight(room, index), slice.limit ?? height) - base);
    const wallHeight = top ? 0.014 : actualHeight;
    const wallMaterial = makeMaterial(
      cad && top
        ? 0x30363b
        : room.nordic && exterior && !cad
          ? 0x193c58
          : room.loft === 'hall'
            ? 0xd7d3ca
            : 0xeae8e3,
    );
    const frameMaterial = makeMaterial(
      cad ? 0x343b40 : room.nordic ? 0xfffcf2 : room.loft === 'hall' ? 0x252b2e : 0xe9e9e6,
      0.55,
    );
    const doorMaterial = makeMaterial(cad ? 0xf8f8f5 : 0xb99b79, 0.7);
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0x343b40 });
    if (!top) {
      for (const material of [wallMaterial, frameMaterial, doorMaterial, lineMaterial]) {
        if (cad && !material.isLineBasicMaterial) {
          material.polygonOffset = true;
          material.polygonOffsetFactor = 1;
          material.polygonOffsetUnits = 1;
        }
      }
    }
    result.add(group);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (!length || !actualHeight) return;
    group.position.set(a.x, 0, a.z);
    group.rotation.y = -Math.atan2(dz, dx);

    if (galleryEdge) {
      if (top) {
        const geometry = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0.015, 0),
          new THREE.Vector3(length, 0.015, 0),
        ]);
        group.add(new THREE.Line(geometry, lineMaterial));
      }
      return;
    }

    // Meet adjacent perimeter walls at their common angle instead of overlapping boxes.
    function endShift(other, side, neighbor) {
      if (!other) return 0;
      const ox = other.x,
        oz = other.z;
      const ol = Math.hypot(ox, oz);
      if (!ol) return 0;
      const tx = (ox * dx + oz * dz) / (ol * length);
      const tz = (oz * dx - ox * dz) / (ol * length);
      if (Math.abs(tz) < 1e-5) return 0;
      const otherWidth = wallWidth(room, neighbor);
      const shift = (side * (thickness * tx - otherWidth)) / (2 * tz);
      const cap = Math.max(thickness, otherWidth) * 2;
      return Math.max(-cap, Math.min(cap, shift));
    }
    const prev = exterior && points.length >= 3 ? points[(index + points.length - 1) % points.length] : null;
    const next = exterior && points.length >= 3 ? points[(index + 2) % points.length] : null;
    const startShift = (side) =>
      endShift(
        prev && { x: a.x - prev.x, z: a.z - prev.z },
        side,
        (index + points.length - 1) % points.length,
      );
    const finishShift = (side) =>
      endShift(next && { x: next.x - b.x, z: next.z - b.z }, side, (index + 1) % points.length);

    function box(w, h, d, x, y, z, material, outline = false) {
      if (w <= 0 || h <= 0 || d <= 0) return;
      const geometry = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      group.add(mesh);
      if (cad && !top && outline) {
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), lineMaterial);
        mesh.add(edges);
      }
      return mesh;
    }
    function wallBox(x1, x2, y1, y2) {
      const geometry = new THREE.BoxGeometry(x2 - x1, y2 - y1, thickness);
      const position = geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        const localX = position.getX(i);
        const side = position.getZ(i) > 0 ? 1 : -1;
        if (x1 === 0 && localX < 0) position.setX(i, localX + startShift(side));
        if (x2 === length && localX > 0) position.setX(i, localX + finishShift(side));
      }
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, wallMaterial);
      mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0);
      group.add(mesh);
    }
    function line(vertices) {
      group.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(vertices.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
          lineMaterial,
        ),
      );
    }

    const openings = (room.openings || [])
      .map((o, id) => ({ ...o, id, ...openingDimensions(room, o) }))
      .filter(
        (opening) =>
          opening.wall === index &&
          (opening.type === 'door' || opening.type === 'window') &&
          Number.isFinite(opening.offset) &&
          Number.isFinite(opening.width) &&
          opening.width > 0,
      )
      .map((opening) => ({
        ...opening,
        start: Math.max(0, opening.offset - opening.width / 2),
        end: Math.min(length, opening.offset + opening.width / 2),
        bottom: Math.max(0, Math.min(actualHeight, opening.bottom - base)),
        upper: Math.max(0, Math.min(actualHeight, opening.bottom + opening.height - base)),
      }))
      .filter((opening) => opening.end > opening.start && opening.upper > opening.bottom)
      .map((opening) => ({ ...opening, height: opening.upper - opening.bottom }));

    // Cut using a grid so overlapping openings also produce a true union.
    const xs = [...new Set([0, length, ...openings.flatMap((o) => [o.start, o.end])])].sort((a, b) => a - b);
    const ys = top
      ? [0, wallHeight]
      : [...new Set([0, actualHeight, ...openings.flatMap((o) => [o.bottom, o.upper])])].sort(
          (a, b) => a - b,
        );
    const solid = [];
    for (let i = 0; i < xs.length - 1; i++) {
      solid[i] = [];
      for (let j = 0; j < ys.length - 1; j++) {
        const x = (xs[i] + xs[i + 1]) / 2;
        const y = (ys[j] + ys[j + 1]) / 2;
        solid[i][j] = !openings.some(
          (o) => x > o.start && x < o.end && (top || (y > o.bottom && y < o.upper)),
        );
        if (solid[i][j]) wallBox(xs[i], xs[i + 1], ys[j], ys[j + 1]);
      }
    }
    if (cad && !top) {
      const filled = (i, j) => !!solid[i]?.[j];
      const edge = (x1, y1, x2, y2) => {
        for (const side of [-1, 1]) {
          const z = (side * thickness) / 2;
          const adjust = (x) => (x === 0 ? startShift(side) : x === length ? finishShift(side) : 0);
          line([
            [x1 + adjust(x1), y1, z],
            [x2 + adjust(x2), y2, z],
          ]);
        }
      };
      for (let i = 0; i < xs.length - 1; i++)
        for (let j = 0; j < ys.length - 1; j++)
          if (filled(i, j)) {
            if (!filled(i - 1, j) && !(exterior && i === 0)) edge(xs[i], ys[j], xs[i], ys[j + 1]);
            if (!filled(i + 1, j) && !(exterior && i === xs.length - 2))
              edge(xs[i + 1], ys[j], xs[i + 1], ys[j + 1]);
            if (!filled(i, j - 1)) edge(xs[i], ys[j], xs[i + 1], ys[j]);
            if (!filled(i, j + 1)) edge(xs[i], ys[j + 1], xs[i + 1], ys[j + 1]);
          }
      for (let i = 0; i < xs.length; i++)
        for (let j = 0; j < ys.length; j++) {
          const n =
            Number(filled(i - 1, j - 1)) +
            Number(filled(i, j - 1)) +
            Number(filled(i - 1, j)) +
            Number(filled(i, j));
          if ((n === 1 || n === 3) && !(exterior && (i === 0 || i === xs.length - 1)))
            line([
              [xs[i], ys[j], -thickness / 2],
              [xs[i], ys[j], thickness / 2],
            ]);
        }
    }

    openings.forEach((opening) => {
      const first = group.children.length;
      const width = opening.end - opening.start;
      const center = (opening.start + opening.end) / 2;
      if (opening.balcony) {
        const { width: w, depth: d, glazed } = opening.balcony;
        const area = points.reduce((sum, p, i) => {
          const q = points[(i + 1) % points.length];
          return sum + p.x * q.z - p.z * q.x;
        }, 0);
        const sign = area > 0 ? -1 : 1;
        const deck = makeMaterial(cad ? 0xf1f5f6 : 0xaca698);
        const rail = makeMaterial(0x38555e);
        const z = sign * (d + 0.05),
          mid = sign * (d / 2 + 0.05);
        const railing = top ? 0.018 : Math.min(1.08, height);
        box(w, 0.105, d + 0.08, center, -0.052, mid, deck, true);
        for (const x of [center - w / 2, center + w / 2]) {
          box(0.048, 0.045, d, x, railing, mid, rail, true);
          if (!top)
            for (const s of [0, 0.5, 1])
              box(0.038, railing, 0.038, x, railing / 2, sign * (0.05 + d * s), rail);
        }
        box(w, 0.05, 0.05, center, railing, z, rail, true);
        const bars = Math.min(64, Math.ceil(w / (glazed ? 0.72 : 0.16)));
        if (!top) {
          const h = glazed ? actualHeight : railing;
          for (let i = 0; i <= bars; i++)
            box(0.032, h, 0.032, center - w / 2 + (w * i) / bars, h / 2, z, rail);
          if (glazed) {
            const glass = new THREE.MeshStandardMaterial({
              color: 0x9ad3e5,
              transparent: true,
              opacity: 0.24,
              depthWrite: false,
            });
            box(w, h, 0.014, center, h / 2, z, glass);
            box(w, 0.05, 0.06, center, h, z, rail);
            for (const x of [center - w / 2, center + w / 2]) {
              box(0.014, h, d, x, h / 2, mid, glass);
              box(0.05, 0.05, d, x, h, mid, rail);
            }
          }
        } else if (glazed)
          line([
            [center - w / 2, 0.03, z - sign * 0.07],
            [center + w / 2, 0.03, z - sign * 0.07],
          ]);
        for (const part of group.children.slice(first)) part.userData.balcony = true;
      }
      // A ray-only target also makes empty glass and the threshold selectable.
      const hit = box(
        width,
        top ? 0.045 : opening.height,
        Math.max(0.2, thickness + 0.04),
        center,
        top ? 0.025 : opening.bottom + opening.height / 2,
        0,
        new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }),
      );
      hit.userData.pickOnly = true;
      hit.userData.fillTarget = !top || opening.type === 'window';
      if (interactive && !top && opening.type === 'door') hit.userData.doorOpening = opening.id;
      if (top) {
        const y = wallHeight + 0.008;
        if (opening.type === 'window') {
          line([
            [opening.start, y, -0.04],
            [opening.end, y, -0.04],
          ]);
          line([
            [opening.start, y, 0.04],
            [opening.end, y, 0.04],
          ]);
          for (const x of [opening.start, opening.end])
            line([
              [x, y, -thickness / 2],
              [x, y, thickness / 2],
            ]);
          line([
            [opening.start, y, 0],
            [opening.end, y, 0],
          ]);
        } else {
          const hinge = opening.flip ? opening.end : opening.start;
          const direction = opening.flip ? -1 : 1;
          const side = opening.flip ? -1 : 1;
          const arc = [];
          for (let i = 0; i <= 24; i++) {
            const angle = ((Math.PI / 2) * i) / 24;
            arc.push([hinge + direction * width * Math.cos(angle), y, side * width * Math.sin(angle)]);
          }
          line(arc);
          const fan = new THREE.Shape([
            new THREE.Vector2(hinge, 0),
            ...arc.map(([x, , z]) => new THREE.Vector2(x, -z)),
          ]);
          const sector = new THREE.Mesh(
            new THREE.ShapeGeometry(fan),
            new THREE.MeshBasicMaterial({
              color: 0x008eaa,
              side: THREE.DoubleSide,
              transparent: true,
              depthWrite: false,
              opacity: 0,
            }),
          );
          sector.rotation.x = -Math.PI / 2;
          sector.position.y = y + 0.003;
          sector.userData.doorSector = true;
          group.add(sector);
          line([
            [hinge, y, 0],
            [hinge, y, side * width],
          ]);
        }
      } else if (opening.type === 'window') {
        const bar = Math.min(
          room.nordic ? 0.058 : room.loft === 'hall' ? 0.025 : 0.045,
          width / 4,
          (opening.upper - opening.bottom) / 4,
        );
        const h = opening.upper - opening.bottom;
        box(bar, h, thickness * 0.8, opening.start + bar / 2, opening.bottom + h / 2, 0, frameMaterial, true);
        box(bar, h, thickness * 0.8, opening.end - bar / 2, opening.bottom + h / 2, 0, frameMaterial, true);
        box(width, bar, thickness * 0.8, center, opening.bottom + bar / 2, 0, frameMaterial, true);
        box(width, bar, thickness * 0.8, center, opening.upper - bar / 2, 0, frameMaterial, true);
        const panes = Math.min(32, Math.ceil(width / 0.95));
        for (let i = 1; i < panes; i++)
          box(
            bar,
            h - 2 * bar,
            thickness * 0.8,
            opening.start + (width * i) / panes,
            opening.bottom + h / 2,
            0,
            frameMaterial,
            true,
          );
        if (room.loft === 'hall' && h > 2.5)
          for (let i = 1; i < Math.ceil(h / 1.6); i++)
            box(
              width - 2 * bar,
              bar,
              thickness * 0.8,
              center,
              opening.bottom + (h * i) / Math.ceil(h / 1.6),
              0,
              frameMaterial,
              true,
            );
        if (!cad)
          box(
            width,
            h,
            0.008,
            center,
            opening.bottom + h / 2,
            0,
            new THREE.MeshStandardMaterial({
              color: 0x8ac1d5,
              transparent: true,
              opacity: 0.17,
              depthWrite: false,
            }),
          );
      } else {
        const hinge = opening.flip ? opening.end : opening.start;
        const direction = opening.flip ? -1 : 1;
        const side = opening.flip ? -1 : 1;
        const bar = Math.min(0.045, width / 8, opening.height / 8);
        for (const x of [opening.start + bar / 2, opening.end - bar / 2])
          box(bar, opening.height, thickness, x, opening.bottom + opening.height / 2, 0, frameMaterial, true);
        box(width, bar, thickness, center, opening.upper - bar / 2, 0, frameMaterial, true);
        const angle = (side * direction * Math.PI) / 3;
        let pivot;
        if (interactive) {
          pivot = new THREE.Group();
          pivot.position.x = hinge;
          pivot.userData.door = { openingIndex: opening.id, openRotation: 0, closedRotation: angle };
          pivot.rotation.y = angle;
          group.add(pivot);
        }
        const along = (u, y, w, h, material, depth = 0.035) => {
          const mesh = box(
            w,
            h,
            depth,
            hinge + direction * u * Math.cos(angle),
            y,
            side * u * Math.sin(Math.PI / 3),
            material,
            true,
          );
          if (mesh) {
            mesh.rotation.y = -angle;
            if (pivot) {
              mesh.position.x -= hinge;
              pivot.add(mesh);
              mesh.userData.doorOpening = opening.id;
            }
          }
          return mesh;
        };
        if (room.loft === 'hall' && opening.balcony) {
          const glass = cad
            ? doorMaterial
            : new THREE.MeshStandardMaterial({
                color: 0x8ac1d5,
                transparent: true,
                opacity: 0.25,
                depthWrite: false,
              });
          along(width / 2, opening.bottom + opening.height / 2, width, opening.height, glass, 0.012);
          for (const u of [bar / 2, width - bar / 2])
            along(u, opening.bottom + opening.height / 2, bar, opening.height, frameMaterial);
          for (const y of [opening.bottom + bar / 2, opening.upper - bar / 2])
            along(width / 2, y, width, bar, frameMaterial);
          along(width / 2, opening.bottom + opening.height * 0.48, width, bar * 0.65, frameMaterial);
        } else {
          along(width / 2, opening.bottom + opening.height / 2, width, opening.height, doorMaterial);
          along(
            width * 0.85,
            opening.bottom + opening.height * 0.48,
            bar * 1.2,
            bar * 0.4,
            frameMaterial,
            0.055,
          );
        }
      }
      for (const child of group.children.slice(first)) child.userData.opening = opening.id;
    });
  });
  if (slice.hall && room.loft === 'gallery') {
    const upper = buildArchitecture(slice.hall, top, cad, false, {
      upper: slice.hall.deck?.rise ?? slice.hall.height / 2,
    });
    for (const g of [...upper.children]) {
      g.userData.sourceWall = g.userData.wallIndex;
      g.userData.wallIndex = result.children.length - (top ? 0 : 1);
      result.add(g);
    }
  }
  return result;
}
