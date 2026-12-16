import * as THREE from 'three';
import { BLOCKS, B, isOpaque, isSolid } from './blocks.js';
import { COLS, ROWS, TILE } from './textures.js';

export const SX = 128, SZ = 128, SY = 48, CH = 16, WATER = 14;

function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function makeNoise(seed){
  const r=mulberry(seed), P=new Float32Array(256*256);for(let i=0;i<P.length;i++)P[i]=r();
  const s=t=>t*t*(3-2*t);
  const v=(x,y)=>{const xi=Math.floor(x),yi=Math.floor(y),xf=s(x-xi),yf=s(y-yi);
    const g=(a,b)=>P[((a&255)<<8)|(b&255)];
    const a=g(xi,yi),b=g(xi+1,yi),c=g(xi,yi+1),d=g(xi+1,yi+1);
    return a+(b-a)*xf+(c-a)*yf+(a-b-c+d)*xf*yf;};
  return (x,y,oct=4)=>{let t=0,amp=1,f=1,n=0;for(let i=0;i<oct;i++){t+=v(x*f,y*f)*amp;n+=amp;amp*=0.5;f*=2;}return t/n;};
}

export class World {
  constructor(seed){ this.seed=seed; this.data=new Uint8Array(SX*SY*SZ); this.edits=new Map(); this.placed=new Map(); }
  idx(x,y,z){return x+SX*(z+SZ*y);}
  inBounds(x,y,z){return x>=0&&y>=0&&z>=0&&x<SX&&y<SY&&z<SZ;}
  get(x,y,z){ if(!this.inBounds(x,y,z)) return y<0?B.BASEMENT:0; return this.data[this.idx(x,y,z)]; }
  set(x,y,z,id){ this.data[this.idx(x,y,z)]=id; }
  generate(){
    const n1=makeNoise(this.seed), n2=makeNoise(this.seed+17), n3=makeNoise(this.seed+33), r=mulberry(this.seed+99);
    const heights=new Int16Array(SX*SZ);
    for(let z=0;z<SZ;z++)for(let x=0;x<SX;x++){
      const base=n1(x*0.025,z*0.025,4), mtn=n2(x*0.012,z*0.012,3);
      // keep the edges gently lower so the world reads as an island
      const dx=(x-SX/2)/(SX/2), dz=(z-SZ/2)/(SZ/2), edge=Math.max(0,Math.hypot(dx,dz)-0.72)*22;
      let h=Math.round(8+base*15+Math.max(0,mtn-0.52)*70-edge);
      h=Math.max(3,Math.min(SY-6,h)); heights[x+z*SX]=h;
      for(let y=0;y<=h;y++){
        let id; const d=h-y;
        if(y===0) id=B.BASEMENT;
        else if(h>=34) id = d===0 && h>=38 ? B.HYALINE : B.COMPACT;          // ivory bone peaks, glassy cartilage caps
        else if(h<WATER) id = d<2 ? B.DENSE : B.COMPACT;   // lake beds
        else if(h<=WATER+1) id = d<3 ? B.ADIPOSE : (d<5 ? B.DENSE : B.COMPACT); // yellow adipose shores
        else if(d===0) id=B.EPI;                     // the body's layers, top down: epidermis
        else if(d<=2) id=B.DENSE;                    // dermis
        else if(d<=4) id=B.ADIPOSE;                  // hypodermis
        else if(d<=7) id=B.SKEL;                     // skeletal muscle
        else id = (n3(x*0.09+y*0.31,z*0.09,2)>0.6 || y<4) ? B.SPONGY : B.COMPACT; // bone
        this.set(x,y,z,id);
      }
      for(let y=h+1;y<=WATER;y++) this.set(x,y,z,B.PLASMA);
    }
    // Neuron trees: an axon trunk with a dendrite canopy
    for(let i=0;i<120;i++){
      const x=4+Math.floor(r()*(SX-8)), z=4+Math.floor(r()*(SZ-8)), h=heights[x+z*SX];
      if(h<=WATER+1||h>=32||this.get(x,h,z)!==B.EPI) continue;
      if(this.get(x,h+1,z)!==0) continue;
      if(Math.hypot(x-SX/2,z-SZ/2)<9) continue; // keep the spawn clearing open
      const th=4+Math.floor(r()*3);
      for(let y=1;y<=th;y++) this.set(x,h+y,z,B.NERVE);
      const cy=h+th, R=2+(r()<0.4?1:0);
      for(let dy=-1;dy<=R;dy++)for(let dz=-R;dz<=R;dz++)for(let dx=-R;dx<=R;dx++){
        const dd=dx*dx+dz*dz+dy*dy*1.6; if(dd>R*R+0.5||r()<0.12) continue;
        const X=x+dx,Y=cy+dy,Z=z+dz; if(this.inBounds(X,Y,Z)&&this.get(X,Y,Z)===0) this.set(X,Y,Z,B.DENDRITE);
      }
    }
    this.heights=heights;
  }
  applyEdits(list){ for(const [i,id,placed] of list){ this.data[i]=id; this.edits.set(i,id); if(placed) this.placed.set(i,id);} }
  surfaceY(x,z){ for(let y=SY-1;y>=0;y--){ const id=this.get(x,y,z); if(isSolid(id)) return y; } return 0; }
}

