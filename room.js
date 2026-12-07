window.CareBot = window.CareBot || {};

CareBot.mapCatalog = [
  { id: 'home', icon: '🏠', label: '01 Smart Home', badge: 'SMART CARE SUITE', subtitle: 'Everyday home living' },
  { id: 'clinic', icon: '🏥', label: '02 Recovery Ward', badge: 'RECOVERY WARD', subtitle: 'Clinical rehabilitation' },
  { id: 'garden', icon: '🌿', label: '03 Healing Garden', badge: 'HEALING COURTYARD', subtitle: 'Nature & sensory care' }
];

CareBot.mapBuilders = CareBot.mapBuilders || {};

// Shared procedural geometry, recipient rig, and lifecycle kit for all 3 CareBot maps.
CareBot.makeBuilderKit = function (T, scene) {
  const rootGroup = new T.Group();
  scene.add(rootGroup);

  const v = (x, y, z) => new T.Vector3(x, y, z);
  const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.82, ...extra });

  function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const object = new T.Mesh(geometry, material);
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }

  function box(parent, x, y, z, w, h, d, material) {
    return mesh(parent, new T.BoxGeometry(w, h, d), material, x, y, z);
  }

  function oval(parent, x, y, z, rx, ry, rz, material) {
    const object = mesh(parent, new T.SphereGeometry(1, 24, 16), material, x, y, z);
    object.scale.set(rx, ry, rz);
    return object;
  }

  function cylinder(parent, x, y, z, top, bottom, height, material, segs = 32) {
    return mesh(parent, new T.CylinderGeometry(top, bottom, height, segs), material, x, y, z);
  }

  function segment(parent, radius, material) {
    const bone = mesh(parent, new T.CapsuleGeometry(radius, 1, 6, 12), material, 0, 0, 0);
    return (from, to) => {
      const direction = to.clone().sub(from);
      bone.position.copy(from).add(to).multiplyScalar(0.5);
      bone.quaternion.setFromUnitVectors(v(0, 1, 0), direction.clone().normalize());
      bone.scale.y = Math.max(0.01, direction.length() / (1 + 2 * radius));
    };
  }

  function makeHitSphere(parent, radius = 0.17) {
    const hit = mesh(
      parent,
      new T.SphereGeometry(radius, 12, 10),
      mat(0xffffff, { transparent: true, opacity: 0 }),
      0,
      0,
      0
    );
    hit.castShadow = false;
    hit.receiveShadow = false;
    return hit;
  }

  function computePickBasePose(homePos, yaw) {
    const lx = -0.28;
    const lz = 0.59;
    return {
      x: homePos.x - (lx * Math.cos(yaw) + lz * Math.sin(yaw)),
      z: homePos.z - (-lx * Math.sin(yaw) + lz * Math.cos(yaw)),
      yaw
    };
  }

  // Reusable seated care recipient rig with armchair, side table, breathing, gaze, and wave
  function buildRecipientRig({
    seatX = 2.88,
    seatZ = -0.92,
    chairPrimary = mat(0x557d72, { roughness: 0.78 }),
    chairCushion = mat(0x8fa99b, { roughness: 0.84 }),
    legMat = mat(0x846249, { roughness: 0.72 }),
    shirtColor = 0xb97c54,
    pantsColor = 0x2f484b,
    sideTableMat = mat(0x846249, { roughness: 0.72 }),
    addObstacle
  }) {
    const shirtMat = mat(shirtColor, { roughness: 0.8 });
    const skinMat = mat(0xbc8060, { roughness: 0.76 });
    const hairMat = mat(0x362a28, { roughness: 0.85 });
    const pantsMat = mat(pantsColor, { roughness: 0.68 });
    const shoeMat = mat(0xfbf3df, { roughness: 0.75 });

    const dx = seatX - 1.52;
    const dz = seatZ - (-0.92);

    // Lounge Chair / Recliner
    box(rootGroup, seatX, 0.45, seatZ, 1.04, 0.23, 0.86, chairPrimary);
    box(rootGroup, seatX, 0.585, seatZ + 0.04, 0.82, 0.15, 0.72, chairCushion);
    box(rootGroup, seatX, 0.86, seatZ - 0.37, 1.04, 0.66, 0.20, chairPrimary).rotation.x = -0.12;
    for (const side of [-1, 1]) {
      box(rootGroup, seatX + side * 0.48, 0.67, seatZ + 0.03, 0.11, 0.25, 0.86, chairPrimary);
      for (const lz of [seatZ - 0.26, seatZ + 0.31]) {
        cylinder(rootGroup, seatX + side * 0.40, 0.184, lz, 0.036, 0.044, 0.368, legMat, 16);
      }
    }
    addObstacle(seatX, seatZ - 0.05, 0.76, 'Recipient Chair');

    // Side Table for received care items
    const recTableX = seatX + 0.92;
    const recTableZ = seatZ + 0.36;
    cylinder(rootGroup, recTableX, 0.58, recTableZ, 0.38, 0.38, 0.045, sideTableMat, 32);
    cylinder(rootGroup, recTableX, 0.29, recTableZ, 0.045, 0.06, 0.56, sideTableMat, 18);
    cylinder(rootGroup, recTableX, 0.02, recTableZ, 0.22, 0.24, 0.035, sideTableMat, 24);
    addObstacle(recTableX, recTableZ, 0.44, 'Side Table');

    const completedSlots = [
      v(recTableX - 0.12, 0.675, recTableZ - 0.10),
      v(recTableX + 0.13, 0.675, recTableZ - 0.09),
      v(recTableX - 0.11, 0.675, recTableZ + 0.13),
      v(recTableX + 0.12, 0.675, recTableZ + 0.12)
    ];

    // Seated Human Figure
    const torsoMesh = oval(rootGroup, seatX, 0.86, seatZ + 0.04, 0.236, 0.296, 0.153, shirtMat);
    cylinder(rootGroup, seatX, 1.12, seatZ + 0.06, 0.066, 0.082, 0.14, skinMat);
    const head = new T.Group();
    rootGroup.add(head);
    head.position.set(seatX, 1.27, seatZ + 0.06);
    oval(head, 0, 0.013, 0, 0.132, 0.168, 0.127, skinMat);
    oval(head, 0, 0.074, -0.04, 0.14, 0.128, 0.121, hairMat);
    oval(head, -0.056, 0.109, 0.016, 0.09, 0.080, 0.101, hairMat).rotation.z = -0.28;
    oval(head, 0, 0.009, 0.128, 0.021, 0.025, 0.019, skinMat);
    const eyes = [];
    for (const side of [-1, 1]) {
      const eye = oval(head, side * 0.048, 0.032, 0.115, 0.012, 0.014, 0.008, hairMat);
      eyes.push(eye);
      oval(head, side * 0.126, 0.005, 0, 0.020, 0.034, 0.021, skinMat);
      const legX = seatX + side * 0.132;
      const knee = v(legX, 0.56, seatZ + 0.45);
      const ankle = v(legX, 0.128, seatZ + 0.58);
      segment(rootGroup, 0.108, pantsMat)(v(legX, 0.61, seatZ + 0.04), knee);
      oval(rootGroup, knee.x, knee.y, knee.z, 0.105, 0.105, 0.1, pantsMat);
      segment(rootGroup, 0.082, pantsMat)(knee, ankle);
      oval(rootGroup, ankle.x, 0.083, ankle.z + 0.075, 0.088, 0.082, 0.151, shoeMat);
    }
    const smileMesh = mesh(head, new T.TorusGeometry(0.028, 0.0045, 6, 18, Math.PI), hairMat, 0, -0.032, 0.118);
    smileMesh.rotation.z = Math.PI;

    const relaxed = v(1.31 + dx, 0.715, -0.52 + dz);
    const delivery = v(1.045 + dx, 0.93, -0.22 + dz);
    const held = v(1.30 + dx, 0.84, -0.40 + dz);
    const highFivePos = v(1.08 + dx, 1.15, -0.26 + dz);
    const hand = oval(rootGroup, 0, 0, 0, 0.051, 0.043, 0.074, skinMat);
    const upper = segment(rootGroup, 0.066, shirtMat);
    const forearm = segment(rootGroup, 0.052, skinMat);

    const leftShoulder = v(1.73 + dx, 0.98, -0.84 + dz);
    const leftUpper = segment(rootGroup, 0.066, shirtMat);
    const leftForearm = segment(rootGroup, 0.052, skinMat);
    const leftHand = oval(rootGroup, 0, 0, 0, 0.046, 0.039, 0.073, skinMat);

    function poseLeftArm(waveAmt = 0, time = 0) {
      const restElbow = v(1.77 + dx, 0.72, -0.73 + dz);
      const restWrist = v(1.74 + dx, 0.69, -0.46 + dz);
      const waveElbow = v(1.82 + dx, 0.92, -0.66 + dz);
      const sway = Math.sin(time * 7.5) * 0.09 * waveAmt;
      const waveWrist = v(1.84 + dx + sway, 1.22, -0.52 + dz);
      const ePos = restElbow.lerp(waveElbow, waveAmt);
      const wPos = restWrist.lerp(waveWrist, waveAmt);
      leftUpper(leftShoulder, ePos);
      leftForearm(ePos, wPos);
      leftHand.position.copy(wPos);
    }
    poseLeftArm(0, 0);

    const recipientGrip = new T.Object3D();
    rootGroup.add(recipientGrip);

    const recipientHit = cylinder(
      rootGroup,
      seatX,
      0.85,
      seatZ + 0.05,
      0.52,
      0.52,
      1.45,
      mat(0xffffff, { transparent: true, opacity: 0 }),
      14
    );
    recipientHit.castShadow = false;
    recipientHit.receiveShadow = false;

    let currentReach = 0;
    let currentReceive = 0;
    let highFiveBlend = 0;
    let highFiveInvited = false;
    let greetingWave = 0;
    let headGazeYaw = -0.2;

    function applyRecipientArm() {
      const grip = relaxed.clone()
        .lerp(delivery, currentReach)
        .lerp(held, currentReceive)
        .lerp(highFivePos, highFiveBlend);
      const fingers = grip.clone().add(v(0.054 * (1 - highFiveBlend * 0.7), -0.014 + highFiveBlend * 0.03, -0.022));
      const elbow = v(1.25 + dx, 0.75, -0.73 + dz)
        .lerp(v(1.23 + dx, 0.82, -0.53 + dz), currentReach)
        .lerp(v(1.22 + dx, 0.78, -0.65 + dz), currentReceive)
        .lerp(v(1.24 + dx, 0.91, -0.52 + dz), highFiveBlend);
      upper(v(1.33 + dx, 0.98, -0.84 + dz), elbow);
      forearm(elbow, fingers);
      hand.position.copy(fingers);
      hand.rotation.x = -highFiveBlend * 1.15;
      recipientGrip.position.copy(grip);
      head.rotation.y = headGazeYaw - currentReach * 0.25 + currentReceive * 0.14 - highFiveBlend * 0.18;
      head.rotation.x = currentReceive * 0.11 - highFiveBlend * 0.08;
    }

    function poseRecipient(reach, receive) {
      currentReach = T.MathUtils.clamp(reach, 0, 1);
      currentReceive = T.MathUtils.clamp(receive, 0, 1);
      applyRecipientArm();
    }
    poseRecipient(0, 0);

    function updateRecipient(dt, simTime, robotWorldPos, careCount) {
      const breath = Math.sin(simTime * 1.9);
      torsoMesh.scale.set(0.236 + breath * 0.003, 0.296 + breath * 0.004, 0.153 + breath * 0.003);

      const blinkCycle = simTime % 4.3;
      const eyeScaleY = blinkCycle > 4.14 ? 0.002 : 0.014;
      for (const eye of eyes) eye.scale.y = eyeScaleY;

      const warmthScale = 1 + Math.min(4, careCount) * 0.08;
      smileMesh.scale.set(warmthScale, warmthScale, 1);

      const targetHF = highFiveInvited ? 1 : 0;
      if (Math.abs(highFiveBlend - targetHF) > 0.002) {
        highFiveBlend = T.MathUtils.lerp(highFiveBlend, targetHF, Math.min(1, dt * 7.5));
        applyRecipientArm();
      }

      if (robotWorldPos) {
        const rx = robotWorldPos.x - seatX;
        const rz = robotWorldPos.z - (seatZ + 0.06);
        const rawYaw = Math.atan2(rx, rz);
        const targetYaw = T.MathUtils.clamp(rawYaw, -0.78, 0.32);
        headGazeYaw = T.MathUtils.lerp(headGazeYaw, targetYaw, Math.min(1, dt * 3.2));
        head.rotation.y = headGazeYaw - currentReach * 0.22 + currentReceive * 0.12 - highFiveBlend * 0.18;
      }

      if (greetingWave > 0) {
        greetingWave = Math.max(0, greetingWave - dt * 0.45);
        const env = Math.sin(Math.min(1, greetingWave * 2.2) * Math.PI * 0.5);
        poseLeftArm(env, simTime);
      } else {
        poseLeftArm(0, simTime);
      }
    }

    const personApproachPose = {
      x: delivery.x - 0.255,
      z: delivery.z + 0.67,
      yaw: Math.PI
    };

    return {
      head,
      delivery,
      highFivePos,
      recipientGrip,
      recipientHit,
      completedSlots,
      personApproachPose,
      poseRecipient,
      updateRecipient,
      setHighFiveInvite(flag) { highFiveInvited = Boolean(flag); },
      get isHighFiveReady() { return highFiveBlend > 0.55; },
      triggerRecipientWave() { greetingWave = 1.15; }
    };
  }

  function dispose() {
    scene.remove(rootGroup);
    const geometries = new Set();
    const materials = new Set();
    rootGroup.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m));
        else materials.add(obj.material);
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }

  return {
    rootGroup,
    v,
    mat,
    mesh,
    box,
    oval,
    cylinder,
    segment,
    makeHitSphere,
    computePickBasePose,
    buildRecipientRig,
    dispose
  };
};

