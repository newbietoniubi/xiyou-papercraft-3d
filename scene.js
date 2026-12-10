// scene.js
// ===========================================================================================================
// PAPER SPEC (papercraft SKILL.md Section 3)
// BRIEF      40s 1080p@60fps single-take 3D papercraft film: on a warm rice-white Xuan-paper tabletop, opening
//            from a single flat square sheet at centre; Red-Cape Great Sage Sun Wukong & Mount Huaguo scenery lie
//            flat on the sheet then snap upright and set off at constant speed; spiralling outward in 4 directions
//            to fill a complete 3x3 grid of 9 Journey-to-the-West miniature worlds; each new square sheet slides out
//            flat from underneath (no centre fold) with parts already flat & folded inward against overhang, dense
//            large-scale packing, early rapid pop-up; Wukong interacts with 9 mythical spirits to collect Immortal Qi,
//            forming a glowing golden auspicious-cloud & travel-pass seal trail; pulls back to hold the full 3x3 scroll.
// SUBJECT    Journey to the West 9-Grid Spiral Pop-Up Scroll (西游九宫格立体纸艺长卷), led by Red-Cape Sun Wukong.
// STOCK      Warm rice-white Xuan cardstock (#faf3e3), subtle mulberry fibre, dead-matte paper shader.
// PALETTE    Tabletop #efe6d4, Xuan sheet #f6efe0, Cinnabar #c84632, Orpiment Gold #df9f38, Malachite #52876a,
//            Azurite #376a82, Sea Jade #45848c, Ochre #b87042, Mulberry Plum #6c5078, Pine Ink #352318, Amber Leak #9e5d2c.
// LIGHT      Warm side key #ffe2ba (3.0, [-0.8, 0.95, 0.55]), frontal fill #f5e2c8 (0.85), shadowExtent 66, map 4096.
// LENS       26 deg macro FOV, pitch 43.5-52.5 deg down, dynamic tilt-shift band (0.34 tracking -> 0.80 full 3x3 finale).
// FORMAT     1920x1080 (16:9 1080p), 60 fps, 40.0 s (2400 frames), H.264 High BT.709 + 48kHz stereo AAC (-16 LUFS).
// MOTION     Flat-slide under-sheet emergence (no mid-fold), inward-folded flat stack, FlapSpring rapid pop-up,
//            arc-length constant-speed spiral walk, silky front-three-quarter tracking camera -> 3x3 wide hold.
// LIFE       Golden peach petals, glowing immortal-qi motes, soaring white paper cranes, 9 interactive spirits & bursts.
// TYPES      makeCard, crossCard (+ & V-fold), fanCard, boxFold, prismFold, platform, extrudedLayerStack, 18-card T-figure.
// SOUND      Original Guofeng instrumental (Guzheng, Dizi, Pipa, progressive Strings, Bianzhong finale) + frame-locked
//            cardstock slide friction, crisp pop-up "click/snap" ASMR, and pentatonic golden bell chimes.
// ===========================================================================================================
import * as THREE from 'three';
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { cardClips } from 'papercraft/lib/paperkit-3d.js';
import { checkContinuity } from 'papercraft/lib/paper-motion.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import { createHarness } from './harness.js';
import {
  H_HERO, TILE_HALF, TILE_TOP_Y, TIMELINE, INTERACTION_SPOTS,
  buildSpiralPath, buildSchedule, createFilmCameraEvaluator, clamp, lerp, smoothstep,
} from './grid-physics.js';
import { buildGreatSageWukong, buildGoldenTrailAndSeals } from './wukong.js?v=2';
import { PAL, buildAllNineWorlds } from './worlds.js?v=2';
import { setupInteractiveExperience } from './interactive.js?v=2';

const IS_CAPTURE = new URLSearchParams(location.search).has('capture');

// 1. 构建精确弧长参数化的 3×3 九宫格螺旋路径与 40 秒事件时刻表
const spiral = buildSpiralPath();
const schedule = buildSchedule(spiral);
const evalCam = createFilmCameraEvaluator(spiral, schedule);

