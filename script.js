const filters = document.querySelector('.menu-filters');
const menuGrid = document.querySelector('.menu-grid');
const menuStatus = document.querySelector('.menu-status');
const categories = menuGrid.querySelectorAll('[data-category]');

filters.hidden = false;
filters.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-filter]');
  if (!button || button.getAttribute('aria-pressed') === 'true') return;

  filters.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-pressed', 'true');

  const filter = button.dataset.filter;
  const showAll = filter === 'all';
  for (const category of categories) {
    category.hidden = !showAll && category.dataset.category !== filter;
  }
  menuGrid.classList.toggle('is-filtered', !showAll);
  menuStatus.textContent = showAll ? 'Showing the full menu.' : `Showing ${button.textContent}.`;
});

const figure = document.querySelector('.handi');
const stage = figure.querySelector('.handi-stage');
const canvas = figure.querySelector('.handi-canvas');
const photo = figure.querySelector('.handi-still');
const hint = figure.querySelector('.handi-hint');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const restTilt = .22;
const yawAtRest = -.17;
let THREE;

async function getModel() {
  if (figure.dataset.model) {
    try {
      const { GLTFLoader } = await import('./vendor/loaders/GLTFLoader.js');
      const { scene } = await new GLTFLoader().loadAsync(figure.dataset.model);
      const bounds = new THREE.Box3().setFromObject(scene);
      const size = bounds.getSize(new THREE.Vector3());
      const width = Math.max(size.x, size.z, size.y * 1.7);
      if (!Number.isFinite(width) || width <= 0) throw new Error('The GLB has no visible geometry.');

      const center = bounds.getCenter(new THREE.Vector3());
      const group = new THREE.Group();
      scene.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
      group.add(scene);
      group.scale.setScalar(3.06 / width);
      return group;
    } catch (error) {
      console.warn('Could not load the handi GLB. Using the built-in model.', error);
    }
  }

  return null;
}

function createPhotoMesh(image) {
  const width = 4;
  const height = width * image.naturalHeight / image.naturalWidth;
  const geometry = new THREE.PlaneGeometry(width, height, 40, 40);
  const vertices = geometry.attributes.position;

  // Shape the photo surface into a curved belly and a recessed opening so that
  // the clay and food move by different amounts when seen from the side.
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i) / (width * .4);
    const y = vertices.getY(i) / (height * .4);
    const belly = .64 * Math.exp(-((x / .8) ** 2 + ((y + .3) / .53) ** 2));
    const rim = .38 * Math.exp(-((x / .86) ** 2 + ((y - .37) / .21) ** 2));
    const opening = .16 * Math.exp(-((x / .56) ** 2 + ((y - .46) / .28) ** 2));
    vertices.setZ(i, belly + rim - opening - .2);
  }

  const textureSource = document.createElement('canvas');
  textureSource.width = image.naturalWidth;
  textureSource.height = image.naturalHeight;
  textureSource.getContext('2d').drawImage(image, 0, 0);
  const map = new THREE.CanvasTexture(textureSource);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map,
    toneMapped: false,
    transparent: true,
    alphaTest: .01,
    side: THREE.DoubleSide,
  }));
}

function addLighting(scene) {
  scene.add(new THREE.HemisphereLight(0xffefd9, 0x61877b, 1.24));
  const key = new THREE.DirectionalLight(0xffd1a2, 3.25);
  key.position.set(-3.6, 5.2, 4);
  const fill = new THREE.DirectionalLight(0xd5ebe1, .55);
  fill.position.set(4, 2.4, 3);
  const rim = new THREE.DirectionalLight(0xffe6bc, 1.75);
  rim.position.set(2.5, 4, -4);
  scene.add(key, fill, rim);
}

function frameModel(model, camera) {
  camera.updateMatrixWorld();
  model.updateWorldMatrix(true, true);
  const projected = new THREE.Vector3();
  const offset = new THREE.Vector2();
  const bounds = new THREE.Box2();
  model.traverse((part) => {
    // The instanced masala flecks sit within the bounds of the dish.
    if (!part.isMesh || part.isInstancedMesh) return;
    const position = part.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      projected.fromBufferAttribute(position, i)
        .applyMatrix4(part.matrixWorld)
        .applyMatrix4(camera.matrixWorldInverse);
      bounds.expandByPoint(offset.set(projected.x, projected.y));
    }
  });
  return {
    center: bounds.getCenter(new THREE.Vector2()),
    halfWidth: bounds.getSize(new THREE.Vector2()).x / (2 * .8),
  };
}