// ===========================================================================
// MAP 1: SMART HOME SUITE ('home' — Accessible Aging-in-Place Apartment)
// ===========================================================================
CareBot.mapBuilders.home = function (T, scene) {
  const kit = CareBot.makeBuilderKit(T, scene);
  const {
    rootGroup, v, mat, mesh, box, oval, cylinder, segment,
    makeHitSphere, computePickBasePose, buildRecipientRig, dispose
  } = kit;

  const floorMat = mat(0xd7c2a3, { roughness: 0.78 });
  const floorSeamMat = mat(0xc8b191, { roughness: 0.86 });
  const creamWall = mat(0xeae0c8, { roughness: 0.88 });
  const trimPale = mat(0xfbf3df, { roughness: 0.75 });
  const walnut = mat(0x846249, { roughness: 0.72 });
  const lightOak = mat(0xb89472, { roughness: 0.74 });
  const sage = mat(0x557d72, { roughness: 0.78 });
  const softSage = mat(0x8fa99b, { roughness: 0.84 });
  const slateDark = mat(0x2f484b, { roughness: 0.64 });
  const brushedSteel = mat(0xbec8c9, { roughness: 0.32, metalness: 0.65 });
  const shirtMat = mat(0xb97c54, { roughness: 0.8 });
  const blueAccent = mat(0x6998a4, { roughness: 0.58 });
  const leafDark = mat(0x4e7454, { roughness: 0.72 });
  const leafBright = mat(0x6a9168, { roughness: 0.74 });
  const coralRed = mat(0xc95b4b, { roughness: 0.45 });
  const amberGold = mat(0xdca055, { roughness: 0.5 });

  const roomW = 11.2;
  const roomD = 8.4;
  const bounds = { minX: -5.05, maxX: 5.05, minZ: -3.55, maxZ: 3.65 };
  const obstacles = [];
  const addObstacle = (x, z, r, label) => obstacles.push({ x, z, r, label });

  const floorMesh = box(rootGroup, 0, -0.095, 0, roomW, 0.19, roomD, floorMat);
  floorMesh.castShadow = false;
  for (let i = 1; i < 26; i++) {
    const px = -roomW / 2 + (i * roomW) / 26;
    box(rootGroup, px, 0.0005, 0, 0.007, 0.001, roomD - 0.04, floorSeamMat).castShadow = false;
  }
  box(rootGroup, 0, -0.08, roomD / 2 + 0.03, roomW + 0.12, 0.22, 0.06, walnut).castShadow = false;
  box(rootGroup, roomW / 2 + 0.03, -0.08, 0, 0.06, 0.22, roomD + 0.12, walnut).castShadow = false;

  // Cutaway walls & wooden slat partition
  box(rootGroup, 0, 1.48, -4.13, roomW, 2.96, 0.14, creamWall);
  box(rootGroup, 0, 0.08, -4.04, roomW - 0.04, 0.16, 0.04, trimPale);
  box(rootGroup, 0, 2.92, -4.04, roomW - 0.04, 0.08, 0.06, trimPale);
  box(rootGroup, -5.53, 1.48, -1.35, 0.14, 2.96, 5.65, creamWall);
  box(rootGroup, -5.53, 0.62, 2.82, 0.14, 1.24, 2.72, creamWall);
  box(rootGroup, -5.53, 1.26, 2.82, 0.18, 0.05, 2.74, walnut);
  box(rootGroup, -5.44, 0.08, -0.02, 0.04, 0.16, 8.2, trimPale);
  box(rootGroup, 5.53, 1.48, -2.55, 0.14, 2.96, 3.25, creamWall);
  box(rootGroup, 5.53, 0.55, -0.15, 0.14, 1.10, 1.55, creamWall);
  box(rootGroup, 5.53, 1.12, -0.15, 0.18, 0.05, 1.58, walnut);

  for (let i = 0; i < 5; i++) {
    box(rootGroup, -1.62, 1.42, -3.95 + i * 0.16, 0.045, 2.84, 0.07, lightOak);
  }

  // Panoramic windows & artwork
  const windowGlassMat = mat(0xb9d8d6, { emissive: 0x5c7f82, emissiveIntensity: 0.28, roughness: 0.25 });
  const sunMat = mat(0xfff4d2, { emissive: 0xffd584, emissiveIntensity: 0.85 });
  const cloudMat = mat(0xfaf8f2, { emissive: 0xdbe4e2, emissiveIntensity: 0.2 });

  function buildWindow(wx, wy, ww, wh) {
    const group = new T.Group();
    group.position.set(wx, wy, -4.045);
    rootGroup.add(group);
    box(group, 0, 0, 0, ww + 0.1, wh + 0.1, 0.035, walnut);
    const glassPane = box(group, 0, 0, 0.015, ww, wh, 0.022, windowGlassMat);
    box(group, 0, 0, 0.036, 0.036, wh, 0.032, trimPale);
    box(group, 0, 0.08, 0.036, ww, 0.034, 0.032, trimPale);
    box(group, 0, -wh / 2 - 0.04, 0.055, ww + 0.2, 0.05, 0.16, trimPale);
    for (let i = 0; i < 3; i++) {
      oval(group, -ww * 0.3 + i * ww * 0.3, -wh * 0.28 + (i % 2) * 0.07, 0.028 + i * 0.003, ww * 0.26, 0.18, 0.01, i % 2 ? blueAccent : softSage).castShadow = false;
    }
    return { group, glassPane };
  }
  const winWest = buildWindow(-2.65, 1.82, 1.55, 1.28);
  const winEast = buildWindow(2.35, 1.82, 2.25, 1.36);
  const celestialOrb = oval(winEast.group, -0.55, 0.36, 0.032, 0.15, 0.15, 0.01, sunMat);
  celestialOrb.castShadow = false;
  const clouds = [
    oval(winWest.group, -0.25, 0.32, 0.032, 0.22, 0.07, 0.009, cloudMat),
    oval(winEast.group, 0.42, 0.38, 0.032, 0.26, 0.08, 0.009, cloudMat)
  ];
  clouds.forEach((c) => { c.castShadow = false; });

  const art = new T.Group();
  art.position.set(5.44, 1.78, -2.15);
  art.rotation.y = -Math.PI / 2;
  rootGroup.add(art);
  box(art, 0, 0, 0, 0.72, 0.88, 0.045, walnut);
  box(art, 0, 0, 0.02, 0.64, 0.80, 0.02, trimPale);
  oval(art, -0.08, 0.12, 0.034, 0.13, 0.13, 0.008, shirtMat);
  oval(art, 0.09, -0.05, 0.036, 0.15, 0.10, 0.008, sage);
  oval(art, -0.07, -0.15, 0.038, 0.13, 0.06, 0.008, blueAccent);

  // Kitchenette & kettle
  box(rootGroup, -3.75, 0.41, -3.62, 3.15, 0.82, 0.76, creamWall);
  box(rootGroup, -3.75, 0.84, -3.61, 3.22, 0.05, 0.80, lightOak);
  for (let i = 0; i < 4; i++) {
    const cx = -4.88 + i * 0.75;
    box(rootGroup, cx, 0.40, -3.23, 0.68, 0.66, 0.02, trimPale);
    box(rootGroup, cx + 0.22, 0.54, -3.205, 0.025, 0.16, 0.025, brushedSteel);
  }
  box(rootGroup, -3.15, 0.855, -3.58, 0.68, 0.03, 0.46, brushedSteel);
  box(rootGroup, -3.15, 0.862, -3.58, 0.58, 0.025, 0.36, slateDark);
  cylinder(rootGroup, -3.15, 0.98, -3.76, 0.018, 0.022, 0.24, brushedSteel, 16);
  mesh(rootGroup, new T.TorusGeometry(0.085, 0.016, 10, 24, Math.PI), brushedSteel, -3.15, 1.09, -3.675).rotation.y = Math.PI / 2;

  const kettleX = -4.35, kettleZ = -3.52;
  cylinder(rootGroup, kettleX, 0.875, kettleZ, 0.11, 0.12, 0.022, slateDark, 24);
  cylinder(rootGroup, kettleX, 0.99, kettleZ, 0.085, 0.11, 0.21, trimPale, 24);
  cylinder(rootGroup, kettleX, 1.105, kettleZ, 0.075, 0.085, 0.02, brushedSteel, 24);
  box(rootGroup, kettleX - 0.10, 0.99, kettleZ, 0.025, 0.14, 0.03, slateDark);
  const kettleSteamOrigin = v(kettleX + 0.06, 1.14, kettleZ + 0.03);

  box(rootGroup, -4.45, 1.72, -3.86, 1.45, 0.045, 0.28, walnut);
  const underCabinetLight = new T.PointLight(0xffcf8b, 0.65, 2.8, 2);
  underCabinetLight.position.set(-4.35, 1.62, -3.65);
  rootGroup.add(underCabinetLight);
  cylinder(rootGroup, -4.82, 1.82, -3.84, 0.055, 0.055, 0.15, sage, 20);
  cylinder(rootGroup, -4.62, 1.80, -3.85, 0.048, 0.048, 0.12, shirtMat, 20);
  cylinder(rootGroup, -4.15, 1.81, -3.84, 0.052, 0.045, 0.13, blueAccent, 20);

  box(rootGroup, -5.05, 0.41, -2.15, 0.76, 0.82, 2.18, creamWall);
  box(rootGroup, -5.04, 0.84, -2.15, 0.80, 0.05, 2.22, lightOak);
  box(rootGroup, -3.55, 0.008, -2.55, 1.95, 0.014, 0.78, softSage).castShadow = false;

  addObstacle(-4.35, -3.60, 0.82, 'Kitchen Counter');
  addObstacle(-2.85, -3.60, 0.82, 'Kitchen Sink');
  addObstacle(-5.05, -2.15, 0.78, 'Side Counter');
  addObstacle(-5.05, -1.25, 0.68, 'Counter Corner');

  const hydroX = -2.25, hydroZ = -1.18;
  cylinder(rootGroup, hydroX, 0.72, hydroZ, 0.54, 0.54, 0.062, walnut, 36);
  for (let i = 0; i < 3; i++) {
    const a = (Math.PI * 2 * i) / 3;
    cylinder(rootGroup, hydroX + Math.cos(a) * 0.35, 0.35, hydroZ + Math.sin(a) * 0.35, 0.035, 0.048, 0.70, walnut, 18);
  }
  const tableGrip = v(-1.92, 0.832, -0.88);
  cylinder(rootGroup, tableGrip.x, 0.756, tableGrip.z, 0.105, 0.105, 0.012, trimPale, 28);
  box(rootGroup, hydroX - 0.22, 0.762, hydroZ - 0.10, 0.20, 0.015, 0.16, softSage).rotation.y = -0.35;
  addObstacle(hydroX, hydroZ, 0.47, 'Hydration Table');

  // Health & Wellness Station
  const wellX = 0.05, wellZ = -3.48;
  box(rootGroup, wellX, 0.38, wellZ, 1.72, 0.76, 0.58, trimPale);
  box(rootGroup, wellX, 0.775, wellZ, 1.78, 0.042, 0.62, walnut);
  box(rootGroup, wellX, 0.40, wellZ + 0.296, 0.16, 0.052, 0.012, sage);
  box(rootGroup, wellX, 0.40, wellZ + 0.296, 0.052, 0.16, 0.012, sage);
  const medHome = v(0.05, 0.832, -3.24);
  box(rootGroup, medHome.x, 0.80, medHome.z, 0.32, 0.012, 0.22, softSage);
  cylinder(rootGroup, wellX - 0.55, 0.87, wellZ - 0.05, 0.055, 0.075, 0.15, trimPale, 20);
  cylinder(rootGroup, wellX + 0.58, 0.85, wellZ - 0.08, 0.042, 0.042, 0.11, amberGold, 18);

  const vitalsScreenMat = mat(0x22383a, { emissive: 0x285652, emissiveIntensity: 0.55, roughness: 0.3 });
  box(rootGroup, wellX, 1.68, -4.04, 0.92, 0.56, 0.035, slateDark);
  box(rootGroup, wellX, 1.68, -4.018, 0.84, 0.48, 0.015, vitalsScreenMat);
  oval(rootGroup, wellX - 0.24, 1.72, -4.005, 0.065, 0.065, 0.006, mat(0x7be0c3, { emissive: 0x52c7a6, emissiveIntensity: 0.7 })).castShadow = false;
  box(rootGroup, wellX + 0.10, 1.75, -4.005, 0.38, 0.025, 0.006, mat(0x9ee5d1, { emissive: 0x62bfa5, emissiveIntensity: 0.5 })).castShadow = false;
  box(rootGroup, wellX + 0.06, 1.64, -4.005, 0.30, 0.02, 0.006, mat(0xf2be79, { emissive: 0xd99b4e, emissiveIntensity: 0.5 })).castShadow = false;
  addObstacle(wellX - 0.42, wellZ - 0.04, 0.43, 'Wellness Console');
  addObstacle(wellX + 0.42, wellZ - 0.04, 0.43, 'Wellness Console');

  // Fruit Table, Reading Pedestal & Open-Front Bookshelf
  const fruitTableX = -0.85, fruitTableZ = 1.92;
  cylinder(rootGroup, fruitTableX, 0.725, fruitTableZ, 0.46, 0.46, 0.055, lightOak, 32);
  for (let i = 0; i < 3; i++) {
    const a = (Math.PI * 2 * i) / 3 + 0.4;
    cylinder(rootGroup, fruitTableX + Math.cos(a) * 0.29, 0.35, fruitTableZ + Math.sin(a) * 0.29, 0.032, 0.044, 0.70, walnut, 16);
  }
  const appleHome = v(-0.85, 0.832, 1.65);
  cylinder(rootGroup, appleHome.x, 0.764, appleHome.z, 0.125, 0.095, 0.024, trimPale, 26);
  cylinder(rootGroup, fruitTableX + 0.14, 0.77, fruitTableZ + 0.14, 0.13, 0.09, 0.04, sage, 24);
  oval(rootGroup, fruitTableX + 0.11, 0.81, fruitTableZ + 0.13, 0.052, 0.05, 0.052, amberGold);
  oval(rootGroup, fruitTableX + 0.18, 0.805, fruitTableZ + 0.16, 0.046, 0.056, 0.046, leafBright);
  addObstacle(fruitTableX, fruitTableZ, 0.43, 'Fruit Table');

  const readTableX = 1.65, readTableZ = 2.12;
  box(rootGroup, readTableX, 0.73, readTableZ, 0.74, 0.055, 0.52, walnut);
  for (const sx of [-0.30, 0.30]) {
    for (const sz of [-0.19, 0.19]) {
      cylinder(rootGroup, readTableX + sx, 0.355, readTableZ + sz, 0.028, 0.036, 0.71, walnut, 14);
    }
  }
  const bookHome = v(1.65, 0.832, 1.92);
  cylinder(rootGroup, readTableX - 0.22, 0.768, readTableZ + 0.06, 0.065, 0.065, 0.012, softSage, 20);
  addObstacle(readTableX, readTableZ, 0.41, 'Reading Table');

  const shelfX = 4.55, shelfZ = -3.58;
  box(rootGroup, shelfX, 1.08, shelfZ - 0.19, 1.18, 2.16, 0.04, walnut);
  box(rootGroup, shelfX - 0.57, 1.08, shelfZ, 0.04, 2.16, 0.42, walnut);
  box(rootGroup, shelfX + 0.57, 1.08, shelfZ, 0.04, 2.16, 0.42, walnut);
  box(rootGroup, shelfX, 2.14, shelfZ, 1.18, 0.04, 0.42, walnut);
  box(rootGroup, shelfX, 0.04, shelfZ, 1.18, 0.08, 0.42, walnut);
  for (let s = 0; s < 4; s++) {
    const sy = 0.42 + s * 0.46;
    box(rootGroup, shelfX, sy, shelfZ + 0.01, 1.10, 0.032, 0.38, lightOak);
    const bookColors = [sage, shirtMat, blueAccent, coralRed, amberGold, trimPale];
    for (let b = 0; b < 6; b++) {
      if ((s + b) % 5 === 0) continue;
      const bx = shelfX - 0.40 + b * 0.145;
      const bh = 0.25 + ((b * 3 + s) % 4) * 0.032;
      box(rootGroup, bx, sy + 0.016 + bh / 2, shelfZ + 0.03, 0.044, bh, 0.23, bookColors[(b + s) % bookColors.length]);
    }
  }
  addObstacle(shelfX, shelfZ, 0.58, 'Bookshelf');

  // Rug, Floor Lamp & Swaying Plants
  const rugX = 2.05, rugZ = -0.22;
  const rug = cylinder(rootGroup, rugX, 0.012, rugZ, 2.25, 2.25, 0.022, mat(0xadbbae, { roughness: 0.92 }), 64);
  rug.scale.set(1.22, 1, 0.96);
  rug.castShadow = false;
  const rugTrim = mesh(rootGroup, new T.TorusGeometry(2.16, 0.008, 6, 96), trimPale, rugX, 0.024, rugZ);
  rugTrim.rotation.x = -Math.PI / 2;
  rugTrim.scale.set(1.22, 0.96, 1);
  rugTrim.castShadow = false;

  const lampX = 3.92, lampZ = -1.92;
  const lampGroup = new T.Group();
  lampGroup.position.set(lampX, 0, lampZ);
  rootGroup.add(lampGroup);
  cylinder(lampGroup, 0, 0.025, 0, 0.22, 0.24, 0.05, walnut, 28);
  cylinder(lampGroup, 0, 0.88, 0, 0.024, 0.032, 1.72, walnut, 16);
  const lampShadeMat = mat(0xfdf2d6, { emissive: 0xffbe6b, emissiveIntensity: 0.55, roughness: 0.65, side: T.DoubleSide });
  const lampShade = cylinder(lampGroup, 0, 1.76, 0, 0.20, 0.28, 0.34, lampShadeMat, 32);
  const lampLight = new T.PointLight(0xffb866, 1.4, 5.8, 1.8);
  lampLight.position.set(lampX, 1.68, lampZ);
  rootGroup.add(lampLight);
  const lampHit = cylinder(lampGroup, 0, 1.15, 0, 0.34, 0.34, 1.9, mat(0xffffff, { transparent: true, opacity: 0 }), 12);
  lampHit.castShadow = false;
  lampHit.receiveShadow = false;
  addObstacle(lampX, lampZ, 0.38, 'Floor Lamp');

  const swayLeaves = [];
  function buildPlant(px, pz, scale = 1) {
    const g = new T.Group();
    g.position.set(px, 0, pz);
    g.scale.setScalar(scale);
    rootGroup.add(g);
    cylinder(g, 0, 0.19, 0, 0.19, 0.13, 0.38, shirtMat, 24);
    cylinder(g, 0, 0.384, 0, 0.175, 0.175, 0.022, walnut, 24);
    for (let i = 0; i < 8; i++) {
      const angle = i * 2.39996;
      const height = 0.58 + 0.09 * (i % 5);
      const lx = Math.cos(angle) * 0.15;
      const lz = Math.sin(angle) * 0.15;
      segment(g, 0.013, leafDark)(v(0, 0.38, 0), v(lx, height, lz));
      const leaf = oval(g, lx, height, lz, 0.086, 0.15, 0.03, i % 2 ? leafDark : leafBright);
      leaf.rotation.set(-0.5, angle, 0.5);
      swayLeaves.push({ mesh: leaf, baseZ: 0.5, phase: i * 0.9 + px });
    }
    addObstacle(px, pz, 0.30 * scale, 'Plant');
  }
  buildPlant(4.55, 0.72, 1.12);
  buildPlant(-1.28, -3.52, 0.92);

  // Charging Dock
  const dockX = -3.85, dockZ = 2.35;
  const dockGroup = new T.Group();
  dockGroup.position.set(dockX, 0, dockZ);
  rootGroup.add(dockGroup);
  const dockPad = cylinder(dockGroup, 0, 0.014, 0, 0.58, 0.62, 0.028, slateDark, 48);
  dockPad.castShadow = false;
  const dockRingMat = mat(0x7be0cf, { emissive: 0x45b8a6, emissiveIntensity: 0.85, roughness: 0.3 });
  const dockRing = mesh(dockGroup, new T.TorusGeometry(0.50, 0.015, 8, 64), dockRingMat, 0, 0.03, 0);
  dockRing.rotation.x = -Math.PI / 2;
  dockRing.castShadow = false;
  box(dockGroup, -0.44, 0.22, -0.32, 0.24, 0.44, 0.14, slateDark).rotation.y = Math.PI * 0.25;
  oval(dockGroup, -0.39, 0.34, -0.27, 0.025, 0.025, 0.012, dockRingMat).castShadow = false;
  const dockHit = cylinder(dockGroup, 0, 0.06, 0, 0.62, 0.62, 0.12, mat(0xffffff, { transparent: true, opacity: 0 }), 16);
  dockHit.castShadow = false;
  dockHit.receiveShadow = false;

  // Seated Recipient
  const rec = buildRecipientRig({
    seatX: 2.88,
    seatZ: -0.92,
    chairPrimary: sage,
    chairCushion: softSage,
    legMat: walnut,
    shirtColor: 0xb97c54,
    pantsColor: 0x2f484b,
    sideTableMat: walnut,
    addObstacle
  });

  // 4 Care Items
  const cup = new T.Group();
  rootGroup.add(cup);
  const profile = [
    [0, -0.071], [0.045, -0.071], [0.053, -0.063], [0.066, 0.059], [0.067, 0.071],
    [0.060, 0.071], [0.058, 0.061], [0.047, -0.050], [0, -0.050]
  ].map(([r, h]) => new T.Vector2(r, h));
  mesh(cup, new T.LatheGeometry(profile, 40), mat(0xe8f3ec, { roughness: 0.27, side: T.DoubleSide }));
  const waterSurface = cylinder(cup, 0, 0.054, 0, 0.059, 0.055, 0.006, mat(0x69aeb9, {
    metalness: 0.17, roughness: 0.19, emissive: 0x377780, emissiveIntensity: 0.22
  }));
  mesh(cup, new T.TorusGeometry(0.059, 0.005, 8, 40), blueAccent, 0, 0.019, 0).rotation.x = Math.PI / 2;
  const cupHit = makeHitSphere(cup, 0.17);
  cup.position.copy(tableGrip);

  const medicine = new T.Group();
  rootGroup.add(medicine);
  box(medicine, 0, -0.012, 0, 0.13, 0.048, 0.095, trimPale);
  box(medicine, 0, 0.014, 0, 0.122, 0.012, 0.088, sage);
  box(medicine, 0, 0.022, 0, 0.046, 0.005, 0.015, trimPale);
  box(medicine, 0, 0.022, 0, 0.015, 0.005, 0.046, trimPale);
  const medHit = makeHitSphere(medicine, 0.17);
  medicine.position.copy(medHome);

  const apple = new T.Group();
  rootGroup.add(apple);
  oval(apple, 0, -0.006, 0, 0.058, 0.055, 0.058, coralRed);
  cylinder(apple, 0, 0.052, 0, 0.004, 0.006, 0.026, walnut, 10).rotation.z = 0.2;
  oval(apple, 0.018, 0.056, 0, 0.022, 0.008, 0.012, leafBright).rotation.z = 0.35;
  const appleHit = makeHitSphere(apple, 0.17);
  apple.position.copy(appleHome);

  const book = new T.Group();
  rootGroup.add(book);
  box(book, 0, -0.008, 0, 0.145, 0.036, 0.185, sage);
  box(book, 0.004, -0.008, 0, 0.136, 0.028, 0.176, trimPale);
  box(book, -0.03, 0.012, 0.095, 0.014, 0.004, 0.035, coralRed);
  const bookHit = makeHitSphere(book, 0.18);
  book.position.copy(bookHome);

  const itemsList = [
    {
      id: 'water', title: 'Warm Water', subtitle: 'Hydration care', icon: '💧',
      mesh: cup, hitMesh: cupHit, homePos: tableGrip.clone(),
      approachPose: computePickBasePose(tableGrip, Math.PI), slotPos: rec.completedSlots[0],
      palette: [92, 178, 194], warmPalette: [244, 165, 75], delivered: false
    },
    {
      id: 'medicine', title: 'Daily Medicine', subtitle: 'Health routine', icon: '💊',
      mesh: medicine, hitMesh: medHit, homePos: medHome.clone(),
      approachPose: computePickBasePose(medHome, Math.PI), slotPos: rec.completedSlots[1],
      palette: [98, 178, 146], warmPalette: [236, 172, 88], delivered: false
    },
    {
      id: 'apple', title: 'Fresh Apple', subtitle: 'Gentle nutrition', icon: '🍎',
      mesh: apple, hitMesh: appleHit, homePos: appleHome.clone(),
      approachPose: computePickBasePose(appleHome, 0), slotPos: rec.completedSlots[2],
      palette: [224, 122, 95], warmPalette: [245, 152, 92], delivered: false
    },
    {
      id: 'book', title: 'Comfort Book', subtitle: 'Emotional company', icon: '📖',
      mesh: book, hitMesh: bookHit, homePos: bookHome.clone(),
      approachPose: computePickBasePose(bookHome, 0), slotPos: rec.completedSlots[3],
      palette: [132, 165, 198], warmPalette: [242, 176, 102], delivered: false
    }
  ];
  const items = Object.fromEntries(itemsList.map((entry) => [entry.id, entry]));

  let lampOn = true;
  let ambienceMode = 'day';
  function applyLamp() {
    const base = ambienceMode === 'night' ? 2.4 : ambienceMode === 'sunset' ? 1.8 : 1.1;
    lampLight.intensity = lampOn ? base : 0;
    lampShadeMat.emissiveIntensity = lampOn ? (ambienceMode === 'night' ? 0.95 : 0.55) : 0.05;
  }

  function setAmbience(mode) {
    ambienceMode = mode;
    if (mode === 'day') {
      windowGlassMat.color.setHex(0xb9d8d6);
      windowGlassMat.emissive.setHex(0x5c7f82);
      sunMat.color.setHex(0xfff4d2);
      sunMat.emissive.setHex(0xffd584);
      celestialOrb.position.set(-0.55, 0.36, 0.032);
      underCabinetLight.intensity = 0.55;
    } else if (mode === 'sunset') {
      windowGlassMat.color.setHex(0xf2bfa0);
      windowGlassMat.emissive.setHex(0xb86b4b);
      sunMat.color.setHex(0xffb473);
      sunMat.emissive.setHex(0xff7b3d);
      celestialOrb.position.set(-0.22, 0.08, 0.032);
      underCabinetLight.intensity = 1.05;
    } else {
      windowGlassMat.color.setHex(0x314659);
      windowGlassMat.emissive.setHex(0x1b2b3a);
      sunMat.color.setHex(0xeef3ff);
      sunMat.emissive.setHex(0xa8c2f0);
      celestialOrb.position.set(0.45, 0.38, 0.032);
      underCabinetLight.intensity = 1.45;
    }
    applyLamp();
  }
  setAmbience('day');

  const interactables = [
    ...itemsList.map((item) => ({ type: 'item', id: item.id, title: item.title, mesh: item.hitMesh, anchor: item.mesh })),
    { type: 'recipient', id: 'recipient', title: 'Recipient', mesh: rec.recipientHit, anchor: rec.head },
    { type: 'lamp', id: 'lamp', title: 'Warm Floor Lamp', mesh: lampHit, anchor: lampShade },
    { type: 'dock', id: 'dock', title: 'Charging Dock', mesh: dockHit, anchor: dockPad },
    { type: 'window', id: 'window', title: 'Window Ambience', mesh: winEast.glassPane, anchor: winEast.glassPane }
  ];

  let simTime = 0;
  function update(dt, robotWorldPos, careCount = 0) {
    simTime += dt;
    for (const leaf of swayLeaves) leaf.mesh.rotation.z = leaf.baseZ + Math.sin(simTime * 1.35 + leaf.phase) * 0.038;
    clouds[0].position.x = -0.25 + Math.sin(simTime * 0.18) * 0.16;
    clouds[1].position.x = 0.42 + Math.cos(simTime * 0.14) * 0.18;
    dockRingMat.emissiveIntensity = 0.65 + Math.sin(simTime * 2.4) * 0.25;
    waterSurface.position.y = 0.054 + Math.sin(simTime * 3.1) * 0.0012;
    rec.updateRecipient(dt, simTime, robotWorldPos, careCount);
  }

  return {
    mapId: 'home',
    mapTitle: 'SMART CARE SUITE',
    rootGroup,
    cup,
    tableGrip,
    delivery: rec.delivery,
    recipientGrip: rec.recipientGrip,
    poseRecipient: rec.poseRecipient,
    recipient: rec.head,
    floorMesh,
    bounds,
    obstacles,
    items,
    itemsList,
    interactables,
    personApproachPose: rec.personApproachPose,
    dockPose: { x: -3.45, z: 1.95, yaw: Math.PI * 0.68 },
    kettleSteamOrigin,
    skyPalette: { day: 0xdde6e0, sunset: 0xe5d3c5, night: 0x23313b },
    get lampOn() { return lampOn; },
    get ambienceMode() { return ambienceMode; },
    toggleLamp() { lampOn = !lampOn; applyLamp(); return lampOn; },
    setAmbience,
    cycleAmbience() {
      const order = ['day', 'sunset', 'night'];
      const next = order[(order.indexOf(ambienceMode) + 1) % order.length];
      setAmbience(next);
      return next;
    },
    triggerRecipientWave: rec.triggerRecipientWave,
    highFivePos: rec.highFivePos,
    setHighFiveInvite: rec.setHighFiveInvite,
    get isHighFiveReady() { return rec.isHighFiveReady; },
    update,
    dispose
  };
};

