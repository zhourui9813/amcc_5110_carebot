window.CareBot = window.CareBot || {};

// Scripted grasp points in the robot's Y-up base frame.
CareBot.handPoses = {
  rest: [-0.34, 0.72, 0.15],
  hover: [-0.28, 0.90, 0.52],
  pick: [-0.28, 0.832, 0.59],
  carry: [-0.28, 0.99, 0.50],
  offer: [-0.255, 0.93, 0.67]
};

// Enhanced for Final Project (CareBot v2).
// Procedural stand-in supporting the full IK, head gaze, wave, and status APIs
// if the S1 URDF package is bypassed via ?model=fallback.
CareBot.createFallbackRobot = function (T) {
  const root = new T.Group();
  root.name = 'Procedural mobile robot stand-in';
  const tiltGroup = new T.Group();
  root.add(tiltGroup);

  const v = (x, y, z) => new T.Vector3(x, y, z);
  const material = (color, roughness = 0.42) => new T.MeshStandardMaterial({ color, roughness });
  const shell = material(0xe5ebe9);
  const rubber = material(0x364b54);
  const blue = material(0x527f8a);
  const glow = new T.MeshStandardMaterial({ color: 0x9bdee1, emissive: 0x7cbdc4, emissiveIntensity: 0.9 });
  const statusRingMat = new T.MeshStandardMaterial({
    color: 0x5ec6d4,
    emissive: 0x3ea8b5,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.85
  });

  function add(parent, shape, paint, x, y, z) {
    const mesh = new T.Mesh(shape, paint);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function sphere(parent, x, y, z, rx, ry, rz, paint) {
    const mesh = add(parent, new T.SphereGeometry(1, 24, 16), paint, x, y, z);
    mesh.scale.set(rx, ry, rz);
    return mesh;
  }

  function limb(parent, r, paint) {
    const mesh = add(parent, new T.CapsuleGeometry(r, 1, 5, 16), paint, 0, 0, 0);
    return (a, b) => {
      const offset = b.clone().sub(a);
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(v(0, 1, 0), offset.clone().normalize());
      mesh.scale.y = Math.max(0.01, offset.length() / (1 + r * 2));
    };
  }

  add(tiltGroup, new T.CylinderGeometry(0.34, 0.37, 0.15, 48), rubber, 0, 0.101, 0);
  add(tiltGroup, new T.CylinderGeometry(0.32, 0.34, 0.07, 48), shell, 0, 0.208, 0);
  add(tiltGroup, new T.CylinderGeometry(0.118, 0.18, 0.48, 24), blue, 0, 0.45, 0);
  const statusRing = new T.Mesh(new T.TorusGeometry(0.36, 0.009, 8, 48), statusRingMat);
  statusRing.rotation.x = Math.PI / 2;
  statusRing.position.y = 0.032;
  tiltGroup.add(statusRing);

  const torso = new T.Group();
  torso.position.y = 0.92;
  tiltGroup.add(torso);
  sphere(torso, 0, 0, 0, 0.236, 0.31, 0.148, shell);
  add(torso, new T.BoxGeometry(0.16, 0.036, 0.032), blue, 0, -0.03, 0.14);
  const head = new T.Group();
  head.position.y = 0.365;
  torso.add(head);
  sphere(head, 0, 0, 0, 0.139, 0.126, 0.105, shell);
  sphere(head, 0, 0.004, 0.063, 0.112, 0.07, 0.053, rubber);
  for (const x of [-0.042, 0.042]) sphere(head, x, 0.011, 0.108, 0.014, 0.014, 0.007, glow);

  function buildArm(side) {
    const shoulder = v(side * 0.232, 1.092, 0.018);
    sphere(tiltGroup, shoulder.x, shoulder.y, shoulder.z, 0.088, 0.084, 0.083, rubber);
    const elbow = sphere(tiltGroup, 0, 0, 0, 0.056, 0.056, 0.056, rubber);
    const upper = limb(tiltGroup, 0.064, shell);
    const lower = limb(tiltGroup, 0.055, shell);
    const hand = new T.Group();
    tiltGroup.add(hand);
    add(hand, new T.BoxGeometry(0.067, 0.083, 0.075), rubber, side * 0.075, 0, -0.036);
    const fingers = [-1, 1].map((direction) => {
      const finger = new T.Group();
      finger.position.set(side * 0.072, 0, direction * 0.041 - 0.03);
      hand.add(finger);
      add(finger, new T.BoxGeometry(0.070, 0.022, 0.018), blue, -side * 0.024, 0, 0);
      return finger;
    });
    const currentPos = v(side * 0.32, 0.72, 0.15);
    let currentClosure = 0.1;
    return {
      hand,
      currentPos,
      get closure() { return currentClosure; },
      update(point, closure) {
        currentPos.copy(point);
        currentClosure = closure;
        const wrist = point.clone().add(v(side * 0.075, 0, -0.055));
        const bent = shoulder.clone().lerp(wrist, 0.52).add(v(side * 0.055, -0.157, -0.04));
        elbow.position.copy(bent);
        upper(shoulder, bent);
        lower(bent, wrist);
        hand.position.copy(point);
        fingers[0].rotation.y = side * (0.64 - 0.5 * closure);
        fingers[1].rotation.y = -side * (0.64 - 0.5 * closure);
      }
    };
  }

  const left = buildArm(1);
  const right = buildArm(-1);
  const localTarget = new T.Vector3();

  return {
    root,
    mode: 'Procedural stand-in',
    getEndEffectorTransform: (side) => (side === 'left' ? left.hand : right.hand),
    setBasePose: ({ x, z, yaw }) => {
      root.position.set(x, 0, z);
      root.rotation.y = yaw;
    },
    pose(from, to, progress, closure, attention) {
      const position = new T.Vector3(...CareBot.handPoses[from]);
      position.lerp(new T.Vector3(...CareBot.handPoses[to]), progress);
      right.update(position, closure);
      left.update(v(0.32, 0.72 + attention * 0.025, 0.155), 0.12);
      head.rotation.y = -0.3 * attention;
      head.rotation.x = 0.13 * attention;
    },
    solveRightArmIK(worldTarget, blend = 1) {
      if (blend <= 0.001 || !worldTarget) return;
      tiltGroup.rotation.set(0, 0, 0);
      root.updateMatrixWorld(true);
      localTarget.copy(worldTarget);
      root.worldToLocal(localTarget);
      const mixed = right.currentPos.clone().lerp(localTarget, blend);
      right.update(mixed, right.closure);
      root.updateMatrixWorld(true);
    },
    lookAtWorld(worldPoint, dt = 0.016, weight = 1) {
      if (!worldPoint) return;
      localTarget.copy(worldPoint);
      root.worldToLocal(localTarget);
      const yaw = T.MathUtils.clamp(Math.atan2(localTarget.x, Math.max(0.15, localTarget.z)) * weight, -0.7, 0.7);
      const pitch = T.MathUtils.clamp(-Math.atan2(localTarget.y - 1.28, Math.hypot(localTarget.x, localTarget.z)) * weight, -0.3, 0.45);
      head.rotation.y = T.MathUtils.lerp(head.rotation.y, yaw, Math.min(1, dt * 6));
      head.rotation.x = T.MathUtils.lerp(head.rotation.x, pitch, Math.min(1, dt * 6));
    },
    applyWave(amount, time) {
      if (amount <= 0.001) return;
      const sway = Math.sin(time * 8.2) * 0.08 * amount;
      const wavePos = v(0.32, 0.72, 0.155).lerp(v(0.38 + sway, 1.18, 0.34), amount);
      left.update(wavePos, 0.08);
    },
    setStatusColor(hexColor, intensity = 0.8) {
      statusRingMat.color.setHex(hexColor);
      statusRingMat.emissive.setHex(hexColor);
      statusRingMat.emissiveIntensity = intensity;
    },
    setChassisTilt(pitch, roll) {
      tiltGroup.rotation.x = T.MathUtils.clamp(pitch, -0.04, 0.04);
      tiltGroup.rotation.z = T.MathUtils.clamp(roll, -0.04, 0.04);
    },
    setTorsoCrouch(amount) {
      torso.position.y = 0.92 - T.MathUtils.clamp(amount, 0, 1) * 0.18;
    },
    updateMopVisual() {},
    setRightHandClosure(c) {
      right.update(right.currentPos, T.MathUtils.clamp(c, 0, 0.85));
    },
    reset() {
      tiltGroup.rotation.set(0, 0, 0);
      statusRingMat.color.setHex(0x5ec6d4);
    }
  };
};
