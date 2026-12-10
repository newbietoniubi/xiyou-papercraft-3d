// worlds.js
// 九大西游微缩世界高密度 3D 立体纸艺构建器 (统一暖宣纸矿物彩绘影调，100% 原创西游母题构件)
// 0 花果山水帘洞 | 1 东海龙宫 | 2 南天门 | 3 五行山 | 4 高老庄 | 5 流沙河 | 6 火焰山 | 7 盘丝洞 | 8 大雷音寺
import * as THREE from 'three';
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import {
  makeCard, crossCard, layeredCard, fanCard, boxFold, prismFold, platform,
  extrudedLayerStack, paperMaterial, edgeColorFor, hinge,
} from 'papercraft/lib/paperkit-3d.js';
import {
  TILE_SIZE, TILE_HALF, TILE_TOP_Y, SLIDE_TOP_Y, SAFE_INNER,
  WORLD_DEFS, INTERACTION_SPOTS, TileStackSolver, clamp, lerp, smoothstep,
} from './grid-physics.js';
import { buildGuardianSpirit } from './wukong.js?v=2';

const D = P2.draw2;

// 统一暖宣纸国风矿物色板 (Warm Xuan-Paper Mineral Pigment Palette)
export const PAL = {
  tabletop: '#efe6d4',
  xuanBase: '#f6efe0',
  xuanWarm: '#ede0c7',
  ink: '#352318',
  cinnabar: '#c84632',    // 朱砂
  vermilion: '#de5b38',   // 银朱
  gold: '#df9f38',        // 泥金/雌黄
  goldPale: '#f6d98a',    // 浅金
  ochre: '#b87042',       // 赭石
  sienna: '#8f4f2d',      // 熟褐
  malachite: '#52876a',   // 石绿
  jade: '#729e7a',        // 翠玉
  moss: '#6a844e',        // 苍苔
  azurite: '#376a82',     // 石青
  seaTeal: '#45848c',     // 碧海
  plum: '#6c5078',        // 黛紫
  lavender: '#9a7ca4',    // 藕荷
  whiteJade: '#f3ebda',   // 汉白玉
  tileGrey: '#4b525c',    // 青瓦墨灰
  glowWarm: '#ffd068',    // 灯火佛光
};

// -----------------------------------------------------------------------------------------------------------
// 通用轮廓与国风拼贴画师工具 (遵循 procedural-art.md: 3-5 色阶、P.layer 亮唇边+软投影、严禁细碎矢量线)
// -----------------------------------------------------------------------------------------------------------
function archGateOutline(w, h, archW, archH, roofOver = 0.5, roofH = 1.6) {
  const hw = w / 2, aw = archW / 2;
  const pts = [[-hw, 0], [-aw, 0]];
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI - (i / 14) * Math.PI;
    pts.push([Math.cos(a) * aw, archH * 0.55 + Math.sin(a) * (archH * 0.45)]);
  }
  pts.push(
    [+aw, 0], [+hw, 0], [+hw, h],
    [+hw + roofOver, h + 0.18], [+hw * 0.65, h + roofH], [-hw * 0.65, h + roofH], [-hw - roofOver, h + 0.18], [-hw, h],
  );
  return pts;
}

function cragPeakOutline(r, w, h, lean = 0.12, fingers = 1) {
  const pts = [[-w / 2, 0], [w / 2, 0]];
  const N = 32;
  for (let i = 1; i < N; i++) {
    const u = i / N; // 0 (right) -> 1 (left)
    const x = w / 2 - u * w;
    let env = Math.sin(Math.PI * u) ** 0.72;
    if (fingers > 1) {
      const fWave = 0.76 + 0.24 * Math.cos((u - 0.5) * Math.PI * 2 * fingers);
      env *= fWave;
    }
    const skew = 1 - 0.22 * Math.abs((x / (w / 2)) - lean);
    const wob = 0.96 + 0.04 * Math.sin(u * 13 + r() * 2);
    pts.push([x, Math.max(0.25, h * env * skew * wob)]);
  }
  return P2.roughen(pts, r, { amp: 0.012 }).map(([x, y]) => [x, y < 0.04 ? 0 : y]);
}

function cloudSailOutline(r, w, h, lobes = 6) {
  return P2.roughen(P2.shape.mound(r, { w, h, lobes, depth: 0.22 }), r, { amp: 0.01 }).map(([x, y]) => [x, y < 0.03 ? 0 : y]);
}

function treeCrownOutline(r, w, h, lobes = 7, trunk = 0.22) {
  const rx = w / 2, ry = (h * 0.68) / 2, cy = h - ry;
  return P2.roughen(
    P2.shape.radial(r, { cx: 0, cy, rx, ry, lobes, depth: 0.17, wobble: 0.05, stalk: { w: w * trunk, base: 0 } }),
    r,
  ).map(([x, y]) => [x, y < 0.03 ? 0 : y]);
}

function pineTierOutline(r, w, h, tiers = 4) {
  const trunkW = w * 0.16, trunkH = h * 0.12, tierH = (h - trunkH) / tiers;
  const right = [[trunkW / 2, 0], [trunkW / 2, trunkH]];
  for (let i = 0; i < tiers; i++) {
    const hw = (w / 2) * (1 - (i / tiers) * 0.62) * (0.95 + r() * 0.1);
    const y0 = trunkH + i * tierH * 0.88;
    right.push([hw, y0]);
    if (i < tiers - 1) right.push([hw * 0.56, y0 + tierH * 0.72]);
  }
  const L = right.slice().reverse().map(([x, y]) => [-x, y]);
  return [...right, [0, h], ...L];
}

function flameOutline(r, w, h) {
  const pts = [[-w * 0.34, 0], [w * 0.34, 0], [w * 0.50, h * 0.34], [w * 0.28, h * 0.68], [w * 0.36, h * 0.54],
               [0.04 * w, h], [-w * 0.18, h * 0.66], [-w * 0.38, h * 0.76], [-w * 0.48, h * 0.36]];
  return P2.roughen(pts, r, { amp: 0.015 }).map(([x, y]) => [x, y < 0.03 ? 0 : y]);
}

// 东方宫殿/民居墙面画师
function paintChineseWall({ wall = PAL.cinnabar, trim = PAL.gold, plinth = PAL.whiteJade, windowCol = PAL.glowWarm, lattice = true, lantern = true } = {}) {
  return (P) => {
    const { box } = P;
    P.gradient(P2.shade(wall, 0.10), P2.shade(wall, -0.12), 0.45);
    P.felt(0.8);
    // 汉白玉/青石台基与额枋彩画带
    P.layer(P2.shape.rect(box.w + 0.2, box.h * 0.18).map(([x, y]) => [x, box.y0 + y]), plinth, { lip: 0.8 });
    P.layer(P2.shape.rect(box.w + 0.2, box.h * 0.13).map(([x, y]) => [x, box.y1 - box.h * 0.13 + y]), trim, { lip: 0.7 });
    // 朱漆立柱
    const colW = box.w * 0.08;
    P.layer((g) => {
      for (const f of [-0.42, 0.42]) g.fillRect(f * box.w - colW / 2, box.y0 + box.h * 0.16, colW, box.h * 0.74);
    }, P2.shade(wall, -0.22), { lip: 0.6 });
    // 雕花中门与发光窗棂
    const dw = box.w * 0.26, dh = box.h * 0.52;
    P.layer(P2.shape.roundedRect(dw + 0.18, dh + 0.12, 0.08).map(([x, y]) => [x, box.y0 + box.h * 0.18 - 0.06 + y]), trim, { lip: 0.8 });
    P.draw((g) => {
      g.fillStyle = windowCol;
      g.fillRect(-dw / 2, box.y0 + box.h * 0.18, dw, dh);
      if (lattice) {
        g.strokeStyle = P2.shade(wall, -0.35);
        g.lineWidth = box.w * 0.018;
        g.strokeRect(-dw / 2, box.y0 + box.h * 0.18, dw, dh);
        g.beginPath();
        g.moveTo(0, box.y0 + box.h * 0.18); g.lineTo(0, box.y0 + box.h * 0.18 + dh);
        g.moveTo(-dw / 2, box.y0 + box.h * 0.18 + dh * 0.5); g.lineTo(dw / 2, box.y0 + box.h * 0.18 + dh * 0.5);
        g.stroke();
      }
    });
    // 两侧对称花窗或红灯笼
    const wy = box.y0 + box.h * 0.46, wr = box.w * 0.095;
    if (lantern) {
      P.layer((g) => {
        for (const sx of [-0.28, 0.28]) {
          g.beginPath(); g.ellipse(sx * box.w, wy, wr, wr * 0.82, 0, 0, Math.PI * 2); g.fill();
        }
      }, '#d93b28', { lip: 0.7 });
    }
    P.glow((g) => {
      g.fillStyle = '#ffffff';
      g.fillRect(-dw * 0.44, box.y0 + box.h * 0.20, dw * 0.88, dh * 0.90);
      if (lantern) {
        for (const sx of [-0.28, 0.28]) {
          g.beginPath(); g.arc(sx * box.w, wy, wr * 0.65, 0, Math.PI * 2); g.fill();
        }
      }
    });
    P.innerShade(P2.shade(wall, -0.55), { alpha: 0.28, blurPx: 8 });
  };
}

// 东方琉璃瓦/青瓦屋顶画师
function paintChineseRoof({ tile = PAL.gold, ridge = PAL.goldPale, rows = 5 } = {}) {
  return (P) => {
    const { box } = P;
    P.gradient(P2.shade(tile, 0.12), P2.shade(tile, -0.16), 0.3);
    P.felt(0.75);
    P2.scallopTiles(P, box, { color: tile, rows });
    P.layer(P2.shape.rect(box.w + 0.2, box.h * 0.14).map(([x, y]) => [x, box.y1 - box.h * 0.07 + y]), ridge, { lip: 0.8 });
    P.innerShade(P2.shade(tile, -0.5), { alpha: 0.26, blurPx: 8 });
  };
}

