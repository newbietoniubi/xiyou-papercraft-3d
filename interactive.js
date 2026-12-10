// interactive.js
// 《西游九宫格 · 3D 立体纸艺长卷》双模式交互引擎：
// 1. 🎬 一镜到底展卷模式：40s 视听巡礼播放/暂停、时间轴双向丝滑拖动、九界印章章节直达、随时接管 360° 旋转/缩放/平移镜头
// 2. 🐒 操控大圣漫游模式：WASD/方向键/虚拟摇杆/点击宣纸地面行走 (手绘九段墨迹目标环)、接近边缘自动从母纸底平整滑出新世界并快速弹立、
//    防穿模建筑碰撞滑移、动态鎏金祥云足迹、靠近九大神兽挥棒采仙气盖印、以及可展开的《通关文牒九宫图谱》宣纸折页
import * as THREE from 'three';
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import {
  TILE_HALF, TILE_TOP_Y, STRIDE, TIMELINE, WORLD_DEFS, INTERACTION_SPOTS,
  clamp, lerp, smoothstep,
} from './grid-physics.js';

export const WORLD_LORE = [
  { id: 0, short: '花果山', name: '花果山水帘洞', spirit: '献桃灵猴', seal: '花果洞天印', desc: '仙山飞瀑拱桥，红披风大圣平纸弹立启程之地' },
  { id: 1, short: '龙宫',   name: '东海龙宫',     spirit: '碧海瑞龙', seal: '东海定渊印', desc: '石青漩涡水晶重檐，如意金箍棒金辉熠熠' },
  { id: 2, short: '南天门', name: '南天门',       spirit: '瑶池仙鹤', seal: '南天凌霄印', desc: '汉白玉双阙盘龙柱，鎏金祥云天街御道' },
  { id: 3, short: '五行山', name: '五行山',       spirit: '灵芝瑞鹿', seal: '五行破障印', desc: '赭石苍苔五指奇峰，破石向西踏上征途' },
  { id: 4, short: '高老庄', name: '高老庄',       spirit: '抱福瑞猪', seal: '高庄福慧印', desc: '青瓦四合院春桃灼灼，金色花田烟火人家' },
  { id: 5, short: '流沙河', name: '流沙河',       spirit: '驮碑玄龟', seal: '流沙济渡印', desc: '墨青寒江古碑六角亭，芦苇摇曳木栈浮桥' },
  { id: 6, short: '火焰山', name: '火焰山',       spirit: '丹霞火凤', seal: '翠扇熄焰印', desc: '赤焰丹霞三昧真火，翠玉芭蕉神扇清凉开道' },
  { id: 7, short: '盘丝洞', name: '盘丝洞',       spirit: '幽兰灵蝶', seal: '濯垢明心印', desc: '黛紫太湖奇石花窗，垂丝紫藤濯垢碧泉' },
  { id: 8, short: '大雷音', name: '大雷音寺',     spirit: '金莲白象', seal: '雷音圆满印', desc: '泥金重檐大雄宝殿、七级宝塔与九品金莲台' },
];

// D 宫五声音阶清亮金铃频率表 (与国风配乐同调协和)
const BELL_CHORDS_MIDI = [
  [86, 90], [88, 93], [90, 95], [86, 93], [88, 95],
  [85, 90], [86, 91], [88, 93], [90, 98],
];
const midiToHz = (m) => 440 * (2 ** ((m - 69) / 12));

// -----------------------------------------------------------------------------------------------------------
// 1. 双轨国风配乐 + WebAudio 实时折纸滑出 / 清亮金铃 / 编钟音效合成器
// -----------------------------------------------------------------------------------------------------------
class InteractiveSoundEngine {
  constructor() {
    this.muted = false;
    this.unlocked = false;
    this.ctx = null;

    this.filmAudio = new Audio('./audio/film_soundtrack.m4a');
    this.filmAudio.preload = 'auto';
    this.filmAudio.volume = 0.88;

    this.roamAudio = new Audio('./audio/guofeng_bgm.m4a');
    this.roamAudio.preload = 'auto';
    this.roamAudio.loop = true;
    this.roamAudio.volume = 0.56;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  unlock() {
    this.ensureContext();
    if (this.unlocked) return;
    this.unlocked = true;
    this.onUnlockChange?.(true);
  }

  setMuted(m) {
    this.muted = m;
    this.filmAudio.muted = m;
    this.roamAudio.muted = m;
    if (m) {
      this.filmAudio.pause();
      this.roamAudio.pause();
    }
  }

  syncFilmAudio(filmTime, shouldPlay) {
    if (!this.roamAudio.paused) this.roamAudio.pause();
    if (this.muted || !this.unlocked || !shouldPlay || filmTime >= TIMELINE.duration - 0.08) {
      if (!this.filmAudio.paused) this.filmAudio.pause();
      return;
    }
    if (Math.abs((this.filmAudio.currentTime || 0) - filmTime) > 0.24) {
      try { this.filmAudio.currentTime = clamp(filmTime, 0, 39.9); } catch (_) {}
    }
    if (this.filmAudio.paused) {
      this.filmAudio.play().catch(() => {
        this.unlocked = false;
        this.onUnlockChange?.(false);
      });
    }
  }

  seekFilmAudio(filmTime) {
    try { this.filmAudio.currentTime = clamp(filmTime, 0, 39.9); } catch (_) {}
  }

  syncRoamAudio(active) {
    if (!this.filmAudio.paused) this.filmAudio.pause();
    if (this.muted || !this.unlocked || !active) {
      if (!this.roamAudio.paused) this.roamAudio.pause();
      return;
    }
    if (this.roamAudio.paused) {
      this.roamAudio.play().catch(() => {
        this.unlocked = false;
        this.onUnlockChange?.(false);
      });
    }
  }

  // 宣纸厚卡底层滑出摩擦声 ASMR
  playSlideFriction(pan = 0) {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    if (!ctx) return;
    const dur = 0.52;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const env = Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.75 * (0.75 + 0.25 * Math.sin(u * 26));
      const w = (Math.random() * 2 - 1);
      last = last * 0.68 + w * 0.32;
      data[i] = last * env * 0.24;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, ctx.currentTime);
    bp.frequency.linearRampToValueAtTime(940, ctx.currentTime + dur);
    bp.Q.value = 1.1;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = clamp(pan, -0.8, 0.8);
      src.connect(bp).connect(panner).connect(ctx.destination);
    } else {
      src.connect(bp).connect(ctx.destination);
    }
    src.start();
  }

  // 采集仙气时的清亮五声金铃微响 (双音晶莹泛音琶音)
  playGoldenBell(worldId = 0, pan = 0) {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    if (!ctx) return;
    const pair = BELL_CHORDS_MIDI[worldId % BELL_CHORDS_MIDI.length];
    pair.forEach((midi, idx) => {
      const t0 = ctx.currentTime + idx * 0.085;
      const f0 = midiToHz(midi);
      for (const [mult, amp, decay] of [[1.0, 0.14, 1.25], [2.0, 0.065, 0.9], [3.02, 0.032, 0.65]]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0 * mult, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(amp, t0 + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
        if (ctx.createStereoPanner) {
          const p = ctx.createStereoPanner();
          p.pan.value = clamp(pan + (idx ? 0.08 : -0.08), -0.85, 0.85);
          osc.connect(gain).connect(p).connect(ctx.destination);
        } else {
          osc.connect(gain).connect(ctx.destination);
        }
        osc.start(t0);
        osc.stop(t0 + decay + 0.05);
      }
    });
  }

  // 九印集齐时的悠远编钟礼乐和鸣
  playBianzhongFinale() {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    if (!ctx) return;
    [62, 69, 74, 78, 81].forEach((midi, i) => {
      const t0 = ctx.currentTime + i * 0.11;
      const f0 = midiToHz(midi);
      for (const [mult, amp, dec] of [[1, 0.13, 2.8], [2.76, 0.055, 1.6], [4.72, 0.025, 0.9]]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0 * mult, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(amp, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
        osc.connect(g).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dec + 0.05);
      }
    });
  }
}

// -----------------------------------------------------------------------------------------------------------
// 2. 手绘九段墨迹点击目标环 (严格遵循 paper-ui.md Section 2: 9 段抖动墨线圆环 + 十字准星，平贴宣纸面)
// -----------------------------------------------------------------------------------------------------------
function buildInkTargetRing() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const rnd = P2.rng(309);
  const cx = 128, cy = 128, r = 92;

  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const baseA = (i / 9) * Math.PI * 2 + (rnd() - 0.5) * 0.10;
    const span = ((Math.PI * 2) / 9) * (0.54 + rnd() * 0.12);
    g.beginPath();
    for (let s = 0; s <= 3; s++) {
      const a = baseA + (s / 3) * span;
      const rr = r * (0.97 + rnd() * 0.06);
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (s === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.strokeStyle = 'rgba(74, 46, 27, 0.72)';
    g.lineWidth = r * 0.082 * (0.82 + rnd() * 0.34);
    g.stroke();
  }
  // 朱砂手绘小十字芯
  g.strokeStyle = 'rgba(184, 67, 46, 0.82)';
  g.lineWidth = 6.5;
  g.beginPath(); g.moveTo(cx - 18, cy + 1); g.lineTo(cx + 18, cy - 1); g.stroke();
  g.lineWidth = 5.0;
  g.beginPath(); g.moveTo(cx - 1, cy - 17); g.lineTo(cx + 1, cy + 17); g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = TILE_TOP_Y + 0.035;
  mesh.visible = false;
  return { mesh, mat };
}

