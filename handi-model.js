import * as THREE from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';

const clayProfile = [
  [0, .035], [.49, .035], [.57, .06], [.65, .11], [.78, .17], [.97, .28],
  [1.15, .42], [1.27, .59], [1.32, .76], [1.32, .91], [1.26, 1.06], [1.15, 1.20],
  [1.06, 1.31], [1.04, 1.39], [1.07, 1.46], [1.13, 1.50], [1.19, 1.53],
  [1.21, 1.58], [1.19, 1.63], [1.14, 1.65], [1.09, 1.64], [1.05, 1.60],
  [1.01, 1.54], [.97, 1.45], [.96, 1.33], [1.03, 1.19], [1.12, 1.04],
  [1.17, .88], [1.16, .70], [1.08, .53], [.94, .40], [.70, .28], [.48, .24], [0, .24],
];

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeClayMaterial(random) {
  const size = 512;
  const surface = document.createElement('canvas');
  const relief = document.createElement('canvas');
  surface.width = surface.height = relief.width = relief.height = size;
  const surfaceContext = surface.getContext('2d');
  const reliefContext = relief.getContext('2d');
  const colorData = surfaceContext.createImageData(size, size);
  const bumpData = reliefContext.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const angle = x / size * Math.PI * 2;
      const clouds = Math.sin(angle * 5 + y * .032) * Math.cos(angle * 3 - y * .026);
      const mottling = Math.sin(angle * 21 - y * .17) * Math.sin(angle * 12 + y * .09);
      const throwingLines = Math.sin(y * .51 + .65 * Math.sin(angle * 3)) * 1.4
        + Math.sin(y * .15 + .25 * Math.cos(angle * 5)) * 2.1;
      const grain = random();
      const pore = grain < .018 ? -31 : grain < .055 ? 12 : 0;
      const variance = clouds * 14 + mottling * 6 + throwingLines + (grain - .5) * 21 + pore;
      const pixel = (y * size + x) * 4;
      colorData.data.set([150 + variance, 78 + variance * .73, 53 + variance * .5, 255], pixel);
      const bump = 128 + mottling * 10 + (grain - .5) * 55 + pore + throwingLines * 2;
      bumpData.data.set([bump, bump, bump, 255], pixel);
    }
  }

  surfaceContext.putImageData(colorData, 0, 0);
  reliefContext.putImageData(bumpData, 0, 0);
  const map = new THREE.CanvasTexture(surface);
  const bumpMap = new THREE.CanvasTexture(relief);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = bumpMap.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: .029, roughness: .96 });
}

function makePot(group, random) {
  const clay = makeClayMaterial(random);
  const profile = new THREE.SplineCurve(clayProfile.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(128);
  profile.forEach((point) => { point.x = Math.max(0, point.x); });
  const potGeometry = new THREE.LatheGeometry(profile, 112);
  const positions = potGeometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const y = positions.getY(i);
    const angle = Math.atan2(z, x);
    const wobble = 1 + .006 * Math.sin(angle * 3 + y * 1.6) + .004 * Math.sin(angle * 5 - y * 2);
    positions.setXYZ(i, x * wobble, y + Math.hypot(x, z) * .006 * Math.sin(angle * 4), z * wobble);
  }
  potGeometry.computeVertexNormals();
  group.add(new THREE.Mesh(potGeometry, clay));
}

const browned = new THREE.Color(0x482517);
const roast = new THREE.Color(0x793a1e);
const masala = new THREE.Color(0xb06638);
const charred = new THREE.Color(0x22130e);

function makeMeatMaterial() {
  const random = randomSequence(51);
  const surface = document.createElement('canvas');
  surface.width = surface.height = 128;
  const context = surface.getContext('2d');
  const texture = context.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const wrinkle = Math.sin(y * .7 + Math.cos(x * .28) * 2) * Math.cos(x * .21 - y * .41);
      const value = 154 + wrinkle * 43 + (random() - .5) * 65;
      texture.data.set([value, value, value, 255], (y * 128 + x) * 4);
    }
  }
  context.putImageData(texture, 0, 0);
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: .63,
    bumpMap: new THREE.CanvasTexture(surface),
    bumpScale: .019,
  });
}