// 2. 初始化 papercraft 3D 渲染管线 (暖宣纸桌面、4096 软阴影覆盖全幅九宫格、移轴微距后处理)
const H = createHarness({
  bounds: { x0: -108, x1: 108, z0: -108, z1: 108 },
  ground: PAL.tabletop,
  stock: '#faf3e3',
  heroHeight: H_HERO,
  autoOpen: false,
  roam: true,
  crossTurn: 36,
  view: { pitch: 48, dist: 50, fov: 26, target: [0, 1.2, 0] },
  light: {
    key: '#ffe2ba',
    keyIntensity: 2.98,
    keyDir: [-0.78, 0.96, 0.56],
    fill: '#f5e2c8',
    fillIntensity: 0.86,
    sky: '#fff5e2',
    ground: '#c4ab86',
    skyIntensity: 0.44,
    leak: '#9e5d2c',
    shadowExtent: 66,
    distance: 165,
    mapSize: 4096,
    softness: 0.25,
    maxPenumbra: 1.22,
  },
  lens: {
    focusBand: 0.34,
    ramp: 0.32,
    maxBlur: 15,
    haze: '#eadbc2',
    hazeStart: 48,
    hazeEnd: 135,
    hazeAmount: 0.18,
    aoTint: '#5c3416',
    shadowTint: '#3b210d',
    exposure: 0.79,
    contrast: 1.18,
    saturation: 0.98,
    greenDesat: 0.12,
    tint: [1.03, 0.99, 0.975],
    vignette: 0.035,
  },
});

// 3. 绘制暖宣纸米白桌面 (含细腻宣纸水纹晕染与九宫格长卷外围典雅淡金装裱框线，拉远全景绝不露黑边或天空)
H.printGround(({ g, W, H: GH, ppu, X, Z, rnd, washes }) => {
  washes(['#e8dcc4', '#f4ecdc', '#e5d6ba'], {
    scales: [[45, 160, 420, 0.22], [140, 45, 130, 0.15], [420, 10, 28, 0.08]],
  });
  // 九宫格画卷外围淡雅装裱双细线框 ([-38.8, +38.8]，恰在 3×3 九宫格 [-36.4, +36.4] 外侧留出宣纸锦边)
  const b0 = 38.8, b1 = 39.6;
  g.strokeStyle = 'rgba(168, 122, 56, 0.28)';
  g.lineWidth = 0.10 * ppu;
  g.strokeRect(X(-b0), Z(-b0), (2 * b0) * ppu, (2 * b0) * ppu);
  g.strokeStyle = 'rgba(168, 122, 56, 0.16)';
  g.lineWidth = 0.06 * ppu;
  g.strokeRect(X(-b1), Z(-b1), (2 * b1) * ppu, (2 * b1) * ppu);
  // 宣纸天然云母金星微斑
  for (let i = 0; i < 420; i++) {
    const px = rnd() * W, py = rnd() * GH, r = (0.4 + rnd() * 1.1);
    g.fillStyle = rnd() < 0.5 ? 'rgba(214, 168, 84, 0.22)' : 'rgba(255, 250, 238, 0.45)';
    g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
  }
}, { ppu: 14, seed: 77 });

// 4. 构建九大西游微缩世界、18卡红披风齐天大圣、发光祥云金纹与九印通关文牒轨迹
const worlds = buildAllNineWorlds({
  scene: H.scene,
  paper: H.paper,
  spiral,
  schedule,
  glowing: H.glowing,
});

const wukong = buildGreatSageWukong(H.paper);
H.scene.add(wukong.standHinge.group);

const trailSystem = buildGoldenTrailAndSeals({
  scene: H.scene,
  paper: H.paper,
  spiral,
});

// 5. 构建鲜活纸艺生态 (飘落仙桃花瓣、发光仙气微粒、高空瑞鹤编队、以及九次采集仙气的鎏金礼花迸发！)
const life = createLife({
  scene: H.scene,
  camera: H.camera,
  heroHeight: H_HERO,
  seed: 108,
  wind: [0.88, 0.42],
  box: { w: 28, d: 26, h: 7.0 },
  groundY: () => TILE_TOP_Y,
});
life.fallers({
  count: 28,
  cut: 'petal',
  colors: ['#f6c8be', '#fae29c', '#f7efe0'],
  size: [0.16, 0.25],
  fall: [0.55, 0.95],
  sway: 0.5,
});
life.motes({
  count: 42,
  cut: 'disc',
  colors: ['#ffd878', '#ffeab0'],
  size: [0.04, 0.07],
  rise: 0.16,
  glow: 1.35,
  height: [0.35, 2.8],
});
life.flock({
  size: 5,
  every: 16,
  cross: 11,
  height: 3.1,
  span: 42,
  wing: 0.34,
  colors: ['#faf4e8', '#f2d998'],
});
const qiBurst = life.bursts({
  capacity: 144,
  cut: 'flake',
  colors: ['#ffd86b', '#ffae34', '#e85238', '#fff5d6'],
  size: [0.11, 0.20],
  gravity: 0.85,
  drag: 1.6,
  glow: 1.55,
});

