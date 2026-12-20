
const W = 384;
const $ = id => document.getElementById(id);
const errText = e => (e && (e.name || e.message)) ? ((e.name||'')+': '+(e.message||'')) : String(e)+' '+JSON.stringify(e);
const log = m => { const l=$('log'); l.textContent = (new Date().toLocaleTimeString()+' '+m+'\n') + l.textContent; };

// ---------- Снег (пиксельный) ----------
(()=>{const s=$('snow');for(let i=0;i<45;i++){const f=document.createElement('i'),z=[4,4,8][i%3];
  f.style.cssText=`left:${Math.random()*100}%;width:${z}px;height:${z}px;opacity:${0.5+Math.random()*0.5};animation-duration:${6+Math.random()*10}s;animation-delay:-${Math.random()*14}s`;s.appendChild(f);}})();

// ---------- Протокол «cat printer» ----------
const SERVICE='0000ae30-0000-1000-8000-00805f9b34fb', CH_WRITE='0000ae01-0000-1000-8000-00805f9b34fb';
const CRC=(()=>{const t=[];for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=(c&0x80)?((c<<1)^0x07)&0xff:(c<<1)&0xff;t.push(c);}return t;})();
const crc8=d=>{let c=0;for(const b of d)c=CRC[(c^b)&0xff];return c;};
const pkt=(cmd,data)=>{const n=data.length;return Uint8Array.from([0x51,0x78,cmd,0x00,n&255,n>>8,...data,crc8(data),0xff]);};
const CMD={feed:0xA1,bitmap:0xA2,lattice:0xA6,energy:0xAF,speed:0xBD,mode:0xBE,quality:0xA4};
const LAT_START=[0xAA,0x55,0x17,0x38,0x44,0x5F,0x5F,0x5F,0x44,0x38,0x2C];
const LAT_END=[0xAA,0x55,0x17,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x17];

let device=null, writeCh=null;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function setStatus(t,ok){const s=$('status');s.textContent=t;s.classList.toggle('ok',!!ok);}

async function connectPrinter(){
  if(!navigator.bluetooth){alert('Нет Web Bluetooth. На iPad открой страницу в браузере Bluefy.');return;}
  device=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:[SERVICE]});
  device.addEventListener('gattserverdisconnected',()=>{writeCh=null;setStatus('отключён',false);log('отключён');});
  const srv=await device.gatt.connect();
  let svc; try{svc=await srv.getPrimaryService(SERVICE);}catch(e){log('нет сервиса ae30, ищу любой');svc=(await srv.getPrimaryServices())[0];}
  try{writeCh=await svc.getCharacteristic(CH_WRITE);}catch(e){
    const cs=await svc.getCharacteristics(); writeCh=cs.find(c=>c.properties.writeWithoutResponse||c.properties.write);}
  setStatus('принтер: '+(device.name||'подключён'),true); log('ok '+(device.name||'')+' ch='+writeCh.uuid);
}
async function send(bytes){
  const n=+$('chunk').value||96, dl=+$('delay').value||12;
  for(let i=0;i<bytes.length;i+=n){
    const part=bytes.slice(i,i+n);
    if(writeCh.writeValueWithoutResponse) await writeCh.writeValueWithoutResponse(part); else await writeCh.writeValue(part);
    await sleep(dl);
  }
}
function canvasToBits(cv){
  const ctx=cv.getContext('2d'),w=cv.width,h=cv.height,img=ctx.getImageData(0,0,w,h).data,rows=[];
  for(let y=0;y<h;y++){const row=new Uint8Array(W/8);
    for(let x=0;x<w&&x<W;x++){const i=(y*w+x)*4;if(img[i]<128)row[x>>3]|=(1<<(x&7));}
    rows.push(row);}
  return rows;
}
async function printCanvas(cv){
  if(!writeCh){await connectPrinter();}
  if(!writeCh)return;
  const rows=canvasToBits(cv),en=+$('energy').value,sp=+$('speed').value,feed=+$('feed').value;
  const out=[];
  out.push(pkt(CMD.quality,[0x32]));
  out.push(pkt(CMD.lattice,LAT_START));
  out.push(pkt(CMD.energy,[en&255,(en>>8)&255]));
  out.push(pkt(CMD.mode,[0x00]));
  out.push(pkt(CMD.speed,[sp]));
  for(const r of rows) out.push(pkt(CMD.bitmap,Array.from(r)));
  out.push(pkt(CMD.feed,[feed&255,(feed>>8)&255]));
  out.push(pkt(CMD.lattice,LAT_END));
  const total=out.reduce((a,b)=>a+b.length,0),buf=new Uint8Array(total);let o=0;for(const p of out){buf.set(p,o);o+=p.length;}
  log('печать '+rows.length+' строк, '+total+' байт'); await send(buf); log('отправлено');
}

