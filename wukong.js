// wukong.js
// 1. 18 卡 3D 立体纸艺【红披风齐天大圣】(T 型正侧双面拼插、折痕铰链双段红披风、紫金冠双雉鸡翎、锁子黄金甲、如意金箍棒) —— 严格通过 cardClips 零穿模校验
// 2. 九大西游地域【神兽仙灵】立体剪纸偶 (灵猴、瑞龙、仙鹤、瑞鹿、福猪、玄龟、火凤、灵蝶、白象)
// 3. 大圣身后渐进生长的【发光祥云金纹轨迹】与九枚展开点亮的【通关文牒朱印金帖】
import * as THREE from 'three';
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, paperMaterial, hinge, extrudedLayerStack } from 'papercraft/lib/paperkit-3d.js';
import { FlapSpring } from 'papercraft/lib/paper-motion.js';
import { TILE_TOP_Y, INTERACTION_SPOTS, WORLD_DEFS, clamp, smoothstep } from './grid-physics.js';

const D = P2.draw2;

// 裁剪多边形至指定坐标带 [lo, hi] (k=1 按 y 裁，k=0 按 x 裁)，用于消除同平面侧面卡重叠
function clipBand(pts, lo, hi, k = 1) {
  return [[lo, 1], [hi, -1]].reduce((poly, [v, s]) => {
    const out = [], ok = (p) => s * (p[k] - v) >= 0;
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      if (ok(a)) out.push(a);
      if (ok(a) !== ok(b)) {
        const t = (v - a[k]) / (b[k] - a[k]);
        out.push(k ? [a[0] + (b[0] - a[0]) * t, v] : [v, a[1] + (b[1] - a[1]) * t]);
      }
    });
    return out;
  }, pts);
}

