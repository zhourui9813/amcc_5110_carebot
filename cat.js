window.CareBot = window.CareBot || {};

// Playful 3D Therapy Cat companion for all 3 CareBot maps.
// Supports autonomous strolling, chasing the right-click green laser pointer,
// startle hops when CareBot drives too fast nearby, and [F] / Puppet petting
// that sends the happy cat over to comfort the seated recipient!
CareBot.createTherapyCat = function (T, room, theme = 'home') {
  const rootGroup = room.rootGroup;
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.78, ...extra });

  const palettes = {
    home: { coat: 0xe2883e, stripe: 0xc26824, belly: 0xfaf0dc, collar: 0x357a6b },
    clinic: { coat: 0xeddac0, stripe: 0xd4bc9c, belly: 0xffffff, collar: 0x3d9990 },
    garden: { coat: 0xd97b45, stripe: 0x5c493e, belly: 0xfbf4e6, collar: 0x679452 }
  };
  const pal = palettes[theme] || palettes.home;

  const coatMat = mat(pal.coat);
  const stripeMat = mat(pal.stripe);
  const bellyMat = mat(pal.belly);
  const collarMat = mat(pal.collar, { roughness: 0.5 });
  const bellMat = mat(0xf2c654, { roughness: 0.28, metalness: 0.65 });
  const noseMat = mat(0xe88b96, { roughness: 0.6 });
  const darkMat = mat(0x2b2220, { roughness: 0.5 });

  const catRoot = new T.Group();
  catRoot.name = 'TherapyCat';
  rootGroup.add(catRoot);

  const bodyRig = new T.Group();
  catRoot.add(bodyRig);

  function addOval(parent, x, y, z, rx, ry, rz, m) {
    const mesh = new T.Mesh(new T.SphereGeometry(1, 20, 14), m);
    mesh.position.set(x, y, z);
    mesh.scale.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Plump torso, belly & tabby back stripes
  const torso = addOval(bodyRig, 0, 0.16, 0, 0.105, 0.095, 0.175, coatMat);
  addOval(bodyRig, 0, 0.135, 0.04, 0.082, 0.072, 0.135, bellyMat);
  addOval(bodyRig, 0, 0.242, -0.02, 0.068, 0.018, 0.032, stripeMat);
  addOval(bodyRig, 0, 0.238, -0.08, 0.062, 0.016, 0.028, stripeMat);

  // Collar & golden bell
  const collar = new T.Mesh(new T.TorusGeometry(0.076, 0.013, 8, 24), collarMat);
  collar.position.set(0, 0.21, 0.135);
  collar.rotation.x = Math.PI * 0.36;
  bodyRig.add(collar);
  addOval(bodyRig, 0, 0.165, 0.185, 0.018, 0.018, 0.018, bellMat);

  // Expressive Cat Head, Ears, Eyes & Nose
  const headGroup = new T.Group();
  headGroup.position.set(0, 0.265, 0.165);
  bodyRig.add(headGroup);
  addOval(headGroup, 0, 0, 0, 0.088, 0.080, 0.082, coatMat);
  addOval(headGroup, 0, -0.022, 0.058, 0.048, 0.034, 0.038, bellyMat); // Muzzle
  addOval(headGroup, 0, -0.010, 0.086, 0.014, 0.010, 0.010, noseMat);  // Pink nose

  const eyes = [];
  for (const side of [-1, 1]) {
    // Pointed ears
    const ear = new T.Mesh(new T.ConeGeometry(0.036, 0.072, 12), coatMat);
    ear.position.set(side * 0.052, 0.078, -0.005);
    ear.rotation.z = -side * 0.26;
    ear.rotation.x = 0.15;
    ear.castShadow = true;
    headGroup.add(ear);

    const innerEar = new T.Mesh(new T.ConeGeometry(0.020, 0.046, 10), noseMat);
    innerEar.position.set(side * 0.052, 0.075, 0.008);
    innerEar.rotation.z = -side * 0.26;
    innerEar.rotation.x = 0.18;
    headGroup.add(innerEar);

    const eye = addOval(headGroup, side * 0.036, 0.012, 0.072, 0.013, 0.015, 0.008, darkMat);
    eyes.push(eye);
  }

  // Four articulated stubby legs
  const legs = [];
  for (const [lx, lz, phase] of [
    [-0.062, 0.105, 0],
    [0.062, 0.105, Math.PI],
    [-0.062, -0.105, Math.PI],
    [0.062, -0.105, 0]
  ]) {
    const legPivot = new T.Group();
    legPivot.position.set(lx, 0.11, lz);
    bodyRig.add(legPivot);
    const legMesh = new T.Mesh(new T.CapsuleGeometry(0.026, 0.065, 5, 10), coatMat);
    legMesh.position.y = -0.048;
    legMesh.castShadow = true;
    legPivot.add(legMesh);
    addOval(legPivot, 0, -0.092, 0.012, 0.028, 0.018, 0.034, bellyMat);
    legs.push({ pivot: legPivot, phase });
  }

  // Curved wagging tail
  const tailPivot = new T.Group();
  tailPivot.position.set(0, 0.19, -0.16);
  bodyRig.add(tailPivot);
  const tailSeg1 = new T.Mesh(new T.CapsuleGeometry(0.018, 0.12, 5, 10), coatMat);
  tailSeg1.position.set(0, 0.06, -0.045);
  tailSeg1.rotation.x = -0.65;
  tailSeg1.castShadow = true;
  tailPivot.add(tailSeg1);
  addOval(tailPivot, 0, 0.125, -0.09, 0.022, 0.022, 0.022, stripeMat);

  // Invisible click/hover hit sphere
  const hitMesh = new T.Mesh(
    new T.SphereGeometry(0.28, 12, 10),
    mat(0xffffff, { transparent: true, opacity: 0 })
  );
  hitMesh.position.set(0, 0.20, 0);
  hitMesh.castShadow = false;
  hitMesh.receiveShadow = false;
  catRoot.add(hitMesh);

  // =========================================================================
  // CAT BEHAVIOR & MOVEMENT LOGIC
  // =========================================================================
  let pos = { x: -0.45, z: 0.35, yaw: 0.8 };
  let state = 'wander'; // 'wander' | 'sit' | 'chase_laser' | 'petted' | 'visit_recipient' | 'startled'
  let stateTimer = 2.0;
  let wanderGoal = { x: 0.45, z: 0.55 };
  let walkCycle = 0;
  let hopY = 0;
  let hopVel = 0;
  let simTime = 0;
  let startleCooldown = 0;

  function isCatClear(x, z) {
    const { bounds, obstacles } = room;
    if (x < bounds.minX + 0.25 || x > bounds.maxX - 0.25 || z < bounds.minZ + 0.25 || z > bounds.maxZ - 0.25) {
      return false;
    }
    for (const obs of obstacles) {
      if (Math.hypot(x - obs.x, z - obs.z) < obs.r + 0.24) return false;
    }
    return true;
  }

  function resolveCatPos(x, z) {
    const { bounds, obstacles } = room;
    let rx = T.MathUtils.clamp(x, bounds.minX + 0.22, bounds.maxX - 0.22);
    let rz = T.MathUtils.clamp(z, bounds.minZ + 0.22, bounds.maxZ - 0.22);
    for (const obs of obstacles) {
      const dx = rx - obs.x;
      const dz = rz - obs.z;
      const d = Math.hypot(dx, dz);
      const minD = obs.r + 0.23;
      if (d < minD) {
        const nx = d > 1e-4 ? dx / d : 0;
        const nz = d > 1e-4 ? dz / d : 1;
        rx = obs.x + nx * minD;
        rz = obs.z + nz * minD;
      }
    }
    return { x: rx, z: rz };
  }

  function pickWanderTarget() {
    for (let attempt = 0; attempt < 16; attempt++) {
      const tx = -3.2 + Math.random() * 5.8;
      const tz = -2.2 + Math.random() * 4.2;
      if (isCatClear(tx, tz)) {
        wanderGoal = { x: tx, z: tz };
        return;
      }
    }
    wanderGoal = { x: 0.2, z: 0.4 };
  }

  function wrapAngle(a) {
    let r = (a + Math.PI) % (Math.PI * 2);
    if (r < 0) r += Math.PI * 2;
    return r - Math.PI;
  }

  function moveToward(tx, tz, maxSpeed, dt) {
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.06) return 0;
    const desiredYaw = Math.atan2(dx, dz);
    pos.yaw += wrapAngle(desiredYaw - pos.yaw) * Math.min(1, dt * 10);
    const step = Math.min(dist, maxSpeed * dt);
    const next = resolveCatPos(pos.x + (dx / dist) * step, pos.z + (dz / dist) * step);
    const actual = Math.hypot(next.x - pos.x, next.z - pos.z);
    pos.x = next.x;
    pos.z = next.z;
    return actual / Math.max(dt, 1e-4);
  }

  function reset() {
    pos = { x: -0.45, z: 0.35, yaw: 0.8 };
    state = 'wander';
    stateTimer = 1.5;
    hopY = 0;
    hopVel = 0;
    pickWanderTarget();
    catRoot.position.set(pos.x, 0, pos.z);
    catRoot.rotation.y = pos.yaw;
  }
  reset();

  const worldPos = v(pos.x, 0.24, pos.z);

  return {
    mesh: catRoot,
    head: headGroup,
    hitMesh,
    get state() { return state; },
    get position() {
      worldPos.set(pos.x, 0.26 + hopY, pos.z);
      return worldPos;
    },
    reset,

    pet() {
      state = 'petted';
      stateTimer = 1.9;
      hopVel = 1.1;
      return v(pos.x, 0.34, pos.z);
    },

    update(dt, robotWorldPos, robotSpeed = 0, laserPoint = null) {
      simTime += dt;
      if (startleCooldown > 0) startleCooldown -= dt;
      let event = null;
      let currentSpeed = 0;

      // Gravity for playful hops / startle jumps
      if (hopY > 0 || hopVel !== 0) {
        hopY += hopVel * dt;
        hopVel -= 9.2 * dt;
        if (hopY <= 0) {
          hopY = 0;
          hopVel = 0;
        }
      }

      // Check startle if robot speeds right into the cat!
      if (
        robotWorldPos &&
        state !== 'petted' &&
        startleCooldown <= 0 &&
        robotSpeed > 1.52 &&
        Math.hypot(robotWorldPos.x - pos.x, robotWorldPos.z - pos.z) < 0.62
      ) {
        state = 'startled';
        stateTimer = 0.9;
        startleCooldown = 3.2;
        hopVel = 2.05;
        const awayX = pos.x - robotWorldPos.x;
        const awayZ = pos.z - robotWorldPos.z;
        const len = Math.max(0.01, Math.hypot(awayX, awayZ));
        wanderGoal = resolveCatPos(pos.x + (awayX / len) * 1.35, pos.z + (awayZ / len) * 1.35);
        event = { type: 'startled', position: v(pos.x, 0.42, pos.z) };
      }

      // Priority 1: Chase right-click green laser pointer!
      if (laserPoint && state !== 'petted' && state !== 'startled') {
        state = 'chase_laser';
        currentSpeed = moveToward(laserPoint.x, laserPoint.z, 2.55, dt);
        const dLaser = Math.hypot(laserPoint.x - pos.x, laserPoint.z - pos.z);
        if (dLaser < 0.20 && hopY === 0) {
          hopVel = 1.25; // Cute pounce hop on the laser dot!
        }
      } else if (state === 'chase_laser' && !laserPoint) {
        state = 'sit';
        stateTimer = 1.8;
      } else if (state === 'startled') {
        currentSpeed = moveToward(wanderGoal.x, wanderGoal.z, 2.6, dt);
        stateTimer -= dt;
        if (stateTimer <= 0) {
          state = 'sit';
          stateTimer = 1.5;
        }
      } else if (state === 'petted') {
        stateTimer -= dt;
        // Turn affectionately toward robot
        if (robotWorldPos) {
          const dyaw = Math.atan2(robotWorldPos.x - pos.x, robotWorldPos.z - pos.z);
          pos.yaw += wrapAngle(dyaw - pos.yaw) * Math.min(1, dt * 8);
        }
        if (stateTimer <= 0) {
          state = 'visit_recipient';
          stateTimer = 4.5;
        }
      } else if (state === 'visit_recipient') {
        const rx = room.delivery.x + 0.12;
        const rz = room.delivery.z + 0.18;
        currentSpeed = moveToward(rx, rz, 1.45, dt);
        stateTimer -= dt;
        if (Math.hypot(rx - pos.x, rz - pos.z) < 0.22 || stateTimer <= 0) {
          room.triggerRecipientWave?.();
          event = { type: 'cuddle_recipient', position: v(pos.x, 0.36, pos.z) };
          state = 'sit';
          stateTimer = 3.2;
        }
      } else if (state === 'sit') {
        stateTimer -= dt;
        if (stateTimer <= 0) {
          state = 'wander';
          stateTimer = 4.0 + Math.random() * 2.5;
          pickWanderTarget();
        }
      } else {
        // 'wander'
        currentSpeed = moveToward(wanderGoal.x, wanderGoal.z, 0.65, dt);
        stateTimer -= dt;
        if (currentSpeed < 0.05 || stateTimer <= 0) {
          state = 'sit';
          stateTimer = 2.2 + Math.random() * 2.2;
        }
      }

      // Animate legs, body crouch/bounce, blinking & wagging tail
      walkCycle += (0.8 + currentSpeed * 9.5) * dt;
      const stride = Math.min(0.65, currentSpeed * 0.32);
      for (const leg of legs) {
        leg.pivot.rotation.x = Math.sin(walkCycle + leg.phase) * stride;
      }

      const isSitting = state === 'sit' || state === 'petted';
      bodyRig.position.y = hopY + (isSitting ? -0.025 : Math.abs(Math.sin(walkCycle)) * stride * 0.03);
      torso.rotation.x = state === 'petted' ? -0.14 : isSitting ? -0.18 : 0;
      headGroup.rotation.x = state === 'petted' ? -0.28 : isSitting ? 0.08 : 0;

      const tailSpeed = state === 'chase_laser' || state === 'petted' ? 11.0 : 3.4;
      const tailAmp = state === 'chase_laser' || state === 'petted' ? 0.52 : 0.24;
      tailPivot.rotation.y = Math.sin(simTime * tailSpeed) * tailAmp;

      const blink = (simTime + 1.2) % 3.9 > 3.76;
      for (const eye of eyes) eye.scale.y = blink || state === 'petted' ? 0.003 : 0.015;

      catRoot.position.set(pos.x, 0, pos.z);
      catRoot.rotation.y = pos.yaw;
      return event;
    }
  };
};
