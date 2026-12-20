
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const rnd=(a,b)=>a+Math.random()*(b-a);

// ================= Спрайты =================
function spriteURL(rows,pal){
  const c=document.createElement('canvas');c.width=rows[0].length;c.height=rows.length;const x=c.getContext('2d');
  rows.forEach((r,y)=>{for(let i=0;i<r.length;i++){const k=r[i];if(pal[k]){x.fillStyle=pal[k];x.fillRect(i,y,1,1);}}});
  return c.toDataURL();
}
const SANTA_ROWS=['...RRRR....','..RRRRRR...','.WWWWWWWWW.','..WSSSSSW..','..WSKSKSW..','..WWWWWWW..','...WWWWW...','.RRRRRRRRR.','SRRRRRRRRRS','SRRRRRRRRRS','.KKKGGGKKK.','.RRRRRRRRR.','.RRR...RRR.','.KKK...KKK.'];
const TREE_ROWS=['.....Y.....','....GGG....','...GGRGG...','..GGGGGGG..','..GGYGGGG..','.GGGGGGGGG.','..GGGGGRG..','.GGRGGGGGG.','GGGGGGGGGGG','.....BB....','.....BB....'];
const MAN_ROWS=['...KKK...','..KKKKK..','..WWWWW..','..WCWCW..','..WWOWW..','..RRRRR..','..WWWWW..','BWWWCWWWB','.WWWWWWW.','WWWWCWWWW','WWWWWWWWW','.WWWWWWW.'];
const SANTA=spriteURL(SANTA_ROWS,{R:'#c8312b',W:'#f4f7ff',S:'#f0c8a0',K:'#0d1330',G:'#ffe074'});
const TREE=spriteURL(TREE_ROWS,{G:'#2e9e57',Y:'#ffe074',R:'#c8312b',B:'#6b4a2b'});
const MAN=spriteURL(MAN_ROWS,{K:'#0d1330',W:'#f4f7ff',C:'#0d1330',O:'#ff8a1f',R:'#c8312b',B:'#6b4a2b'});
function mkSprite(url,rows,scale,cls,parent){
  const im=new Image();im.src=url;im.className='sprite '+cls;im.draggable=false;
  im.style.width=rows[0].length*scale+'px';im.style.height=rows.length*scale+'px';
  (parent||document.body).appendChild(im);return im;
}

// ================= Звук =================
let A=null,musicGain=null,sfxGain=null,sndOn=localStorage.getItem('snd')!=='0',nextAt=0,noiseBuf=null;
function updSndBtn(){const b=$('btnSnd');if(b)b.textContent=sndOn?'ЗВУК: ВКЛ':'ЗВУК: ВЫКЛ';}
function ensureAudio(){
  if(!A){
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    A=new AC();musicGain=A.createGain();sfxGain=A.createGain();
    musicGain.connect(A.destination);sfxGain.connect(A.destination);
    musicGain.gain.value=sndOn?0.07:0;sfxGain.gain.value=sndOn?0.5:0;
    noiseBuf=A.createBuffer(1,A.sampleRate*0.5,A.sampleRate);
    const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    nextAt=A.currentTime+0.15;setInterval(musicTick,1000);musicTick();
  }
  if(A.state!=='running')A.resume();
}
function applyGain(){if(!A)return;musicGain.gain.value=sndOn?0.07:0;sfxGain.gain.value=sndOn?0.5:0;}
const NF={C:261.63,D:293.66,E:329.63,F:349.23,G:392};
const BEAT=0.38;
const BARS=(()=>{const a=[['E',1],['E',1],['E',2]],b=[['E',1],['G',1],['C',1.5],['D',.5]],c=[['E',4]];
  const f1=[['F',1],['F',1],['F',1.5],['F',.5]],f2=[['F',1],['E',1],['E',1],['E',.5],['E',.5]];
  return [a,a,b,c,f1,f2,[['E',1],['D',1],['D',1],['E',1]],[['D',2],['G',2]],a,a,b,c,f1,f2,[['G',1],['G',1],['F',1],['D',1]],[['C',4]]];})();