// 6. 绑定 40 秒一镜到底确定性步进逻辑 (零随机漂移，任何时刻 restart(); step(T) 100% 精确复现)
let wukongRisen = false;
const burstFired = new Array(9).fill(false);
let lastHeading = spiral.sampleAtDist(0).heading;
let lastFootStep = 0;

function resetFilmState() {
  wukongRisen = false;
  burstFired.fill(false);
  const startPose = spiral.sampleAtDist(0);
  lastHeading = startPose.heading;
  lastFootStep = 0;

  worlds.reset();
  trailSystem.reset();
  wukong.standHinge.reset(0);
  wukong.standHinge.group.position.set(startPose.x, TILE_TOP_Y + 0.045, startPose.z);
  wukong.standHinge.group.rotation.y = startPose.heading;
  wukong.poseAt(0, 0, 0, 0);
  life.reset(H.target);
}

H.onRestart(resetFilmState);

let interactive = null;

H.onStep((time, dt) => {
  if (!IS_CAPTURE && interactive) {
    interactive.stepInteractive(dt);
    return;
  }

  // A. 九宫格滑出与提前快速弹立更新 (录制模式确定性步进)
  worlds.update(dt, time, H.recordFlap);

  // B. 红披风大圣开场从平贴纸面弹立 (1.52s) + 严格匀速螺旋前行 (3.45s ~ 32.85s)
  if (!wukongRisen && time >= TIMELINE.wukongRise) {
    wukongRisen = true;
    wukong.standHinge.set(1, 0);
    H.recordFlap({ size: 0.45, up: true, pan: 0, distance: 1, key: 'wukong-rise' });
  }
  wukong.standHinge.update(dt);

  const curDist = schedule.distAtTime(time);
  const sample = spiral.sampleAtDist(curDist);
  const isWalking = time > TIMELINE.walkStart && time < TIMELINE.walkEnd;
  const gait = isWalking
    ? smoothstep(TIMELINE.walkStart, TIMELINE.walkStart + 0.28, time) * (1 - smoothstep(TIMELINE.walkEnd - 0.32, TIMELINE.walkEnd, time))
    : 0;

  // 平滑朝向过滤，转角自然圆润
  const dHead = Math.atan2(Math.sin(sample.heading - lastHeading), Math.cos(sample.heading - lastHeading));
  lastHeading = Math.atan2(Math.sin(lastHeading + dHead * Math.min(1, dt * 11)), Math.cos(lastHeading + dHead * Math.min(1, dt * 11)));

  // 检测是否正处于任一地域仙气采集挥棒互动窗口
  let salute = 0;
  for (let tid = 0; tid < 9; tid++) {
    const it = schedule.tiles[tid].interactTime;
    const u = (time - (it - 0.25)) / 0.85;
    if (u > 0 && u < 1) salute = Math.max(salute, Math.sin(u * Math.PI));
    if (!burstFired[tid] && time >= it) {
      burstFired[tid] = true;
      const sp = INTERACTION_SPOTS[tid];
      // 仙气金芒在神兽仙灵与大圣之间绚丽迸发升腾！
      qiBurst.spawn([(sp.spiritX + sample.x) * 0.5, TILE_TOP_Y + 1.8, (sp.spiritZ + sample.z) * 0.5], {
        count: 16,
        speed: 1.45,
        scale: 1.15,
      });
    }
  }

  // 结尾拉远定格时大圣面向南偏东朝镜头挥棒致礼定格
  if (time >= TIMELINE.walkEnd) {
    const endTurn = smoothstep(TIMELINE.walkEnd, TIMELINE.walkEnd + 0.9, time);
    const faceCamYaw = 0.15;
    const dh2 = Math.atan2(Math.sin(faceCamYaw - lastHeading), Math.cos(faceCamYaw - lastHeading));
    lastHeading += dh2 * endTurn * Math.min(1, dt * 6);
  }

  wukong.standHinge.group.position.set(sample.x, TILE_TOP_Y + 0.045, sample.z);
  wukong.standHinge.group.rotation.y = lastHeading;
  wukong.poseAt(curDist, gait, time, salute);

  // 轻柔纸面脚步声事件记录
  const stepIdx = Math.floor(curDist / 2.05);
  if (stepIdx !== lastFootStep && isWalking) {
    lastFootStep = stepIdx;
    H.recordStep({ surface: 'path', foot: stepIdx & 1, pan: 0 });
  }

  // C. 更新发光祥云金纹轨迹与九枚通关文牒朱印金帖
  trailSystem.update(dt, time, curDist, schedule);

  // D. 更新纸艺生态粒子
  life.update(dt, H.target);
});

