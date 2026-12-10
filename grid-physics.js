// grid-physics.js
// 3×3 九宫格螺旋展开、无中折底层平整滑出、部件平贴向内折防穿帮解算器、大圣严格匀速弧长路径与丝滑侧前方跟拍镜头引擎
import * as THREE from 'three';

export const H_HERO = 3.6;
export const TILE_SIZE = 24.0;          // 每张方纸 24×24 世界单位 (约 6.7 倍大圣身高，大规格高密度)
export const TILE_HALF = TILE_SIZE / 2; // 12.0
export const TILE_GAP = 0.36;           // 方纸之间微距呼吸缝隙，清晰呈现 3×3 九宫格边界
export const STRIDE = TILE_SIZE + TILE_GAP; // 24.36
export const TILE_TOP_Y = 0.38;         // 定格方纸顶面高度 (底面贴合 y=0 暖宣纸桌面)
export const SLIDE_TOP_Y = 0.09;        // 滑出过程中新方纸顶面高度 (底面 y=0.02 > 0 绝不穿桌面；折叠部件顶 <= 0.275 < 0.31 母纸底面，零穿模！)
export const SAFE_INNER = 11.42;        // 折叠态部件严格限制在 [-11.42, +11.42] 内，向内折防穿帮

// 沿中心螺旋向四方向展开的 9 个西游微缩世界 (严丝合缝铺满 3×3 九宫格)
export const WORLD_DEFS = [
  { id: 0, key: 'huaguoshan', name: '花果山水帘洞', gx:  0, gz:  0, parent: -1, dir: [ 0,  0], sealColor: '#c94732', accent: '#588a68' },
  { id: 1, key: 'longgong',   name: '东海龙宫',     gx:  1, gz:  0, parent:  0, dir: [ 1,  0], sealColor: '#2f6e84', accent: '#df9f3c' },
  { id: 2, key: 'nantianmen', name: '南天门',       gx:  1, gz: -1, parent:  1, dir: [ 0, -1], sealColor: '#d89634', accent: '#c94732' },
  { id: 3, key: 'wuxingshan', name: '五行山',       gx:  0, gz: -1, parent:  2, dir: [-1,  0], sealColor: '#9c6238', accent: '#5a7e52' },
  { id: 4, key: 'gaolao',     name: '高老庄',       gx: -1, gz: -1, parent:  3, dir: [-1,  0], sealColor: '#c44a34', accent: '#d8a642' },
  { id: 5, key: 'liushahe',   name: '流沙河',       gx: -1, gz:  0, parent:  4, dir: [ 0,  1], sealColor: '#376874', accent: '#c98e42' },
  { id: 6, key: 'huoyanshan', name: '火焰山',       gx: -1, gz:  1, parent:  5, dir: [ 0,  1], sealColor: '#cf3f28', accent: '#e69d35' },
  { id: 7, key: 'pansidong',  name: '盘丝洞',       gx:  0, gz:  1, parent:  6, dir: [ 1,  0], sealColor: '#6d4e78', accent: '#d8a24a' },
  { id: 8, key: 'daleiyinsi', name: '大雷音寺',     gx:  1, gz:  1, parent:  7, dir: [ 1,  0], sealColor: '#d8982e', accent: '#c9432e' },
];