const BASS=['C','C','C','C','F','C','C','G','C','C','C','C','F','C','G','C'];
function tone(dest,t,f,d,type,v,f2){
  const o=A.createOscillator(),g=A.createGain();o.type=type;o.frequency.setValueAtTime(f,t);
  if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);
  g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(v,t+0.01);g.gain.exponentialRampToValueAtTime(0.0001,t+d);
  o.connect(g);g.connect(dest);o.start(t);o.stop(t+d+0.03);
}
function scheduleLoop(t0){
  let t=t0;
  BARS.forEach((bar,bi)=>{
    const bs=t;
    bar.forEach(([n,b])=>{tone(musicGain,t,NF[n]*2,b*BEAT*0.92,'square',0.5);t+=b*BEAT;});
    const bf=NF[BASS[bi]]/2;
    tone(musicGain,bs,bf,BEAT*1.6,'triangle',0.9);tone(musicGain,bs+2*BEAT,bf,BEAT*1.6,'triangle',0.9);
  });
  return t+BEAT;
}
function musicTick(){if(!A)return;if(A.currentTime>nextAt-3){const s=Math.max(nextAt,A.currentTime+0.1);nextAt=scheduleLoop(s);}}
function noise(t,d,v){const s=A.createBufferSource(),g=A.createGain();s.buffer=noiseBuf;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(0.0001,t+d);s.connect(g);g.connect(sfxGain);s.start(t);s.stop(t+d+0.02);}
window.sfx=function(name){
  if(!A||!sndOn)return;const t=A.currentTime+0.01;
  const seq=(fs,d,type,v,step)=>fs.forEach((f,i)=>tone(sfxGain,t+i*step,f,d,type,v));
  switch(name){
    case 'tick':tone(sfxGain,t,880,0.07,'square',0.4);break;
    case 'shutter':tone(sfxGain,t,1500,0.04,'square',0.5);tone(sfxGain,t+0.05,700,0.06,'square',0.5);noise(t,0.08,0.4);break;
    case 'done':seq([523,659,784,1047],0.12,'square',0.4,0.09);break;
    case 'fanfare':seq([392,523,659,784,1047],0.14,'square',0.4,0.1);break;
    case 'whoosh':tone(sfxGain,t,200,0.5,'triangle',0.5,900);break;
    case 'boom':noise(t,0.4,0.6);tone(sfxGain,t,220,0.3,'sawtooth',0.4,40);break;
    case 'jingle':seq([1568,1760,1568,1976,1568,1760],0.12,'triangle',0.5,0.09);break;
    case 'sparkle':seq([1319,1568,2093,1568,2637],0.1,'triangle',0.5,0.08);break;
  }
};
document.addEventListener('pointerdown',ensureAudio);
updSndBtn();
$('btnSnd').addEventListener('click',e=>{e.stopPropagation();sndOn=!sndOn;localStorage.setItem('snd',sndOn?'1':'0');ensureAudio();applyGain();updSndBtn();if(sndOn)sfx('sparkle');});

// ================= Снег + снеговик =================
const snowEl=$('snow'),flakes=[];
for(let i=0;i<46;i++){
  const el=document.createElement('i'),sz=[4,4,8][i%3];
  el.style.width=el.style.height=sz+'px';el.style.opacity=(0.55+Math.random()*0.45).toFixed(2);
  snowEl.appendChild(el);
  flakes.push({el,sz,x:rnd(0,innerWidth),y:rnd(0,innerHeight),vy:rnd(35,90),ph:rnd(0,6),amp:rnd(8,22)});
}
const man=mkSprite(MAN,MAN_ROWS,4,'snowman');
const bub=document.createElement('div');bub.className='bubble';bub.style.display='none';document.body.appendChild(bub);
let pause=0,bubT=0;
const PHRASES=['С НОВЫМ ГОДОМ!','Я ИЗ H2O, А ТЫ?','ЭНТРОПИЯ РАСТЁТ, Я ТАЮ','ФИЗФАК — ТОП!','ЖДУ ТВОЙ ЧЕК!','ПЕРИОД ПОЛУРАСПАДА: ДО ВЕСНЫ','НЕ КОРМИТЕ ТЕПЛОМ!','ЗА МГУ!','УРА, КАНИКУЛЫ!'];
function snowBurst(x,y){
  for(let i=0;i<14;i++){
    const p=document.createElement('div'),s=Math.random()<0.5?4:8;
    p.className='burst';p.style.width=p.style.height=s+'px';p.style.left=x+'px';p.style.top=y+'px';
    document.body.appendChild(p);
    const a=Math.random()*Math.PI*2,r=rnd(30,90);
    p.animate([{transform:'translate(0,0)',opacity:1},{transform:'translate('+Math.cos(a)*r+'px,'+(Math.sin(a)*r-30)+'px)',opacity:0}],{duration:900,easing:'steps(6)'}).onfinish=()=>p.remove();
  }
}
man.addEventListener('pointerdown',e=>{
  e.stopPropagation();
  pause=1.6;bubT=2.2;
  bub.textContent=PHRASES[Math.floor(Math.random()*PHRASES.length)];bub.style.display='block';
  const r=man.getBoundingClientRect();snowBurst(r.left+r.width/2,r.top+r.height/2);
  sfx('sparkle');
});
let mx=rnd(20,innerWidth-80),mdir=1,mt=0;
let last=performance.now();
function frame(now){
  const dt=Math.min(0.05,(now-last)/1000);last=now;
  for(const f of flakes){
    f.y+=f.vy*dt;f.ph+=dt;const x=f.x+Math.sin(f.ph)*f.amp;
    if(f.y>innerHeight+10){f.y=-10;f.x=rnd(0,innerWidth);}
    f.el.style.transform='translate3d('+(x|0)+'px,'+(f.y|0)+'px,0)';
  }
  mt+=dt;
  if(pause>0)pause-=dt;else mx+=mdir*24*dt;
  if(mx>innerWidth-44){mdir=-1;}else if(mx<4){mdir=1;}
  const jy=0;
  const bob=pause>0?0:(Math.floor(mt*5)%2)*3;
  man.style.transform='translate3d('+(mx|0)+'px,'+(-(bob+jy)|0)+'px,0) scaleX('+(mdir)+')';
  if(bubT>0){bubT-=dt;
    const bx=Math.min(innerWidth-95,Math.max(95,mx+22));
    bub.style.transform='translate3d('+(bx|0)+'px,'+(-(56+jy)|0)+'px,0) translateX(-50%)';
    if(bubT<=0)bub.style.display='none';}
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ================= Салют =================
const fx=$('fx'),fctx=fx.getContext('2d');
let FW=0,FH=0,rockets=[],parts=[],pending=0,fxRun=false,fxLast=0;
function fxResize(){FW=fx.width=innerWidth;FH=fx.height=innerHeight;}
fxResize();addEventListener('resize',fxResize);
const COLORS=['#ffe074','#c8312b','#f4f7ff','#6fd3ff','#7dff9a','#ff8ad8'];
const P=6;
function launch(){
  rockets.push({x:FW*rnd(0.12,0.88),y:FH,ty:FH*rnd(0.12,0.45),vy:-FH*0.8,c:COLORS[Math.floor(Math.random()*COLORS.length)]});
  sfx('whoosh');
}
function burst(x,y,c){
  const n=44;sfx('boom');
  for(let i=0;i<n;i++){
    const a=i/n*Math.PI*2+rnd(-0.1,0.1),sp=rnd(70,170);
    parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:rnd(0.9,1.5),c:Math.random()<0.7?c:COLORS[Math.floor(Math.random()*COLORS.length)]});
  }
}
function fxFrame(now){
  const dt=Math.min(0.05,(now-fxLast)/1000);fxLast=now;
  fctx.clearRect(0,0,FW,FH);
  for(const r of rockets){
    r.y+=r.vy*dt;fctx.fillStyle=r.c;
    for(let k=0;k<4;k++){fctx.fillRect(Math.round(r.x/P)*P,Math.round((r.y+k*P)/P)*P,P,P);}
    if(r.y<=r.ty){r.dead=true;burst(r.x,r.y,r.c);}
  }
  rockets=rockets.filter(r=>!r.dead);
  for(const p of parts){
    p.vy+=140*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;
    if(p.life>0){fctx.globalAlpha=Math.min(1,p.life*2);fctx.fillStyle=p.c;fctx.fillRect(Math.round(p.x/P)*P,Math.round(p.y/P)*P,P,P);}
  }
  fctx.globalAlpha=1;parts=parts.filter(p=>p.life>0);
  if(rockets.length||parts.length||pending>0)requestAnimationFrame(fxFrame);
  else{fxRun=false;fctx.clearRect(0,0,FW,FH);}
}
function fireworks(){
  sfx('fanfare');
  for(let k=0;k<9;k++){pending++;setTimeout(()=>{pending--;launch();},k*380+rnd(0,160));}
  if(!fxRun){fxRun=true;fxLast=performance.now();requestAnimationFrame(fxFrame);}
}

