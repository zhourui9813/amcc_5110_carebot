window.CareBot = window.CareBot || {};

// Substantially enhanced for Final Project (CareBot v2).
// Baseline URDF/MJCF loader generated with Codex; upgraded with real-time 7-DOF
// damped Jacobian Inverse Kinematics (IK), 3D head gaze tracking, left-arm greeting
// wave articulation, chassis velocity tilt, and status halo illumination.
CareBot.loadS1 = async function (T) {
  const [{ default: URDFLoader }, payload] = await Promise.all([
    import('https://esm.sh/urdf-loader@0.13.1?deps=three@0.170.0'),
    readS1Package()
  ]);
  const shell = new T.MeshStandardMaterial({ color: 0xe7e8e7, roughness: 0.36, metalness: 0.16 });
  const trim = new T.MeshStandardMaterial({ color: 0x34454d, roughness: 0.45, metalness: 0.20 });
  const slate = new T.MeshStandardMaterial({ color: 0x738893, roughness: 0.44, metalness: 0.19 });
  const geometries = new Map();
  const root = new T.Group();
  root.name = 'Astribot S1 mobile chassis';

  const tiltGroup = new T.Group();
  root.add(tiltGroup);

  const basis = new T.Group();
  // ROS +X forward, +Y left, +Z up → scene +Z forward, +X left, +Y up.
  basis.quaternion.setFromRotationMatrix(new T.Matrix4().set(
    0, 1, 0, 0,
    0, 0, 1, 0,
    1, 0, 0, 0,
    0, 0, 0, 1
  ));
  basis.position.y = 0.111;
  tiltGroup.add(basis);

  // Subtle 3D chassis status LED ring under the mobile base
  const statusRingMat = new T.MeshStandardMaterial({
    color: 0x6fd4dc,
    emissive: 0x3ea8b5,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    transparent: true,
    opacity: 0.85
  });
  const statusRing = new T.Mesh(new T.TorusGeometry(0.36, 0.009, 8, 56), statusRingMat);
  statusRing.rotation.x = Math.PI / 2;
  statusRing.position.y = 0.032;
  tiltGroup.add(statusRing);

  // Dual rotary mop pads under mobile base (visible when Sweeper/Mop Mode [Q] is active!)
  const mopGroup = new T.Group();
  mopGroup.visible = false;
  tiltGroup.add(mopGroup);
  const mopMat = new T.MeshStandardMaterial({
    color: 0x7ef2e0,
    emissive: 0x35c9b8,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.72
  });
  const mopPads = [-0.18, 0.18].map((mx) => {
    const pad = new T.Group();
    pad.position.set(mx, 0.014, 0.18);
    mopGroup.add(pad);
    const ring = new T.Mesh(new T.RingGeometry(0.05, 0.145, 24), mopMat);
    ring.rotation.x = -Math.PI / 2;
    pad.add(ring);
    const blade = new T.Mesh(new T.BoxGeometry(0.26, 0.006, 0.022), mopMat);
    pad.add(blade);
    return pad;
  });

  function addMesh(key) {
    let parts = geometries.get(key);
    if (!parts) {
      if (!payload.meshes[key]) throw new Error('Missing S1 geometry: ' + key);
      parts = payload.meshes[key].map(([points, indices], i) => {
        const quantized = new Int16Array(s1Bytes(points).buffer);
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.BufferAttribute(
          Float32Array.from(quantized, (n) => n / 10000), 3
        ));
        geometry.setIndex(new T.BufferAttribute(new Uint16Array(s1Bytes(indices).buffer), 1));
        geometry.computeVertexNormals();
        const material = key.startsWith('wheel_') || key.includes('head_link_1') ||
          key.includes('thumb_metacarpal') || i > 0 ? trim :
          key.includes('_tip') || key.includes('torso_link_3') ? slate : shell;
        return { geometry, material };
      });
      geometries.set(key, parts);
    }
    const group = new T.Group();
    for (const { geometry, material } of parts) {
      const mesh = new T.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      group.add(mesh);
    }
    return group;
  }

  const loader = new URDFLoader();
  loader.loadMeshCb = (path, _manager, _material, done) => done(addMesh(path.split('/').pop()));
  const model = loader.parse(payload.urdf);
  basis.add(model);
  const joints = new Map();
  for (const joint of Object.values(model.joints)) {
    if (joint.jointType === 'fixed') continue;
    const continuous = joint.jointType === 'continuous';
    joints.set(joint.name, {
      obj: joint,
      lower: continuous ? -Infinity : joint.limit.lower,
      upper: continuous ? Infinity : joint.limit.upper,
      value: 0,
      set(value) {
        this.value = value;
        joint.setJointValue(value);
      }
    });
  }

  const numbers = (element, attribute, fallback) =>
    (element.getAttribute(attribute) || fallback).trim().split(/\s+/).map(Number);

  function makeHand(side) {
    const data = payload.hands[side];
    const mount = new T.Group();
    mount.position.fromArray(data.position);
    mount.rotation.fromArray([...data.rotation, 'XYZ']);
    const wrist = model.links['astribot_arm_' + side + '_tool_link'];
    wrist.add(mount);
    const document = new DOMParser().parseFromString(data.xml, 'text/xml');
    const fingerJoints = [];

    function addBody(node, parent) {
      const body = new T.Group();
      body.name = node.getAttribute('name');
      body.position.fromArray(numbers(node, 'pos', '0 0 0'));
      const [w, x, y, z] = numbers(node, 'quat', '1 0 0 0');
      body.quaternion.set(x, y, z, w).normalize();
      parent.add(body);
      const rotation = body.quaternion.clone();
      for (const element of node.children) {
        if (element.tagName === 'body') addBody(element, body);
        if (element.tagName === 'geom') body.add(addMesh(element.getAttribute('mesh')));
        if (element.tagName !== 'joint') continue;
        const name = element.getAttribute('name');
        const [lower, upper] = numbers(element, 'range', '0 0');
        const axis = new T.Vector3(...numbers(element, 'axis', '0 0 1')).normalize();
        const turn = new T.Quaternion();
        const joint = {
          lower,
          upper,
          value: 0,
          set(value) {
            this.value = value;
            body.quaternion.copy(rotation).multiply(turn.setFromAxisAngle(axis, value));
          }
        };
        joints.set(name, joint);
        const weight = name.includes('_tip_') ? 0.26 : name.includes('_distal_') ? 0.48 : 0.62;
        fingerJoints.push({ name, lower, upper, weight });
      }
      return body;
    }

    const palm = addBody(document.documentElement, mount);
    const grip = new T.Object3D();
    grip.name = side + ' cup grip';
    grip.position.set(side === 'right' ? 0.057 : -0.057, 0, 0.102);
    palm.add(grip);
    return { fingerJoints, grip, palm };
  }

  const hands = { left: makeHand('left'), right: makeHand('right') };
  const poses = CareBot.s1Poses;
  const rightArm = Array.from({ length: 7 }, (_, i) => 'astribot_arm_right_joint_' + (i + 1));
  const leftArm = Array.from({ length: 7 }, (_, i) => 'astribot_arm_left_joint_' + (i + 1));
  const wheels = ['LF', 'LR', 'RF', 'RR'].map((id) => 'wheel_' + id + '_Joint');
  let wheelRotation = 0;
  let basePose = null;
  let headYaw = 0;
  let headPitch = 0;

  // Greetings wave target angles for left arm
  const leftWavePose = [0.55, -0.88, -1.12, 1.58, -0.45, 0.32, 0.0];

  function setJointTarget(name, value) {
    const joint = joints.get(name);
    if (!joint || !Number.isFinite(value)) throw new Error('Invalid S1 joint target: ' + name);
    joint.set(T.MathUtils.clamp(value, joint.lower, joint.upper));
  }

  function setHand(side, closure) {
    for (const { name, lower, upper, weight } of hands[side].fingerJoints) {
      setJointTarget(name, T.MathUtils.lerp(lower, upper, closure * weight));
    }
  }

  function pose(from, to, progress, closure, attention) {
    rightArm.forEach((name, i) =>
      setJointTarget(name, T.MathUtils.lerp(poses.right[from][i], poses.right[to][i], progress))
    );
    leftArm.forEach((name, i) => setJointTarget(name, poses.left[i] + (i === 3 ? 0.08 * attention : 0)));
    const restWeight = T.MathUtils.lerp(Number(from === 'rest'), Number(to === 'rest'), progress);
    const idleTilt = restWeight * (1 - attention) * 0.09;
    const torso = [0.50 - idleTilt, -0.65 + idleTilt * 2, 0.15 - idleTilt, 0];
    torso.forEach((value, i) => setJointTarget('astribot_torso_joint_' + (i + 1), value));
    setJointTarget('astribot_head_joint_1', -0.20 * attention);
    setJointTarget('astribot_head_joint_2', 0.23 * attention);
    setHand('right', closure);
    setHand('left', 0.12);
  }

  // Real-time 7-DOF Damped-Jacobian / Coordinate-Descent Inverse Kinematics
  // Allows S1's right hand to accurately grasp/offer items even from manual parking angles!
  const eePos = new T.Vector3();
  const jPos = new T.Vector3();
  const jAxis = new T.Vector3();
  const rVec = new T.Vector3();
  const errVec = new T.Vector3();
  const crossVec = new T.Vector3();

  function solveRightArmIK(worldTarget, blend = 1, iterations = 8) {
    if (blend <= 0.001 || !worldTarget) return;
    const seedAngles = rightArm.map((n) => joints.get(n).value);
    tiltGroup.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);

    for (let iter = 0; iter < iterations; iter++) {
      hands.right.grip.getWorldPosition(eePos);
      errVec.subVectors(worldTarget, eePos);
      if (errVec.lengthSq() < 1e-7) break;

      // Clamp step size for smooth, stable convergence
      if (errVec.length() > 0.08) errVec.setLength(0.08);

      for (let i = 6; i >= 0; i--) {
        const rec = joints.get(rightArm[i]);
        const jObj = rec.obj;
        jPos.setFromMatrixPosition(jObj.matrixWorld);
        jAxis.copy(jObj.axis).transformDirection(jObj.matrixWorld).normalize();
        rVec.subVectors(eePos, jPos);
        crossVec.crossVectors(jAxis, rVec); // Linear Jacobian column J_i = a_i x (p_ee - p_i)
        const denom = crossVec.lengthSq() + 0.035; // Damping lambda^2 = 0.035
        const dq = (crossVec.dot(errVec) / denom) * 0.65 - (rec.value - seedAngles[i]) * 0.02;
        setJointTarget(rightArm[i], rec.value + T.MathUtils.clamp(dq, -0.18, 0.18));
        jObj.updateMatrixWorld(true);
        hands.right.grip.getWorldPosition(eePos);
        errVec.subVectors(worldTarget, eePos);
      }
    }

    if (blend < 0.999) {
      rightArm.forEach((name, i) => {
        const solved = joints.get(name).value;
        setJointTarget(name, T.MathUtils.lerp(seedAngles[i], solved, blend));
      });
    }
    root.updateMatrixWorld(true);
  }

  // Smooth 3D head gaze tracking toward objects, travel waypoints, or the recipient
  const localLook = new T.Vector3();
  function lookAtWorld(worldPoint, dt = 0.016, weight = 1) {
    if (!worldPoint) return;
    localLook.copy(worldPoint);
    root.worldToLocal(localLook);
    const dx = localLook.x;
    const dy = localLook.y - 1.32;
    const dz = Math.max(0.15, localLook.z);
    // In S1 URDF: head_joint_1 pans left/right, head_joint_2 tilts down/up
    const targetYaw = T.MathUtils.clamp(Math.atan2(dx, dz) * weight, -0.75, 0.75);
    const targetPitch = T.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)) * weight, -0.35, 0.48);
    const rate = Math.min(1, dt * 6.5);
    headYaw = T.MathUtils.lerp(headYaw, targetYaw, rate);
    headPitch = T.MathUtils.lerp(headPitch, targetPitch, rate);
    setJointTarget('astribot_head_joint_1', headYaw);
    setJointTarget('astribot_head_joint_2', headPitch);
  }

  // Friendly left-arm greeting wave + gentle bow
  function applyWave(amount, time) {
    if (amount <= 0.001) return;
    const osc = Math.sin(time * 8.2) * 0.28 * amount;
    leftArm.forEach((name, i) => {
      let target = T.MathUtils.lerp(poses.left[i], leftWavePose[i], amount);
      if (i === 3 || i === 5) target += osc;
      setJointTarget(name, target);
    });
    setHand('left', 0.05 + (1 - amount) * 0.07);
  }

  function setStatusColor(hexColor, intensity = 0.8) {
    statusRingMat.color.setHex(hexColor);
    statusRingMat.emissive.setHex(hexColor);
    statusRingMat.emissiveIntensity = intensity;
  }

  function setChassisTilt(pitch, roll) {
    tiltGroup.rotation.x = T.MathUtils.clamp(pitch, -0.04, 0.04);
    tiltGroup.rotation.z = T.MathUtils.clamp(roll, -0.04, 0.04);
  }

  function setTorsoCrouch(amount) {
    const c = T.MathUtils.clamp(amount, 0, 1);
    const torso = [
      T.MathUtils.lerp(0.50, 0.98, c),
      T.MathUtils.lerp(-0.65, -1.32, c),
      T.MathUtils.lerp(0.15, 0.42, c),
      0
    ];
    torso.forEach((val, i) => setJointTarget('astribot_torso_joint_' + (i + 1), val));
  }

  function updateMopVisual(active, time) {
    mopGroup.visible = Boolean(active);
    if (active) {
      mopPads[0].rotation.y = time * 14;
      mopPads[1].rotation.y = -time * 14;
    }
  }

  pose('rest', 'rest', 0, 0.1, 0);
  return {
    root,
    mode: 'Astribot S1 · URDF + BrainCo hands',
    getJointNames: () => Array.from(joints.keys()),
    getJointLimits(name) {
      const { lower, upper } = joints.get(name);
      return { lower, upper };
    },
    setJointTarget,
    setJointTargets(targets) {
      for (const [name, value] of Object.entries(targets)) setJointTarget(name, value);
    },
    getEndEffectorTransform: (side) => hands[side].grip,
    setBasePose(next) {
      if (basePose) {
        const dist = Math.hypot(next.x - basePose.x, next.z - basePose.z);
        const turn = next.yaw - basePose.yaw;
        wheelRotation += dist / 0.081;
        wheels.forEach((name, i) => {
          const spin = wheelRotation * (i < 2 ? -1 : 1) + turn * 0.8;
          setJointTarget(name, spin);
        });
      }
      basePose = { x: next.x, z: next.z, yaw: next.yaw };
      root.position.set(next.x, 0, next.z);
      root.rotation.y = next.yaw;
    },
    openHand: (side) => setHand(side, 0),
    closeHand: (side) => setHand(side, 0.78),
    pose,
    solveRightArmIK,
    lookAtWorld,
    applyWave,
    setStatusColor,
    setChassisTilt,
    setTorsoCrouch,
    updateMopVisual,
    setRightHandClosure: (c) => setHand('right', T.MathUtils.clamp(c, 0, 0.85)),
    reset() {
      basePose = null;
      wheelRotation = 0;
      headYaw = 0;
      headPitch = 0;
      mopGroup.visible = false;
      tiltGroup.rotation.set(0, 0, 0);
      wheels.forEach((name) => setJointTarget(name, 0));
      setStatusColor(0x5ec6d4, 0.75);
    }
  };
};

function s1Bytes(encoded) {
  return Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
}

async function readS1Package() {
  if (!window.CareBotModel?.length) throw new Error('S1 asset files are missing.');
  const compressed = s1Bytes(window.CareBotModel.join(''));
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}