// -----------------------------------------------------------------------------------------------------------
// 1. 红披风齐天大圣 3D 纸艺偶 (开场可完全平贴于花果山方纸 p=0，弹立后步态与距离严格绑定，零滑步、零穿模)
// -----------------------------------------------------------------------------------------------------------
export function buildGreatSageWukong(paper) {
  const root = new THREE.Group();
  const HERO_SCALE = 1.25; // 适度放大英雄玩具比例，近景跟拍时气势饱满、细节清晰可读
  const body = new THREE.Group(); // 承担步态轻跃 hop、前倾 lean、转弯侧倾 roll
  body.scale.setScalar(HERO_SCALE);
  root.add(body);

  const PROFILE = -Math.PI / 2;
  const T = 0.048, GAP = 0.04, SIDE = 0.025;

  const palette = {
    crimson: '#cf3826',    // 大圣红披风朱砂正红
    crimsonDeep: '#982518',
    gold: '#e6a836',       // 锁子黄金甲
    goldBright: '#fae08c',
    goldDark: '#9e6618',
    fur: '#c97e3c',        // 金猴毛色
    face: '#f7e5ca',       // 暖宣纸亮肤色 (近景脸谱对比鲜明)
    heart: '#d9412a',      // 桃心红脸谱纹
    tiger: '#e09a38',      // 虎皮裙
    ink: '#26160d',        // 松烟墨瞳与虎纹
    jade: '#3f8a6e',       // 腰带翠玉扣
  };

  const plainBack = (col) => (P) => {
    P.gradient(P2.shade(col, 0.08), P2.shade(col, -0.12), 0.5);
    P.felt(0.7);
    P.innerShade(P2.shade(col, -0.45), { alpha: 0.25, blurPx: 6 });
  };

  const addPart = ([pts, paint], seed, { x = 0, y = 0, z = 0, ry = 0, rx = 0, parent = body, back = 'mirror', name = '', cut = null } = {}) => {
    const m = makeCard(pts, {
      paint, paper, thickness: T, edgeWidth: 0.036, pxPerUnit: 96, seed, back, folds: [], geomPts: cut,
    });
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    m.name = name;
    parent.add(m);
    return m;
  };

  const ext = ([pts]) => pts.reduce(
    (e, [x, y]) => ({ x0: Math.min(e.x0, x), x1: Math.max(e.x1, x), y0: Math.min(e.y0, y), y1: Math.max(e.y1, y) }),
    { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity },
  );
  const behind = (piece, zFront) => zFront - T / 2 - GAP - ext(piece).x1;

  // Z 层级从前(+Z)到后(-Z)严格错开 >= 0.095 > T + GAP
  const Z = { crown: 0.20, face: 0.10, armor: 0.00, legs: -0.19, cape: -0.54 };

  // --- A. 躯干：锁子黄金甲 + 披膊龙鳞甲 + 护心宝镜 + 虎皮战裙 ---
  const armorFront = P2.drawnPiece((g, ink) => {
    // 虎皮战裙下摆
    g.fillStyle = ink(palette.tiger);
    D.rect(g, -0.37, 0.0, 0.74, 0.44, 0.12);
    // 黄金甲胸甲与双肩微翘披膊
    g.fillStyle = ink(palette.gold);
    D.rect(g, -0.39, 0.36, 0.78, 0.92, 0.18);
    g.fillStyle = ink(palette.goldBright);
    D.rect(g, -0.40, 1.04, 0.24, 0.22, 0.08);
    D.rect(g, +0.16, 1.04, 0.24, 0.22, 0.08);
    // 朱红战袍内领、护心圆镜与兽首翠玉腰扣
    g.fillStyle = ink(palette.crimson);
    D.poly(g, [[-0.28, 1.28], [0.28, 1.28], [0.12, 1.00], [-0.12, 1.00]]);
    g.fillStyle = ink(palette.goldBright);
    D.ell(g, 0, 0.80, 0.17, 0.16);
    g.fillStyle = ink(palette.jade);
    D.rect(g, -0.38, 0.40, 0.76, 0.12, 0.04);
    g.fillStyle = ink(palette.goldBright);
    D.ell(g, 0, 0.46, 0.10, 0.08);
    // 印刷细节：清晰虎斑纹、锁子甲菱格鳞纹与护心镜高光
    g.fillStyle = ink(palette.ink, 'print');
    for (const [bx, by] of [[-0.26, 0.14], [-0.09, 0.24], [0.10, 0.14], [0.24, 0.24], [-0.16, 0.06], [0.16, 0.06]]) {
      D.rect(g, bx, by, 0.09, 0.04, 0.015);
    }
    g.fillStyle = ink(palette.goldDark, 'print');
    for (const py of [0.60, 0.96]) D.rect(g, -0.32, py, 0.64, 0.038);
    for (const px of [-0.26, -0.14, 0.14, 0.26]) D.ell(g, px, 0.78, 0.035, 0.05);
    g.fillStyle = ink('#fff8e4', 'print');
    D.ell(g, -0.04, 0.83, 0.05, 0.05);
  }, { w: 0.84, h: 1.32, name: 'wukong-armor' });

  const armorY = 0.80;
  addPart(armorFront, 401, { y: armorY, z: Z.armor, back: plainBack(palette.goldDark), name: 'armor-front' });

  const armorSide = P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(P2.shade(palette.tiger, -0.08));
    D.rect(g, -0.20, 0.0, 0.40, 0.42, 0.10);
    g.fillStyle = ink(P2.shade(palette.gold, -0.08));
    D.rect(g, -0.22, 0.36, 0.44, 0.88, 0.15);
    g.fillStyle = ink(palette.jade, 'print');
    D.rect(g, -0.21, 0.40, 0.42, 0.09);
  }, { w: 0.50, h: 1.28, name: 'armor-side' });
  const armorSideZ = behind(armorSide, Z.armor);
  addPart(armorSide, 402, {
    y: armorY + 0.02, z: armorSideZ, ry: PROFILE, name: 'armor-side',
    cut: clipBand(armorSide[0], -0.20, 0.22, 0),
  });

  // --- B. 双腿：藕丝步云履 (左右间距 ±0.195，内侧留出 [-0.075, +0.075] 通道，绝不碰 x=0 侧面卡或彼此) ---
  const makeLegFront = (i) => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(palette.crimsonDeep);
    D.rect(g, -0.105, 0.26, 0.21, 0.68, 0.06);
    g.fillStyle = ink(palette.ink);
    D.rect(g, -0.115, 0.04, 0.23, 0.26, 0.06);
    g.fillStyle = ink(palette.goldBright);
    D.rect(g, -0.12, 0.0, 0.24, 0.07, 0.03); // 金边云履底
    g.fillStyle = ink(palette.gold, 'print');
    D.rect(g, -0.09, 0.22, 0.18, 0.04);
  }, { w: 0.28, h: 0.98, name: `leg-${i}` });

  const makeLegSide = (i) => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(P2.shade(palette.crimsonDeep, -0.08));
    D.rect(g, -0.10, 0.26, 0.20, 0.68, 0.06);
    g.fillStyle = ink(palette.ink);
    D.rect(g, -0.10, 0.04, 0.27, 0.24, 0.07);
    g.fillStyle = ink(palette.goldBright);
    D.rect(g, -0.10, 0.0, 0.28, 0.07, 0.03);
  }, { w: 0.42, h: 0.98, name: `leg-${i}-side` });

  const hipX = 0.20;
  const legs = [-hipX, +hipX].map((x, i) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.96, Z.legs);
    body.add(hip);
    const lf = makeLegFront(i), ls = makeLegSide(i);
    addPart(lf, 410 + i, { y: -0.96, parent: hip, name: `leg-${i}-front` });
    addPart(ls, 414 + i, { y: -0.96, z: behind(ls, 0), ry: PROFILE, parent: hip, name: `leg-${i}-side` });
    return hip;
  });

  // --- C. 头部：齐天大圣经典美猴王桃心脸谱 + 火眼金睛高光 + 凤翅紫金冠紧箍咒卷云 + 双长雉鸡翎 ---
  const facePiece = P2.drawnPiece((g, ink) => {
    // 金猴毛绒头廓与双耳
    g.fillStyle = ink(palette.fur);
    D.ell(g, -0.37, 0.40, 0.11, 0.15);
    D.ell(g, +0.37, 0.40, 0.11, 0.15);
    D.ell(g, 0, 0.40, 0.38, 0.39);
    // 暖米白猴王面庞与桃腮立体层
    g.fillStyle = ink(palette.face);
    D.ell(g, 0, 0.34, 0.31, 0.30);
    D.ell(g, -0.13, 0.43, 0.15, 0.14);
    D.ell(g, +0.13, 0.43, 0.15, 0.14);
    // 经典国粹红桃心倒鸡心眼罩脸谱
    g.fillStyle = ink(palette.heart);
    D.ell(g, -0.12, 0.43, 0.125, 0.115);
    D.ell(g, +0.12, 0.43, 0.125, 0.115);
    D.poly(g, [[-0.10, 0.36], [0.10, 0.36], [0, 0.23]]);
    // 炯炯有神的火眼金睛 (金底 + 墨黑瞳仁 + 灵动白高光 + 英气金眉)
    g.fillStyle = ink(palette.goldBright, 'print');
    D.ell(g, -0.12, 0.43, 0.078, 0.072);
    D.ell(g, +0.12, 0.43, 0.078, 0.072);
    g.fillStyle = ink(palette.ink, 'print');
    D.ell(g, -0.115, 0.43, 0.042, 0.048);
    D.ell(g, +0.115, 0.43, 0.042, 0.048);
    // 剑眉与自信上扬嘴角
    D.poly(g, [[-0.23, 0.54], [-0.05, 0.51], [-0.05, 0.545]]);
    D.poly(g, [[+0.23, 0.54], [+0.05, 0.51], [+0.05, 0.545]]);
    D.rect(g, -0.09, 0.155, 0.18, 0.034, 0.017);
    D.ell(g, 0, 0.25, 0.032, 0.022); // 猴鼻微点
    g.fillStyle = ink('#ffffff', 'print');
    D.ell(g, -0.13, 0.45, 0.018, 0.018);
    D.ell(g, +0.10, 0.45, 0.018, 0.018);
  }, { w: 0.98, h: 0.82, name: 'wukong-face' });

  const faceY = 1.92;
  addPart(facePiece, 420, { y: faceY, z: Z.face, back: plainBack(palette.fur), name: 'face-front' });

  // 头部侧面体积卡：紧凑圆润的后脑金猴毛发层 (深度与黄金甲协调，双面纯金猴绒毛层次，避免镜像翻转把侧眼印到脑后！)
  const headSide = P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(P2.shade(palette.fur, -0.04));
    D.ell(g, 0.0, 0.40, 0.19, 0.35);
    g.fillStyle = ink(P2.shade(palette.fur, -0.16));
    D.ell(g, -0.05, 0.42, 0.12, 0.27);
    g.fillStyle = ink(palette.goldBright, 'print');
    D.rect(g, -0.18, 0.56, 0.36, 0.06, 0.02); // 侧面金箍圈衔接带
  }, { w: 0.44, h: 0.78, name: 'head-side' });

  const crownY = 2.52;
  addPart(headSide, 421, {
    y: faceY, z: behind(headSide, Z.face), ry: PROFILE, name: 'head-side',
    cut: clipBand(headSide[0], (armorY + 1.28 + GAP) - faceY, (crownY - GAP) - faceY, 1),
  });

  // 凤翅紫金冠 + 紧箍金圈
  const crownFront = P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(palette.goldBright);
    D.rect(g, -0.36, 0.0, 0.72, 0.14, 0.06); // 金箍圈
    g.fillStyle = ink(palette.gold);
    D.poly(g, [[-0.28, 0.12], [0.28, 0.12], [0.20, 0.38], [0, 0.48], [-0.20, 0.38]]);
    g.fillStyle = ink(palette.crimson);
    D.ell(g, 0, 0.25, 0.09, 0.09); // 冠心红宝石
  }, { w: 0.78, h: 0.52, name: 'crown' });
  addPart(crownFront, 424, { y: crownY, z: Z.crown, name: 'crown-front' });

  // 双长雉鸡翎 (起点 y = 3.06 > crownTop 3.00 + GAP，绝不与紫金冠相交！)
  const plumesPiece = P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(palette.crimson);
    D.poly(g, [[-0.08, 0], [-0.46, 0.52], [-0.62, 0.82], [-0.36, 0.64], [-0.02, 0.12]]);
    D.poly(g, [[+0.08, 0], [+0.46, 0.52], [+0.62, 0.82], [+0.36, 0.64], [+0.02, 0.12]]);
    g.fillStyle = ink(palette.goldBright);
    D.rect(g, -0.11, 0, 0.22, 0.10, 0.04);
    g.fillStyle = ink(palette.goldBright, 'print');
    D.ell(g, -0.46, 0.56, 0.06, 0.03, -0.6);
    D.ell(g, +0.46, 0.56, 0.06, 0.03, +0.6);
  }, { w: 1.32, h: 0.86, name: 'plumes' });
  const plumePivot = new THREE.Group();
  plumePivot.position.set(0, 3.05, Z.crown);
  body.add(plumePivot);
  addPart(plumesPiece, 426, { y: 0, z: 0, parent: plumePivot, name: 'plumes' });

  // --- D. 双臂与如意金箍棒 (肩轴设于 ±0.56，完全位于黄金甲 [-0.39, +0.39] 外侧，摆臂零穿模！) ---
  const makeArm = (col, name) => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(col);
    D.rect(g, -0.10, 0.18, 0.20, 0.62, 0.08);
    g.fillStyle = ink(palette.crimson);
    D.rect(g, -0.105, 0.15, 0.21, 0.11, 0.04); // 护腕
    g.fillStyle = ink(palette.fur);
    D.ell(g, 0, 0.09, 0.09, 0.09);
  }, { w: 0.26, h: 0.84, name });

  const shoulderX = 0.55;
  const arms = [-shoulderX, +shoulderX].map((x, i) => {
    const sh = new THREE.Group();
    sh.position.set(x, 1.98, Z.armor);
    body.add(sh);
    const af = makeArm(palette.gold, `arm-${i}-front`);
    const as = makeArm(P2.shade(palette.gold, -0.08), `arm-${i}-side`);
    addPart(af, 430 + i, { y: -0.78, parent: sh, name: `arm-${i}-front` });
    addPart(as, 434 + i, { y: -0.78, z: behind(as, 0), ry: PROFILE, parent: sh, name: `arm-${i}-side` });
    return sh;
  });

  // 如意金箍棒：挂载在右臂外侧 x = +0.20 (处于右臂外侧安全平面，斜向飒爽握持，绝不碰手臂与身体！)
  const staffPiece = P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(palette.crimson);
    D.rect(g, -0.065, 0.36, 0.13, 1.88, 0.04);
    g.fillStyle = ink(palette.goldBright);
    D.rect(g, -0.085, 0.0, 0.17, 0.42, 0.05);   // 下端金箍
    D.rect(g, -0.085, 2.18, 0.17, 0.44, 0.05);  // 上端金箍
    g.fillStyle = ink(palette.goldDark, 'print');
    D.rect(g, -0.08, 0.18, 0.16, 0.04);
    D.rect(g, -0.08, 2.38, 0.16, 0.04);
  }, { w: 0.24, h: 2.66, name: 'jingu-bang' });

  const staffHolder = new THREE.Group();
  staffHolder.position.set(0.20, -0.68, 0.0);
  staffHolder.rotation.x = 0.42; // 飒爽前倾扛棒角
  arms[1].add(staffHolder);
  addPart(staffPiece, 440, { y: -0.95, ry: PROFILE, parent: staffHolder, name: 'jingu-bang' });

  // --- E. 双段折痕铰链红披风 (挂载于背部 z = -0.54，向后自然扬起，纯粹依靠折痕旋转随步伐飘动，与双腿始终保持 >0.12 净空) ---
  const capeUpperPiece = P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(palette.crimson);
    D.poly(g, [[-0.36, 0.78], [0.36, 0.78], [0.54, 0.0], [-0.54, 0.0]]);
    g.fillStyle = ink(palette.goldBright, 'print');
    D.rect(g, -0.46, 0.05, 0.92, 0.045);
  }, { w: 1.16, h: 0.82, name: 'cape-upper' });

  const capeLowerPiece = P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(P2.shade(palette.crimson, -0.04));
    D.poly(g, [[-0.53, 0.74], [0.53, 0.74], [0.72, 0.06], [0.40, 0.0], [0.0, 0.08], [-0.40, 0.0], [-0.72, 0.06]]);
    g.fillStyle = ink(palette.gold, 'print');
    D.ell(g, 0, 0.24, 0.16, 0.09); // 披风祥云金纹暗花
  }, { w: 1.52, h: 0.78, name: 'cape-lower' });

  const capeHinge1 = new THREE.Group();
  capeHinge1.position.set(0, 1.98, Z.cape);
  capeHinge1.rotation.x = 0.26; // 向后扬起 15°
  body.add(capeHinge1);
  addPart(capeUpperPiece, 445, { y: -0.78, parent: capeHinge1, name: 'cape-upper' });

  const capeHinge2 = new THREE.Group();
  capeHinge2.position.set(0, -0.82, -0.02);
  capeHinge2.rotation.x = 0.16;
  capeHinge1.add(capeHinge2);
  addPart(capeLowerPiece, 446, { y: -0.74, parent: capeHinge2, name: 'cape-lower' });

  // --- F. 步态、披风飘拂与挥棒仙气采集动作驱动 (严格基于行进弧长 walked，绝不滑步！) ---
  function poseAt(walked, gait, time = 0, salute = 0) {
    const stepLen = 2.05; // ~0.57 H 步幅
    const phase = (walked / stepLen) * Math.PI;
    const s = Math.sin(phase), c = Math.cos(phase);

    body.position.y = 0.11 * gait * Math.abs(s);
    body.rotation.z = 0.028 * gait * s;
    body.rotation.y = 0.036 * gait * s;
    body.rotation.x = 0.055 * gait; // 匀速前行微前倾

    const legAngle = (ph) => {
      const u = ((ph / Math.PI) % 2 + 2) % 2;
      const A = 0.44 * gait;
      if (u >= 1) return A * (3 - 2 * u); // 支撑相线性扫角，脚底不滑步
      const e = u * u * (3 - 2 * u);
      return A * (2 * e - 1);
    };
    legs[0].rotation.x = legAngle(phase);
    legs[1].rotation.x = legAngle(phase + Math.PI);

    // 左臂自由摆动 + 采集仙气时愉悦致意；右臂稳持金箍棒并在采集仙气时轻扬金箍棒召唤金芒
    arms[0].rotation.x = 0.36 * gait * c - 0.55 * salute;
    arms[1].rotation.x = -0.16 * gait * c - 0.48 * salute;
    staffHolder.rotation.x = 0.42 - 0.25 * salute;

    // 雉鸡翎与双段红披风沿折痕轻柔波动 (纯折痕旋转，无缩放变形)
    plumePivot.rotation.x = -0.06 * gait * Math.abs(s) + Math.sin(time * 2.8) * 0.035;
    capeHinge1.rotation.x = 0.26 + 0.18 * gait + Math.sin(time * 3.4 + walked * 0.6) * (0.04 + 0.07 * gait);
    capeHinge2.rotation.x = 0.16 + 0.14 * gait + Math.sin(time * 3.4 + walked * 0.6 - 0.9) * (0.05 + 0.09 * gait);
  }

  // 外层纸页弹立铰链：t=0 时 p=0 平贴在花果山纸面上 (向后平躺于方纸安全区内)，t=1.52s 弹簧过冲弹立！
  const standHinge = hinge(root, {
    at: new THREE.Vector3(-0.8, TILE_TOP_Y + 0.045, 2.6),
    yaw: Math.PI * 0.46,
    open: 0,
    size: 0.42,
    flat: -Math.PI / 2 + 0.018,
    rest: 0,
  });

  return { root, body, standHinge, poseAt };
}