// Face table: corners wound counter-clockwise when seen from outside.
const FACES = [
  { n:[-1,0,0], s:1, c:[[0,1,0,0,1],[0,0,0,0,0],[0,1,1,1,1],[0,0,1,1,0]] },
  { n:[ 1,0,0], s:1, c:[[1,1,1,0,1],[1,0,1,0,0],[1,1,0,1,1],[1,0,0,1,0]] },
  { n:[0,-1,0], s:2, c:[[1,0,1,1,0],[0,0,1,0,0],[1,0,0,1,1],[0,0,0,0,1]] },
  { n:[0, 1,0], s:0, c:[[0,1,1,1,1],[1,1,1,0,1],[0,1,0,1,0],[1,1,0,0,0]] },
  { n:[0,0,-1], s:1, c:[[1,0,0,0,0],[0,0,0,1,0],[1,1,0,0,1],[0,1,0,1,1]] },
  { n:[0,0, 1], s:1, c:[[0,0,1,0,0],[1,0,1,1,0],[0,1,1,0,1],[1,1,1,1,1]] },
];
const AO = [0.42, 0.62, 0.8, 1.0];
const FACE_SHADE = [0.86, 0.86, 0.7, 1.0, 0.93, 0.93];

function uvFor(tile, u, v){
  const W=COLS*TILE, H=ROWS*TILE, col=tile%COLS, row=Math.floor(tile/COLS), e=0.6;
  const x0=(col*TILE+e)/W, x1=((col+1)*TILE-e)/W, y0=1-((row+1)*TILE-e)/H, y1=1-(row*TILE+e)/H;
  return [x0+(x1-x0)*u, y0+(y1-y0)*v];
}

// Builds geometry for one block's six faces, for the held block and inventory previews.
export function singleBlockGeometry(id){
  const pos=[],nor=[],uv=[],col=[],ind=[];
  FACES.forEach((f,fi)=>{ const tile=BLOCKS[id].tiles[f.s], base=pos.length/3;
    for(const c of f.c){ pos.push(c[0]-0.5,c[1]-0.5,c[2]-0.5); nor.push(...f.n); uv.push(...uvFor(tile,c[3],c[4])); const k=FACE_SHADE[fi]; col.push(k,k,k);}
    ind.push(base,base+1,base+2,base+2,base+1,base+3); });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(ind);
  return g;
}