// 东方山水皴法奇峰画师
function paintMountainCrag({ base, crest = '#f7eed8', accent = null, moss = null } = {}) {
  return (P) => {
    const { pts, box, U, r } = P;
    P.gradient(P2.shade(base, 0.14), P2.shade(base, -0.18), 0.35);
    P.felt(0.95);
    // 折带皴背阴石面
    const midX = box.x0 + box.w * (0.44 + r() * 0.14);
    P.layer([
      [midX, box.y1 + 0.5], [midX + box.w * 0.14, box.y0 + box.h * 0.55],
      [midX + box.w * 0.26, box.y0 - 0.5], [box.x1 + 0.8, box.y0 - 0.5], [box.x1 + 0.8, box.y1 + 0.5],
    ], P2.shade(base, -0.22), { lip: 0.6, shadow: 0.6 });
    // 山脊亮边金粉/宣白皴带
    P.layer((g) => {
      g.beginPath();
      let first = true;
      for (const [x, y] of pts) {
        if (y < box.y0 + 0.02) { first = true; continue; }
        if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y);
      }
      g.lineWidth = U * 0.14;
      g.stroke();
    }, crest, { lip: 0.8, shadow: 0.7 });
    if (moss) {
      P.layer(
        P2.shape.mound(r, { w: box.w * 0.55, h: box.h * 0.22, lobes: 5, depth: 0.22 })
          .map(([x, y]) => [x + (r() - 0.5) * box.w * 0.2, box.y0 + box.h * 0.42 + y]),
        moss, { lip: 0.7, rim: 0.5 },
      );
    }
    if (accent) P.marks('dot', { color: accent, alpha: 0.55, size: 0.035, density: 0.3 });
    P.innerShade(P2.shade(base, -0.58), { alpha: 0.32, blurPx: 12 });
  };
}

// 国风阔叶仙树画师 (桃树/菩提树/垂柳/紫藤)
function paintOrientalTree({ crown, trunk = '#6d4328', leafAcc1, leafAcc2, fruit = null, leaves = 18 } = {}) {
  return (P) => {
    const { box, r } = P;
    P.gradient(P2.shade(crown, 0.12), P2.shade(crown, -0.12), 0.55);
    P.felt(0.9);
    const cx = (box.x0 + box.x1) / 2, cy0 = box.y0 + box.h * 0.28, rx = box.w * 0.46, ry = (box.y1 - cy0) * 0.48, cy = cy0 + ry;
    const T = box.w * 0.14, sy = cy0 + ry * 0.3;
    const tips = [];
    P.layer((g) => {
      P2.fillLimb(g, cx, box.y0 - 0.1, cx, (box.y0 + sy) * 0.5, cx, sy, T, T * 0.52);
      for (let i = 0; i < 5; i++) {
        const a = ((i / 4) - 0.5) * 2.1 + (r() - 0.5) * 0.2;
        const ex = cx + Math.sin(a) * rx * 0.78, ey = sy + Math.cos(a) * ry * 0.85;
        P2.fillLimb(g, cx, sy, cx + (ex - cx) * 0.35, sy + (ey - sy) * 0.7, ex, ey, T * 0.35, T * 0.10);
        tips.push([ex, ey, Math.atan2(ey - sy, ex - cx)]);
      }
    }, trunk, { lip: 0.8 });

    const Lb = box.w * 0.15, placed = [];
    for (const [x, y, a] of tips) placed.push({ x, y, a, L: Lb });
    for (let g = 0; placed.length < leaves && g < 350; g++) {
      const ang = r() * Math.PI * 2, rad = Math.sqrt(r()) * 0.84;
      const x = cx + Math.cos(ang) * rx * rad, y = cy + Math.sin(ang) * ry * rad;
      if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < Lb * 0.78)) continue;
      placed.push({ x, y, a: ang + (r() - 0.5), L: Lb * (0.85 + r() * 0.3) });
    }
    const tones = [leafAcc1, leafAcc2, P2.shade(crown, -0.25)];
    P.layer((g) => {
      placed.forEach((q, i) => {
        g.fillStyle = tones[i % 3];
        P2.fillLeaf(g, q.x, q.y, q.L, q.a);
      });
    }, leafAcc1, { lip: 0.75, depth: 0.8 });

    if (fruit) {
      P.layer((g) => {
        for (let i = 0; i < 6; i++) {
          const q = placed[(i * 3) % placed.length];
          g.beginPath(); g.arc(q.x, q.y, box.w * 0.042, 0, Math.PI * 2); g.fill();
        }
      }, fruit, { lip: 0.85 });
    }
    P.innerShade(P2.shade(crown, -0.58), { alpha: 0.3, blurPx: 10 });
  };
}

// 苍松/珊瑚分阶画师
function paintTieredPine({ leaf = PAL.malachite, trunk = '#683f26', cap = '#e8dfc4' } = {}) {
  return (P) => {
    const { box, r } = P;
    P.gradient(P2.shade(leaf, 0.08), P2.shade(leaf, -0.16), 0.4);
    P.felt(0.9);
    P.layer(P2.shape.rect(box.w * 0.20, box.h * 0.24).map(([x, y]) => [x, box.y0 + y]), trunk, { lip: 0.7 });
    for (let k = 0; k < 4; k++) {
      const y0 = box.y0 + box.h * (0.14 + k * 0.20), hw = box.w * 0.48 * (1 - k * 0.17);
      P.layer([
        [-hw, y0], [hw, y0], [hw * 0.52, y0 + box.h * 0.22], [-hw * 0.52, y0 + box.h * 0.22],
      ], k % 2 ? P2.mix(leaf, cap, 0.18) : leaf, { lip: 0.8, rim: 0.7 });
    }
    P.marks('tick', { color: cap, alpha: 0.42, size: 0.05, density: 0.35 });
    P.innerShade(P2.shade(leaf, -0.6), { alpha: 0.3, blurPx: 8 });
  };
}

// 祥云/灌木/奇石团块画师
function paintCloudOrBush({ base, inner, dots = null } = {}) {
  return (P) => {
    const { box, r } = P;
    P.gradient(P2.shade(base, 0.10), P2.shade(base, -0.12), 0.45);
    P.felt(0.8);
    const sub = P2.shape.mound(r, { w: box.w * 0.72, h: box.h * 0.68, lobes: 5, depth: 0.16 })
      .map(([x, y]) => [x, box.y0 + y]);
    P.layer(sub, inner, { lip: 0.85, rim: 0.75 });
    if (dots) {
      P.layer((g) => {
        for (let i = 0; i < 5; i++) {
          const x = (i / 4 - 0.5) * box.w * 0.62, y = box.y0 + box.h * (0.35 + (i % 2) * 0.22);
          P2.motif.flower(g, x, y, box.h * 0.09, dots, null);
        }
      }, dots, { lip: 0.7 });
    }
    P.innerShade(P2.shade(base, -0.52), { alpha: 0.26, blurPx: 8 });
  };
}

// -----------------------------------------------------------------------------------------------------------
// 单张方纸基板绘制 (24.0 × 24.0 圆角厚宣纸卡 + 各自世界的山水/海浪/云纹/丹墀底图 + 可折叠防穿模基座裙边)
// -----------------------------------------------------------------------------------------------------------
function buildTileBoard(wDef, paper, drawSurface) {
  const ppu = 34;
  const W = Math.round(TILE_SIZE * ppu), H = W;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const rnd = P2.rng(1000 + wDef.id * 97);

  const X = (lx) => (lx + TILE_HALF) * ppu;
  const Z = (lz) => (lz + TILE_HALF) * ppu;

  // 1. 统一暖宣纸米白基底
  g.fillStyle = PAL.xuanBase;
  g.fillRect(0, 0, W, H);

  // 工具：水彩晕染、撕纸色块、水系波纹
  const washes = (cols, count = 42) => {
    for (let i = 0; i < count; i++) {
      const x = rnd() * W, y = rnd() * H, r = (2.2 + rnd() * 6.5) * ppu;
      const col = cols[i % cols.length];
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, P2.rgba(col, 0.22));
      gr.addColorStop(0.8, P2.rgba(col, 0.28));
      gr.addColorStop(1, P2.rgba(col, 0));
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  };

  const torn = (pts, fill, fringe = 'rgba(252, 245, 230, 0.78)') => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length];
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.35));
      for (let k = 0; k < n; k++) {
        const t = k / n, j = (rnd() - 0.5) * 0.16;
        out.push([x0 + (x1 - x0) * t + j, z0 + (z1 - z0) * t + j]);
      }
    }
    g.beginPath();
    out.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.closePath();
    g.fillStyle = fill; g.fill();
    g.strokeStyle = fringe; g.lineWidth = 0.14 * ppu; g.stroke();
  };

  const disc = (cx, cz, rx, rz, n = 28) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, w = 1 + 0.05 * Math.sin(a * 4 + cx);
    return [cx + Math.cos(a) * rx * w, cz + Math.sin(a) * rz * w];
  });

  drawSurface({ g, W, H, ppu, X, Z, rnd, washes, torn, disc });

  // 典雅国风宣纸方卡压金细框线 (距边缘 0.55 单位，强化九宫格立体书册页质感)
  const m = 0.52 * ppu;
  g.strokeStyle = 'rgba(176, 126, 54, 0.38)';
  g.lineWidth = 0.07 * ppu;
  g.strokeRect(m, m, W - 2 * m, H - 2 * m);

  // 叠乘宣纸纤维纹理
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = g.createPattern(paper.sheet, 'repeat');
  g.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = paper.map.anisotropy;

  // 圆角方纸几何体 (P2.shape.roundedRect 的 y 范围为 0..TILE_SIZE，必须平移 -TILE_HALF 使其严格居中于 [-12, +12] × [-12, +12]！)
  const boardPts = P2.shape.roundedRect(TILE_SIZE, TILE_SIZE, 0.36).map(([x, y]) => [x, y - TILE_HALF]);
  const shape = new THREE.Shape(boardPts.map(([x, z]) => new THREE.Vector2(x, z)));
  const topThick = 0.07;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: topThick, bevelEnabled: false, curveSegments: 8 });
  geo.rotateX(Math.PI / 2); // shape XY -> XZ ([-12..+12]), extrude +Z -> -Y (y: 0 -> -topThick)
  // 校准顶面 UV 严格映射到 0..1 (Canvas Y 轴向下，Three Texture flipY=true，因此 v = 1 - (z + 12)/24 与 X(), Z() 绘图完全一致！)
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (pos.getX(i) + TILE_HALF) / TILE_SIZE, 1.0 - (pos.getZ(i) + TILE_HALF) / TILE_SIZE);
  }
  uv.needsUpdate = true;

  const nrm = paper.normalMap.clone();
  nrm.repeat.set(TILE_SIZE / 5, TILE_SIZE / 5);
  nrm.needsUpdate = true;

  const topMat = paperMaterial({ map: tex, normalMap: nrm, normalScale: 0.75 });
  const sideMat = paperMaterial({ color: edgeColorFor('#dfd2b8'), map: paper.map, normalMap: paper.normalMap, normalScale: 0.3 });
  const topMesh = new THREE.Mesh(geo, [topMat, sideMat]);
  topMesh.castShadow = true;
  topMesh.receiveShadow = true;
  topMesh.name = `tile-board-${wDef.id}`;

  // 下层沉稳厚卡衬底裙座 (同样严格居中于 [-12, +12]，滑出到位锁死时伸展贴合桌面 y=0)
  const skirtH = TILE_TOP_Y - topThick; // 0.31
  const skirtPts = P2.shape.roundedRect(TILE_SIZE - 0.16, TILE_SIZE - 0.16, 0.30).map(([x, y]) => [x, y - (TILE_HALF - 0.08)]);
  const skirtShape = new THREE.Shape(skirtPts.map(([x, z]) => new THREE.Vector2(x, z)));
  const skirtGeo = new THREE.ExtrudeGeometry(skirtShape, { depth: skirtH, bevelEnabled: false, curveSegments: 6 });
  skirtGeo.rotateX(Math.PI / 2); // y: 0 -> -skirtH
  const skirtMat = paperMaterial({ color: '#cbb99a', map: paper.map, normalMap: paper.normalMap, normalScale: 0.25 });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.y = -topThick;
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;

  const tileGroup = new THREE.Group();
  tileGroup.name = `world-tile-${wDef.id}-${wDef.key}`;
  tileGroup.add(topMesh, skirtMesh);

  return { tileGroup, topMesh, skirtMesh };
}

