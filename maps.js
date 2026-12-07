window.CareBot = window.CareBot || {};
CareBot.mapBuilders = CareBot.mapBuilders || {};

// ===========================================================================
// MAP 2: HOSPITAL RECOVERY WARD ('clinic' — Inpatient Rehabilitation Suite)
// ===========================================================================
CareBot.mapBuilders.clinic = function (T, scene) {
  const kit = CareBot.makeBuilderKit(T, scene);
  const {
    rootGroup, v, mat, mesh, box, oval, cylinder, segment,
    makeHitSphere, computePickBasePose, buildRecipientRig, dispose
  } = kit;

  // Clinical Nordic soothing palette
  const floorMat = mat(0xd8e5e2, { roughness: 0.68 });
  const tileLineMat = mat(0xc7d7d3, { roughness: 0.78 });
  const guideStripeMat = mat(0x66b3a6, { roughness: 0.55 });
  const wallWhite = mat(0xedf3f1, { roughness: 0.86 });
  const wainscotMint = mat(0xc7ddd8, { roughness: 0.80 });
  const handrailOak = mat(0xc4a27e, { roughness: 0.68 });
  const cleanWhite = mat(0xfafcfb, { roughness: 0.55 });
  const medicalTeal = mat(0x3f8880, { roughness: 0.62 });
  const softBlue = mat(0x7caac0, { roughness: 0.72 });
  const steelMat = mat(0xc6d0d2, { roughness: 0.28, metalness: 0.68 });
  const slateMat = mat(0x2a4046, { roughness: 0.58 });
  const coralWarm = mat(0xdf7c67, { roughness: 0.65 });
  const mintBlanket = mat(0x8ec4b9, { roughness: 0.82 });

  const roomW = 11.6;
  const roomD = 8.6;
  const bounds = { minX: -5.15, maxX: 5.15, minZ: -3.60, maxZ: 3.70 };
  const obstacles = [];
  const addObstacle = (x, z, r, label) => obstacles.push({ x, z, r, label });

  // Terrazzo hospital floor + tile grid + subtle wayfinding guide line
  const floorMesh = box(rootGroup, 0, -0.095, 0, roomW, 0.19, roomD, floorMat);
  floorMesh.castShadow = false;
  for (let i = 1; i < 20; i++) {
    const px = -roomW / 2 + (i * roomW) / 20;
    box(rootGroup, px, 0.0005, 0, 0.006, 0.001, roomD - 0.06, tileLineMat).castShadow = false;
  }
  // Wayfinding floor guide line from dock toward nurse bay & recovery lounge
  box(rootGroup, -1.10, 0.0012, 0.35, 4.90, 0.0015, 0.055, guideStripeMat).castShadow = false;
  box(rootGroup, -3.55, 0.0012, 1.25, 0.055, 0.0015, 1.85, guideStripeMat).castShadow = false;

  // Clinical walls with lower mint wainscoting & protective mobility handrails
  box(rootGroup, 0, 1.48, -4.23, roomW, 2.96, 0.14, wallWhite);
  box(rootGroup, 0, 0.52, -4.15, roomW - 0.06, 1.04, 0.025, wainscotMint);
  box(rootGroup, 0, 0.96, -4.11, roomW - 0.2, 0.065, 0.055, handrailOak);

  box(rootGroup, -5.73, 1.48, -1.25, 0.14, 2.96, 5.95, wallWhite);
  box(rootGroup, -5.65, 0.52, -1.25, 0.025, 1.04, 5.90, wainscotMint);
  box(rootGroup, -5.61, 0.96, -1.25, 0.055, 0.065, 5.80, handrailOak);
  box(rootGroup, -5.73, 0.58, 3.00, 0.14, 1.16, 2.58, wallWhite);
  box(rootGroup, -5.73, 1.18, 3.00, 0.18, 0.045, 2.60, handrailOak);

  box(rootGroup, 5.73, 1.48, -2.45, 0.14, 2.96, 3.65, wallWhite);
  box(rootGroup, 5.73, 0.56, 0.20, 0.14, 1.12, 1.70, wallWhite);

  // Frosted translucent privacy screen between Nurse Prep & Patient Bay
  const frostedGlass = mat(0xbbe2df, { transparent: true, opacity: 0.58, roughness: 0.22, emissive: 0x4e8a86, emissiveIntensity: 0.18 });
  box(rootGroup, -1.68, 1.18, -3.55, 0.05, 2.28, 1.18, steelMat);
  box(rootGroup, -1.68, 1.22, -3.55, 0.025, 2.08, 1.06, frostedGlass).castShadow = false;

  // Panoramic hospital courtyard window
  const windowGlassMat = mat(0xc2e1e5, { emissive: 0x5d8890, emissiveIntensity: 0.30, roughness: 0.22 });
  const sunMat = mat(0xfff6d8, { emissive: 0xffd98e, emissiveIntensity: 0.85 });
  const winGroup = new T.Group();
  winGroup.position.set(2.15, 1.88, -4.14);
  rootGroup.add(winGroup);
  box(winGroup, 0, 0, 0, 2.65, 1.32, 0.04, steelMat);
  const winGlass = box(winGroup, 0, 0, 0.016, 2.52, 1.20, 0.02, windowGlassMat);
  box(winGroup, -0.45, 0, 0.032, 0.032, 1.20, 0.03, cleanWhite);
  box(winGroup, 0.45, 0, 0.032, 0.032, 1.20, 0.03, cleanWhite);
  const celestialOrb = oval(winGroup, -0.78, 0.32, 0.03, 0.14, 0.14, 0.01, sunMat);
  celestialOrb.castShadow = false;
  for (let i = 0; i < 3; i++) {
    oval(winGroup, -0.75 + i * 0.75, -0.34 + (i % 2) * 0.06, 0.028, 0.62, 0.19, 0.01, i % 2 ? softBlue : mintBlanket).castShadow = false;
  }

  // =========================================================================
  // 1. NURSE & PHARMACY PREP STATION (North-West)
  // =========================================================================
  box(rootGroup, -3.85, 0.42, -3.72, 3.10, 0.84, 0.72, cleanWhite);
  box(rootGroup, -3.85, 0.855, -3.71, 3.16, 0.045, 0.76, mintBlanket);
  // Medical cross badge on Nurse Counter
  box(rootGroup, -3.25, 0.45, -3.35, 0.18, 0.055, 0.015, medicalTeal);
  box(rootGroup, -3.25, 0.45, -3.35, 0.055, 0.18, 0.015, medicalTeal);
  // Thermal Herbal Dispenser (steam source) & Diagnostic Tablet
  const dispX = -4.45, dispZ = -3.62;
  cylinder(rootGroup, dispX, 1.02, dispZ, 0.095, 0.105, 0.28, steelMat, 24);
  cylinder(rootGroup, dispX, 1.17, dispZ, 0.088, 0.095, 0.03, medicalTeal, 24);
  const kettleSteamOrigin = v(dispX, 1.22, dispZ + 0.04);

  box(rootGroup, -3.35, 0.94, -3.65, 0.34, 0.22, 0.03, slateMat).rotation.x = -0.35;
  const nurseLight = new T.PointLight(0xd9f7f2, 0.75, 3.2, 2);
  nurseLight.position.set(-3.85, 1.75, -3.65);
  rootGroup.add(nurseLight);
  box(rootGroup, -3.85, 1.82, -3.95, 2.2, 0.04, 0.26, cleanWhite);

  addObstacle(-4.45, -3.68, 0.78, 'Nurse Counter');
  addObstacle(-2.95, -3.68, 0.78, 'Nurse Counter');

  // Accessible Hydration Prep Table (Warm Electrolyte Cup)
  const prepX = -2.30, prepZ = -1.20;
  cylinder(rootGroup, prepX, 0.73, prepZ, 0.50, 0.50, 0.05, cleanWhite, 36);
  cylinder(rootGroup, prepX, 0.36, prepZ, 0.055, 0.07, 0.72, steelMat, 20);
  cylinder(rootGroup, prepX, 0.02, prepZ, 0.28, 0.30, 0.035, steelMat, 28);
  const tableGrip = v(-1.98, 0.832, -0.90);
  cylinder(rootGroup, tableGrip.x, 0.76, tableGrip.z, 0.10, 0.10, 0.01, mintBlanket, 24);
  addObstacle(prepX, prepZ, 0.46, 'Prep Table');

  // =========================================================================
  // 2. PHARMACY CONSOLE, ECG VITALS TOWER & IV STAND (North-Center)
  // =========================================================================
  const pharmX = -0.05, pharmZ = -3.54;
  box(rootGroup, pharmX, 0.39, pharmZ, 1.62, 0.78, 0.56, cleanWhite);
  box(rootGroup, pharmX, 0.79, pharmZ, 1.68, 0.04, 0.60, handrailOak);
  const medHome = v(-0.05, 0.832, -3.28);
  box(rootGroup, medHome.x, 0.812, medHome.z, 0.30, 0.01, 0.20, wainscotMint);
  addObstacle(pharmX - 0.40, pharmZ - 0.04, 0.42, 'Pharmacy Cabinet');
  addObstacle(pharmX + 0.40, pharmZ - 0.04, 0.42, 'Pharmacy Cabinet');

  // Standing ECG & Vitals Telemetry Monitor Tower
  const ecgX = 1.22, ecgZ = -3.58;
  cylinder(rootGroup, ecgX, 0.03, ecgZ, 0.22, 0.24, 0.05, steelMat, 24);
  cylinder(rootGroup, ecgX, 0.72, ecgZ, 0.028, 0.032, 1.38, steelMat, 16);
  box(rootGroup, ecgX, 1.44, ecgZ, 0.48, 0.34, 0.06, slateMat);
  const ecgScreenMat = mat(0x132a2e, { emissive: 0x1d5b54, emissiveIntensity: 0.65, roughness: 0.25 });
  box(rootGroup, ecgX, 1.44, ecgZ + 0.032, 0.42, 0.28, 0.01, ecgScreenMat);
  const ecgPulseDot = oval(rootGroup, ecgX - 0.12, 1.46, ecgZ + 0.042, 0.022, 0.022, 0.006, mat(0x6df2c2, { emissive: 0x45e6ae, emissiveIntensity: 0.95 }));
  ecgPulseDot.castShadow = false;
  addObstacle(ecgX, ecgZ, 0.36, 'ECG Monitor');

  // IV Pole Stand beside Hospital Bed
  const ivX = 2.05, ivZ = -3.52;
  cylinder(rootGroup, ivX, 0.025, ivZ, 0.18, 0.20, 0.04, steelMat, 20);
  cylinder(rootGroup, ivX, 0.92, ivZ, 0.014, 0.018, 1.80, steelMat, 12);
  box(rootGroup, ivX, 1.80, ivZ, 0.22, 0.016, 0.016, steelMat);
  oval(rootGroup, ivX - 0.08, 1.66, ivZ, 0.042, 0.095, 0.025, frostedGlass).castShadow = false;
  addObstacle(ivX, ivZ, 0.30, 'IV Stand');

  // =========================================================================
  // 3. ARTICULATED HOSPITAL RECOVERY BED (North-East Centerpiece)
  // =========================================================================
  const bedX = 4.15, bedZ = -2.65;
  const bedGroup = new T.Group();
  bedGroup.position.set(bedX, 0, bedZ);
  rootGroup.add(bedGroup);
  // Bed frame & wheels
  box(bedGroup, 0, 0.42, 0, 1.98, 0.14, 1.02, steelMat);
  for (const bx of [-0.84, 0.84]) {
    for (const bz of [-0.42, 0.42]) {
      cylinder(bedGroup, bx, 0.19, bz, 0.03, 0.03, 0.38, steelMat, 12);
    }
  }
  // Headboard (East) & Footboard (West)
  box(bedGroup, 0.98, 0.72, 0, 0.06, 0.68, 1.04, handrailOak);
  box(bedGroup, -0.98, 0.58, 0, 0.05, 0.44, 1.04, cleanWhite);
  // Mattress, raised backrest, pillow & mint recovery blanket
  box(bedGroup, -0.18, 0.54, 0, 1.54, 0.15, 0.94, cleanWhite);
  const backrest = box(bedGroup, 0.68, 0.68, 0, 0.56, 0.14, 0.92, cleanWhite);
  backrest.rotation.z = 0.38;
  oval(bedGroup, 0.72, 0.79, 0, 0.14, 0.08, 0.30, cleanWhite).rotation.z = 0.38;
  box(bedGroup, -0.28, 0.56, 0, 1.18, 0.16, 0.96, mintBlanket);
  // Side safety rails
  box(bedGroup, 0, 0.72, -0.50, 1.35, 0.035, 0.03, steelMat);
  box(bedGroup, -0.35, 0.62, 0.50, 0.85, 0.035, 0.03, steelMat);
  addObstacle(bedX - 0.45, bedZ, 0.66, 'Hospital Bed');
  addObstacle(bedX + 0.45, bedZ, 0.66, 'Hospital Bed');

  // =========================================================================
  // 4. VITALS TROLLEY, REHAB CART, FLOOR MAT, EXAM LAMP & DOCK
  // =========================================================================
  // Rolling Vitals Trolley (holds Digital Vitals Kit)
  const vitCartX = -0.90, vitCartZ = 1.95;
  box(rootGroup, vitCartX, 0.74, vitCartZ, 0.68, 0.04, 0.48, cleanWhite);
  box(rootGroup, vitCartX, 0.36, vitCartZ, 0.64, 0.035, 0.44, cleanWhite);
  for (const sx of [-0.29, 0.29]) {
    for (const sz of [-0.20, 0.20]) {
      cylinder(rootGroup, vitCartX + sx, 0.38, vitCartZ + sz, 0.018, 0.018, 0.74, steelMat, 12);
    }
  }
  const vitalsHome = v(-0.90, 0.832, 1.68);
  addObstacle(vitCartX, vitCartZ, 0.42, 'Vitals Trolley');

  // Rehab Comfort Cart (holds Warm Compress Cushion)
  const rehabX = 1.62, rehabZ = 2.12;
  box(rootGroup, rehabX, 0.735, rehabZ, 0.70, 0.045, 0.48, handrailOak);
  for (const sx of [-0.29, 0.29]) {
    for (const sz of [-0.19, 0.19]) {
      cylinder(rootGroup, rehabX + sx, 0.36, rehabZ + sz, 0.024, 0.028, 0.72, steelMat, 12);
    }
  }
  const compressHome = v(1.62, 0.832, 1.92);
  addObstacle(rehabX, rehabZ, 0.41, 'Rehab Trolley');

  // Soft hygienic recovery zone rug
  const rug = cylinder(rootGroup, 2.05, 0.011, -0.10, 2.15, 2.15, 0.02, mat(0xc2dad5, { roughness: 0.90 }), 64);
  rug.scale.set(1.20, 1, 0.92);
  rug.castShadow = false;

  // Interactive Warm Examination / Reading Lamp
  const lampX = 4.35, lampZ = -1.15;
  const lampGroup = new T.Group();
  lampGroup.position.set(lampX, 0, lampZ);
  rootGroup.add(lampGroup);
  cylinder(lampGroup, 0, 0.025, 0, 0.21, 0.23, 0.05, steelMat, 24);
  cylinder(lampGroup, 0, 0.90, 0, 0.02, 0.026, 1.76, steelMat, 16);
  const lampShadeMat = mat(0xf6fbfa, { emissive: 0xffe0a3, emissiveIntensity: 0.62, roughness: 0.45, side: T.DoubleSide });
  const lampShade = cylinder(lampGroup, -0.08, 1.78, 0, 0.14, 0.22, 0.24, lampShadeMat, 28);
  lampShade.rotation.z = 0.28;
  const lampLight = new T.PointLight(0xffcf87, 1.35, 5.6, 1.8);
  lampLight.position.set(lampX - 0.1, 1.68, lampZ);
  rootGroup.add(lampLight);
  const lampHit = cylinder(lampGroup, 0, 1.15, 0, 0.34, 0.34, 1.9, mat(0xffffff, { transparent: true, opacity: 0 }), 12);
  lampHit.castShadow = false;
  lampHit.receiveShadow = false;
  addObstacle(lampX, lampZ, 0.36, 'Care Lamp');

  // Sterile UV-Cyan Robot Sanitization & Charging Dock
  const dockX = -3.95, dockZ = 2.38;
  const dockGroup = new T.Group();
  dockGroup.position.set(dockX, 0, dockZ);
  rootGroup.add(dockGroup);
  const dockPad = cylinder(dockGroup, 0, 0.014, 0, 0.58, 0.62, 0.028, slateMat, 48);
  dockPad.castShadow = false;
  const dockRingMat = mat(0x74e8f2, { emissive: 0x3bc8d6, emissiveIntensity: 0.9, roughness: 0.25 });
  const dockRing = mesh(dockGroup, new T.TorusGeometry(0.50, 0.016, 8, 64), dockRingMat, 0, 0.03, 0);
  dockRing.rotation.x = -Math.PI / 2;
  dockRing.castShadow = false;
  box(dockGroup, -0.44, 0.24, -0.32, 0.24, 0.48, 0.14, cleanWhite).rotation.y = Math.PI * 0.25;
  const dockHit = cylinder(dockGroup, 0, 0.06, 0, 0.62, 0.62, 0.12, mat(0xffffff, { transparent: true, opacity: 0 }), 16);
  dockHit.castShadow = false;
  dockHit.receiveShadow = false;

  // Orthopedic Patient Recliner & Recipient
  const rec = buildRecipientRig({
    seatX: 2.82,
    seatZ: -0.78,
    chairPrimary: softBlue,
    chairCushion: cleanWhite,
    legMat: steelMat,
    shirtColor: 0x679db0,
    pantsColor: 0x3b5560,
    sideTableMat: cleanWhite,
    addObstacle
  });

  // =========================================================================
  // 5. FOUR CLINICAL CARE ITEMS
  // =========================================================================
  // 1) Thermal Electrolyte Cup
  const cup = new T.Group();
  rootGroup.add(cup);
  cylinder(cup, 0, 0, 0, 0.062, 0.050, 0.135, cleanWhite, 32);
  cylinder(cup, 0, 0.01, 0, 0.064, 0.058, 0.048, medicalTeal, 32);
  const waterSurface = cylinder(cup, 0, 0.058, 0, 0.056, 0.054, 0.006, mat(0x7be0d8, { emissive: 0x3ba69e, emissiveIntensity: 0.28 }), 28);
  const cupHit = makeHitSphere(cup, 0.17);
  cup.position.copy(tableGrip);

  // 2) Prescription Care Pack
  const rxPack = new T.Group();
  rootGroup.add(rxPack);
  box(rxPack, 0, -0.01, 0, 0.135, 0.046, 0.095, cleanWhite);
  box(rxPack, 0, 0.015, 0, 0.125, 0.01, 0.085, medicalTeal);
  cylinder(rxPack, 0.038, 0.025, 0, 0.022, 0.022, 0.052, coralWarm, 18);
  cylinder(rxPack, 0.038, 0.055, 0, 0.024, 0.024, 0.014, cleanWhite, 18);
  const rxHit = makeHitSphere(rxPack, 0.17);
  rxPack.position.copy(medHome);

  // 3) Digital Vitals Thermometer & Oximeter Kit
  const vitalsKit = new T.Group();
  rootGroup.add(vitalsKit);
  box(vitalsKit, 0, -0.012, 0, 0.14, 0.038, 0.10, softBlue);
  box(vitalsKit, 0, 0.012, 0, 0.11, 0.018, 0.042, cleanWhite);
  box(vitalsKit, 0.02, 0.023, 0, 0.045, 0.004, 0.024, mat(0x52e3be, { emissive: 0x2eb895, emissiveIntensity: 0.6 }));
  const vitalsHit = makeHitSphere(vitalsKit, 0.17);
  vitalsKit.position.copy(vitalsHome);

  // 4) Soothing Heated Comfort Pack
  const compress = new T.Group();
  rootGroup.add(compress);
  oval(compress, 0, 0, 0, 0.088, 0.036, 0.072, coralWarm);
  mesh(compress, new T.TorusGeometry(0.055, 0.006, 8, 28), cleanWhite, 0, 0.022, 0).rotation.x = Math.PI / 2;
  const compressHit = makeHitSphere(compress, 0.18);
  compress.position.copy(compressHome);

  const itemsList = [
    {
      id: 'water', title: 'Electrolyte Cup', subtitle: 'Recovery hydration', icon: '🍵',
      mesh: cup, hitMesh: cupHit, homePos: tableGrip.clone(),
      approachPose: computePickBasePose(tableGrip, Math.PI), slotPos: rec.completedSlots[0],
      palette: [78, 192, 186], warmPalette: [242, 168, 86], delivered: false
    },
    {
      id: 'medicine', title: 'Rx Care Pack', subtitle: 'Scheduled dose', icon: '🩺',
      mesh: rxPack, hitMesh: rxHit, homePos: medHome.clone(),
      approachPose: computePickBasePose(medHome, Math.PI), slotPos: rec.completedSlots[1],
      palette: [82, 176, 158], warmPalette: [236, 166, 92], delivered: false
    },
    {
      id: 'apple', title: 'Vitals Check Kit', subtitle: 'Gentle monitoring', icon: '🌡️',
      mesh: vitalsKit, hitMesh: vitalsHit, homePos: vitalsHome.clone(),
      approachPose: computePickBasePose(vitalsHome, 0), slotPos: rec.completedSlots[2],
      palette: [112, 174, 206], warmPalette: [240, 176, 98], delivered: false
    },
    {
      id: 'book', title: 'Warm Compress', subtitle: 'Physical comfort', icon: '🧡',
      mesh: compress, hitMesh: compressHit, homePos: compressHome.clone(),
      approachPose: computePickBasePose(compressHome, 0), slotPos: rec.completedSlots[3],
      palette: [228, 128, 106], warmPalette: [246, 152, 98], delivered: false
    }
  ];
  const items = Object.fromEntries(itemsList.map((entry) => [entry.id, entry]));

  let lampOn = true;
  let ambienceMode = 'day';
  function applyLamp() {
    const base = ambienceMode === 'night' ? 2.3 : ambienceMode === 'sunset' ? 1.7 : 1.05;
    lampLight.intensity = lampOn ? base : 0;
    lampShadeMat.emissiveIntensity = lampOn ? (ambienceMode === 'night' ? 0.95 : 0.6) : 0.06;
  }

  function setAmbience(mode) {
    ambienceMode = mode;
    if (mode === 'day') {
      windowGlassMat.color.setHex(0xc2e1e5);
      windowGlassMat.emissive.setHex(0x5d8890);
      sunMat.color.setHex(0xfff6d8);
      nurseLight.intensity = 0.75;
    } else if (mode === 'sunset') {
      windowGlassMat.color.setHex(0xf0c4aa);
      windowGlassMat.emissive.setHex(0xb46d52);
      sunMat.color.setHex(0xffb270);
      nurseLight.intensity = 1.15;
    } else {
      windowGlassMat.color.setHex(0x2b4154);
      windowGlassMat.emissive.setHex(0x182938);
      sunMat.color.setHex(0xeaf2ff);
      nurseLight.intensity = 1.45;
    }
    applyLamp();
  }
  setAmbience('day');

  const interactables = [
    ...itemsList.map((item) => ({ type: 'item', id: item.id, title: item.title, mesh: item.hitMesh, anchor: item.mesh })),
    { type: 'recipient', id: 'recipient', title: 'Patient', mesh: rec.recipientHit, anchor: rec.head },
    { type: 'lamp', id: 'lamp', title: 'Care Exam Lamp', mesh: lampHit, anchor: lampShade },
    { type: 'dock', id: 'dock', title: 'Sanitization Dock', mesh: dockHit, anchor: dockPad },
    { type: 'window', id: 'window', title: 'Courtyard Window', mesh: winGlass, anchor: winGlass }
  ];

  let simTime = 0;
  function update(dt, robotWorldPos, careCount = 0) {
    simTime += dt;
    dockRingMat.emissiveIntensity = 0.68 + Math.sin(simTime * 2.6) * 0.25;
    ecgPulseDot.position.x = ecgX - 0.15 + ((simTime * 0.28) % 0.30);
    ecgPulseDot.position.y = 1.45 + Math.sin(simTime * 9.0) * 0.028;
    waterSurface.position.y = 0.058 + Math.sin(simTime * 3.0) * 0.0012;
    rec.updateRecipient(dt, simTime, robotWorldPos, careCount);
  }

  return {
    mapId: 'clinic',
    mapTitle: 'RECOVERY WARD',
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
    dockPose: { x: -3.55, z: 1.98, yaw: Math.PI * 0.68 },
    kettleSteamOrigin,
    skyPalette: { day: 0xd7e6e5, sunset: 0xe3d2c8, night: 0x1e2d38 },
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

// ===========================================================================
// MAP 3: HEALING BOTANICAL COURTYARD ('garden' — Nature & Sensory Therapy)
// ===========================================================================
CareBot.mapBuilders.garden = function (T, scene) {
  const kit = CareBot.makeBuilderKit(T, scene);
  const {
    rootGroup, v, mat, mesh, box, oval, cylinder, segment,
    makeHitSphere, computePickBasePose, buildRecipientRig, dispose
  } = kit;

  // Botanical conservatory & warm travertine palette
  const stoneFloor = mat(0xdcd0bc, { roughness: 0.86 });
  const stoneSeam = mat(0xc8bba4, { roughness: 0.90 });
  const cedarWood = mat(0x9a6b48, { roughness: 0.72 });
  const teakLight = mat(0xb98d63, { roughness: 0.74 });
  const gardenStone = mat(0xcfc8b8, { roughness: 0.88 });
  const mossGreen = mat(0x5c845e, { roughness: 0.82 });
  const fernDark = mat(0x3f6b49, { roughness: 0.74 });
  const bambooGreen = mat(0x739c65, { roughness: 0.70 });
  const pondWaterMat = mat(0x56a3a6, { roughness: 0.18, metalness: 0.15, emissive: 0x266569, emissiveIntensity: 0.30 });
  const lotusPink = mat(0xe896a6, { roughness: 0.55 });
  const lavenderMat = mat(0x927bb8, { roughness: 0.68 });
  const citrusOrange = mat(0xe88b38, { roughness: 0.45 });
  const creamLinen = mat(0xf6efe0, { roughness: 0.80 });
  const slateDark = mat(0x334742, { roughness: 0.65 });

  const roomW = 11.6;
  const roomD = 8.6;
  const bounds = { minX: -5.15, maxX: 5.15, minZ: -3.60, maxZ: 3.70 };
  const obstacles = [];
  const addObstacle = (x, z, r, label) => obstacles.push({ x, z, r, label });

  // Travertine stone courtyard floor + grid seams
  const floorMesh = box(rootGroup, 0, -0.095, 0, roomW, 0.19, roomD, stoneFloor);
  floorMesh.castShadow = false;
  for (let i = 1; i < 16; i++) {
    const px = -roomW / 2 + (i * roomW) / 16;
    box(rootGroup, px, 0.0005, 0, 0.008, 0.001, roomD - 0.06, stoneSeam).castShadow = false;
  }
  for (let j = 1; j < 12; j++) {
    const pz = -roomD / 2 + (j * roomD) / 12;
    box(rootGroup, 0, 0.0005, pz, roomW - 0.06, 0.001, 0.008, stoneSeam).castShadow = false;
  }

  // Conservatory Glasshouse North Wall & Open Cedar Pergola Beams
  const skyGlassMat = mat(0xc4e2dc, { emissive: 0x628c84, emissiveIntensity: 0.32, roughness: 0.22 });
  box(rootGroup, 0, 0.52, -4.23, roomW, 1.04, 0.16, gardenStone);
  const glassBack = box(rootGroup, 0, 1.92, -4.22, roomW - 0.3, 1.76, 0.03, skyGlassMat);
  for (let k = 0; k <= 6; k++) {
    const gx = -5.4 + k * 1.8;
    box(rootGroup, gx, 1.48, -4.20, 0.09, 2.96, 0.12, cedarWood);
  }
  box(rootGroup, 0, 2.88, -4.20, roomW, 0.10, 0.16, cedarWood);

  // Overhead pergola rafters over the North edge (open sky sightlines)
  for (let r = 0; r < 7; r++) {
    box(rootGroup, 1.2 + r * 0.68, 2.86, -2.85, 0.055, 0.09, 2.70, teakLight);
  }

  // Low courtyard perimeter stone walls (West & East)
  box(rootGroup, -5.73, 0.56, 0, 0.16, 1.12, roomD, gardenStone);
  box(rootGroup, -5.73, 1.14, 0, 0.20, 0.05, roomD + 0.04, teakLight);
  box(rootGroup, 5.73, 0.56, -1.65, 0.16, 1.12, 5.25, gardenStone);
  box(rootGroup, 5.73, 1.14, -1.65, 0.20, 0.05, 5.28, teakLight);

  // =========================================================================
  // 1. TRANQUIL KOI & LOTUS REFLECTION POND (North-West)
  // =========================================================================
  const pondX = -3.85, pondZ = -2.95;
  const pondRim = cylinder(rootGroup, pondX, 0.09, pondZ, 1.18, 1.24, 0.18, gardenStone, 48);
  pondRim.scale.set(1.22, 1, 0.82);
  const pondWater = cylinder(rootGroup, pondX, 0.14, pondZ, 1.06, 1.06, 0.09, pondWaterMat, 48);
  pondWater.scale.set(1.22, 1, 0.82);
  // Floating lily pads & pink lotus blossoms
  const lilyCoords = [[-0.45, -0.15], [0.32, 0.18], [-0.10, 0.28], [0.55, -0.22], [-0.65, 0.20]];
  for (let i = 0; i < lilyCoords.length; i++) {
    const [lx, lz] = lilyCoords[i];
    cylinder(rootGroup, pondX + lx, 0.19, pondZ + lz, 0.13, 0.13, 0.008, mossGreen, 20);
    if (i < 2) {
      oval(rootGroup, pondX + lx, 0.22, pondZ + lz, 0.055, 0.045, 0.055, lotusPink);
    }
  }
  addObstacle(pondX - 0.52, pondZ, 0.72, 'Lotus Pond');
  addObstacle(pondX + 0.52, pondZ, 0.72, 'Lotus Pond');

  // Stepping stones leading from Dock toward Tea Bistro Table
  for (let s = 0; s < 4; s++) {
    cylinder(rootGroup, -3.35 + s * 0.42, 0.008, 1.15 - s * 0.48, 0.20, 0.21, 0.016, gardenStone, 18).castShadow = false;
  }

  // Tea Bistro Table (holds Chamomile Tea)
  const teaTableX = -2.20, teaTableZ = -1.12;
  cylinder(rootGroup, teaTableX, 0.725, teaTableZ, 0.50, 0.50, 0.05, teakLight, 32);
  for (let i = 0; i < 3; i++) {
    const a = (Math.PI * 2 * i) / 3;
    cylinder(rootGroup, teaTableX + Math.cos(a) * 0.32, 0.35, teaTableZ + Math.sin(a) * 0.32, 0.032, 0.042, 0.70, cedarWood, 16);
  }
  const tableGrip = v(-1.88, 0.832, -0.82);
  cylinder(rootGroup, tableGrip.x, 0.756, tableGrip.z, 0.10, 0.10, 0.012, creamLinen, 24);
  addObstacle(teaTableX, teaTableZ, 0.46, 'Tea Bistro Table');

  // =========================================================================
  // 2. ZEN HERBAL TEA & AROMATHERAPY PAVILION (North-Center)
  // =========================================================================
  const pavX = 0.10, pavZ = -3.50;
  box(rootGroup, pavX, 0.39, pavZ, 1.74, 0.78, 0.58, cedarWood);
  box(rootGroup, pavX, 0.795, pavZ, 1.80, 0.042, 0.62, teakLight);
  // Steaming clay teapot on pavilion bar
  const potX = pavX - 0.52, potZ = pavZ - 0.04;
  oval(rootGroup, potX, 0.88, potZ, 0.095, 0.075, 0.095, slateDark);
  cylinder(rootGroup, potX, 0.96, potZ, 0.045, 0.05, 0.02, teakLight, 18);
  const kettleSteamOrigin = v(potX + 0.05, 0.99, potZ);

  const lavHome = v(0.10, 0.832, -3.25);
  box(rootGroup, lavHome.x, 0.816, lavHome.z, 0.30, 0.012, 0.20, creamLinen);
  addObstacle(pavX - 0.42, pavZ - 0.04, 0.42, 'Herbal Pavilion');
  addObstacle(pavX + 0.42, pavZ - 0.04, 0.42, 'Herbal Pavilion');

  // =========================================================================
  // 3. RAISED FLOWER PLANTERS, BAMBOO GROVE & SWAYING FLORA
  // =========================================================================
  const swayFlora = [];
  function buildFlowerPlanter(px, pz, pw, pd) {
    box(rootGroup, px, 0.22, pz, pw, 0.44, pd, cedarWood);
    box(rootGroup, px, 0.42, pz, pw - 0.08, 0.06, pd - 0.08, mat(0x5c4636));
    const blossomPalette = [lavenderMat, lotusPink, citrusOrange, creamLinen];
    const count = Math.floor(pw * 5);
    for (let i = 0; i < count; i++) {
      const fx = px - pw * 0.38 + (i / Math.max(1, count - 1)) * pw * 0.76;
      const fz = pz + ((i % 3) - 1) * pd * 0.22;
      const fh = 0.62 + (i % 3) * 0.08;
      segment(rootGroup, 0.012, fernDark)(v(fx, 0.42, fz), v(fx, fh, fz));
      const bloom = oval(rootGroup, fx, fh + 0.03, fz, 0.055, 0.075, 0.055, blossomPalette[i % blossomPalette.length]);
      swayFlora.push({ mesh: bloom, baseX: fx, phase: i * 0.8 + px });
    }
  }
  buildFlowerPlanter(4.35, -3.55, 1.55, 0.56);
  addObstacle(4.35, -3.55, 0.64, 'Flower Planter');

  buildFlowerPlanter(-5.15, -0.45, 0.56, 2.10);
  addObstacle(-5.15, -0.95, 0.48, 'West Planter');
  addObstacle(-5.15, 0.05, 0.48, 'West Planter');

  // Bamboo cluster in South-East corner
  const bamX = 4.65, bamZ = 0.85;
  cylinder(rootGroup, bamX, 0.18, bamZ, 0.28, 0.22, 0.36, gardenStone, 24);
  for (let b = 0; b < 5; b++) {
    const bx = bamX + Math.cos(b * 1.25) * 0.11;
    const bz = bamZ + Math.sin(b * 1.25) * 0.11;
    const bh = 1.35 + (b % 3) * 0.28;
    cylinder(rootGroup, bx, 0.36 + bh / 2, bz, 0.022, 0.026, bh, bambooGreen, 12);
    const leaf = oval(rootGroup, bx + 0.06, 0.36 + bh * 0.85, bz, 0.12, 0.035, 0.05, fernDark);
    swayFlora.push({ mesh: leaf, baseX: bx + 0.06, phase: b * 1.1 });
  }
  addObstacle(bamX, bamZ, 0.38, 'Bamboo Planter');

  // =========================================================================
  // 4. CITRUS TABLE, JOURNAL STAND, PERGOLA DECK, LANTERN & SOLAR DOCK
  // =========================================================================
  const citTableX = -0.85, citTableZ = 1.94;
  cylinder(rootGroup, citTableX, 0.725, citTableZ, 0.45, 0.45, 0.05, teakLight, 28);
  cylinder(rootGroup, citTableX, 0.36, citTableZ, 0.06, 0.10, 0.72, gardenStone, 20);
  const citrusHome = v(-0.85, 0.832, 1.67);
  cylinder(rootGroup, citrusHome.x, 0.762, citrusHome.z, 0.12, 0.09, 0.02, creamLinen, 24);
  addObstacle(citTableX, citTableZ, 0.42, 'Citrus Pedestal');

  const jourTableX = 1.65, jourTableZ = 2.12;
  box(rootGroup, jourTableX, 0.73, jourTableZ, 0.72, 0.05, 0.50, cedarWood);
  for (const sx of [-0.29, 0.29]) {
    for (const sz of [-0.18, 0.18]) {
      cylinder(rootGroup, jourTableX + sx, 0.355, jourTableZ + sz, 0.028, 0.034, 0.71, cedarWood, 12);
    }
  }
  const journalHome = v(1.65, 0.832, 1.92);
  addObstacle(jourTableX, jourTableZ, 0.41, 'Journal Bench');

  // Circular Cedar & Moss Patio Deck under Lounge
  const deck = cylinder(rootGroup, 2.08, 0.012, -0.18, 2.25, 2.25, 0.024, mat(0xb89a74, { roughness: 0.85 }), 64);
  deck.scale.set(1.20, 1, 0.95);
  deck.castShadow = false;
  const mossRim = mesh(rootGroup, new T.TorusGeometry(2.22, 0.018, 8, 96), mossGreen, 2.08, 0.022, -0.18);
  mossRim.rotation.x = -Math.PI / 2;
  mossRim.scale.set(1.20, 0.95, 1);
  mossRim.castShadow = false;

  // Interactive Warm Garden Lantern Post
  const lampX = 4.02, lampZ = -1.88;
  const lampGroup = new T.Group();
  lampGroup.position.set(lampX, 0, lampZ);
  rootGroup.add(lampGroup);
  cylinder(lampGroup, 0, 0.03, 0, 0.24, 0.26, 0.06, gardenStone, 24);
  cylinder(lampGroup, 0, 0.88, 0, 0.032, 0.04, 1.70, cedarWood, 16);
  const lampShadeMat = mat(0xfff4d4, { emissive: 0xffb85c, emissiveIntensity: 0.68, roughness: 0.6 });
  const lampShade = box(lampGroup, 0, 1.78, 0, 0.28, 0.34, 0.28, lampShadeMat);
  box(lampGroup, 0, 1.97, 0, 0.38, 0.05, 0.38, cedarWood);
  const lampLight = new T.PointLight(0xffb457, 1.5, 6.2, 1.8);
  lampLight.position.set(lampX, 1.76, lampZ);
  rootGroup.add(lampLight);
  const lampHit = cylinder(lampGroup, 0, 1.15, 0, 0.36, 0.36, 1.95, mat(0xffffff, { transparent: true, opacity: 0 }), 12);
  lampHit.castShadow = false;
  lampHit.receiveShadow = false;
  addObstacle(lampX, lampZ, 0.37, 'Garden Lantern');

  // Solar Botanical Robot Dock
  const dockX = -3.90, dockZ = 2.38;
  const dockGroup = new T.Group();
  dockGroup.position.set(dockX, 0, dockZ);
  rootGroup.add(dockGroup);
  const dockPad = cylinder(dockGroup, 0, 0.014, 0, 0.58, 0.62, 0.028, slateDark, 48);
  dockPad.castShadow = false;
  const dockRingMat = mat(0xa8e68a, { emissive: 0x6dc24e, emissiveIntensity: 0.85, roughness: 0.3 });
  const dockRing = mesh(dockGroup, new T.TorusGeometry(0.50, 0.016, 8, 64), dockRingMat, 0, 0.03, 0);
  dockRing.rotation.x = -Math.PI / 2;
  dockRing.castShadow = false;
  box(dockGroup, -0.44, 0.22, -0.32, 0.26, 0.44, 0.14, cedarWood).rotation.y = Math.PI * 0.25;
  const dockHit = cylinder(dockGroup, 0, 0.06, 0, 0.62, 0.62, 0.12, mat(0xffffff, { transparent: true, opacity: 0 }), 16);
  dockHit.castShadow = false;
  dockHit.receiveShadow = false;

  // Sunlit Garden Lounge Chair & Recipient
  const rec = buildRecipientRig({
    seatX: 2.86,
    seatZ: -0.88,
    chairPrimary: teakLight,
    chairCushion: creamLinen,
    legMat: cedarWood,
    shirtColor: 0x749669,
    pantsColor: 0x4b463d,
    sideTableMat: teakLight,
    addObstacle
  });

  // =========================================================================
  // 5. FOUR BOTANICAL & SENSORY CARE ITEMS
  // =========================================================================
  // 1) Celadon Chamomile Tea Cup
  const cup = new T.Group();
  rootGroup.add(cup);
  cylinder(cup, 0, -0.008, 0, 0.064, 0.046, 0.115, mat(0xcfe3cf, { roughness: 0.32 }), 32);
  const teaSurface = cylinder(cup, 0, 0.044, 0, 0.058, 0.055, 0.006, mat(0xd8b25c, { emissive: 0x9c782c, emissiveIntensity: 0.25 }), 28);
  const cupHit = makeHitSphere(cup, 0.17);
  cup.position.copy(tableGrip);

  // 2) Fragrant Lavender Aromatherapy Bundle
  const lavender = new T.Group();
  rootGroup.add(lavender);
  cylinder(lavender, 0, -0.015, 0, 0.046, 0.038, 0.075, creamLinen, 20);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    oval(lavender, Math.cos(a) * 0.024, 0.038, Math.sin(a) * 0.024, 0.022, 0.042, 0.022, lavenderMat);
  }
  oval(lavender, 0, 0.046, 0, 0.024, 0.045, 0.024, lavenderMat);
  const lavHit = makeHitSphere(lavender, 0.17);
  lavender.position.copy(lavHome);

  // 3) Sun-Ripened Citrus Fruit
  const citrus = new T.Group();
  rootGroup.add(citrus);
  oval(citrus, 0, -0.005, 0, 0.060, 0.052, 0.060, citrusOrange);
  oval(citrus, 0.016, 0.048, 0, 0.024, 0.008, 0.013, mossGreen).rotation.z = 0.3;
  const citrusHit = makeHitSphere(citrus, 0.17);
  citrus.position.copy(citrusHome);

  // 4) Botanical Sketch & Mindfulness Journal
  const journal = new T.Group();
  rootGroup.add(journal);
  box(journal, 0, -0.008, 0, 0.148, 0.034, 0.188, creamLinen);
  box(journal, -0.058, -0.007, 0, 0.026, 0.036, 0.189, mossGreen);
  cylinder(journal, 0.04, 0.014, 0, 0.005, 0.005, 0.14, citrusOrange, 10).rotation.x = Math.PI / 2;
  const journalHit = makeHitSphere(journal, 0.18);
  journal.position.copy(journalHome);

  const itemsList = [
    {
      id: 'water', title: 'Chamomile Tea', subtitle: 'Calming infusion', icon: '🍵',
      mesh: cup, hitMesh: cupHit, homePos: tableGrip.clone(),
      approachPose: computePickBasePose(tableGrip, Math.PI), slotPos: rec.completedSlots[0],
      palette: [126, 188, 138], warmPalette: [242, 178, 84], delivered: false
    },
    {
      id: 'medicine', title: 'Lavender Bundle', subtitle: 'Sensory calm', icon: '🌿',
      mesh: lavender, hitMesh: lavHit, homePos: lavHome.clone(),
      approachPose: computePickBasePose(lavHome, Math.PI), slotPos: rec.completedSlots[1],
      palette: [156, 132, 198], warmPalette: [232, 158, 188], delivered: false
    },
    {
      id: 'apple', title: 'Sun Citrus', subtitle: 'Fresh vitality', icon: '🍊',
      mesh: citrus, hitMesh: citrusHit, homePos: citrusHome.clone(),
      approachPose: computePickBasePose(citrusHome, 0), slotPos: rec.completedSlots[2],
      palette: [238, 146, 68], warmPalette: [248, 168, 78], delivered: false
    },
    {
      id: 'book', title: 'Nature Journal', subtitle: 'Mindful reflection', icon: '📓',
      mesh: journal, hitMesh: journalHit, homePos: journalHome.clone(),
      approachPose: computePickBasePose(journalHome, 0), slotPos: rec.completedSlots[3],
      palette: [118, 168, 128], warmPalette: [238, 182, 102], delivered: false
    }
  ];
  const items = Object.fromEntries(itemsList.map((entry) => [entry.id, entry]));

  let lampOn = true;
  let ambienceMode = 'day';
  function applyLamp() {
    const base = ambienceMode === 'night' ? 2.6 : ambienceMode === 'sunset' ? 1.95 : 1.15;
    lampLight.intensity = lampOn ? base : 0;
    lampShadeMat.emissiveIntensity = lampOn ? (ambienceMode === 'night' ? 0.98 : 0.65) : 0.08;
  }

  function setAmbience(mode) {
    ambienceMode = mode;
    if (mode === 'day') {
      skyGlassMat.color.setHex(0xc4e2dc);
      skyGlassMat.emissive.setHex(0x628c84);
      pondWaterMat.emissiveIntensity = 0.28;
    } else if (mode === 'sunset') {
      skyGlassMat.color.setHex(0xf2c59f);
      skyGlassMat.emissive.setHex(0xb87048);
      pondWaterMat.emissiveIntensity = 0.38;
    } else {
      skyGlassMat.color.setHex(0x283e4a);
      skyGlassMat.emissive.setHex(0x162833);
      pondWaterMat.emissiveIntensity = 0.52;
    }
    applyLamp();
  }
  setAmbience('day');

  const interactables = [
    ...itemsList.map((item) => ({ type: 'item', id: item.id, title: item.title, mesh: item.hitMesh, anchor: item.mesh })),
    { type: 'recipient', id: 'recipient', title: 'Garden Guest', mesh: rec.recipientHit, anchor: rec.head },
    { type: 'lamp', id: 'lamp', title: 'Garden Lantern', mesh: lampHit, anchor: lampShade },
    { type: 'dock', id: 'dock', title: 'Solar Dock', mesh: dockHit, anchor: dockPad },
    { type: 'window', id: 'window', title: 'Conservatory Sky', mesh: glassBack, anchor: glassBack }
  ];

  let simTime = 0;
  function update(dt, robotWorldPos, careCount = 0) {
    simTime += dt;
    for (const fl of swayFlora) {
      fl.mesh.position.x = fl.baseX + Math.sin(simTime * 1.5 + fl.phase) * 0.018;
    }
    pondWater.position.y = 0.14 + Math.sin(simTime * 2.2) * 0.003;
    teaSurface.position.y = 0.044 + Math.sin(simTime * 3.1) * 0.0012;
    dockRingMat.emissiveIntensity = 0.65 + Math.sin(simTime * 2.3) * 0.25;
    rec.updateRecipient(dt, simTime, robotWorldPos, careCount);
  }

  return {
    mapId: 'garden',
    mapTitle: 'HEALING COURTYARD',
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
    dockPose: { x: -3.50, z: 1.98, yaw: Math.PI * 0.68 },
    kettleSteamOrigin,
    pondMistOrigin: v(pondX, 0.22, pondZ),
    skyPalette: { day: 0xd9e6da, sunset: 0xe7d2be, night: 0x1d2d2a },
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
