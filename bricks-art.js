// «Кирпичи»: рисунки. scene() — кадр игры, mini() — картинка на плитке главной.
const BRART=(()=>{
const COL={a:'#e8a33d',c:'#4fa3c7',d:'#d9536f',e:'#6fb56a',f:'#a077d1',s:'#b9c3cf',S:'#8492a6',b:'#c8372d','#':'#5a5560'};
const BON={wide:['#4fa3c7','↔'],balls:['#6fb56a','●'],slow:['#a077d1','½'],fire:['#e8662d','▲'],glue:['#e8c23d','∪'],life:['#d9536f','♥']};
const mix=(c,k)=>{const n=parseInt(c.slice(1),16),t=k>0?255:0,a=Math.abs(k),f=s=>Math.round(((n>>s)&255)*(1-a)+t*a);return`rgb(${f(16)},${f(8)},${f(0)})`};
function rr(c,x,y,w,h,r){c.beginPath();c.roundRect?c.roundRect(x,y,w,h,r):c.rect(x,y,w,h);}
function brick(c,x,y,w,h,k,hp,flash){
  const g=Math.max(1,w*.03),col=COL[k]||COL.a;x+=g;y+=g;w-=2*g;h-=2*g;
  const gr=c.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,mix(col,.22));gr.addColorStop(1,mix(col,-.16));
  c.fillStyle=gr;rr(c,x,y,w,h,h*.22);c.fill();
  c.fillStyle='rgba(255,255,255,.28)';c.fillRect(x+h*.2,y+h*.1,w-h*.4,Math.max(1,h*.09));
  if(k==='#'){c.strokeStyle='rgba(0,0,0,.35)';c.lineWidth=Math.max(1,h*.08);c.beginPath();for(let i=1;i<4;i++){c.moveTo(x+w*i/4+h*.2,y+h*.22);c.lineTo(x+w*i/4-h*.2,y+h*.78)}c.stroke()}
  else if(k==='b'){c.fillStyle='#ffe2a8';c.beginPath();for(let i=0;i<16;i++){const a=i*Math.PI/8,q=h*(i%2?.16:.36);c.lineTo(x+w/2+Math.cos(a)*q,y+h/2+Math.sin(a)*q)}c.fill()}
  else if(k==='s'||k==='S'){
    // заклёпки — сколько ударов ещё выдержит
    c.fillStyle='rgba(20,24,32,.62)';for(let i=0;i<hp;i++){c.beginPath();c.arc(x+w/2+(i-(hp-1)/2)*h*.42,y+h/2,h*.12,0,7);c.fill()}
  }
  if(flash>0){c.fillStyle=`rgba(255,255,255,${flash})`;rr(c,x,y,w,h,h*.22);c.fill()}
}
function ball(c,x,y,r,fire){
  if(fire){c.fillStyle='rgba(255,130,40,.35)';c.beginPath();c.arc(x,y,r*1.9,0,7);c.fill()}
  const g=c.createRadialGradient(x-r*.35,y-r*.4,r*.1,x,y,r);g.addColorStop(0,'#fff');g.addColorStop(1,fire?'#ff9a3d':'#e6d8c6');
  c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,7);c.fill();
}
function paddle(c,x,y,w,h,acc,glue){
  c.fillStyle=acc;rr(c,x-w/2,y,w,h,h/2);c.fill();
  c.fillStyle='rgba(255,255,255,.4)';rr(c,x-w/2+h*.45,y+h*.14,w-h*.9,h*.2,h*.1);c.fill();
  c.fillStyle='rgba(0,0,0,.3)';for(const s of [-1,1])c.fillRect(x+s*(w/2-h*1.1)-h*.09,y,h*.18,h);
  if(glue){c.strokeStyle='#e8c23d';c.lineWidth=Math.max(2,h*.2);c.beginPath();c.moveTo(x-w/2+h*.4,y);c.lineTo(x+w/2-h*.4,y);c.stroke()}
}
let parts=[],calm=false;
try{const m=matchMedia('(prefers-reduced-motion:reduce)');calm=m.matches;m.addEventListener('change',()=>{calm=m.matches})}catch(_){}
function burst(x,y,k){if(calm||parts.length>160)return;const n=k==='b'?14:6;for(let i=0;i<n;i++){const a=Math.random()*6.3,v=1+Math.random()*(k==='b'?5:2.6);parts.push({x:x+.2+Math.random()*.6,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-1.5,l:1,c:COL[k]||COL.a})}}
function clear(){parts=[]}
// G — BRICKS (размеры поля), cs — пикселей в клетке, dt — секунд с прошлого кадра
function scene(c,G,g,cs,acc,dt){
  const w=G.W*cs,h=G.H*cs;
  c.fillStyle='rgba(12,4,10,.5)';rr(c,0,0,w,h,cs*.25);c.fill();
  c.save();rr(c,0,0,w,h,cs*.25);c.clip();
  for(const b of g.bricks)if(b)brick(c,b.x*cs,(G.TOP+b.y*G.BH)*cs,cs,G.BH*cs,b.c,b.hp,Math.max(0,.7-(g.t-b.hit)*.05));
  for(const p of parts){p.l-=dt*1.9;p.vy+=9*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.l>0){c.globalAlpha=p.l;c.fillStyle=p.c;c.fillRect(p.x*cs-cs*.06,p.y*cs-cs*.06,cs*.12,cs*.12)}}
  c.globalAlpha=1;parts=parts.filter(p=>p.l>0);
  for(const d of g.drops)bonus(c,d.x*cs,d.y*cs,cs*.36,d.k);
  if(g.state!=='over')paddle(c,g.p.x*cs,G.PY*cs,g.p.w*cs,G.PH*cs,acc,g.tm.glue>0);
  for(const b of g.balls)ball(c,b.x*cs,b.y*cs,G.R*cs,g.tm.fire>0);
  c.restore();
}
function bonus(c,x,y,r,k){
  const [col,ch]=BON[k];c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.lineWidth=Math.max(1.5,r*.14);c.strokeStyle='#fff';c.stroke();
  c.fillStyle='#fff';c.font=`700 ${r*1.15}px system-ui,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(ch,x,y+r*.06);
}
function mini(cv,acc){
  const w=cv.clientWidth,h=cv.clientHeight,d=devicePixelRatio||1;if(!w||!h)return;
  cv.width=w*d;cv.height=h*d;const c=cv.getContext('2d');c.setTransform(d,0,0,d,0,0);
  const bw=40,bh=20,rows=['aacddca','ccesfcc','.eeb.f.'],x0=(w-7*bw)/2;
  rows.forEach((r,y)=>[...r].forEach((k,x)=>{if(k!=='.')brick(c,x0+x*bw,12+y*bh,bw,bh,k,2,0)}));
  for(let i=5;i>0;i--){c.globalAlpha=.09*(6-i);ball(c,w/2+14+i*8,86+i*7,6,false)}c.globalAlpha=1;
  ball(c,w/2+14,86,7,false);paddle(c,w/2+52,130,84,12,acc,false);
}
return{scene,mini,burst,clear,bonus,brick,BON};
})();
