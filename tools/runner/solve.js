// Проверка уровня «Runner»: поиск в ширину по действиям героя (без стражей) на настоящем движке.
// node solve.js — проверить все уровни из runner-levels.js
const R=require('../../runner-engine.js');
const LV=require('../../runner-levels.js');
function clone(g){
  const c=Object.create(R.Game.prototype);
  Object.assign(c,g);
  c.p=Object.assign({},g.p);c.guards=[];c.gold=new Set(g.gold);c.holes=new Map(g.holes);c.input={dir:null,dig:0};c.events=[];
  return c;
}
// Действия: шаг в сторону (держим, пока не дойдёт до клетки и не встанет), и «выкопать и прыгнуть в яму»:
// без стражей копать нужно только для того, чтобы провалиться сквозь пол. После прыжка ждём, пока яма зарастёт.
const ACTS=['L','R','U','D','xL','xR'];
function settle(s){s.input={dir:null,dig:0};for(let k=0;k<400&&s.state==='play';k++){if(s.p.t===0&&s.support(s.p.x,s.p.y,null))break;s.step()}}
function apply(g,a){
  const s=clone(g);
  if(a[0]==='x'){
    const d=a==='xL'?-1:1;
    if(!s.canDig(d))return null;
    s.input.dig=d;s.step();s.input.dig=0;
    for(let k=0;k<50&&s.p.t>0;k++)s.step();
    s.input.dir=d<0?'L':'R';s.step();
    if(s.p.t===0)return null;
    settle(s);
    for(let k=0;k<400&&s.state==='play'&&s.holes.size;k++)s.step();
    return s;
  }
  s.input.dir=a;
  s.step();
  if(s.state!=='play')return s;
  if(s.p.t===0)return null;          // ничего не произошло
  settle(s);
  return s;
}
const key=s=>s.p.x+','+s.p.y+'|'+[...s.gold].sort((a,b)=>a-b).join('.')+'|'+[...s.holes.keys()].sort().join('.')+(s.revealed?'R':'');
function solve(rows,limit=400000){
  const L=R.parse(rows);
  const g0=new R.Game(Object.assign({},L,{guards:[]}));
  const seen=new Map([[key(g0),null]]),q=[[g0,'']];
  for(let h=0;h<q.length;h++){
    const [g,path]=q[h];
    for(const a of ACTS){
      const s=apply(g,a);if(!s||s.state==='dead')continue;
      const p2=path+(path?' ':'')+a;
      if(s.state==='won')return{ok:true,path:p2,states:seen.size};
      const k=key(s);if(seen.has(k))continue;seen.set(k,1);
      if(seen.size>limit)return{ok:false,why:'слишком много состояний',states:seen.size};
      q.push([s,p2]);
    }
  }
  return{ok:false,why:'нет решения',states:seen.size};
}
// прогнать решение на «живой» игре (тоже без стражей), как это делала бы рука игрока
function replay(rows,path){
  let g=new R.Game(Object.assign({},R.parse(rows),{guards:[]}));
  for(const a of path.split(' ')){const s=apply(g,a);if(!s)return 'ход '+a+' невозможен';g=s}
  return g.state;
}
module.exports={solve,replay,apply,clone};
if(require.main===module){
  for(const set of Object.keys(LV.SETS)){
    LV.SETS[set].forEach((lv,k)=>{
      const rows=lv.rows,W=rows[0].length;
      const bad=rows.findIndex(r=>r.length!==W||/[^ #=H\-$SPE]/.test(r));
      const cnt=c=>rows.join('').split(c).length-1;
      if(bad>=0){console.log(set,k+1,'ошибка в строке',bad,JSON.stringify(rows[bad]));return}
      if(cnt('P')!==1){console.log(set,k+1,'героев:',cnt('P'));return}
      const t0=Date.now(),r=solve(rows);
      console.log(`${set}.${k+1} «${lv.name}» ${W}×${rows.length} золото ${cnt('$')} стражей ${cnt('E')}:`,r.ok?`решается за ${r.path.split(' ').length} действий`:r.why,`(${r.states} сост., ${Date.now()-t0} мс)`,r.ok?replay(rows,r.path):'');
      if(process.argv[2]==='-v'&&r.ok)console.log('   ',r.path);
    });
  }
}
