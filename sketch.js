/*
 * Sources and AI use
 * - Initial prototype: OpenAI Codex (GPT-6), 2026-11-09, generated initial scene,
 *   robot integration, basic state machine, and starter p5.js dots/ellipses.
 * - Expanded v2/v3 development: Substantially modified and expanded by Rui Zhou (Group 18)
 *   with AI assistance (Gemini, 2026-12-05) to add bi-directional care resonance ribbons,
 *   3D perspective-projected LiDAR & floor rings, cat laser pointer beam & heart particles,
 *   real-time liquid slosh stability gauge & splash droplets, 7-DOF puppet & high-five
 *   reticles, floating 3D feedback popups, and a multi-map Care & Telemetry Mini-Radar.
 * - External references:
 *   p5.js Reference: https://p5js.org/reference/
 *   Three.js Documentation: https://threejs.org/docs/
 *   Astribot S1 URDF/MJCF: https://github.com/Astribot-Dev/astribot_descriptions
 *   URDFLoader: https://github.com/gkjohnson/urdf-loaders
 */
window.CareBot = window.CareBot || {};

CareBot.createCareEffects = function (parent, readScene, reducedMotion) {
  let clearEffects;
  let spawnPointerPulse;
  let radarVisible = true;

  const instance = new p5((p) => {
    // Arrays organizing repeated visual and game-feedback elements
    const particles = [];
    const ripples = [];
    const careWaves = [];
    const screenPulses = [];
    const floatingTexts = [];

    let lastState = '';
    let emissionTime = 0;
    let steamTime = 0;
    let waveEmitTime = 0;
    let simClock = 0;

    p.setup = () => {
      p.pixelDensity(Math.min(devicePixelRatio, 2));
      const cnv = p.createCanvas(parent.clientWidth, parent.clientHeight);
      cnv.elt.setAttribute('aria-hidden', 'true');
      p.textFont('ui-monospace, SFMono-Regular, Menlo, Consolas, monospace');
    };

    clearEffects = () => {
      particles.length = 0;
      ripples.length = 0;
      careWaves.length = 0;
      screenPulses.length = 0;
      floatingTexts.length = 0;
      lastState = '';
      emissionTime = 0;
      waveEmitTime = 0;
    };

    spawnPointerPulse = (sx, sy, label = '') => {
      screenPulses.push({ x: sx, y: sy, age: 0, life: 0.85, label });
    };

    // =======================================================================
    // Substantially modified by me: Rui Zhou (Group 18)
    // Original source: Starter createCareParticles / updateCareParticles in CareBot v1
    // What I changed: Redesigned the handoff effect into a bi-directional 3D
    // Care Resonance Wavefront system (`careWaves` array). Outbound harmonic
    // ribbons arc from CareBot's hand to the recipient; when a wavefront arrives
    // (`phase >= 1`), a conditional spawns a reciprocal rose-gold acknowledgment
    // wave back toward CareBot and expands a 3D perspective ring on the floor.
    // =======================================================================
    function spawnCareWave(origin, destination, palette, isReciprocal = false) {
      if (!origin || !destination) return;
      careWaves.push({
        origin: origin.clone(),
        destination: destination.clone(),
        age: 0,
        duration: isReciprocal ? 1.15 : 0.96,
        arcHeight: isReciprocal ? 0.34 : 0.24,
        lateralSway: p.random(-0.14, 0.14),
        palette,
        isReciprocal,
        trail: []
      });
    }

    function updateAndDrawCareWaves(dt, frame) {
      const { project, recipient, robot } = frame;
      for (let i = careWaves.length - 1; i >= 0; i--) {
        const wave = careWaves[i];
        wave.age += dt;
        const phase = wave.age / wave.duration;

        if (phase >= 1) {
          if (!wave.isReciprocal && !reducedMotion && recipient && robot) {
            spawnCareWave(recipient, robot.clone().setY(1.15), [245, 142, 128], true);
            createCareRipples(recipient.clone().setY(0.03), 1, [244, 168, 92], 1.15);
            createCareParticles(recipient, [248, 178, 102], 6, 'bloom');
          }
          careWaves.splice(i, 1);
          continue;
        }

        const arc = Math.sin(phase * Math.PI);
        const current = wave.origin.clone().lerp(wave.destination, phase);
        current.y += arc * wave.arcHeight;
        current.x += arc * wave.lateralSway;
        current.z += Math.sin(phase * Math.PI * 2) * wave.lateralSway * 0.45;

        wave.trail.push(current);
        if (wave.trail.length > (reducedMotion ? 5 : 14)) wave.trail.shift();

        p.noFill();
        for (let j = 1; j < wave.trail.length; j++) {
          const a = project(wave.trail[j - 1]);
          const b = project(wave.trail[j]);
          if (!a || !b) continue;
          const tailRatio = j / wave.trail.length;
          const alpha = tailRatio * Math.sin(phase * Math.PI) * 210;
          p.stroke(wave.palette[0], wave.palette[1], wave.palette[2], alpha);
          p.strokeWeight(1.2 + tailRatio * 2.8);
          p.line(a.x, a.y, b.x, b.y);
        }

        const headPt = project(current);
        if (headPt) {
          p.noStroke();
          const pulseAlpha = Math.sin(phase * Math.PI);
          p.fill(wave.palette[0], wave.palette[1], wave.palette[2], pulseAlpha * 55);
          p.circle(headPt.x, headPt.y, 18 * Math.min(1.5, headPt.scale));
          p.fill(255, 248, 232, pulseAlpha * 235);
          p.circle(headPt.x, headPt.y, 5.2 * Math.min(1.4, headPt.scale));
        }
      }
      p.noStroke();
    }

    // =======================================================================
    // Multi-mode 3D Volumetric Particle System (incl. Hearts & Water Splash!)
    // =======================================================================
    function drawHeartShape(cx, cy, size) {
      p.push();
      p.translate(cx, cy);
      p.beginShape();
      p.vertex(0, size * 0.35);
      p.bezierVertex(-size * 0.65, -size * 0.2, -size * 0.55, -size * 0.7, 0, -size * 0.3);
      p.bezierVertex(size * 0.55, -size * 0.7, size * 0.65, -size * 0.2, 0, size * 0.35);
      p.endShape(p.CLOSE);
      p.pop();
    }

    function createCareParticles(position, palette, count, kind = 'bloom') {
      if (!position) return;
      for (let i = 0; i < count; i++) {
        const angle = p.random(p.TWO_PI);
        const speed = kind === 'splash' ? p.random(0.45, 1.25)
          : kind === 'bloom' ? p.random(0.18, 0.62)
          : kind === 'heart' ? p.random(0.08, 0.25)
          : p.random(0.06, 0.24);
        particles.push({
          position: position.clone().add({
            x: p.random(-0.08, 0.08),
            y: kind === 'telemetry' ? -0.38 : p.random(-0.03, 0.06),
            z: p.random(-0.08, 0.08)
          }),
          vx: kind === 'steam' ? p.random(-0.03, 0.03) : Math.cos(angle) * speed,
          vy: kind === 'splash' ? p.random(0.55, 1.35)
            : kind === 'heart' ? p.random(0.32, 0.58)
            : kind === 'steam' ? p.random(0.16, 0.28)
            : kind === 'telemetry' ? p.random(0.05, 0.16)
            : p.random(0.14, 0.48),
          vz: kind === 'steam' ? p.random(-0.03, 0.03) : Math.sin(angle) * speed,
          swirl: p.random(0, p.TWO_PI),
          size: kind === 'heart' ? p.random(7.5, 12.5)
            : kind === 'steam' ? p.random(3.5, 6.8)
            : p.random(2.4, 5.4),
          age: 0,
          life: kind === 'splash' ? p.random(0.48, 0.88)
            : kind === 'heart' ? p.random(1.1, 1.85)
            : kind === 'steam' ? p.random(1.2, 2.1)
            : p.random(0.75, 1.85),
          palette,
          kind
        });
      }
    }

    function updateAndDrawParticles(dt, project) {
      p.noStroke();
      for (let i = particles.length - 1; i >= 0; i--) {
        const mote = particles[i];
        mote.age += dt;
        if (mote.age >= mote.life) {
          particles.splice(i, 1);
          continue;
        }
        const ratio = mote.age / mote.life;
        if (mote.kind === 'steam') {
          mote.position.x += (mote.vx + Math.sin(simClock * 2.5 + mote.swirl) * 0.04) * dt;
          mote.position.y += mote.vy * dt;
          mote.position.z += (mote.vz + Math.cos(simClock * 2.1 + mote.swirl) * 0.04) * dt;
        } else if (mote.kind === 'splash') {
          mote.vy -= 3.8 * dt;
          mote.position.x += mote.vx * dt;
          mote.position.y = Math.max(0.01, mote.position.y + mote.vy * dt);
          mote.position.z += mote.vz * dt;
        } else if (mote.kind === 'bloom') {
          mote.vy -= 0.18 * dt;
          mote.position.x += mote.vx * dt;
          mote.position.y += mote.vy * dt;
          mote.position.z += mote.vz * dt;
        } else {
          mote.position.x += mote.vx * dt;
          mote.position.y += mote.vy * dt;
          mote.position.z += mote.vz * dt;
        }

        const point = project(mote.position);
        if (!point) continue;
        const opacity = Math.sin(Math.PI * ratio);
        const s = mote.size * Math.min(1.45, Math.max(0.65, point.scale));

        if (mote.kind === 'heart') {
          p.fill(mote.palette[0], mote.palette[1], mote.palette[2], opacity * 235);
          drawHeartShape(point.x, point.y, s);
        } else if (mote.kind === 'steam') {
          p.fill(mote.palette[0], mote.palette[1], mote.palette[2], opacity * 46);
          p.circle(point.x, point.y, s * (1.2 + ratio * 1.6));
        } else {
          p.fill(mote.palette[0], mote.palette[1], mote.palette[2], opacity * 38);
          p.circle(point.x, point.y, s * 3.2);
          p.fill(mote.palette[0], mote.palette[1], mote.palette[2], opacity * 235);
          p.circle(point.x, point.y, s);
        }
      }
    }

    // =======================================================================
    // Floating 3D Gameplay Popups (Spill, Clean, Purr, Steady, High-Five!)
    // =======================================================================
    function spawnFloatingText(position, text, palette = [42, 118, 102]) {
      if (!position || !text) return;
      floatingTexts.push({
        position: position.clone().add({ x: 0, y: 0.18, z: 0 }),
        text,
        palette,
        age: 0,
        life: 1.85
      });
    }

    function updateAndDrawFloatingTexts(dt, project) {
      p.textAlign(p.CENTER, p.CENTER);
      p.textSize(12);
      for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.age += dt;
        if (ft.age >= ft.life) {
          floatingTexts.splice(i, 1);
          continue;
        }
        ft.position.y += 0.26 * dt;
        const pt = project(ft.position);
        if (!pt) continue;
        const fade = ft.age < 0.2 ? ft.age / 0.2 : 1 - (ft.age - 0.2) / (ft.life - 0.2);
        const alpha = p.constrain(fade * 245, 0, 245);
        const tw = p.textWidth(ft.text) + 18;
        p.noStroke();
        p.fill(252, 250, 244, alpha * 0.92);
        p.rect(pt.x - tw * 0.5, pt.y - 12, tw, 24, 99);
        p.stroke(ft.palette[0], ft.palette[1], ft.palette[2], alpha * 0.85);
        p.strokeWeight(1.4);
        p.noFill();
        p.rect(pt.x - tw * 0.5, pt.y - 12, tw, 24, 99);
        p.noStroke();
        p.fill(32, 54, 48, alpha);
        p.text(ft.text, pt.x, pt.y + 0.5);
      }
    }

    // =======================================================================
    // 3D Rings, Mop Vortex, Cat Laser Beam, Slosh Gauge & Puppet Cursor
    // =======================================================================
    function drawWorldRing(project, center, radius, yOffset, rgb, alpha, weight = 1.5, dashed = false) {
      const segs = 36;
      const sample = center.clone();
      sample.y = yOffset;
      p.noFill();
      p.stroke(rgb[0], rgb[1], rgb[2], alpha);
      p.strokeWeight(weight);

      if (dashed) {
        for (let i = 0; i < segs; i += 2) {
          const a0 = (i / segs) * p.TWO_PI + simClock * 0.55;
          const a1 = ((i + 1) / segs) * p.TWO_PI + simClock * 0.55;
          sample.set(center.x + Math.cos(a0) * radius, yOffset, center.z + Math.sin(a0) * radius);
          const p0 = project(sample);
          sample.set(center.x + Math.cos(a1) * radius, yOffset, center.z + Math.sin(a1) * radius);
          const p1 = project(sample);
          if (p0 && p1) p.line(p0.x, p0.y, p1.x, p1.y);
        }
      } else {
        p.beginShape();
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * p.TWO_PI;
          sample.set(center.x + Math.cos(a) * radius, yOffset, center.z + Math.sin(a) * radius);
          const pt = project(sample);
          if (!pt) {
            p.endShape();
            p.beginShape();
            continue;
          }
          p.vertex(pt.x, pt.y);
        }
        p.endShape();
      }
      p.noStroke();
    }

    function createCareRipples(position, count, palette = [217, 143, 63], maxRadius = 1.35) {
      if (!position) return;
      for (let i = 0; i < count; i++) {
        ripples.push({
          position: position.clone(),
          age: i * -0.22,
          life: 1.75,
          palette,
          maxRadius
        });
      }
    }

    function updateAndDrawRipples(dt, project) {
      for (let i = ripples.length - 1; i >= 0; i--) {
        const ripple = ripples[i];
        ripple.age += dt;
        if (ripple.age >= ripple.life) {
          ripples.splice(i, 1);
        } else if (ripple.age >= 0) {
          const phase = ripple.age / ripple.life;
          const radius = 0.14 + (1 - (1 - phase) ** 2) * ripple.maxRadius;
          const alpha = (1 - phase) * 185;
          drawWorldRing(project, ripple.position, radius, ripple.position.y, ripple.palette, alpha, 1.6, false);
        }
      }
    }

    function drawRobotTelemetryHalo(frame) {
      const { project, robot, state, inCareZone, speed, mopMode, puppetMode, clickBeacon, pathPoints } = frame;
      if (!robot) return;

      let haloColor = [78, 180, 196];
      if (mopMode) haloColor = [58, 218, 196];
      else if (puppetMode) haloColor = [238, 156, 76];
      else if (state === 'DELIVER' || state === 'SUCCESS') haloColor = [242, 162, 78];
      else if (inCareZone) haloColor = [232, 176, 92];
      else if (state === 'REACH' || state === 'GRASP' || state === 'LIFT') haloColor = [92, 198, 148];

      const baseR = 0.48 + Math.sin(simClock * 3.0) * 0.018;
      drawWorldRing(project, robot, baseR, 0.02, haloColor, 150, 1.6, true);

      // Extra spinning vortex aura when [Q] Mop Mode is active!
      if (mopMode) {
        drawWorldRing(project, robot, 0.64, 0.025, [72, 226, 204], 165, 2.0, true);
      } else if (inCareZone || speed > 0.08) {
        drawWorldRing(project, robot, baseR + 0.16, 0.02, haloColor, 65, 1.1, false);
      }

      if (pathPoints && pathPoints.length >= 2) {
        const sample = robot.clone();
        for (let s = 0; s < pathPoints.length - 1; s++) {
          const a = pathPoints[s];
          const b = pathPoints[s + 1];
          const segLen = a.distanceTo(b);
          const steps = Math.max(2, Math.ceil(segLen / 0.24));
          p.noFill();
          p.stroke(haloColor[0], haloColor[1], haloColor[2], 125);
          p.strokeWeight(2.0);
          const pa = project(a);
          const pb = project(b);
          if (pa && pb) p.line(pa.x, pa.y, pb.x, pb.y);

          p.noStroke();
          for (let k = 0; k < steps; k++) {
            const flowT = ((k + (simClock * 2.8) % 1) / steps);
            if (flowT > 1) continue;
            sample.copy(a).lerp(b, flowT);
            sample.y = 0.03;
            const pt = project(sample);
            if (pt) {
              p.fill(255, 250, 235, 200);
              p.circle(pt.x, pt.y, 4.2);
            }
          }
        }
      }

      if (clickBeacon) {
        const pulse = (simClock * 1.8) % 1;
        drawWorldRing(project, clickBeacon.position, 0.16 + pulse * 0.34, 0.025, [86, 186, 172], (1 - pulse) * 200, 1.8, false);
        const centerPt = project(clickBeacon.position);
        if (centerPt) {
          p.noStroke();
          p.fill(86, 186, 172, 210);
          p.circle(centerPt.x, centerPt.y, 6.5);
        }
      }
      p.noStroke();
    }

    // Feature 1: Right-Click Green Cat Laser Pointer Beam!
    function drawCatLaser(frame) {
      const { project, laserPoint, robot } = frame;
      if (!laserPoint || !robot) return;
      const headOrigin = robot.clone().setY(1.36);
      const pHead = project(headOrigin);
      const pDot = project(laserPoint);
      if (pHead && pDot) {
        p.stroke(82, 245, 138, 135);
        p.strokeWeight(1.8);
        p.line(pHead.x, pHead.y, pDot.x, pDot.y);
      }
      drawWorldRing(project, laserPoint, 0.09 + Math.sin(simClock * 16) * 0.025, 0.02, [75, 248, 128], 210, 1.6, false);
      if (pDot) {
        p.noStroke();
        p.fill(85, 255, 142, 85);
        p.circle(pDot.x, pDot.y, 22);
        p.fill(195, 255, 210, 250);
        p.circle(pDot.x, pDot.y, 7.5);
      }
    }

    // Feature 2: Real-Time Liquid Slosh Balance Gauge beside carried cup!
    function drawLiquidSloshGauge(frame) {
      const { project, activePos, carryingLiquid, slosh } = frame;
      if (!carryingLiquid || !activePos) return;
      const anchor = project(activePos);
      if (!anchor) return;

      const gx = anchor.x + 34;
      const gy = anchor.y - 26;
      const barH = 44;
      const barW = 10;
      const level = p.constrain(slosh || 0, 0, 1);

      const col = level > 0.72 ? [232, 92, 76] : level > 0.38 ? [238, 166, 68] : [76, 192, 184];

      p.push();
      p.fill(250, 251, 246, 225);
      p.stroke(60, 88, 82, 95);
      p.strokeWeight(1);
      p.rect(gx - 5, gy - barH * 0.5 - 4, barW + 10, barH + 8, 7);

      p.noStroke();
      p.fill(224, 232, 226);
      p.rect(gx, gy - barH * 0.5, barW, barH, 4);

      const fillH = Math.max(5, level * barH);
      p.fill(col[0], col[1], col[2], 235);
      p.rect(gx, gy + barH * 0.5 - fillH, barW, fillH, 4);

      if (level > 0.45) {
        p.fill(col[0], col[1], col[2], 240);
        p.textSize(9.5);
        p.textAlign(p.LEFT, p.CENTER);
        p.text(level > 0.72 ? 'SPILL!' : 'SLOSH', gx + 15, gy);
      }
      p.pop();
    }

    // Feature 3: [Tab] Puppet Arm Cursor & High-Five Target Ring!
    function drawPuppetHUD(frame) {
      const { project, puppetTarget, highFiveReady, highFivePos } = frame;
      if (highFiveReady && highFivePos) {
        const hfScreen = project(highFivePos);
        if (hfScreen) {
          const r = 22 + Math.sin(simClock * 6) * 3.5;
          p.noFill();
          p.stroke(244, 174, 62, 225);
          p.strokeWeight(2.2);
          p.circle(hfScreen.x, hfScreen.y, r * 2);
          p.noStroke();
          p.fill(252, 248, 236, 235);
          p.rect(hfScreen.x - 48, hfScreen.y - r - 24, 96, 20, 6);
          p.fill(178, 102, 24);
          p.textSize(10.5);
          p.textAlign(p.CENTER, p.CENTER);
          p.text('✋ HIGH-FIVE!', hfScreen.x, hfScreen.y - r - 14);
        }
      }

      if (puppetTarget) {
        const pt = project(puppetTarget);
        if (pt) {
          p.noFill();
          p.stroke(242, 152, 68, 220);
          p.strokeWeight(1.8);
          p.circle(pt.x, pt.y, 24);
          p.line(pt.x - 16, pt.y, pt.x - 7, pt.y);
          p.line(pt.x + 7, pt.y, pt.x + 16, pt.y);
          p.line(pt.x, pt.y - 16, pt.x, pt.y - 7);
          p.line(pt.x, pt.y + 7, pt.x, pt.y + 16);
          p.noStroke();
          p.fill(255, 196, 112, 230);
          p.circle(pt.x, pt.y, 6);
        }
      }
    }

    function drawInteractiveReticle(frame) {
      if (frame.puppetTarget) return;
      const { project, hovered, nearbyPrompt } = frame;
      const targetInfo = hovered || nearbyPrompt;
      if (!targetInfo || !targetInfo.worldPos) return;

      const screen = project(targetInfo.worldPos);
      if (!screen) return;

      const r = 18 + Math.sin(simClock * 4.5) * 2.5;
      const isWarm = targetInfo.type === 'deliver' || targetInfo.type === 'recipient' || targetInfo.type === 'lamp' || targetInfo.type === 'cat';
      const col = isWarm ? [218, 134, 56] : [42, 118, 108];

      p.push();
      p.translate(screen.x, screen.y);
      p.noFill();
      p.stroke(col[0], col[1], col[2], 205);
      p.strokeWeight(1.8);
      for (let k = 0; k < 4; k++) {
        const baseA = simClock * 0.9 + k * p.HALF_PI;
        p.arc(0, 0, r * 2, r * 2, baseA, baseA + 0.55);
      }
      p.pop();

      if (targetInfo.label) {
        p.textSize(11);
        const tw = p.textWidth(targetInfo.label) + 18;
        const px = p.constrain(screen.x, tw * 0.5 + 10, p.width - tw * 0.5 - 10);
        const py = Math.max(46, screen.y - r - 18);
        p.noStroke();
        p.fill(252, 250, 243, 232);
        p.rect(px - tw * 0.5, py - 12, tw, 23, 6);
        p.stroke(col[0], col[1], col[2], 120);
        p.strokeWeight(1);
        p.noFill();
        p.rect(px - tw * 0.5, py - 12, tw, 23, 6);
        p.noStroke();
        p.fill(35, 58, 52);
        p.textAlign(p.CENTER, p.CENTER);
        p.text(targetInfo.label, px, py - 0.5);
      }
    }

    function updateAndDrawScreenPulses(dt) {
      for (let i = screenPulses.length - 1; i >= 0; i--) {
        const sp = screenPulses[i];
        sp.age += dt;
        if (sp.age >= sp.life) {
          screenPulses.splice(i, 1);
          continue;
        }
        const t = sp.age / sp.life;
        p.noFill();
        p.stroke(72, 148, 134, (1 - t) * 185);
        p.strokeWeight(1.6);
        p.circle(sp.x, sp.y, 10 + t * 52);
      }
      p.noStroke();
    }

    // =======================================================================
    // p5.js Spatial LiDAR & Empathy Mini-Radar (incl. Cat & Spill Puddles!)
    // =======================================================================
    function drawCareRadar(frame) {
      if (!radarVisible || p.width < 520) return;
      const { robot, robotYaw, recipient, catPos, puddles, obstacles, itemsList, pathPoints, inCareZone } = frame;
      if (!robot || !obstacles) return;

      const rw = 148;
      const rh = 112;
      const rx = 14;
      const ry = p.height - rh - 52;

      const mapX = (wx) => rx + ((wx + 5.6) / 11.2) * rw;
      const mapY = (wz) => ry + ((wz + 4.2) / 8.4) * rh;

      p.push();
      p.fill(248, 250, 244, 218);
      p.stroke(56, 92, 84, 70);
      p.strokeWeight(1);
      p.rect(rx, ry, rw, rh, 9);

      p.stroke(120, 145, 136, 35);
      for (let gx = 1; gx < 4; gx++) p.line(rx + (rw * gx) / 4, ry + 4, rx + (rw * gx) / 4, ry + rh - 4);
      for (let gy = 1; gy < 3; gy++) p.line(rx + 4, ry + (rh * gy) / 3, rx + rw - 4, ry + (rh * gy) / 3);

      p.noStroke();
      p.fill(158, 174, 166, 115);
      for (const obs of obstacles) {
        p.circle(mapX(obs.x), mapY(obs.z), (obs.r * 2 * rw) / 11.2);
      }

      // Spilled water puddles on radar
      if (puddles?.length) {
        p.fill(72, 192, 216, 200);
        for (const pd of puddles) p.circle(mapX(pd.x), mapY(pd.z), 6.2);
      }

      if (pathPoints && pathPoints.length >= 2) {
        p.noFill();
        p.stroke(68, 165, 178, 190);
        p.strokeWeight(1.4);
        p.beginShape();
        for (const pt of pathPoints) p.vertex(mapX(pt.x), mapY(pt.z));
        p.endShape();
        p.noStroke();
      }

      if (itemsList) {
        for (const item of itemsList) {
          if (item.delivered) continue;
          p.fill(item.palette[0], item.palette[1], item.palette[2], 225);
          p.circle(mapX(item.homePos.x), mapY(item.homePos.z), 5.5);
        }
      }

      // Therapy Cat dot on radar
      if (catPos) {
        p.fill(232, 134, 58, 235);
        p.circle(mapX(catPos.x), mapY(catPos.z), 5.2);
      }

      if (recipient) {
        const px = mapX(recipient.x);
        const py = mapY(recipient.z);
        const pulse = 10 + Math.sin(simClock * 2.8) * 3.5;
        p.fill(238, 158, 78, inCareZone ? 95 : 55);
        p.circle(px, py, pulse * 1.9);
        p.fill(222, 128, 56, 235);
        p.circle(px, py, 6.5);
      }

      const bx = mapX(robot.x);
      const by = mapY(robot.z);
      const screenAngle = Math.atan2(Math.cos(robotYaw || 0), Math.sin(robotYaw || 0));
      p.fill(62, 168, 182, 65);
      p.arc(bx, by, 34, 34, screenAngle - 0.48, screenAngle + 0.48, p.PIE);
      p.fill(36, 98, 92, 245);
      p.circle(bx, by, 6.8);

      p.fill(58, 86, 78, 210);
      p.textSize(8.5);
      p.textAlign(p.LEFT, p.TOP);
      const mapTag = frame.mapTitle || 'SUITE MAP';
      p.text(inCareZone ? 'RADAR · GENTLE ZONE' : `RADAR · ${mapTag}`, rx + 7, ry + 5);
      p.pop();
    }

    // =======================================================================
    // State & Gameplay Event Effect Director
    // =======================================================================
    function processGameplayEvents(events) {
      if (!events?.length) return;
      for (const ev of events) {
        spawnFloatingText(ev.position, ev.text, ev.palette);
        if (ev.type === 'spill') {
          createCareParticles(ev.position, [86, 198, 226], reducedMotion ? 6 : 22, 'splash');
          createCareRipples(ev.position.clone().setY(0.02), 2, [86, 198, 226], 0.68);
        } else if (ev.type === 'clean') {
          createCareParticles(ev.position, [98, 224, 188], reducedMotion ? 5 : 16, 'bloom');
          createCareRipples(ev.position.clone().setY(0.02), 2, [98, 224, 188], 0.75);
        } else if (ev.type === 'pet_cat' || ev.type === 'cat_cuddle') {
          createCareParticles(ev.position, [244, 118, 142], reducedMotion ? 4 : 10, 'heart');
          createCareRipples(ev.position.clone().setY(0.02), 2, [244, 142, 158], 0.85);
        } else if (ev.type === 'high_five') {
          createCareParticles(ev.position, [248, 186, 72], reducedMotion ? 8 : 28, 'bloom');
          createCareParticles(ev.position, [246, 126, 142], reducedMotion ? 3 : 8, 'heart');
          createCareRipples(ev.position, 3, [248, 186, 72], 1.25);
        } else if (ev.type === 'steady') {
          createCareParticles(ev.position, [246, 186, 84], reducedMotion ? 6 : 18, 'bloom');
        }
      }
    }

    function updateCareEffects(frame, dt) {
      processGameplayEvents(frame.events);

      const { state, activePos, cup, recipient, robot, kettleSteam, speed, mopMode, isWaving, activePalette } = frame;
      const focusItemPos = activePos || cup;
      const warmCol = activePalette || [244, 165, 75];

      steamTime -= dt;
      if (steamTime <= 0 && !reducedMotion) {
        if (kettleSteam) createCareParticles(kettleSteam, [242, 245, 240], 1, 'steam');
        if (frame.pondMist) {
          createCareParticles(
            frame.pondMist.clone().add({ x: p.random(-0.5, 0.5), y: 0, z: p.random(-0.3, 0.3) }),
            [225, 244, 240],
            1,
            'steam'
          );
        }
        if (cup && state === 'IDLE') {
          createCareParticles(cup.clone().add({ x: 0, y: 0.08, z: 0 }), [235, 244, 242], 1, 'steam');
        }
        steamTime = 0.28;
      }

      if (isWaving) {
        waveEmitTime -= dt;
        if (waveEmitTime <= 0 && recipient && robot) {
          spawnCareWave(robot.clone().setY(1.22), recipient, [118, 198, 178], false);
          waveEmitTime = 0.55;
        }
      }

      if (state !== lastState) {
        if (state === 'GRASP' && focusItemPos) {
          createCareRipples(focusItemPos, 2, [96, 196, 152], 0.55);
        }
        if (state === 'SUCCESS' && focusItemPos) {
          createCareParticles(focusItemPos, warmCol, reducedMotion ? 10 : 48, 'bloom');
          createCareRipples(focusItemPos, reducedMotion ? 1 : 4, warmCol, 1.45);
          if (recipient) {
            createCareRipples(recipient.clone().setY(0.03), reducedMotion ? 1 : 3, [242, 168, 84], 2.1);
          }
        }
        lastState = state;
        emissionTime = 0;
      }

      emissionTime -= dt;
      if (emissionTime > 0) return;

      if (state === 'DELIVER' && focusItemPos && recipient) {
        spawnCareWave(focusItemPos, recipient, warmCol, false);
        createCareParticles(focusItemPos, warmCol, reducedMotion ? 1 : 3, 'grasp');
        emissionTime = reducedMotion ? 0.35 : 0.19;
      } else if ((state === 'REACH' || state === 'GRASP' || state === 'LIFT') && focusItemPos) {
        createCareParticles(focusItemPos, [112, 196, 158], reducedMotion ? 1 : 2, 'grasp');
        emissionTime = 0.15;
      } else if (mopMode || speed > 0.12 || state === 'APPROACH_TABLE' || state === 'APPROACH_PERSON') {
        createCareParticles(robot, mopMode ? [78, 224, 202] : [85, 172, 184], reducedMotion ? 1 : 2, 'telemetry');
        emissionTime = mopMode ? 0.08 : 0.12;
      } else if (state === 'IDLE' && !reducedMotion && focusItemPos) {
        createCareParticles(focusItemPos, [132, 182, 168], 1, 'grasp');
        emissionTime = 0.55;
      }
    }

    p.draw = () => {
      p.clear();
      const frame = readScene();
      if (!frame) return;
      const dt = Math.min(p.deltaTime / 1000, 0.05);
      simClock += dt;

      updateCareEffects(frame, dt);
      drawRobotTelemetryHalo(frame);
      drawCatLaser(frame);
      updateAndDrawRipples(dt, frame.project);
      updateAndDrawCareWaves(dt, frame);
      updateAndDrawParticles(dt, frame.project);
      drawLiquidSloshGauge(frame);
      drawPuppetHUD(frame);
      drawInteractiveReticle(frame);
      updateAndDrawFloatingTexts(dt, frame.project);
      updateAndDrawScreenPulses(dt);
      drawCareRadar(frame);
    };
  }, parent);

  return {
    reset() {
      clearEffects();
      if (instance.canvas) instance.clear();
    },
    resize(width, height) {
      if (instance.canvas) instance.resizeCanvas(width, height);
    },
    pulse(x, y, label) {
      spawnPointerPulse?.(x, y, label);
    },
    toggleRadar() {
      radarVisible = !radarVisible;
      return radarVisible;
    },
    get radarVisible() {
      return radarVisible;
    }
  };
};
