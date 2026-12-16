import * as THREE from 'three';
import { buildAtlas, tileRect, tileCanvas, TILE } from './textures.js';
import { BLOCKS, B, RARES, isSolid, topicBlocks } from './blocks.js';
import { World, SX, SY, SZ, CH, WATER, buildChunk, singleBlockGeometry, raycast } from './world.js';
import { sfx, setSound } from './audio.js';

const $ = s => document.querySelector(s);
const SAVE_KEY = 'somaforge-world-v1', SET_KEY = 'somaforge-settings-v1';
const DOK_INFO = {
  1: { name:'Recall', blurb:'Remember a fact, term, or structure.' },
  2: { name:'Apply', blurb:'Use a concept: compare, classify, or explain a relationship.' },
  3: { name:'Analyze', blurb:'Reason through a scenario that takes more than one step.' },
  4: { name:'Extend', blurb:'Connect ideas across systems or carry them to a new situation.' },
};

/* ---------------- settings (device only, no personal data) ---------------- */
const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const settings = Object.assign({ reducedMotion: mqReduce.matches, sound: true, announce: true, sensitivity: 1, quality: 'high' },
  JSON.parse(localStorage.getItem(SET_KEY) || '{}'));
function saveSettings(){ localStorage.setItem(SET_KEY, JSON.stringify(settings)); applySettings(); }
function applySettings(){
  document.body.classList.toggle('rm', !!settings.reducedMotion);
  setSound(settings.sound);
  if (renderer) {
    renderer.setPixelRatio(settings.quality==='high' ? Math.min(devicePixelRatio, 2) : 1);
    renderer.shadowMap.enabled = settings.quality==='high';
    sun.castShadow = settings.quality==='high';
    scene.fog.far = settings.quality==='high' ? 120 : 75;
    chunkMeshes.forEach(m => { if (m.solid) m.solid.material.needsUpdate = true; });
  }
}