export function buildChunk(world, cx, cz){
  const solid={pos:[],nor:[],uv:[],col:[],ind:[]}, liquid={pos:[],nor:[],uv:[],col:[],ind:[]};
  const occ=(x,y,z)=>isOpaque(world.get(x,y,z))?1:0;
  for(let y=0;y<SY;y++)for(let z=cz*CH;z<cz*CH+CH;z++)for(let x=cx*CH;x<cx*CH+CH;x++){
    const id=world.data[world.idx(x,y,z)]; if(!id) continue;
    const blk=BLOCKS[id];
    for(let fi=0;fi<6;fi++){
      const f=FACES[fi], nx=x+f.n[0], ny=y+f.n[1], nz=z+f.n[2];
      if(ny>=SY) { /* sky above: always draw */ }
      const nid=world.get(nx,ny,nz);
      if(blk.liquid){ if(nid!==0) continue; }
      else if(blk.cutout){ if(isOpaque(nid)||nid===id) continue; }
      else if(isOpaque(nid)) continue;
      if(ny<0) continue;
      const out=blk.liquid?liquid:solid, base=out.pos.length/3, tile=blk.tiles[f.s];
      const aos=[];
      // tangent axes for ambient occlusion
      const ax=f.n[0]!==0?0:(f.n[1]!==0?1:2), t1=(ax+1)%3, t2=(ax+2)%3;
      for(const c of f.c){
        let py=y+c[1];
        if(blk.liquid&&c[1]===1&&world.get(x,y+1,z)!==B.PLASMA) py-=0.12;
        out.pos.push(x+c[0],py,z+c[2]); out.nor.push(...f.n);
        if(blk.liquid) out.uv.push(f.n[1]!==0 ? x+c[0] : x+z+c[0]+c[2], f.n[1]!==0 ? z+c[2] : py); else out.uv.push(...uvFor(tile,c[3],c[4]));
        let ao=3;
        if(!blk.liquid){
          const o=[nx,ny,nz], s1=[...o], s2=[...o], cc=[...o];
          const d1=[x,y,z][t1]+([c[0],c[1],c[2]][t1]?1:-1)-[x,y,z][t1];
          const d2=[x,y,z][t2]+([c[0],c[1],c[2]][t2]?1:-1)-[x,y,z][t2];
          s1[t1]+=d1; s2[t2]+=d2; cc[t1]+=d1; cc[t2]+=d2;
          const a=occ(...s1), b=occ(...s2), k=occ(...cc);
          ao = (a&&b)?0:3-(a+b+k);
        }
        aos.push(ao);
        const glow=blk.glow||1, k=AO[ao]*FACE_SHADE[fi]*glow; out.col.push(k,k,k);
      }
      if(aos[0]+aos[3] > aos[1]+aos[2]) out.ind.push(base,base+1,base+3,base,base+3,base+2);
      else out.ind.push(base,base+1,base+2,base+2,base+1,base+3);
    }
  }
  const mk=a=>{ if(!a.pos.length) return null; const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(a.pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(a.nor,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(a.uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(a.col,3));
    g.setIndex(a.ind); g.computeBoundingSphere(); return g; };
  return { solid:mk(solid), liquid:mk(liquid) };
}

// Voxel ray cast (Amanatides and Woo). Returns the hit cell and the empty cell in front of it.
export function raycast(world, o, d, max){
  let x=Math.floor(o.x),y=Math.floor(o.y),z=Math.floor(o.z);
  const sx=Math.sign(d.x),sy=Math.sign(d.y),sz=Math.sign(d.z);
  const tdx=Math.abs(1/d.x),tdy=Math.abs(1/d.y),tdz=Math.abs(1/d.z);
  let tx=sx>0?(x+1-o.x)*tdx:(o.x-x)*tdx, ty=sy>0?(y+1-o.y)*tdy:(o.y-y)*tdy, tz=sz>0?(z+1-o.z)*tdz:(o.z-z)*tdz;
  let px=x,py=y,pz=z,t=0;
  while(t<=max){
    const id=world.get(x,y,z);
    if(id && !BLOCKS[id].liquid && world.inBounds(x,y,z)) return {x,y,z,id,px,py,pz,dist:t};
    px=x;py=y;pz=z;
    if(tx<ty&&tx<tz){x+=sx;t=tx;tx+=tdx;} else if(ty<tz){y+=sy;t=ty;ty+=tdy;} else {z+=sz;t=tz;tz+=tdz;}
  }
  return null;
}
