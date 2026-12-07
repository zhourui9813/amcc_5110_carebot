// Substantially expanded for Final Project (CareBot v3 — Interactive Care Game).
// Connects 3 maps, 4 camera modes, dynamic ambience lighting, 3D mouse raycasting,
// Cat Laser Pointer, Liquid Spill & Mop controls, [Tab] 7-DOF Arm Puppet Mode,
// WASD/keyboard teleoperation, Three.js simulation, and p5.js effects.
async function startCareBot() {
  if (!window.p5) throw new Error('The p5.js library could not load.');
  const T = await import('https://esm.sh/three@0.170.0');
  const { OrbitControls } = await import('https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js');
  const $ = (id) => document.getElementById(id);

  const viewport = $('viewport');
  const effectsHost = $('effects');
  const scene = new T.Scene();
  scene.background = new T.Color(0xdde6e0);

  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  viewport.appendChild(renderer.domElement);
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute(
    'aria-label',
    '3D interactive care game. Use WASD to drive, E to grasp/offer, Tab for Arm Puppet & High-Five, Q to mop spills, Right-Click or X for Cat Laser, F to pet cat.'
  );

  const camera = new T.PerspectiveCamera(40, 1, 0.05, 65);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false; // Reserve Right-Click for Cat Laser Pointer!
  controls.minDistance = 1.8;
  controls.maxDistance = 21;
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = 1.48;
  controls.minAzimuthAngle = -1.65;
  controls.maxAzimuthAngle = 1.65;

  // =========================================================================
  // 1. SCENE LIGHTING & DYNAMIC AMBIENCE
  // =========================================================================
  const hemiLight = new T.HemisphereLight(0xf4f8ee, 0xb5a98b, 2.08);
  scene.add(hemiLight);

  const daylight = new T.DirectionalLight(0xffeac9, 2.25);
  daylight.position.set(-4.8, 8.2, 5.4);
  daylight.castShadow = true;
  daylight.shadow.mapSize.set(2048, 2048);
  daylight.shadow.camera.left = -6.8;
  daylight.shadow.camera.right = 6.8;
  daylight.shadow.camera.top = 5.8;
  daylight.shadow.camera.bottom = -5.8;
  daylight.shadow.camera.near = 0.5;
  daylight.shadow.camera.far = 24;
  daylight.shadow.normalBias = 0.025;
  daylight.shadow.bias = -0.0004;
  scene.add(daylight);

  const fillLight = new T.DirectionalLight(0xd7edff, 0.72);
  fillLight.position.set(6.5, 4.2, 2.0);
  scene.add(fillLight);

  const careLight = new T.PointLight(0xffbb6c, 0, 4.2, 1.8);
  scene.add(careLight);

  const initialMap = new URLSearchParams(location.search).get('map') || 'home';
  let room = CareBot.createRoom(T, scene, initialMap);

  function applySceneAmbience(mode) {
    room.setAmbience(mode);
    const sky = room.skyPalette || { day: 0xdde6e0, sunset: 0xe5d3c5, night: 0x23313b };
    if (mode === 'day') {
      scene.background.setHex(sky.day);
      hemiLight.color.setHex(0xf4f8ee);
      hemiLight.groundColor.setHex(0xb5a98b);
      hemiLight.intensity = 2.08;
      daylight.color.setHex(0xffeac9);
      daylight.intensity = 2.25;
      fillLight.color.setHex(0xd7edff);
      fillLight.intensity = 0.72;
    } else if (mode === 'sunset') {
      scene.background.setHex(sky.sunset);
      hemiLight.color.setHex(0xffe2c4);
      hemiLight.groundColor.setHex(0x9d7f6c);
      hemiLight.intensity = 1.62;
      daylight.color.setHex(0xffab6b);
      daylight.intensity = 2.05;
      fillLight.color.setHex(0xc9d2f2);
      fillLight.intensity = 0.52;
    } else {
      scene.background.setHex(sky.night);
      hemiLight.color.setHex(0x8da9c4);
      hemiLight.groundColor.setHex(0x463d37);
      hemiLight.intensity = 0.88;
      daylight.color.setHex(0x9db8e8);
      daylight.intensity = 0.68;
      fillLight.color.setHex(0xffcb8c);
      fillLight.intensity = 0.38;
    }
    updateSuiteBadge();
  }

  // =========================================================================
  // 2. ROBOT LOADING
  // =========================================================================
  let robot;
  let fallbackReason = '';
  if (new URLSearchParams(location.search).get('model') === 'fallback') {
    fallbackReason = 'Procedural mode selected for this session.';
  } else {
    try {
      robot = await CareBot.loadS1(T);
    } catch (error) {
      fallbackReason = 'Astribot S1 assets could not load: ' + error.message;
      console.warn(fallbackReason);
    }
  }
  robot ??= CareBot.createFallbackRobot(T);
  scene.add(robot.root);

  const modelEl = $('model');
  modelEl.textContent = robot.mode;
  if (fallbackReason) modelEl.title = fallbackReason;

  // =========================================================================
  // 3. FOUR CAMERA MODES
  // =========================================================================
  let cameraMode = 'overview';
  const camButtons = Array.from(document.querySelectorAll('[data-cam]'));
  const desiredCamPos = new T.Vector3();
  const desiredCamTarget = new T.Vector3();
  let task;

  function syncControlsEnabled() {
    controls.enabled = cameraMode !== 'pov' && !task?.puppetMode;
  }

  function setCameraMode(mode, instant = false) {
    cameraMode = mode;
    camButtons.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.cam === mode));
    syncControlsEnabled();

    const prevDamp = controls.enableDamping;
    if (instant) controls.enableDamping = false;

    if (mode === 'overview') {
      const narrow = camera.aspect < 1.3;
      controls.target.set(0.10, 0.72, -0.25);
      camera.position.set(5.15, 4.35, 8.35);
      if (narrow) {
        camera.position.sub(controls.target).multiplyScalar(1.18 / Math.max(0.68, camera.aspect)).add(controls.target);
      }
      controls.update();
    } else if (mode === 'lounge') {
      controls.target.set(2.48, 0.92, -0.45);
      camera.position.set(0.75, 1.88, 2.25);
      controls.update();
    } else if (mode === 'follow') {
      const rx = robot.root.position.x;
      const rz = robot.root.position.z;
      const ryaw = robot.root.rotation.y;
      controls.target.set(rx, 0.92, rz);
      if (instant) {
        camera.position.set(rx - Math.sin(ryaw) * 3.1 + 1.2, 2.45, rz - Math.cos(ryaw) * 3.1 + 1.8);
      }
      controls.update();
    }

    if (instant) controls.enableDamping = prevDamp;
  }

  function resetCamera() {
    setCameraMode('overview', true);
  }

  function updateDynamicCamera(dt) {
    if (cameraMode === 'follow') {
      const rx = robot.root.position.x;
      const rz = robot.root.position.z;
      const ryaw = robot.root.rotation.y;
      desiredCamTarget.set(rx, 0.92, rz);
      controls.target.lerp(desiredCamTarget, Math.min(1, dt * 6.5));
      if (task.speed > 0.05) {
        desiredCamPos.set(
          rx - Math.sin(ryaw) * 3.35 + 0.85,
          2.35,
          rz - Math.cos(ryaw) * 3.35 + 1.35
        );
        camera.position.lerp(desiredCamPos, Math.min(1, dt * 2.8));
      }
      controls.update();
    } else if (cameraMode === 'pov') {
      const rx = robot.root.position.x;
      const rz = robot.root.position.z;
      const ryaw = robot.root.rotation.y;
      desiredCamPos.set(rx - Math.sin(ryaw) * 0.16, 1.54, rz - Math.cos(ryaw) * 0.16);
      desiredCamTarget.set(rx + Math.sin(ryaw) * 2.8, 0.94, rz + Math.cos(ryaw) * 2.8);
      camera.position.lerp(desiredCamPos, Math.min(1, dt * 10));
      camera.lookAt(desiredCamTarget);
    } else if (controls.enabled) {
      controls.update();
    }
  }

  // =========================================================================
  // 4. UI BINDINGS, MAP TABS, CARE CARDS & GAMEPLAY TOOLBAR
  // =========================================================================
  const stateEl = $('state');
  const descEl = $('description');
  const progressEl = $('progress');
  const counterEl = $('counter');
  const startBtn = $('start');
  const startLabel = $('start-label');
  const resetBtn = $('reset');
  const cameraBtn = $('camera');
  const puppetBtn = $('puppet-toggle');
  const mopBtn = $('mop-toggle');
  const laserBtn = $('laser-toggle');
  const ambienceBtn = $('ambience');
  const radarBtn = $('radar-toggle');
  const interactBtn = $('interact-btn');
  const petBtn = $('pet-btn');
  const waveBtn = $('wave-btn');
  const dockBtn = $('dock-btn');
  const suiteTag = $('suite-tag');
  const careScoreEl = $('care-score');
  const careFillEl = $('care-fill');
  const zoneNoteEl = $('zone-indicator');
  const careItemsHost = $('care-items');

  const stepEls = CareBot.steps.map((step, i) => {
    const li = document.createElement('li');
    const number = document.createElement('span');
    number.textContent = String(i + 1).padStart(2, '0');
    li.append(number, document.createTextNode(step.title));
    $('steps').append(li);
    return li;
  });

  const careCardEls = new Map();
  function rebuildCareCards() {
    careItemsHost.innerHTML = '';
    careCardEls.clear();
    for (const item of room.itemsList) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'care-card';
      btn.innerHTML = `
        <span class="care-icon" aria-hidden="true">${item.icon}</span>
        <span class="care-meta">
          <strong>${item.title}</strong>
          <small data-status>${item.subtitle}</small>
        </span>
      `;
      btn.addEventListener('click', () => task?.selectItem(item.id));
      careItemsHost.append(btn);
      careCardEls.set(item.id, btn);
    }
  }
  rebuildCareCards();

  const mapTabsHost = $('map-tabs');
  const mapTabEls = new Map();
  if (mapTabsHost && CareBot.mapCatalog) {
    CareBot.mapCatalog.forEach((meta, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-tab' + (meta.id === room.mapId ? ' is-active' : '');
      btn.dataset.map = meta.id;
      btn.innerHTML = `
        <span class="map-tab-icon" aria-hidden="true">${meta.icon}</span>
        <span class="map-tab-text">
          <strong>${meta.label}</strong>
          <small>${meta.subtitle}</small>
        </span>
        <span class="map-tab-key">[${idx + 5}]</span>
      `;
      btn.addEventListener('click', () => switchMap(meta.id));
      mapTabsHost.append(btn);
      mapTabEls.set(meta.id, btn);
    });
  }

  let latestTaskInfo = null;
  function updateSuiteBadge() {
    const ambLabel = room.ambienceMode === 'day' ? 'DAYLIGHT' : room.ambienceMode === 'sunset' ? 'SUNSET GLOW' : 'NIGHT CARE';
    const baseTitle = room.mapTitle || 'SMART CARE SUITE';
    const zoneLabel = latestTaskInfo?.puppetMode
      ? 'PUPPET ARM MODE'
      : latestTaskInfo?.mopMode
        ? 'MOP SWEEPER ACTIVE'
        : latestTaskInfo?.inCareZone
          ? 'GENTLE CARE ZONE'
          : baseTitle;
    suiteTag.innerHTML = `<i></i> ${zoneLabel} · ${ambLabel}`;
    if (latestTaskInfo?.inCareZone || latestTaskInfo?.puppetMode) suiteTag.dataset.zone = 'care';
    else delete suiteTag.dataset.zone;
  }

  task = CareBot.createTask(T, scene, room, robot, (id, index, info) => {
    latestTaskInfo = info;
    syncControlsEnabled();
    puppetBtn?.classList.toggle('is-active', Boolean(info.puppetMode));
    mopBtn?.classList.toggle('is-active', Boolean(info.mopMode));

    const step = CareBot.steps[index];
    const finished = id === 'SUCCESS';
    const completed = Math.max(0, index);
    const itemName = info.activeItem?.title || 'Warm Water';

    stateEl.textContent = step?.title ?? (finished ? `${itemName} received.` : 'Ready to assist');
    stateEl.dataset.state = id;

    if (info.customHint) {
      descEl.textContent = info.customHint;
    } else if (info.nearby) {
      descEl.textContent = `${info.nearby.label} — or use Auto-assist.`;
    } else {
      descEl.textContent = step?.text ?? (finished
        ? `A thoughtful gesture warms the room (${info.deliveredCount}/${info.totalCount} needs fulfilled).`
        : 'Drive with WASD, tease the cat with Right-Click/X laser, Tab to puppet S1’s arm, or Auto-assist.');
    }

    counterEl.textContent = `${String(completed + (step ? 1 : 0)).padStart(2, '0')} / 06`;
    progressEl.value = completed;

    const busyManipulating = id === 'REACH' || id === 'GRASP' || id === 'LIFT' || id === 'DELIVER';
    startBtn.disabled = busyManipulating || (Boolean(step) && info.controlMode === 'auto');

    if (info.carriedItem && info.controlMode !== 'auto') {
      startLabel.textContent = `Auto-deliver ${info.carriedItem.title}`;
    } else if (finished && info.deliveredCount < info.totalCount) {
      startLabel.textContent = 'Assist next need';
    } else if (finished) {
      startLabel.textContent = 'Replay care sequence';
    } else {
      startLabel.textContent = `Auto-assist: ${info.selectedItem.title}`;
    }

    if (interactBtn) {
      interactBtn.disabled = busyManipulating;
      interactBtn.textContent = info.puppetMode
        ? 'Pinch'
        : info.nearby?.type === 'pickup'
          ? 'Grasp [E]'
          : info.nearby?.type === 'deliver'
            ? 'Offer [E]'
            : 'Act [E]';
    }
    if (petBtn) petBtn.disabled = busyManipulating;

    stepEls.forEach((li, i) => {
      li.toggleAttribute('data-complete', i < completed);
      if (i === index) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });

    for (const item of room.itemsList) {
      const card = careCardEls.get(item.id);
      if (!card) continue;
      const isSelected = info.selectedItem?.id === item.id;
      const isCarried = info.carriedItem?.id === item.id;
      card.classList.toggle('is-selected', isSelected && !item.delivered);
      card.classList.toggle('is-delivered', item.delivered);
      const statusSmall = card.querySelector('[data-status]');
      if (statusSmall) {
        statusSmall.textContent = item.delivered
          ? '✓ Delivered'
          : isCarried
            ? 'In hand…'
            : item.subtitle;
      }
    }

    const bonusTxt = info.careBonus > 0 ? ` · ♥ +${info.careBonus}` : '';
    careScoreEl.textContent = `${info.deliveredCount} / ${info.totalCount}${bonusTxt}`;
    careFillEl.style.width = `${(info.deliveredCount / info.totalCount) * 100}%`;

    if (info.puppetMode) {
      zoneNoteEl.textContent = '✋ Puppet Arm: Move mouse to aim hand · Scroll depth · Click to pinch / High-Five!';
    } else if (info.puddleCount > 0 && !info.mopMode) {
      zoneNoteEl.textContent = `💦 ${info.puddleCount} floor spill(s)! Press [Q] to mop them up`;
    } else if (info.mopMode) {
      zoneNoteEl.textContent = '🧹 Mop Mode ON: Drive over puddles to scrub them sparkling clean';
    } else if (info.inCareZone) {
      zoneNoteEl.textContent = 'Gentle Care Zone: speed automatically softened near recipient';
    } else {
      zoneNoteEl.textContent = 'Playful Controls: [X]/R-Click Cat Laser · [F] Pet Cat · [Tab] Puppet Arm';
    }
    updateSuiteBadge();
  });

  // =========================================================================
  // 5. P5.JS OVERLAY & MAP SWITCHING
  // =========================================================================
  let width = 0;
  let height = 0;
  let frame = null;
  const effects = CareBot.createCareEffects(
    effectsHost,
    () => frame,
    matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  function resize() {
    width = Math.max(1, viewport.clientWidth);
    height = Math.max(1, viewport.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    effects.resize(width, height);
  }
  resize();
  applySceneAmbience('day');
  resetCamera();
  new ResizeObserver(resize).observe(viewport);

  let laserSticky = false;
  let laserRightHeld = false;
  let laserWorldPoint = null;

  function switchMap(nextMapId) {
    if (!CareBot.mapBuilders[nextMapId] || nextMapId === room.mapId) return;
    const prevAmbience = room.ambienceMode || 'day';
    hoveredTarget = null;
    laserWorldPoint = null;
    if (task.carriedItem) {
      (room.rootGroup || scene).add(task.carriedItem.mesh);
    }
    const oldRoom = room;
    room = CareBot.createRoom(T, scene, nextMapId);
    rebuildCareCards();
    applySceneAmbience(prevAmbience);
    effects.reset();
    task.setRoom(room);
    oldRoom.dispose?.();
    mapTabEls.forEach((btn, id) => btn.classList.toggle('is-active', id === nextMapId));
    if (cameraMode === 'overview') resetCamera();
  }

  resetBtn.disabled = false;
  cameraBtn.disabled = false;
  interactBtn.disabled = false;
  if (petBtn) petBtn.disabled = false;
  waveBtn.disabled = false;
  dockBtn.disabled = false;

  startBtn.addEventListener('click', () => {
    effects.reset();
    task.start();
  });
  resetBtn.addEventListener('click', () => {
    laserSticky = false;
    laserBtn?.classList.remove('is-active');
    laserWorldPoint = null;
    task.reset();
    effects.reset();
  });
  cameraBtn.addEventListener('click', resetCamera);
  camButtons.forEach((btn) => btn.addEventListener('click', () => setCameraMode(btn.dataset.cam, false)));
  puppetBtn?.addEventListener('click', () => {
    task.togglePuppet();
    syncControlsEnabled();
  });
  mopBtn?.addEventListener('click', () => task.toggleMop());
  laserBtn?.addEventListener('click', () => {
    laserSticky = !laserSticky;
    laserBtn.classList.toggle('is-active', laserSticky);
    if (!laserSticky && !laserRightHeld) laserWorldPoint = null;
  });
  ambienceBtn.addEventListener('click', () => applySceneAmbience(room.cycleAmbience()));
  radarBtn.addEventListener('click', () => {
    const on = effects.toggleRadar();
    radarBtn.classList.toggle('is-active', on);
  });
  interactBtn.addEventListener('click', () => task.interact());
  petBtn?.addEventListener('click', () => task.petCat());
  waveBtn.addEventListener('click', () => task.triggerWave());
  dockBtn.addEventListener('click', () => task.returnToDock());

  // =========================================================================
  // 6. MOUSE RAYCASTING (Hover, Click, Cat Laser & 3D Arm Puppet Projection)
  // =========================================================================
  const raycaster = new T.Raycaster();
  const pointerNDC = new T.Vector2();
  const hoverWorldPos = new T.Vector3();
  const puppetPlane = new T.Plane();
  const puppetPlaneNormal = new T.Vector3();
  const puppetPlaneOrigin = new T.Vector3();
  const puppetHitPoint = new T.Vector3();

  let hoveredTarget = null;
  let downPos = null;

  function updatePointerNDC(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    pointerNDC.x = (sx / Math.max(1, rect.width)) * 2 - 1;
    pointerNDC.y = -(sy / Math.max(1, rect.height)) * 2 + 1;
    return { sx, sy };
  }

  function updateLaserFromCursor() {
    if (!laserSticky && !laserRightHeld) {
      laserWorldPoint = null;
      return;
    }
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObject(room.floorMesh, false);
    if (hits.length > 0) {
      laserWorldPoint = hits[0].point.clone();
      laserWorldPoint.y = 0.025;
    }
  }

  function updatePuppetTargetFromCursor() {
    if (!task.puppetMode) return;
    const rx = robot.root.position.x;
    const rz = robot.root.position.z;
    const ryaw = robot.root.rotation.y;
    const reachDist = 0.56 + task.puppetDepthOffset;
    puppetPlaneOrigin.set(
      rx + Math.sin(ryaw) * reachDist - Math.cos(ryaw) * 0.16,
      0.92,
      rz + Math.cos(ryaw) * reachDist + Math.sin(ryaw) * 0.16
    );
    camera.getWorldDirection(puppetPlaneNormal).negate();
    puppetPlane.setFromNormalAndCoplanarPoint(puppetPlaneNormal, puppetPlaneOrigin);
    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(puppetPlane, puppetHitPoint)) {
      task.updatePuppetPointer(puppetHitPoint);
    }
  }

  function findInteractableHit() {
    raycaster.setFromCamera(pointerNDC, camera);
    const meshes = room.interactables.map((entry) => entry.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const hitMesh = hits[0].object;
    return room.interactables.find((entry) => entry.mesh === hitMesh) || null;
  }

  function buildHoverInfo(entry) {
    if (!entry) return null;
    entry.anchor.getWorldPosition(hoverWorldPos);
    if (entry.type === 'item') {
      const item = room.items[entry.id];
      if (item.delivered) return null;
      hoverWorldPos.y += 0.08;
      return {
        type: 'item',
        id: item.id,
        worldPos: hoverWorldPos.clone(),
        label: task.carriedItem ? `${item.title} (Hands full)` : `Click / [E] Pick up ${item.title}`
      };
    }
    if (entry.type === 'cat') {
      hoverWorldPos.y += 0.12;
      return {
        type: 'cat',
        id: 'cat',
        worldPos: hoverWorldPos.clone(),
        label: '🐾 Click / [F] Pet Cat · R-Click/[X] Laser'
      };
    }
    if (entry.type === 'recipient') {
      hoverWorldPos.y += 0.16;
      return {
        type: 'recipient',
        id: 'recipient',
        worldPos: hoverWorldPos.clone(),
        label: task.carriedItem
          ? `Click / [E] Offer ${task.carriedItem.title}`
          : 'Click Wave · [Tab] High-Five!'
      };
    }
    if (entry.type === 'lamp') {
      return {
        type: 'lamp',
        id: 'lamp',
        worldPos: hoverWorldPos.clone(),
        label: `Click Toggle Warm Lamp (${room.lampOn ? 'On' : 'Off'})`
      };
    }
    if (entry.type === 'window') {
      return {
        type: 'window',
        id: 'window',
        worldPos: hoverWorldPos.clone(),
        label: 'Click / [L] Cycle Day · Sunset · Night'
      };
    }
    if (entry.type === 'dock') {
      hoverWorldPos.y += 0.12;
      return {
        type: 'dock',
        id: 'dock',
        worldPos: hoverWorldPos.clone(),
        label: 'Click / [K] Return to Charging Dock'
      };
    }
    return null;
  }

  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

  renderer.domElement.addEventListener('pointermove', (event) => {
    updatePointerNDC(event);
    updateLaserFromCursor();
    if (task.puppetMode) {
      updatePuppetTargetFromCursor();
      renderer.domElement.style.cursor = 'crosshair';
      return;
    }
    const entry = findInteractableHit();
    hoveredTarget = buildHoverInfo(entry);
    renderer.domElement.style.cursor = laserSticky || laserRightHeld ? 'crosshair' : hoveredTarget ? 'pointer' : 'grab';
  });

  renderer.domElement.addEventListener('pointerleave', () => {
    hoveredTarget = null;
    laserRightHeld = false;
    if (!laserSticky) laserWorldPoint = null;
    renderer.domElement.style.cursor = 'default';
  });

  renderer.domElement.addEventListener('pointerdown', (event) => {
    const { sx, sy } = updatePointerNDC(event);
    if (event.button === 2) {
      laserRightHeld = true;
      updateLaserFromCursor();
      return;
    }
    if (event.button !== 0) return;
    if (task.puppetMode) {
      updatePuppetTargetFromCursor();
      effects.pulse(sx, sy);
      task.triggerPuppetPinch();
      return;
    }
    downPos = { sx, sy };
  });

  window.addEventListener('pointerup', (event) => {
    if (event.button === 2) {
      laserRightHeld = false;
      if (!laserSticky) laserWorldPoint = null;
    }
  });

  renderer.domElement.addEventListener('pointerup', (event) => {
    if (event.button !== 0 || !downPos || task.puppetMode) return;
    const { sx, sy } = updatePointerNDC(event);
    const dragDist = Math.hypot(sx - downPos.sx, sy - downPos.sy);
    downPos = null;
    if (dragDist > 6) return;

    const entry = findInteractableHit();
    if (entry) {
      effects.pulse(sx, sy);
      if (entry.type === 'item') return task.clickCareItem(entry.id);
      if (entry.type === 'cat') return task.petCat();
      if (entry.type === 'recipient') return task.clickRecipient();
      if (entry.type === 'lamp') return room.toggleLamp();
      if (entry.type === 'window') return applySceneAmbience(room.cycleAmbience());
      if (entry.type === 'dock') return task.returnToDock();
    }

    raycaster.setFromCamera(pointerNDC, camera);
    const floorHits = raycaster.intersectObject(room.floorMesh, false);
    if (floorHits.length > 0) {
      effects.pulse(sx, sy);
      task.navigateToFloor(floorHits[0].point);
    }
  });

  renderer.domElement.addEventListener(
    'wheel',
    (event) => {
      if (!task.puppetMode) return;
      event.preventDefault();
      task.adjustPuppetDepth(-event.deltaY * 0.0005);
      updatePuppetTargetFromCursor();
    },
    { passive: false }
  );

  // =========================================================================
  // 7. KEYBOARD TELEOPERATION & GAMEPLAY SHORTCUTS
  // =========================================================================
  const driveCodes = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'ShiftLeft', 'ShiftRight'
  ]);

  window.addEventListener('keydown', (event) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.code === 'Tab') {
      event.preventDefault();
      task.togglePuppet();
      syncControlsEnabled();
      updatePuppetTargetFromCursor();
      return;
    }

    if (driveCodes.has(event.code)) {
      if (event.code.startsWith('Arrow')) event.preventDefault();
      task.setKey(event.code, true);
      return;
    }

    if (event.repeat) return;
    switch (event.code) {
      case 'KeyE':
        event.preventDefault();
        task.interact();
        break;
      case 'Space':
        if (document.activeElement === document.body || document.activeElement === renderer.domElement) {
          event.preventDefault();
          task.interact();
        }
        break;
      case 'KeyF':
        task.petCat();
        break;
      case 'KeyQ':
        task.toggleMop();
        break;
      case 'KeyX':
        laserSticky = !laserSticky;
        laserBtn?.classList.toggle('is-active', laserSticky);
        if (!laserSticky && !laserRightHeld) laserWorldPoint = null;
        else updateLaserFromCursor();
        break;
      case 'KeyG':
        task.triggerWave();
        break;
      case 'KeyK':
        task.returnToDock();
        break;
      case 'KeyL':
        applySceneAmbience(room.cycleAmbience());
        break;
      case 'KeyM': {
        const on = effects.toggleRadar();
        radarBtn.classList.toggle('is-active', on);
        break;
      }
      case 'Digit1':
        setCameraMode('overview', false);
        break;
      case 'Digit2':
        setCameraMode('follow', false);
        break;
      case 'Digit3':
        setCameraMode('lounge', false);
        break;
      case 'Digit4':
        setCameraMode('pov', false);
        break;
      case 'Digit5':
        switchMap('home');
        break;
      case 'Digit6':
        switchMap('clinic');
        break;
      case 'Digit7':
        switchMap('garden');
        break;
      case 'KeyC':
        resetCamera();
        break;
      case 'KeyR':
        laserSticky = false;
        laserBtn?.classList.remove('is-active');
        laserWorldPoint = null;
        task.reset();
        effects.reset();
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    if (driveCodes.has(event.code)) {
      task.setKey(event.code, false);
    }
  });

  window.addEventListener('blur', () => {
    laserRightHeld = false;
    task.clearKeys();
  });

  // =========================================================================
  // 8. MAIN SIMULATION & RENDERING LOOP
  // =========================================================================
  const cupWorld = new T.Vector3();
  const activeWorld = new T.Vector3();
  const recipientWorld = new T.Vector3();
  const robotWorld = new T.Vector3();
  const nearbyWorld = new T.Vector3();
  const projected = new T.Vector3();
  const view = new T.Vector3();

  function project(point) {
    view.copy(point).applyMatrix4(camera.matrixWorldInverse);
    if (view.z >= -0.05) return null;
    projected.copy(point).project(camera);
    if (Math.abs(projected.x) > 1.25 || Math.abs(projected.y) > 1.25) return null;
    return {
      x: (projected.x + 1) * width * 0.5,
      y: (1 - projected.y) * height * 0.5,
      scale: 6 / -view.z
    };
  }

  let previous = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.max(0, Math.min((now - previous) / 1000, 0.1));
    previous = now;

    if (task.puppetMode && task.speed > 0.02) {
      updatePuppetTargetFromCursor();
    }

    task.update(dt);
    robot.root.getWorldPosition(robotWorld);
    const catEvent = room.update(dt, robotWorld, task.deliveredCount, task.speed, laserWorldPoint);
    if (catEvent) task.notifyCatEvent(catEvent);
    updateDynamicCamera(dt);

    room.cup.getWorldPosition(cupWorld);
    const focusItem = task.carriedItem || task.activeItem || room.items.water;
    focusItem.mesh.getWorldPosition(activeWorld);
    room.recipient.getWorldPosition(recipientWorld);
    robotWorld.y = 0.45;

    careLight.position.copy(activeWorld);
    careLight.position.y += 0.24;
    careLight.intensity = task.glow * 2.8;

    let nearbyHud = null;
    const np = task.nearbyPrompt;
    if (np) {
      if (np.worldPos) {
        nearbyWorld.copy(np.worldPos);
        nearbyHud = { type: np.type, worldPos: nearbyWorld, label: np.label };
      } else if (np.target) {
        np.target.getWorldPosition(nearbyWorld);
        nearbyWorld.y += np.type === 'pickup' ? 0.12 : 0.22;
        nearbyHud = { type: np.type, worldPos: nearbyWorld, label: np.label };
      }
    }

    frame = {
      state: task.state,
      cup: cupWorld,
      activePos: activeWorld,
      activePalette: focusItem.warmPalette,
      carryingLiquid: Boolean(task.carriedItem && task.carriedItem.id === 'water'),
      slosh: task.slosh,
      mopMode: task.mopMode,
      puppetMode: task.puppetMode,
      puppetTarget: task.puppetTarget,
      highFiveReady: room.isHighFiveReady,
      highFivePos: room.highFivePos,
      laserPoint: laserWorldPoint,
      catPos: room.cat?.position || null,
      puddles: room.puddles,
      events: task.consumeEvents(),
      recipient: recipientWorld,
      robot: robotWorld,
      robotYaw: robot.root.rotation.y,
      mapTitle: room.mapTitle,
      kettleSteam: room.kettleSteamOrigin,
      pondMist: room.pondMistOrigin,
      speed: task.speed,
      inCareZone: task.inCareZone,
      isWaving: task.isWaving,
      clickBeacon: task.clickBeacon,
      pathPoints: task.pathPoints,
      hovered: hoveredTarget,
      nearbyPrompt: nearbyHud,
      obstacles: room.obstacles,
      itemsList: room.itemsList,
      project
    };

    renderer.render(scene, camera);
  });
}

function launchCareBot() {
  startCareBot().catch((error) => {
    console.error(error);
    document.getElementById('model').textContent = 'Scene unavailable';
    document.getElementById('state').textContent = 'The suite could not load';
    document.getElementById('description').textContent = 'Check your network connection and WebGL support, then reload.';
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', launchCareBot, { once: true });
} else {
  launchCareBot();
}