// 7. 丝滑侧前方跟拍 -> 结尾 3×3 九宫格全景拉远镜头控制器 (动态拓宽移轴景深带与阴影盒)
let lastPostPull = -1;
H.setCameraController((time, dt, ctx) => {
  if (!IS_CAPTURE && interactive) {
    interactive.applyInteractiveCamera(dt, ctx);
    return;
  }

  const c = evalCam(time);
  ctx.target.set(c.tgt[0], c.tgt[1], c.tgt[2]);
  ctx.camera.position.set(c.pos[0], c.pos[1], c.pos[2]);
  ctx.camera.lookAt(ctx.target);
  ctx.setFocus(c.focus[0], c.focus[1], c.focus[2]);

  // 随镜头远近高低动态联动移轴微距景深：特写时奶油级浅景深突出大圣纸艺肌理，滑出中远景与九宫全景自动拓宽清晰带！
  const bandWant = lerp(lerp(0.46, 0.38, c.closeFactor || 0) + (c.wideFactor || 0) * 0.10, 0.85, c.pullW);
  const blurWant = lerp(lerp(13.0, 15.5, c.closeFactor || 0) - (c.wideFactor || 0) * 2.5, 5.2, c.pullW);
  ctx.post.o.focusBand = bandWant;
  ctx.post.o.ramp = lerp(0.35, 0.24, c.pullW);
  ctx.post.o.maxBlur = blurWant;
  if (Math.abs(c.pullW - lastPostPull) > 0.002) {
    lastPostPull = c.pullW;
    ctx.post.o.hazeStart = lerp(36.0, 145.0, c.pullW);
    ctx.post.o.hazeEnd = lerp(112.0, 290.0, c.pullW);
    ctx.post.apply();
  }
  ctx.fitShadow(ctx.lights, ctx.target);
});

// 8. 启动渲染并挂载双模式交互控制器与严格零穿模 / 连续性 / 折叠防穿帮自检接口
H.start();
resetFilmState();

const curtain = document.getElementById('loading-curtain');
if (IS_CAPTURE) {
  curtain?.remove();
} else if (curtain) {
  requestAnimationFrame(() => {
    curtain.classList.add('done');
    setTimeout(() => curtain.remove(), 650);
  });
}

if (!IS_CAPTURE) {
  interactive = setupInteractiveExperience({
    H, spiral, schedule, evalCam, worlds, wukong, trailSystem, life, qiBurst,
  });
  window.__xiyouInteractive = interactive;
}

// 替换 __papercraft.clips 使 capture.py 自动对 18 卡大圣执行站立+行走+挥棒全姿态穿模扫描！
const checkWukongClips = () => {
  const found = new Map();
  const scan = (label) => {
    for (const c of cardClips(wukong.root)) {
      const k = `${c.a} / ${c.b}`;
      if (!found.has(k)) found.set(k, { ...c, at: label });
    }
  };
  wukong.poseAt(0, 0, 0, 0); scan('standing');
  wukong.poseAt(0, 0, 0, 1); scan('salute');
  for (let i = 0; i < 24; i++) {
    const w = (i / 24) * 4.1;
    wukong.poseAt(w, 1, i * 0.1, (i % 6 === 0) ? 0.8 : 0);
    scan(`stride-${w.toFixed(2)}`);
  }
  wukong.poseAt(0, 0, 0, 0);
  return [...found.values()];
};

if (window.__papercraft) {
  window.__papercraft.clips = checkWukongClips;
  window.__papercraft.hasHero = true;
}

// 完整几何与时间轴自检报告 (供自动化测试与音轨卡点脚本直接读取)
window.__xiyouQA = () => {
  const camCheck = checkContinuity(evalCam, { duration: TIMELINE.duration, fps: 60 });
  const heroClips = checkWukongClips();
  let overhangPieces = 0, maxOverhang = 0, totalTilePieces = 0;
  for (const tile of worlds.allTiles) {
    for (const h of tile.hinges) {
      totalTilePieces++;
      const b = h.foldBox;
      if (b) {
        const ov = Math.max(0, -TILE_HALF - b.x0, b.x1 - TILE_HALF, -TILE_HALF - b.z0, b.z1 - TILE_HALF);
        if (ov > 0.01) { overhangPieces++; maxOverhang = Math.max(maxOverhang, ov); }
      }
    }
  }
  return {
    cameraContinuity: camCheck,
    heroClipCount: heroClips.length,
    heroClips,
    totalTilePieces,
    overhangPieces,
    maxOverhang: +maxOverhang.toFixed(4),
    spiralLength: +spiral.totalLength.toFixed(2),
    walkSpeedUnitsPerSec: +schedule.speed.toFixed(3),
    timeline: TIMELINE,
    tiles: schedule.tiles,
  };
};