// ---------- Камера ----------
const video=$('video'); let facing='user', stream=null, lastPhoto=null;
async function startCam(){
  if(stream) stream.getTracks().forEach(t=>t.stop());
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:1280}},audio:false});
    video.srcObject=stream;video.classList.toggle('mirror',facing==='user');}
  catch(e){log('камера: '+errText(e));}
}
$('btnFlip').onclick=()=>{facing=facing==='user'?'environment':'user';startCam();};

// ---------- Чек ----------
function dither(src,w,h,contrast,bright){
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(src,0,0,w,h);
  const id=x.getImageData(0,0,w,h),d=id.data,g=new Float32Array(w*h);
  for(let i=0;i<w*h;i++){let v=0.299*d[i*4]+0.587*d[i*4+1]+0.114*d[i*4+2];v=(v-128)*contrast+128+bright;g[i]=Math.max(0,Math.min(255,v));}
  for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){const i=y*w+xx,old=g[i],nw=old<128?0:255,e=old-nw;g[i]=nw;
    if(xx+1<w)g[i+1]+=e*7/16; if(y+1<h){if(xx>0)g[i+w-1]+=e*3/16;g[i+w]+=e*5/16;if(xx+1<w)g[i+w+1]+=e/16;}}
  for(let i=0;i<w*h;i++){d[i*4]=d[i*4+1]=d[i*4+2]=g[i];d[i*4+3]=255;}
  x.putImageData(id,0,0);return c;
}
function getNum(){return (+localStorage.getItem('n')||0)+1;}
function wrap(ctx,text,maxW){const words=text.split(' '),lines=[];let l='';for(const w of words){const t=l?l+' '+w:w;if(ctx.measureText(t).width>maxW&&l){lines.push(l);l=w;}else l=t;}if(l)lines.push(l);return lines;}

function render(photo){
  const tpl=$('tpl').value,title=$('title').value,name=$('name').value.trim(),footer=$('footer').value;
  const cv=$('preview'),ctx=cv.getContext('2d'),now=new Date();
  const M=12, pw=W-2*M, ph=Math.round(pw*0.75);
  cv.height=1400;ctx.fillStyle='#fff';ctx.fillRect(0,0,W,1400);
  const SANS='Arial Black, Arial, Helvetica, sans-serif', MONO='"Courier New", monospace';
  const bold=(txt,x,y)=>{ctx.fillStyle='#000';ctx.strokeStyle='#000';ctx.lineWidth=1.2;ctx.strokeText(txt,x,y);ctx.fillText(txt,x,y);};
  const line=(y)=>{ctx.save();ctx.strokeStyle='#000';ctx.lineWidth=3;ctx.setLineDash([8,6]);ctx.beginPath();ctx.moveTo(M,y);ctx.lineTo(W-M,y);ctx.stroke();ctx.restore();};
  let y=10;

  if(tpl==='receipt'){
    ctx.textAlign='center';
    const TREE=['....#....','...###...','..#####..','...###...','..#####..','.#######.','..#####..','.#######.','#########','....#....','....#....'];
    const S=3,N=7,tw=9*S,gap=(W-2*M-N*tw)/(N-1);ctx.fillStyle='#000';
    for(let k=0;k<N;k++){const x0=Math.round(M+k*(tw+gap));
      TREE.forEach((r,ry)=>{for(let rx=0;rx<9;rx++)if(r[rx]==='#')ctx.fillRect(x0+rx*S,y+ry*S,S,S);});}
    y+=TREE.length*S+12;
    let fs=30;ctx.font='bold '+fs+'px '+SANS;
    while(ctx.measureText(title).width>W-2*M&&fs>16){fs--;ctx.font='bold '+fs+'px '+SANS;}
    bold(title,W/2,y+fs);y+=fs+14;
    line(y);y+=12;
  }
  if(tpl==='badge'){ctx.textAlign='center';ctx.font='bold 22px '+SANS;bold(title,W/2,y+22);y+=36;}

  if(photo){
    const sw=photo.videoWidth||photo.width,sh=photo.videoHeight||photo.height,s=Math.min(sw/pw,sh/ph);
    const c=document.createElement('canvas');c.width=pw;c.height=ph;const cx=c.getContext('2d');
    if(photo.tagName==='VIDEO'||photo._mirror){cx.translate(pw,0);cx.scale(-1,1);}
    cx.drawImage(photo,(sw-pw*s)/2,(sh-ph*s)/2,pw*s,ph*s,0,0,pw,ph);
    ctx.drawImage(dither(c,pw,ph,+$('contrast').value,+$('bright').value),M,y);
  } else {ctx.strokeStyle='#000';ctx.lineWidth=3;ctx.strokeRect(M+1,y+1,pw-2,ph-2);ctx.textAlign='center';ctx.font='bold 22px '+SANS;bold('ТВОЁ ФОТО',W/2,y+ph/2);}
  y+=ph+12;

  if(tpl==='receipt'){
    line(y);y+=8;
    const row=(a,b,fsz)=>{fsz=fsz||21;ctx.font='bold '+fsz+'px '+MONO;
      let bb=b;while(ctx.measureText(a+' '+bb).width>W-2*M-8&&bb.length>3)bb=bb.slice(0,-2);if(bb!==b)bb=bb.trim()+'…';
      ctx.textAlign='left';bold(a,M,y+fsz);ctx.textAlign='right';bold(bb,W-M,y+fsz);y+=fsz+10;};
    row('ДАТА',now.toLocaleDateString('ru-RU')+' '+now.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}),19);
    row('ГОСТЬ',name||'—');
    row('АУРА','100%');
    row('ДОЗА ВЕСЕЛЬЯ','∞ мкЗв');
    y+=2;line(y);y+=14;
    ctx.textAlign='center';ctx.font='bold 20px '+SANS;bold('К ВЫДАЧЕ:',W/2,y+20);y+=30;
    ctx.font='bold 22px '+SANS;
    for(const l of wrap(ctx,'1 ПОРЦИЯ НОВОГОДНЕГО ЧУДА',W-2*M)){bold(l,W/2,y+22);y+=28;}
    y+=6;
  } else if(tpl==='badge'){
    ctx.textAlign='center';let fs=44;ctx.font='bold '+fs+'px '+SANS;
    const txt=name||'ГОСТЬ';while(ctx.measureText(txt).width>W-2*M&&fs>18){fs-=2;ctx.font='bold '+fs+'px '+SANS;}
    bold(txt,W/2,y+fs);y+=fs+16;
    ctx.font='bold 17px '+SANS;for(const l of wrap(ctx,footer,W-2*M)){bold(l,W/2,y+17);y+=23;}
  }
  const H=Math.min(1400,y+4);
  const img=ctx.getImageData(0,0,W,H);cv.height=H;ctx.putImageData(img,0,0);
  const id=ctx.getImageData(0,0,W,H),d=id.data;
  for(let i=0;i<d.length;i+=4){const v=d[i]<200?0:255;d[i]=d[i+1]=d[i+2]=v;}
  ctx.putImageData(id,0,0);
}
['tpl','title','name','footer','contrast','bright'].forEach(i=>$(i).addEventListener('input',()=>render(lastPhoto)));