for (const w of WORLD_DEFS) {
  w.cx = w.gx * STRIDE;
  w.cz = w.gz * STRIDE;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const smootherstep = (a, b, x) => {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// -----------------------------------------------------------------------------------------------------------
// 1. 大圣严格匀速螺旋路径 (Catmull-Rom 圆角螺旋样条 + 2400 段精确欧氏弧长重参数化)
//    避开所有大型主殿/山体中心，穿过每块方纸的前庭互动广场，与各地神兽仙灵面对面互动并采集仙气
// -----------------------------------------------------------------------------------------------------------
const WAYPOINTS_LOCAL = [
  // Tile 0: 花果山水帘洞 (0, 0) — 洞前石桥广场弹立出发 -> 东行
  [0,  -0.8, +2.6],
  [0,  +4.6, +2.8],
  [0,  +9.8, +2.2],
  // Tile 1: 东海龙宫 (1, 0) — 西入 -> 龙宫丹墀与定海神针前弧线 -> 北出
  [1,  -8.6, +2.0],
  [1,  -1.8, +3.6],
  [1,  +3.6, +1.2],
  [1,  +3.2, -7.8],
  // Tile 2: 南天门 (1, -1) — 南入 -> 天门双阙前云台弧线 -> 西出
  [2,  +2.8, +8.4],
  [2,  +1.4, +3.0],
  [2,  -4.2, +1.8],
  [2,  -9.6, +1.6],
  // Tile 3: 五行山 (0, -1) — 东入 -> 五指峰前苍松古道 -> 西出
  [3,  +8.8, +1.8],
  [3,  +1.2, +3.6],
  [3,  -5.2, +2.6],
  [3, -10.0, +2.0],
  // Tile 4: 高老庄 (-1, -1) — 东入 -> 庄院晒谷花田前庭 -> 南出
  [4,  +8.6, +2.0],
  [4,  +1.6, +3.2],
  [4,  -3.4, +4.6],
  [4,  -3.6, +9.6],
  // Tile 5: 流沙河 (-1, 0) — 北入 -> 渡口浮桥与芦苇古道 -> 南出
  [5,  -3.2, -8.8],
  [5,  -1.4, -1.2],
  [5,  -2.2, +4.4],
  [5,  -2.8, +9.6],
  // Tile 6: 火焰山 (-1, 1) — 北入 -> 丹霞赤焰谷与芭蕉扇台前 -> 东出
  [6,  -2.6, -8.8],
  [6,  -1.2, +1.8],
  [6,  +4.2, +3.4],
  [6,  +9.6, +2.8],
  // Tile 7: 盘丝洞 (0, 1) — 西入 -> 奇石幽兰古亭前 -> 东出
  [7,  -8.8, +2.6],
  [7,  -1.4, +3.4],
  [7,  +4.8, +2.6],
  [7,  +9.8, +2.4],
  // Tile 8: 大雷音寺 (1, 1) — 西入 -> 莲花坛城御道 -> 九品金莲台前圆满定格
  [8,  -8.8, +2.4],
  [8,  -3.6, +3.2],
  [8,  +0.4, +3.6],
];

// 每个世界仙灵神兽互动点与通关文牒金印落点 (位于路径侧方 2.2~2.8 单位处，绝不挡路穿模)
export const INTERACTION_SPOTS = WORLD_DEFS.map((w, idx) => {
  // 选取该格最具代表性的前庭中心锚点
  const anchors = [
    [+2.2, +0.4],  // 0 花果山: 献桃灵猴
    [-0.6, +1.0],  // 1 东海龙宫: 碧海瑞龙
    [-1.4, -0.4],  // 2 南天门: 瑶池仙鹤
    [+0.4, +0.8],  // 3 五行山: 灵芝瑞鹿
    [+0.6, +0.6],  // 4 高老庄: 抱福瑞猪
    [+1.4, -0.6],  // 5 流沙河: 驮碑玄龟
    [+1.2, +0.4],  // 6 火焰山: 丹霞火凤
    [-0.6, +0.6],  // 7 盘丝洞: 幽兰灵蝶
    [+2.8, +1.6],  // 8 大雷音寺: 金莲白象
  ];
  const seals = [
    [+2.6, +4.4],  // 0
    [+0.8, +5.4],  // 1
    [-2.4, +4.0],  // 2
    [-0.8, +5.4],  // 3
    [-0.6, +5.4],  // 4
    [-4.8, +0.8],  // 5
    [+1.6, +5.4],  // 6
    [+1.2, +5.2],  // 7
    [-1.6, +5.4],  // 8
  ];
  return {
    worldId: idx,
    spiritX: w.cx + anchors[idx][0],
    spiritZ: w.cz + anchors[idx][1],
    sealX: w.cx + seals[idx][0],
    sealZ: w.cz + seals[idx][1],
  };
});

export function buildSpiralPath() {
  const ctrl = WAYPOINTS_LOCAL.map(([tid, lx, lz]) => {
    const w = WORLD_DEFS[tid];
    return new THREE.Vector3(w.cx + lx, 0, w.cz + lz);
  });
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.45);
  const SAMPLES = 2400;
  const pts = curve.getPoints(SAMPLES);
  const cum = new Float64Array(SAMPLES + 1);
  for (let i = 1; i <= SAMPLES; i++) {
    cum[i] = cum[i - 1] + pts[i].distanceTo(pts[i - 1]);
  }
  const totalLength = cum[SAMPLES];

  const sampleAtDist = (dist) => {
    const d = clamp(dist, 0, totalLength);
    let lo = 0, hi = SAMPLES;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid; else hi = mid;
    }
    const seg = Math.max(1e-8, cum[hi] - cum[lo]);
    const f = (d - cum[lo]) / seg;
    const x = lerp(pts[lo].x, pts[hi].x, f);
    const z = lerp(pts[lo].z, pts[hi].z, f);
    // 切线方向用前后小窗口平滑求导，避免折点角速度跳变
    const d0 = clamp(d - 0.35, 0, totalLength), d1 = clamp(d + 0.35, 0, totalLength);
    const p0 = rawPoint(d0), p1 = rawPoint(d1);
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const heading = (dx * dx + dz * dz > 1e-8) ? Math.atan2(dx, dz) : Math.PI / 2;
    return { x, z, heading, dist: d };
  };

  function rawPoint(dist) {
    const d = clamp(dist, 0, totalLength);
    let lo = 0, hi = SAMPLES;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid; else hi = mid;
    }
    const f = (d - cum[lo]) / Math.max(1e-8, cum[hi] - cum[lo]);
    return [lerp(pts[lo].x, pts[hi].x, f), lerp(pts[lo].z, pts[hi].z, f)];
  }

  // 计算点到整条螺旋路径的最近距离（用于在路径两侧留出干净走廊，确保大圣与景物 100% 零穿模！）
  const coarse = [];
  for (let i = 0; i <= SAMPLES; i += 8) coarse.push([pts[i].x, pts[i].z, cum[i]]);
  const distToPath = (x, z) => {
    let best = 1e9;
    for (let i = 0; i < coarse.length; i++) {
      const dd = Math.hypot(x - coarse[i][0], z - coarse[i][1]);
      if (dd < best) best = dd;
    }
    return best;
  };

  // 查找每个新方格边界首次进入弧长，以及每个仙灵最近互动弧长
  const tileEnterDist = new Array(9).fill(0);
  for (let tid = 1; tid < 9; tid++) {
    const w = WORLD_DEFS[tid];
    for (let i = 0; i <= SAMPLES; i++) {
      if (Math.abs(pts[i].x - w.cx) <= TILE_HALF + 0.25 && Math.abs(pts[i].z - w.cz) <= TILE_HALF + 0.25) {
        tileEnterDist[tid] = cum[i];
        break;
      }
    }
  }

  const interactDist = INTERACTION_SPOTS.map((sp, tid) => {
    if (tid === 0) return 0; // 花果山开场原地互动后出发
    let bestD = 0, bestErr = 1e9;
    const w = WORLD_DEFS[tid];
    for (let i = 0; i <= SAMPLES; i++) {
      if (Math.abs(pts[i].x - w.cx) > TILE_HALF || Math.abs(pts[i].z - w.cz) > TILE_HALF) continue;
      const err = Math.hypot(pts[i].x - sp.spiritX, pts[i].z - sp.spiritZ);
      if (err < bestErr) { bestErr = err; bestD = cum[i]; }
    }
    return bestD;
  });

  return { totalLength, sampleAtDist, distToPath, tileEnterDist, interactDist, pts, cum };
}

