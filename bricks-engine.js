// «Кирпичи»: правила. Ничего не рисует и не знает о странице — только считает.
// Поле 10×15 клеток, кирпич — 1×0,5. Время идёт шагами по 1/120 секунды, поэтому на любом экране игра одинаковая.
(root=>{
const W=10,H=15,BH=.5,TOP=1,R=.17,PY=13.85,PH=.34,DT=1/120;
const sec=s=>Math.round(s/DT);
const T={WIDE:sec(16),SLOW:sec(10),FIRE:sec(7),GLUE:sec(14),HOLD:sec(6),IDLE:sec(9),CRUMBLE:sec(18)};
const PW=1.9,WIDE=2.9,LIVES=3,MAXL=5,KEYV=12,FALL=3.3,MAXB=6;
// обозначения: a, c–f обычный, s два удара, S три удара, # камень (не разбить), b взрывной
const HP={s:2,S:3,b:1};
// бонусы: wide платформа шире, balls ещё два мяча, slow мяч медленнее, fire мяч пробивает насквозь, glue платформа ловит мяч, life жизнь
const BONUS=[['wide',5],['balls',5],['slow',4],['fire',2],['glue',3],['life',1]];
const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

// Состояние игры: hold (мяч лежит на платформе) → play ⇄ hold (потерян мяч, жизни ещё есть) → win | over
class Game{
  constructor(rows,seed,speed,keep){
    this.W=W;this.H=H;this.rnd=rng(seed||1);this.base=speed||7;
    this.lives=keep?keep.lives:LIVES;this.events=[];this.t=0;
    this.bricks=[];
    rows.forEach((r,y)=>[...r].forEach((c,x)=>{if(c==='.'||c===' ')return;this.bricks[y*W+x]={c,x,y,hp:c==='#'?Infinity:HP[c]||1,hit:-99}}));
    // продолжение начатого уровня: что уже разбито
    if(keep&&keep.hp)[...keep.hp].forEach((h,i)=>{const b=this.bricks[i];if(b&&b.c!=='#'){if(h==='0')delete this.bricks[i];else b.hp=Math.min(b.hp,+h)}});
    this.total=rows.join('').replace(/[.# ]/g,'').length;
    this.p={x:W/2,w:PW,dir:0,target:null};
    this.serve();
  }
  get left(){let n=0;for(const b of this.bricks)if(b&&b.c!=='#')n++;return n}
  // для сохранения: сколько ударов осталось каждому кирпичу
  hpString(){let s='';for(let i=0;i<this.bricks.length;i++){const b=this.bricks[i];s+=!b?'0':b.c==='#'?'9':b.hp}return s}
  serve(){
    this.state='hold';this.fast=0;this.idle=0;this.calm=0;this.drops=[];this.tm={wide:0,slow:0,fire:0,glue:0};
    this.balls=[{x:this.p.x,y:PY-R,dx:0,dy:-1,stuck:.25,held:0}];
  }
  launch(){
    let any=false;
    for(const b of this.balls)if(b.stuck!=null){this.aim(b,b.stuck);b.stuck=null;any=true}
    if(any&&this.state==='hold')this.state='play';
    return any;
  }
  // от края платформы мяч уходит вбок, от середины — вверх
  aim(b,off){const a=clamp(off,-1,1)*1.08;b.dx=Math.sin(a);b.dy=-Math.cos(a);b.y=PY-R}
  speed(){return this.base*(1+Math.min(.4,this.fast*.006))*(this.tm.slow?.65:1)}
  step(){
    if(this.state==='win'||this.state==='over')return;
    this.t++;
    const p=this.p;
    for(const k in this.tm)if(this.tm[k])this.tm[k]--;
    p.w+=((this.tm.wide?WIDE:PW)-p.w)*.12;
    if(p.target!=null)p.x=p.target;else p.x+=p.dir*KEYV*DT;
    p.x=clamp(p.x,p.w/2,W-p.w/2);
    this.idle++;
    // последние кирпичи не заставляют гоняться за собой: если долго не попадать, рассыпаются по одному
    if(this.state==='play'&&++this.calm>T.CRUMBLE&&this.left<=3)this.smash(this.bricks.find(b=>b&&b.c!=='#'));
    for(const b of this.balls)this.move(b);
    this.balls=this.balls.filter(b=>b.y<H+.5);
    for(const d of this.drops){
      d.y+=FALL*DT;
      if(d.y>PY-.25&&d.y<PY+PH+.2&&Math.abs(d.x-p.x)<p.w/2+.35){d.got=true;this.take(d.k)}
    }
    this.drops=this.drops.filter(d=>!d.got&&d.y<H+.5);
    if(!this.left){this.state='win';this.drops=[];this.events.push({e:'win'});return}
    if(!this.balls.length){
      this.lives--;this.events.push({e:'lost'});
      if(this.lives>0)this.serve();else{this.state='over';this.balls=[];this.drops=[];this.events.push({e:'over'})}
    }
  }
  move(b){
    const p=this.p;
    if(b.stuck!=null){
      b.x=clamp(p.x+b.stuck*p.w/2,R,W-R);b.y=PY-R;
      if(this.state==='play'&&++b.held>T.HOLD){b.held=0;this.aim(b,b.stuck);b.stuck=null}
      return;
    }
    const v=this.speed()*DT,n=Math.ceil(v/.06),s=v/n;
    for(let i=0;i<n;i++){
      b.x+=b.dx*s;b.y+=b.dy*s;
      if(b.x<R){b.x=R;b.dx=Math.abs(b.dx);this.bounce(b)}else if(b.x>W-R){b.x=W-R;b.dx=-Math.abs(b.dx);this.bounce(b)}
      if(b.y<R){b.y=R;b.dy=Math.abs(b.dy);this.bounce(b)}
      this.wall(b);
      if(b.dy>0&&b.y+R>=PY&&b.y<PY+PH*.7&&Math.abs(b.x-p.x)<=p.w/2+R){
        const off=(b.x-p.x)/(p.w/2+R);
        this.events.push({e:'paddle',x:b.x});
        if(this.tm.glue){b.stuck=clamp(off,-.9,.9);b.held=0;b.y=PY-R;return}
        this.aim(b,off);
      }
    }
  }
  bounce(b){
    // мяч давно ничего не разбивал — чуть меняем направление, чтобы не ходил по кругу
    if(this.idle>T.IDLE){this.idle=T.IDLE-sec(1.5);const a=Math.atan2(b.dy,b.dx)+(this.rnd()<.5?-1:1)*(.15+this.rnd()*.3);b.dx=Math.cos(a);b.dy=Math.sin(a)}
    // почти горизонтальный полёт тянется бесконечно
    const m=.24;if(Math.abs(b.dy)<m){b.dy=(b.dy<0?-1:1)*m;b.dx=(b.dx<0?-1:1)*Math.sqrt(1-m*m)}
  }
  at(x,y){return x<0||x>=W||y<0?null:this.bricks[y*W+x]}
  wall(b){
    const x0=Math.floor(b.x-R),x1=Math.floor(b.x+R),y0=Math.floor((b.y-R-TOP)/BH),y1=Math.floor((b.y+R-TOP)/BH);
    let best=null,bd=R*R;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const k=this.at(x,y);if(!k)continue;
      const cx=clamp(b.x,x,x+1),cy=clamp(b.y,TOP+y*BH,TOP+(y+1)*BH),d=(b.x-cx)**2+(b.y-cy)**2;
      if(d<bd){bd=d;best={k,cx,cy}}
    }
    if(!best)return;
    const k=best.k;
    if(this.tm.fire&&k.c!=='#'){this.smash(k);return}
    let nx=b.x-best.cx,ny=b.y-best.cy;
    if(!nx&&!ny){nx=-b.dx;ny=-b.dy}
    // какой стороной ударились; если с этой стороны вплотную стоит другой кирпич, это не угол, а сплошная стена
    let side=Math.abs(nx)>Math.abs(ny);
    if(side&&this.at(k.x+Math.sign(nx),k.y))side=false;else if(!side&&this.at(k.x,k.y+Math.sign(ny)))side=true;
    if(side){const s=Math.sign(nx)||-Math.sign(b.dx)||1;b.dx=s*Math.abs(b.dx);b.x=(s>0?k.x+1:k.x)+s*R}
    else{const s=Math.sign(ny)||-Math.sign(b.dy)||1;b.dy=s*Math.abs(b.dy);b.y=TOP+(s>0?k.y+1:k.y)*BH+s*R}
    this.bounce(b);
    if(k.c==='#'){k.hit=this.t;this.events.push({e:'stone',x:k.x,y:k.y});return}
    if(--k.hp>0){k.hit=this.t;this.idle=0;this.calm=0;this.events.push({e:'hit',x:k.x,y:k.y,c:k.c});return}
    this.smash(k);
  }
  smash(k){
    const q=[k];this.idle=0;this.calm=0;
    while(q.length){
      const b=q.shift(),i=b.y*W+b.x;if(this.bricks[i]!==b)continue;
      delete this.bricks[i];this.fast++;
      this.events.push({e:'break',x:b.x,y:b.y,c:b.c});
      if(b.c==='b')for(let y=b.y-1;y<=b.y+1;y++)for(let x=b.x-1;x<=b.x+1;x++){const o=this.at(x,y);if(o&&o.c!=='#')q.push(o)}
      else if(this.drops.length<3&&this.rnd()<.17)this.drops.push({x:b.x+.5,y:TOP+b.y*BH+.25,k:this.pick()});
    }
  }
  pick(){
    let list=BONUS;if(this.lives>=MAXL)list=list.filter(b=>b[0]!=='life');
    let r=this.rnd()*list.reduce((s,b)=>s+b[1],0);
    for(const [k,n] of list)if((r-=n)<0)return k;
    return'wide';
  }
  take(k){
    if(k==='life')this.lives=Math.min(MAXL,this.lives+1);
    else if(k==='balls'){
      const src=this.balls.find(b=>b.stuck==null)||this.balls[0];
      if(src)for(const t of [-.45,.45]){if(this.balls.length>=MAXB)break;
        const a=Math.atan2(src.dy,src.dx)+t,b={x:src.x,y:src.y,dx:Math.cos(a),dy:Math.sin(a),stuck:null,held:0};
        if(src.stuck!=null)b.dy=-Math.abs(b.dy);this.bounce(b);this.balls.push(b)}
    }else this.tm[k]=T[k.toUpperCase()];
    this.events.push({e:'bonus',k});
  }
}
root.BRICKS={Game,W,H,BH,TOP,R,PY,PH,DT,T,LIVES,HP,BONUS};
})(typeof window==='undefined'?globalThis:window);
