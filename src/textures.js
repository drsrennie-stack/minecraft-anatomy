// Procedural, original block textures for SomaForge. Every tile is drawn in code.
export const TILE = 32;
export const TILES = ['epiTop','epiSide','dense','compact','spongy','hyaline','skeletal','cardiac',
  'smooth','adipose','nerveSide','nerveTop','dendrite','blood','elastic','fibro',
  'golden','purkinje','sanode','basement','plasma'];
export const COLS = 8;
export const ROWS = Math.ceil(TILES.length / COLS);

function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function hex(h){return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];}
function rgb(c,a=1){return `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;}
function jitter(c,r,amt){return c.map(v=>Math.max(0,Math.min(255,v+(r()-0.5)*amt)));}

function fillNoise(g,base,r,amt){
  for(let y=0;y<TILE;y++)for(let x=0;x<TILE;x++){g.fillStyle=rgb(jitter(base,r,amt));g.fillRect(x,y,1,1);}
}
function dot(g,x,y,rad,col){g.fillStyle=col;g.beginPath();g.arc(x,y,rad,0,Math.PI*2);g.fill();}
function wrapDot(g,x,y,rad,col){for(const dx of [-TILE,0,TILE])for(const dy of [-TILE,0,TILE])dot(g,x+dx,y+dy,rad,col);}

const painters = {
  epiTop(g,r){ // cobblestone epithelial cells seen from above, with nuclei
    fillNoise(g,hex('#e8a48f'),r,18);
    const pts=[];for(let i=0;i<14;i++)pts.push([r()*TILE,r()*TILE]);
    for(let y=0;y<TILE;y++)for(let x=0;x<TILE;x++){
      let d1=1e9,d2=1e9;for(const p of pts)for(const dx of [-TILE,0,TILE])for(const dy of [-TILE,0,TILE]){const d=Math.hypot(x-p[0]-dx,y-p[1]-dy);if(d<d1){d2=d1;d1=d}else if(d<d2)d2=d;}
      if(d2-d1<1.2){g.fillStyle='rgba(170,90,85,0.45)';g.fillRect(x,y,1,1);}
    }
    for(const p of pts)wrapDot(g,p[0],p[1],1.15,'rgba(130,70,130,0.55)');
  },
  epiSide(g,r){ painters.dense(g,r);
    for(let x=0;x<TILE;x++){const h=6+Math.round(Math.sin(x*0.7)*1.2+r()*1.5);
      for(let y=0;y<h;y++){g.fillStyle=rgb(jitter(hex(y<2?'#f0b6a2':'#e39b86'),r,16));g.fillRect(x,y,1,1);} }
    for(let x=2;x<TILE;x+=5)dot(g,x+r()*2,3+r()*2,0.9,'rgba(130,70,130,0.55)');
  },
  dense(g,r){ fillNoise(g,hex('#d9b99b'),r,14);
    g.lineWidth=1.3;for(let i=0;i<7;i++){const y0=i*4.6+r()*2;g.strokeStyle=`rgba(${150+r()*30},${105+r()*20},80,0.7)`;g.beginPath();
      for(let x=-2;x<=TILE+2;x+=2){const y=y0+Math.sin(x*0.45+i)*1.6;x<0?g.moveTo(x,y):g.lineTo(x,y);}g.stroke();}
    for(let i=0;i<6;i++)dot(g,r()*TILE,r()*TILE,0.9,'rgba(90,60,120,0.8)');
  },
  compact(g,r){ fillNoise(g,hex('#efe6d2'),r,10);
    const centers=[[8,8],[24,10],[14,24],[30,28],[2,26]];
    for(const [cx,cy] of centers){for(let rad=7;rad>1;rad-=1.6){g.strokeStyle=`rgba(${170-rad*4},${150-rad*4},${110-rad*3},0.55)`;g.lineWidth=0.8;
      for(const dx of [-TILE,0,TILE])for(const dy of [-TILE,0,TILE]){g.beginPath();g.arc(cx+dx,cy+dy,rad,0,Math.PI*2);g.stroke();}}
      wrapDot(g,cx,cy,1.3,'rgba(120,90,70,0.9)');}
    for(let i=0;i<10;i++){g.fillStyle='rgba(110,90,70,0.6)';g.fillRect(r()*TILE|0,r()*TILE|0,2,1);}
  },
  spongy(g,r){ fillNoise(g,hex('#b84b45'),r,24);
    g.strokeStyle='#efe2c6';g.lineCap='round';
    for(let i=0;i<16;i++){g.lineWidth=2+r()*1.6;const x=r()*TILE,y=r()*TILE,a=r()*Math.PI,l=6+r()*9;
      for(const dx of [-TILE,0,TILE])for(const dy of [-TILE,0,TILE]){g.beginPath();g.moveTo(x+dx,y+dy);g.lineTo(x+dx+Math.cos(a)*l,y+dy+Math.sin(a)*l);g.stroke();}}
  },
  hyaline(g,r){ fillNoise(g,hex('#b9d2de'),r,10);
    const grad=g.createLinearGradient(0,0,TILE,TILE);grad.addColorStop(0,'rgba(255,255,255,0.25)');grad.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=grad;g.fillRect(0,0,TILE,TILE);
    for(let i=0;i<7;i++){const x=r()*TILE,y=r()*TILE;g.fillStyle='rgba(235,245,250,0.9)';g.beginPath();g.ellipse(x,y,3.2,2.4,0,0,Math.PI*2);g.fill();
      dot(g,x-1,y,0.9,'rgba(90,80,150,0.85)');dot(g,x+1.2,y+0.3,0.9,'rgba(90,80,150,0.85)');}
  },
  skeletal(g,r){ fillNoise(g,hex('#b8363d'),r,14);
    for(let y=0;y<TILE;y+=8){g.fillStyle='rgba(70,10,20,0.5)';g.fillRect(0,y,TILE,1);}
    for(let x=0;x<TILE;x+=2){g.fillStyle=x%4?'rgba(255,190,190,0.18)':'rgba(80,10,20,0.28)';g.fillRect(x,0,1,TILE);}
    for(let y=4;y<TILE;y+=8)dot(g,r()*TILE,y-3,1.2,'rgba(70,40,120,0.9)');
  },
  cardiac(g,r){ fillNoise(g,hex('#9e2a3a'),r,14);
    for(let x=0;x<TILE;x+=2){g.fillStyle=x%4?'rgba(255,190,200,0.14)':'rgba(60,5,15,0.25)';g.fillRect(x,0,1,TILE);}
    g.strokeStyle='rgba(255,215,225,0.85)';g.lineWidth=1.4;
    for(let i=0;i<5;i++){const x=r()*TILE,y=r()*TILE;g.beginPath();g.moveTo(x,y);g.lineTo(x+1,y+3);g.lineTo(x,y+6);g.stroke();}
    g.strokeStyle='rgba(60,5,15,0.6)';g.lineWidth=1;g.beginPath();g.moveTo(0,10);g.lineTo(14,16);g.lineTo(32,12);g.moveTo(14,16);g.lineTo(20,32);g.stroke();
    for(let i=0;i<4;i++)dot(g,r()*TILE,r()*TILE,1.2,'rgba(60,40,120,0.9)');
  },
  smooth(g,r){ fillNoise(g,hex('#d9727a'),r,14);
    for(let i=0;i<9;i++){const x=r()*TILE,y=r()*TILE;g.fillStyle='rgba(170,60,75,0.55)';g.beginPath();g.ellipse(x,y,9,2.1,0.15,0,Math.PI*2);g.fill();
      g.fillStyle='rgba(80,40,120,0.85)';g.beginPath();g.ellipse(x,y,2.2,0.9,0.15,0,Math.PI*2);g.fill();}
  },
  adipose(g,r){ fillNoise(g,hex('#f6e3a0'),r,10);
    const pts=[];for(let i=0;i<9;i++)pts.push([r()*TILE,r()*TILE]);
    for(let y=0;y<TILE;y++)for(let x=0;x<TILE;x++){let d1=1e9,d2=1e9;for(const p of pts)for(const dx of [-TILE,0,TILE])for(const dy of [-TILE,0,TILE]){const d=Math.hypot(x-p[0]-dx,y-p[1]-dy);if(d<d1){d2=d1;d1=d}else if(d<d2)d2=d;}
      if(d2-d1<1.3){g.fillStyle='rgba(205,160,80,0.75)';g.fillRect(x,y,1,1);} else if(d1<3){g.fillStyle='rgba(255,252,230,0.45)';g.fillRect(x,y,1,1);} }
  },
  nerveSide(g,r){ fillNoise(g,hex('#d8bf6c'),r,12);
    for(const y0 of [0,16]){g.fillStyle='rgba(120,90,140,0.9)';g.fillRect(0,y0+14,TILE,2);}
    for(let x=0;x<TILE;x+=6){g.fillStyle='rgba(255,250,215,0.35)';g.fillRect(x,0,2,TILE);}
    g.fillStyle='rgba(150,110,60,0.35)';for(let y=0;y<TILE;y+=3)g.fillRect(0,y,TILE,1);
  },
  nerveTop(g,r){ fillNoise(g,hex('#c9a8d6'),r,10);
    for(let i=0;i<10;i++){const x=3+r()*26,y=3+r()*26;dot(g,x,y,3.2,'#f1e3a2');dot(g,x,y,1.4,'#7a4f9a');}
    g.strokeStyle='rgba(90,60,110,0.8)';g.lineWidth=1.5;g.strokeRect(1,1,TILE-2,TILE-2);
  },
  dendrite(g,r){ g.clearRect(0,0,TILE,TILE);
    g.lineCap='round';
    function branch(x,y,a,l,w,d){if(d>5||l<2)return;const x2=x+Math.cos(a)*l,y2=y+Math.sin(a)*l;g.strokeStyle=`rgba(${150+d*12},${110+d*14},${210},1)`;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();
      branch(x2,y2,a-0.5-r()*0.4,l*0.72,w*0.7,d+1);branch(x2,y2,a+0.5+r()*0.4,l*0.72,w*0.7,d+1);}
    for(let i=0;i<4;i++)branch(r()*TILE,r()*TILE,r()*Math.PI*2,7,2.6,0);
    for(let i=0;i<22;i++)dot(g,r()*TILE,r()*TILE,1.1,'rgba(240,200,255,1)');
  },
  blood(g,r){ fillNoise(g,hex('#e7b36a'),r,10);
    for(let i=0;i<13;i++){const x=r()*TILE,y=r()*TILE;wrapDot(g,x,y,3.4,'#c2262e');wrapDot(g,x,y,1.5,'#e0565a');}
    for(let i=0;i<2;i++){const x=r()*TILE,y=r()*TILE;wrapDot(g,x,y,3,'#f1ecf3');wrapDot(g,x+0.5,y,1.6,'#6b4aa0');}
  },
  elastic(g,r){ painters.hyaline(g,r); g.strokeStyle='rgba(60,40,60,0.6)';g.lineWidth=0.9;
    for(let i=0;i<14;i++){g.beginPath();let x=r()*TILE,y=r()*TILE;g.moveTo(x,y);for(let k=0;k<4;k++){x+=(r()-0.5)*10;y+=(r()-0.5)*10;g.lineTo(x,y);}g.stroke();}
  },
  fibro(g,r){ fillNoise(g,hex('#d8d0c0'),r,10);
    for(let i=0;i<8;i++){g.fillStyle='rgba(160,140,110,0.55)';g.fillRect(0,i*4+1,TILE,2);}
    for(let i=0;i<8;i++){const x=r()*TILE,y=(i*4+3);g.fillStyle='rgba(245,245,240,0.95)';g.beginPath();g.ellipse(x,y,2.4,1.5,0,0,Math.PI*2);g.fill();dot(g,x,y,0.8,'rgba(90,80,150,0.9)');}
  },
  golden(g,r){ fillNoise(g,hex('#d8a93f'),r,18);
    for(let rad=14;rad>1;rad-=2.4){g.strokeStyle=`rgba(255,${235-rad*4},150,0.85)`;g.lineWidth=1;g.beginPath();g.arc(16,16,rad,0,Math.PI*2);g.stroke();}
    dot(g,16,16,2.2,'#fff7d6');g.strokeStyle='rgba(120,80,20,0.9)';g.lineWidth=1.5;g.strokeRect(0.75,0.75,TILE-1.5,TILE-1.5);
  },
  purkinje(g,r){ fillNoise(g,hex('#2a8f9a'),r,16);
    g.lineCap='round';function br(x,y,a,l,w,d){if(d>5)return;const x2=x+Math.cos(a)*l,y2=y+Math.sin(a)*l;g.strokeStyle=`rgba(190,255,250,${0.95-d*0.1})`;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();br(x2,y2,a-0.45,l*0.75,w*0.7,d+1);br(x2,y2,a+0.45,l*0.75,w*0.7,d+1);}
    br(16,30,-Math.PI/2,8,2.4,0);dot(g,16,28,3,'#e8fffd');
    g.strokeStyle='rgba(10,60,70,0.9)';g.lineWidth=1.5;g.strokeRect(0.75,0.75,TILE-1.5,TILE-1.5);
  },
  sanode(g,r){ fillNoise(g,hex('#c43a5a'),r,16);
    const grad=g.createRadialGradient(16,16,1,16,16,15);grad.addColorStop(0,'rgba(255,240,200,1)');grad.addColorStop(0.4,'rgba(255,150,120,0.8)');grad.addColorStop(1,'rgba(255,80,100,0)');g.fillStyle=grad;g.fillRect(0,0,TILE,TILE);
    g.strokeStyle='rgba(255,255,255,0.9)';g.lineWidth=1.4;g.beginPath();g.moveTo(2,18);g.lineTo(10,18);g.lineTo(13,10);g.lineTo(17,26);g.lineTo(20,18);g.lineTo(30,18);g.stroke();
    g.strokeStyle='rgba(90,10,30,0.9)';g.lineWidth=1.5;g.strokeRect(0.75,0.75,TILE-1.5,TILE-1.5);
  },
  basement(g,r){ fillNoise(g,hex('#4a4058'),r,20);
    g.strokeStyle='rgba(20,15,30,0.7)';for(let i=0;i<8;i++){g.lineWidth=1;g.beginPath();g.moveTo(r()*TILE,r()*TILE);g.lineTo(r()*TILE,r()*TILE);g.stroke();}
  },
  plasma(g,r){ fillNoise(g,hex('#d18a2c'),r,12);
    for(let i=0;i<5;i++){const x=r()*TILE,y=r()*TILE;wrapDot(g,x,y,2.4,'rgba(190,40,50,0.8)');wrapDot(g,x,y,1,'rgba(230,90,90,0.9)');}
    g.strokeStyle='rgba(255,246,210,0.55)';g.lineWidth=1;for(let y=3;y<TILE;y+=8){g.beginPath();for(let x=0;x<=TILE;x+=2){const yy=y+Math.sin(x*0.4+y)*1.2;x?g.lineTo(x,yy):g.moveTo(x,yy);}g.stroke();}
  },
};

export function buildAtlas(){
  const c=document.createElement('canvas');c.width=COLS*TILE;c.height=ROWS*TILE;
  const g=c.getContext('2d');
  TILES.forEach((name,i)=>{
    const x=(i%COLS)*TILE,y=Math.floor(i/COLS)*TILE;
    const t=document.createElement('canvas');t.width=t.height=TILE;const tg=t.getContext('2d');
    painters[name](tg,rng(1000+i*7919));
    g.drawImage(t,x,y);
  });
  return c;
}
export function tileCanvas(name){const t=document.createElement('canvas');t.width=t.height=TILE;painters[name](t.getContext('2d'),rng(1000+TILES.indexOf(name)*7919));return t;}
export function tileRect(i){return {x:(i%COLS)*TILE,y:Math.floor(i/COLS)*TILE};}
