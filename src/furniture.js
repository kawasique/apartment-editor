import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { parts, kitchenRole } from './core';

export function buildFurniture(item, plan, cad, showZones, selected) {
  const root = new THREE.Group();
  const w = Math.max(0.05, Number(item.width) || 1);
  const d = Math.max(0.05, Number(item.depth) || 1);
  const h = Math.max(0.05, Number(item.height) || 1);
  const styles = {
    scandi: [0xb8a28c, 0xe2d8cb, 0x806b57],
    classic: [0xc5ad91, 0xeee5d8, 0x80604a],
    loft: [0x665b54, 0xa69a8d, 0x34383b],
  };
  const [body, soft, trim] = styles[item.style] || styles.scandi;
  const style = styles[item.style] ? item.style : 'scandi';
  const batches = new Map();
  const edges = [];
  const lineColor = selected ? 0x2878b8 : 0x303942;
  const count = Math.max(1, Math.floor(parts(item) || 1));

  function addGeometry(geometry, color) {
    // Box and rounded-box geometries need not share index/attribute layouts.
    if (cad && !plan) edges.push(new THREE.EdgesGeometry(geometry, 30));
    if (geometry.index) {
      const nonIndexed = geometry.toNonIndexed();
      geometry.dispose();
      geometry = nonIndexed;
    }
    const key = cad ? 0xffffff : color;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(geometry);
  }
  function box(width, height, depth, x, y, z, color, round = false) {
    const radius = Math.min(width, height, depth) * 0.14;
    const geometry =
      round && !cad
        ? new RoundedBoxGeometry(width, height, depth, 2, radius)
        : new THREE.BoxGeometry(width, height, depth);
    geometry.translate(x, y, z);
    addGeometry(geometry, color);
  }
  function cylinder(rx, rz, height, x, y, z, color) {
    const geometry = new THREE.CylinderGeometry(1, 1, height, 24);
    geometry.scale(rx, 1, rz);
    geometry.translate(x, y, z);
    addGeometry(geometry, color);
  }
  function leg(width, height, depth, x, z) {
    if (style === 'loft') {
      box(width * 0.65, height, depth * 0.65, x, height / 2, z, trim);
    } else {
      const geometry = new THREE.CylinderGeometry(style === 'classic' ? 0.65 : 0.75, 0.38, height, 8);
      geometry.scale(width / 2, 1, depth / 2);
      geometry.translate(x, height / 2, z);
      addGeometry(geometry, trim);
      if (style === 'classic') box(width, height * 0.12, depth, x, height * 0.87, z, body);
    }
  }
  function facade(width, height, x, y, z, depth) {
    box(width, height, depth, x, y, z, soft);
    if (style === 'classic') {
      const rail = Math.min(width, height) * 0.08;
      for (const sx of [-1, 1])
        box(rail, height, depth * 0.35, x + sx * (width - rail) / 2, y, z + depth * 0.675, body);
      for (const sy of [-1, 1])
        box(width - 2 * rail, rail, depth * 0.35, x, y + sy * (height - rail) / 2, z + depth * 0.675, body);
    } else if (style === 'loft') {
      box(width * 0.92, height * 0.025, depth * 0.35, x, y - height * 0.43, z + depth * 0.675, trim);
    }
  }
  // Plan symbols are stacked at distinct elevations, independent of furniture height.
  function panel(width, depth, x, z, level = 0) {
    box(width, 0.008, depth, x, 0.04 + level * 0.012, z, 0xffffff);
    outline(x - width / 2, z - depth / 2, x + width / 2, z + depth / 2, 0.046 + level * 0.012);
  }
  const planLines = [];
  function segment(x1, z1, x2, z2, y) {
    planLines.push(x1, y, z1, x2, y, z2);
  }
  function outline(x1, z1, x2, z2, y) {
    segment(x1, z1, x2, z1, y);
    segment(x2, z1, x2, z2, y);
    segment(x2, z2, x1, z2, y);
    segment(x1, z2, x1, z1, y);
  }

  if (plan) {
    if (['table', 'coffeeTable'].includes(item.type) && item.round) {
      cylinder(w / 2, d / 2, 0.008, 0, 0.04, 0, body);
      for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI) / 16,
          b = ((i + 1) * Math.PI) / 16;
        segment(
          (Math.cos(a) * w) / 2,
          (Math.sin(a) * d) / 2,
          (Math.cos(b) * w) / 2,
          (Math.sin(b) * d) / 2,
          0.046,
        );
      }
    } else panel(w, d, 0, 0);
    if (item.type === 'sofa') {
      panel(w * 0.76, d * 0.62, 0, d * 0.08, 1);
      panel(w * 0.1, d * 0.88, -w * 0.44, 0, 1);
      panel(w * 0.1, d * 0.88, w * 0.44, 0, 1);
      for (let i = 1; i < count; i++)
        segment(
          -w * 0.38 + (w * 0.76 * i) / count,
          -d * 0.23,
          -w * 0.38 + (w * 0.76 * i) / count,
          d * 0.39,
          0.07,
        );
      if (item.ottoman) panel(w * 0.36, d * 0.7, w * 0.32, d * 0.8, 1);
    } else if (item.type === 'bed') {
      panel(w * 0.94, d * 0.88, 0, d * 0.03, 1);
      for (let i = 0; i < count; i++)
        panel((w * 0.84) / count, d * 0.18, -w * 0.46 + (w * 0.92 * (i + 0.5)) / count, -d * 0.3, 2);
      segment(-w * 0.47, -d * 0.08, w * 0.47, -d * 0.08, 0.07);
    } else if (['cabinet', 'dresser', 'kitchen'].includes(item.type)) {
      for (let i = 1; i < count; i++)
        segment(-w / 2 + (w * i) / count, -d / 2, -w / 2 + (w * i) / count, d / 2, 0.05);
      if (item.type === 'kitchen')
        for (let i = 0; i < count; i++) {
          const x = -w / 2 + (w * (i + 0.5)) / count,
            role = kitchenRole(item, i);
          if (role === 'sink' || role === 'hob') {
            outline(x - (w / count) * 0.35, -d * 0.3, x + (w / count) * 0.35, d * 0.3, 0.052);
            if (role === 'hob')
              for (const sx of [-1, 1])
                for (const sz of [-1, 1])
                  outline(
                    x + ((sx * w) / count) * 0.17 - (w / count) * 0.07,
                    sz * d * 0.14 - d * 0.06,
                    x + ((sx * w) / count) * 0.17 + (w / count) * 0.07,
                    sz * d * 0.14 + d * 0.06,
                    0.054,
                  );
          }
        }
    } else if (item.type === 'table' && !item.round) {
      const inset = Math.min(w, d) * 0.08;
      outline(-w / 2 + inset, -d / 2 + inset, w / 2 - inset, d / 2 - inset, 0.05);
    } else if (['chair', 'armchair'].includes(item.type)) {
      panel(w * 0.8, d * 0.7, 0, d * 0.08, 1);
      panel(w, d * 0.14, 0, -d * 0.43, 1);
    } else if (['bath', 'basin', 'shower'].includes(item.type)) {
      panel(w * 0.78, d * 0.76, 0, 0, 1);
    } else if (item.type === 'toilet') {
      panel(w * 0.7, d * 0.55, 0, d * 0.14, 1);
      panel(w * 0.85, d * 0.2, 0, -d * 0.38, 1);
    } else if (item.type === 'washer') {
      panel(w * 0.55, d * 0.55, 0, 0, 1);
    } else if (item.type === 'plant') {
      panel(w * 0.45, d * 0.45, 0, 0, 1);
    }
  } else if (item.type === 'sofa') {
    box(w, h * 0.26, d, 0, h * 0.22, 0, body, style !== 'loft');
    box(w, h * 0.52, d * 0.18, 0, h * 0.68, -d * 0.41, body, true);
    for (const side of [-1, 1]) {
      box(w * 0.12, h * 0.38, d, side * w * 0.44, h * 0.47, 0, body, true);
      for (const end of [-1, 1])
        leg(w * 0.07, h * 0.1, d * 0.09, side * w * 0.39, end * d * 0.39);
    }
    if (style === 'classic') box(w * 0.76, h * 0.035, d * 0.025, 0, h * 0.3, d * 0.49, trim);
    if (style === 'loft') box(w * 0.8, h * 0.035, d * 0.03, 0, h * 0.13, d * 0.48, trim);
    for (let i = 0; i < count; i++) {
      const x = -w * 0.38 + (w * 0.76 * (i + 0.5)) / count;
      box((w * 0.74) / count, h * 0.14, d * 0.68, x, h * 0.42, d * 0.07, soft, true);
      box((w * 0.73) / count, h * 0.31, d * 0.12, x, h * 0.67, -d * 0.29, soft, true);
    }
    if (item.ottoman) box(w * 0.36, h * 0.28, d * 0.7, w * 0.32, h * 0.23, d * 0.8, soft, true);
  } else if (item.type === 'bed') {
    box(w, h * 0.27, d, 0, h * 0.16, 0, body, true);
    box(w * 0.94, h * 0.22, d * 0.89, 0, h * 0.39, d * 0.03, soft, true);
    box(w, h * 0.72, d * 0.09, 0, h * 0.64, -d * 0.455, body, true);
    if (style === 'classic') {
      for (let i = 0; i < 3; i++)
        box(w * 0.28, h * 0.48, d * 0.025, (i - 1) * w * 0.3, h * 0.65, -d * 0.4, soft, true);
      box(w, h * 0.055, d * 0.1, 0, h * 0.97, -d * 0.45, trim);
    } else if (style === 'loft') {
      for (let i = 0; i < 3; i++)
        box(w * 0.92, h * 0.035, d * 0.02, 0, h * (0.4 + i * 0.2), -d * 0.4, trim);
    } else {
      for (let i = 0; i < 5; i++)
        box(w * 0.025, h * 0.48, d * 0.025, (i - 2) * w * 0.17, h * 0.65, -d * 0.4, soft);
    }
    for (let i = 0; i < count; i++)
      box(
        Math.min(0.69, (w * 0.84) / count),
        Math.min(0.1, h * 0.12),
        Math.min(0.4, d * 0.2),
        -w * 0.46 + (w * 0.92 * (i + 0.5)) / count,
        h * 0.54,
        -d * 0.29,
        0xf8f6f1,
        true,
      );
    box(w * 0.93, h * 0.035, d * 0.43, 0, h * 0.515, d * 0.25, body, true);
  } else if (['table', 'coffeeTable', 'desk'].includes(item.type)) {
    if (item.round && ['table', 'coffeeTable'].includes(item.type))
      cylinder(w / 2, d / 2, h * 0.09, 0, h * 0.955, 0, body);
    else box(w, h * 0.09, d, 0, h * 0.955, 0, body, true);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        leg(Math.min(0.1, w * 0.09), h * 0.91, Math.min(0.1, d * 0.09),
          sx * w * (item.round ? 0.29 : 0.41), sz * d * (item.round ? 0.29 : 0.4));
    if (style === 'loft')
      for (const sx of [-1, 1])
        box(w * 0.035, h * 0.035, d * 0.8, sx * w * 0.41, h * 0.08, 0, trim);
    if (style === 'classic' && !item.round)
      box(w * 0.9, h * 0.08, d * 0.85, 0, h * 0.87, 0, body);
    if (item.type === 'desk') {
      box(w * 0.28, h * 0.23, d * 0.75, w * 0.3, h * 0.8, 0, body);
      box(w * 0.12, h * 0.025, d * 0.025, w * 0.3, h * 0.8, d * 0.39, trim);
    }
  } else if (['chair', 'armchair', 'stool'].includes(item.type)) {
    const seat = item.type === 'stool' ? h * 0.94 : h * 0.48;
    box(w, h * 0.12, d * 0.9, 0, seat, 0, soft, true);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) leg(w * 0.1, seat, d * 0.1, sx * w * 0.4, sz * d * 0.35);
    if (item.type !== 'stool') box(w, h * 0.48, d * 0.12, 0, h * 0.76, -d * 0.4, body, true);
    if (item.type !== 'stool' && style === 'classic')
      box(w * 0.72, h * 0.32, d * 0.04, 0, h * 0.76, -d * 0.32, soft, true);
    if (item.type === 'chair' && style === 'loft')
      for (let i = 0; i < 2; i++) box(w * 0.8, h * 0.025, d * 0.03, 0, h * (0.66 + i * 0.19), -d * 0.32, trim);
    if (item.type === 'armchair')
      for (const sx of [-1, 1]) box(w * 0.13, h * 0.2, d * 0.8, sx * w * 0.43, h * 0.62, 0, body, true);
  } else if (['cabinet', 'dresser', 'nightstand', 'fridge', 'washer'].includes(item.type)) {
    const furnitureFront = ['cabinet', 'dresser', 'nightstand'].includes(item.type);
    // Leave real depth for the doors rather than burying them inside the carcass.
    box(w, h, furnitureFront ? d * 0.94 : d, 0, h / 2, furnitureFront ? -d * 0.03 : 0, body, !furnitureFront);
    const n = ['cabinet', 'dresser'].includes(item.type) ? count : 1;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / n;
      if (furnitureFront)
        facade((w * 0.96) / n, h * 0.94, x, h * 0.5, d * 0.46, d * 0.04);
      else box((w * 0.96) / n, h * 0.94, d * 0.025, x, h * 0.5, d * 0.505, soft);
      if (item.type !== 'washer')
        box((w * 0.08) / n, h * 0.035, d * (furnitureFront ? 0.02 : 0.035), x, h * 0.68,
          d * (furnitureFront ? 0.49 : 0.53), trim);
    }
    if (item.type === 'dresser' || item.type === 'nightstand' || item.type === 'fridge')
      for (let i = 1; i < (item.type === 'fridge' ? 2 : 3); i++)
        box(w * 0.94, h * 0.008, d * 0.005, 0, (h * i) / (item.type === 'fridge' ? 2 : 3),
          d * (item.type === 'fridge' ? 0.52 : 0.4825), trim);
    if (item.type === 'washer') {
      const g = new THREE.TorusGeometry(Math.min(w, h) * 0.27, Math.min(w, h) * 0.035, 8, 32);
      g.translate(0, h * 0.48, d * 0.53);
      addGeometry(g, trim);
      box(w * 0.7, h * 0.06, d * 0.02, 0, h * 0.88, d * 0.53, trim);
    }
  } else if (item.type === 'shelf') {
    for (const sx of [-1, 1]) box(w * 0.06, h, d, sx * w * 0.47, h / 2, 0, body);
    const rows = Math.max(1, Math.min(12, Math.round(h / 0.36)));
    const board = Math.min(0.035, h / (rows + 1));
    for (let i = 0; i <= rows; i++)
      box(w * 0.88, board, d, 0, board / 2 + ((h - board) * i) / rows, 0, body);
  } else if (item.type === 'kitchen') {
    const mw = w / count;
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + mw * (i + 0.5),
        role = kitchenRole(item, i);
      if (role === 'fridge') {
        box(mw * 0.98, h * 2, d, x, h, 0, soft);
        box(mw * 0.8, h * 0.012, d * 0.02, x, h * 0.7, d * 0.51, trim);
        box(mw * 0.04, h * 0.22, d * 0.035, x - mw * 0.3, h * 1.25, d * 0.52, trim);
        continue;
      }
      box(mw * 0.98, h * 0.9, d * 0.96, x, h * 0.45, 0, body);
      facade(mw * 0.93, h * 0.75, x, h * 0.49, d * 0.486, d * 0.012);
      box(mw * 0.97, h * 0.08, d, x, h * 0.96, 0, trim);
      if (role === 'drawers')
        for (let j = 1; j < 3; j++)
          box(mw * 0.9, h * 0.012, d * 0.01, x, h * (0.14 + j * 0.25), d * 0.497, trim);
      box(mw * 0.24, h * 0.025, d * 0.02, x, h * 0.76, d * 0.502, trim);
      if (role === 'oven') box(mw * 0.65, h * 0.4, d * 0.02, x, h * 0.45, d * 0.502, 0x30383b);
      if (role === 'sink') box(mw * 0.65, h * 0.02, d * 0.55, x, h * 1.005, 0, 0x9aa7a9);
      if (role === 'hob')
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            cylinder(mw * 0.11, d * 0.11, h * 0.012, x + sx * mw * 0.18, h * 1.01, sz * d * 0.2, 0x30383b);
      if (item.upper) {
        box(mw * 0.98, h * 0.7, d * 0.55, x, h * 1.85, -d * 0.225, body);
        facade(mw * 0.93, h * 0.65, x, h * 1.85, d * 0.055, d * 0.01);
      }
    }
  } else if (['bath', 'shower', 'basin', 'toilet'].includes(item.type)) {
    if (item.type === 'toilet') {
      box(w * 0.8, h * 0.35, d * 0.25, 0, h * 0.82, -d * 0.36, 0xe9eeee, true);
      cylinder(w * 0.36, d * 0.32, h * 0.5, 0, h * 0.25, d * 0.12, 0xe9eeee);
      cylinder(w * 0.27, d * 0.23, h * 0.025, 0, h * 0.51, d * 0.12, 0xb5c3c6);
    } else {
      const lip = item.type === 'shower' ? 0.12 : item.type === 'bath' ? h : h * 0.84;
      box(w, lip, d, 0, lip / 2, 0, 0xe9eeee, true);
      box(w * 0.78, 0.012, d * 0.69, 0, lip, 0, 0xb5c3c6, true);
      if (item.type === 'shower') {
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            box(0.024, h, 0.024, sx * (w / 2 - 0.015), h / 2, sz * (d / 2 - 0.015), trim);
        box(w, 0.032, d, 0, h - 0.016, 0, trim);
      }
      if (item.type === 'basin') box(0.035, h - lip, 0.035, 0, (h + lip) / 2, -d * 0.4, trim);
    }
  } else if (item.type === 'tv') {
    box(w, h * 0.3, d * 0.94, 0, h * 0.19, -d * 0.03, body);
    for (const sx of [-1, 1]) {
      facade(w * 0.46, h * 0.23, sx * w * 0.24, h * 0.19, d * 0.46, d * 0.04);
      box(w * 0.1, h * 0.015, d * 0.02, sx * w * 0.24, h * 0.25, d * 0.49, trim);
      for (const sz of [-1, 1]) leg(w * 0.04, h * 0.04, d * 0.09, sx * w * 0.42, sz * d * 0.38);
    }
    box(w * 0.48, h * 0.025, d * 0.45, 0, h * 0.3525, 0, trim);
    box(w * 0.06, h * 0.07, d * 0.08, 0, h * 0.4, 0, trim);
    box(w * 0.84, h * 0.56, d * 0.12, 0, h * 0.72, 0, 0x30383b);
    box(w * 0.79, h * 0.51, d * 0.01, 0, h * 0.72, d * 0.065, 0x52616a);
  } else if (item.type === 'plant') {
    cylinder(w * 0.24, d * 0.24, h * 0.3, 0, h * 0.15, 0, body);
    box(w * 0.035, h * 0.55, d * 0.035, 0, h * 0.52, 0, trim);
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4;
      const leaf = new THREE.SphereGeometry(1, 10, 6).scale(w * 0.14, h * 0.19, d * 0.09);
      leaf.rotateZ(0.78);
      leaf.rotateY(angle);
      leaf.translate(w * 0.21 * Math.cos(angle), h * (0.52 + i * 0.035), -d * 0.21 * Math.sin(angle));
      addGeometry(leaf, i % 2 ? 0x547654 : 0x839b72);
    }
  } else {
    box(w, h, d, 0, h / 2, 0, body);
  }

  for (const [color, geometries] of batches) {
    const geometry = mergeGeometries(geometries);
    geometries.forEach((g) => g.dispose());
    const material = cad
      ? new THREE.MeshBasicMaterial({
          color,
          polygonOffset: !plan,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        })
      : new THREE.MeshStandardMaterial({
          color: selected ? new THREE.Color(color).lerp(new THREE.Color(0x5b9fda), 0.35) : color,
          roughness: 0.82,
        });
    root.add(new THREE.Mesh(geometry, material));
  }
  if (edges.length) {
    const geometry = mergeGeometries(edges);
    edges.forEach((g) => g.dispose());
    root.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: lineColor })));
  }
  if (planLines.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(planLines, 3));
    root.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: lineColor })));
  }

  if (showZones) {
    const rects = [];
    const add = (x1, z1, x2, z2, label) => rects.push({ x1, z1, x2, z2, label });
    if (item.type === 'cabinet') add(-w / 2, d / 2, w / 2, d / 2 + 0.7, '70 см');
    if (item.type === 'toilet') add(-w / 2, d / 2, w / 2, d / 2 + 0.8, '80 см');
    if (item.type === 'kitchen') add(-w / 2, d / 2, w / 2, d / 2 + 1, '100 см');
    if (['dresser', 'nightstand', 'fridge', 'washer', 'basin', 'desk'].includes(item.type))
      add(-w / 2, d / 2, w / 2, d / 2 + 0.7, '70 см');
    if (item.type === 'table') {
      add(-w / 2 - 0.9, -d / 2 - 0.9, w / 2 + 0.9, -d / 2, '90 см');
      add(-w / 2 - 0.9, d / 2, w / 2 + 0.9, d / 2 + 0.9, '90 см');
      add(-w / 2 - 0.9, -d / 2, -w / 2, d / 2, '90 см');
      add(w / 2, -d / 2, w / 2 + 0.9, d / 2, '90 см');
    }
    if (item.type === 'bed') {
      add(-w / 2 - 0.6, -d / 2, -w / 2, d / 2, '60 см');
      add(w / 2, -d / 2, w / 2 + 0.6, d / 2, '60 см');
    }
    if (item.type === 'sofa') {
      if (item.ottoman) {
        add(-w / 2, d / 2, w * 0.14, d / 2 + 0.6, '60 см');
        add(w * 0.14, d * 1.15, w / 2, d * 1.15 + 0.6, '60 см');
      } else add(-w / 2, d / 2, w / 2, d / 2 + 0.6, '60 см');
    }
    const positions = [];
    const push = (x1, z1, x2, z2) => positions.push(x1, 0.018, z1, x2, 0.018, z2);
    for (const r of rects) {
      push(r.x1, r.z1, r.x2, r.z1);
      push(r.x2, r.z1, r.x2, r.z2);
      push(r.x2, r.z2, r.x1, r.z2);
      push(r.x1, r.z2, r.x1, r.z1);
      // Intersect diagonal hatch lines x - z = constant with the rectangle.
      for (let c = r.x1 - r.z2 + 0.18; c < r.x2 - r.z1; c += 0.18) {
        const za = Math.max(r.z1, r.x1 - c),
          zb = Math.min(r.z2, r.x2 - c);
        if (zb > za) push(c + za, za, c + zb, zb);
      }
      if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 80;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.fillRect(12, 8, 232, 64);
          ctx.fillStyle = '#286b98';
          ctx.font = 'bold 42px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(r.label, 128, 40);
          const texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          const label = new THREE.Mesh(
            new THREE.PlaneGeometry(0.74, 0.23),
            new THREE.MeshBasicMaterial({
              map: texture,
              transparent: true,
              depthWrite: false,
              side: THREE.DoubleSide,
            }),
          );
          label.rotation.set(-Math.PI / 2, -item.rotation, 0, 'YXZ');
          label.renderOrder = 3;
          label.position.set((r.x1 + r.x2) / 2, 0.022, (r.z1 + r.z2) / 2);
          label.userData.zone = true;
          root.add(label);
        }
      }
    }
    if (positions.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const lines = new THREE.LineSegments(
        geometry,
        new THREE.LineBasicMaterial({ color: 0x4b9dcc, transparent: true, opacity: 0.48, depthWrite: false }),
      );
      lines.userData.zone = true;
      root.add(lines);
    }
  }
  return root;
}