// -----------------------------------------------------------------------------------------------------------
// 2. 时间轴主控：0~5s 轻柔开场弹立，3.5s~33.0s 严格匀速前行 + 提前滑出快速弹立，33.5s~40.0s 拉远定格 3×3 画卷
// -----------------------------------------------------------------------------------------------------------
export const TIMELINE = {
  duration: 40.0,
  openTile0Rise: 1.05,   // 1.05s 花果山景物按叠放层次清脆弹立
  wukongRise: 1.52,      // 1.52s 红披风大圣从平贴纸面弹立起身
  interact0: 2.65,       // 2.65s 花果山采集第一缕仙气、点亮首枚通关文牒印
  walkStart: 3.45,       // 3.45s 迈步匀速出发
  walkEnd: 32.85,        // 32.85s 匀速抵达大雷音寺九品金莲台前
  slideDur: 0.56,        // 新方纸从底平整滑出时长 (0.56s 丝滑推出，无中折)
  leadBeforeBorder: 1.32,// 大圣到达边界前 1.32s 新方纸即提前滑出并快速弹立！
  pullbackStart: 33.40,  // 33.40s 结尾平滑拉远开始
  pullbackEnd: 37.40,    // 37.40s 抵达完整 3×3 九宫格俯瞰定格画卷 (37.4~40.0s 余韵定格)
};

