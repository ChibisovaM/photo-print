
const W = 384;
const $ = id => document.getElementById(id);
const errText = e => (e && (e.name || e.message)) ? ((e.name||'')+': '+(e.message||'')) : String(e)+' '+JSON.stringify(e);
const log = m => { const l=$('log'); l.textContent = (new Date().toLocaleTimeString()+' '+m+'\n') + l.textContent; };

// ---------- Протокол «cat printer» (GB01/MX-семейство) ----------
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
  setStatus('подключён: '+(device.name||'принтер'),true); log('ok '+(device.name||'')+' ch='+writeCh.uuid);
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
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:1280}},audio:false});video.srcObject=stream;}
  catch(e){log('камера: '+e.message);}
}
$('btnFlip').onclick=()=>{facing=facing==='user'?'environment':'user';startCam();};

// ---------- Шаблоны ----------
function dither(src,w,h,contrast,bright){
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(src,0,0,w,h);
  const id=x.getImageData(0,0,w,h),d=id.data,g=new Float32Array(w*h);
  for(let i=0;i<w*h;i++){let v=0.299*d[i*4]+0.587*d[i*4+1]+0.114*d[i*4+2];v=(v-128)*contrast+128+bright;g[i]=Math.max(0,Math.min(255,v));}
  for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){const i=y*w+xx,old=g[i],nw=old<128?0:255,e=old-nw;g[i]=nw;
    if(xx+1<w)g[i+1]+=e*7/16; if(y+1<h){if(xx>0)g[i+w-1]+=e*3/16;g[i+w]+=e*5/16;if(xx+1<w)g[i+w+1]+=e/16;}}
  for(let i=0;i<w*h;i++){d[i*4]=d[i*4+1]=d[i*4+2]=g[i];d[i*4+3]=255;}
  x.putImageData(id,0,0);return c;
}
function getNum(){let n=+localStorage.getItem('n')||0;return n+1;}
function wrap(ctx,text,maxW){const words=text.split(' '),lines=[];let l='';for(const w of words){const t=l?l+' '+w:w;if(ctx.measureText(t).width>maxW&&l){lines.push(l);l=w;}else l=t;}if(l)lines.push(l);return lines;}
function render(photo){
  const tpl=$('tpl').value,title=$('title').value,name=$('name').value,footer=$('footer').value;
  const cv=$('preview'),ctx=cv.getContext('2d'),now=new Date();
  const pw=tpl==='badge'?W-24:W-16, ph=Math.round(pw*(tpl==='badge'?1:1.0));
  const H=tpl==='plain'?ph+20:tpl==='badge'?ph+260:ph+420;
  cv.height=H;ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle='#000';ctx.textAlign='center';
  let y=10;
  const mono='"Courier New",monospace';
  if(tpl==='receipt'){
    ctx.font='bold 26px '+mono;ctx.fillText(title,W/2,y+26);y+=40;
    ctx.font='16px '+mono;ctx.fillText('--------------------------',W/2,y+12);y+=24;
  }
  if(photo){const sw=photo.videoWidth||photo.width,sh=photo.videoHeight||photo.height,s=Math.min(sw/pw,sh/ph);
    const c=document.createElement('canvas');c.width=pw;c.height=ph;const cx=c.getContext('2d');
    cx.drawImage(photo,(sw-pw*s)/2,(sh-ph*s)/2,pw*s,ph*s,0,0,pw,ph);
    ctx.drawImage(dither(c,pw,ph,+$('contrast').value,+$('bright').value),(W-pw)/2,y);}
  y+=ph+8;
  if(tpl==='receipt'){
    ctx.font='16px '+mono;ctx.textAlign='left';
    const row=(a,b)=>{ctx.textAlign='left';ctx.fillText(a,10,y+14);ctx.textAlign='right';ctx.fillText(b,W-10,y+14);y+=22;};
    row('ЧЕК №',String(getNum()).padStart(4,'0'));
    row('ДАТА',now.toLocaleDateString('ru-RU')+' '+now.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}));
    row('ГОСТЬ',name||'—');
    row('Аура','100%');row('Доза веселья','∞ мкЗв');
    ctx.textAlign='left';ctx.fillText('--------------------------',10,y+12);y+=24;
    ctx.font='bold 20px '+mono;row('ИТОГО','1 СЧАСТЬЕ');
    ctx.textAlign='center';ctx.font='15px '+mono;
    for(const l of wrap(ctx,footer,W-20)){ctx.fillText(l,W/2,y+16);y+=20;}
    y+=8;let bx=20;const seed=now.getTime();let r=seed%9973;
    while(bx<W-20){r=(r*131+17)%9973;const bw=1+(r%4);ctx.fillRect(bx,y,bw,40);bx+=bw+1+(r%3);}
    y+=50;
  } else if(tpl==='badge'){
    ctx.textAlign='center';ctx.font='bold 40px sans-serif';
    for(const l of wrap(ctx,name||title,W-20)){ctx.fillText(l,W/2,y+44);y+=48;}
    ctx.font='20px sans-serif';ctx.fillText(footer,W/2,y+30);y+=40;
  }
  const trimmed=document.createElement('canvas');trimmed.width=W;trimmed.height=Math.min(H,y+10);
  trimmed.getContext('2d').drawImage(cv,0,0);cv.height=trimmed.height;ctx.drawImage(trimmed,0,0);
  const id=ctx.getImageData(0,0,W,cv.height),d=id.data;
  for(let i=0;i<d.length;i+=4){const v=d[i]<140?0:255;d[i]=d[i+1]=d[i+2]=v;}
  ctx.putImageData(id,0,0);
}
['tpl','title','name','footer','contrast','bright'].forEach(i=>$(i).addEventListener('input',()=>render(lastPhoto)));

// ---------- Действия ----------
async function countdown(){const s=+$('timer').value||0;for(let i=s;i>0;i--){$('count').textContent=i;await sleep(1000);}$('count').textContent='';}
function snap(){const c=document.createElement('canvas');c.width=video.videoWidth;c.height=video.videoHeight;
  const x=c.getContext('2d');if(facing==='user'){x.translate(c.width,0);x.scale(-1,1);}x.drawImage(video,0,0);return c;}
async function shot(){
  await countdown();lastPhoto=snap();render(lastPhoto);
  if($('autoPrint').checked){try{await printCanvas($('preview'));localStorage.setItem('n',getNum());}catch(e){log('ОШИБКА '+errText(e));}}
}
$('btnShot').onclick=shot;
$('btnPrinter').onclick=async()=>{log('нажато; bluetooth='+!!navigator.bluetooth);try{await connectPrinter();}catch(e){log('ОШИБКА '+errText(e));alert('Ошибка: '+errText(e));}};
$('btnPrintLast').onclick=()=>printCanvas($('preview')).catch(e=>log('ОШИБКА '+errText(e)));
$('btnTest').onclick=()=>{render(null);printCanvas($('preview')).catch(e=>log('ОШИБКА '+errText(e)));};
$('file').onchange=e=>{const f=e.target.files[0];if(!f)return;const im=new Image();im.onload=()=>{lastPhoto=im;render(im);};im.src=URL.createObjectURL(f);};
startCam();render(null);