// ================= Дед Мороз / ёлка =================
function runSanta(){
  const box=$('heroBox');
  const im=mkSprite(SANTA,SANTA_ROWS,5,'hs',box);
  im.style.bottom='2px';im.style.left='0';
  im.style.setProperty('--w',(box.clientWidth+20)+'px');
  im.style.animation='santa 5s linear forwards';
  im.addEventListener('animationend',()=>im.remove());sfx('jingle');
  const iv=setInterval(()=>{if(!im.isConnected)clearInterval(iv);else sfx('jingle');},1600);
}
function popTree(){
  const box=$('heroBox');
  const im=mkSprite(TREE,TREE_ROWS,7,'hs',box);
  im.style.bottom='0';im.style.left=rnd(8,Math.max(20,box.clientWidth-90))+'px';
  im.style.animation='treepop 3.2s steps(8) forwards';
  im.addEventListener('animationend',()=>im.remove());sfx('sparkle');
}

// ================= Жесты на ГЗ =================
const hero=$('hero');let taps=[],pressT=null,longDone=false,downAt=0;
hero.addEventListener('contextmenu',e=>e.preventDefault());
hero.addEventListener('dragstart',e=>e.preventDefault());
hero.addEventListener('pointerdown',()=>{
  longDone=false;downAt=Date.now();
  pressT=setTimeout(()=>{longDone=true;(Math.random()<0.5?runSanta:popTree)();},650);
});
const cancelPress=()=>{clearTimeout(pressT);};
hero.addEventListener('pointerup',()=>{
  cancelPress();if(longDone)return;
  const now=Date.now();taps=taps.filter(t=>now-t<800);taps.push(now);
  if(taps.length>=3){taps=[];fireworks();}
});
hero.addEventListener('pointerleave',cancelPress);
hero.addEventListener('pointercancel',cancelPress);

// ================= Кнопка настроек =================
const det=document.querySelector('details.px-box');
$('btnSettings').onclick=()=>{det.open=!det.open;if(det.open)det.scrollIntoView({behavior:'smooth',block:'start'});};
})();