// ---------- Действия ----------
async function countdown(){const s=+$('timer').value||0;for(let i=s;i>0;i--){$('count').textContent=i;await sleep(1000);}$('count').textContent='';}
function snap(){const c=document.createElement('canvas');c.width=video.videoWidth;c.height=video.videoHeight;
  const x=c.getContext('2d');if(facing==='user'){x.translate(c.width,0);x.scale(-1,1);}x.drawImage(video,0,0);return c;}
let busy=false;
function setReview(on){
  $('still').classList.toggle('hidden',!on);
  $('liveActions').classList.toggle('hidden',on);
  $('reviewActions').classList.toggle('hidden',!on);
  if(on)$('still').src=lastPhoto.toDataURL('image/jpeg',0.9);
}
async function shot(){
  if(busy)return;busy=true;
  try{
    await countdown();lastPhoto=snap();render(lastPhoto);setReview(true);
    if($('autoPrint').checked)await doPrint();
  }catch(e){log('ОШИБКА '+errText(e));alert('Ошибка: '+errText(e));}
  busy=false;
}
async function doPrint(){
  const b=$('btnPrint'),t=b.textContent;b.textContent='ПЕЧАТАЮ...';b.disabled=true;
  try{await printCanvas($('preview'));}catch(e){log('ОШИБКА '+errText(e));alert('Ошибка: '+errText(e));}
  b.textContent=t;b.disabled=false;
}
$('btnShot').onclick=shot;
$('btnPrint').onclick=doPrint;
$('btnRetake').onclick=()=>{lastPhoto=null;setReview(false);render(null);};
$('btnKb').onclick=()=>$('name').blur();
$('name').addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur();});
$('btnPrinter').onclick=async()=>{log('нажато; bluetooth='+!!navigator.bluetooth);try{await connectPrinter();}catch(e){log('ОШИБКА '+errText(e));alert('Ошибка: '+errText(e));}};
$('file').onchange=e=>{const f=e.target.files[0];if(!f)return;const im=new Image();im.onload=()=>{lastPhoto=im;render(im);};im.src=URL.createObjectURL(f);};
startCam();render(null);