// -----------------------------------------------------------------------------------------------------------
// 3. 主交互系统挂载器
// -----------------------------------------------------------------------------------------------------------
export function setupInteractiveExperience({
  H, spiral, schedule, evalCam, worlds, wukong, trailSystem, life, qiBurst,
}) {
  // 生成套印在所有宣纸面板与按钮上的真实桑皮纸纤维底纹 (paper-ui.md Section 6)
  try {
    const fibreCanvas = P2.paperSheet({ size: 320, color: '#efe2c6', seed: 19 });
    document.documentElement.style.setProperty('--paper-tex', `url(${fibreCanvas.toDataURL()})`);
  } catch (_) {}

  const sfx = new InteractiveSoundEngine();
  const origRecordFlap = H.recordFlap;
  const origRecordStep = H.recordStep;
  H.recordFlap = (ev) => { if (!sfx.muted) origRecordFlap(ev); };
  H.recordStep = (ev) => { if (!sfx.muted) origRecordStep(ev); };

  const inkRing = buildInkTargetRing();
  H.scene.add(inkRing.mesh);

  // 调小近裁剪面 (5.0 -> 1.0)，彻底消除拉近特写或低角度旋转时前景高塔/山峰被相机近平面切穿的现象！
  H.camera.near = 1.0;
  H.camera.updateProjectionMatrix();

  // 大圣完整三维立体包络半径 (覆盖双肩披膊 + 斜扛如意金箍棒 1.09 + 飘动双段红披风 + 双雉鸡翎)
  const HERO_R = 1.12;

  // ---- 核心状态 ----
  const state = {
    mode: 'film',         // 'film' | 'roam'
    liveClock: 0,         // 连续环境时钟 (花瓣/微风/呼吸金光永不停滞)
    // 巡礼展卷模式状态
    filmTime: 0,
    filmPlaying: true,
    scrubbing: false,
    filmWukongRisen: false,
    filmBursts: new Array(9).fill(false),
    filmLastStep: 0,
    filmHeading: spiral.sampleAtDist(0).heading,
    // 巡礼模式自由接管镜头偏移 (双击或点“归位视角”平滑归零)
    orbitYawOff: 0,
    orbitPitchOff: 0,
    orbitZoom: 1.0,
    panX: 0,
    panZ: 0,
    wantYawOff: 0,
    wantPitchOff: 0,
    wantZoom: 1.0,
    wantPanX: 0,
    wantPanZ: 0,

    // 自由漫游模式状态
    roamX: -0.8,
    roamZ: 2.6,
    roamVx: 0,
    roamVz: 0,
    roamHeading: Math.PI / 2,
    roamWalked: 0,
    roamGait: 0,
    roamLastFoot: 0,
    roamLastTrailX: -0.8,
    roamLastTrailZ: 2.6,
    roamSaluteTimer: 0,
    roamTarget: null,     // { x, z, spiritId }
    inkAlpha: 0,
    inkFadeOut: false,
    roamOverview: false,  // 一键俯瞰全景开关
    roamCamYaw: 0.34,     // rad (~19.5°)
    roamCamPitch: 33.5,   // deg
    roamCamDist: 23.5,
    wantRoamYaw: 0.34,
    wantRoamPitch: 33.5,
    wantRoamDist: 23.5,
    roamLookX: -0.8,
    roamLookZ: 2.6,

    // 九枚通关文牒收集进度
    collectedSeals: new Set(),
    allNineCelebrated: false,
    currentTileId: 0,
    atlasOpen: false,
  };

  // ---- DOM 绑定 ----
  const uiRoot = document.getElementById('paper-ui');
  if (uiRoot) uiRoot.hidden = false;

  const elModeFilm = document.getElementById('btn-mode-film');
  const elModeRoam = document.getElementById('btn-mode-roam');
  const elBtnAtlas = document.getElementById('btn-atlas');
  const elSealCount = document.getElementById('seal-count');
  const elBtnSound = document.getElementById('btn-sound');
  const elBtnResetCam = document.getElementById('btn-reset-cam');

  const elFilmBar = document.getElementById('film-bar');
  const elRoamBar = document.getElementById('roam-bar');
  const elBtnPlay = document.getElementById('btn-play');
  const elTimeReadout = document.getElementById('time-readout');
  const elScrubber = document.getElementById('timeline-scrubber');
  const elProgressFill = document.getElementById('timeline-fill');
  const elChapterDots = document.getElementById('chapter-dots');

  const elRoamPlace = document.getElementById('roam-place');
  const elBtnSalute = document.getElementById('btn-salute');
  const elBtnResetCenter = document.getElementById('btn-reset-center');
  const elBtnOpenAll = document.getElementById('btn-open-all');
  const elBtnOverview = document.getElementById('btn-overview');

  const elAtlasBackdrop = document.getElementById('atlas-backdrop');
  const elAtlasGrid = document.getElementById('atlas-grid');
  const elBtnCloseAtlas = document.getElementById('btn-close-atlas');
  const elToast = document.getElementById('paper-toast');
  const elHint = document.getElementById('hint');
  const elPad = document.getElementById('touch-pad');
  const elPadKnob = document.getElementById('touch-knob');

  let toastTimer = null;
  function showToast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('show'), 2700);
  }

  let hintDismissed = false;
  function dismissHint() {
    if (hintDismissed || !elHint) return;
    hintDismissed = true;
    elHint.style.opacity = '0';
  }

  function updateSoundButton() {
    if (!elBtnSound) return;
    if (sfx.muted) {
      elBtnSound.textContent = '✕ 静音';
      elBtnSound.classList.remove('needs-unlock');
    } else if (!sfx.unlocked) {
      elBtnSound.textContent = '♪ 开启雅乐';
      elBtnSound.classList.add('needs-unlock');
    } else {
      elBtnSound.textContent = '♪ 国风雅乐';
      elBtnSound.classList.remove('needs-unlock');
    }
  }
  sfx.onUnlockChange = updateSoundButton;
  updateSoundButton();

  function updateSealBadge() {
    if (elSealCount) elSealCount.textContent = `${state.collectedSeals.size}/9`;
    if (state.atlasOpen) renderAtlasCards();
  }

  // ---- 构建时间轴上的 9 界印章跳转锚点 ----
  if (elChapterDots) {
    elChapterDots.innerHTML = '';
    WORLD_LORE.forEach((w) => {
      const tJump = w.id === 0 ? 1.05 : clamp(schedule.tiles[w.id].popStart - 0.15, 0, TIMELINE.duration);
      const pct = (tJump / TIMELINE.duration) * 100;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chapter-dot';
      btn.style.left = `${pct.toFixed(2)}%`;
      btn.title = `${w.name} (${tJump.toFixed(1)}s)`;
      btn.innerHTML = `<span>${w.short}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        sfx.unlock();
        seekFilmTo(tJump, true);
        showToast(`展卷至 · ${w.name}`);
      });
      elChapterDots.appendChild(btn);
    });
  }

  // ---- 宣纸《通关文牒九宫图谱》渲染与交互 (按真实地理 3×3 九宫格排布: 北上南下、西左东右) ----
  // gz = -1 (北行: 高老庄 4, 五行山 3, 南天门 2)
  // gz =  0 (中行: 流沙河 5, 花果山 0, 东海龙宫 1)
  // gz = +1 (南行: 火焰山 6, 盘丝洞 7, 大雷音寺 8)
  const GRID_LAYOUT_ORDER = [4, 3, 2, 5, 0, 1, 6, 7, 8];

  function isTileOpenNow(tid) {
    const t = worlds.allTiles[tid];
    if (!t) return false;
    return state.mode === 'roam'
      ? (t.roamState === 'open' || t.roamState === 'sliding')
      : (t.tileGroup.visible && t.popped);
  }

  function renderAtlasCards() {
    if (!elAtlasGrid) return;
    elAtlasGrid.innerHTML = '';
    for (const tid of GRID_LAYOUT_ORDER) {
      const lore = WORLD_LORE[tid];
      const wDef = WORLD_DEFS[tid];
      const stamped = state.collectedSeals.has(tid);
      const opened = isTileOpenNow(tid);
      const card = document.createElement('div');
      card.className = `atlas-cell ${stamped ? 'stamped' : ''} ${opened ? 'opened' : 'folded'}`;
      card.innerHTML = `
        <div class="atlas-cell-head">
          <span class="atlas-idx">第${['一','二','三','四','五','六','七','八','九'][tid]}界</span>
          <span class="atlas-seal-tag" style="--seal-col:${wDef.sealColor}">${stamped ? `已钤 · ${lore.seal}` : '未钤印'}</span>
        </div>
        <div class="atlas-title">${lore.name}</div>
        <div class="atlas-spirit">守护仙灵：${lore.spirit}</div>
        <div class="atlas-desc">${lore.desc}</div>
        <div class="atlas-actions">
          <button type="button" class="btn-mini primary" data-act="visit" data-tid="${tid}">${state.mode === 'roam' ? '大圣前往' : '跳至本章'}</button>
          ${tid > 0 ? `<button type="button" class="btn-mini" data-act="toggle" data-tid="${tid}">${opened ? '折纸收合' : '滑出弹立'}</button>` : '<span class="atlas-center-note">中心起卷母纸</span>'}
        </div>
      `;
      elAtlasGrid.appendChild(card);
    }
  }

  elAtlasGrid?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    sfx.unlock();
    const act = btn.dataset.act;
    const tid = Number(btn.dataset.tid);
    const lore = WORLD_LORE[tid];
    if (act === 'visit') {
      toggleAtlas(false);
      if (state.mode === 'film') {
        const tJump = tid === 0 ? 1.05 : clamp(schedule.tiles[tid].popStart - 0.1, 0, TIMELINE.duration);
        seekFilmTo(tJump, true);
        resetFilmCameraOffsets();
        showToast(`展卷至 · ${lore.name}`);
      } else {
        ensureTileChainUnlockedInRoam(tid);
        const sp = INTERACTION_SPOTS[tid];
        const wDef = WORLD_DEFS[tid];
        // 瞬移或自动绕障导航至该世界前庭广场
        const rawX = lerp(wDef.cx, sp.spiritX, 0.45);
        const rawZ = wDef.cz + 2.8;
        const [destX, destZ] = snapToNearestFreeSpot(rawX, rawZ, state.roamX, state.roamZ);
        if (Math.hypot(destX - state.roamX, destZ - state.roamZ) > 34) {
          state.roamX = destX;
          state.roamZ = destZ;
          const [sx, sz] = snapToNearestFreeSpot(sp.spiritX, sp.spiritZ + 1.85, destX, destZ);
          setRoamClickTarget(sx, sz, tid);
        } else {
          setRoamClickTarget(destX, destZ, tid);
        }
        state.roamOverview = false;
        updateOverviewBtn();
        showToast(`前往 · ${lore.name}`);
      }
    } else if (act === 'toggle') {
      if (state.mode !== 'roam') switchMode('roam', { silentToast: true });
      const opened = isTileOpenNow(tid);
      if (opened) {
        // 若大圣正站在要收合的方纸上，温柔移回中心花果山以防踩空
        const wDef = WORLD_DEFS[tid];
        if (Math.abs(state.roamX - wDef.cx) <= TILE_HALF && Math.abs(state.roamZ - wDef.cz) <= TILE_HALF) {
          state.roamX = -0.8;
          state.roamZ = 2.6;
          state.roamTarget = null;
        }
        worlds.foldTileInRoam(tid, { recordFlap: H.recordFlap });
        sfx.playSlideFriction(wDef.gx * 0.45);
        showToast(`已折纸收合 · ${lore.name}`);
      } else {
        worlds.unlockTileInRoam(tid, {
          recordFlap: H.recordFlap,
          onSlide: (_, d) => sfx.playSlideFriction(d.gx * 0.45),
        });
        showToast(`底层滑出弹立 · ${lore.name}`);
      }
      renderAtlasCards();
    }
  });

  function toggleAtlas(force) {
    state.atlasOpen = typeof force === 'boolean' ? force : !state.atlasOpen;
    if (elAtlasBackdrop) elAtlasBackdrop.hidden = !state.atlasOpen;
    if (state.atlasOpen) renderAtlasCards();
    H.recordFlap({ size: 0.35, up: state.atlasOpen, pan: 0, distance: 1, key: 'atlas-sheet' });
  }

  // ---- 巡礼模式双向时间轴跳转 ----
  function resetFilmCameraOffsets() {
    state.wantYawOff = 0;
    state.wantPitchOff = 0;
    state.wantZoom = 1.0;
    state.wantPanX = 0;
    state.wantPanZ = 0;
    updateCamResetVisibility();
  }

  function updateCamResetVisibility() {
    if (!elBtnResetCam) return;
    if (state.mode === 'film') {
      const moved = Math.abs(state.wantYawOff) > 0.02 || Math.abs(state.wantPitchOff) > 0.5
        || Math.abs(state.wantZoom - 1) > 0.03 || Math.hypot(state.wantPanX, state.wantPanZ) > 0.4;
      elBtnResetCam.hidden = !moved;
    } else {
      const moved = Math.abs(state.wantRoamYaw - 0.34) > 0.08 || Math.abs(state.wantRoamPitch - 33.5) > 1.5
        || Math.abs(state.wantRoamDist - 23.5) > 1.5 || state.roamOverview;
      elBtnResetCam.hidden = !moved;
    }
  }

  function seekFilmTo(targetT, keepPlayState = true) {
    const t = clamp(targetT, 0, TIMELINE.duration);
    state.filmTime = t;
    state.filmWukongRisen = t >= TIMELINE.wukongRise;
    wukong.standHinge.reset(state.filmWukongRisen ? 1 : 0);

    const curDist = schedule.distAtTime(t);
    const sample = spiral.sampleAtDist(curDist);
    state.filmHeading = t >= TIMELINE.walkEnd ? 0.15 : sample.heading;
    state.filmLastStep = Math.floor(curDist / 2.05);

    state.collectedSeals.clear();
    for (let tid = 0; tid < 9; tid++) {
      const hit = t >= schedule.tiles[tid].interactTime;
      state.filmBursts[tid] = hit;
      if (hit) state.collectedSeals.add(tid);
    }
    updateSealBadge();

    worlds.update(0, t, null, { instant: true });
    trailSystem.update(0, t, curDist, schedule, { instant: true });

    wukong.standHinge.group.position.set(sample.x, TILE_TOP_Y + 0.045, sample.z);
    wukong.standHinge.group.rotation.y = state.filmHeading;
    const isWalking = t > TIMELINE.walkStart && t < TIMELINE.walkEnd;
    wukong.poseAt(curDist, isWalking ? 1 : 0, t, 0);

    sfx.seekFilmAudio(t);
    if (!keepPlayState) state.filmPlaying = true;
    updateFilmPlayBtn();
  }

  function updateFilmPlayBtn() {
    if (!elBtnPlay) return;
    if (state.filmTime >= TIMELINE.duration - 0.04 && !state.filmPlaying) {
      elBtnPlay.textContent = '↻ 重播';
    } else {
      elBtnPlay.textContent = state.filmPlaying ? '⏸ 暂停' : '▶ 播放';
    }
  }

  // ---- 模式切换：🎬 巡礼展卷 ↔ 🐒 操控大圣漫游 ----
  function switchMode(nextMode, { silentToast = false } = {}) {
    if (state.mode === nextMode) return;
    sfx.unlock();
    dismissHint();
    state.mode = nextMode;
    elModeFilm?.classList.toggle('active', nextMode === 'film');
    elModeRoam?.classList.toggle('active', nextMode === 'roam');
    if (elFilmBar) elFilmBar.hidden = nextMode !== 'film';
    if (elRoamBar) elRoamBar.hidden = nextMode !== 'roam';
    document.body.dataset.mode = nextMode;

    if (nextMode === 'roam') {
      // 无缝从当前大圣位置与已展开方纸进入自由操控！
      if (!state.filmWukongRisen) {
        wukong.standHinge.set(1, 0);
        H.recordFlap({ size: 0.45, up: true, pan: 0, distance: 1, key: 'roam-wukong-up' });
      } else {
        wukong.standHinge.reset(1);
      }
      worlds.syncRoamFromCurrentScene();
      const pos = wukong.standHinge.group.position;
      // 若当前位置不在任何已展开方纸内，回到花果山起点
      const tidNow = findTileAt(pos.x, pos.z);
      if (tidNow >= 0 && worlds.allTiles[tidNow].roamState === 'open') {
        const cx = clamp(pos.x, WORLD_DEFS[tidNow].cx - 10.6, WORLD_DEFS[tidNow].cx + 10.6);
        const cz = clamp(pos.z, WORLD_DEFS[tidNow].cz - 10.6, WORLD_DEFS[tidNow].cz + 10.6);
        [state.roamX, state.roamZ] = snapToNearestFreeSpot(cx, cz, WORLD_DEFS[tidNow].cx, WORLD_DEFS[tidNow].cz + 2.8);
      } else {
        [state.roamX, state.roamZ] = snapToNearestFreeSpot(-0.8, 2.6, 0, 3.0);
      }
      state.roamHeading = wukong.standHinge.group.rotation.y;
      state.roamVx = 0;
      state.roamVz = 0;
      state.roamTarget = null;
      state.roamPath = null;
      state.roamLookX = state.roamX;
      state.roamLookZ = state.roamZ;
      state.roamLastTrailX = state.roamX;
      state.roamLastTrailZ = state.roamZ;
      state.roamOverview = false;
      updateOverviewBtn();
      sfx.syncRoamAudio(true);
      if (!silentToast) {
        const openCount = worlds.allTiles.filter((t) => t.roamState === 'open').length;
        showToast(openCount < 9
          ? '已进入漫游：WASD / 点击地面行走，走向方纸边缘自动滑出新世界！'
          : '已进入漫游：WASD / 点击地面自由探索九宫格，靠近神兽采仙气！');
      }
    } else {
      inkRing.mesh.visible = false;
      state.roamTarget = null;
      trailSystem.clearRoamTrail();
      seekFilmTo(state.filmTime >= TIMELINE.duration - 0.1 ? 0 : state.filmTime, true);
      state.filmPlaying = true;
      updateFilmPlayBtn();
      if (!silentToast) showToast('已切回一镜到底展卷模式');
    }
    updateCamResetVisibility();
    if (state.atlasOpen) renderAtlasCards();
  }

  // ---- 漫游模式空间几何与邻格发现逻辑 ----
  function findTileAt(x, z, margin = 0.25) {
    for (let tid = 0; tid < 9; tid++) {
      const w = WORLD_DEFS[tid];
      if (Math.abs(x - w.cx) <= TILE_HALF + margin && Math.abs(z - w.cz) <= TILE_HALF + margin) return tid;
    }
    return -1;
  }

  function isPointOnWalkableTile(x, z, { includeSliding = false } = {}) {
    const M = TILE_HALF - 0.88;
    const okTile = (t) => t.roamState === 'open' || (t.roamState === 'sliding' && (includeSliding || t.roamSlideU > 0.50));
    for (let tid = 0; tid < 9; tid++) {
      const tile = worlds.allTiles[tid];
      if (!okTile(tile)) continue;
      const w = tile.def;
      if (Math.abs(x - w.cx) <= M && Math.abs(z - w.cz) <= M) return true;
      // 允许跨过两块已展开正交相邻方纸之间的 0.36 微缝桥接带！
      for (let nb = tid + 1; nb < 9; nb++) {
        const t2 = worlds.allTiles[nb];
        if (!okTile(t2)) continue;
        const w2 = t2.def;
        if (Math.abs(w.gx - w2.gx) + Math.abs(w.gz - w2.gz) !== 1) continue;
        if (w.gx === w2.gx) {
          const zMin = Math.min(w.cz, w2.cz), zMax = Math.max(w.cz, w2.cz);
          if (Math.abs(x - w.cx) <= M - 0.3 && z >= zMin && z <= zMax) return true;
        } else {
          const xMin = Math.min(w.cx, w2.cx), xMax = Math.max(w.cx, w2.cx);
          if (Math.abs(z - w.cz) <= M - 0.3 && x >= xMin && x <= xMax) return true;
        }
      }
    }
    return false;
  }

  // 当玩家点击或走向某个未展开方格 (包括斜角格) 时，确保通向它的正交桥接格一并顺滑滑出
  function ensureTileChainUnlockedInRoam(tid) {
    const target = worlds.allTiles[tid];
    if (!target || target.roamState === 'open' || target.roamState === 'sliding') return;
    // 检查是否已有正交已展开邻格
    let orthoSrc = null;
    for (const cand of worlds.allTiles) {
      if (cand.roamState !== 'open' && cand.roamState !== 'sliding') continue;
      if (Math.abs(cand.def.gx - target.def.gx) + Math.abs(cand.def.gz - target.def.gz) === 1) {
        orthoSrc = cand;
        break;
      }
    }
    if (orthoSrc) {
      worlds.unlockTileInRoam(tid, {
        fromTileId: orthoSrc.id,
        recordFlap: H.recordFlap,
        onSlide: (_, d) => sfx.playSlideFriction(d.gx * 0.45),
      });
      showToast(`新方纸滑出弹立 · ${WORLD_LORE[tid].name}`);
      return;
    }
    // 斜角格且两个正交中转格都未开：先从中心 (0,0) 滑出一个正交中转格，0.32s 后滑出目标角格！
    const bridgeId = WORLD_DEFS.findIndex((w) => w.gx === target.def.gx && w.gz === 0);
    if (bridgeId > 0) {
      worlds.unlockTileInRoam(bridgeId, {
        fromTileId: 0,
        recordFlap: H.recordFlap,
        onSlide: (_, d) => sfx.playSlideFriction(d.gx * 0.45),
      });
      setTimeout(() => {
        if (state.mode === 'roam') {
          worlds.unlockTileInRoam(tid, {
            fromTileId: bridgeId,
            recordFlap: H.recordFlap,
            onSlide: (_, d) => sfx.playSlideFriction(d.gx * 0.45),
          });
          showToast(`新方纸滑出弹立 · ${WORLD_LORE[tid].name}`);
        }
      }, 340);
    }
  }

  // 大圣靠近当前方纸边缘时，自动触发正交相邻新方纸从底平整滑出并提前快速弹立！
  function checkProximityTileDiscovery(x, z) {
    for (let tid = 1; tid < 9; tid++) {
      const tile = worlds.allTiles[tid];
      if (tile.roamState !== 'hidden') continue;
      const w = tile.def;
      // 必须与至少一块已展开正交邻格相连
      let orthoOpen = null;
      for (const cand of worlds.allTiles) {
        if (cand.roamState !== 'open') continue;
        if (Math.abs(cand.def.gx - w.gx) + Math.abs(cand.def.gz - w.gz) === 1) {
          orthoOpen = cand;
          break;
        }
      }
      if (!orthoOpen) continue;
      const dx = Math.max(0, Math.abs(x - w.cx) - TILE_HALF);
      const dz = Math.max(0, Math.abs(z - w.cz) - TILE_HALF);
      if (Math.hypot(dx, dz) <= 5.2) {
        worlds.unlockTileInRoam(tid, {
          fromTileId: orthoOpen.id,
          recordFlap: H.recordFlap,
          onSlide: (_, d) => sfx.playSlideFriction(d.gx * 0.45),
        });
        showToast(`探索展开 · ${WORLD_LORE[tid].name}`);
        if (state.atlasOpen) renderAtlasCards();
      }
    }
  }

  // ================= 精确 2D 有向包围盒 (OBB) 全尺寸防穿模碰撞、A* 自动绕障寻路与镜头防穿模引擎 =================
  function forEachActiveOBB(x, z, range, cb, { forCamera = false } = {}) {
    for (const tile of worlds.allTiles) {
      const active = state.mode === 'roam'
        ? (tile.roamState === 'open' || tile.roamState === 'sliding')
        : (tile.tileGroup.visible && tile.popped);
      if (!active) continue;
      if (Math.abs(x - tile.def.cx) > TILE_HALF + range || Math.abs(z - tile.def.cz) > TILE_HALF + range) continue;
      for (const obb of tile.obstacles) cb(obb);
    }
    if (trailSystem.sealEntries) {
      for (const se of trailSystem.sealEntries) {
        if (se.obb && se.h.group.visible && se.h.p > 0.18) {
          if (Math.abs(x - se.obb.cx) <= range && Math.abs(z - se.obb.cz) <= range) cb(se.obb);
        }
      }
    }
    if (!forCamera && trailSystem.cloudTabs) {
      for (const ct of trailSystem.cloudTabs) {
        if (ct.obb && ct.h.group.visible && ct.h.p > 0.18) {
          if (Math.abs(x - ct.obb.cx) <= range && Math.abs(z - ct.obb.cz) <= range) cb(ct.obb);
        }
      }
    }
  }

  function circleHitsOBB(x, z, r, obb) {
    const dx = x - obb.cx, dz = z - obb.cz;
    const lu = dx * obb.ux + dz * obb.uz;
    const lf = dx * obb.fx + dz * obb.fz;
    if (Math.abs(lu) >= obb.hx + r || Math.abs(lf) >= obb.hz + r) return false;
    const du = lu - clamp(lu, -obb.hx, obb.hx);
    const df = lf - clamp(lf, -obb.hz, obb.hz);
    return (du * du + df * df) < r * r - 1e-6;
  }

  function pushCircleOutOfOBB(x, z, r, obb) {
    const dx = x - obb.cx, dz = z - obb.cz;
    const lu = dx * obb.ux + dz * obb.uz;
    const lf = dx * obb.fx + dz * obb.fz;
    if (Math.abs(lu) >= obb.hx + r || Math.abs(lf) >= obb.hz + r) return [x, z];
    const cu = clamp(lu, -obb.hx, obb.hx);
    const cf = clamp(lf, -obb.hz, obb.hz);
    const du = lu - cu, df = lf - cf;
    const dSq = du * du + df * df;
    if (dSq >= r * r) return [x, z];
    if (dSq > 1e-9) {
      const d = Math.sqrt(dSq);
      const push = (r - d) + 1e-3;
      const nu = du / d, nf = df / d;
      return [
        x + (nu * obb.ux + nf * obb.fx) * push,
        z + (nu * obb.uz + nf * obb.fz) * push,
      ];
    }
    // 圆心已处于 OBB 内部：沿最短穿透轴整洁弹出
    const penU = obb.hx - Math.abs(lu);
    const penF = obb.hz - Math.abs(lf);
    if (penU < penF) {
      const su = (lu >= 0 ? 1 : -1) * (obb.hx + r + 1e-3) - lu;
      return [x + obb.ux * su, z + obb.uz * su];
    }
    const sf = (lf >= 0 ? 1 : -1) * (obb.hz + r + 1e-3) - lf;
    return [x + obb.fx * sf, z + obb.fz * sf];
  }

  // 多轮 Gauss-Seidel OBB 碰撞投影解算 (即使在两面山壁/树木夹角处也 100% 严丝合缝不穿模)
  function resolveRoamCollisions(nx, nz, radius = HERO_R, passes = 4) {
    let x = nx, z = nz;
    for (let pass = 0; pass < passes; pass++) {
      forEachActiveOBB(x, z, 14.0, (obb) => {
        [x, z] = pushCircleOutOfOBB(x, z, radius, obb);
      });
    }
    return [x, z];
  }

  function isBlockedAt(x, z, radius = HERO_R, includeSliding = true) {
    if (!isPointOnWalkableTile(x, z, { includeSliding })) return true;
    let hit = false;
    forEachActiveOBB(x, z, 13.0, (obb) => {
      if (!hit && circleHitsOBB(x, z, radius, obb)) hit = true;
    });
    return hit;
  }

  // 若点击在山峰、殿宇屋顶或树木内部，自动吸附到朝向大圣一侧最近的净空地面点
  function snapToNearestFreeSpot(gx, gz, fromX = state.roamX, fromZ = state.roamZ) {
    const [rx, rz] = resolveRoamCollisions(gx, gz, HERO_R, 4);
    if (!isBlockedAt(rx, rz, HERO_R * 0.96, true)) return [rx, rz];
    const baseAng = Math.atan2(fromX - gx, fromZ - gz);
    for (let r = 0.6; r <= 7.8; r += 0.55) {
      for (let k = 0; k < 16; k++) {
        const side = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
        const a = baseAng + side;
        const cx = gx + Math.sin(a) * r;
        const cz = gz + Math.cos(a) * r;
        if (!isBlockedAt(cx, cz, HERO_R * 0.96, true)) return [cx, cz];
      }
    }
    return [state.roamX, state.roamZ];
  }

  function hasCleanLineOfSight(x0, z0, x1, z1, radius = HERO_R * 0.95) {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(dist / 0.32));
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      if (isBlockedAt(lerp(x0, x1, u), lerp(z0, z1, u), radius, true)) return false;
    }
    return true;
  }

  // 8 方向快速网格 A* 寻路 + 视线拉直平滑 (<0.6ms)：点击殿后或山后任意点，大圣自动优雅绕过一切建筑、山峰与树木！
  function computeRoamPath(sx, sz, gx, gz) {
    if (hasCleanLineOfSight(sx, sz, gx, gz)) return [[gx, gz]];
    const CELL = 0.92;
    const MIN_C = -38.0;
    const N = 84; // 覆盖 [-38, +39.28] 全幅 3x3 九宫格
    const toIdx = (wx, wz) => [
      clamp(Math.round((wx - MIN_C) / CELL), 0, N - 1),
      clamp(Math.round((wz - MIN_C) / CELL), 0, N - 1),
    ];
    const toWorld = (ix, iz) => [MIN_C + ix * CELL, MIN_C + iz * CELL];
    const [sIx, sIz] = toIdx(sx, sz);
    const [gIx, gIz] = toIdx(gx, gz);
    const startKey = sIz * N + sIx;
    const goalKey = gIz * N + gIx;
    if (startKey === goalKey) return [[gx, gz]];

    const total = N * N;
    const blockedCache = new Int8Array(total); // 0 unknown, 1 free, -1 blocked
    const isCellBlocked = (ix, iz) => {
      const k = iz * N + ix;
      if (k === startKey || k === goalKey) return false;
      if (blockedCache[k] !== 0) return blockedCache[k] < 0;
      const [wx, wz] = toWorld(ix, iz);
      const b = isBlockedAt(wx, wz, HERO_R * 0.94, true);
      blockedCache[k] = b ? -1 : 1;
      return b;
    };

    const gScore = new Float32Array(total).fill(1e9);
    const parent = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    gScore[startKey] = 0;

    // 轻量二叉堆优先队列
    const heapK = [startKey];
    const heapF = [Math.hypot(gIx - sIx, gIz - sIz)];
    const pushHeap = (k, f) => {
      let i = heapK.length;
      heapK.push(k); heapF.push(f);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= f) break;
        heapK[i] = heapK[p]; heapF[i] = heapF[p];
        i = p;
      }
      heapK[i] = k; heapF[i] = f;
    };
    const popHeap = () => {
      const top = heapK[0];
      const lk = heapK.pop(), lf = heapF.pop();
      if (heapK.length > 0) {
        let i = 0;
        const len = heapK.length;
        while (true) {
          let l = i * 2 + 1, r = l + 1, b = i;
          if (l < len && heapF[l] < lf) b = l;
          if (r < len && heapF[r] < (b === i ? lf : heapF[b])) b = r;
          if (b === i) break;
          heapK[i] = heapK[b]; heapF[i] = heapF[b];
          i = b;
        }
        heapK[i] = lk; heapF[i] = lf;
      }
      return top;
    };

    const DIRS = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
    ];
    let bestFallback = startKey, bestH = 1e9, expansions = 0;

    while (heapK.length > 0 && expansions < 4200) {
      const cur = popHeap();
      if (closed[cur]) continue;
      closed[cur] = 1;
      expansions++;
      if (cur === goalKey) { bestFallback = goalKey; break; }
      const cix = cur % N, ciz = (cur / N) | 0;
      const hCur = Math.hypot(gIx - cix, gIz - ciz);
      if (hCur < bestH) { bestH = hCur; bestFallback = cur; }

      for (const [dx, dz, cost] of DIRS) {
        const nix = cix + dx, niz = ciz + dz;
        if (nix < 0 || nix >= N || niz < 0 || niz >= N) continue;
        const nk = niz * N + nix;
        if (closed[nk] || isCellBlocked(nix, niz)) continue;
        // 对角移动时禁止擦过障碍物拐角！
        if (dx !== 0 && dz !== 0 && (isCellBlocked(cix + dx, ciz) || isCellBlocked(cix, ciz + dz))) continue;
        const tentative = gScore[cur] + cost;
        if (tentative < gScore[nk]) {
          gScore[nk] = tentative;
          parent[nk] = cur;
          pushHeap(nk, tentative + Math.hypot(gIx - nix, gIz - niz) * 1.08);
        }
      }
    }

    const raw = [];
    let k = bestFallback;
    while (k !== -1 && k !== startKey) {
      const [wx, wz] = toWorld(k % N, (k / N) | 0);
      raw.push([wx, wz]);
      k = parent[k];
    }
    raw.reverse();
    if (bestFallback === goalKey || raw.length === 0) {
      if (raw.length > 0) raw[raw.length - 1] = [gx, gz];
      else raw.push([gx, gz]);
    }

    // 视线拉直平滑 (String-Pulling)，让绕障轨迹如行云流水般圆润自然
    const smooth = [];
    let anchor = [sx, sz];
    let idx = 0;
    while (idx < raw.length) {
      let furthest = idx;
      for (let j = raw.length - 1; j > idx; j--) {
        if (hasCleanLineOfSight(anchor[0], anchor[1], raw[j][0], raw[j][1], HERO_R * 0.92)) {
          furthest = j;
          break;
        }
      }
      smooth.push(raw[furthest]);
      anchor = raw[furthest];
      idx = furthest + 1;
    }
    return smooth;
  }

  // 3D 镜头防穿模保护：旋转/推近镜头时，防止相机镜头穿入高山、宝塔或大殿纸卡背面/内部
  function guardCameraEye(camPos) {
    let cx = camPos.x, cy = camPos.y, cz = camPos.z;
    const CAM_PAD = 1.25;
    for (let pass = 0; pass < 2; pass++) {
      forEachActiveOBB(cx, cz, 14.0, (obb) => {
        if (cy >= obb.maxY + 0.85) return;
        if (!circleHitsOBB(cx, cz, CAM_PAD, obb)) return;
        // 若相机距顶峰很近则柔和抬升越过峰顶，否则水平推离纸卡表面
        if (obb.maxY + 0.85 - cy < 1.8) {
          cy = obb.maxY + 0.85;
        } else {
          [cx, cz] = pushCircleOutOfOBB(cx, cz, CAM_PAD, obb);
        }
      }, { forCamera: true });
    }
    camPos.set(cx, Math.max(TILE_TOP_Y + 2.2, cy), cz);
  }

  // 与守护神兽互动采集仙气 & 钤盖通关文牒印章
  function interactWithSpirit(tid, { auto = false } = {}) {
    const tile = worlds.allTiles[tid];
    if (!tile || (tile.roamState !== 'open' && tile.roamState !== 'sliding')) return false;
    const sp = INTERACTION_SPOTS[tid];
    const lore = WORLD_LORE[tid];
    const isNew = !state.collectedSeals.has(tid);
    if (auto && !isNew) return false;

    state.collectedSeals.add(tid);
    state.roamSaluteTimer = 0.92;
    // 转向神兽致礼
    state.roamHeading = Math.atan2(sp.spiritX - state.roamX, sp.spiritZ - state.roamZ);
    worlds.triggerSpiritJoy(tid, 1.85);
    trailSystem.stampSeal(tid);
    qiBurst.spawn([(sp.spiritX + state.roamX) * 0.5, TILE_TOP_Y + 1.85, (sp.spiritZ + state.roamZ) * 0.5], {
      count: isNew ? 22 : 14,
      speed: 1.55,
      scale: 1.2,
    });
    sfx.playGoldenBell(tid, clamp(tile.def.gx * 0.4, -0.7, 0.7));
    H.recordFlap({ size: 0.3, up: true, pan: clamp(tile.def.gx * 0.4, -0.7, 0.7), distance: 1.5, key: `seal-${tid}` });
    updateSealBadge();

    if (isNew && state.collectedSeals.size === 9 && !state.allNineCelebrated) {
      state.allNineCelebrated = true;
      setTimeout(() => sfx.playBianzhongFinale(), 320);
      showToast(`✦ 九印圆满！已集齐全部西游通关文牒宝印 (9/9)！`);
    } else if (isNew) {
      showToast(`✦ 与${lore.spirit}互动采得仙气 · 钤盖【${lore.seal}】(${state.collectedSeals.size}/9)`);
    } else {
      showToast(`✦ 大圣向${lore.name} · ${lore.spirit}挥棒致礼！`);
    }
    return true;
  }

  function setRoamClickTarget(wx, wz, spiritId = null) {
    const [safeX, safeZ] = snapToNearestFreeSpot(wx, wz, state.roamX, state.roamZ);
    const waypoints = computeRoamPath(state.roamX, state.roamZ, safeX, safeZ);
    const finalPt = waypoints[waypoints.length - 1] || [safeX, safeZ];
    state.roamPath = waypoints;
    state.roamTarget = { x: finalPt[0], z: finalPt[1], spiritId };
    inkRing.mesh.position.set(finalPt[0], TILE_TOP_Y + 0.036, finalPt[1]);
    inkRing.mesh.rotation.z = ((Math.round(finalPt[0] * 13 + finalPt[1] * 29) % 12) / 12) * Math.PI * 2;
    inkRing.mesh.visible = true;
    state.inkFadeOut = false;
    state.inkAlpha = Math.max(state.inkAlpha, 0.25);
  }

  // ---- 键盘、鼠标、滚轮、双指触控与地面射线拾取 ----
  const MOVE_KEYS = {
    KeyW: [0, -1], ArrowUp: [0, -1],
    KeyS: [0, 1],  ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0],
    KeyD: [1, 0],  ArrowRight: [1, 0],
  };
  const heldKeys = new Set();
  let padVec = [0, 0];

  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    sfx.unlock();
    if (e.code === 'Escape' && state.atlasOpen) {
      toggleAtlas(false);
      e.preventDefault();
      return;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      switchMode(state.mode === 'film' ? 'roam' : 'film');
      return;
    }
    if (e.code === 'KeyM') {
      sfx.setMuted(!sfx.muted);
      updateSoundButton();
      return;
    }
    if (e.code === 'KeyC') {
      resetActiveCamera();
      return;
    }
    if (state.mode === 'film') {
      if (e.code === 'Space') {
        e.preventDefault();
        toggleFilmPlay();
      } else if (e.code === 'ArrowRight') {
        seekFilmTo(state.filmTime + 1.5, true);
      } else if (e.code === 'ArrowLeft') {
        seekFilmTo(state.filmTime - 1.5, true);
      }
    } else {
      if (MOVE_KEYS[e.code] && !e.metaKey && !e.ctrlKey && !e.altKey) {
        heldKeys.add(e.code);
        state.roamTarget = null;
        state.inkFadeOut = true;
        dismissHint();
        e.preventDefault();
      } else if (e.code === 'Space' || e.code === 'KeyE') {
        e.preventDefault();
        triggerManualSalute();
      } else if (e.code === 'KeyV') {
        toggleRoamOverview();
      }
    }
  });

  window.addEventListener('keyup', (e) => heldKeys.delete(e.code));
  window.addEventListener('blur', () => heldKeys.clear());

  // 画布指针交互：左键拖拽 360° 旋转、右键/Shift 拖拽平移、滚轮/双指捏合缩放、漫游轻点地面移动
  const canvas = H.renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TILE_TOP_Y);
  const pointers = new Map();
  let dragStart = null;
  let lastPinchDist = 0;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (state.atlasOpen) return;
    sfx.unlock();
    updateSoundButton();
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragStart = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: 0,
        panMode: e.button === 2 || e.button === 1 || e.shiftKey,
      };
    } else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 8 && d > 8) {
        const ratio = lastPinchDist / d;
        applyZoomFactor(ratio);
        dismissHint();
      }
      lastPinchDist = d;
      if (dragStart) dragStart.moved = 999;
      return;
    }

    if (!dragStart || dragStart.id !== e.pointerId) return;
    const dx = e.clientX - dragStart.lastX;
    const dy = e.clientY - dragStart.lastY;
    dragStart.lastX = e.clientX;
    dragStart.lastY = e.clientY;
    dragStart.moved += Math.abs(dx) + Math.abs(dy);
    if (dragStart.moved > 5) dismissHint();

    if (state.mode === 'film') {
      if (dragStart.panMode) {
        const camYaw = getCurrentFilmYaw();
        const scale = 0.055 * state.wantZoom;
        const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
        const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
        state.wantPanX = clamp(state.wantPanX - dx * rx * scale + dy * fx * scale, -44, 44);
        state.wantPanZ = clamp(state.wantPanZ - dx * rz * scale + dy * fz * scale, -44, 44);
      } else {
        state.wantYawOff -= dx * 0.0062;
        state.wantPitchOff = clamp(state.wantPitchOff + dy * 0.22, -26, 36);
      }
      updateCamResetVisibility();
    } else {
      if (dragStart.moved > 5) {
        state.wantRoamYaw -= dx * 0.0065;
        state.wantRoamPitch = clamp(state.wantRoamPitch + dy * 0.22, 21, 74);
        updateCamResetVisibility();
      }
    }
  });

  function onPointerEnd(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;
    if (dragStart && dragStart.id === e.pointerId) {
      const wasTap = dragStart.moved < 7 && !dragStart.panMode;
      dragStart = null;
      if (wasTap && state.mode === 'roam' && !state.atlasOpen) {
        handleRoamGroundTap(e.clientX, e.clientY);
      }
    }
  }
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);

  function applyZoomFactor(factor) {
    if (state.mode === 'film') {
      state.wantZoom = clamp(state.wantZoom * factor, 0.42, 2.85);
    } else {
      state.roamOverview = false;
      updateOverviewBtn();
      state.wantRoamDist = clamp(state.wantRoamDist * factor, 13.0, 172.0);
    }
    updateCamResetVisibility();
  }

  canvas.addEventListener('wheel', (e) => {
    if (state.atlasOpen) return;
    e.preventDefault();
    sfx.unlock();
    updateSoundButton();
    dismissHint();
    const factor = Math.exp(clamp(e.deltaY, -140, 140) * 0.0014);
    applyZoomFactor(factor);
  }, { passive: false });

  function handleRoamGroundTap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndc = {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -((clientY - rect.top) / rect.height) * 2 + 1,
    };
    raycaster.setFromCamera(ndc, H.camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(groundPlane, hit)) return;
    dismissHint();

    // 限制在 3×3 九宫格装裱范围内
    const gx = clamp(hit.x, -STRIDE - TILE_HALF + 1.2, STRIDE + TILE_HALF - 1.2);
    const gz = clamp(hit.z, -STRIDE - TILE_HALF + 1.2, STRIDE + TILE_HALF - 1.2);
    const tid = findTileAt(gx, gz, 0.6);
    if (tid >= 0) {
      ensureTileChainUnlockedInRoam(tid);
      const sp = INTERACTION_SPOTS[tid];
      // 若点击在守护神兽附近 2.5 单位内，自动绕障走过去并触发采仙气互动！
      if (Math.hypot(gx - sp.spiritX, gz - sp.spiritZ) < 2.5) {
        const approachAngle = Math.atan2(state.roamX - sp.spiritX, state.roamZ - sp.spiritZ);
        const ax = sp.spiritX + Math.sin(approachAngle) * 2.25;
        const az = sp.spiritZ + Math.cos(approachAngle) * 2.25;
        setRoamClickTarget(ax, az, tid);
        return;
      }
    }
    setRoamClickTarget(gx, gz, null);
  }

  // ---- 触屏虚拟纸艺方向盘 ----
  if (elPad && elPadKnob) {
    let padId = null;
    const updatePad = (clientX, clientY) => {
      const r = elPad.getBoundingClientRect();
      const maxR = r.width * 0.36;
      const dx = clientX - (r.left + r.width / 2);
      const dy = clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy);
      const k = len > maxR ? maxR / len : 1;
      const kx = dx * k, ky = dy * k;
      elPadKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
      padVec = len > 6 ? [kx / maxR, ky / maxR] : [0, 0];
      if (len > 6) {
        state.roamTarget = null;
        state.inkFadeOut = true;
        dismissHint();
      }
    };
    elPad.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      sfx.unlock();
      updateSoundButton();
      padId = e.pointerId;
      elPad.setPointerCapture?.(e.pointerId);
      updatePad(e.clientX, e.clientY);
    });
    elPad.addEventListener('pointermove', (e) => {
      if (e.pointerId === padId) updatePad(e.clientX, e.clientY);
    });
    const resetPad = (e) => {
      if (e.pointerId !== padId) return;
      padId = null;
      padVec = [0, 0];
      elPadKnob.style.transform = 'translate(0px, 0px)';
    };
    elPad.addEventListener('pointerup', resetPad);
    elPad.addEventListener('pointercancel', resetPad);
  }

  // ---- UI 按钮事件绑定 ----
  function toggleFilmPlay() {
    sfx.unlock();
    updateSoundButton();
    if (state.filmTime >= TIMELINE.duration - 0.05) {
      seekFilmTo(0, false);
      state.filmPlaying = true;
    } else {
      state.filmPlaying = !state.filmPlaying;
    }
    updateFilmPlayBtn();
  }

  function resetActiveCamera() {
    if (state.mode === 'film') {
      resetFilmCameraOffsets();
      showToast('已归位一镜到底跟拍视角');
    } else {
      state.roamOverview = false;
      state.wantRoamYaw = 0.34;
      state.wantRoamPitch = 33.5;
      state.wantRoamDist = 23.5;
      updateOverviewBtn();
      updateCamResetVisibility();
      showToast('已归位大圣近景跟拍视角');
    }
  }

  function triggerManualSalute() {
    sfx.unlock();
    updateSoundButton();
    // 检查身边 5.2 单位内是否有神兽可互动
    let nearestTid = -1, nearestD = 5.2;
    for (let tid = 0; tid < 9; tid++) {
      const sp = INTERACTION_SPOTS[tid];
      const d = Math.hypot(state.roamX - sp.spiritX, state.roamZ - sp.spiritZ);
      if (d < nearestD && isTileOpenNow(tid)) {
        nearestD = d;
        nearestTid = tid;
      }
    }
    if (nearestTid >= 0) {
      interactWithSpirit(nearestTid, { auto: false });
    } else {
      state.roamSaluteTimer = 0.85;
      qiBurst.spawn([state.roamX, TILE_TOP_Y + 2.1, state.roamZ], { count: 10, speed: 1.15, scale: 0.95 });
      H.recordFlap({ size: 0.25, up: true, pan: 0, distance: 1, key: 'staff-wave' });
    }
  }

  function toggleRoamOverview() {
    state.roamOverview = !state.roamOverview;
    updateOverviewBtn();
    updateCamResetVisibility();
  }

  function updateOverviewBtn() {
    if (!elBtnOverview) return;
    elBtnOverview.classList.toggle('active', state.roamOverview);
    elBtnOverview.textContent = state.roamOverview ? '✦ 返回跟拍' : '❖ 俯瞰全景';
  }

  elModeFilm?.addEventListener('click', () => switchMode('film'));
  elModeRoam?.addEventListener('click', () => switchMode('roam'));
  elBtnAtlas?.addEventListener('click', () => { sfx.unlock(); updateSoundButton(); toggleAtlas(); });
  elBtnCloseAtlas?.addEventListener('click', () => toggleAtlas(false));
  elAtlasBackdrop?.addEventListener('click', (e) => { if (e.target === elAtlasBackdrop) toggleAtlas(false); });

  elBtnSound?.addEventListener('click', () => {
    if (!sfx.unlocked) {
      sfx.unlock();
      sfx.setMuted(false);
    } else {
      sfx.setMuted(!sfx.muted);
    }
    updateSoundButton();
  });

  elBtnResetCam?.addEventListener('click', () => { sfx.unlock(); resetActiveCamera(); });
  elBtnPlay?.addEventListener('click', toggleFilmPlay);

  elScrubber?.addEventListener('input', (e) => {
    sfx.unlock();
    updateSoundButton();
    state.scrubbing = true;
    const t = (Number(e.target.value) / 1000) * TIMELINE.duration;
    seekFilmTo(t, true);
  });
  elScrubber?.addEventListener('change', () => { state.scrubbing = false; });

  elBtnSalute?.addEventListener('click', triggerManualSalute);

  elBtnResetCenter?.addEventListener('click', () => {
    sfx.unlock();
    updateSoundButton();
    worlds.resetRoamToCenter({ recordFlap: H.recordFlap });
    trailSystem.reset();
    state.collectedSeals.clear();
    state.allNineCelebrated = false;
    state.roamX = -0.8;
    state.roamZ = 2.6;
    state.roamHeading = Math.PI / 2;
    state.roamTarget = null;
    state.roamOverview = false;
    updateOverviewBtn();
    updateSealBadge();
    showToast('已折纸归初：从中心花果山出发，走向四方边缘亲自唤醒九界！');
  });

  elBtnOpenAll?.addEventListener('click', () => {
    sfx.unlock();
    updateSoundButton();
    let delayStep = 0;
    for (let tid = 1; tid < 9; tid++) {
      if (worlds.allTiles[tid].roamState === 'hidden') {
        const dMs = delayStep * 130;
        delayStep++;
        setTimeout(() => {
          if (state.mode === 'roam') {
            worlds.unlockTileInRoam(tid, {
              recordFlap: H.recordFlap,
              onSlide: (_, d) => sfx.playSlideFriction(d.gx * 0.45),
            });
            if (state.atlasOpen) renderAtlasCards();
          }
        }, dMs);
      }
    }
    showToast(delayStep > 0 ? '九宫格全幅长卷正依次从底滑出弹立！' : '九大西游世界已全部展开！');
  });

  elBtnOverview?.addEventListener('click', () => { sfx.unlock(); toggleRoamOverview(); });

  // ---- 每帧主更新 (由 scene.js 的 H.onStep 调用) ----
  let lastFilmYaw = 0;
  function getCurrentFilmYaw() { return lastFilmYaw; }

  function stepInteractive(dt) {
    state.liveClock += dt;

    // 平滑阻尼相机偏移
    const camEase = 1 - Math.exp(-dt * 11);
    state.orbitYawOff = lerp(state.orbitYawOff, state.wantYawOff, camEase);
    state.orbitPitchOff = lerp(state.orbitPitchOff, state.wantPitchOff, camEase);
    state.orbitZoom = lerp(state.orbitZoom, state.wantZoom, camEase);
    state.panX = lerp(state.panX, state.wantPanX, camEase);
    state.panZ = lerp(state.panZ, state.wantPanZ, camEase);

    if (state.mode === 'film') {
      stepFilmMode(dt);
    } else {
      stepRoamMode(dt);
    }
  }

  function stepFilmMode(dt) {
    if (state.filmPlaying && !state.scrubbing) {
      state.filmTime = Math.min(TIMELINE.duration, state.filmTime + dt);
      if (state.filmTime >= TIMELINE.duration) {
        state.filmPlaying = false;
        updateFilmPlayBtn();
      }
    }
    const t = state.filmTime;
    sfx.syncFilmAudio(t, state.filmPlaying && !state.scrubbing);

    worlds.update(dt, t, state.filmPlaying ? H.recordFlap : null);

    if (!state.filmWukongRisen && t >= TIMELINE.wukongRise) {
      state.filmWukongRisen = true;
      wukong.standHinge.set(1, 0);
      if (state.filmPlaying) H.recordFlap({ size: 0.45, up: true, pan: 0, distance: 1, key: 'wukong-rise' });
    }
    wukong.standHinge.update(dt);

    const curDist = schedule.distAtTime(t);
    const sample = spiral.sampleAtDist(curDist);
    const isWalking = t > TIMELINE.walkStart && t < TIMELINE.walkEnd && state.filmPlaying;
    const gait = (t > TIMELINE.walkStart && t < TIMELINE.walkEnd)
      ? smoothstep(TIMELINE.walkStart, TIMELINE.walkStart + 0.28, t) * (1 - smoothstep(TIMELINE.walkEnd - 0.32, TIMELINE.walkEnd, t))
      : 0;

    const dHead = Math.atan2(Math.sin(sample.heading - state.filmHeading), Math.cos(sample.heading - state.filmHeading));
    state.filmHeading = Math.atan2(
      Math.sin(state.filmHeading + dHead * Math.min(1, dt * 11)),
      Math.cos(state.filmHeading + dHead * Math.min(1, dt * 11)),
    );

    let salute = 0;
    for (let tid = 0; tid < 9; tid++) {
      const it = schedule.tiles[tid].interactTime;
      const u = (t - (it - 0.25)) / 0.85;
      if (u > 0 && u < 1) salute = Math.max(salute, Math.sin(u * Math.PI));
      if (!state.filmBursts[tid] && t >= it) {
        state.filmBursts[tid] = true;
        if (!state.collectedSeals.has(tid)) {
          state.collectedSeals.add(tid);
          updateSealBadge();
        }
        const sp = INTERACTION_SPOTS[tid];
        qiBurst.spawn([(sp.spiritX + sample.x) * 0.5, TILE_TOP_Y + 1.8, (sp.spiritZ + sample.z) * 0.5], {
          count: 16,
          speed: 1.45,
          scale: 1.15,
        });
      }
    }

    if (t >= TIMELINE.walkEnd) {
      const endTurn = smoothstep(TIMELINE.walkEnd, TIMELINE.walkEnd + 0.9, t);
      const dh2 = Math.atan2(Math.sin(0.15 - state.filmHeading), Math.cos(0.15 - state.filmHeading));
      state.filmHeading += dh2 * endTurn * Math.min(1, dt * 6);
    }

    wukong.standHinge.group.position.set(sample.x, TILE_TOP_Y + 0.045, sample.z);
    wukong.standHinge.group.rotation.y = state.filmHeading;
    wukong.poseAt(curDist, state.filmPlaying ? gait : 0, state.liveClock, salute);

    const stepIdx = Math.floor(curDist / 2.05);
    if (stepIdx !== state.filmLastStep && isWalking) {
      state.filmLastStep = stepIdx;
      H.recordStep({ surface: 'path', foot: stepIdx & 1, pan: 0 });
    }

    trailSystem.update(dt, t, curDist, schedule);
    life.update(dt, H.target);

    // 同步 UI 进度条读数
    const pct = (t / TIMELINE.duration) * 100;
    if (elScrubber && !state.scrubbing) elScrubber.value = String(Math.round(pct * 10));
    if (elProgressFill) elProgressFill.style.width = `${pct.toFixed(2)}%`;
    if (elTimeReadout) elTimeReadout.textContent = `${t.toFixed(1)}s / 40.0s`;
  }

  function stepRoamMode(dt) {
    sfx.syncRoamAudio(true);
    wukong.standHinge.update(dt);
    worlds.updateRoam(dt, state.liveClock, H.recordFlap);

    // 1. 合成输入方向 (键盘 WASD + 触屏摇杆 均按当前镜头朝向投射，所按即所向！)
    let ix = padVec[0], iz = padVec[1];
    for (const code of heldKeys) {
      const v = MOVE_KEYS[code];
      if (v) { ix += v[0]; iz += v[1]; }
    }

    const SPEED = 8.4; // 灵动轻快的纸艺大圣漫游步速
    let wantVx = 0, wantVz = 0;
    const il = Math.hypot(ix, iz);
    if (il > 0.04) {
      state.roamPath = null;
      state.roamTarget = null;
      const nx = ix / Math.max(1, il), nz = iz / Math.max(1, il);
      const cy = Math.cos(state.roamCamYaw), sy = Math.sin(state.roamCamYaw);
      // 屏幕右 = (cosYaw, -sinYaw), 屏幕下/近 = (sinYaw, cosYaw)
      const wx = nx * cy + nz * sy;
      const wz = -nx * sy + nz * cy;
      wantVx = wx * SPEED;
      wantVz = wz * SPEED;
    } else if (state.roamTarget) {
      // 沿 A* 绕障航点平滑巡航
      while (state.roamPath && state.roamPath.length > 1) {
        const wp = state.roamPath[0];
        if (Math.hypot(wp[0] - state.roamX, wp[1] - state.roamZ) < 0.55) state.roamPath.shift();
        else break;
      }
      const curGoal = (state.roamPath && state.roamPath.length > 0)
        ? state.roamPath[0]
        : [state.roamTarget.x, state.roamTarget.z];
      const isFinalLeg = !state.roamPath || state.roamPath.length <= 1;
      const dx = curGoal[0] - state.roamX;
      const dz = curGoal[1] - state.roamZ;
      const dist = Math.hypot(dx, dz);
      if (isFinalLeg && dist < 0.34) {
        const spId = state.roamTarget.spiritId;
        state.roamTarget = null;
        state.roamPath = null;
        state.inkFadeOut = true;
        if (spId !== null && spId !== undefined) {
          interactWithSpirit(spId, { auto: false });
        }
      } else if (dist > 1e-4) {
        const slow = isFinalLeg ? Math.min(1, dist / 1.4) : 1.0;
        wantVx = (dx / dist) * SPEED * Math.max(0.35, slow);
        wantVz = (dz / dist) * SPEED * Math.max(0.35, slow);
      }
    }

    const accelK = 1 - Math.exp(-dt * 16);
    state.roamVx = lerp(state.roamVx, wantVx, accelK);
    state.roamVz = lerp(state.roamVz, wantVz, accelK);
    const sp = Math.hypot(state.roamVx, state.roamVz);

    if (sp > 0.06 && dt > 0) {
      const totalDx = state.roamVx * dt;
      const totalDz = state.roamVz * dt;
      // 先检查是否靠近未展开邻格边缘，提前触发底层滑出！
      checkProximityTileDiscovery(state.roamX + totalDx, state.roamZ + totalDz);

      // 连续小步长子步推进 (每步 <= 0.14 单位) + 4 轮 OBB 碰撞投影，彻底杜绝任何高速穿透薄纸卡！
      const stepLen = Math.hypot(totalDx, totalDz);
      const subN = Math.max(1, Math.ceil(stepLen / 0.14));
      const sdx = totalDx / subN, sdz = totalDz / subN;
      let curX = state.roamX, curZ = state.roamZ;

      for (let s = 0; s < subN; s++) {
        const tryX = curX + sdx, tryZ = curZ + sdz;
        let nx = curX, nz = curZ;
        if (isPointOnWalkableTile(tryX, tryZ)) {
          nx = tryX; nz = tryZ;
        } else if (isPointOnWalkableTile(tryX, curZ)) {
          nx = tryX;
        } else if (isPointOnWalkableTile(curX, tryZ)) {
          nz = tryZ;
        }
        [nx, nz] = resolveRoamCollisions(nx, nz, HERO_R, 4);
        // 防止被障碍物推向未展开方纸外的悬空桌面
        if (isPointOnWalkableTile(nx, nz)) {
          curX = nx; curZ = nz;
        } else {
          // 退回碰撞前安全点并停止无效冲撞
          [curX, curZ] = resolveRoamCollisions(curX, curZ, HERO_R, 2);
          break;
        }
      }

      const movedD = Math.hypot(curX - state.roamX, curZ - state.roamZ);
      // 若点击寻路因新滑出方纸尚未到位而短暂受阻，保持等待；若被死角卡住则终止目标
      if (state.roamTarget && movedD < stepLen * 0.05) {
        const anySliding = worlds.allTiles.some((t) => t.roamState === 'sliding');
        if (!anySliding) {
          state.roamTarget = null;
          state.roamPath = null;
          state.inkFadeOut = true;
        }
      }
      state.roamX = curX;
      state.roamZ = curZ;
      state.roamWalked += movedD;

      if (movedD > 1e-4) {
        const actualHead = Math.atan2(curX - (curX - totalDx), curZ - (curZ - totalDz));
        const wantHead = movedD > stepLen * 0.25 ? Math.atan2(state.roamVx, state.roamVz) : actualHead;
        const dh = Math.atan2(Math.sin(wantHead - state.roamHeading), Math.cos(wantHead - state.roamHeading));
        state.roamHeading = Math.atan2(
          Math.sin(state.roamHeading + dh * (1 - Math.exp(-dt * 14))),
          Math.cos(state.roamHeading + dh * (1 - Math.exp(-dt * 14))),
        );
      }

      // 动态铺设金色祥云足迹
      if (Math.hypot(state.roamX - state.roamLastTrailX, state.roamZ - state.roamLastTrailZ) >= 1.38) {
        trailSystem.addRoamFootprint(state.roamX, state.roamZ, state.roamHeading);
        state.roamLastTrailX = state.roamX;
        state.roamLastTrailZ = state.roamZ;
      }

      // 纸面轻柔步履声
      const footN = Math.floor(state.roamWalked / 2.05);
      if (footN !== state.roamLastFoot && movedD > 1e-4) {
        state.roamLastFoot = footN;
        H.recordStep({ surface: 'path', foot: footN & 1, pan: 0 });
      }
    } else {
      // 静止时若刚有新文牒/新方纸立卡在身旁弹起，柔和推开大圣避免立卡穿身！
      const [sx, sz] = resolveRoamCollisions(state.roamX, state.roamZ, HERO_R, 2);
      if (isPointOnWalkableTile(sx, sz)) {
        state.roamX = sx;
        state.roamZ = sz;
      }
    }

    state.roamGait = lerp(state.roamGait, sp > 0.35 ? clamp(sp / SPEED, 0, 1) : 0, 1 - Math.exp(-dt * 12));

    // 自动感应身边未收集仙气的守护神兽 (走近至 3.85 单位内即自动挥棒采气盖印！)
    for (let tid = 0; tid < 9; tid++) {
      if (state.collectedSeals.has(tid) || !isTileOpenNow(tid)) continue;
      const spot = INTERACTION_SPOTS[tid];
      if (Math.hypot(state.roamX - spot.spiritX, state.roamZ - spot.spiritZ) <= 3.85) {
        interactWithSpirit(tid, { auto: true });
      }
    }

    let salute = 0;
    if (state.roamSaluteTimer > 0) {
      state.roamSaluteTimer = Math.max(0, state.roamSaluteTimer - dt);
      salute = Math.sin((1 - state.roamSaluteTimer / 0.92) * Math.PI);
    }

    wukong.standHinge.group.position.set(state.roamX, TILE_TOP_Y + 0.045, state.roamZ);
    wukong.standHinge.group.rotation.y = state.roamHeading;
    wukong.poseAt(state.roamWalked, state.roamGait, state.liveClock, salute);

    // 手绘墨迹点击环淡入/淡出
    if (inkRing.mesh.visible) {
      if (state.inkFadeOut) {
        state.inkAlpha = Math.max(0, state.inkAlpha - dt / 0.75);
        if (state.inkAlpha <= 0.01) inkRing.mesh.visible = false;
      } else {
        state.inkAlpha = Math.min(0.88, state.inkAlpha + dt / 0.10);
      }
      inkRing.mat.opacity = state.inkAlpha;
    }

    // 更新当前所在世界铭牌
    const curTid = findTileAt(state.roamX, state.roamZ, 0.5);
    if (curTid >= 0 && curTid !== state.currentTileId) {
      state.currentTileId = curTid;
    }
    if (elRoamPlace && state.currentTileId >= 0) {
      const lore = WORLD_LORE[state.currentTileId];
      const stamped = state.collectedSeals.has(state.currentTileId);
      elRoamPlace.textContent = `${lore.name} · ${lore.spirit}${stamped ? ' (已钤印)' : ' (靠近采仙气)'}`;
    }

    trailSystem.updateRoam(dt, state.liveClock);
    life.update(dt, H.target);
  }

  // ---- 统一交互相机控制器 (支持巡礼模式叠加 360° 轨道/缩放/平移，以及漫游模式丝滑跟拍/全景切换) ----
  let lastHazeKey = -1;
  function applyInteractiveCamera(dt, ctx) {
    const DEG = Math.PI / 180;
    if (state.mode === 'film') {
      const c = evalCam(state.filmTime);
      const dx = c.pos[0] - c.tgt[0];
      const dy = c.pos[1] - c.tgt[1];
      const dz = c.pos[2] - c.tgt[2];
      const baseDist = Math.hypot(dx, dy, dz);
      const baseHoriz = Math.hypot(dx, dz) || 1e-5;
      const baseYaw = Math.atan2(dx, dz);
      const basePitchDeg = Math.atan2(dy, baseHoriz) / DEG;

      const finalYaw = baseYaw + state.orbitYawOff;
      lastFilmYaw = finalYaw;
      const finalPitch = clamp(basePitchDeg + state.orbitPitchOff, 19.5, 76.0) * DEG;
      const finalDist = clamp(baseDist * state.orbitZoom, 11.5, 192.0);

      const tx = c.tgt[0] + state.panX;
      const ty = c.tgt[1];
      const tz = c.tgt[2] + state.panZ;

      ctx.target.set(tx, ty, tz);
      ctx.camera.position.set(
        tx + Math.sin(finalYaw) * Math.cos(finalPitch) * finalDist,
        ty + Math.sin(finalPitch) * finalDist,
        tz + Math.cos(finalYaw) * Math.cos(finalPitch) * finalDist,
      );
      if (Math.abs(state.orbitYawOff) > 0.01 || Math.abs(state.orbitPitchOff) > 0.2 || Math.abs(state.orbitZoom - 1) > 0.02) {
        guardCameraEye(ctx.camera.position);
      }
      if (ctx.camera.near !== 1.0) { ctx.camera.near = 1.0; ctx.camera.updateProjectionMatrix(); }
      ctx.camera.lookAt(ctx.target);

      const hasManualOffset = Math.hypot(state.panX, state.panZ) > 0.2 || Math.abs(state.orbitZoom - 1) > 0.05;
      if (hasManualOffset) {
        ctx.setFocus(tx, ty + 0.6, tz);
      } else {
        ctx.setFocus(c.focus[0], c.focus[1], c.focus[2]);
      }

      const wideW = clamp((finalDist - 26) / 115, 0, 1);
      ctx.post.o.focusBand = lerp(0.38, 0.86, wideW);
      ctx.post.o.ramp = lerp(0.34, 0.24, wideW);
      ctx.post.o.maxBlur = lerp(14.8, 5.0, wideW);
      if (Math.abs(wideW - lastHazeKey) > 0.008) {
        lastHazeKey = wideW;
        ctx.post.o.hazeStart = lerp(38.0, 150.0, wideW);
        ctx.post.o.hazeEnd = lerp(115.0, 295.0, wideW);
        ctx.post.apply();
      }
      ctx.fitShadow(ctx.lights, ctx.target);
    } else {
      const k = 1 - Math.exp(-Math.max(0.001, dt) * 9);
      const wantYaw = state.roamOverview ? 0.0 : state.wantRoamYaw;
      const wantPitch = state.roamOverview ? 52.5 : state.wantRoamPitch;
      const wantDist = state.roamOverview ? 156.0 : state.wantRoamDist;
      const wantLx = state.roamOverview ? 0.0 : state.roamX;
      const wantLz = state.roamOverview ? -0.4 : state.roamZ;

      const dYaw = Math.atan2(Math.sin(wantYaw - state.roamCamYaw), Math.cos(wantYaw - state.roamCamYaw));
      state.roamCamYaw += dYaw * k;
      state.roamCamPitch = lerp(state.roamCamPitch, wantPitch, k);
      state.roamCamDist = lerp(state.roamCamDist, wantDist, k);
      state.roamLookX = lerp(state.roamLookX, wantLx, k);
      state.roamLookZ = lerp(state.roamLookZ, wantLz, k);

      const pit = state.roamCamPitch * DEG;
      const ty = lerp(TILE_TOP_Y + 1.55, 0.95, clamp((state.roamCamDist - 30) / 110, 0, 1));
      ctx.target.set(state.roamLookX, ty, state.roamLookZ);
      ctx.camera.position.set(
        state.roamLookX + Math.sin(state.roamCamYaw) * Math.cos(pit) * state.roamCamDist,
        ty + Math.sin(pit) * state.roamCamDist,
        state.roamLookZ + Math.cos(state.roamCamYaw) * Math.cos(pit) * state.roamCamDist,
      );
      guardCameraEye(ctx.camera.position);
      if (ctx.camera.near !== 1.0) { ctx.camera.near = 1.0; ctx.camera.updateProjectionMatrix(); }
      ctx.camera.lookAt(ctx.target);
      ctx.setFocus(
        state.roamOverview ? 0 : state.roamX,
        TILE_TOP_Y + 1.55,
        state.roamOverview ? 0 : state.roamZ,
      );

      const wideW = clamp((state.roamCamDist - 25) / 115, 0, 1);
      ctx.post.o.focusBand = lerp(0.39, 0.86, wideW);
      ctx.post.o.ramp = lerp(0.34, 0.24, wideW);
      ctx.post.o.maxBlur = lerp(14.5, 5.0, wideW);
      if (Math.abs(wideW - lastHazeKey) > 0.008) {
        lastHazeKey = wideW;
        ctx.post.o.hazeStart = lerp(38.0, 150.0, wideW);
        ctx.post.o.hazeEnd = lerp(115.0, 295.0, wideW);
        ctx.post.apply();
      }
      ctx.fitShadow(ctx.lights, ctx.target);
    }
  }

  return {
    state,
    HERO_R,
    worlds,
    stepInteractive,
    applyInteractiveCamera,
    switchMode,
    seekFilmTo,
    toggleAtlas,
    isBlockedAt,
    resolveRoamCollisions,
    computeRoamPath,
    snapToNearestFreeSpot,
    setRoamClickTarget,
  };
}