// -----------------------------------------------------------------------------------------------------------
// 构建全部 9 个西游微缩世界 + 滑出与提前快速弹立动画控制句柄
// -----------------------------------------------------------------------------------------------------------
export function buildAllNineWorlds({ scene, paper, spiral, schedule, glowing }) {
  const allTiles = [];

  for (let tid = 0; tid < 9; tid++) {
    const wDef = schedule.tiles[tid];
    const sp = INTERACTION_SPOTS[tid];
    const solver = new TileStackSolver(SAFE_INNER);
    const rng = P2.rng(2000 + tid * 131);
    const tileHinges = [];
    const tileGlowGroups = [];

    // 1. 绘制该世界的专属宣纸底图
    const board = buildTileBoard(wDef, paper, (ctx) => paintWorldGround(tid, ctx));
    const { tileGroup, skirtMesh } = board;
    scene.add(tileGroup);

    // 路径走廊、仙灵/通关文牒以及自由漫游四向跨格通道净空判断 (确保 100% 实体防穿模碰撞开启后，九宫格任意相邻世界间均有宽敞通道！)
    const isClear = (lx, lz, radius = 1.4) => {
      const wx = wDef.cx + lx, wz = wDef.cz + lz;
      if (Math.abs(lx) > SAFE_INNER - 0.6 || Math.abs(lz) > SAFE_INNER - 0.6) return false;
      if (spiral.distToPath(wx, wz) < radius + 1.25) return false;
      if (Math.hypot(wx - sp.spiritX, wz - sp.spiritZ) < radius + 1.45) return false;
      if (Math.hypot(wx - sp.sealX, wz - sp.sealZ) < radius + 1.55) return false;
      // 九宫格内部东西向连接御道 (z ∈ [0.2, 4.6] 前庭贯通走廊)
      if (wDef.gx > -1 && lx < -5.2 && lz > -0.2 - radius && lz < 4.8 + radius) return false;
      if (wDef.gx < 1  && lx > +5.2 && lz > -0.2 - radius && lz < 4.8 + radius) return false;
      // 九宫格内部南北向连接关口 (东侧山道 x ∈ [7.2, 10.8] 与中轴南门 x ∈ [-2.0, 2.0])
      if (wDef.gz > -1 && lz < -4.2 && lx > 6.6 - radius && lx < 11.2) return false;
      if (wDef.gz < 1  && lz > +4.2 && ((lx > 6.6 - radius && lx < 11.2) || Math.abs(lx) < 1.9 + radius)) return false;
      return true;
    };

    const tileObstacles = [];

    // 通用部件挂载器：自动解算向内折防穿帮 + 叠放高度分层 + 赋予弹性铰链
    const addPiece = ({
      pts = null, paint = null, node = null, materials = null, holes = null,
      lx = 0, lz = 0, yaw = null, scale = 1, cross = false, angle = 90,
      height = null, halfW = null, extraDepth = 0, allowForwardFold = true,
      sway = 0, level = false, forcePlace = false, glow = false, name = '',
    }) => {
      const box = pts ? P2.bbox(pts) : { w: (halfW || 2) * 2, h: height || 4 };
      const effH = (height || box.h) * scale;
      const effHalfW = ((halfW || box.w / 2) + (cross ? 0.35 : 0)) * scale;
      if (!forcePlace && !isClear(lx, lz, effHalfW * 0.72)) return null;

      // 默认朝向：单卡朝南微偏 (±12°)，十字插片转 ~36° 让两面皆饱满可见且永不侧刃成细线！
      let useYaw = yaw;
      if (useYaw === null) {
        if (cross === true || cross === 'full') {
          useYaw = (rng() < 0.5 ? -1 : 1) * (0.56 + (rng() - 0.5) * 0.16);
        } else {
          // 靠近左右边缘时自然向方纸中心微转，辅助向内折防穿帮
          useYaw = clamp(-lx * 0.025, -0.26, 0.26) + (rng() - 0.5) * 0.16;
        }
      }

      const solved = solver.solvePlacement({
        lx, lz, yaw: useYaw, halfW: effHalfW, height: effH,
        allowForwardFold: allowForwardFold && !node, // 3D 盒式建筑保持向后平展网片
        extraDepth: extraDepth * scale,
      });

      let meshOrGroup = node;
      if (!meshOrGroup) {
        const cardOpts = {
          paint, paper, seed: 3000 + tid * 200 + tileHinges.length * 7,
          thickness: 0.062, edgeWidth: 0.06 / scale, pxPerUnit: 42 / Math.max(0.75, scale),
          materials, back: 'mirror', // 双面印刷确保无论向内前折还是后折均呈现精美宣纸印刷面！
          glowColor: PAL.glowWarm, glow: 1.25,
        };
        if (cross) {
          const cKind = cross === true ? {} : cross === 'V' ? { main: 'right', halves: 'front', angle: 124 } : {};
          meshOrGroup = crossCard(pts, { ...cardOpts, angle, ...cKind });
        } else {
          meshOrGroup = makeCard(pts, { ...cardOpts, holes });
        }
      }
      meshOrGroup.scale.setScalar(scale);
      if (name) meshOrGroup.name = name;
      if (glow) {
        glowing(meshOrGroup);
        tileGlowGroups.push(meshOrGroup);
      }

      const size = clamp(effH / 11.5, 0.12, 0.88);
      const restLean = level ? 0 : (rng() - 0.5) * 0.055;
      const h = hinge(meshOrGroup, {
        at: new THREE.Vector3(solved.lx, solved.hingeY, solved.lz),
        yaw: solved.yaw,
        open: 0,
        size: size * 0.72, // 轻快灵动的纸艺弹立阻尼，提前快速弹立干脆利落！
        flat: solved.flatAngle,
        rest: restLean,
      });
      h.layer = solved.layer;
      h.swayAmp = sway;
      h.lx = solved.lx;
      h.lz = solved.lz;
      h.yaw = solved.yaw;
      h.effHalfW = effHalfW;
      h.isCross = !!cross;
      h.isVolume = !!node && allowForwardFold !== false;
      h.foldBox = solved.box;
      tileGroup.add(h.group);
      tileHinges.push(h);
      return h;
    };

    // 2. 填充当前世界的定制主地标建筑、山峦叠嶂、特色植被与群落道具
    populateWorld(tid, { rng, paper, addPiece, glowing });

    // 3. 安放该世界的专属【神兽仙灵】互动偶 (面朝互动路径，大圣抵达时欢欣互动)
    const spirit = buildGuardianSpirit(tid, paper);
    const spLocalX = sp.spiritX - wDef.cx, spLocalZ = sp.spiritZ - wDef.cz;
    const spiritHinge = addPiece({
      node: spirit.card,
      lx: spLocalX,
      lz: spLocalZ,
      yaw: tid % 2 === 0 ? -0.22 : 0.22,
      height: 2.5,
      halfW: 1.35,
      allowForwardFold: false,
      forcePlace: true,
      name: `spirit-hinge-${tid}`,
    });
    if (spiritHinge) spiritHinge.isVolume = false;

    // 4. 基于弹立态 (p = 1) 真实三维网格顶点，提取每一件纸艺结构的精确 2D 有向包围盒 (OBB)，彻底杜绝任何穿模！
    tileGroup.position.set(wDef.cx, TILE_TOP_Y, wDef.cz);
    for (const h of tileHinges) h.reset(1);
    tileGroup.updateMatrixWorld(true);
    const _v = new THREE.Vector3();

    const measureGroupOBB = (rootObj, ux, uz, yLimit = Infinity, pad = 0.06) => {
      const fx = -uz, fz = ux;
      let uMin = Infinity, uMax = -Infinity, fMin = Infinity, fMax = -Infinity, maxY = TILE_TOP_Y;
      let count = 0;
      rootObj.traverse((m) => {
        if (!m.isMesh || !m.geometry?.attributes?.position) return;
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          _v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (_v.y > maxY) maxY = _v.y;
          if (_v.y > yLimit) continue;
          const u = _v.x * ux + _v.z * uz;
          const f = _v.x * fx + _v.z * fz;
          if (u < uMin) uMin = u;
          if (u > uMax) uMax = u;
          if (f < fMin) fMin = f;
          if (f > fMax) fMax = f;
          count++;
        }
      });
      if (!count) return null;
      const uMid = 0.5 * (uMin + uMax), fMid = 0.5 * (fMin + fMax);
      return {
        cx: uMid * ux + fMid * fx,
        cz: uMid * uz + fMid * fz,
        ux, uz, fx, fz,
        hx: 0.5 * (uMax - uMin) + pad,
        hz: 0.5 * (fMax - fMin) + pad,
        maxY,
        tileId: tid,
      };
    };

    for (const h of tileHinges) {
      const yaw = h.yaw || 0;
      const hUx = Math.cos(yaw), hUz = -Math.sin(yaw);
      if (h.isVolume) {
        // 3D 折叠建筑 (殿宇、宝塔、楼阁、栈桥)：提取覆盖全部墙面与屋檐的实心有向矩形块，杜绝钻入空腔或穿檐！
        const obb = measureGroupOBB(h.group, hUx, hUz, Infinity, 0.10);
        if (obb) tileObstacles.push(obb);
      } else if (h.isCross) {
        // 十字插片仙树/松树/真火：分别提取两个正交插片真实卡面 OBB + 中心树冠防夹角实心核
        const meshes = [];
        h.group.traverse((m) => { if (m.isMesh && m.geometry?.attributes?.position) meshes.push(m); });
        let coreCx = wDef.cx + h.lx, coreCz = wDef.cz + h.lz, maxY = TILE_TOP_Y + 4;
        for (const m of meshes) {
          const e = m.matrixWorld.elements;
          const len = Math.hypot(e[0], e[2]);
          const mux = len > 1e-4 ? e[0] / len : hUx;
          const muz = len > 1e-4 ? e[2] / len : hUz;
          const obb = measureGroupOBB(m, mux, muz, TILE_TOP_Y + 5.2, 0.08);
          if (obb) {
            tileObstacles.push(obb);
            coreCx = obb.cx; coreCz = obb.cz; maxY = Math.max(maxY, obb.maxY);
          }
        }
        const coreH = Math.max(0.45, h.effHalfW * 0.52);
        tileObstacles.push({
          cx: coreCx, cz: coreCz, ux: hUx, uz: hUz, fx: -hUz, fz: hUx,
          hx: coreH, hz: coreH, maxY, tileId: tid,
        });
      } else {
        // 单张/扇对立体卡 (山峰、拱门、花丛、云帆、神兽)：提取完整宽度 [-halfW, +halfW] 与倾斜投影厚度的精确 OBB！
        const obb = measureGroupOBB(h.group, hUx, hUz, TILE_TOP_Y + 5.4, 0.08);
        if (obb) tileObstacles.push(obb);
      }
    }

    // 计算弹立顺序：顶层叠卡 (layer 大) 与中心主景最先弹立，0.00~0.34s 内一气呵成快速弹立！
    const maxLayer = tileHinges.reduce((m, h) => Math.max(m, h.layer || 0), 0);
    tileHinges.forEach((h, idx) => {
      const stackOrder = (maxLayer - (h.layer || 0)) / Math.max(1, maxLayer + 1);
      const radial = Math.hypot(h.lx, h.lz) / (TILE_HALF * 1.4);
      h.popDelay = stackOrder * 0.16 + radial * 0.15 + (idx % 5) * 0.014;
    });

    allTiles.push({
      id: tid,
      def: wDef,
      tileGroup,
      skirtMesh,
      hinges: tileHinges,
      obstacles: tileObstacles,
      spiritHinge,
      spiritCard: spirit.card,
      popped: false,
      // 自由漫游模式独立状态：支持从任意相邻已展开方纸底下平整滑出并弹立，或单独折纸收合
      roamState: tid === 0 ? 'open' : 'hidden', // 'hidden' | 'sliding' | 'open' | 'folding'
      roamSlideU: tid === 0 ? 1 : 0,
      roamFromCx: wDef.parent >= 0 ? WORLD_DEFS[wDef.parent].cx : 0,
      roamFromCz: wDef.parent >= 0 ? WORLD_DEFS[wDef.parent].cz : 0,
      roamPopped: false,
      roamJoyTimer: 0,
    });
  }

  // 重置所有九宫格到 t=0 初始态：仅中心 Tile 0 平铺在桌面上，其余 Tile 1..8 隐藏待滑出，所有纸片 p=0 平贴纸面！
  function reset() {
    for (const tile of allTiles) {
      tile.popped = false;
      tile.roamPopped = false;
      tile.roamJoyTimer = 0;
      for (const h of tile.hinges) h.reset(0);
      tile.spiritCard.rotation.z = 0;
      tile.spiritCard.position.y = 0;
      if (tile.id === 0) {
        tile.roamState = 'open';
        tile.roamSlideU = 1;
        tile.tileGroup.visible = true;
        tile.tileGroup.position.set(0, TILE_TOP_Y, 0);
        tile.skirtMesh.scale.y = 1;
      } else {
        const parent = WORLD_DEFS[tile.def.parent];
        tile.roamState = 'hidden';
        tile.roamSlideU = 0;
        tile.roamFromCx = parent.cx;
        tile.roamFromCz = parent.cz;
        tile.tileGroup.visible = false;
        tile.tileGroup.position.set(parent.cx, SLIDE_TOP_Y, parent.cz);
        tile.skirtMesh.scale.y = 0.01;
      }
    }
  }

  // 巡礼展卷模式：支持双向时间轴拖动 (instant=true 时瞬间对齐开合态，正常播放时保留弹簧弹立物理)
  function update(dt, time, recordFlap, { instant = false } = {}) {
    for (const tile of allTiles) {
      const d = tile.def;
      if (tile.id === 0) {
        tile.tileGroup.visible = true;
        tile.tileGroup.position.set(0, TILE_TOP_Y, 0);
        tile.skirtMesh.scale.y = 1;
      } else {
        if (time < d.slideStart) {
          tile.tileGroup.visible = false;
          if (tile.popped) {
            tile.popped = false;
            for (const h of tile.hinges) h.reset(0);
          }
          continue;
        }
        tile.tileGroup.visible = true;
        const parent = WORLD_DEFS[d.parent];
        const u = clamp((time - d.slideStart) / Math.max(1e-4, d.slideEnd - d.slideStart), 0, 1);
        const slideEase = 1 - (1 - u) ** 3; // 平整顺滑减速推出，无任何中折旋转
        const curX = lerp(parent.cx, d.cx, slideEase);
        const curZ = lerp(parent.cz, d.cz, slideEase);
        // 前 86% 行程严格保持 SLIDE_TOP_Y = 0.09 (在母纸底面之下、桌面之上)，末段 14% 边缘脱离后轻巧卡扣锁平至 TILE_TOP_Y = 0.38！
        const latch = smoothstep(0.86, 1.0, slideEase);
        const curY = lerp(SLIDE_TOP_Y, TILE_TOP_Y, latch);
        tile.tileGroup.position.set(curX, curY, curZ);
        tile.skirtMesh.scale.y = Math.max(0.01, latch);
      }

      if (time < d.popStart) {
        if (tile.popped) {
          tile.popped = false;
          for (const h of tile.hinges) {
            if (instant) h.reset(0);
            else h.set(0, 0);
          }
        }
      } else if (instant) {
        tile.popped = true;
        const elapsed = time - d.popStart;
        for (const h of tile.hinges) {
          h.reset(elapsed >= h.popDelay + 0.24 ? 1 : clamp((elapsed - h.popDelay) / 0.24, 0, 1));
        }
      } else if (!tile.popped) {
        // 到达弹立时刻：整格部件按叠放顺序提前快速弹立！
        tile.popped = true;
        tile.hinges.forEach((h, idx) => {
          h.set(1, h.popDelay);
          if (idx === 0 && recordFlap) {
            recordFlap({ size: 0.72, up: true, pan: clamp(d.gx * 0.45, -0.7, 0.7), distance: 2, key: `tile-pop-${tile.id}` });
          }
        });
      }

      // 更新所有铰链弹簧与微风呼吸感
      for (const h of tile.hinges) {
        if (!instant) h.update(dt);
        if (h.swayAmp > 0 && h.p > 0.92) {
          h.sway = Math.sin(time * 1.6 + h.lx * 0.35 + tile.id) * 0.024 * h.swayAmp;
        } else {
          h.sway = 0;
        }
      }

      // 神兽仙灵在大圣互动时刻欢跃点头献瑞 (纯旋转摆动与微跳，零穿模)
      const dtInteract = time - d.interactTime;
      if (dtInteract > -0.35 && dtInteract < 1.6 && tile.spiritHinge?.p > 0.8) {
        const w = Math.sin(clamp((dtInteract + 0.35) / 1.95, 0, 1) * Math.PI);
        tile.spiritCard.rotation.z = Math.sin(dtInteract * 11.0) * 0.14 * w;
        tile.spiritCard.position.y = Math.abs(Math.sin(dtInteract * 8.5)) * 0.24 * w;
      } else {
        tile.spiritCard.rotation.z = 0;
        tile.spiritCard.position.y = 0;
      }
    }
  }

  // ================= 自由漫游模式：动态滑出、弹立、收合与碰撞辅助 =================
  // 将当前巡礼展卷进度无缝继承到漫游模式 (已显示的方纸保持展开，未滑出的方纸留待大圣探索触发)
  function syncRoamFromCurrentScene() {
    for (const tile of allTiles) {
      if (tile.id === 0 || tile.tileGroup.visible) {
        tile.roamState = 'open';
        tile.roamSlideU = 1;
        tile.tileGroup.visible = true;
        tile.tileGroup.position.set(tile.def.cx, TILE_TOP_Y, tile.def.cz);
        tile.skirtMesh.scale.y = 1;
        tile.roamPopped = true;
        for (const h of tile.hinges) {
          if (h.p < 0.95) h.set(1, h.popDelay * 0.6);
        }
      } else {
        const parent = WORLD_DEFS[tile.def.parent];
        tile.roamState = 'hidden';
        tile.roamSlideU = 0;
        tile.roamFromCx = parent.cx;
        tile.roamFromCz = parent.cz;
        tile.roamPopped = false;
        for (const h of tile.hinges) h.reset(0);
      }
      tile.roamJoyTimer = 0;
    }
  }

  // 触发某一格从相邻已展开母格底下无中折平整滑出并快速弹立！
  function unlockTileInRoam(tid, { fromTileId = null, recordFlap = null, onSlide = null } = {}) {
    const tile = allTiles[tid];
    if (!tile || tile.roamState === 'open' || tile.roamState === 'sliding') return false;
    if (tid === 0) {
      tile.roamState = 'open';
      tile.roamSlideU = 1;
      tile.tileGroup.visible = true;
      tile.tileGroup.position.set(0, TILE_TOP_Y, 0);
      tile.skirtMesh.scale.y = 1;
      tile.roamPopped = true;
      tile.hinges.forEach((h) => h.set(1, h.popDelay));
      return true;
    }
    // 自动寻找最近的一块已展开正交邻格作为滑出母纸 (若无正交邻格则回退默认母格)
    let src = fromTileId !== null ? allTiles[fromTileId] : null;
    if (!src || (src.roamState !== 'open' && src.roamState !== 'sliding')) {
      let bestD = 1e9;
      for (const cand of allTiles) {
        if (cand.id === tid || (cand.roamState !== 'open' && cand.roamState !== 'sliding')) continue;
        const manhattan = Math.abs(cand.def.gx - tile.def.gx) + Math.abs(cand.def.gz - tile.def.gz);
        if (manhattan < bestD) { bestD = manhattan; src = cand; }
      }
    }
    const fromDef = src ? src.def : WORLD_DEFS[tile.def.parent];
    tile.roamFromCx = fromDef.cx;
    tile.roamFromCz = fromDef.cz;
    tile.roamSlideU = 0;
    tile.roamState = 'sliding';
    tile.roamPopped = false;
    for (const h of tile.hinges) h.reset(0);
    tile.tileGroup.visible = true;
    tile.tileGroup.position.set(tile.roamFromCx, SLIDE_TOP_Y, tile.roamFromCz);
    tile.skirtMesh.scale.y = 0.01;
    if (onSlide) onSlide(tid, tile.def);
    if (recordFlap) {
      recordFlap({ size: 0.55, up: true, pan: clamp(tile.def.gx * 0.45, -0.7, 0.7), distance: 2, key: `roam-slide-${tid}` });
    }
    return true;
  }

  // 单独折纸收合某一格 (Tile 1..8 先折叠平贴纸面，再滑回相邻母纸底下隐藏)
  function foldTileInRoam(tid, { recordFlap = null } = {}) {
    const tile = allTiles[tid];
    if (!tile || tid === 0 || tile.roamState === 'hidden' || tile.roamState === 'folding') return false;
    tile.roamState = 'folding';
    tile.roamPopped = false;
    const maxDelay = 0.18;
    tile.hinges.forEach((h, idx) => {
      h.set(0, (1 - clamp(h.popDelay / 0.34, 0, 1)) * maxDelay);
      if (idx === 0 && recordFlap) {
        recordFlap({ size: 0.6, up: false, pan: clamp(tile.def.gx * 0.45, -0.7, 0.7), distance: 2, key: `roam-fold-${tid}` });
      }
    });
    return true;
  }

  // 重置为仅中心花果山单格展开，供玩家亲自漫游触发八方滑出
  function resetRoamToCenter({ recordFlap = null } = {}) {
    for (const tile of allTiles) {
      tile.roamJoyTimer = 0;
      if (tile.id === 0) {
        tile.roamState = 'open';
        tile.roamSlideU = 1;
        tile.tileGroup.visible = true;
        tile.tileGroup.position.set(0, TILE_TOP_Y, 0);
        tile.skirtMesh.scale.y = 1;
        tile.roamPopped = true;
        tile.hinges.forEach((h) => h.set(1, h.popDelay * 0.7));
      } else {
        const parent = WORLD_DEFS[tile.def.parent];
        tile.roamState = 'hidden';
        tile.roamSlideU = 0;
        tile.roamFromCx = parent.cx;
        tile.roamFromCz = parent.cz;
        tile.roamPopped = false;
        tile.tileGroup.visible = false;
        tile.tileGroup.position.set(parent.cx, SLIDE_TOP_Y, parent.cz);
        tile.skirtMesh.scale.y = 0.01;
        for (const h of tile.hinges) h.reset(0);
      }
    }
    if (recordFlap) recordFlap({ size: 0.65, up: true, pan: 0, distance: 1, key: 'roam-center' });
  }

  function triggerSpiritJoy(tid, duration = 1.75) {
    if (allTiles[tid]) allTiles[tid].roamJoyTimer = duration;
  }

  function updateRoam(dt, clockTime, recordFlap) {
    const SLIDE_DUR = 0.56;
    for (const tile of allTiles) {
      const d = tile.def;
      if (tile.roamState === 'sliding') {
        tile.roamSlideU = clamp(tile.roamSlideU + dt / SLIDE_DUR, 0, 1);
        const slideEase = 1 - (1 - tile.roamSlideU) ** 3;
        const curX = lerp(tile.roamFromCx, d.cx, slideEase);
        const curZ = lerp(tile.roamFromCz, d.cz, slideEase);
        const latch = smoothstep(0.86, 1.0, slideEase);
        tile.tileGroup.position.set(curX, lerp(SLIDE_TOP_Y, TILE_TOP_Y, latch), curZ);
        tile.skirtMesh.scale.y = Math.max(0.01, latch);
        // 滑出到位前 0.05s 即提前干脆弹立！
        if (!tile.roamPopped && tile.roamSlideU >= 0.88) {
          tile.roamPopped = true;
          tile.hinges.forEach((h, idx) => {
            h.set(1, h.popDelay);
            if (idx === 0 && recordFlap) {
              recordFlap({ size: 0.72, up: true, pan: clamp(d.gx * 0.45, -0.7, 0.7), distance: 2, key: `roam-pop-${tile.id}` });
            }
          });
        }
        if (tile.roamSlideU >= 1) {
          tile.roamState = 'open';
          tile.tileGroup.position.set(d.cx, TILE_TOP_Y, d.cz);
          tile.skirtMesh.scale.y = 1;
        }
      } else if (tile.roamState === 'folding') {
        // 等所有立卡折叠贴平 (p < 0.05) 后滑回母纸底部隐藏
        let maxP = 0;
        for (const h of tile.hinges) if (h.p > maxP) maxP = h.p;
        if (maxP < 0.06) {
          tile.roamSlideU = clamp(tile.roamSlideU - dt / 0.44, 0, 1);
          const slideEase = tile.roamSlideU * tile.roamSlideU * (3 - 2 * tile.roamSlideU);
          const latch = smoothstep(0.86, 1.0, slideEase);
          tile.tileGroup.position.set(
            lerp(tile.roamFromCx, d.cx, slideEase),
            lerp(SLIDE_TOP_Y, TILE_TOP_Y, latch),
            lerp(tile.roamFromCz, d.cz, slideEase),
          );
          tile.skirtMesh.scale.y = Math.max(0.01, latch);
          if (tile.roamSlideU <= 0.001) {
            tile.roamState = 'hidden';
            tile.tileGroup.visible = false;
          }
        }
      }

      if (tile.tileGroup.visible) {
        for (const h of tile.hinges) {
          h.update(dt);
          if (h.swayAmp > 0 && h.p > 0.92) {
            h.sway = Math.sin(clockTime * 1.6 + h.lx * 0.35 + tile.id) * 0.024 * h.swayAmp;
          } else {
            h.sway = 0;
          }
        }
      }

      if (tile.roamJoyTimer > 0) {
        tile.roamJoyTimer = Math.max(0, tile.roamJoyTimer - dt);
        const u = 1 - tile.roamJoyTimer / 1.75;
        const w = Math.sin(clamp(u, 0, 1) * Math.PI);
        tile.spiritCard.rotation.z = Math.sin(u * 19.0) * 0.16 * w;
        tile.spiritCard.position.y = Math.abs(Math.sin(u * 14.5)) * 0.28 * w;
      } else {
        tile.spiritCard.rotation.z = 0;
        tile.spiritCard.position.y = 0;
      }
    }
  }

  reset();
  return {
    allTiles,
    reset,
    update,
    syncRoamFromCurrentScene,
    unlockTileInRoam,
    foldTileInRoam,
    resetRoamToCenter,
    triggerSpiritJoy,
    updateRoam,
  };
}

