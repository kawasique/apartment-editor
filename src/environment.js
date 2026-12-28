import * as THREE from 'three';

// A fixed seed keeps the view stable when walk mode is entered again.
function randomGenerator() {
  let seed = 284731;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function facadeTexture(random, columns, floors, palette) {
  const canvas = document.createElement('canvas');
  const cellWidth = 16;
  const cellHeight = 20;
  canvas.width = columns * cellWidth;
  canvas.height = floors * cellHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = palette.frame;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let floor = 0; floor < floors; floor++) {
    for (let column = 0; column < columns; column++) {
      const x = column * cellWidth;
      const y = floor * cellHeight;
      const lit = random() < 0.08;
      const reflection = random();
      ctx.fillStyle = lit ? palette.lit :
        reflection < 0.28 ? palette.light : reflection < 0.7 ? palette.glass : palette.dark;
      ctx.fillRect(x + 2, y + 2, 12, 15);
      if (!lit && reflection > 0.8) {
        ctx.fillStyle = 'rgba(255, 202, 166, 0.22)';
        ctx.fillRect(x + 2, y + 2, 12, 4);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function buildCity() {
  const city = new THREE.Group();
  city.name = 'city-environment';
  const random = randomGenerator();

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(450, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {},
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDirection;
        void main() {
          float h = normalize(vDirection).y;
          vec3 horizon = vec3(0.91, 0.73, 0.65);
          vec3 zenith = vec3(0.42, 0.57, 0.73);
          vec3 below = vec3(0.73, 0.72, 0.73);
          vec3 color = mix(horizon, zenith, smoothstep(0.0, 0.8, h));
          color = mix(below, color, smoothstep(-0.3, 0.04, h));
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  sky.name = 'sky';
  sky.renderOrder = -1;
  city.add(sky);

  const palettes = [
    { frame: '#737c80', glass: '#617f8c', light: '#a2afb1', dark: '#465f70', lit: '#e7c29a' },
    { frame: '#777574', glass: '#778c92', light: '#b8b0a7', dark: '#526976', lit: '#efd0a5' },
    { frame: '#596a75', glass: '#668594', light: '#b2b6b3', dark: '#415b6b', lit: '#e8be93' },
    { frame: '#9b9188', glass: '#84969b', light: '#c9b3a4', dark: '#647985', lit: '#f2d0a3' },
  ];
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x777b7d, roughness: 0.9 });

  // Staggered concentric rings leave a clear area around the apartment while
  // placing façades in every direction. The street is roughly 35 floors down.
  const rings = [
    { radius: 76, count: 11 },
    { radius: 112, count: 16 },
    { radius: 175, count: 22 },
    { radius: 250, count: 28 },
    { radius: 320, count: 34 },
  ];
  for (const ring of rings) {
    const offset = random() * Math.PI * 2;
    for (let i = 0; i < ring.count; i++) {
      const angle = offset + (i + (random() - 0.5) * 0.3) * Math.PI * 2 / ring.count;
      const radius = ring.radius + (random() - 0.5) * 12;
      const width = 15 + random() * 18;
      const depth = 14 + random() * 17;
      const top = -58 + random() * 98 + (ring.radius > 100 ? random() * 72 : 0);
      const bottom = -122;
      const height = top - bottom;
      const columns = Math.max(4, Math.round(width / 3));
      const floors = Math.max(12, Math.round(height / 3.5));
      const texture = facadeTexture(random, columns, floors, palettes[Math.floor(random() * palettes.length)]);
      const facade = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.78,
        metalness: 0.08,
      });
      const building = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        [facade, facade, roofMaterial, roofMaterial, facade, facade],
      );
      building.position.set(Math.sin(angle) * radius, bottom + height / 2, Math.cos(angle) * radius);
      building.rotation.y = angle + (random() - 0.5) * 0.4;
      city.add(building);
    }
  }

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(360, 64),
    new THREE.MeshStandardMaterial({ color: 0x777d80, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -122.1;
  city.add(ground);

  return city;
}
