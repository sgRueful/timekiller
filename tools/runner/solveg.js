// Проверка уровней со стражами: поиск по действиям героя на настоящем движке, стражи двигаются как в игре.
// Случайность стражей заменена постоянной (rnd=0.3), поэтому проверяется один вариант их поведения.
const R=require('../../runner-engine.js');
const LV=require('../../runner-levels.js');
const RV=+(process.env.RND||.3),rnd=()=>RV;
function clone(g){
  const c=Object.create(R.Game.prototype);Object.assign(c,g);
  c.p=Object.assign({},g.p);c.guards=g.guards.map(q=>Object.assign({},q));c.gold=new Set(g.gold);c.holes=new Map(g.holes);
  c.input={dir:null,dig:0};c.events=[];c.rnd=rnd;return c;
}
const ACTS=['L','R','U','D','xL','xR','W'];
function run(s,n){for(let k=0;k<n&&s.state==='play';k++)s.step()}
function apply(g,a){
  const s=clone(g);
  if(a==='W'){run(s,6);return s}
  if(a[0]==='x'){const d=a==='xL'?-1:1;if(s.p.t||!s.canDig(d))return null;s.input.dig=d;s.step();s.input.dig=0;for(let k=0;k<20&&s.p.t>0&&s.state==='play';k++)s.step();return s}
  s.input.dir=a;s.step();s.input.dir=null;
  if(s.state!=='play')return s;
  if(s.p.t===0)return null;
  for(let k=0;k<60&&s.state==='play';k++){if(s.p.t===0&&s.support(s.p.x,s.p.y,null))break;s.step()}
  return s;
}
const key=s=>s.p.x+','+s.p.y+'|'+[...s.gold].sort((a,b)=>a-b).join('.')+'|'+[...s.holes].map(([c,t])=>c+':'+(t>>3)).sort().join('.')+'|'+s.guards.map(q=>q.gone?'g'+(q.gone>>3):q.x+','+q.y+','+q.tx+','+q.ty+(q.trap?'t'+(q.trap>>3):'')+(q.carry?'c':'')).join(';')+(s.revealed?'R':'');
function solve(rows,limit=+process.env.LIM||600000){
  const g0=new R.Game(rows);g0.rnd=rnd;
  const seen=new Set([key(g0)]);let fr=[[g0,'']];let depth=0;
  while(fr.length){
    depth++;const nx=[];
    for(const [g,path] of fr)for(const a of ACTS){
      const s=apply(g,a);if(!s||s.state==='dead')continue;
      const p2=path+(path?' ':'')+a;
      if(s.state==='won')return{ok:true,path:p2,states:seen.size};
      const k=key(s);if(seen.has(k))continue;seen.add(k);nx.push([s,p2]);
      if(seen.size>limit)return{ok:false,why:'много состояний',states:seen.size,depth};
    }
    // широкий луч: оставляем лучшие по собранному золоту
    nx.sort((a,b)=>a[0].left()-b[0].left()||(b[0].revealed?1:0)-(a[0].revealed?1:0)||(a[0].revealed?a[0].p.y-b[0].p.y:0));
    fr=nx.slice(0,6000);
  }
  return{ok:false,why:'нет решения',states:seen.size};
}
function replay(rows,path){const g=new R.Game(rows);g.rnd=rnd;let s=g;for(const a of path.split(' ')){s=apply(s,a);if(!s)return'невозможно '+a}return s.state}
module.exports={solve,replay};
if(require.main===module){
  const only=process.argv.slice(2).map(Number);
  LV.SETS[1].forEach((lv,k)=>{if(only.length&&!only.includes(k+1))return;if(!lv.rows.join('').includes('E'))return;
    const t0=Date.now(),r=solve(lv.rows);
    console.log(`${k+1} «${lv.name}»:`,r.ok?`проходится за ${r.path.split(' ').length} действий → ${replay(lv.rows,r.path)}`:r.why,`(${r.states} сост., ${((Date.now()-t0)/1000).toFixed(1)} с)`);
    if(r.ok)console.log('   ',r.path);
  });
}