// -----------------------------------------------------------------------------------------------------------
// 九大世界宣纸底图绘制 (每个世界独特的山水肌理、水系、广场与步道，边缘柔和融入统一暖宣纸影调)
// -----------------------------------------------------------------------------------------------------------
function paintWorldGround(tid, { g, W, H, ppu, X, Z, rnd, washes, torn, disc }) {
  switch (tid) {
    case 0: // 花果山水帘洞：仙山翠色水彩晕染 + 碧玉水帘潭 + 桃林石径
      washes([PAL.jade, PAL.xuanWarm, '#c8d6b4'], 46);
      torn(disc(0, -2.6, 5.8, 3.2), '#e8dec6');
      torn(disc(0, -2.6, 5.1, 2.6), PAL.seaTeal);
      torn(disc(0, +2.6, 8.5, 2.4), '#f3e6cc');
      break;
    case 1: // 东海龙宫：石青碧海漩涡纹 + 金鳞琉璃广场
      washes([PAL.seaTeal, PAL.azurite, '#9ec0c4'], 52);
      torn(disc(-0.5, -1.0, 9.8, 8.6), '#5c939c');
      torn(disc(-0.4, +2.0, 6.6, 4.4), '#efe2c4'); // 龙宫白玉丹墀
      g.strokeStyle = 'rgba(250, 242, 224, 0.55)';
      g.lineWidth = 0.09 * ppu;
      for (let r = 2.5; r <= 9.5; r += 1.8) {
        g.beginPath(); g.arc(X(0), Z(-1), r * ppu, 0.2, Math.PI * 1.8); g.stroke();
      }
      break;
    case 2: // 南天门：鎏金祥云霞光 + 汉白玉天街御道
      washes(['#f2d89c', '#f5e8cc', '#e8c488'], 48);
      torn([[-4.2, -10.5], [4.2, -10.5], [5.4, 10.2], [-5.4, 10.2]], PAL.whiteJade);
      torn(disc(0, 2.0, 6.8, 3.8), '#faf2e0');
      break;
    case 3: // 五行山：赭石苍苔岩层 + 金色佛印裂隙纹
      washes(['#cfb088', '#b89e76', '#a8b48c'], 48);
      torn(disc(0, -3.5, 8.8, 4.5), '#bfa07a');
      torn([[-10.5, 0.6], [10.5, 0.4], [10.5, 4.6], [-10.5, 4.4]], '#eadcc0');
      break;
    case 4: // 高老庄：金色油菜花田 + 青砖四合院晒场
      washes(['#e2cf98', '#cbd29c', PAL.xuanWarm], 46);
      torn([[-9.8, -8.5], [4.5, -8.5], [4.5, -0.5], [-9.8, -0.5]], '#e5decb');
      torn([[2.2, 3.2], [10.2, 3.2], [10.2, 9.8], [2.2, 9.8]], '#e4bc58'); // 金黄花田
      break;
    case 5: // 流沙河：横贯墨青流沙大河 + 苍黄芦苇沙洲
      washes(['#d8c6a0', '#b4c2b8', PAL.xuanWarm], 44);
      torn([[-10.8, -5.6], [10.8, -2.4], [10.8, 3.8], [-10.8, 0.8]], '#376c75');
      g.strokeStyle = 'rgba(246, 238, 218, 0.6)';
      g.lineWidth = 0.1 * ppu;
      for (let i = 0; i < 28; i++) {
        const lx = -9.5 + (i % 7) * 3.1, lz = -3.6 + Math.floor(i / 7) * 1.4 + lx * 0.14;
        g.beginPath(); g.moveTo(X(lx), Z(lz)); g.lineTo(X(lx + 1.4), Z(lz + 0.22)); g.stroke();
      }
      break;
    case 6: // 火焰山：赤红丹霞炙土 + 鎏金熔岩火脉
      washes(['#d97854', '#e4a46c', '#c85a3c'], 52);
      torn(disc(0.5, -3.5, 9.2, 4.8), '#c95c3e');
      torn([[-6.5, -7.5], [-1.5, -2.0], [4.5, 6.8], [1.8, 8.2], [-4.2, -1.2]], '#f2b042'); // 金色火脉
      break;
    case 7: // 盘丝洞：黛紫幽兰月华庭 + 濯垢碧泉汤池
      washes(['#c8b6ce', '#dcd0df', '#b8c8c0'], 46);
      torn(disc(3.6, -2.2, 4.4, 3.0), '#629a96'); // 濯垢泉
      torn(disc(-1.0, 2.6, 7.6, 3.2), '#efe6dc');
      break;
    default: // 8 大雷音寺：帝王泥金莲花坛城 + 宝相金砖丹墀
      washes(['#f0cf82', '#f7e6ba', '#e8b668'], 52);
      torn(disc(0.8, 0.5, 9.4, 8.4), '#f5e4bc');
      g.strokeStyle = 'rgba(201, 71, 50, 0.34)';
      g.lineWidth = 0.12 * ppu;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        g.beginPath();
        g.ellipse(X(0.4 + Math.cos(a) * 4.2), Z(1.2 + Math.sin(a) * 4.2), 1.8 * ppu, 0.9 * ppu, a, 0, Math.PI * 2);
        g.stroke();
      }
      break;
  }
}

