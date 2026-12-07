window.CareBot = window.CareBot || {};

// Substantially expanded for Final Project (CareBot v3 — Interactive Care Game).
// Combines obstacle-aware A* pathfinding, WASD velocity driving, 4 care tasks per map,
// real-time 7-DOF IK, liquid slosh & floor spill/mop physics, Therapy Cat petting,
// and direct [Tab] 7-DOF Arm Puppet Mode with Recipient High-Five interaction.
CareBot.steps = [
  { id: 'APPROACH_TABLE', title: 'Approach care item', text: 'Navigate smoothly across the suite toward the selected need.', seconds: 2.35 },
  { id: 'REACH', title: 'Align & reach', text: 'The 7-DOF arm aligns gently with the object using inverse kinematics.', seconds: 1.35 },
  { id: 'GRASP', title: 'Take gentle hold', text: 'Articulated fingers close smoothly around the care item.', seconds: 0.82 },
  { id: 'LIFT', title: 'Lift & stabilize', text: 'The item is raised upright into a balanced carrying posture.', seconds: 1.18 },
  { id: 'APPROACH_PERSON', title: 'Carry across room', text: 'CareBot crosses the room and slows respectfully near the person.', seconds: 3.15 },
  { id: 'DELIVER', title: 'Offer with patience', text: 'CareBot waits for the person’s hand before releasing its grip.', seconds: 2.85 }
];