// -----------------------------------------------------------------------------------------------------------
// 2. 九大西游地域【神兽仙灵】多层剪纸偶 (drawnPiece 多层带阴影与亮唇边，在各自方纸弹立并在大圣到来时欢跃点头互动)
// -----------------------------------------------------------------------------------------------------------
export function buildGuardianSpirit(worldId, paper) {
  const s = 2.35; // 约 0.65 倍大圣身高，造型圆润饱满、一眼可辨
  let piece;
  switch (worldId) {
    case 0: // 花果山：献桃金丝灵猴
      piece = P2.drawnPiece((g, ink) => {
        g.fillStyle = ink('#b86e35'); D.ell(g, -0.34 * s, 0.36 * s, 0.26 * s, 0.08 * s, 0.5); // 翘尾
        D.rect(g, -0.16 * s, 0, 0.11 * s, 0.28 * s, 0.04 * s); D.rect(g, 0.06 * s, 0, 0.11 * s, 0.28 * s, 0.04 * s);
        g.fillStyle = ink('#d48844'); D.ell(g, 0, 0.42 * s, 0.25 * s, 0.26 * s);
        g.fillStyle = ink('#4c8a6c'); D.rect(g, -0.20 * s, 0.26 * s, 0.40 * s, 0.20 * s, 0.06 * s); // 翠叶小褂
        g.fillStyle = ink('#d48844'); D.ell(g, 0.04 * s, 0.78 * s, 0.22 * s, 0.20 * s);
        g.fillStyle = ink('#f5e2c4'); D.ell(g, 0.08 * s, 0.76 * s, 0.15 * s, 0.14 * s);
        // 双手奉上大仙桃
        g.fillStyle = ink('#e04f3e'); D.ell(g, 0.28 * s, 0.52 * s, 0.15 * s, 0.15 * s);
        g.fillStyle = ink('#f7b59e'); D.poly(g, [[0.18 * s, 0.56 * s], [0.28 * s, 0.71 * s], [0.38 * s, 0.56 * s]]);
        g.fillStyle = ink('#588e58'); D.ell(g, 0.22 * s, 0.40 * s, 0.09 * s, 0.045 * s, -0.3);
        g.fillStyle = ink('#2a180e', 'print'); D.ell(g, 0.12 * s, 0.79 * s, 0.025 * s, 0.03 * s);
      }, { w: 1.15 * s, h: 1.05 * s, name: 'spirit-monkey' });
      break;

    case 1: // 东海龙宫：捧珠碧海瑞龙
      piece = P2.drawnPiece((g, ink) => {
        g.fillStyle = ink('#2f6e84');
        D.ell(g, -0.22 * s, 0.20 * s, 0.34 * s, 0.18 * s);
        D.ell(g, +0.10 * s, 0.42 * s, 0.24 * s, 0.32 * s, -0.2);
        D.ell(g, -0.02 * s, 0.80 * s, 0.24 * s, 0.18 * s); // 龙头
        g.fillStyle = ink('#e6a83c'); // 金色龙角与背鳍
        D.poly(g, [[-0.14 * s, 0.92 * s], [-0.26 * s, 1.14 * s], [-0.04 * s, 0.95 * s]]);
        D.poly(g, [[-0.02 * s, 0.94 * s], [-0.08 * s, 1.15 * s], [+0.07 * s, 0.94 * s]]);
        D.ell(g, +0.06 * s, 0.42 * s, 0.13 * s, 0.24 * s); // 金色龙腹
        // 发光龙珠
        g.fillStyle = ink('#f9df88'); D.ell(g, +0.30 * s, 0.64 * s, 0.13 * s, 0.13 * s);
        g.fillStyle = ink('#f6eedc', 'print'); D.ell(g, +0.08 * s, 0.83 * s, 0.03 * s, 0.03 * s);
      }, { w: 1.2 * s, h: 1.2 * s, name: 'spirit-dragon' });
      break;

    case 2: // 南天门：丹顶瑶池仙鹤
      piece = P2.drawnPiece((g, ink) => {
        g.fillStyle = ink('#9e7438'); D.rect(g, -0.06 * s, 0, 0.055 * s, 0.38 * s); D.rect(g, 0.05 * s, 0, 0.055 * s, 0.38 * s);
        g.fillStyle = ink('#2d2522'); D.ell(g, -0.22 * s, 0.48 * s, 0.20 * s, 0.14 * s, -0.3); // 墨羽尾
        g.fillStyle = ink('#f7f0e2');
        D.ell(g, 0, 0.52 * s, 0.30 * s, 0.22 * s);
        D.poly(g, [[-0.12 * s, 0.58 * s], [-0.36 * s, 0.92 * s], [0.06 * s, 0.68 * s]]); // 展翅
        D.rect(g, 0.12 * s, 0.62 * s, 0.11 * s, 0.34 * s, 0.05 * s); // 修长鹤颈
        D.ell(g, 0.20 * s, 0.98 * s, 0.12 * s, 0.10 * s);
        g.fillStyle = ink('#cf3d2b'); D.ell(g, 0.19 * s, 1.06 * s, 0.065 * s, 0.045 * s); // 丹顶
        g.fillStyle = ink('#df9f3c'); D.poly(g, [[0.28 * s, 1.01 * s], [0.48 * s, 0.96 * s], [0.28 * s, 0.93 * s]]);
        g.fillStyle = ink('#261810', 'print'); D.ell(g, 0.23 * s, 0.99 * s, 0.022 * s, 0.025 * s);
      }, { w: 1.15 * s, h: 1.15 * s, name: 'spirit-crane' });
      break;

    case 3: // 五行山：衔芝梅花瑞鹿
      piece = P2.drawnPiece((g, ink) => {
        g.fillStyle = ink('#7c4d2b');
        for (const lx of [-0.24, -0.11, 0.12, 0.24]) D.rect(g, lx * s, 0, 0.065 * s, 0.36 * s, 0.02 * s);
        g.fillStyle = ink('#cc7f38');
        D.ell(g, -0.02 * s, 0.46 * s, 0.34 * s, 0.20 * s);
        D.rect(g, 0.16 * s, 0.54 * s, 0.13 * s, 0.28 * s, 0.05 * s);
        D.ell(g, 0.26 * s, 0.84 * s, 0.15 * s, 0.12 * s);
        g.fillStyle = ink('#e8b24c'); // 珊瑚状金鹿角
        D.poly(g, [[0.18 * s, 0.92 * s], [0.08 * s, 1.16 * s], [0.25 * s, 0.96 * s]]);
        D.poly(g, [[0.24 * s, 0.93 * s], [0.28 * s, 1.16 * s], [0.32 * s, 0.93 * s]]);
        g.fillStyle = ink('#c9432e'); D.ell(g, 0.42 * s, 0.78 * s, 0.09 * s, 0.06 * s); // 口衔红灵芝
        g.fillStyle = ink('#faf0dc', 'print');
        for (const [mx, my] of [[-0.16, 0.48], [-0.02, 0.52], [0.08, 0.44], [-0.09, 0.40]]) D.ell(g, mx * s, my * s, 0.03 * s, 0.025 * s);
        g.fillStyle = ink('#261810', 'print'); D.ell(g, 0.30 * s, 0.86 * s, 0.024 * s, 0.026 * s);
      }, { w: 1.15 * s, h: 1.2 * s, name: 'spirit-deer' });
      break;

    case 4: // 高老庄：抱福憨态瑞猪
      piece = P2.drawnPiece((g, ink) => {
        g.fillStyle = ink('#3b4c5e'); D.rect(g, -0.18 * s, 0, 0.13 * s, 0.24 * s, 0.04 * s); D.rect(g, 0.05 * s, 0, 0.13 * s, 0.24 * s, 0.04 * s);
        D.ell(g, 0, 0.38 * s, 0.32 * s, 0.26 * s); // 蓝布短衫
        g.fillStyle = ink('#eca88c');
        D.ell(g, 0.03 * s, 0.40 * s, 0.16 * s, 0.17 * s); // 圆肚皮
        D.ell(g, -0.16 * s, 0.78 * s, 0.12 * s, 0.15 * s, 0.4); // 大招风猪耳
        D.ell(g, 0.04 * s, 0.74 * s, 0.24 * s, 0.21 * s);
        g.fillStyle = ink('#df886a'); D.ell(g, 0.20 * s, 0.71 * s, 0.10 * s, 0.08 * s); // 猪鼻
        g.fillStyle = ink('#e2a238'); D.ell(g, 0.22 * s, 0.42 * s, 0.12 * s, 0.14 * s); // 金葫芦
        g.fillStyle = ink('#2a1810', 'print'); D.ell(g, 0.10 * s, 0.79 * s, 0.026 * s, 0.03 * s);
      }, { w: 1.05 * s, h: 1.02 * s, name: 'spirit-boar' });
      break;

    case 5: // 流沙河：驮碑祥瑞玄龟
      piece = P2.drawnPiece((g, ink) => {
        g.fillStyle = ink('#3e6a64');
        D.rect(g, -0.28 * s, 0, 0.12 * s, 0.22 * s, 0.04 * s); D.rect(g, 0.14 * s, 0, 0.12 * s, 0.22 * s, 0.04 * s);
        D.ell(g, 0.34 * s, 0.36 * s, 0.15 * s, 0.12 * s); // 龟首
        g.fillStyle = ink('#2b4f54'); D.ell(g, -0.02 * s, 0.34 * s, 0.38 * s, 0.25 * s); // 玄甲
        g.fillStyle = ink('#d99b3c'); D.rect(g, -0.40 * s, 0.18 * s, 0.76 * s, 0.07 * s, 0.03 * s); // 金甲缘
        D.rect(g, -0.14 * s, 0.50 * s, 0.24 * s, 0.38 * s, 0.05 * s); // 背驮金纹玉碑
        g.fillStyle = ink('#c9432e', 'print'); D.ell(g, -0.02 * s, 0.70 * s, 0.06 * s, 0.06 * s);
        g.fillStyle = ink('#f6eedc', 'print'); D.ell(g, 0.39 * s, 0.39 * s, 0.024 * s, 0.026 * s);
      }, { w: 1.15 * s, h: 0.95 * s, name: 'spirit-tortoise' });
      break;

    case 6: // 火焰山：丹霞展翼火凤
      piece = P2.drawnPiece((g, ink) => {
        g.fillStyle = ink('#d98c2b'); D.rect(g, -0.06 * s, 0, 0.055 * s, 0.28 * s); D.rect(g, 0.05 * s, 0, 0.055 * s, 0.28 * s);
        // 华丽金红尾羽与双翼
        g.fillStyle = ink('#cf3d28');
        D.poly(g, [[-0.10 * s, 0.42 * s], [-0.52 * s, 0.78 * s], [-0.36 * s, 0.30 * s]]);
        D.poly(g, [[-0.06 * s, 0.56 * s], [-0.28 * s, 1.06 * s], [+0.12 * s, 0.70 * s]]);
        D.ell(g, 0.04 * s, 0.50 * s, 0.26 * s, 0.22 * s);
        g.fillStyle = ink('#f2b43f');
        D.ell(g, 0.02 * s, 0.50 * s, 0.16 * s, 0.14 * s);
        D.ell(g, 0.20 * s, 0.80 * s, 0.14 * s, 0.13 * s);
        D.poly(g, [[0.14 * s, 0.90 * s], [0.02 * s, 1.15 * s], [0.24 * s, 0.92 * s]]); // 凤冠金羽
        D.poly(g, [[0.30 * s, 0.82 * s], [0.46 * s, 0.77 * s], [0.30 * s, 0.73 * s]]);
        g.fillStyle = ink('#2a160c', 'print'); D.ell(g, 0.24 * s, 0.82 * s, 0.025 * s, 0.028 * s);
      }, { w: 1.2 * s, h: 1.2 * s, name: 'spirit-phoenix' });
      break;

    case 7: // 盘丝洞：流光幽兰灵蝶
      piece = P2.drawnPiece((g, ink) => {
        g.fillStyle = ink('#4c3358'); D.rect(g, -0.05 * s, 0, 0.10 * s, 0.78 * s, 0.05 * s); // 蝶身立柱
        g.fillStyle = ink('#7a528a');
        D.ell(g, -0.26 * s, 0.62 * s, 0.26 * s, 0.28 * s, 0.35);
        D.ell(g, +0.26 * s, 0.62 * s, 0.26 * s, 0.28 * s, -0.35);
        g.fillStyle = ink('#583b68');
        D.ell(g, -0.20 * s, 0.30 * s, 0.18 * s, 0.20 * s, -0.25);
        D.ell(g, +0.20 * s, 0.30 * s, 0.18 * s, 0.20 * s, +0.25);
        g.fillStyle = ink('#f0be52');
        D.ell(g, -0.26 * s, 0.64 * s, 0.11 * s, 0.12 * s);
        D.ell(g, +0.26 * s, 0.64 * s, 0.11 * s, 0.12 * s);
        D.ell(g, 0, 0.82 * s, 0.10 * s, 0.10 * s);
      }, { w: 1.15 * s, h: 1.02 * s, name: 'spirit-butterfly' });
      break;

    default: // 8 大雷音寺：宝相金莲白象
      piece = P2.drawnPiece((g, ink) => {
        g.fillStyle = ink('#f4ede0');
        for (const lx of [-0.28, -0.10, 0.10, 0.26]) D.rect(g, lx * s, 0, 0.12 * s, 0.32 * s, 0.04 * s);
        D.ell(g, -0.02 * s, 0.48 * s, 0.38 * s, 0.28 * s);
        D.ell(g, +0.28 * s, 0.62 * s, 0.21 * s, 0.20 * s); // 象首
        D.rect(g, +0.36 * s, 0.22 * s, 0.11 * s, 0.38 * s, 0.05 * s); // 垂鼻
        g.fillStyle = ink('#e6dcc8'); D.ell(g, +0.16 * s, 0.62 * s, 0.14 * s, 0.18 * s); // 象耳
        // 朱砂金莲鞍鞯与宝塔莲座
        g.fillStyle = ink('#c9422e'); D.rect(g, -0.20 * s, 0.44 * s, 0.36 * s, 0.28 * s, 0.06 * s);
        g.fillStyle = ink('#e6a838'); D.ell(g, -0.02 * s, 0.82 * s, 0.18 * s, 0.11 * s);
        D.poly(g, [[-0.12 * s, 0.86 * s], [0.10 * s, 0.86 * s], [-0.01 * s, 1.06 * s]]);
        g.fillStyle = ink('#f9f2e2'); D.poly(g, [[0.34 * s, 0.48 * s], [0.54 * s, 0.44 * s], [0.36 * s, 0.40 * s]]); // 象牙
        g.fillStyle = ink('#2a1810', 'print'); D.ell(g, +0.33 * s, 0.66 * s, 0.025 * s, 0.028 * s);
      }, { w: 1.25 * s, h: 1.12 * s, name: 'spirit-elephant' });
      break;
  }
  const card = makeCard(piece[0], {
    paint: piece[1], paper, thickness: 0.06, edgeWidth: 0.05, pxPerUnit: 56, seed: 700 + worldId * 13, back: 'mirror',
  });
  card.name = `guardian-${worldId}`;
  return { card, pts: piece[0] };
}