// -----------------------------------------------------------------------------------------------------------
// 九大西游微缩世界高密度立体纸艺场景布置 (每格 ~26-34 座立体结构 / ~55-75 张立卡，总计 >550 张立卡！)
// -----------------------------------------------------------------------------------------------------------
function populateWorld(tid, { rng, paper, addPiece, glowing }) {
  // 辅助：在世界四周空白区补齐高密度群落簇 (仙树、奇石、祥云、花丛)，确保画面饱满丰富
  const scatterRing = (spots, builders) => {
    spots.forEach(([lx, lz, sc = 1], idx) => {
      builders[idx % builders.length](lx, lz, sc);
    });
  };

  const RING_SPOTS = [
    [-9.2, -8.4, 1.06], [+9.0, -8.2, 1.04], [-9.4, -3.2, 0.96], [+9.2, -2.8, 0.96],
    [-9.0, +7.2, 1.02], [+8.8, +7.4, 1.04], [-5.2, +8.8, 0.94], [+5.4, +8.6, 0.94],
    [-5.2, -8.8, 1.08], [+5.0, -8.8, 1.06], [-9.4, +2.6, 0.90], [+9.4, +4.8, 0.92],
    [-6.6, -5.6, 0.92], [+6.8, -5.4, 0.94], [-6.8, +5.8, 0.90], [+6.8, +6.2, 0.90],
    [-2.2, -9.0, 1.02], [+2.4, -9.0, 1.00], [-2.0, +8.8, 0.88], [+2.2, +8.8, 0.88],
    [-7.6, -0.4, 0.88], [+7.6, +1.4, 0.88], [-4.0, +6.8, 0.86], [+4.2, +6.8, 0.86],
  ];

  if (tid === 0) {
    // ================= 0. 花果山水帘洞 =================
    // 水帘洞主峰飞瀑拱门 (带真实拱洞与银白水帘条层叠)
    const cavePts = archGateOutline(8.6, 5.4, 3.2, 3.5, 0.4, 2.2);
    addPiece({
      pts: cavePts, lx: -0.4, lz: -3.6, yaw: 0.04, forcePlace: true,
      paint: (P) => {
        paintMountainCrag({ base: PAL.malachite, crest: '#f5eed8', moss: PAL.ochre })(P);
        // 银白飞瀑水帘条垂挂洞口两侧与上方
        P.layer((g) => {
          for (let i = -5; i <= 5; i++) {
            const x = i * 0.34, h = Math.abs(i) < 3 ? 1.8 : 4.2;
            g.fillRect(x - 0.09, P.box.y1 - 2.2 - h, 0.18, h);
          }
        }, '#e8f3f1', { lip: 0.9 });
        // 朱砂洞额匾牌
        P.layer(P2.shape.roundedRect(2.6, 0.78, 0.12).map(([x, y]) => [x, 4.15 + y]), PAL.cinnabar, { lip: 0.8 });
        P.layer(P2.shape.roundedRect(2.2, 0.46, 0.08).map(([x, y]) => [x, 4.31 + y]), PAL.goldPale, { lip: 0.6 });
      },
    });
    // 后景层叠翠峰帆片 (东侧留出 x > 6.8 北上五行山关口，兼顾饱满山势与四向漫游畅通)
    for (const [dx, dz, w, h, col] of [[-4.8, -7.2, 7.2, 7.6, '#43735a'], [+3.4, -7.4, 6.2, 7.2, '#4e7e63'], [-0.3, -8.4, 8.2, 8.2, '#3a6650']]) {
      addPiece({ pts: cragPeakOutline(rng, w, h, 0.1, 2), paint: paintMountainCrag({ base: col, moss: PAL.jade }), lx: dx, lz: dz, forcePlace: true });
    }
    // 仙桃树十字插片 + 奇石仙草群落
    const peachPts = treeCrownOutline(rng, 4.4, 6.2, 7);
    const peachPaint = paintOrientalTree({ crown: PAL.malachite, leafAcc1: '#86b478', leafAcc2: '#f5b09c', fruit: '#e24a3b' });
    const rockPts = cloudSailOutline(rng, 3.4, 2.1, 5);
    const rockPaint = paintMountainCrag({ base: PAL.ochre, moss: PAL.malachite });
    scatterRing(RING_SPOTS, [
      (x, z, s) => addPiece({ pts: peachPts, paint: peachPaint, lx: x, lz: z, scale: s * 0.92, cross: true, sway: 0.75 }),
      (x, z, s) => addPiece({ pts: rockPts, paint: rockPaint, lx: x, lz: z, scale: s }),
      (x, z, s) => addPiece({ pts: cloudSailOutline(rng, 3.8, 1.9, 6), paint: paintCloudOrBush({ base: PAL.jade, inner: '#b8d49e', dots: '#e85b48' }), lx: x, lz: z, scale: s, sway: 0.5 }),
    ]);

  } else if (tid === 1) {
    // ================= 1. 东海龙宫 =================
    // 水晶龙宫重檐琉璃大殿 (boxFold 折叠立体宫殿 + 发光明珠窗)
    const palace = boxFold({
      w: 6.4, d: 3.8, wallH: 3.4, roofH: 2.1, overhang: 0.34, paper, seed: 1101,
      paints: {
        front: paintChineseWall({ wall: PAL.azurite, trim: PAL.gold, plinth: PAL.whiteJade }),
        gable: paintChineseWall({ wall: P2.shade(PAL.azurite, -0.08), trim: PAL.gold, lantern: false }),
        roof: paintChineseRoof({ tile: PAL.seaTeal, ridge: PAL.goldPale, rows: 5 }),
      },
    });
    // 屋脊金色双龙戏珠宝顶
    const crestPts = P2.fromDrawing((g) => {
      D.rect(g, -1.8, 0, 3.6, 0.24, 0.06);
      D.ell(g, 0, 0.44, 0.28, 0.28);
      D.poly(g, [[-1.9, 0], [-2.4, 0.65], [-1.4, 0.32]]);
      D.poly(g, [[+1.9, 0], [+2.4, 0.65], [+1.4, 0.32]]);
    }, { w: 5.0, h: 0.85, name: 'dragon-ridge' });
    palace.userData.ridge.add(makeCard(crestPts, { paper, thickness: 0.05, pxPerUnit: 48, seed: 1109, back: 'mirror', paint: (P) => { P.fill(PAL.goldPale); P.felt(0.5); } }));
    addPiece({ node: palace, lx: -3.2, lz: -3.6, yaw: 0.24, height: 5.8, halfW: 3.6, extraDepth: 2.6, forcePlace: true, glow: true, name: 'dragon-palace' });

    // 定海神针金光宝柱 (八角棱柱 prismFold + 发光金箍符印)
    const pillar = prismFold(P2.shape.ngon(8, 0.92), {
      h: 6.4, roof: 'pyramid', roofH: 0.9, center: true, paper, seed: 1120,
      paints: {
        wall: (P) => {
          P.gradient('#f2ba49', '#b8761e', 0.3); P.felt(0.6);
          P.layer(P2.shape.rect(P.box.w + 0.1, P.box.h * 0.36).map(([x, y]) => [x + P.box.w / 2, P.box.h * 0.32 + y]), PAL.cinnabar, { lip: 0.7 });
          P.glow((g) => { g.fillStyle = '#fff'; g.fillRect(P.box.w * 0.2, P.box.h * 0.15, P.box.w * 0.6, P.box.h * 0.7); });
        },
        roof: (P) => { P.fill(PAL.goldPale); },
      },
    });
    addPiece({ node: pillar, lx: +6.8, lz: -2.4, yaw: 0.2, height: 7.2, halfW: 1.8, extraDepth: 1.2, forcePlace: true, glow: true, name: 'jingu-pillar' });

    // 珊瑚神树十字插片、碧海海扇、夜明珠贝壳群落
    const coralPts = treeCrownOutline(rng, 3.8, 5.4, 8, 0.20);
    const coralPaintRed = paintOrientalTree({ crown: PAL.cinnabar, trunk: '#8f2d22', leafAcc1: '#f27d5c', leafAcc2: PAL.goldPale, fruit: '#fff6dc' });
    const coralPaintGold = paintOrientalTree({ crown: PAL.gold, trunk: '#9c6820', leafAcc1: PAL.goldPale, leafAcc2: '#e8744c' });
    const wavePts = P2.shape.waves(rng, { w: 4.2, h: 1.8, crests: 4 });
    const wavePaint = paintCloudOrBush({ base: PAL.seaTeal, inner: '#9ed0d4', dots: '#faf2dc' });
    scatterRing(RING_SPOTS, [
      (x, z, s) => addPiece({ pts: coralPts, paint: coralPaintRed, lx: x, lz: z, scale: s * 0.9, cross: true, sway: 0.65 }),
      (x, z, s) => addPiece({ pts: coralPts, paint: coralPaintGold, lx: x, lz: z, scale: s * 0.85, cross: true, sway: 0.65 }),
      (x, z, s) => addPiece({ pts: wavePts, paint: wavePaint, lx: x, lz: z, scale: s, sway: 0.4 }),
    ]);

  } else if (tid === 2) {
    // ================= 2. 南天门 =================
    // 南天门汉白玉双阙重檐天门 (中央大拱门 + 左右双阙台 prismFold)
    const gatePts = archGateOutline(8.2, 5.2, 3.0, 3.4, 0.7, 1.9);
    addPiece({
      pts: gatePts, lx: -0.4, lz: -4.2, yaw: -0.06, forcePlace: true, glow: true,
      paint: (P) => {
        paintChineseWall({ wall: PAL.whiteJade, trim: PAL.gold, plinth: '#e5d8be', lantern: true })(P);
        paintChineseRoof({ tile: PAL.gold, ridge: PAL.cinnabar, rows: 4 })({
          ...P, box: { ...P.box, y0: 5.1, h: 2.0 },
        });
        P.layer(P2.shape.roundedRect(2.4, 0.74, 0.1).map(([x, y]) => [x, 4.45 + y]), PAL.cinnabar, { lip: 0.8 });
      },
    });
    for (const sx of [-5.6, +5.0]) {
      const tower = prismFold(P2.shape.rect(2.4, 2.2), {
        h: 4.6, roof: 'pyramid', roofH: 1.5, center: true, paper, seed: 1210 + sx,
        paints: {
          wall: paintChineseWall({ wall: PAL.whiteJade, trim: PAL.cinnabar, lantern: false }),
          roof: paintChineseRoof({ tile: PAL.gold, ridge: PAL.goldPale, rows: 3 }),
        },
      });
      addPiece({ node: tower, lx: sx, lz: -4.0, yaw: 0.12, height: 6.0, halfW: 2.0, extraDepth: 1.5, forcePlace: true, glow: true });
    }
    // 层叠鎏金祥云帆 + 蟠桃仙树 + 盘龙白玉华表柱
    const cloudSail = cloudSailOutline(rng, 4.6, 2.5, 6);
    const cloudPaint = paintCloudOrBush({ base: '#f7ebd2', inner: '#fff8ea', dots: PAL.gold });
    const blossomPts = treeCrownOutline(rng, 4.0, 5.6, 7);
    const blossomPaint = paintOrientalTree({ crown: '#e6988c', trunk: '#8a5a3c', leafAcc1: '#fbd5c8', leafAcc2: PAL.goldPale, fruit: PAL.cinnabar });
    scatterRing(RING_SPOTS, [
      (x, z, s) => addPiece({ pts: cloudSail, paint: cloudPaint, lx: x, lz: z, scale: s }),
      (x, z, s) => addPiece({ pts: blossomPts, paint: blossomPaint, lx: x, lz: z, scale: s * 0.9, cross: true, sway: 0.6 }),
    ]);

  } else if (tid === 3) {
    // ================= 3. 五行山 =================
    // 五指巨峰叠嶂 (5 指巍峨纸峰 + 发光六字真言金帖符印！)
    const fiveFingerPts = cragPeakOutline(rng, 9.4, 7.8, 0.0, 5);
    addPiece({
      pts: fiveFingerPts, lx: 0.0, lz: -3.6, yaw: 0.02, forcePlace: true, glow: true,
      paint: (P) => {
        paintMountainCrag({ base: PAL.ochre, crest: '#f5e4c4', moss: PAL.moss })(P);
        // 峰顶垂挂发光金字压山符帖
        P.layer(P2.shape.roundedRect(1.5, 3.0, 0.12).map(([x, y]) => [x, 3.3 + y]), PAL.gold, { lip: 0.9 });
        P.layer(P2.shape.roundedRect(1.12, 2.6, 0.08).map(([x, y]) => [x, 3.5 + y]), PAL.cinnabar, { lip: 0.7 });
        P.glow((g) => { g.fillStyle = '#fff'; g.fillRect(-0.50, 3.55, 1.00, 2.5); });
      },
    });
    // 前后错落护卫山岩层叠帆
    for (const [dx, dz, w, h] of [[-4.8, -5.8, 5.6, 5.8], [+4.9, -5.6, 5.6, 5.5], [-3.2, -1.8, 4.2, 3.2], [+4.2, -1.6, 4.0, 3.0]]) {
      addPiece({ pts: cragPeakOutline(rng, w, h, 0.18, 2), paint: paintMountainCrag({ base: PAL.sienna, moss: PAL.moss }), lx: dx, lz: dz, forcePlace: true });
    }
    // 苍劲迎客古松 + 折角奇岩
    const pinePts = pineTierOutline(rng, 3.8, 5.8, 4);
    const pinePaint = paintTieredPine({ leaf: PAL.moss, trunk: '#5c3820', cap: '#dce0b8' });
    const cragSmall = cragPeakOutline(rng, 3.4, 2.8, 0.2, 1);
    scatterRing(RING_SPOTS, [
      (x, z, s) => addPiece({ pts: pinePts, paint: pinePaint, lx: x, lz: z, scale: s * 0.92, cross: true, sway: 0.55 }),
      (x, z, s) => addPiece({ pts: cragSmall, paint: paintMountainCrag({ base: PAL.ochre, moss: PAL.moss }), lx: x, lz: z, scale: s, cross: 'V' }),
    ]);

  } else if (tid === 4) {
    // ================= 4. 高老庄 =================
    // 青瓦粉墙庄院主宅 + 东厢房 (boxFold 传统四合民居 + 喜庆红灯笼发光窗)
    const manor = boxFold({
      w: 5.8, d: 3.4, wallH: 3.0, roofH: 1.8, overhang: 0.28, paper, seed: 1401,
      paints: {
        front: paintChineseWall({ wall: PAL.whiteJade, trim: '#6d4428', plinth: '#9a968e', lantern: true }),
        gable: paintChineseWall({ wall: '#ebe2cf', trim: '#6d4428', lantern: false }),
        roof: paintChineseRoof({ tile: PAL.tileGrey, ridge: '#d8d2c5', rows: 5 }),
      },
    });
    addPiece({ node: manor, lx: -2.4, lz: -3.6, yaw: 0.28, height: 5.0, halfW: 3.3, extraDepth: 2.3, forcePlace: true, glow: true, name: 'gao-manor' });

    const wingHouse = boxFold({
      w: 3.8, d: 2.6, wallH: 2.4, roofH: 1.3, overhang: 0.22, paper, seed: 1415,
      paints: {
        front: paintChineseWall({ wall: PAL.whiteJade, trim: PAL.cinnabar, plinth: '#9a968e', lantern: true }),
        gable: paintChineseWall({ wall: '#ebe2cf', trim: '#6d4428', lantern: false }),
        roof: paintChineseRoof({ tile: PAL.tileGrey, ridge: '#d8d2c5', rows: 4 }),
      },
    });
    addPiece({ node: wingHouse, lx: +4.6, lz: -3.8, yaw: -0.32, height: 4.0, halfW: 2.3, extraDepth: 1.8, forcePlace: true, glow: true });

    // 春桃繁花树、金色草垛、田园篱笆与花丛
    const peachTree = treeCrownOutline(rng, 4.0, 5.5, 7);
    const peachPaint = paintOrientalTree({ crown: '#df7e78', trunk: '#6b4226', leafAcc1: '#f9c8c0', leafAcc2: '#82a868', fruit: PAL.cinnabar });
    const hayPts = cloudSailOutline(rng, 3.0, 2.3, 3);
    const hayPaint = paintCloudOrBush({ base: '#dca844', inner: '#f0ca6e' });
    scatterRing(RING_SPOTS, [
      (x, z, s) => addPiece({ pts: peachTree, paint: peachPaint, lx: x, lz: z, scale: s * 0.9, cross: true, sway: 0.7 }),
      (x, z, s) => addPiece({ pts: hayPts, paint: hayPaint, lx: x, lz: z, scale: s }),
      (x, z, s) => addPiece({ pts: cloudSailOutline(rng, 3.6, 1.7, 6), paint: paintCloudOrBush({ base: PAL.moss, inner: '#e8c44e', dots: '#faf2dc' }), lx: x, lz: z, scale: s, sway: 0.55 }),
    ]);

  } else if (tid === 5) {
    // ================= 5. 流沙河 =================
    // 流沙古渡口镂空木栈浮桥 (platform 平行折叠架空栈桥，完全遵循 mechanisms.md 开放式建地法则！)
    const pierPosts = P2.fromDrawing((g) => {
      D.rect(g, -2.6, 1.05, 5.2, 0.38);
      for (const px of [-2.3, -0.8, 0.8, 2.3]) D.rect(g, px - 0.22, 0, 0.44, 1.42);
    }, { w: 5.4, h: 1.45, name: 'pier-posts' });
    const ferryPier = platform({
      w: 5.2, d: 3.2, h: 1.42, paper, seed: 1501, facePts: pierPosts,
      paints: {
        face: (P) => { P.fill('#8a5430'); P.felt(0.9); },
        deck: (P) => { P.gradient('#b87c48', '#966034', 0.2); P.marks('stripe', { color: '#5c361a', alpha: 0.45, size: 0.08, angle: 0 }); P.felt(0.8); },
        support: (P) => { P.fill('#734424'); },
      },
    });
    addPiece({ node: ferryPier, lx: +4.4, lz: -2.2, yaw: -0.22, height: 3.2, halfW: 2.8, extraDepth: 2.2, level: true, forcePlace: true, name: 'liusha-pier' });

    // 流沙河古碑亭 (六角攒尖亭 prismFold)
    const stelePavilion = prismFold(P2.shape.ngon(6, 1.65), {
      h: 3.2, roof: 'pyramid', roofH: 1.6, center: true, paper, seed: 1515,
      paints: {
        wall: paintChineseWall({ wall: '#825234', trim: PAL.cinnabar, plinth: '#b5a68e', lantern: true }),
        roof: paintChineseRoof({ tile: PAL.seaTeal, ridge: PAL.goldPale, rows: 4 }),
      },
    });
    addPiece({ node: stelePavilion, lx: -6.2, lz: -4.2, yaw: 0.18, height: 5.0, halfW: 2.0, extraDepth: 1.6, forcePlace: true, glow: true });

    // 苍茫芦苇荡扇对 (fanCard)、寒江怪石与卷浪低翻片
    const reedPts = P2.shape.mound(rng, { w: 3.4, h: 3.6, lobes: 7, depth: 0.36 });
    const reedPaint = paintCloudOrBush({ base: '#9ca868', inner: '#e8d8a6' });
    const wavePts = P2.shape.waves(rng, { w: 4.4, h: 1.7, crests: 4 });
    const wavePaint = paintCloudOrBush({ base: '#346872', inner: '#9ac6ca', dots: '#f7f0de' });
    scatterRing(RING_SPOTS, [
      (x, z, s) => addPiece({ node: fanCard(reedPts, { paper, paint: reedPaint, seed: Math.round((x + 20) * 17), thickness: 0.055, pxPerUnit: 40 }), lx: x, lz: z, scale: s * 0.92, height: 3.8, halfW: 1.9, allowForwardFold: false, sway: 0.9 }),
      (x, z, s) => addPiece({ pts: wavePts, paint: wavePaint, lx: x, lz: z, scale: s }),
      (x, z, s) => addPiece({ pts: cragPeakOutline(rng, 3.2, 2.6, -0.15, 1), paint: paintMountainCrag({ base: '#536266', crest: '#d8d2c2' }), lx: x, lz: z, scale: s }),
    ]);

  } else if (tid === 6) {
    // ================= 6. 火焰山 (留出 x ∈ [-4.8, +0.6] 赤焰峡谷御道，确保大圣由北入东出 100% 零穿模！) =================
    // 峡谷两侧巍峨丹霞赤焰主峰群 + 翠玉芭蕉神扇图腾圣台
    for (const [dx, dz, w, h, col] of [[+5.2, -4.6, 7.6, 7.8, PAL.cinnabar], [-7.6, -4.2, 5.2, 6.6, PAL.vermilion], [+6.0, -7.6, 6.4, 6.4, '#b53522'], [-7.4, -7.8, 5.4, 5.8, PAL.cinnabar]]) {
      addPiece({
        pts: cragPeakOutline(rng, w, h, 0.14, 3), lx: dx, lz: dz, forcePlace: true, glow: true,
        paint: (P) => {
          paintMountainCrag({ base: col, crest: PAL.goldPale, accent: PAL.gold })(P);
          P.glow((g) => { g.fillStyle = '#fff'; g.fillRect(-w * 0.18, h * 0.25, w * 0.36, h * 0.35); });
        },
      });
    }
    // 翠玉芭蕉神扇立体雕牌 (立于峡谷西侧高台 x = -6.4, z = +1.8，与大圣路径保持 >3.2 单位净空)
    const fanPts = treeCrownOutline(rng, 3.6, 5.2, 5, 0.18);
    addPiece({
      pts: fanPts, lx: -6.4, lz: +1.8, yaw: 0.26, forcePlace: true, sway: 0.45,
      paint: paintOrientalTree({ crown: PAL.malachite, trunk: PAL.gold, leafAcc1: '#86c49a', leafAcc2: PAL.goldPale }),
    });
    // 跃动三昧真火十字插片 (带发光内焰 P.glow) + 熔岩赤石
    const fPts = flameOutline(rng, 2.8, 4.4);
    const fPaint = (P) => {
      const { box } = P;
      P.gradient(PAL.vermilion, PAL.cinnabar, 0.5); P.felt(0.6);
      P.layer(flameOutline(P.r, box.w * 0.62, box.h * 0.68), PAL.gold, { lip: 0.8 });
      P.layer(flameOutline(P.r, box.w * 0.34, box.h * 0.42), '#fff4c2', { lip: 0.7 });
      P.glow((g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, box.h * 0.36, box.w * 0.25, box.h * 0.28, 0, 0, Math.PI * 2); g.fill(); });
    };
    scatterRing(RING_SPOTS, [
      (x, z, s) => addPiece({ pts: fPts, paint: fPaint, lx: x, lz: z, scale: s * 0.92, cross: true, sway: 0.85, glow: true }),
      (x, z, s) => addPiece({ pts: cragPeakOutline(rng, 3.4, 2.8, 0.2, 2), paint: paintMountainCrag({ base: '#9e3824', crest: PAL.gold }), lx: x, lz: z, scale: s }),
    ]);

  } else if (tid === 7) {
    // ================= 7. 盘丝洞 =================
    // 幽紫太湖奇石盘丝洞门 + 银丝八角花窗 + 飞檐四角幽兰古亭
    const grottoPts = archGateOutline(7.6, 4.8, 2.8, 3.1, 0.3, 1.8);
    addPiece({
      pts: grottoPts, lx: -2.2, lz: -4.0, yaw: 0.14, forcePlace: true, glow: true,
      paint: (P) => {
        paintMountainCrag({ base: PAL.plum, crest: '#ede4f0', moss: PAL.lavender })(P);
        // 银丝几何蛛网纹装饰 (粗润纸艺银线，绝非细丝)
        P.draw((g) => {
          g.strokeStyle = 'rgba(250, 244, 236, 0.78)';
          g.lineWidth = 0.11;
          for (const r of [0.8, 1.4, 2.0]) { g.beginPath(); g.arc(2.1, 4.1, r, 0, Math.PI * 2); g.stroke(); }
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            g.beginPath(); g.moveTo(2.1, 4.1); g.lineTo(2.1 + Math.cos(a) * 2.1, 4.1 + Math.sin(a) * 2.1); g.stroke();
          }
        });
        P.glow((g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(-2.2, 3.6, 0.45, 0, Math.PI * 2); g.fill(); });
      },
    });

    const pavilion = prismFold(P2.shape.ngon(6, 1.85), {
      h: 3.3, roof: 'pyramid', roofH: 1.75, center: true, paper, seed: 1712,
      paints: {
        wall: paintChineseWall({ wall: '#efe6dc', trim: PAL.plum, plinth: '#bfb2c4', lantern: true }),
        roof: paintChineseRoof({ tile: PAL.plum, ridge: PAL.goldPale, rows: 4 }),
      },
    });
    addPiece({ node: pavilion, lx: +4.8, lz: -3.4, yaw: -0.22, height: 5.2, halfW: 2.2, extraDepth: 1.7, forcePlace: true, glow: true });

    // 垂丝紫藤仙树 + 玲珑奇石与幽兰花丛
    const wisteriaPts = treeCrownOutline(rng, 4.2, 5.8, 7);
    const wisteriaPaint = paintOrientalTree({ crown: PAL.plum, trunk: '#523c4a', leafAcc1: '#cbb0d6', leafAcc2: '#f6e8f5', fruit: PAL.goldPale });
    scatterRing(RING_SPOTS, [
      (x, z, s) => addPiece({ pts: wisteriaPts, paint: wisteriaPaint, lx: x, lz: z, scale: s * 0.9, cross: true, sway: 0.75 }),
      (x, z, s) => addPiece({ pts: cloudSailOutline(rng, 3.6, 2.0, 6), paint: paintCloudOrBush({ base: PAL.lavender, inner: '#f2e6f4', dots: PAL.goldPale }), lx: x, lz: z, scale: s, sway: 0.5 }),
    ]);

  } else {
    // ================= 8. 大雷音寺 (九宫终章高潮！) =================
    // 宏伟金顶重檐大雄宝殿 (boxFold + 法轮金脊)
    const grandHall = boxFold({
      w: 7.2, d: 4.0, wallH: 3.7, roofH: 2.3, overhang: 0.38, paper, seed: 1801,
      paints: {
        front: paintChineseWall({ wall: PAL.cinnabar, trim: PAL.goldPale, plinth: PAL.whiteJade, lantern: true }),
        gable: paintChineseWall({ wall: P2.shade(PAL.cinnabar, -0.06), trim: PAL.gold, lantern: false }),
        roof: paintChineseRoof({ tile: PAL.gold, ridge: '#fff2be', rows: 6 }),
      },
    });
    const dharmaWheel = P2.fromDrawing((g) => {
      D.rect(g, -2.0, 0, 4.0, 0.24, 0.06);
      D.ell(g, 0, 0.56, 0.42, 0.42);
      D.poly(g, [[-0.18, 0.92], [0.18, 0.92], [0, 1.28]]);
    }, { w: 4.4, h: 1.35, name: 'dharma-crest' });
    grandHall.userData.ridge.add(makeCard(dharmaWheel, { paper, thickness: 0.055, pxPerUnit: 52, seed: 1809, back: 'mirror', paint: (P) => { P.fill('#fae094'); P.felt(0.5); } }));
    addPiece({ node: grandHall, lx: +0.6, lz: -4.2, yaw: -0.14, height: 6.4, halfW: 4.0, extraDepth: 2.8, forcePlace: true, glow: true, name: 'daleiyin-hall' });

    // 七级琉璃舍利宝塔 (八角棱柱叠顶 prismFold)
    const pagoda = prismFold(P2.shape.ngon(8, 1.55), {
      h: 5.4, roof: 'pyramid', roofH: 2.2, center: true, paper, seed: 1820,
      paints: {
        wall: paintChineseWall({ wall: PAL.whiteJade, trim: PAL.gold, plinth: PAL.cinnabar, lantern: true }),
        roof: paintChineseRoof({ tile: PAL.gold, ridge: PAL.cinnabar, rows: 5 }),
      },
    });
    addPiece({ node: pagoda, lx: -6.4, lz: -3.8, yaw: 0.18, height: 7.5, halfW: 2.0, extraDepth: 1.6, forcePlace: true, glow: true, name: 'pagoda' });

    // 九品盛开金莲宝座 (多层叠雕纸艺浮雕 extrudedLayerStack，立于大雄宝殿丹墀右侧迎接大圣圆满抵达！)
    const lotusPts = P2.fromDrawing((g) => {
      D.rect(g, -1.3, 0, 2.6, 0.45, 0.14);
      for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) {
        D.ell(g, Math.sin(a) * 1.1, 0.92 + Math.cos(a) * 0.25, 0.42, 0.72, -a * 0.5);
      }
    }, { w: 3.2, h: 1.9, name: 'golden-lotus' });
    const lotusStack = extrudedLayerStack(lotusPts, {
      paper, seed: 1835, bevel: 0.01,
      layers: [
        { depth: 0.08, color: '#d88b28', z: -0.12, scale: 1.05 },
        { depth: 0.08, color: '#f0b844', z: 0.0, scale: 0.94 },
        { depth: 0.08, color: '#fae094', z: +0.12, scale: 0.80 },
      ],
    });
    addPiece({ node: lotusStack, lx: +5.4, lz: +0.4, yaw: -0.25, height: 2.2, halfW: 1.8, extraDepth: 0.5, forcePlace: true, name: 'lotus-throne' });

    // 圣洁黄金菩提树 + 佛光祥云群落
    const bodhiPts = treeCrownOutline(rng, 4.3, 6.0, 7);
    const bodhiPaint = paintOrientalTree({ crown: PAL.gold, trunk: '#784c26', leafAcc1: PAL.goldPale, leafAcc2: '#fff6d8', fruit: PAL.cinnabar });
    const goldCloudPts = cloudSailOutline(rng, 4.2, 2.2, 6);
    const goldCloudPaint = paintCloudOrBush({ base: '#f7e6bc', inner: '#fff8e6', dots: PAL.gold });
    scatterRing(RING_SPOTS, [
      (x, z, s) => addPiece({ pts: bodhiPts, paint: bodhiPaint, lx: x, lz: z, scale: s * 0.92, cross: true, sway: 0.6 }),
      (x, z, s) => addPiece({ pts: goldCloudPts, paint: goldCloudPaint, lx: x, lz: z, scale: s }),
    ]);
  }
}