CareBot.createTask = function (T, scene, initialRoom, robot, notify) {
  let room = initialRoom;
  const upright = new T.Quaternion();
  const worldRotation = new T.Quaternion();
  const hand = robot.getEndEffectorTransform('right');
  const tempVec = new T.Vector3();
  const handWorld = new T.Vector3();
  const shoulderWorld = new T.Vector3();

  const ease = (t) => {
    const n = T.MathUtils.clamp(t, 0, 1);
    return n * n * (3 - 2 * n);
  };

  const wrapAngle = (a) => {
    let r = (a + Math.PI) % (Math.PI * 2);
    if (r < 0) r += Math.PI * 2;
    return r - Math.PI;
  };

  const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * t;

  // =========================================================================
  // 1. OBSTACLE COLLISION & A* FLOOR PATHFINDER
  // =========================================================================
  const ROBOT_RADIUS = 0.35;
  const GRID_STEP = 0.26;

  function isPointClear(x, z, padding = ROBOT_RADIUS, ignoreGoal = null) {
    const { bounds, obstacles } = room;
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return false;
    for (const obs of obstacles) {
      if (ignoreGoal && Math.hypot(ignoreGoal.x - obs.x, ignoreGoal.z - obs.z) < obs.r + padding + 0.12) {
        if (Math.hypot(x - ignoreGoal.x, z - ignoreGoal.z) < 0.38) continue;
      }
      if (Math.hypot(x - obs.x, z - obs.z) < obs.r + padding) return false;
    }
    return true;
  }

  function resolveCollision(x, z) {
    const { bounds, obstacles } = room;
    let rx = T.MathUtils.clamp(x, bounds.minX, bounds.maxX);
    let rz = T.MathUtils.clamp(z, bounds.minZ, bounds.maxZ);
    let bumped = false;
    if (rx !== x || rz !== z) bumped = true;
    for (let pass = 0; pass < 2; pass++) {
      for (const obs of obstacles) {
        const dx = rx - obs.x;
        const dz = rz - obs.z;
        const dist = Math.hypot(dx, dz);
        const minDist = obs.r + ROBOT_RADIUS;
        if (dist < minDist) {
          bumped = true;
          const nx = dist > 1e-4 ? dx / dist : 0;
          const nz = dist > 1e-4 ? dz / dist : 1;
          rx = obs.x + nx * minDist;
          rz = obs.z + nz * minDist;
        }
      }
      rx = T.MathUtils.clamp(rx, bounds.minX, bounds.maxX);
      rz = T.MathUtils.clamp(rz, bounds.minZ, bounds.maxZ);
    }
    return { x: rx, z: rz, bumped };
  }

  function segmentClear(ax, az, bx, bz, goal) {
    const dist = Math.hypot(bx - ax, bz - az);
    const samples = Math.max(2, Math.ceil(dist / 0.12));
    for (let i = 1; i < samples; i++) {
      const t = i / samples;
      if (!isPointClear(ax + (bx - ax) * t, az + (bz - az) * t, ROBOT_RADIUS + 0.02, goal)) return false;
    }
    return true;
  }

  function computePath(startPose, goalPose) {
    const { bounds } = room;
    const goal = resolveCollision(goalPose.x, goalPose.z);
    if (Math.hypot(goal.x - startPose.x, goal.z - startPose.z) < 0.08) {
      return [{ x: goal.x, z: goal.z }];
    }
    if (segmentClear(startPose.x, startPose.z, goal.x, goal.z, goal)) {
      return [{ x: goal.x, z: goal.z }];
    }

    const cols = Math.floor((bounds.maxX - bounds.minX) / GRID_STEP) + 1;
    const rows = Math.floor((bounds.maxZ - bounds.minZ) / GRID_STEP) + 1;
    const toCell = (x, z) => ({
      c: T.MathUtils.clamp(Math.round((x - bounds.minX) / GRID_STEP), 0, cols - 1),
      r: T.MathUtils.clamp(Math.round((z - bounds.minZ) / GRID_STEP), 0, rows - 1)
    });
    const toWorld = (c, r) => ({
      x: bounds.minX + c * GRID_STEP,
      z: bounds.minZ + r * GRID_STEP
    });
    const sCell = toCell(startPose.x, startPose.z);
    const gCell = toCell(goal.x, goal.z);
    const key = (c, r) => r * cols + c;

    const gScore = new Float32Array(cols * rows).fill(Infinity);
    const parent = new Int32Array(cols * rows).fill(-1);
    const closed = new Uint8Array(cols * rows);
    const open = [key(sCell.c, sCell.r)];
    gScore[key(sCell.c, sCell.r)] = 0;

    let bestNode = key(sCell.c, sCell.r);
    let bestDist = Infinity;
    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]
    ];

    while (open.length > 0) {
      let bestIdx = 0;
      let bestF = Infinity;
      for (let i = 0; i < open.length; i++) {
        const id = open[i];
        const c = id % cols;
        const r = (id - c) / cols;
        const f = gScore[id] + Math.hypot(c - gCell.c, r - gCell.r);
        if (f < bestF) {
          bestF = f;
          bestIdx = i;
        }
      }
      const current = open.splice(bestIdx, 1)[0];
      if (closed[current]) continue;
      closed[current] = 1;

      const cc = current % cols;
      const cr = (current - cc) / cols;
      const dGoal = Math.hypot(cc - gCell.c, cr - gCell.r);
      if (dGoal < bestDist) {
        bestDist = dGoal;
        bestNode = current;
      }
      if (cc === gCell.c && cr === gCell.r) {
        bestNode = current;
        break;
      }

      for (const [dc, dr, cost] of dirs) {
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nid = key(nc, nr);
        if (closed[nid]) continue;
        const wp = toWorld(nc, nr);
        if (!(nc === gCell.c && nr === gCell.r) && !isPointClear(wp.x, wp.z, ROBOT_RADIUS + 0.02, goal)) continue;
        const tentative = gScore[current] + cost;
        if (tentative < gScore[nid]) {
          gScore[nid] = tentative;
          parent[nid] = current;
          open.push(nid);
        }
      }
    }

    const raw = [];
    let cur = bestNode;
    while (cur !== -1 && cur !== key(sCell.c, sCell.r)) {
      const c = cur % cols;
      const r = (cur - c) / cols;
      raw.push(toWorld(c, r));
      cur = parent[cur];
    }
    raw.reverse();
    raw.push({ x: goal.x, z: goal.z });

    const smoothed = [];
    let anchor = { x: startPose.x, z: startPose.z };
    let idx = 0;
    while (idx < raw.length) {
      let furthest = idx;
      for (let probe = raw.length - 1; probe > idx; probe--) {
        if (segmentClear(anchor.x, anchor.z, raw[probe].x, raw[probe].z, goal)) {
          furthest = probe;
          break;
        }
      }
      smoothed.push(raw[furthest]);
      anchor = raw[furthest];
      idx = furthest + 1;
    }
    return smoothed;
  }

  // =========================================================================
  // 2. GAMEPLAY & HYBRID TASK STATE
  // =========================================================================
  let state = 'IDLE';
  let index = -1;
  let elapsed = 0;
  let successTime = 0;
  let simClock = 0;

  let selectedItemId = 'water';
  let activeItem = room.items.water;
  let carriedItem = null;
  let heldByRecipient = null;
  let owner = 'table';

  let controlMode = 'hybrid';
  let robotPose = { ...room.dockPose };
  let linearSpeed = 0;
  let prevLinearSpeed = 0;
  let angularSpeed = 0;
  let navSpeed = 0;
  let inCareZone = false;
  let waveTimer = 0;

  // Feature 1: Cat Petting state
  let petTimer = 0;
  let petCooldown = 0;

  // Feature 2: Liquid Slosh, Spill Puddles & [Q] Mop Mode
  let sloshEnergy = 0;
  let spillCooldown = 0;
  let spilledThisCarry = false;
  let mopMode = false;
  let careBonus = 0;

  // Feature 3: [Tab] 7-DOF Arm Puppet Mode & High-Five
  let puppetMode = false;
  const puppetTarget = new T.Vector3();
  const puppetSmoothed = new T.Vector3();
  let puppetDepthOffset = 0;
  let puppetClosure = 0.12;
  let highFiveCooldown = 0;

  // Event queue consumed by p5.js for floating popups & particle bursts
  const gameEvents = [];
  function pushEvent(type, position, text, palette) {
    if (!position) return;
    gameEvents.push({ type, position: position.clone(), text, palette });
  }

  // Waypoint navigation
  let navWaypoints = [];
  let navFinalYaw = null;
  let navCallback = null;
  let navStallTime = 0;
  let clickBeacon = null;

  let alignStartPose = null;
  let alignGoalPose = null;
  const graspWorldTarget = new T.Vector3();
  const keys = new Set();

  function getSelectedItem() {
    return room.items[selectedItemId] || room.items.water;
  }

  function countDelivered() {
    return room.itemsList.filter((it) => it.delivered).length;
  }

  function transferItem(item, parent, nextOwner) {
    parent.attach(item.mesh);
    if (item.id === 'water' || item === activeItem) {
      owner = nextOwner;
    }
  }

  function parkPreviousRecipientItem() {
    if (heldByRecipient && heldByRecipient !== activeItem) {
      (room.rootGroup || scene).add(heldByRecipient.mesh);
      heldByRecipient.mesh.position.copy(heldByRecipient.slotPos);
      heldByRecipient.mesh.quaternion.identity();
      heldByRecipient = null;
    }
  }

  function updateStatusLights() {
    if (mopMode) {
      robot.setStatusColor?.(0x45e0c8, 0.95);
    } else if (puppetMode) {
      robot.setStatusColor?.(0xe89c52, 0.92);
    } else if (state === 'DELIVER' || state === 'SUCCESS') {
      robot.setStatusColor?.(0xf4a54b, 0.95);
    } else if (state === 'REACH' || state === 'GRASP' || state === 'LIFT') {
      robot.setStatusColor?.(0x63c995, 0.85);
    } else if (inCareZone) {
      robot.setStatusColor?.(0xe8b468, 0.85);
    } else {
      robot.setStatusColor?.(0x5ec6d4, 0.78);
    }
  }

  function notifyUI(customHint) {
    notify(state, index, {
      selectedItem: getSelectedItem(),
      activeItem,
      carriedItem,
      deliveredCount: countDelivered(),
      totalCount: room.itemsList.length,
      careBonus,
      mopMode,
      puppetMode,
      puddleCount: room.puddles?.length || 0,
      inCareZone,
      controlMode,
      nearby: getNearbyPrompt(),
      customHint
    });
  }

  function enter(nextIndex, customHint) {
    index = nextIndex;
    elapsed = 0;
    state = index < 0 ? 'IDLE' : CareBot.steps[index]?.id ?? 'SUCCESS';
    updateStatusLights();
    notifyUI(customHint);
  }

  // =========================================================================
  // 3. PROXIMITY & CONTEXTUAL PROMPTS
  // =========================================================================
  function getNearbyPrompt() {
    if (puppetMode) {
      if (room.isHighFiveReady && !carriedItem) {
        return {
          type: 'high_five',
          target: room.recipient,
          label: '✋ Move hand to palm for HIGH-FIVE!'
        };
      }
      return null;
    }
    if (state === 'REACH' || state === 'GRASP' || state === 'LIFT' || state === 'DELIVER' || petTimer > 0) {
      return null;
    }
    if (room.puddles?.length && !mopMode) {
      for (const p of room.puddles) {
        if (Math.hypot(robotPose.x - p.x, robotPose.z - p.z) < 1.25) {
          return {
            type: 'mop',
            worldPos: new T.Vector3(p.x, 0.14, p.z),
            label: '[Q] Toggle Mop Mode to clean spill'
          };
        }
      }
    }
    if (room.cat && petCooldown <= 0) {
      const cp = room.cat.position;
      if (Math.hypot(robotPose.x - cp.x, robotPose.z - cp.z) < 1.25 && !carriedItem) {
        return {
          type: 'cat',
          target: room.cat.head,
          label: '[F / Click] Pet Therapy Cat'
        };
      }
    }
    if (carriedItem) {
      const distPerson = Math.hypot(robotPose.x - room.delivery.x, robotPose.z - room.delivery.z);
      if (distPerson < 1.55) {
        return {
          type: 'deliver',
          target: room.recipient,
          item: carriedItem,
          label: `[E / Click] Offer ${carriedItem.title}`
        };
      }
      return null;
    }
    let best = null;
    let bestDist = 1.38;
    for (const item of room.itemsList) {
      if (item.delivered) continue;
      const d = Math.hypot(robotPose.x - item.homePos.x, robotPose.z - item.homePos.z);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    if (best) {
      return {
        type: 'pickup',
        target: best.mesh,
        item: best,
        label: `[E / Click] Pick up ${best.title}`
      };
    }
    const distPerson = Math.hypot(robotPose.x - room.delivery.x, robotPose.z - room.delivery.z);
    if (distPerson < 1.65) {
      return {
        type: 'greet',
        target: room.recipient,
        label: '[Tab] High-Five · [G] Wave'
      };
    }
    return null;
  }

  // =========================================================================
  // 4. ROBOT POSE, IK, PETTING & PUPPET ARM EXECUTION
  // =========================================================================
  function keepCarriedItemLevel() {
    if (carriedItem) {
      hand.getWorldQuaternion(worldRotation);
      carriedItem.mesh.quaternion.copy(worldRotation.invert()).multiply(upright);
    }
  }

  function applyPuppetArm(dt) {
    // Compute shoulder anchor in world space
    shoulderWorld.set(-0.24, 1.05, 0.12).applyAxisAngle(new T.Vector3(0, 1, 0), robotPose.yaw);
    shoulderWorld.x += robotPose.x;
    shoulderWorld.z += robotPose.z;

    // Clamp puppetTarget inside comfortable 7-DOF reach envelope
    const offset = puppetTarget.clone().sub(shoulderWorld);
    const len = offset.length();
    if (len > 0.78) offset.setLength(0.78);
    if (len < 0.20) offset.setLength(0.20);
    const clamped = shoulderWorld.add(offset);
    clamped.y = T.MathUtils.clamp(clamped.y, 0.24, 1.38);

    // Soft magnetic snap toward nearby Care Items, Cat Head, or Recipient High-Five Palm!
    if (!carriedItem) {
      if (room.isHighFiveReady && room.highFivePos && clamped.distanceTo(room.highFivePos) < 0.28) {
        clamped.lerp(room.highFivePos, 0.65);
      } else if (room.cat && clamped.distanceTo(room.cat.position) < 0.28) {
        clamped.lerp(room.cat.position.clone().add(new T.Vector3(0, 0.08, 0)), 0.55);
      } else {
        for (const it of room.itemsList) {
          if (!it.delivered && clamped.distanceTo(it.homePos) < 0.24) {
            clamped.lerp(it.homePos, 0.62);
            break;
          }
        }
      }
    } else if (clamped.distanceTo(room.delivery) < 0.30) {
      clamped.lerp(room.delivery, 0.60);
    }

    puppetSmoothed.lerp(clamped, Math.min(1, dt * 14));

    // Crouch torso slightly when reaching down low (e.g. petting the cat!)
    const lowCrouch = T.MathUtils.clamp((0.68 - puppetSmoothed.y) / 0.42, 0, 0.78);
    robot.pose('hover', 'offer', 0.4, puppetClosure, 0.5);
    robot.setTorsoCrouch?.(lowCrouch);
    robot.solveRightArmIK?.(puppetSmoothed, 1, 10);
    robot.setRightHandClosure?.(puppetClosure);
    robot.lookAtWorld?.(puppetSmoothed, dt, 0.95);
    keepCarriedItemLevel();

    // Check High-Five palm contact!
    hand.getWorldPosition(handWorld);
    if (!carriedItem && room.isHighFiveReady && room.highFivePos && highFiveCooldown <= 0) {
      if (handWorld.distanceTo(room.highFivePos) < 0.17) {
        highFiveCooldown = 2.2;
        careBonus += 15;
        room.triggerRecipientWave?.();
        pushEvent('high_five', room.highFivePos, '✋ HIGH-FIVE! +Care Bond!', [248, 184, 70]);
        notifyUI('✋ High-Five! Warm human–robot connection!');
      }
    }

    // Check Puppet Cat Petting contact!
    if (!carriedItem && room.cat && petCooldown <= 0) {
      if (handWorld.distanceTo(room.cat.position) < 0.20) {
        petCooldown = 2.8;
        careBonus += 10;
        const pPos = room.cat.pet();
        pushEvent('pet_cat', pPos, '♥ Purr Therapy!', [244, 128, 148]);
        notifyUI('🐾 You petted the Therapy Cat!');
      }
    }
  }

  function applyManipulatorState(t, dt = 0.016) {
    if (petTimer > 0 && room.cat) {
      const env = Math.sin(Math.min(1, petTimer / 1.75) * Math.PI);
      const catPos = room.cat.position;
      const faceYaw = Math.atan2(catPos.x - robotPose.x, catPos.z - robotPose.z);
      robotPose.yaw = lerpAngle(robotPose.yaw, faceYaw, Math.min(1, dt * 8));
      robot.setBasePose(robotPose);
      robot.pose('rest', 'pick', env, 0.12, 0.9);
      robot.setTorsoCrouch?.(env * 0.85);
      const strokePos = catPos.clone().add(new T.Vector3(Math.sin(simClock * 9) * 0.04, 0.08, 0));
      robot.solveRightArmIK?.(strokePos, env, 8);
      robot.lookAtWorld?.(catPos, dt, 1);
      keepCarriedItemLevel();
      return;
    }

    robot.setTorsoCrouch?.(0);

    if (puppetMode && state !== 'REACH' && state !== 'GRASP' && state !== 'LIFT' && state !== 'DELIVER') {
      applyPuppetArm(dt);
      return;
    }

    const pose = (from, to, mix, closure, attention) =>
      robot.pose(from, to, ease(mix), closure, attention);

    switch (state) {
      case 'IDLE':
        if (carriedItem) pose('carry', 'carry', 0, 0.78, 0.35);
        else pose('rest', 'rest', 0, 0.1, 0);
        break;

      case 'APPROACH_TABLE':
        pose('rest', 'rest', 0, 0.1, ease(t) * 0.75);
        robot.lookAtWorld?.(activeItem.homePos, dt, 0.85);
        break;

      case 'REACH': {
        if (alignStartPose && alignGoalPose) {
          const aMix = ease(Math.min(1, t / 0.55));
          robotPose.x = T.MathUtils.lerp(alignStartPose.x, alignGoalPose.x, aMix);
          robotPose.z = T.MathUtils.lerp(alignStartPose.z, alignGoalPose.z, aMix);
          robotPose.yaw = lerpAngle(alignStartPose.yaw, alignGoalPose.yaw, aMix);
          robot.setBasePose(robotPose);
        }
        if (t < 0.62) {
          pose('rest', 'hover', t / 0.62, 0.04, 1);
        } else {
          const sub = (t - 0.62) / 0.38;
          pose('hover', 'pick', sub, 0.04, 1);
          robot.solveRightArmIK?.(graspWorldTarget, ease(sub), 8);
        }
        robot.lookAtWorld?.(graspWorldTarget, dt, 1);
        break;
      }

      case 'GRASP':
        pose('pick', 'pick', 0, T.MathUtils.lerp(0.04, 0.78, ease(t)), 1);
        robot.solveRightArmIK?.(graspWorldTarget, 1, 8);
        robot.lookAtWorld?.(graspWorldTarget, dt, 1);
        break;

      case 'LIFT':
        pose('pick', 'carry', t, 0.78, 1 - ease(t) * 0.6);
        robot.solveRightArmIK?.(graspWorldTarget, 1 - ease(Math.min(1, t * 1.4)), 6);
        robot.lookAtWorld?.(room.delivery, dt, ease(t) * 0.6);
        break;

      case 'APPROACH_PERSON':
        pose('carry', 'carry', 0, 0.78, 0.42);
        robot.lookAtWorld?.(room.recipient.getWorldPosition(tempVec), dt, 0.9);
        break;

      case 'DELIVER': {
        if (alignStartPose && alignGoalPose) {
          const aMix = ease(Math.min(1, t / 0.42));
          robotPose.x = T.MathUtils.lerp(alignStartPose.x, alignGoalPose.x, aMix);
          robotPose.z = T.MathUtils.lerp(alignStartPose.z, alignGoalPose.z, aMix);
          robotPose.yaw = lerpAngle(alignStartPose.yaw, alignGoalPose.yaw, aMix);
          robot.setBasePose(robotPose);
        }
        room.poseRecipient(ease((t - 0.12) / 0.40), ease((t - 0.65) / 0.35));
        if (t < 0.53) {
          const sub = t / 0.53;
          pose('carry', 'offer', sub, 0.78, 0.55);
          robot.solveRightArmIK?.(room.delivery, ease(sub), 8);
        } else if (t < 0.72) {
          pose('offer', 'offer', 0, 0.78 * (1 - ease((t - 0.55) / 0.17)), 0.55);
          robot.solveRightArmIK?.(room.delivery, 1 - ease((t - 0.55) / 0.17), 6);
        } else {
          pose('offer', 'rest', (t - 0.72) / 0.28, 0.1, 0.4);
        }
        robot.lookAtWorld?.(room.recipient.getWorldPosition(tempVec), dt, 1);

        if (t >= 0.56 && carriedItem) {
          parkPreviousRecipientItem();
          const delivered = carriedItem;
          const wasLiquidSteady = delivered.id === 'water' && !spilledThisCarry;
          carriedItem = null;
          sloshEnergy = 0;
          delivered.delivered = true;
          heldByRecipient = delivered;
          transferItem(delivered, room.recipientGrip, 'recipient');
          delivered.mesh.position.set(0, 0, 0);
          delivered.mesh.quaternion.identity();
          if (wasLiquidSteady) {
            careBonus += 10;
            pushEvent('steady', room.delivery, '✦ Steady Hand! Zero Spill!', [244, 178, 82]);
          }
        }
        break;
      }

      case 'SUCCESS':
        room.poseRecipient(1, 1);
        pose('rest', 'rest', 0, 0.1, 0.38);
        robot.lookAtWorld?.(room.recipient.getWorldPosition(tempVec), dt, 0.75);
        break;
    }

    if (waveTimer > 0) {
      const env = Math.sin(Math.min(1, waveTimer / 1.8) * Math.PI);
      robot.applyWave?.(env, simClock);
    }

    keepCarriedItemLevel();
  }

  // =========================================================================
  // 5. ACTION TRIGGERS & NAVIGATION
  // =========================================================================
  function beginPickupSequence(item, continueToAutoDeliver = false) {
    if (carriedItem || item.delivered) return;
    puppetMode = false;
    room.setHighFiveInvite?.(false);
    activeItem = item;
    selectedItemId = item.id;
    spilledThisCarry = false;
    sloshEnergy = 0;
    controlMode = continueToAutoDeliver ? 'auto' : 'manual';
    navWaypoints = [];
    navFinalYaw = null;
    navCallback = null;
    linearSpeed = 0;
    angularSpeed = 0;
    navSpeed = 0;
    robot.setChassisTilt?.(0, 0);

    graspWorldTarget.copy(item.homePos);
    alignStartPose = { ...robotPose };
    const distIdeal = Math.hypot(robotPose.x - item.approachPose.x, robotPose.z - item.approachPose.z);
    if (distIdeal < 0.75) {
      alignGoalPose = { ...item.approachPose };
    } else {
      const faceYaw = Math.atan2(item.homePos.x - robotPose.x, item.homePos.z - robotPose.z);
      const lx = -0.28, lz = 0.59;
      const cand = {
        x: item.homePos.x - (lx * Math.cos(faceYaw) + lz * Math.sin(faceYaw)),
        z: item.homePos.z - (-lx * Math.sin(faceYaw) + lz * Math.cos(faceYaw)),
        yaw: faceYaw
      };
      alignGoalPose = isPointClear(cand.x, cand.z, ROBOT_RADIUS * 0.9, cand) ? cand : { ...item.approachPose };
    }
    enter(1);
  }

  function beginDeliverSequence() {
    if (!carriedItem) return;
    puppetMode = false;
    room.setHighFiveInvite?.(false);
    activeItem = carriedItem;
    navWaypoints = [];
    navFinalYaw = null;
    navCallback = null;
    linearSpeed = 0;
    angularSpeed = 0;
    navSpeed = 0;
    robot.setChassisTilt?.(0, 0);
    alignStartPose = { ...robotPose };
    alignGoalPose = { ...room.personApproachPose };
    enter(5);
  }

  function startWaypointNavigation(goalPose, stepIndex, onArrive, showBeacon = false) {
    navWaypoints = computePath(robotPose, goalPose);
    navFinalYaw = typeof goalPose.yaw === 'number' ? goalPose.yaw : null;
    navCallback = onArrive || null;
    navStallTime = 0;
    if (showBeacon && navWaypoints.length) {
      const last = navWaypoints[navWaypoints.length - 1];
      clickBeacon = { position: new T.Vector3(last.x, 0.03, last.z), age: 0 };
    }
    if (stepIndex !== null && stepIndex !== undefined) enter(stepIndex);
    else notifyUI();
  }

  function updateWaypointNavigation(dt) {
    if (!navWaypoints.length && navFinalYaw === null && !navCallback) return false;

    if (navWaypoints.length > 0) {
      const target = navWaypoints[0];
      const dx = target.x - robotPose.x;
      const dz = target.z - robotPose.z;
      const dist = Math.hypot(dx, dz);
      const arrivalThreshold = navWaypoints.length > 1 ? 0.11 : 0.055;

      const distRecipient = Math.hypot(robotPose.x - room.delivery.x, robotPose.z - room.delivery.z);
      inCareZone = distRecipient < 1.85;
      const maxSpeed = inCareZone ? 1.05 : 1.78;

      if (dist > arrivalThreshold && navStallTime < 0.45) {
        const desiredYaw = Math.atan2(dx, dz);
        const yawDiff = Math.abs(wrapAngle(desiredYaw - robotPose.yaw));
        robotPose.yaw = lerpAngle(robotPose.yaw, desiredYaw, Math.min(1, dt * 6.8));
        const turnFactor = Math.max(0.22, Math.cos(Math.min(Math.PI * 0.5, yawDiff)));
        const stepDist = Math.min(dist, maxSpeed * turnFactor * dt);
        const prevX = robotPose.x;
        const prevZ = robotPose.z;
        const resolved = resolveCollision(
          robotPose.x + (dx / dist) * stepDist,
          robotPose.z + (dz / dist) * stepDist
        );
        const moved = Math.hypot(resolved.x - prevX, resolved.z - prevZ);
        if (moved < stepDist * 0.2 && yawDiff < 0.35) navStallTime += dt;
        else navStallTime = 0;
        navSpeed = moved / Math.max(dt, 1e-4);
        robotPose.x = resolved.x;
        robotPose.z = resolved.z;
        robot.setBasePose(robotPose);
        robot.setChassisTilt?.(navSpeed * 0.011, 0);

        tempVec.set(target.x, 1.05, target.z);
        robot.lookAtWorld?.(tempVec, dt, 0.75);
        return true;
      }

      navStallTime = 0;
      navWaypoints.shift();
      if (navWaypoints.length > 0) return true;
    }

    if (navFinalYaw !== null) {
      const diff = wrapAngle(navFinalYaw - robotPose.yaw);
      if (Math.abs(diff) > 0.035) {
        robotPose.yaw = lerpAngle(robotPose.yaw, navFinalYaw, Math.min(1, dt * 8.5));
        robot.setBasePose(robotPose);
        return true;
      }
      robotPose.yaw = navFinalYaw;
      robot.setBasePose(robotPose);
      navFinalYaw = null;
    }

    navSpeed = 0;
    robot.setChassisTilt?.(0, 0);
    const done = navCallback;
    navCallback = null;
    if (done) done();
    return false;
  }

  // =========================================================================
  // 6. MANUAL DRIVING + LIQUID SLOSH & PUDDLE SLIP PHYSICS
  // =========================================================================
  function updateManualDriving(dt) {
    const canDrive = state === 'IDLE' || state === 'SUCCESS' || state === 'APPROACH_TABLE' || state === 'APPROACH_PERSON';
    if (!canDrive || petTimer > 0) return false;

    const forwardInput = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
                         (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const turnInput = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
                      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);

    if (forwardInput !== 0 || turnInput !== 0) {
      if (navWaypoints.length > 0 || navFinalYaw !== null || navCallback !== null || controlMode === 'auto') {
        navWaypoints = [];
        navFinalYaw = null;
        navCallback = null;
        controlMode = 'manual';
        if (state === 'APPROACH_TABLE') enter(-1);
        else if (state === 'SUCCESS') {
          state = 'IDLE';
          index = -1;
        }
      }
    }

    const distRecipient = Math.hypot(robotPose.x - room.delivery.x, robotPose.z - room.delivery.z);
    const prevCareZone = inCareZone;
    inCareZone = distRecipient < 1.85;

    const boost = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !inCareZone ? 1.52 : 1.0;
    const maxLin = (inCareZone ? 0.95 : 1.85) * boost;
    const maxAng = inCareZone ? 1.80 : 2.55;

    prevLinearSpeed = linearSpeed;
    linearSpeed = T.MathUtils.lerp(linearSpeed, forwardInput * maxLin, Math.min(1, dt * 8.5));
    angularSpeed = T.MathUtils.lerp(angularSpeed, turnInput * maxAng, Math.min(1, dt * 10.0));

    let bumpedObstacle = false;

    if (Math.abs(linearSpeed) > 0.008 || Math.abs(angularSpeed) > 0.008) {
      // Slippery wobble if driving fast over an uncleaned puddle without Mop Mode!
      let slipYaw = 0;
      if (!mopMode && room.puddles?.length && Math.abs(linearSpeed) > 0.65) {
        for (const p of room.puddles) {
          if (Math.hypot(robotPose.x - p.x, robotPose.z - p.z) < 0.48) {
            slipYaw = Math.sin(simClock * 22) * 1.35 * dt;
            break;
          }
        }
      }

      robotPose.yaw = wrapAngle(robotPose.yaw + angularSpeed * dt + slipYaw);
      const nextX = robotPose.x + Math.sin(robotPose.yaw) * linearSpeed * dt;
      const nextZ = robotPose.z + Math.cos(robotPose.yaw) * linearSpeed * dt;
      const resolved = resolveCollision(nextX, nextZ);
      bumpedObstacle = resolved.bumped && Math.abs(linearSpeed) > 0.85;
      robotPose.x = resolved.x;
      robotPose.z = resolved.z;
      robot.setBasePose(robotPose);
      robot.setChassisTilt?.(linearSpeed * 0.014, -angularSpeed * 0.011);

      if (!puppetMode) {
        if (inCareZone) {
          robot.lookAtWorld?.(room.recipient.getWorldPosition(tempVec), dt, 0.85);
        } else {
          tempVec.set(
            robotPose.x + Math.sin(robotPose.yaw) * 1.5,
            1.18,
            robotPose.z + Math.cos(robotPose.yaw) * 1.5
          );
          robot.lookAtWorld?.(tempVec, dt, 0.7);
        }
      }
      updateStatusLights();
      notifyUI();
    } else {
      linearSpeed = 0;
      angularSpeed = 0;
      robot.setChassisTilt?.(0, 0);
      if (prevCareZone !== inCareZone) {
        updateStatusLights();
        notifyUI();
      }
    }

    // Update Liquid Slosh Physics when carrying a drink ('water')!
    if (carriedItem && carriedItem.id === 'water') {
      const accel = Math.abs(linearSpeed - prevLinearSpeed) / Math.max(dt, 0.008);
      const centrifugal = Math.abs(linearSpeed * angularSpeed);
      const speedExcess = Math.max(0, Math.abs(linearSpeed) - 1.55) * 0.85;
      const jolt = (accel > 5.8 ? (accel - 5.8) * 0.11 : 0) +
                   centrifugal * 0.28 +
                   speedExcess +
                   (bumpedObstacle ? 0.75 : 0);
      sloshEnergy = T.MathUtils.clamp(sloshEnergy + jolt * dt * 2.4 - dt * 0.48, 0, 1.15);

      if (sloshEnergy >= 0.98 && spillCooldown <= 0) {
        spillCooldown = 1.35;
        sloshEnergy = 0.38;
        spilledThisCarry = true;
        carriedItem.mesh.getWorldPosition(tempVec);
        const puddleX = robotPose.x + Math.sin(robotPose.yaw) * 0.48;
        const puddleZ = robotPose.z + Math.cos(robotPose.yaw) * 0.48;
        room.spawnPuddle?.(puddleX, puddleZ);
        pushEvent('spill', tempVec, '💦 Water Spilled! Press [Q] to Mop', [84, 192, 218]);
        notifyUI('💦 Whoops! Water splashed onto the floor — press [Q] to mop it up!');
      }
    } else {
      sloshEnergy = Math.max(0, sloshEnergy - dt * 1.5);
    }

    return Math.abs(linearSpeed) > 0.008 || Math.abs(angularSpeed) > 0.008;
  }

  // =========================================================================
  // 7. RESET & PUBLIC API
  // =========================================================================
  function reset() {
    keys.clear();
    navWaypoints = [];
    navFinalYaw = null;
    navCallback = null;
    clickBeacon = null;
    alignStartPose = null;
    alignGoalPose = null;
    carriedItem = null;
    heldByRecipient = null;
    owner = 'table';
    linearSpeed = 0;
    prevLinearSpeed = 0;
    angularSpeed = 0;
    navSpeed = 0;
    sloshEnergy = 0;
    spilledThisCarry = false;
    mopMode = false;
    puppetMode = false;
    puppetDepthOffset = 0;
    petTimer = 0;
    inCareZone = false;
    waveTimer = 0;
    successTime = 0;
    controlMode = 'hybrid';

    for (const item of room.itemsList) {
      (room.rootGroup || scene).add(item.mesh);
      item.mesh.position.copy(item.homePos);
      item.mesh.quaternion.identity();
      item.delivered = false;
    }
    room.clearPuddles?.();
    room.cat?.reset();
    room.setHighFiveInvite?.(false);

    selectedItemId = 'water';
    activeItem = room.items.water;

    room.poseRecipient(0, 0);
    robot.reset?.();
    robotPose = { ...room.dockPose };
    robot.setBasePose(robotPose);
    enter(-1);
    applyManipulatorState(0, 0.016);
  }

  reset();

  return {
    get state() { return state; },
    get owner() { return owner; },
    get glow() {
      const baseWarmth = countDelivered() * 0.14;
      const pulse = state === 'SUCCESS' ? Math.exp(-successTime / 3.5) : 0;
      return Math.min(1.2, baseWarmth + pulse);
    },
    get speed() { return Math.max(Math.abs(linearSpeed), Math.abs(navSpeed)); },
    get slosh() { return carriedItem?.id === 'water' ? sloshEnergy : 0; },
    get mopMode() { return mopMode; },
    get puppetMode() { return puppetMode; },
    get puppetTarget() { return puppetMode ? puppetSmoothed : null; },
    get inCareZone() { return inCareZone; },
    get selectedItemId() { return selectedItemId; },
    get activeItem() { return activeItem; },
    get carriedItem() { return carriedItem; },
    get deliveredCount() { return countDelivered(); },
    get careBonus() { return careBonus; },
    get isWaving() { return waveTimer > 0; },
    get nearbyPrompt() { return getNearbyPrompt(); },
    get clickBeacon() { return clickBeacon; },
    get pathPoints() {
      if (!navWaypoints.length) return [];
      return [
        new T.Vector3(robotPose.x, 0.025, robotPose.z),
        ...navWaypoints.map((p) => new T.Vector3(p.x, 0.025, p.z))
      ];
    },
    consumeEvents() {
      if (!gameEvents.length) return [];
      return gameEvents.splice(0, gameEvents.length);
    },

    reset,

    setRoom(nextRoom) {
      if (carriedItem) {
        (room.rootGroup || scene).add(carriedItem.mesh);
        carriedItem = null;
      }
      room = nextRoom;
      careBonus = 0;
      reset();
    },

    selectItem(itemId) {
      if (!room.items[itemId]) return;
      selectedItemId = itemId;
      if (!carriedItem && (state === 'IDLE' || state === 'SUCCESS')) {
        activeItem = room.items[itemId];
      }
      notifyUI();
    },

    // Toggle [Q] Sweeper / Mop Mode
    toggleMop() {
      mopMode = !mopMode;
      updateStatusLights();
      notifyUI(mopMode ? '🧹 Rotary Mop Mode ON — drive over water puddles to scrub them clean!' : 'Mop Mode OFF.');
      return mopMode;
    },

    // Toggle [Tab] Direct 7-DOF Arm Puppet Mode
    togglePuppet(forceVal) {
      if (state === 'REACH' || state === 'GRASP' || state === 'LIFT' || state === 'DELIVER') return false;
      puppetMode = typeof forceVal === 'boolean' ? forceVal : !puppetMode;
      navWaypoints = [];
      navFinalYaw = null;
      navCallback = null;
      if (puppetMode) {
        controlMode = 'manual';
        hand.getWorldPosition(puppetTarget);
        puppetSmoothed.copy(puppetTarget);
        puppetDepthOffset = 0;
        puppetClosure = carriedItem ? 0.78 : 0.12;
        notifyUI('✋ Arm Puppet Mode ON — move mouse to guide S1’s hand, scroll for reach, click to pinch/high-five!');
      } else {
        room.setHighFiveInvite?.(false);
        notifyUI('Arm Puppet Mode OFF.');
      }
      updateStatusLights();
      return puppetMode;
    },

    updatePuppetPointer(worldPoint) {
      if (!puppetMode || !worldPoint) return;
      puppetTarget.copy(worldPoint);
    },

    adjustPuppetDepth(delta) {
      if (!puppetMode) return 0;
      puppetDepthOffset = T.MathUtils.clamp(puppetDepthOffset + delta, -0.32, 0.36);
      return puppetDepthOffset;
    },

    get puppetDepthOffset() { return puppetDepthOffset; },

    // Left-click in Puppet Mode: Pinch / Grab / Hand-off!
    triggerPuppetPinch() {
      if (!puppetMode) return false;
      hand.getWorldPosition(handWorld);

      if (!carriedItem) {
        puppetClosure = puppetClosure > 0.45 ? 0.10 : 0.78;
        // Check if pinching right next to an undelivered Care Item!
        for (const it of room.itemsList) {
          if (!it.delivered && handWorld.distanceTo(it.homePos) < 0.21) {
            activeItem = it;
            selectedItemId = it.id;
            carriedItem = it;
            spilledThisCarry = false;
            sloshEnergy = 0;
            puppetClosure = 0.78;
            transferItem(it, hand, 'robot');
            it.mesh.position.set(0, 0, 0);
            pushEvent('clean', handWorld, `✋ Grabbed ${it.title}!`, [102, 206, 162]);
            enter(4, `Puppet-carrying ${it.title} — bring to the person & click to hand over!`);
            return true;
          }
        }
        return true;
      }

      // Holding an item in Puppet Mode: check if close enough to hand off to Recipient!
      if (handWorld.distanceTo(room.delivery) < 0.42 || Math.hypot(robotPose.x - room.delivery.x, robotPose.z - room.delivery.z) < 1.35) {
        beginDeliverSequence();
        return true;
      }
      notifyUI(`Bring ${carriedItem.title} closer to the seated person to hand it over.`);
      return true;
    },

    // [F] or Click Cat: Pet the Therapy Cat!
    petCat() {
      if (!room.cat || state === 'REACH' || state === 'GRASP' || state === 'LIFT' || state === 'DELIVER') return;
      const cp = room.cat.position;
      const d = Math.hypot(robotPose.x - cp.x, robotPose.z - cp.z);
      if (d <= 1.45) {
        navWaypoints = [];
        navFinalYaw = null;
        navCallback = null;
        petTimer = 1.75;
        petCooldown = 2.5;
        careBonus += 10;
        const pPos = room.cat.pet();
        pushEvent('pet_cat', pPos, '♥ Purr Therapy!', [244, 128, 148]);
        notifyUI('🐾 CareBot gently pets the cat — watch it trot over to comfort the person!');
      } else {
        // Walk near the cat and pet it on arrival!
        const angle = Math.atan2(robotPose.x - cp.x, robotPose.z - cp.z);
        const goal = { x: cp.x + Math.sin(angle) * 0.68, z: cp.z + Math.cos(angle) * 0.68 };
        controlMode = 'manual';
        startWaypointNavigation(goal, carriedItem ? 4 : -1, () => this.petCat(), true);
      }
    },

    start(requestedItemId) {
      if (state === 'REACH' || state === 'GRASP' || state === 'LIFT' || state === 'DELIVER') return;
      puppetMode = false;
      room.setHighFiveInvite?.(false);
      controlMode = 'auto';

      if (carriedItem) {
        activeItem = carriedItem;
        startWaypointNavigation(room.personApproachPose, 4, () => beginDeliverSequence(), false);
        return;
      }

      let targetItem = room.items[requestedItemId] || getSelectedItem();
      if (targetItem.delivered) {
        const remaining = room.itemsList.find((it) => !it.delivered);
        if (remaining) targetItem = remaining;
        else {
          reset();
          controlMode = 'auto';
          targetItem = room.items.water;
        }
      }

      selectedItemId = targetItem.id;
      activeItem = targetItem;
      successTime = 0;

      startWaypointNavigation(targetItem.approachPose, 0, () => {
        beginPickupSequence(targetItem, true);
      }, false);
    },

    interact() {
      if (puppetMode) return this.triggerPuppetPinch();
      const prompt = getNearbyPrompt();
      if (!prompt) {
        if (state === 'IDLE' || state === 'SUCCESS') this.triggerWave();
        return false;
      }
      if (prompt.type === 'pickup') {
        beginPickupSequence(prompt.item, false);
        return true;
      }
      if (prompt.type === 'deliver') {
        beginDeliverSequence();
        return true;
      }
      if (prompt.type === 'cat') {
        this.petCat();
        return true;
      }
      if (prompt.type === 'mop') {
        this.toggleMop();
        return true;
      }
      if (prompt.type === 'greet') {
        this.triggerWave();
        return true;
      }
      return false;
    },

    navigateToFloor(worldPoint) {
      if (puppetMode || state === 'REACH' || state === 'GRASP' || state === 'LIFT' || state === 'DELIVER') return;
      controlMode = 'manual';
      const stepIdx = carriedItem ? 4 : -1;
      startWaypointNavigation(
        { x: worldPoint.x, z: worldPoint.z },
        stepIdx,
        () => {
          if (!carriedItem) enter(-1);
          else notifyUI();
        },
        true
      );
    },

    clickCareItem(itemId) {
      const item = room.items[itemId];
      if (!item || item.delivered) return;
      if (state === 'REACH' || state === 'GRASP' || state === 'LIFT' || state === 'DELIVER') return;
      selectedItemId = itemId;
      if (carriedItem) {
        notifyUI(`Finish offering ${carriedItem.title} to the person first.`);
        return;
      }
      activeItem = item;
      controlMode = 'manual';
      const d = Math.hypot(robotPose.x - item.homePos.x, robotPose.z - item.homePos.z);
      if (d < 1.15) beginPickupSequence(item, false);
      else startWaypointNavigation(item.approachPose, 0, () => beginPickupSequence(item, false), true);
    },

    clickRecipient() {
      if (state === 'REACH' || state === 'GRASP' || state === 'LIFT' || state === 'DELIVER') return;
      if (carriedItem) {
        controlMode = 'manual';
        const d = Math.hypot(robotPose.x - room.delivery.x, robotPose.z - room.delivery.z);
        if (d < 1.15) beginDeliverSequence();
        else startWaypointNavigation(room.personApproachPose, 4, () => beginDeliverSequence(), true);
      } else {
        controlMode = 'manual';
        const d = Math.hypot(robotPose.x - room.delivery.x, robotPose.z - room.delivery.z);
        if (d < 1.65) this.triggerWave();
        else startWaypointNavigation(room.personApproachPose, -1, () => this.triggerWave(), true);
      }
    },

    returnToDock() {
      if (state === 'REACH' || state === 'GRASP' || state === 'LIFT' || state === 'DELIVER') return;
      puppetMode = false;
      room.setHighFiveInvite?.(false);
      controlMode = 'manual';
      startWaypointNavigation(room.dockPose, carriedItem ? 4 : -1, () => notifyUI('Docked & ready.'), true);
    },

    triggerWave() {
      waveTimer = 1.85;
      const distPerson = Math.hypot(robotPose.x - room.delivery.x, robotPose.z - room.delivery.z);
      if (distPerson < 3.6) room.triggerRecipientWave();
      notifyUI('CareBot offers a gentle check-in greeting.');
    },

    notifyCatEvent(catEvent) {
      if (!catEvent) return;
      if (catEvent.type === 'startled') {
        pushEvent('startle_cat', catEvent.position, '! Meow! Watch your speed!', [242, 152, 78]);
      } else if (catEvent.type === 'cuddle_recipient') {
        careBonus += 10;
        pushEvent('cat_cuddle', catEvent.position, '🐾 Purr Comfort! +Warmth', [246, 158, 128]);
        notifyUI('🐾 The happy cat rubbed against the recipient’s feet!');
      }
    },

    setKey(code, pressed) {
      if (pressed) keys.add(code);
      else keys.delete(code);
    },

    clearKeys() {
      keys.clear();
    },

    update(dt) {
      simClock += dt;
      if (waveTimer > 0) waveTimer = Math.max(0, waveTimer - dt);
      if (petTimer > 0) petTimer = Math.max(0, petTimer - dt);
      if (petCooldown > 0) petCooldown = Math.max(0, petCooldown - dt);
      if (spillCooldown > 0) spillCooldown = Math.max(0, spillCooldown - dt);
      if (highFiveCooldown > 0) highFiveCooldown = Math.max(0, highFiveCooldown - dt);

      if (clickBeacon) {
        clickBeacon.age += dt;
        if (clickBeacon.age > 1.8 && navWaypoints.length === 0) clickBeacon = null;
      }

      // Invite High-Five when in Puppet Mode near the Recipient without carrying an item!
      const distRec = Math.hypot(robotPose.x - room.delivery.x, robotPose.z - room.delivery.z);
      room.setHighFiveInvite?.(puppetMode && !carriedItem && distRec < 1.95);

      // Update rotary mop visuals & scrub puddles!
      robot.updateMopVisual?.(mopMode, simClock);
      if (mopMode && room.scrubPuddles) {
        const cleaned = room.scrubPuddles(robotPose.x, robotPose.z, dt);
        for (const cPos of cleaned) {
          careBonus += 5;
          pushEvent('clean', cPos, '✨ +Clean Floor!', [88, 212, 178]);
          notifyUI('✨ Puddle scrubbed clean!');
        }
      }

      const manualMoved = updateManualDriving(dt);

      if (!manualMoved && (navWaypoints.length > 0 || navFinalYaw !== null || navCallback !== null)) {
        updateWaypointNavigation(dt);
        applyManipulatorState(0.5, dt);
        return;
      }

      if (state === 'IDLE' || (state === 'APPROACH_PERSON' && controlMode === 'manual' && navWaypoints.length === 0)) {
        applyManipulatorState(0, dt);
        return;
      }
      if (state === 'SUCCESS') {
        successTime += dt;
        applyManipulatorState(1, dt);
        return;
      }

      if (state === 'REACH' || state === 'GRASP' || state === 'LIFT' || state === 'DELIVER') {
        elapsed += dt;
        const duration = CareBot.steps[index].seconds;
        applyManipulatorState(Math.min(elapsed / duration, 1), dt);
        if (elapsed < duration) return;

        alignStartPose = null;
        alignGoalPose = null;

        if (state === 'GRASP') {
          carriedItem = activeItem;
          transferItem(activeItem, hand, 'robot');
        }

        if (state === 'LIFT') {
          if (controlMode === 'auto') {
            startWaypointNavigation(room.personApproachPose, 4, () => beginDeliverSequence(), false);
          } else {
            enter(4, `Carrying ${activeItem.title} — drive gently with WASD (avoid spilling!) or click the person.`);
          }
          return;
        }

        enter(index + 1);
      }
    }
  };
};