function meatGeometry(random) {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 8, 8, 8);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const phase = random() * Math.PI * 2;
  const shade = random();
  const point = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);
    point.lerp(point.clone().normalize().multiplyScalar(.62), .64);
    const { x, y, z } = point;
    const large = Math.sin(x * 9 + y * 6 + phase) * Math.cos(z * 8 - x * 4);
    const small = Math.sin(x * 36 + z * 21) * Math.cos(y * 28 + x * 16 + phase);
    point.multiplyScalar(1 + .18 * large + .075 * small);
    positions.setXYZ(i, point.x + .10 * y, point.y + .11 * z, point.z);
    const toasted = .46 + large * .34 + small * .22 + (shade - .5) * .28;
    color.copy(browned).lerp(roast, THREE.MathUtils.clamp(toasted, 0, 1));
    color.lerp(masala, Math.max(0, small * .52 + large * .16 - .20));
    color.lerp(charred, Math.max(0, -large * .63 - y * .32 - .16));
    color.multiplyScalar(.70 + .34 * (y + .55));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function makeFood(group, random) {
  const meatMaterial = makeMeatMaterial();
  const chunks = Array.from({ length: 12 }, () => meatGeometry(random));
  const pieces = [];
  [[0, 1, 1.27, 1], [.31, 6, 1.25, 1], [.58, 11, 1.22, .95], [.79, 15, 1.15, .76], [.38, 7, 1.49, .77], [.11, 2, 1.58, .75]]
    .forEach(([radius, count, height, size], layer) => {
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count + layer * .8 + random() * .22;
        const piece = new THREE.Mesh(chunks[pieces.length % chunks.length], meatMaterial);
        const length = size * (.32 + random() * .18);
        piece.position.set(radius * Math.cos(angle), height + random() * .105, radius * Math.sin(angle));
        piece.rotation.set((random() - .5) * 1.4, angle + random() * 2, (random() - .5) * 1.4);
        piece.scale.set(length, size * (.22 + random() * .18), length * (.69 + random() * .46));
        pieces.push(piece);
        group.add(piece);
      }
    });

  const masalaFleck = new THREE.IcosahedronGeometry(1, 0);
  const flecks = new THREE.InstancedMesh(masalaFleck, new THREE.MeshStandardMaterial({ roughness: .87 }), 185);
  const transform = new THREE.Object3D();
  pieces.forEach((piece) => piece.updateMatrix());
  for (let i = 0; i < flecks.count; i++) {
    const piece = pieces[i % pieces.length];
    const angle = random() * Math.PI * 2;
    const height = random() * .38;
    transform.position.set(Math.cos(angle) * .53, height, Math.sin(angle) * .52).applyMatrix4(piece.matrix);
    transform.rotation.set(random() * 4, random() * 4, random() * 4);
    transform.scale.set(.015 + random() * .025, .009 + random() * .01, .012 + random() * .025);
    transform.updateMatrix();
    flecks.setMatrixAt(i, transform.matrix);
    flecks.setColorAt(i, browned.clone().lerp(masala, random() * .65));
  }
  group.add(flecks);
}

function addGarnish(group, random) {
  const ginger = new THREE.MeshStandardMaterial({ color: 0xe0b85e, roughness: .72 });
  for (let i = 0; i < 10; i++) {
    const angle = random() * Math.PI * 2;
    const x = (random() - .5) * 1.3;
    const z = (random() - .5) * .93;
    const length = .15 + random() * .22;
    const y = 1.76 - Math.hypot(x, z) * .30 + random() * .055;
    const dx = Math.cos(angle) * length;
    const dz = Math.sin(angle) * length;
    const strand = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y - .031, z),
      new THREE.Vector3(x + dx * .53, y + .019, z + dz * .46),
      new THREE.Vector3(x + dx, y - .026, z + dz),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(strand, 8, .010 + random() * .006, 5), ginger));
  }

  const leafOutline = new THREE.Shape();
  leafOutline.moveTo(0, 0);
  leafOutline.quadraticCurveTo(-.39, .06, -.49, .3);
  leafOutline.quadraticCurveTo(-.73, .46, -.55, .62);
  leafOutline.quadraticCurveTo(-.66, .84, -.29, .84);
  leafOutline.quadraticCurveTo(-.29, 1.13, 0, 1.02);
  leafOutline.quadraticCurveTo(.29, 1.13, .29, .84);
  leafOutline.quadraticCurveTo(.66, .84, .55, .62);
  leafOutline.quadraticCurveTo(.73, .46, .49, .3);
  leafOutline.quadraticCurveTo(.39, .06, 0, 0);
  const leafGeometry = new THREE.ShapeGeometry(leafOutline, 7);
  const vertices = leafGeometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    vertices.setZ(i, .14 * Math.sin(vertices.getY(i) * 3) - .36 * Math.abs(vertices.getX(i)));
  }
  leafGeometry.computeVertexNormals();
  const greens = [0x376527, 0x4a692b, 0x2e5e2a, 0x54742d].map((color) => (
    new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: .87 })
  ));
  const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x749047, roughness: .88 });
  const sprigs = [[-.31, 1.78, -.18], [.39, 1.67, -.32], [.36, 1.69, .29], [.09, 1.79, .025]];
  sprigs.forEach(([x, y, z], index) => {
    const sprig = new THREE.Group();
    sprig.position.set(x, y, z);
    sprig.rotation.y = random() * Math.PI * 2;
    for (let i = 0; i < 4; i++) {
      const angle = i * 1.1 - 1.65;
      const length = .10 + random() * .095;
      const dx = Math.sin(angle) * length;
      const dz = -Math.cos(angle) * length;
      const stem = new THREE.LineCurve3(new THREE.Vector3(0, -.012, .035), new THREE.Vector3(dx, .015, dz));
      sprig.add(new THREE.Mesh(new THREE.TubeGeometry(stem, 1, .005, 5), stemMaterial));
      const leaf = new THREE.Mesh(leafGeometry, greens[(index + i) % greens.length]);
      leaf.position.set(dx * .72, .011, dz * .72);
      leaf.rotation.set(-Math.PI / 2 + (random() - .5) * .48, -angle, 0, 'YXZ');
      leaf.scale.setScalar(.12 + random() * .10);
      sprig.add(leaf);
    }
    group.add(sprig);
  });
}

export function createHandi() {
  const random = randomSequence(1924);
  const parts = new THREE.Group();
  makePot(parts, random);
  makeFood(parts, random);
  addGarnish(parts, random);
  parts.updateMatrixWorld(true);

  const model = new THREE.Group();
  const batches = new Map();
  parts.traverse((part) => {
    if (part.isInstancedMesh) {
      model.add(part.clone());
    } else if (part.isMesh) {
      const batch = batches.get(part.material) ?? [];
      batch.push(part.geometry.clone().applyMatrix4(part.matrixWorld));
      batches.set(part.material, batch);
    }
  });
  for (const [material, batch] of batches) {
    model.add(new THREE.Mesh(mergeGeometries(batch), material));
  }
  return model;
}