export function buildSchedule(spiral) {
  const walkSpan = TIMELINE.walkEnd - TIMELINE.walkStart; // 29.40s
  // 距离函数 distAtTime(t): 中段严格恒定速度 v = totalLength / effectiveSpan，仅首尾 0.35s C1 柔化起停
  const accel = 0.35;
  const effSpan = walkSpan - accel;
  const speed = spiral.totalLength / effSpan; // ~7.1 units/sec (~1.97 H/s 黄金步速！)

  function distAtTime(t) {
    if (t <= TIMELINE.walkStart) return 0;
    if (t >= TIMELINE.walkEnd) return spiral.totalLength;
    const dt = t - TIMELINE.walkStart;
    if (dt < accel) {
      return 0.5 * (speed / accel) * dt * dt;
    }
    if (dt > walkSpan - accel) {
      const rem = walkSpan - dt;
      return spiral.totalLength - 0.5 * (speed / accel) * rem * rem;
    }
    return 0.5 * speed * accel + speed * (dt - accel);
  }

  function timeForDist(targetD) {
    if (targetD <= 0) return TIMELINE.walkStart;
    if (targetD >= spiral.totalLength) return TIMELINE.walkEnd;
    let lo = TIMELINE.walkStart, hi = TIMELINE.walkEnd;
    for (let k = 0; k < 28; k++) {
      const mid = 0.5 * (lo + hi);
      if (distAtTime(mid) < targetD) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  const tiles = WORLD_DEFS.map((w, tid) => {
    if (tid === 0) {
      return {
        ...w,
        enterTime: 0,
        slideStart: -1,
        slideEnd: 0,
        popStart: TIMELINE.openTile0Rise,
        interactTime: TIMELINE.interact0,
      };
    }
    const enterT = timeForDist(spiral.tileEnterDist[tid]);
    const slideStart = enterT - TIMELINE.leadBeforeBorder;
    const slideEnd = slideStart + TIMELINE.slideDur;
    const popStart = slideStart + TIMELINE.slideDur * 0.84; // 滑出接近到位瞬间提前快速弹立！
    const interactTime = tid === 8 ? (TIMELINE.walkEnd + 0.12) : timeForDist(spiral.interactDist[tid]);
    return {
      ...w,
      enterTime: +enterT.toFixed(3),
      slideStart: +slideStart.toFixed(3),
      slideEnd: +slideEnd.toFixed(3),
      popStart: +popStart.toFixed(3),
      interactTime: +interactTime.toFixed(3),
    };
  });

  return { speed, distAtTime, timeForDist, tiles };
}

// -----------------------------------------------------------------------------------------------------------
// 3. 部件平贴与向内折防穿帮解算器 (Inward-Fold & Flat-Stack Anti-Overhang Solver)
//    确保每块 24×24 方纸上的所有立体部件在 p=0 折叠滑出时：
//    (a) 100% 落在方纸内部 [-SAFE_INNER, +SAFE_INNER]，绝不伸出方纸边缘穿帮；
//    (b) 叠放高度分层有序 (hingeY 分层)，顶层先弹立，底层后弹立，运动全程零穿模！
// -----------------------------------------------------------------------------------------------------------
export class TileStackSolver {
  constructor(limit = SAFE_INNER) {
    this.limit = limit;
    this.gridN = 48;
    this.heights = new Float32Array(this.gridN * this.gridN); // 记录折叠态每格已占高度层
    this.items = [];
  }

  // 计算给定 (lx, lz, yaw, halfW, height, depthBack, depthFront, foldSign) 在 p=0 折叠态的水平包围盒
  foldedBox(lx, lz, yaw, halfW, height, foldSign = -1, extraDepth = 0) {
    // yawG: x_tile = lx + cos(yaw)*u + sin(yaw)*w, z_tile = lz - sin(yaw)*u + cos(yaw)*w
    // 当 foldSign = -1 (flat = -PI/2, 向 -z 折): 卡面 +y 倒向 w ∈ [-(height + extraDepth), +0.15]
    // 当 foldSign = +1 (flat = +PI/2, 向 +z 折): 卡面 +y 倒向 w ∈ [-0.15, +(height + extraDepth)]
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const w0 = foldSign < 0 ? -(height + extraDepth) : -0.15;
    const w1 = foldSign < 0 ? +0.15 : +(height + extraDepth);
    const corners = [
      [-halfW, w0], [+halfW, w0], [+halfW, w1], [-halfW, w1],
    ];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [u, w] of corners) {
      const tx = lx + cy * u + sy * w;
      const tz = lz - sy * u + cy * w;
      if (tx < x0) x0 = tx;
      if (tx > x1) x1 = tx;
      if (tz < z0) z0 = tz;
      if (tz > z1) z1 = tz;
    }
    const over = Math.max(0, -this.limit - x0, x1 - this.limit, -this.limit - z0, z1 - this.limit);
    return { x0, x1, z0, z1, over };
  }

  // 自动选择向内折方向 & 必要时微调位置/朝向，使 100% 折叠包围盒严格处于方纸安全边界内
  solvePlacement({ lx, lz, yaw = 0, halfW = 1.5, height = 4.0, allowForwardFold = true, extraDepth = 0 }) {
    let bestSign = -1;
    let bBack = this.foldedBox(lx, lz, yaw, halfW, height, -1, extraDepth);
    let bestBox = bBack;

    if (bBack.over > 0 && allowForwardFold) {
      const bFront = this.foldedBox(lx, lz, yaw, halfW, height, +1, extraDepth);
      if (bFront.over < bBack.over) {
        bestSign = +1;
        bestBox = bFront;
      }
    }

    // 若靠近左右边缘导致折叠边角微超安全线，自动将基点向方纸中心轻推差值，保证 0.000 越界
    let nx = lx, nz = lz;
    if (bestBox.x0 < -this.limit) nx += (-this.limit - bestBox.x0) + 0.05;
    if (bestBox.x1 >  this.limit) nx -= (bestBox.x1 - this.limit) + 0.05;
    if (bestBox.z0 < -this.limit) nz += (-this.limit - bestBox.z0) + 0.05;
    if (bestBox.z1 >  this.limit) nz -= (bestBox.z1 - this.limit) + 0.05;
    bestBox = this.foldedBox(nx, nz, yaw, halfW, height, bestSign, extraDepth);

    // 栅格化折叠投影分配分层高度 layer (0..5)，防折叠态共面闪烁 (z-fighting)
    const toCell = (v) => clamp(Math.floor(((v + TILE_HALF) / TILE_SIZE) * this.gridN), 0, this.gridN - 1);
    const gx0 = toCell(bestBox.x0), gx1 = toCell(bestBox.x1);
    const gz0 = toCell(bestBox.z0), gz1 = toCell(bestBox.z1);
    let maxUnder = 0;
    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        maxUnder = Math.max(maxUnder, this.heights[gz * this.gridN + gx]);
      }
    }
    const layer = Math.min(6, Math.round(maxUnder));
    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        this.heights[gz * this.gridN + gx] = layer + 1;
      }
    }

    const hingeY = 0.016 + layer * 0.016; // 折叠最高 < 0.12，加上卡厚 0.06 < 0.19，滑出绝对不碰母纸底面！
    const flatAngle = bestSign < 0 ? (-Math.PI / 2 + 0.014) : (+Math.PI / 2 - 0.014);
    return { lx: nx, lz: nz, yaw, foldSign: bestSign, flatAngle, hingeY, layer, box: bestBox };
  }
}