/* ---------------- game state ---------------- */
let state = null; // saved progress
function freshState(){
  return { v:1, seed: (Math.random()*1e9)|0, edits:[], inv:{}, selected:null, streak:0, best:0, earned:0, placed:0,
    stats:{1:[0,0],2:[0,0],3:[0,0],4:[0,0]}, mastered:[], review:[], qCount:0, questsDone:[], rareTurn:0, pos:null, subject:null, focus:'all' };
}
function loadState(){ try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v===1) return s; } catch(e){} return null; }
let saveTimer = null;
function save(){ clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 800); }
function saveNow(){
  if (!state || !world) return;
  state.edits = [...world.edits].map(([i,id]) => [i, id, world.placed.has(i) ? 1 : 0]);
  state.pos = [player.pos.x, player.pos.y, player.pos.z, yaw, pitch];
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch(e) { toast('Could not save progress on this device (storage is full).'); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

/* ---------------- card banks ---------------- */
let bank = null, pools = null, masteredSet = new Set();
const bankCache = {};
function loadScript(src){ return new Promise((res, rej) => { const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>rej(new Error(src)); document.head.appendChild(s); }); }
async function loadBank(subject){
  if (bankCache[subject]) return bankCache[subject];
  window.SOMAFORGE_BANK = window.SOMAFORGE_BANK || {};
  if (!window.SOMAFORGE_BANK[subject]) await loadScript(`data/${subject}-cards.js`);
  const b = window.SOMAFORGE_BANK[subject];
  // DOK 4 items live in their own file so they can be added without touching the main banks.
  const extra = (window.SOMAFORGE_DOK4 && window.SOMAFORGE_DOK4[subject]) || [];
  if (extra.length && !b._dok4) {
    const ti = b.topics.length; b.topics.push({ m:'DOK 4 Extended thinking', t: 'DOK 4 Extended thinking', id:'dok4' });
    extra.forEach((c, i) => { if (Array.isArray(c.o) && c.o[c.c] !== undefined) b.cards.push({ t:ti, d:4, q:c.q, o:c.o, c:c.c, e:c.e||'', n:c.n, k:'dok4:'+(c.id||i), topicLabel:c.topic }); });
    b._dok4 = true;
  }
  b.topics.forEach((t, i) => { t.blocks = topicBlocks(t.t, t.id, i); });
  bankCache[subject] = b; return b;
}
function buildPools(){
  pools = {1:[],2:[],3:[],4:[]};
  const f = state.focus || 'all';
  bank.cards.forEach((c, i) => {
    const t = bank.topics[c.t];
    if (f !== 'all') { if (f.startsWith('m:') ? t.m !== f.slice(2) : t.id !== f.slice(2)) return; }
    if (pools[c.d]) pools[c.d].push(i);
  });
  for (const d in pools) shuffle(pools[d]);
}
function shuffle(a){ for (let i=a.length-1;i>0;i--){ const j=(Math.random()*(i+1))|0; [a[i],a[j]]=[a[j],a[i]]; } return a; }
function nextCard(dok){
  const p = pools[dok]; if (!p.length) return null;
  // Prefer cards not yet answered correctly; rotate through the shuffled pool.
  for (let tries=0; tries<p.length; tries++){ const i = p.shift(); p.push(i); if (!masteredSet.has(bank.cards[i].k)) return i; }
  const i = p.shift(); p.push(i); return i;
}
function dueReview(){
  const k = state.review.find(r => r.s === state.subject && r.due <= state.qCount);
  if (!k) return null; const i = bank.cards.findIndex(c => c.k === k.k); return i < 0 ? null : i;
}

/* ---------------- three.js scene ---------------- */
let seaTex, renderer, scene, camera, sun, hemi, atlasTex, solidMat, liquidMat, world, sky, clouds = [], highlight, handMesh, handScene, handCam;
const chunkMeshes = new Map();
const atlasCanvas = buildAtlas();

function initRenderer(){
  const canvas = $('#view');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;
  scene = new THREE.Scene();
  const horizon = new THREE.Color('#d7e7f2');
  scene.fog = new THREE.Fog(horizon, 30, 120);
  camera = new THREE.PerspectiveCamera(72, 1, 0.08, 500);
  hemi = new THREE.HemisphereLight('#dcecff', '#e8c6b4', 1.15); scene.add(hemi);
  sun = new THREE.DirectionalLight('#fff1dc', 2.1);
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left=-48; sc.right=48; sc.top=48; sc.bottom=-48; sc.near=1; sc.far=220;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  atlasTex = new THREE.CanvasTexture(atlasCanvas);
  atlasTex.magFilter = THREE.NearestFilter; atlasTex.minFilter = THREE.NearestFilter; atlasTex.generateMipmaps = false;
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  solidMat = new THREE.MeshLambertMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.5 });
  // Plasma: its own scrolling texture with world-space UVs, glossy so the sun glints on it
  seaTex = new THREE.CanvasTexture(tileCanvas('plasma')); seaTex.wrapS = seaTex.wrapT = THREE.RepeatWrapping; seaTex.magFilter = THREE.NearestFilter; seaTex.colorSpace = THREE.SRGBColorSpace;
  liquidMat = new THREE.MeshPhongMaterial({ map: seaTex, vertexColors: true, transparent: true, opacity: 0.74, depthWrite: false, side: THREE.DoubleSide, specular: new THREE.Color('#fff2d0'), shininess: 90 });
  const seaMat = new THREE.MeshPhongMaterial({ map: seaTex, transparent: true, opacity: 0.92, depthWrite: false, specular: new THREE.Color('#fff2d0'), shininess: 90 });
  const ring = [[-300, -300, 600+SX, 300], [-300, SZ, 600+SX, 300], [-300, 0, 300, SZ], [SX, 0, 300, SZ]];
  for (const [x, z, w, d] of ring){ const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI/2);
    const uv = g.attributes.uv; for (let i=0;i<uv.count;i++) uv.setXY(i, uv.getX(i)*w, uv.getY(i)*d);
    const m = new THREE.Mesh(g, seaMat); m.position.set(x + w/2, WATER + 0.88, z + d/2); m.receiveShadow = true; scene.add(m); }

  // Sky dome with a soft gradient and sun glow
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top:{value:new THREE.Color('#5d9fd6')}, mid:{value:new THREE.Color('#a9cfee')}, bottom:{value:horizon}, sunDir:{value:new THREE.Vector3(0.5,0.6,0.3).normalize()} },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vDir;
      void main(){ float h = vDir.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : bottom; c = mix(bottom, c, smoothstep(-0.05, 0.12, h));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0); c += vec3(1.0,0.9,0.7) * (pow(s, 400.0) * 1.6 + pow(s, 12.0) * 0.22);
        gl_FragColor = vec4(c, 1.0); }` });
  sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat); sky.renderOrder = -1; scene.add(sky);

  // Soft clouds
  const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.88, fog: false });
  for (let i=0;i<34;i++){
    const g = new THREE.Group();
    const n = 2+((Math.random()*3)|0);
    for (let k=0;k<n;k++){ const m = new THREE.Mesh(new THREE.BoxGeometry(6+Math.random()*10, 1.6, 4+Math.random()*7), cloudMat); m.position.set((Math.random()-0.5)*10, Math.random()*0.6, (Math.random()-0.5)*6); g.add(m); }
    g.position.set(Math.random()*260-66, 64+Math.random()*8, Math.random()*260-66); clouds.push(g); scene.add(g);
  }

  // Block outline
  highlight = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004,1.004,1.004)), new THREE.LineBasicMaterial({ color:'#142a36', transparent:true, opacity:0.75 }));
  highlight.visible = false; scene.add(highlight);

  // Held block, drawn in its own pass so it never clips into the world
  handScene = new THREE.Scene(); handCam = new THREE.PerspectiveCamera(50, 1, 0.01, 10);
  handScene.add(new THREE.HemisphereLight('#ffffff', '#c9a99a', 1.6));
  const dl = new THREE.DirectionalLight('#ffffff', 1.4); dl.position.set(1,2,1); handScene.add(dl);
  handMesh = new THREE.Mesh(new THREE.BufferGeometry(), solidMat); handScene.add(handMesh);

  window.addEventListener('resize', onResize); onResize();
}
function onResize(){
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  camera.aspect = w/h; camera.updateProjectionMatrix(); handCam.aspect = w/h; handCam.updateProjectionMatrix();
}

function chunkKey(cx, cz){ return cx + ',' + cz; }
function rebuildChunk(cx, cz){
  if (cx<0||cz<0||cx>=SX/CH||cz>=SZ/CH) return;
  const key = chunkKey(cx, cz), old = chunkMeshes.get(key);
  if (old){ for (const m of [old.solid, old.liquid]) if (m){ scene.remove(m); m.geometry.dispose(); } }
  const g = buildChunk(world, cx, cz), entry = {};
  if (g.solid){ entry.solid = new THREE.Mesh(g.solid, solidMat); entry.solid.castShadow = true; entry.solid.receiveShadow = true; scene.add(entry.solid); }
  if (g.liquid){ entry.liquid = new THREE.Mesh(g.liquid, liquidMat); entry.liquid.renderOrder = 2; entry.liquid.receiveShadow = true; scene.add(entry.liquid); }
  chunkMeshes.set(key, entry);
}
function rebuildAll(){ for (let cz=0; cz<SZ/CH; cz++) for (let cx=0; cx<SX/CH; cx++) rebuildChunk(cx, cz); }
function touchBlock(x, z){
  const cx = Math.floor(x/CH), cz = Math.floor(z/CH); rebuildChunk(cx, cz);
  if (x%CH===0) rebuildChunk(cx-1, cz); if (x%CH===CH-1) rebuildChunk(cx+1, cz);
  if (z%CH===0) rebuildChunk(cx, cz-1); if (z%CH===CH-1) rebuildChunk(cx, cz+1);
}

/* ---------------- player ---------------- */
const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), onGround: false, fly: false, inLiquid: false };
let yaw = 0, pitch = 0, bob = 0, stepT = 0;
const HALF = 0.3, HEIGHT = 1.75, EYE = 1.6;
function collides(p){
  const x0=Math.floor(p.x-HALF), x1=Math.floor(p.x+HALF), y0=Math.floor(p.y), y1=Math.floor(p.y+HEIGHT-0.001), z0=Math.floor(p.z-HALF), z1=Math.floor(p.z+HALF);
  for (let y=y0;y<=y1;y++) for (let z=z0;z<=z1;z++) for (let x=x0;x<=x1;x++){
    if (x<0||z<0||x>=SX||z>=SZ) return true; // invisible wall at the island edge
    if (isSolid(world.get(x,y,z))) return true;
  }
  return false;
}
function moveAxis(axis, amt){
  if (!amt) return false;
  const p = player.pos; const steps = Math.ceil(Math.abs(amt)/0.2), d = amt/steps;
  for (let i=0;i<steps;i++){ p[axis]+=d; if (collides(p)){ p[axis]-=d; return true; } }
  return false;
}
function spawn(){
  const cx = SX/2|0, cz = SZ/2|0; let best = null;
  for (let r=0;r<30 && !best;r++) for (let dz=-r;dz<=r && !best;dz++) for (let dx=-r;dx<=r;dx++){
    const x=cx+dx, z=cz+dz, y=world.surfaceY(x,z); if (y>WATER && world.get(x,y,z)===B.EPI && [1,2,3,4,5].every(k=>world.get(x,y+k,z)===0)){ best=[x+0.5,y+1.01,z+0.5]; break; }
  }
  best = best || [cx+0.5, SY-2, cz+0.5]; player.pos.set(...best); player.vel.set(0,0,0); yaw = Math.PI*0.75; pitch = -0.15;
}

/* ---------------- input ---------------- */
const keys = new Set();
let pointerLocked = false, playing = false;
const GAME_KEYS = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight']);
function anyDialogOpen(){ return !!document.querySelector('dialog[open]'); }
function worldHasFocus(){ return pointerLocked || document.activeElement === $('#view'); }

document.addEventListener('keydown', e => {
  if (!playing || anyDialogOpen()) return;
  const inField = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '');
  if (inField) return;
  if (e.code === 'KeyQ' || e.code === 'KeyE') { e.preventDefault(); openQuestion(); return; }
  if (e.code === 'KeyB') { e.preventDefault(); openGoals(); return; }
  if (e.code === 'KeyH' || e.key === '?') { e.preventDefault(); openDialog('#dlg-help'); return; }
  if (e.code === 'KeyM' || (e.code === 'Escape' && !pointerLocked)) { e.preventDefault(); openMenu(); return; }
  if (!worldHasFocus()) return;
  if (GAME_KEYS.has(e.code)) { e.preventDefault(); keys.add(e.code); if (/^Arrow/.test(e.code)) $('#click-hint').hidden = true; }
  if (e.code === 'KeyF') { player.fly = !player.fly; player.vel.y = 0; toast(player.fly ? 'Flying on. Space rises, Shift lowers. Press F to land.' : 'Flying off.'); }
  if (e.code === 'Enter' || e.code === 'KeyK') { e.preventDefault(); placeBlock(); }
  if (e.code === 'Delete' || e.code === 'Backspace' || e.code === 'KeyJ') { e.preventDefault(); breakBlock(); }
  if (/^Digit[1-9]$/.test(e.code)) { const owned = ownedTypes(); const i = +e.code.slice(5)-1; if (owned[i]) selectBlock(owned[i]); }
  if (e.code === 'BracketRight' || e.code === 'Period') cycleSelected(1);
  if (e.code === 'BracketLeft' || e.code === 'Comma') cycleSelected(-1);
  if (e.code === 'KeyT') announceTarget(true);
});
document.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

const view = () => $('#view');
function bindPointer(){
  const v = view();
  v.addEventListener('mousedown', e => {
    if (!playing) return;
    $('#tip').hidden = true;
    if (!pointerLocked) { v.focus(); v.requestPointerLock?.(); return; }
    if (e.button === 0) breakBlock(); else if (e.button === 2) placeBlock();
  });
  v.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('pointerlockchange', () => { pointerLocked = document.pointerLockElement === v; $('#click-hint').hidden = pointerLocked || !playing; });
  document.addEventListener('mousemove', e => {
    if (!pointerLocked) return; const s = 0.0022 * settings.sensitivity;
    yaw -= e.movementX * s; pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * s));
  });
  v.addEventListener('wheel', e => { if (!playing) return; e.preventDefault(); cycleSelected(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  // Simple touch look for tablets: drag to look, tap to place, long press to break
  let tStart = null;
  v.addEventListener('touchstart', e => { const t=e.touches[0]; tStart={x:t.clientX,y:t.clientY,lx:t.clientX,ly:t.clientY,time:performance.now(),moved:false}; }, {passive:true});
  v.addEventListener('touchmove', e => { if(!tStart) return; const t=e.touches[0]; yaw -= (t.clientX-tStart.lx)*0.005; pitch=Math.max(-1.55,Math.min(1.55,pitch-(t.clientY-tStart.ly)*0.005)); tStart.lx=t.clientX; tStart.ly=t.clientY; if(Math.hypot(t.clientX-tStart.x,t.clientY-tStart.y)>10) tStart.moved=true; }, {passive:true});
  v.addEventListener('touchend', () => { if(!tStart) return; if(!tStart.moved){ (performance.now()-tStart.time>450)?breakBlock():placeBlock(); } tStart=null; });
}

/* ---------------- building ---------------- */
let target = null;
function updateTarget(){
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  target = raycast(world, camera.position, dir, 6.5);
  if (target){ highlight.visible = true; highlight.position.set(target.x+0.5, target.y+0.5, target.z+0.5); }
  else highlight.visible = false;
  const lbl = $('#target-label');
  const txt = target ? BLOCKS[target.id].name : '';
  if (lbl.textContent !== txt) lbl.textContent = txt;
  announceTarget(false);
}
let lastAnnounce = '', lastAnnounceT = 0;
function announceTarget(force){
  if (!settings.announce && !force) return;
  const now = performance.now();
  const msg = target ? `Facing ${BLOCKS[target.id].name}, ${Math.max(1, Math.round(target.dist))} ${Math.round(target.dist) > 1 ? 'blocks' : 'block'} away.` : 'Facing open air.';
  if (force || (msg !== lastAnnounce && now - lastAnnounceT > 1600)) { srSay(msg); lastAnnounce = msg; lastAnnounceT = now; }
}
function srSay(msg){ const el = $('#sr-status'); el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 30); }

function breakBlock(){
  if (!target) return;
  const { x, y, z, id } = target, blk = BLOCKS[id];
  if (blk.unbreakable) { toast('The basement membrane is the floor of the world. It cannot be broken.'); return; }
  const i = world.idx(x, y, z);
  const wasPlaced = world.placed.has(i);
  world.set(x, y, z, 0);
  // refill from neighbouring plasma so lakes stay level
  if (y <= WATER && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz]) => world.get(x+dx,y,z+dz)===B.PLASMA) || world.get(x,y+1,z)===B.PLASMA) world.set(x,y,z,B.PLASMA);
  world.edits.set(i, world.data[i]);
  if (wasPlaced) { world.placed.delete(i); addInv(id, 1); state.placed = Math.max(0, state.placed-1); }
  touchBlock(x, z); sfx.breakBlock(); burst(x, y, z, blk.color);
  srSay(wasPlaced ? `Picked up ${blk.name}. You now have ${state.inv[id]}.` : `Cleared ${blk.name}. Natural tissue cannot be collected. Answer questions to earn blocks.`);
  if (!wasPlaced && !state.clearTipShown) { state.clearTipShown = true; toast('Natural tissue can be cleared but not collected. Press Q to answer questions and earn blocks.'); }
  checkGoals(); renderHotbar(); save();
}
function placeBlock(){
  if (!target) return;
  const id = state.selected;
  if (!id || !state.inv[id]) { toast('You have no blocks yet. Press Q to answer a question and earn some.'); return; }
  const { px:x, py:y, pz:z } = target;
  if (!world.inBounds(x,y,z) || y >= SY-1) return;
  const cur = world.get(x,y,z); if (cur && cur !== B.PLASMA) return;
  world.set(x,y,z,id);
  if (collides(player.pos)) { world.set(x,y,z,cur); toast('You are standing there. Step back to place a block.'); return; }
  const i = world.idx(x,y,z); world.edits.set(i, id); world.placed.set(i, id);
  state.inv[id]--; state.placed++;
  if (!state.inv[id]) { delete state.inv[id]; const o = ownedTypes(); state.selected = o[0] || null; }
  touchBlock(x, z); sfx.place();
  srSay(`Placed ${BLOCKS[id].name}. ${state.inv[id] || 0} left.`);
  checkGoals(); renderHotbar(); save();
}

/* ---------------- particles ---------------- */
const particles = [];
const pGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
function burst(x, y, z, color){
  if (settings.reducedMotion) return;
  const mat = new THREE.MeshLambertMaterial({ color });
  for (let i=0;i<14;i++){
    const m = new THREE.Mesh(pGeo, mat); m.position.set(x+0.2+Math.random()*0.6, y+0.2+Math.random()*0.6, z+0.2+Math.random()*0.6);
    m.userData.v = new THREE.Vector3((Math.random()-0.5)*3, Math.random()*3+1, (Math.random()-0.5)*3); m.userData.life = 0.6+Math.random()*0.3;
    scene.add(m); particles.push(m);
  }
}
function updateParticles(dt){
  for (let i=particles.length-1;i>=0;i--){ const p=particles[i]; p.userData.life-=dt; p.userData.v.y-=14*dt; p.position.addScaledVector(p.userData.v, dt);
    if (p.userData.life<=0){ scene.remove(p); particles.splice(i,1); } }
}

/* ---------------- inventory and hotbar ---------------- */
function ownedTypes(){ return Object.keys(state.inv).map(Number).filter(id => state.inv[id] > 0).sort((a,b)=>a-b); }
function addInv(id, n){ state.inv[id] = (state.inv[id]||0) + n; if (!state.selected || !state.inv[state.selected]) state.selected = id; }
function selectBlock(id){ state.selected = id; renderHotbar(); setHand(); srSay(`Holding ${BLOCKS[id].name}, ${state.inv[id]} left.`); }
function cycleSelected(d){ const o = ownedTypes(); if (!o.length) return; let i = o.indexOf(state.selected); i = (i + d + o.length) % o.length; selectBlock(o[i]); }

const iconCache = {};
function blockIcon(id){
  if (iconCache[id]) return iconCache[id];
  const S = 48, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const [top, side] = BLOCKS[id].tiles, tr = tileRect(top), sr = tileRect(side);
  const draw = (r, m, shade) => { g.save(); g.setTransform(...m); g.drawImage(atlasCanvas, r.x, r.y, TILE, TILE, 0, 0, TILE, TILE); g.fillStyle=`rgba(20,20,40,${shade})`; g.fillRect(0,0,TILE,TILE); g.restore(); };
  const k = S/TILE/2*0.98;
  draw(tr, [k, k*0.5, -k, k*0.5, S/2, 1], 0);
  draw(sr, [k, k*0.5, 0, k, 0.5, S*0.25+0.5], 0.18);
  draw(sr, [k, -k*0.5, 0, k, S/2, S*0.5+0.5], 0.32);
  return iconCache[id] = c.toDataURL();
}
function renderHotbar(){
  const bar = $('#hotbar-list'); const owned = ownedTypes();
  bar.innerHTML = '';
  if (!owned.length) { bar.innerHTML = '<li class="empty">No blocks yet. Press <kbd>Q</kbd> to earn some.</li>'; }
  owned.forEach((id, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button'); b.type='button'; b.className = 'slot' + (BLOCKS[id].rare ? ' rare' : '');
    b.setAttribute('aria-pressed', String(id === state.selected));
    b.setAttribute('aria-label', `${BLOCKS[id].name}, ${state.inv[id]} ${state.inv[id]===1?'block':'blocks'}${i<9?`, key ${i+1}`:''}`);
    b.dataset.tip = `${BLOCKS[id].name}: ${BLOCKS[id].def}`;
    b.innerHTML = `<img src="${blockIcon(id)}" alt=""><span class="count" aria-hidden="true">${state.inv[id]}</span>${i<9?`<span class="key" aria-hidden="true">${i+1}</span>`:''}`;
    b.addEventListener('click', () => { selectBlock(id); view().focus(); });
    li.appendChild(b); bar.appendChild(li);
  });
  $('#hud-streak').textContent = state.streak;
  $('#hud-earned').textContent = state.earned;
  setHand();
}
let handId = -1;
function setHand(){
  const id = state && state.selected && state.inv[state.selected] ? state.selected : 0;
  if (id === handId) return; handId = id;
  handMesh.visible = !!id; if (id) { handMesh.geometry.dispose(); handMesh.geometry = singleBlockGeometry(id); }
}

/* ---------------- tooltips (hover or focus) ---------------- */
function bindTips(){
  const tip = $('#tip');
  const show = el => { tip.textContent = el.dataset.tip; tip.hidden = false; const r = el.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + r.width/2 - tip.offsetWidth/2)) + 'px';
    tip.style.top = Math.max(8, r.top - tip.offsetHeight - 10) + 'px'; };
  const hide = () => { tip.hidden = true; };
  document.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); if (el) show(el); });
  document.addEventListener('mouseout', e => { if (e.target.closest('[data-tip]')) hide(); });
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); el ? show(el) : hide(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
}

/* ---------------- toasts ---------------- */
function toast(msg, kind=''){
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; $('#toasts').appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 4200);
}

/* ---------------- dialogs ---------------- */
let returnFocus = null;
function openDialog(sel){
  const d = $(sel); if (d.open) return;
  if (document.pointerLockElement) document.exitPointerLock();
  keys.clear(); returnFocus = document.activeElement; d.showModal();
  const first = d.querySelector('[data-autofocus]') || d.querySelector('h2'); first?.focus();
}
function closeDialog(d){ d.close(); }
document.querySelectorAll('dialog').forEach(d => {
  d.addEventListener('close', () => { if (playing) view().focus(); else returnFocus?.focus(); });
  d.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeDialog(d)));
  d.addEventListener('click', e => { if (e.target === d) closeDialog(d); });
});

/* ---------------- questions ---------------- */
let current = null; // { idx, card, review }
function openQuestion(){
  if (!bank) return;
  showPick(); openDialog('#dlg-question');
}
function showPick(){
  $('#q-pick').hidden = false; $('#q-form').hidden = true; $('#q-feedback').hidden = true;
  const grid = $('#dok-grid'); grid.innerHTML = '';
  for (let d=1; d<=4; d++){
    const n = pools[d].length; const b = document.createElement('button'); b.type = 'button'; b.className = 'dok-btn dok' + d; b.disabled = !n;
    b.innerHTML = `<span class="dok-tag">DOK ${d}</span><span class="dok-name">${DOK_INFO[d].name}</span><span class="dok-blurb">${DOK_INFO[d].blurb}</span>` +
      `<span class="dok-reward">Earn ${d} ${d===1?'block':'blocks'}${d>=3?' and a chance at a rare block':''}</span>` +
      `<span class="dok-count">${n ? n.toLocaleString() + ' questions' : (d===4 ? 'Coming soon' : 'None in this focus')}</span>`;
    b.setAttribute('aria-label', `DOK ${d}, ${DOK_INFO[d].name}. ${DOK_INFO[d].blurb} Earn ${d} ${d===1?'block':'blocks'}. ${n ? n + ' questions available.' : (d===4 ? 'Coming soon.' : 'None in this focus.')}`);
    b.addEventListener('click', () => askCard(nextCard(d), false));
    grid.appendChild(b);
  }
  const r = dueReview(); const call = $('#review-callout');
  if (r !== null) { call.hidden = false; $('#review-text').textContent = `A question you missed earlier is ready for another try. It is DOK ${bank.cards[r].d}, so it earns ${bank.cards[r].d} ${bank.cards[r].d===1?'block':'blocks'}.`; $('#btn-review').onclick = () => askCard(r, true); }
  else call.hidden = true;
  $('#q-title').focus();
}
function askCard(idx, review){
  if (idx === null || idx === undefined) return;
  const card = bank.cards[idx]; current = { idx, card, review };
  const topic = bank.topics[card.t];
  $('#q-pick').hidden = true; $('#q-feedback').hidden = true; $('#q-form').hidden = false;
  $('#q-meta').textContent = `${review ? 'Review · ' : ''}DOK ${card.d} ${DOK_INFO[card.d].name} · ${card.topicLabel || topic.t}`;
  $('#q-text').textContent = card.q;
  const box = $('#q-options'); box.innerHTML = '';
  // shuffle display order, keep track of the original index
  current.order = shuffle(card.o.map((_, i) => i));
  current.order.forEach((oi, k) => {
    const id = 'opt-' + k; const wrap = document.createElement('div'); wrap.className = 'opt';
    wrap.innerHTML = `<input type="radio" name="answer" id="${id}" value="${oi}" required><label for="${id}"><span class="letter" aria-hidden="true">${'ABCD'[k]}</span><span></span></label>`;
    wrap.querySelector('label span:last-child').textContent = card.o[oi];
    box.appendChild(wrap);
  });
  $('#q-error').textContent = '';
  $('#q-text').focus();
}
$('#q-form')?.addEventListener('submit', e => {
  e.preventDefault();
  const sel = document.querySelector('input[name="answer"]:checked');
  if (!sel) { $('#q-error').textContent = 'Choose an answer first.'; document.querySelector('input[name="answer"]').focus(); return; }
  grade(+sel.value);
});
function grade(choice){
  const { card, review } = current; const ok = choice === card.c; const d = card.d;
  state.qCount++; state.stats[d][1]++;
  const fbT = $('#fb-title'), fbR = $('#fb-reward'), fbE = $('#fb-expl');
  fbE.innerHTML = '';
  if (ok){
    state.stats[d][0]++; state.streak++; state.best = Math.max(state.best, state.streak);
    masteredSet.add(card.k); state.mastered = [...masteredSet];
    if (review) { const r = state.review.find(r => r.k === card.k); if (r) { if (r.box >= 2) state.review = state.review.filter(x => x !== r); else { r.box = 2; r.due = state.qCount + 10; } } }
    const reward = rewardFor(card);
    reward.forEach(id => addInv(id, 1)); state.earned += reward.length;
    const counts = {}; reward.forEach(id => counts[id] = (counts[id]||0)+1);
    const list = Object.entries(counts).map(([id, n]) => `${n} ${BLOCKS[id].name}`).join(', ');
    fbT.textContent = 'Correct!'; fbT.className = 'fb-ok';
    fbR.textContent = `You earned ${list}.`;
    const rare = reward.find(id => BLOCKS[id].rare);
    if (rare) { sfx.rare(); toast(`Rare block: ${BLOCKS[rare].name}!`, 'rare'); } else sfx.correct();
    if (state.streak > 0 && state.streak % 5 === 0) { const rb = nextRare(); addInv(rb, 1); state.earned++; fbR.textContent += ` Streak bonus for ${state.streak} in a row: 1 ${BLOCKS[rb].name}.`; toast(`${state.streak} in a row! Bonus ${BLOCKS[rb].name}.`, 'rare'); }
  } else {
    state.streak = 0;
    const r = state.review.find(r => r.k === card.k);
    if (r) { r.box = 1; r.due = state.qCount + 3; } else state.review.push({ k: card.k, s: state.subject, box: 1, due: state.qCount + 3 });
    fbT.textContent = 'Not quite.'; fbT.className = 'fb-no';
    fbR.textContent = `The correct answer is: ${card.o[card.c]}. This question will come back for review in a few turns.`;
    sfx.wrong();
  }
  const p = document.createElement('p'); p.textContent = card.e; fbE.appendChild(p);
  if (card.n && card.n.length === card.o.length){
    const h = document.createElement('h3'); h.textContent = 'About each choice'; fbE.appendChild(h);
    const ul = document.createElement('ul'); ul.className = 'notes';
    current.order.forEach((oi, k) => { const li = document.createElement('li'); if (oi === card.c) li.className = 'is-correct'; if (oi === choice) li.classList.add('is-chosen');
      const strong = document.createElement('strong'); strong.textContent = `${'ABCD'[k]}. ${card.o[oi]}${oi===card.c?' (correct)':''}${oi===choice&&!ok?' (your choice)':''}`;
      const sp = document.createElement('span'); sp.textContent = ' ' + card.n[oi]; li.append(strong, sp); ul.appendChild(li); });
    fbE.appendChild(ul);
  }
  $('#q-form').hidden = true; $('#q-feedback').hidden = false; $('#fb-title').focus();
  checkGoals(); renderHotbar(); save();
}
function nextRare(){ const id = RARES[state.rareTurn % RARES.length]; state.rareTurn++; return id; }
function rewardFor(card){
  const blocks = bank.topics[card.t].blocks || [B.DENSE]; const out = [];
  for (let i=0;i<card.d;i++) out.push(blocks[i % blocks.length]);
  if (card.d === 4) out[3] = nextRare();
  else if (card.d === 3 && Math.random() < 0.2) out[2] = nextRare();
  return out;
}
$('#btn-another')?.addEventListener('click', showPick);
$('#btn-build')?.addEventListener('click', () => closeDialog($('#dlg-question')));

/* ---------------- build goals ---------------- */
const GOALS = [
  { id:'skin', name:'Layers of the skin', why:'Skin has an epithelial surface (epidermis), a dense connective tissue dermis, and an adipose-rich hypodermis beneath it.', need:{ [B.EPI]:8, [B.DENSE]:6, [B.ADIPOSE]:6 } },
  { id:'longbone', name:'Long bone', why:'A long bone has a compact bone shaft, spongy bone inside its ends, and hyaline (articular) cartilage capping the joint surfaces.', need:{ [B.COMPACT]:10, [B.SPONGY]:6, [B.HYALINE]:4 } },
  { id:'joint', name:'Synovial joint', why:'Bone ends covered by articular hyaline cartilage, held in a capsule whose outer fibrous layer is dense connective tissue.', need:{ [B.COMPACT]:8, [B.HYALINE]:6, [B.DENSE]:6 } },
  { id:'heart', name:'Heart wall', why:'The thick middle layer (myocardium) is cardiac muscle; the inner lining (endocardium) and outer covering (epicardium) include epithelium and connective tissue.', need:{ [B.CARDIAC]:12, [B.EPI]:4, [B.DENSE]:4 } },
  { id:'nerve', name:'Peripheral nerve', why:'A nerve is a bundle of nerve fibers (axons) wrapped in connective tissue coverings; the outermost, the epineurium, is dense connective tissue.', need:{ [B.NERVE]:10, [B.DENSE]:4 } },
  { id:'disc', name:'Spine segment', why:'Vertebral bodies are bone, and the intervertebral discs between them have a tough fibrocartilage ring (annulus fibrosus).', need:{ [B.COMPACT]:6, [B.FIBRO]:8 } },
  { id:'vessel', name:'Artery wall', why:'The middle layer of an artery wall (tunica media) is mostly smooth muscle, lined on the inside by endothelium, a simple squamous epithelium. Blood fills the lumen.', need:{ [B.SMOOTH]:10, [B.EPI]:4, [B.BLOOD]:6 } },
  { id:'ear', name:'External ear', why:'The flexible auricle of the ear is supported by elastic cartilage and covered by skin.', need:{ [B.ELASTIC]:8, [B.EPI]:4 } },
];
function placedCounts(){ const c = {}; for (const id of world.placed.values()) c[id] = (c[id]||0)+1; return c; }
function checkGoals(){
  const c = placedCounts();
  for (const g of GOALS){
    if (state.questsDone.includes(g.id)) continue;
    if (Object.entries(g.need).every(([id, n]) => (c[id]||0) >= n)){
      state.questsDone.push(g.id); const rb = nextRare(); addInv(rb, 2); state.earned += 2;
      sfx.quest(); toast(`Build goal complete: ${g.name}! You earned 2 ${BLOCKS[rb].name}.`, 'rare'); srSay(`Build goal complete: ${g.name}.`);
    }
  }
}
function openGoals(){
  const c = placedCounts(); const list = $('#goal-list'); list.innerHTML = '';
  GOALS.forEach(g => {
    const done = state.questsDone.includes(g.id);
    const li = document.createElement('li'); li.className = 'goal' + (done ? ' done' : '');
    const reqs = Object.entries(g.need).map(([id, n]) => { const have = Math.min(c[id]||0, n);
      return `<li><img src="${blockIcon(+id)}" alt=""><span>${BLOCKS[id].name}</span><progress max="${n}" value="${have}" aria-label="${BLOCKS[id].name} placed"></progress><span class="frac">${have} of ${n}</span></li>`; }).join('');
    li.innerHTML = `<h3>${g.name}${done ? ' <span class="badge">Complete</span>' : ''}</h3><p class="why"></p><ul class="reqs">${reqs}</ul>`;
    li.querySelector('.why').textContent = g.why; list.appendChild(li);
  });
  openDialog('#dlg-goals');
}

/* ---------------- menu, settings, stats ---------------- */
function openMenu(){
  const s = state.stats; const tb = $('#stats-body'); tb.innerHTML = '';
  for (let d=1; d<=4; d++){ const [c, a] = s[d]; const tr = document.createElement('tr'); tr.innerHTML = `<th scope="row">DOK ${d} ${DOK_INFO[d].name}</th><td>${c}</td><td>${a}</td><td>${a ? Math.round(c/a*100)+'%' : 'none yet'}</td>`; tb.appendChild(tr); }
  $('#stat-summary').textContent = `Blocks earned: ${state.earned}. Blocks placed now: ${world.placed.size}. Best streak: ${state.best}. Build goals complete: ${state.questsDone.length} of ${GOALS.length}. Questions waiting for review: ${state.review.filter(r=>r.s===state.subject).length}.`;
  syncSettingsForm(); openDialog('#dlg-menu');
}
function syncSettingsForm(){
  document.querySelectorAll('[data-setting]').forEach(el => { const k = el.dataset.setting; if (el.type === 'checkbox') el.checked = !!settings[k]; else el.value = settings[k]; });
}
document.querySelectorAll('[data-setting]').forEach(el => el.addEventListener('change', () => {
  const k = el.dataset.setting; settings[k] = el.type === 'checkbox' ? el.checked : (el.type === 'range' ? +el.value : el.value); saveSettings();
  document.querySelectorAll(`[data-setting="${k}"]`).forEach(o => { if (o !== el) { if (o.type==='checkbox') o.checked = el.checked; else o.value = el.value; } });
}));
$('#btn-newworld')?.addEventListener('click', () => {
  const b = $('#btn-newworld');
  if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Press again to confirm: erase this world'; return; }
  const keep = { inv: state.inv, stats: state.stats, best: state.best, earned: state.earned, mastered: state.mastered, review: state.review, questsDone: [], subject: state.subject, focus: state.focus, rareTurn: state.rareTurn };
  // Blocks you placed come back to your inventory before the world resets.
  for (const id of world.placed.values()) keep.inv[id] = (keep.inv[id]||0) + 1;
  state = Object.assign(freshState(), keep); b.dataset.confirm = ''; b.textContent = 'Start a new world';
  startWorld(); closeDialog($('#dlg-menu')); toast('New world ready. Your blocks came with you.');
});
$('#btn-switch')?.addEventListener('click', () => { saveNow(); closeDialog($('#dlg-menu')); playing = false; showStart(); });

/* ---------------- start screen ---------------- */
function showStart(){
  $('#hud').hidden = true; $('#start').hidden = false; $('#click-hint').hidden = true;
  view().tabIndex = -1; view().setAttribute('aria-hidden', 'true');
  const s = state && state.subject; if (s) { const r = document.querySelector(`input[name="subject"][value="${s}"]`); if (r) { r.checked = true; chooseSubject(s); } }
  $('#start h1').focus();
}
async function chooseSubject(subject){
  $('#btn-play').disabled = true; $('#focus').disabled = true;
  $('#load-status').textContent = `Loading ${subject} questions…`;
  try { bank = await loadBank(subject); }
  catch (e) { $('#load-status').textContent = 'The question file could not be loaded. Check that the data folder sits next to this page.'; return; }
  const sel = $('#focus'); sel.innerHTML = '<option value="all">All topics</option>';
  const mods = [...new Set(bank.topics.map(t => t.m))];
  mods.forEach(m => { const og = document.createElement('optgroup'); og.label = m;
    const all = document.createElement('option'); all.value = 'm:' + m; all.textContent = `All of ${m}`; og.appendChild(all);
    bank.topics.filter(t => t.m === m).forEach(t => { const o = document.createElement('option'); o.value = 't:' + t.id; o.textContent = t.t; og.appendChild(o); });
    sel.appendChild(og); });
  const saved = state && state.subject === subject ? state.focus : 'all';
  sel.value = [...sel.options].some(o => o.value === saved) ? saved : 'all';
  sel.disabled = false; $('#btn-play').disabled = false;
  $('#load-status').textContent = `${bank.cards.length.toLocaleString()} ${subject} questions ready.`;
  updatePoolInfo();
}
function updatePoolInfo(){
  if (!bank) return; const f = $('#focus').value; const c = {1:0,2:0,3:0,4:0};
  bank.cards.forEach(card => { const t = bank.topics[card.t]; if (f !== 'all' && (f.startsWith('m:') ? t.m !== f.slice(2) : t.id !== f.slice(2))) return; c[card.d]++; });
  $('#pool-info').textContent = `In this focus: DOK 1 ${c[1]}, DOK 2 ${c[2]}, DOK 3 ${c[3]}, DOK 4 ${c[4] || 'coming soon'}.`;
}
document.querySelectorAll('input[name="subject"]').forEach(r => r.addEventListener('change', () => chooseSubject(r.value)));
$('#focus')?.addEventListener('change', updatePoolInfo);
$('#btn-play')?.addEventListener('click', () => {
  const subject = document.querySelector('input[name="subject"]:checked')?.value; if (!subject || !bank) return;
  if (!state) state = loadState() || freshState();
  state.subject = subject; state.focus = $('#focus').value;
  masteredSet = new Set(state.mastered || []);
  buildPools();
  $('#start').hidden = true; $('#hud').hidden = false; $('#hud-subject').textContent = subject === 'anatomy' ? 'Anatomy' : 'Physiology';
  startWorld();
  view().tabIndex = 0; view().removeAttribute('aria-hidden');
  playing = true; $('#click-hint').hidden = false; setTimeout(() => { $('#click-hint').hidden = true; }, 9000); renderHotbar(); view().focus();
  if (!state.welcomed) { state.welcomed = true; setTimeout(() => openDialog('#dlg-help'), 300); }
  save();
});

/* ---------------- world lifecycle ---------------- */
function startWorld(){
  world = new World(state.seed); world.generate(); world.applyEdits(state.edits || []);
  chunkMeshes.forEach(e => { for (const m of [e.solid, e.liquid]) if (m) { scene.remove(m); m.geometry.dispose(); } }); chunkMeshes.clear();
  rebuildAll();
  if (state.pos) { player.pos.set(state.pos[0], state.pos[1], state.pos[2]); yaw = state.pos[3]; pitch = state.pos[4]; if (collides(player.pos)) spawn(); }
  else spawn();
}

/* ---------------- main loop ---------------- */
const clock = new THREE.Clock(); let sunAngle = 0.9;
function tick(){
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!world) { renderer.clear(); return; }
  if (playing && !anyDialogOpen()) stepPlayer(dt);
  // camera
  const bobY = (!settings.reducedMotion && player.onGround) ? Math.sin(bob)*0.045 : 0;
  camera.position.set(player.pos.x, player.pos.y + EYE + bobY, player.pos.z);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  // sky and light follow the player
  if (!settings.reducedMotion) sunAngle += dt * 0.004;
  const sd = new THREE.Vector3(Math.cos(sunAngle)*0.6, 0.62 + Math.sin(sunAngle*0.5)*0.1, Math.sin(sunAngle)*0.5).normalize();
  sky.position.copy(camera.position); sky.material.uniforms.sunDir.value.copy(sd);
  sun.position.copy(player.pos).addScaledVector(sd, 90); sun.target.position.copy(player.pos);
  if (!settings.reducedMotion) for (const c of clouds){ c.position.x += dt*1.2; if (c.position.x > 200) c.position.x = -70; }
  updateParticles(dt);
  if (!settings.reducedMotion) { seaTex.offset.x += dt*0.05; seaTex.offset.y += dt*0.03; }
  if (playing) updateTarget();
  renderer.clear(); renderer.render(scene, camera);
  // held block
  if (playing && handMesh.visible){
    renderer.clearDepth();
    const sway = settings.reducedMotion ? 0 : Math.sin(bob*0.5)*0.015;
    handMesh.position.set(0.55 + sway, -0.48 + Math.abs(sway), -1.05); handMesh.rotation.set(0.25, -0.6, 0.05); handMesh.scale.setScalar(0.5);
    renderer.render(handScene, handCam);
  }
}
function stepPlayer(dt){
  const f = (keys.has('KeyW')?1:0) - (keys.has('KeyS')?1:0), s = (keys.has('KeyD')?1:0) - (keys.has('KeyA')?1:0);
  const look = 2.2 * dt; if (keys.has('ArrowLeft')) yaw += look; if (keys.has('ArrowRight')) yaw -= look;
  if (keys.has('ArrowUp')) pitch = Math.min(1.55, pitch + look*0.7); if (keys.has('ArrowDown')) pitch = Math.max(-1.55, pitch - look*0.7);
  const feet = world.get(Math.floor(player.pos.x), Math.floor(player.pos.y+0.4), Math.floor(player.pos.z));
  player.inLiquid = feet === B.PLASMA;
  const speed = player.fly ? 11 : (player.inLiquid ? 3 : 5.4);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  let mx = fx*f + rx*s, mz = fz*f + rz*s; const len = Math.hypot(mx, mz) || 1; mx = mx/len*speed*(f||s?1:0); mz = mz/len*speed*(f||s?1:0);
  const acc = player.onGround || player.fly ? 14 : 4;
  player.vel.x += (mx - player.vel.x) * Math.min(1, acc*dt); player.vel.z += (mz - player.vel.z) * Math.min(1, acc*dt);
  if (player.fly){
    const up = (keys.has('Space')?1:0) - ((keys.has('ShiftLeft')||keys.has('ShiftRight'))?1:0); player.vel.y += (up*9 - player.vel.y) * Math.min(1, 10*dt);
  } else if (player.inLiquid){
    player.vel.y -= 8*dt; if (keys.has('Space')) player.vel.y = Math.min(player.vel.y + 22*dt, 3.2); player.vel.y = Math.max(player.vel.y, -3);
  } else {
    player.vel.y -= 26*dt; if (keys.has('Space') && player.onGround) player.vel.y = 8.6;
  }
  moveAxis('x', player.vel.x*dt) && (player.vel.x = 0);
  moveAxis('z', player.vel.z*dt) && (player.vel.z = 0);
  const hitY = moveAxis('y', player.vel.y*dt);
  player.onGround = hitY && player.vel.y < 0; if (hitY) player.vel.y = 0;
  const moving = Math.hypot(player.vel.x, player.vel.z) > 0.5 && player.onGround;
  if (moving){ bob += dt*10; stepT += dt; if (stepT > 0.38){ stepT = 0; sfx.step(); } }
  if (player.pos.y < -10) spawn();
}

/* ---------------- boot ---------------- */
initRenderer(); applySettings(); bindPointer(); bindTips();
requestAnimationFrame(tick);
state = loadState();
// a gentle flyover behind the start screen
(function preview(){ const s = state || freshState(); world = new World(s.seed); world.generate(); world.applyEdits(s.edits||[]); rebuildAll();
  spawn(); player.pos.y += 14; pitch = -0.35; })();
showStart();
