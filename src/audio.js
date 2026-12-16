// Small synthesized sound set, made in code. No audio files.
let ctx=null, enabled=true;
export function setSound(on){ enabled=on; }
function ac(){ if(!ctx){ try{ ctx=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ return null; } } if(ctx.state==='suspended') ctx.resume(); return ctx; }
function tone(freq, dur, type='sine', vol=0.15, when=0, slide=0){
  const a=ac(); if(!a||!enabled) return; const t=a.currentTime+when;
  const o=a.createOscillator(), g=a.createGain(); o.type=type; o.frequency.setValueAtTime(freq,t);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,freq*slide),t+dur);
  g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(vol,t+0.01); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t+dur+0.05);
}
function noise(dur, vol=0.12, freq=900){
  const a=ac(); if(!a||!enabled) return; const t=a.currentTime;
  const buf=a.createBuffer(1, a.sampleRate*dur, a.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*(1-i/d.length);
  const s=a.createBufferSource(); s.buffer=buf; const f=a.createBiquadFilter(); f.type='bandpass'; f.frequency.value=freq; f.Q.value=0.9;
  const g=a.createGain(); g.gain.value=vol; s.connect(f).connect(g).connect(a.destination); s.start(t);
}
export const sfx = {
  place(){ tone(180,0.09,'triangle',0.18,0,0.6); noise(0.05,0.05,500); },
  breakBlock(){ noise(0.16,0.16,700); tone(120,0.1,'square',0.04,0,0.5); },
  correct(){ [523,659,784].forEach((f,i)=>tone(f,0.18,'sine',0.13,i*0.08)); },
  wrong(){ tone(220,0.22,'sine',0.1,0,0.8); },
  rare(){ [659,784,988,1319].forEach((f,i)=>tone(f,0.25,'triangle',0.1,i*0.07)); },
  quest(){ [392,523,659,784,1047].forEach((f,i)=>tone(f,0.3,'triangle',0.11,i*0.1)); },
  step(){ noise(0.04,0.025,300); },
  unlock(){ ac(); },
};