CareBot.createRoom = function (T, scene, mapId = 'home') {
  const builder = CareBot.mapBuilders[mapId] || CareBot.mapBuilders.home;
  const m = builder(T, scene);

  // Attach playful 3D Therapy Cat companion to every map!
  const cat = CareBot.createTherapyCat ? CareBot.createTherapyCat(T, m, m.mapId) : null;
  if (cat) {
    m.cat = cat;
    m.interactables.push({
      type: 'cat',
      id: 'cat',
      title: 'Therapy Cat',
      mesh: cat.hitMesh,
      anchor: cat.head
    });
  }

  // Attach 3D Reflective Water Puddle system (for Spill & Mop gameplay!)
  const puddles = [];
  const puddleMat = new T.MeshStandardMaterial({
    color: 0x62b8c9,
    emissive: 0x266573,
    emissiveIntensity: 0.28,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.78
  });

  m.puddles = puddles;
  m.spawnPuddle = function (wx, wz) {
    // Avoid stacking right on top of an existing puddle
    for (const p of puddles) {
      if (Math.hypot(p.x - wx, p.z - wz) < 0.34) {
        p.amount = Math.min(1.25, p.amount + 0.35);
        p.group.scale.setScalar(p.amount);
        return p;
      }
    }
    if (puddles.length >= 8) {
      const oldest = puddles.shift();
      m.rootGroup.remove(oldest.group);
    }
    const g = new T.Group();
    g.position.set(wx, 0.005, wz);
    m.rootGroup.add(g);
    const main = new T.Mesh(new T.CylinderGeometry(0.24, 0.25, 0.004, 24), puddleMat);
    main.scale.set(1.18, 1, 0.88);
    g.add(main);
    const drop1 = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.004, 16), puddleMat);
    drop1.position.set(0.22, 0, 0.12);
    g.add(drop1);
    const drop2 = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.004, 14), puddleMat);
    drop2.position.set(-0.20, 0, -0.14);
    g.add(drop2);
    const entry = { x: wx, z: wz, amount: 1.0, group: g };
    puddles.push(entry);
    return entry;
  };

  m.scrubPuddles = function (rx, rz, dt) {
    const cleaned = [];
    for (let i = puddles.length - 1; i >= 0; i--) {
      const p = puddles[i];
      if (Math.hypot(p.x - rx, p.z - rz) < 0.68) {
        p.amount -= dt * 1.65;
        if (p.amount <= 0.08) {
          cleaned.push(new T.Vector3(p.x, 0.08, p.z));
          m.rootGroup.remove(p.group);
          puddles.splice(i, 1);
        } else {
          p.group.scale.setScalar(p.amount);
        }
      }
    }
    return cleaned;
  };

  m.clearPuddles = function () {
    while (puddles.length) {
      const p = puddles.pop();
      m.rootGroup.remove(p.group);
    }
  };

  const baseUpdate = m.update;
  m.update = function (dt, robotWorldPos, careCount = 0, robotSpeed = 0, laserPoint = null) {
    baseUpdate(dt, robotWorldPos, careCount);
    return cat ? cat.update(dt, robotWorldPos, robotSpeed, laserPoint) : null;
  };

  return m;
};