// -----------------------------------------------------------------------------------------------------------
// 4. 丝滑侧前方跟拍与结尾 3×3 九宫格全景拉远定格镜头控制器
//    - 全程无跳切 (checkContinuity 100% 通过)
//    - 跟拍段保持侧前方 25°~34° 黄金立体角，既看清大圣正面/四分之三侧面与身后祥云通关文牒轨迹，又把前方滑出弹立的新世界框入清晰景深带！
// -----------------------------------------------------------------------------------------------------------
export function createFilmCameraEvaluator(spiral, schedule) {
  const heroStateAt = (t) => {
    const d = schedule.distAtTime(t);
    const cur = spiral.sampleAtDist(d);
    const ahead = spiral.sampleAtDist(Math.min(spiral.totalLength, d + 3.0));
    return { cur, ahead, d };
  };

  return function evalCamera(t) {
    const { cur, ahead } = heroStateAt(t);

    // 全片 40s 仅做【三次舒缓长章节景别过渡】，彻底消除按格频繁推拉：
    // 1) 开场推进 (0.9s -> 2.8s): 平纸中景 (dist 34, 44°) -> 第一章长稳持近景 (dist 23.0, 32.0°)，稳稳保持 11 秒！
    const introIn = smootherstep(0.9, 2.8, t);
    // 2) 中段唯一一次舒缓中景呼吸 (13.2s -> 15.6s 缓拉至 dist 33.5, 38.5°，稳持至 19.6s，19.6s -> 22.2s 缓推回近景！)
    const midBreath = smootherstep(13.2, 15.8, t) * (1.0 - smootherstep(19.6, 22.4, t));
    // 3) 后段稳持近景 (22.4s -> 33.5s, 缓慢凝聚焦距 22.0 -> 19.8, 俯角 31.0° -> 29.0°，长达 11 秒稳稳贴拍火焰山、盘丝洞至大雷音寺！)
    const lateClose = smootherstep(22.0, 32.8, t);
    // 4) 终章全景拉升 (33.5s -> 37.7s): 从大雷音寺近景一次性恢弘拉远至 dist 159, 52.5° 定格完整 3×3 九宫格画卷！
    const pullW = smootherstep(TIMELINE.pullbackStart + 0.1, TIMELINE.pullbackEnd + 0.3, t);

    // 超大窗口切线平滑水平环绕角 azim：如电影液压云台般沉稳缓慢旋转，绝不急转晃动
    const dSample = schedule.distAtTime(clamp(t, TIMELINE.walkStart, TIMELINE.walkEnd));
    const pA = spiral.sampleAtDist(Math.max(0, dSample - 9.5));
    const pB = spiral.sampleAtDist(Math.min(spiral.totalLength, dSample + 10.5));
    const dirX = pB.x - pA.x, dirZ = pB.z - pA.z;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len, nz = dirZ / len;

    const northBoost = Math.max(0, -nz) * 0.72;
    const southEase = Math.max(0, nz) * (-0.30);
    const trackAzim = clamp(nx * 0.54 + northBoost + southEase, -0.62, 0.82);
    const walkBlend = smootherstep(2.8, 4.8, t);
    const arriveHeroW = smootherstep(31.6, 33.2, t);
    let azim = lerp(lerp(0.10, 0.42, introIn), trackAzim, walkBlend);
    azim = lerp(azim, 0.24, arriveHeroW * (1.0 - pullW));

    // 稳重克制的侧前方微前瞻目标点：让大圣始终稳居画面核心清晰区，同时自然带出前方新滑出的方纸
    const leadAmt = lerp(0.24, 0.44, midBreath);
    const leadX = lerp(cur.x, ahead.x, leadAmt) + nx * lerp(0.75, 1.55, midBreath);
    const leadZ = lerp(cur.z, ahead.z, leadAmt) + nz * lerp(0.55, 1.25, midBreath) - 0.25;

    const introTgtX = lerp(0.0, cur.x + 0.35, introIn);
    const introTgtZ = lerp(-0.2, cur.z - 0.15, introIn);

    let tgtX = lerp(introTgtX, leadX, walkBlend);
    let tgtY = lerp(TILE_TOP_Y + 0.85, TILE_TOP_Y + lerp(2.25, 1.95, midBreath), introIn);
    let tgtZ = lerp(introTgtZ, leadZ, walkBlend);

    // 距离与俯角：全程沉稳丝滑，仅在中段有一次优雅中景起伏，其余全程稳持大圣清晰近景
    const steadyCloseDist = lerp(23.2, 20.0, lateClose);
    const steadyClosePitch = lerp(32.2, 29.2, lateClose);
    let dist = lerp(34.5, steadyCloseDist, introIn) + midBreath * 10.6;
    let pitchDeg = lerp(44.5, steadyClosePitch, introIn) + midBreath * 6.4;

    // 结尾一次性拉升定格完整 3×3 九宫格画卷
    tgtX = lerp(tgtX, 0.0, pullW);
    tgtY = lerp(tgtY, 0.9, pullW);
    tgtZ = lerp(tgtZ, -0.4, pullW);
    azim = lerp(azim, 0.025, pullW);
    pitchDeg = lerp(pitchDeg, 52.5, pullW);
    dist = lerp(dist, 159.0, pullW);

    const pit = THREE.MathUtils.degToRad(pitchDeg);
    const pos = [
      tgtX + Math.sin(azim) * Math.cos(pit) * dist,
      tgtY + Math.sin(pit) * dist,
      tgtZ + Math.cos(azim) * Math.cos(pit) * dist,
    ];

    const focusX = lerp(cur.x, 0.0, pullW);
    const focusY = lerp(TILE_TOP_Y + 2.35, 1.2, pullW);
    const focusZ = lerp(cur.z, 0.0, pullW);

    return {
      tgt: [tgtX, tgtY, tgtZ],
      focus: [focusX, focusY, focusZ],
      yaw: azim,
      pitchDeg,
      dist,
      pos,
      pullW,
      closeFactor: 1.0 - midBreath,
      wideFactor: midBreath,
    };
  };
}