async function renderHandi() {
  const contextOptions = { alpha: true, antialias: true };
  const context = canvas.getContext('webgl2', contextOptions);
  if (!context) return;

  THREE = await import('three');
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...contextOptions });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 30);
  const turntable = new THREE.Group();
  let model = await getModel();
  let photoMesh = null;
  if (!model) {
    try {
      await photo.decode();
      photoMesh = createPhotoMesh(photo);
    } catch {
      const { createHandi } = await import('./handi-model.js');
      model = createHandi();
    }
  }
  if (context.isContextLost()) return;

  let framing;
  if (photoMesh) {
    camera.position.z = 7.5;
    turntable.add(photoMesh);
    scene.add(turntable);
    framing = { center: new THREE.Vector2(), halfWidth: 2 };
  } else {
    addLighting(scene);
    camera.position.set(0, 3.55, 7.5);
    camera.lookAt(0, .93, 0);
    const tilt = new THREE.Group();
    tilt.position.y = .84;
    tilt.rotation.x = restTilt;
    turntable.position.y = -.84;
    turntable.rotation.y = yawAtRest;
    turntable.add(model);
    tilt.add(turntable);
    scene.add(tilt);
    framing = frameModel(tilt, camera);
  }

  let frame = 0;
  let firstRender = true;
  let pointer = null;
  let lastX = 0;
  let yaw = photoMesh ? 0 : yawAtRest;
  let targetYaw = yaw;

  function scheduleFrame() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw() {
    frame = 0;
    const distance = targetYaw - yaw;
    yaw = Math.abs(distance) < .002 || motion.matches ? targetYaw : yaw + distance * .24;
    turntable.rotation.y = yaw;
    figure.style.setProperty('--handi-shift', `${Math.sin(yaw) * 14}%`);
    renderer.render(scene, camera);
    figure.classList.toggle('is-turned', !photoMesh || yaw !== 0);
    if (firstRender) {
      figure.classList.add('is-rendered');
      hint.hidden = false;
      canvas.tabIndex = 0;
      firstRender = false;
    }
    if (yaw !== targetYaw) scheduleFrame();
  }

  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    const { center, halfWidth } = framing;
    const halfHeight = halfWidth * height / width;
    camera.left = center.x - halfWidth;
    camera.right = center.x + halfWidth;
    camera.top = center.y + halfHeight;
    camera.bottom = center.y - halfHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    scheduleFrame();
  }

  function turn(amount) {
    targetYaw += amount;
    if (photoMesh) targetYaw = THREE.MathUtils.clamp(targetYaw, -.28, .28);
    scheduleFrame();
  }

  function stopDrag(event) {
    if (event.pointerId === pointer) pointer = null;
  }

  const observer = new ResizeObserver(resize);
  const controller = new AbortController();
  const { signal } = controller;
  canvas.addEventListener('pointerdown', (event) => {
    if (pointer !== null || event.button !== 0) return;
    pointer = event.pointerId;
    lastX = event.clientX;
    canvas.setPointerCapture(pointer);
  }, { signal });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    turn((event.clientX - lastX) * .007);
    lastX = event.clientX;
  }, { signal });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, stopDrag, { signal });
  }
  canvas.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') {
      targetYaw = photoMesh ? 0 : yawAtRest;
      scheduleFrame();
    } else {
      turn(event.key === 'ArrowRight' ? .12 : -.12);
    }
  }, { signal });
  motion.addEventListener('change', scheduleFrame, { signal });
  canvas.addEventListener('webglcontextlost', () => {
    controller.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
    figure.classList.remove('is-rendered', 'is-turned');
    figure.style.removeProperty('--handi-shift');
    canvas.tabIndex = -1;
    hint.hidden = true;
  }, { once: true });

  observer.observe(stage);
  resize();
}

renderHandi().catch((error) => {
  console.warn('The handi scene could not start. Showing the still image.', error);
});