// -----------------------------------------------------------------------------------------------------------
// 3. 大圣身后渐进生长的【发光祥云金纹与通关文牒轨迹】(Golden Auspicious-Cloud Filigree & 9 Pass-Scroll Seals)
//    - 轨迹全部由分层金色剪纸丝带段 + 沿途弹立的小祥云金卡 + 九枚折页展开的朱印通关文牒构成
//    - 严格随大圣走过的弧长 dist 实时延伸与弹立，发光金箔材质在 PaperPost 微距镜头下呈现柔和金色散景光晕！
// -----------------------------------------------------------------------------------------------------------
export function buildGoldenTrailAndSeals({ scene, paper, spiral }) {
  const group = new THREE.Group();
  group.name = 'golden-trail-system';
  scene.add(group);

  // A. 沿螺旋路径采样 160 段精致【鎏金祥云卷纹纸雕轨迹】(花瓣如意云朵连缀金箔片 + 浅香槟金亮芯，彻底告别生硬红黄条带)
  const SEG_N = 160;
  const segLen = spiral.totalLength / SEG_N;
  const ribbonMat = paperMaterial({
    color: '#efc464',
    map: paper.map,
    normalMap: paper.normalMap,
    normalScale: 0.4,
    emissive: '#ffb838',
    emissiveIntensity: 0.82,
  });
  const borderMat = paperMaterial({
    color: '#fff4d2',
    map: paper.map,
    normalMap: paper.normalMap,
    normalScale: 0.3,
    emissive: '#ffd872',
    emissiveIntensity: 0.76,
  });

  // 如意花瓣卷云单元几何体 (带双耳祥云弧度与 0.022 真实纸厚)
  const segShape = new THREE.Shape();
  const hw = 0.48, hl = segLen * 0.58;
  segShape.moveTo(0, -hl * 1.08);
  segShape.quadraticCurveTo(+hw * 0.95, -hl * 0.65, +hw * 0.72, -hl * 0.15);
  segShape.quadraticCurveTo(+hw * 1.22, 0, +hw * 0.72, +hl * 0.15);
  segShape.quadraticCurveTo(+hw * 0.95, +hl * 0.65, 0, +hl * 1.08);
  segShape.quadraticCurveTo(-hw * 0.95, +hl * 0.65, -hw * 0.72, +hl * 0.15);
  segShape.quadraticCurveTo(-hw * 1.22, 0, -hw * 0.72, -hl * 0.15);
  segShape.quadraticCurveTo(-hw * 0.95, -hl * 0.65, 0, -hl * 1.08);
  segShape.closePath();
  const segGeo = new THREE.ExtrudeGeometry(segShape, { depth: 0.022, bevelEnabled: false, curveSegments: 6 });
  segGeo.rotateX(-Math.PI / 2);

  const innerShape = new THREE.Shape();
  innerShape.absellipse(0, 0, hw * 0.42, hl * 0.54, 0, Math.PI * 2, false, 0);
  const innerGeo = new THREE.ExtrudeGeometry(innerShape, { depth: 0.028, bevelEnabled: false, curveSegments: 10 });
  innerGeo.rotateX(-Math.PI / 2);

  const segments = [];
  for (let i = 0; i < SEG_N; i++) {
    const dMid = (i + 0.5) * segLen;
    const sample = spiral.sampleAtDist(dMid);
    const holder = new THREE.Group();
    holder.position.set(sample.x, TILE_TOP_Y + 0.012, sample.z);
    holder.rotation.y = sample.heading;
    const goldMesh = new THREE.Mesh(segGeo, ribbonMat);
    const redThread = new THREE.Mesh(innerGeo, borderMat);
    goldMesh.receiveShadow = true;
    redThread.receiveShadow = true;
    holder.add(goldMesh, redThread);
    holder.visible = false;
    group.add(holder);
    segments.push({ holder, dMid });
  }

  // B. 沿途两侧交替弹立的【迷你鎏金祥云立卡】(每隔 ~5.5 单位在轨迹外侧边缘弹起一朵精致镂空金边祥云，大圣走过即如涟漪般折痕立起！)
  const cloudPts = P2.shape.cloud(P2.rng(88), { w: 1.55, h: 0.92, puffs: 5 });
  const cloudPrint = makeCard(cloudPts, {
    paper, thickness: 0.045, edgeWidth: 0.04, pxPerUnit: 56, seed: 888, back: 'mirror',
    glowColor: '#ffca58', glow: 1.25,
    paint: (P) => {
      P.gradient('#fae29c', '#e0a238', 0.5);
      P.felt(0.5);
      P.layer(cloudPts.map(([x, y]) => [x * 0.68, y * 0.68 + 0.10]), '#fff5d6', { lip: 0.8, rim: 0.6 });
      P.glow((gg) => {
        gg.fillStyle = '#ffffff';
        gg.beginPath();
        gg.ellipse(0, 0.42, 0.46, 0.24, 0, 0, Math.PI * 2);
        gg.fill();
      });
    },
  }).material;

  const cloudTabs = [];
  for (let i = 2; i < SEG_N - 1; i += 3) {
    const dMid = i * segLen;
    const s = spiral.sampleAtDist(dMid);
    const side = (cloudTabs.length % 2 ? 1 : -1);
    const nx = Math.cos(s.heading) * side * 0.96;
    const nz = -Math.sin(s.heading) * side * 0.96;
    const card = makeCard(cloudPts, { materials: cloudPrint, thickness: 0.045 });
    const yaw = (side * 0.22);
    const h = hinge(card, {
      at: new THREE.Vector3(s.x + nx, TILE_TOP_Y + 0.02, s.z + nz),
      yaw,
      open: 0,
      size: 0.18,
      flat: -Math.PI / 2 + 0.02,
      rest: (side * 0.05),
    });
    h.group.visible = false;
    group.add(h.group);
    const ux = Math.cos(yaw), uz = -Math.sin(yaw);
    cloudTabs.push({
      h, dMid, triggered: false,
      obb: {
        cx: s.x + nx, cz: s.z + nz,
        ux, uz, fx: -uz, fz: ux,
        hx: 0.82, hz: 0.14, maxY: TILE_TOP_Y + 0.95,
      },
    });
  }

  // C. 九枚【通关文牒朱印金帖】(Accordion Pass-Scroll Stamp Plinths)
  //    每当大圣与当地神兽仙灵互动采集仙气时，一枚三折通关文牒金帖沿折痕立起展开，浮现发光朱砂宝印与金色盘龙框！
  const sealEntries = INTERACTION_SPOTS.map((sp, idx) => {
    const wDef = WORLD_DEFS[idx];
    // 注意 P2.shape.roundedRect(w, h, r) 的 y 轴起点本身就在 0..h (底边在 y=0 折痕上)，切勿重复 +h/2，否则卡面会悬空！
    const scrollPts = P2.shape.roundedRect(2.2, 2.35, 0.22);
    const scrollCard = makeCard(scrollPts, {
      paper, thickness: 0.055, edgeWidth: 0.045, pxPerUnit: 60, seed: 920 + idx * 11, back: 'mirror',
      glowColor: '#ffcc5c', glow: 1.35,
      paint: (P) => {
        // 宣纸金笺折页底色
        P.gradient('#fbf0d4', '#ebd29c', 0.4);
        P.felt(0.7);
        // 折扇三折压痕线
        P.draw((g) => {
          g.strokeStyle = 'rgba(150, 102, 36, 0.35)';
          g.lineWidth = 0.04;
          for (const fx of [-0.36, 0.36]) { g.beginPath(); g.moveTo(fx, 0.08); g.lineTo(fx, 2.26); g.stroke(); }
        });
        // 鎏金镶边内框 (y 从底边偏移起算)
        P.layer(P2.shape.roundedRect(1.80, 1.94, 0.16).map(([x, y]) => [x, y + 0.20]), '#e5aa3e', { lip: 0.8, rim: 0.6 });
        P.layer(P2.shape.roundedRect(1.50, 1.64, 0.12).map(([x, y]) => [x, y + 0.35]), '#fdf5e2', { lip: 0.6 });
        // 朱砂通关宝印章
        P.layer(P2.shape.roundedRect(1.02, 1.02, 0.12).map(([x, y]) => [x, y + 0.66]), wDef.sealColor, { lip: 0.8 });
        P.draw((g) => {
          g.strokeStyle = '#fdf3dc';
          g.lineWidth = 0.075;
          g.lineCap = 'round';
          g.strokeRect(-0.33, 0.84, 0.66, 0.66);
          g.beginPath();
          if (idx % 3 === 0) { g.arc(0, 1.17, 0.21, 0, Math.PI * 2); }
          else if (idx % 3 === 1) { g.moveTo(-0.22, 1.17); g.lineTo(0.22, 1.17); g.moveTo(0, 0.95); g.lineTo(0, 1.39); }
          else { g.moveTo(-0.21, 0.98); g.lineTo(0, 1.37); g.lineTo(0.21, 0.98); g.closePath(); }
          g.stroke();
        });
        P.glow((g) => {
          g.strokeStyle = '#ffffff';
          g.lineWidth = 0.13;
          g.strokeRect(-0.74, 0.36, 1.48, 1.62);
          g.fillStyle = 'rgba(255,255,255,0.52)';
          g.fillRect(-0.44, 0.72, 0.88, 0.88);
        });
      },
    });

    // 文牒立于互动广场前侧，微向镜头倾斜 (-0.28 rad = ~74° 立体牌座角)，既如通关文牒折册般典雅，又从高俯角全景清晰可读！
    const yaw = (idx % 2 ? -0.14 : 0.14);
    const h = hinge(scrollCard, {
      at: new THREE.Vector3(sp.sealX, TILE_TOP_Y + 0.025, sp.sealZ),
      yaw,
      open: 0,
      size: 0.28,
      flat: -Math.PI / 2 + 0.02,
      rest: -0.26,
    });
    h.group.visible = false;
    group.add(h.group);
    const ux = Math.cos(yaw), uz = -Math.sin(yaw);
    const fx = -uz, fz = ux;
    // 文牒卡宽 2.2，高 2.35，后仰 -0.26 rad -> 水平投影深度约 0.65 (中心向 -F 偏移 0.30)
    const obb = {
      cx: sp.sealX - fx * 0.28,
      cz: sp.sealZ - fz * 0.28,
      ux, uz, fx, fz,
      hx: 1.16,
      hz: 0.38,
      maxY: TILE_TOP_Y + 2.35,
    };
    return { h, triggered: false, worldId: idx, obb };
  });

  // D. 自由漫游模式专属【动态鎏金祥云足迹池】(玩家自由操控大圣走向任意方向时实时铺展金色祥云纹！)
  const ROAM_POOL_N = 110;
  const roamFootprints = [];
  let roamWriteIdx = 0;
  for (let i = 0; i < ROAM_POOL_N; i++) {
    const holder = new THREE.Group();
    const gMesh = new THREE.Mesh(segGeo, ribbonMat);
    const rMesh = new THREE.Mesh(innerGeo, borderMat);
    gMesh.receiveShadow = true;
    rMesh.receiveShadow = true;
    holder.add(gMesh, rMesh);
    holder.visible = false;
    group.add(holder);
    roamFootprints.push(holder);
  }

  function clearRoamTrail() {
    roamWriteIdx = 0;
    for (const fp of roamFootprints) fp.visible = false;
  }

  function addRoamFootprint(x, z, heading) {
    const holder = roamFootprints[roamWriteIdx % ROAM_POOL_N];
    roamWriteIdx++;
    holder.position.set(x, TILE_TOP_Y + 0.013, z);
    holder.rotation.y = heading;
    holder.visible = true;
  }

  function stampSeal(worldId) {
    const se = sealEntries[worldId];
    if (!se || se.triggered) return false;
    se.triggered = true;
    se.h.group.visible = true;
    se.h.set(1, 0.02);
    return true;
  }

  function unstampSeal(worldId) {
    const se = sealEntries[worldId];
    if (!se) return;
    se.triggered = false;
    se.h.reset(0);
    se.h.group.visible = false;
  }

  function updateRoam(dt, clockTime) {
    for (const ct of cloudTabs) {
      if (ct.h.group.visible) ct.h.update(dt);
    }
    for (const se of sealEntries) {
      if (se.h.group.visible) se.h.update(dt);
    }
    ribbonMat.emissiveIntensity = 0.88 + 0.22 * Math.sin(clockTime * 2.6);
  }

  function reset() {
    clearRoamTrail();
    for (const seg of segments) {
      seg.holder.visible = false;
      seg.holder.rotation.x = 0;
    }
    for (const ct of cloudTabs) {
      ct.triggered = false;
      ct.h.reset(0);
      ct.h.group.visible = false;
    }
    for (const se of sealEntries) {
      se.triggered = false;
      se.h.reset(0);
      se.h.group.visible = false;
    }
  }

  function update(dt, time, currentDist, schedule, { instant = false } = {}) {
    // 1. 丝带段沿大圣足迹双向同步铺展或回卷
    const activeDist = time < TIMELINE_OPEN_TRAIL ? -1 : currentDist + 0.45;
    for (const seg of segments) {
      seg.holder.visible = seg.dMid <= activeDist;
    }
    // 2. 沿途鎏金祥云立卡随大圣经过清脆弹起 (回拖时间轴时自动收起)
    for (const ct of cloudTabs) {
      const wantOpen = currentDist >= ct.dMid - 0.2 && time >= 3.4;
      if (wantOpen) {
        if (!ct.triggered) {
          ct.triggered = true;
          ct.h.group.visible = true;
          if (instant) ct.h.reset(1);
          else ct.h.set(1, 0);
        } else if (instant) {
          ct.h.reset(1);
        }
      } else if (ct.triggered) {
        ct.triggered = false;
        ct.h.reset(0);
        ct.h.group.visible = false;
      }
      if (!instant && ct.h.group.visible) ct.h.update(dt);
    }
    // 3. 九枚通关文牒金印在各世界采集仙气时刻准点弹立展开 (回拖时自动收起)
    for (const se of sealEntries) {
      const trigT = schedule.tiles[se.worldId].interactTime;
      if (time >= trigT) {
        if (!se.triggered) {
          se.triggered = true;
          se.h.group.visible = true;
          if (instant) se.h.reset(1);
          else se.h.set(1, 0.04);
        } else if (instant) {
          se.h.reset(1);
        }
      } else if (se.triggered) {
        se.triggered = false;
        se.h.reset(0);
        se.h.group.visible = false;
      }
      if (!instant && se.h.group.visible) se.h.update(dt);
    }
    // 柔和呼吸金辉脉动
    ribbonMat.emissiveIntensity = 0.88 + 0.22 * Math.sin(time * 2.6);
  }

  const TIMELINE_OPEN_TRAIL = 2.65;
  return {
    group,
    segments,
    cloudTabs,
    sealEntries,
    reset,
    update,
    clearRoamTrail,
    addRoamFootprint,
    stampSeal,
    unstampSeal,
    updateRoam,
  };
}
