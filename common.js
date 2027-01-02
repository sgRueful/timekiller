// Общая часть игр: игроки, статистика, отправка в Supabase, окна, настройки и вид карт.
// Подключается до скрипта страницы: index.html — главный экран, spider.html — «Паук», freecell.html — FreeCell, mines.html — «Сапёр»,
// sokoban.html — «Сокобан», runner.html — «Runner», bricks.html — «Кирпичи», bukvograd.html — «Буквоград».

// Подключение к Supabase: адрес проекта и публичный ключ (publishable / anon).
const SUPA={url:'https://wfqnlssvxtpenboyuiqb.supabase.co',key:'sb_publishable_RXr0_ubNcTTry2xy-PUmmQ_72w5QWUe'};

// sec — раздел главного экрана: cards — пасьянсы, solo — Solo Leveling, friends — Leveling with friends
const GAMES={spider:{page:'spider.html',name:'Паук',sec:'cards'},freecell:{page:'freecell.html',name:'FreeCell',sec:'cards'},mines:{page:'mines.html',name:'Сапёр',sec:'solo'},sokoban:{page:'sokoban.html',name:'Сокобан',sec:'solo'},runner:{page:'runner.html',name:'Runner',sec:'solo'},bricks:{page:'bricks.html',name:'Кирпичи',sec:'solo'},bukvograd:{page:'bukvograd.html',name:'Буквоград',sec:'friends'}};
const HUB='./';
const SAVEKEYS={spider:'spider-save-v1',freecell:'freecell-save-v1',mines:'mines-save-v1',sokoban:'sokoban-save-v1',runner:'runner-save-v1',bricks:'bricks-save-v1',bukvograd:'bukvograd-save-v1'};
const PKEY='spider-players-v1',GKEY='spider-games-v1',QKEY='spider-queue-v1',LASTKEY='solitaire-last',AKEY='spider-alias-v1';
const LV={1:'1 масть',2:'2 масти',4:'4 масти'};
// «Сапёр»: уровень хранится в поле suits (1, 2, 4), как число мастей у «Паука»
const ML={1:{name:'Новичок',w:9,h:9,m:10},2:{name:'Любитель',w:16,h:16,m:40},4:{name:'Профи',w:30,h:16,m:99}};
// «Сокобан»: наборы уровней (номер набора — в поле suits), в каждом SK_N уровней; рекорд — самый дальний пройденный уровень
const SKS={1:'Разминка',2:'Склад',4:'Мастер'},SK_N=20;
// «Runner»: так же — набор в suits, номер уровня в score, попытки в moves. RN_SETS — наборы, которые уже есть
const RNS={1:'Разминка',2:'Шахта',4:'Мастер'},RN_N=10,RN_SETS=[1];
// «Кирпичи»: так же, как Runner
const BRS={1:'Разминка',2:'Крепость',4:'Мастер'},BR_N=10,BR_SETS=[1,2,4];
const LVN={sokoban:SK_N,runner:RN_N,bricks:BR_N}; // уровней в наборе
// «Буквоград»: в suits — уровень бота (3 — партия с друзьями по сети), в score — очки игрока
const BK={1:'Новичок',2:'Знаток',4:'Мастер'};
const VARIANTS=[
  {k:'spider:4',game:'spider',suits:4,label:'Паук · 4 масти',short:'Паук 4'},
  {k:'spider:2',game:'spider',suits:2,label:'Паук · 2 масти',short:'Паук 2'},
  {k:'spider:1',game:'spider',suits:1,label:'Паук · 1 масть',short:'Паук 1'},
  {k:'freecell:4',game:'freecell',suits:4,label:'FreeCell',short:'FreeCell'},
  ...[1,2,4].map(n=>({k:'mines:'+n,game:'mines',suits:n,label:'Сапёр · '+ML[n].name,short:'Сапёр · '+ML[n].name.toLowerCase()})),
  ...[1,2,4].map(n=>({k:'sokoban:'+n,game:'sokoban',suits:n,label:'Сокобан · '+SKS[n],short:'Сокобан · '+SKS[n].toLowerCase()})),
  ...RN_SETS.map(n=>({k:'runner:'+n,game:'runner',suits:n,label:'Runner · '+RNS[n],short:'Runner · '+RNS[n].toLowerCase()})),
  ...BR_SETS.map(n=>({k:'bricks:'+n,game:'bricks',suits:n,label:'Кирпичи · '+BRS[n],short:'Кирпичи · '+BRS[n].toLowerCase()})),
  ...[1,2,4].map(n=>({k:'bukvograd:'+n,game:'bukvograd',suits:n,label:'Буквоград · бот-'+BK[n].toLowerCase(),short:'Буквоград · '+BK[n].toLowerCase()})),
  {k:'bukvograd:3',game:'bukvograd',suits:3,label:'Буквоград · с друзьями',short:'Буквоград · друзья'}
];
// Чем меряется рекорд: score — больше очков, moves — меньше ходов, time — быстрее, level — дальше пройденный уровень (score)
const BEST={spider:'score',freecell:'moves',mines:'time',sokoban:'level',runner:'level',bricks:'level',bukvograd:'score'};
const $=id=>document.getElementById(id);

function lsGet(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(_){return d}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}}
function uid(){if(crypto.randomUUID)return crypto.randomUUID();const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return`${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`}
function esc(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function plural(n,a,b,c){const m=n%10,h=n%100;return m===1&&h!==11?a:m>=2&&m<=4&&(h<12||h>14)?b:c}
function fmt(s){const h=s/3600|0,m=(s/60|0)%60,x=String(s%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`}
function dt(v){const d=new Date(v);return d.toLocaleDateString('ru-RU',{day:'numeric',month:'short'})+', '+d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}

// ---------- карты ----------
const SP=['M50 4C36 28 6 40 6 64c0 15 11 25 24 25 8 0 14-4 17-9-1 9-5 15-12 18h30c-7-3-11-9-12-18 3 5 9 9 17 9 13 0 24-10 24-25C94 40 64 28 50 4z',
'M50 94C21 70 4 54 4 32 4 17 15 6 29 6c9 0 17 5 21 13 4-8 12-13 21-13 14 0 25 11 25 26 0 22-17 38-46 62z',
'M50 5a21 21 0 0 0-18 32A21 21 0 1 0 45 71c-1 10-5 16-13 21h36c-8-5-12-11-13-21a21 21 0 1 0 13-34A21 21 0 0 0 50 5z',
'M50 3 89 50 50 97 11 50z'];
const SU=SP.map(d=>`<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`);
const RK=['','Т','2','3','4','5','6','7','8','9','10','В','Д','К'];
// Колода «Алиса»: на тузах, валетах, дамах и королях — гравюры Джона Тенниела (1865), окрашенные в цвет масти
const PIC_S='shcd',PIC_R={1:'a',11:'j',12:'q',13:'k'};
// Колода «Узоры»: знаки масти кругами в поле 100×100, знак — [x, y, размер, поворот]. От 2 до 10 знаков столько же, сколько очков.
const ring=(n,r,size,from=0)=>Array.from({length:n},(_,i)=>{const a=from+i*360/n,t=a*Math.PI/180;return[50+r*Math.sin(t),50-r*Math.cos(t),size,a]});
const MID=size=>[[50,50,size,0]];
const PIPS={
  1:ring(4,13,15),2:ring(2,25,46),3:ring(3,27,42),4:ring(4,29,38,45),5:ring(5,32,35),6:ring(6,34,31),
  7:[...ring(6,35,29),...MID(28)],8:[...ring(4,31,34),...ring(4,46,21,45)],9:[...ring(4,31,34),...ring(4,46,21,45),...MID(22)],10:[...ring(5,35,32),...ring(5,16,14,36)],
  11:ring(4,50,25,45),12:ring(12,42,15),13:[...ring(4,38,23),...ring(4,53,23,45)]
};
function patternSvg(cd){
  const pip=([x,y,z,a],fill='currentColor')=>`<path fill="${fill}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a}) scale(${z/100}) translate(-50 -50)" d="${SP[cd.s]}"/>`;
  const small=PIPS[cd.r].map(p=>pip(p,cd.r===1?'var(--card)':undefined)).join('');
  return`<svg viewBox="0 0 100 100" aria-hidden="true">${cd.r===1?pip([50,50,96,0]):''}${small}${cd.r>10?`<text x="50" y="68" text-anchor="middle" font-size="50" font-weight="700" fill="currentColor">${RK[cd.r]}</text>`:''}</svg>`;
}
// Колоды «целиком» (full): буква и масть в двух углах, на В, Д, К — старинный рисунок <колода>/<масть><фигура>.webp.
// Поле карты 100×140, знаки от 2 до 10 — как на обычных картах: [x, y], нижняя половина перевёрнута.
const SPOTS=(()=>{
  const rows={2:[41,99],3:[41,70,99],4:[40,60,80,100]},side=n=>rows[n].flatMap(y=>[[25,y],[75,y]]),mid=(...y)=>y.map(v=>[50,v]);
  return{1:mid(70),2:mid(41,99),3:mid(41,70,99),4:side(2),5:[...side(2),...mid(70)],6:side(3),7:[...side(3),...mid(55.5)],8:[...side(3),...mid(55.5,84.5)],9:[...side(4),...mid(70)],10:[...side(4),...mid(50,90)]};
})();
function fullSvg(cd,deck){
  const suit=(x,y,z,extra='')=>`<path transform="translate(${x-z/2} ${y-z/2}) scale(${z/100})" d="${SP[cd.s]}"${extra}/>`;
  const halo=' stroke="#fff" paint-order="stroke" stroke-linejoin="round"',name=deck.rk?.[cd.r]||RK[cd.r];
  const corner=`<text x="5" y="27" font-size="29" font-weight="700" stroke-width="5"${halo}${cd.r===10?' textLength="29" lengthAdjust="spacingAndGlyphs"':''}>${name}</text>`+suit(cd.r===10?46:cd.r===12?40:37,17,19,' stroke-width="26"'+halo);
  const spots=(SPOTS[cd.r]||[]).map(([x,y])=>y>70?`<g transform="rotate(180 ${x} ${y})">${suit(x,y,19)}</g>`:suit(x,y,cd.r===1?46:19)).join('');
  return`<svg viewBox="0 0 100 140" aria-hidden="true" fill="currentColor">${spots}${corner}<g transform="rotate(180 50 70)">${corner}</g></svg>`;
}
function faceHtml(cd){
  const court=cd.r>10,deck=DECKS.find(d=>d.id===LOOK.deck);
  if(deck?.full)
    return`<div class="f w"${court?` style="background-image:url(${deck.id}/${PIC_S[cd.s]}${PIC_R[cd.r]}.webp)"`:''}>${fullSvg(cd,deck)}</div>`;
  if(LOOK.deck==='pattern')
    return`<div class="f u"><span class="tl">${RK[cd.r]}</span><span class="tr">${SU[cd.s]}</span><i class="pat">${patternSvg(cd)}</i></div>`;
  if(LOOK.deck==='alice'&&PIC_R[cd.r])
    return`<div class="f p"><span class="tl">${RK[cd.r]}</span><span class="tr">${SU[cd.s]}</span><i class="pic" style="--pic:url(alice/${PIC_S[cd.s]}${PIC_R[cd.r]}.webp)"></i></div>`;
  return`<div class="f${court?' c':''}"><span class="tl">${RK[cd.r]}</span><span class="tr">${SU[cd.s]}</span><em>${court?RK[cd.r]:SU[cd.s]}</em></div>`;
}
function cardEl(cd){
  const el=document.createElement('div');
  el.className='cd'+(cd.s%2?' r':'');
  el.dataset.id=cd.id;el.dataset.s=cd.s;el.dataset.r=cd.r;
  el.innerHTML=faceHtml(cd);
  return el;
}
// Перерисовать лица всех карт на странице (после смены колоды)
function refaceAll(){document.querySelectorAll('.cd[data-r]').forEach(el=>{if(!el.closest('.dk'))el.innerHTML=faceHtml({s:+el.dataset.s,r:+el.dataset.r})})}
// ---------- внешний вид: рубашки и цвет стола ----------
const SETKEY='solitaire-look';
const svgUrl=body=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 140' preserveAspectRatio='xMidYMid slice'>${body}</svg>`)}")`;
const C='#f3e9dc';
function webSvg(){
  const cx=50,cy=70,N=12;let p='';
  for(let i=0;i<N;i++){const a=i/N*Math.PI*2;p+=`M${cx} ${cy}L${(cx+Math.cos(a)*95).toFixed(1)} ${(cy+Math.sin(a)*95).toFixed(1)}`}
  for(let r=7;r<95;r+=8){for(let i=0;i<N;i++){
    const a1=i/N*Math.PI*2,a2=(i+1)/N*Math.PI*2,am=(a1+a2)/2,rm=r*.86;
    p+=`M${(cx+Math.cos(a1)*r).toFixed(1)} ${(cy+Math.sin(a1)*r).toFixed(1)}Q${(cx+Math.cos(am)*rm).toFixed(1)} ${(cy+Math.sin(am)*rm).toFixed(1)} ${(cx+Math.cos(a2)*r).toFixed(1)} ${(cy+Math.sin(a2)*r).toFixed(1)}`}}
  return`<path d='${p}' fill='none' stroke='${C}' stroke-opacity='.4' stroke-width='.8'/><ellipse cx='50' cy='73' rx='3.6' ry='4.6' fill='${C}' fill-opacity='.75'/><circle cx='50' cy='66.5' r='2.4' fill='${C}' fill-opacity='.75'/>`;
}
function sunSvg(){
  let p='';
  for(let i=0;i<32;i+=2){const a1=i/32*Math.PI*2,a2=(i+1)/32*Math.PI*2;
    p+=`M50 70L${(50+Math.cos(a1)*120).toFixed(1)} ${(70+Math.sin(a1)*120).toFixed(1)}L${(50+Math.cos(a2)*120).toFixed(1)} ${(70+Math.sin(a2)*120).toFixed(1)}Z`}
  return`<path d='${p}' fill='${C}' fill-opacity='.13'/><circle cx='50' cy='70' r='17' fill='none' stroke='${C}' stroke-opacity='.55' stroke-width='1.2'/><circle cx='50' cy='70' r='11' fill='${C}' fill-opacity='.3'/><circle cx='50' cy='70' r='24' fill='none' stroke='${C}' stroke-opacity='.3' stroke-width='.8'/>`;
}
const BACKS=[
  {id:'web',name:'Паутина',bg:'linear-gradient(155deg,#16707a,#0a3940)',svg:webSvg},
  {id:'rhomb',name:'Ромбы',bg:'linear-gradient(155deg,#b3243d,#650d20)',svg:()=>`<defs><pattern id='p' width='14' height='20' x='1' patternUnits='userSpaceOnUse'><path d='M7 0L14 10L7 20L0 10Z' fill='none' stroke='${C}' stroke-opacity='.3' stroke-width='.8'/><circle cx='7' cy='10' r='1.1' fill='${C}' fill-opacity='.35'/></pattern></defs><rect width='100' height='140' fill='url(#p)'/><path d='M50 42L76 70L50 98L24 70Z' fill='#7a1026' stroke='${C}' stroke-opacity='.75' stroke-width='1.4'/><path d='M50 53L66 70L50 87L34 70Z' fill='none' stroke='${C}' stroke-opacity='.5' stroke-width='.8'/>`},
  {id:'scale',name:'Чешуя',bg:'linear-gradient(155deg,#2c55a0,#13254f)',svg:()=>`<defs><pattern id='p' width='12' height='12' x='2' patternUnits='userSpaceOnUse'><path d='M0 12A6 6 0 0 1 12 12M-6 6A6 6 0 0 1 6 6M6 6A6 6 0 0 1 18 6' fill='none' stroke='${C}' stroke-opacity='.33' stroke-width='.8'/></pattern></defs><rect width='100' height='140' fill='url(#p)'/><circle cx='50' cy='70' r='17' fill='#183066' stroke='${C}' stroke-opacity='.7' stroke-width='1.3'/><circle cx='50' cy='70' r='10' fill='none' stroke='${C}' stroke-opacity='.5' stroke-width='.8'/>`},
  {id:'tartan',name:'Клетка',bg:'linear-gradient(155deg,#2f7040,#143a20)',svg:()=>`<defs><pattern id='p' width='20' height='20' patternUnits='userSpaceOnUse'><rect y='7' width='20' height='6' fill='#000' fill-opacity='.22'/><rect x='7' width='6' height='20' fill='#000' fill-opacity='.22'/><rect x='9.4' width='1.2' height='20' fill='${C}' fill-opacity='.35'/><rect y='9.4' width='20' height='1.2' fill='#e8c24a' fill-opacity='.45'/><rect x='2' width='.6' height='20' fill='${C}' fill-opacity='.18'/><rect y='2' width='20' height='.6' fill='${C}' fill-opacity='.18'/></pattern></defs><rect width='100' height='140' fill='url(#p)'/>`},
  {id:'sun',name:'Солнце',bg:'linear-gradient(155deg,#d18a2c,#7a3a0e)',svg:sunSvg},
  {id:'cat',name:'Чеширский Кот',bg:'linear-gradient(155deg,#c42a40,#6e0d1f)',img:'alice/back.webp',svg:()=>`<defs><pattern id='p' width='16' height='16' x='2' patternUnits='userSpaceOnUse'><path d='M8 5.5c-1-1.6-3.6-1.2-3.6.9 0 1.6 1.8 2.8 3.6 4.3 1.8-1.5 3.6-2.7 3.6-4.3 0-2.1-2.6-2.5-3.6-.9z' fill='${C}' fill-opacity='.16'/></pattern></defs><rect width='100' height='140' fill='url(#p)'/><rect x='9' y='9' width='82' height='122' rx='5' fill='none' stroke='${C}' stroke-opacity='.55' stroke-width='1'/><ellipse cx='50' cy='70' rx='33' ry='30' fill='#8a1529' stroke='${C}' stroke-opacity='.7' stroke-width='1.2'/>`},
  {id:'dots',name:'Горошек',bg:'linear-gradient(155deg,#474a54,#1c1e24)',svg:()=>`<defs><pattern id='p' width='10' height='10' patternUnits='userSpaceOnUse'><circle cx='5' cy='5' r='1.6' fill='${C}' fill-opacity='.32'/><circle cx='0' cy='0' r='.8' fill='${C}' fill-opacity='.2'/><circle cx='10' cy='0' r='.8' fill='${C}' fill-opacity='.2'/><circle cx='0' cy='10' r='.8' fill='${C}' fill-opacity='.2'/><circle cx='10' cy='10' r='.8' fill='${C}' fill-opacity='.2'/></pattern></defs><rect width='100' height='140' fill='url(#p)'/><rect x='30' y='46' width='40' height='48' rx='6' fill='none' stroke='#43d9c6' stroke-opacity='.75' stroke-width='1.4'/><rect x='36' y='52' width='28' height='36' rx='3' fill='none' stroke='${C}' stroke-opacity='.45' stroke-width='.8'/>`}
];
// felt — середина стола, felt2 — подсветка сверху, bar — шапка и низ (и надписи на кнопках цвета акцента), box — окна, mute — второстепенный текст, acc — акцент в тон столу
const FELTS=[
  {id:'wine',acc:'#f29c86',name:'Вишнёвый',felt:'#4a1322',felt2:'#6e2236',bar:'#26080f',box:'#2a0a14',mute:'#dcbcc4'},
  {id:'green',acc:'#7fe3a4',name:'Зелёное сукно',felt:'#0f4a2c',felt2:'#1c6c41',bar:'#062014',box:'#0b2a1b',mute:'#bfd8c8'},
  {id:'blue',acc:'#7cc6ff',name:'Синий',felt:'#14315b',felt2:'#234b80',bar:'#081629',box:'#0d1d36',mute:'#c2cee0'},
  {id:'graphite',acc:'#c7d0dc',name:'Графит',felt:'#2b2e34',felt2:'#42464e',bar:'#141518',box:'#1d1f23',mute:'#c9ccd2'},
  {id:'walnut',acc:'#f0b35c',name:'Орех',felt:'#4a2f1c',felt2:'#6c462a',bar:'#22150c',box:'#2b1b10',mute:'#ddc9b7'},
  {id:'plum',acc:'#cfa6ff',name:'Слива',felt:'#3a1846',felt2:'#58296b',bar:'#1b0a21',box:'#25102d',mute:'#d6c2de'}
];
// show — три карты для образца в настройках: [масть, номинал]
const DECKS=[{id:'classic',name:'Классическая'},{id:'alice',name:'Алиса'},{id:'pattern',name:'Узоры',show:[[1,10],[0,13],[3,8]]},
  {id:'atlas',name:'Атласная',full:true,show:[[1,13],[0,11],[1,12]]},{id:'english',name:'Английская',full:true,rk:{1:'A',11:'J',12:'Q',13:'K'},show:[[1,13],[0,11],[1,12]]}];
let LOOK=Object.assign({back:'web',felt:'wine',deck:'classic',tap:'single',auto:'always'},lsGet(SETKEY,{}));
// Ход по нажатию на карту: одно нажатие, двойное или выключено
const TAPS=[{id:'single',name:'Одно нажатие'},{id:'double',name:'Двойное'},{id:'off',name:'Выключено'}];
// FreeCell: карты сами уходят в «дом» — всегда, только когда партия уже решена, или никогда
const AUTOS=[{id:'always',name:'Всегда'},{id:'end',name:'В конце партии'},{id:'off',name:'Никогда'}];
let lastTap={id:null,t:0};
function onTap(id,fn){
  const m=LOOK.tap;
  if(m==='off')return;
  if(m!=='double'){fn();return}
  const now=Date.now();
  if(lastTap.id===id&&now-lastTap.t<450){lastTap={id:null,t:0};fn()}else lastTap={id,t:now};
}
// Разлёт карт по очереди; возвращает, сколько мс займёт вся анимация
function stagger(list,step){
  list.forEach((el,k)=>{el.style.transitionDelay=k*step+'ms';setTimeout(()=>{el.style.transitionDelay=''},k*step+480)});
  return list.length?(list.length-1)*step+290:0;
}
const backOf=id=>BACKS.find(b=>b.id===id)||BACKS[0];
const feltOf=id=>FELTS.find(f=>f.id===id)||FELTS[0];
const backCss=b=>(b.img?`url(${b.img}) center/66% auto no-repeat,`:'')+`${svgUrl(b.svg())} center/cover no-repeat,${b.bg}`;
function applyLook(){
  const r=document.documentElement.style,b=backOf(LOOK.back),f=feltOf(LOOK.felt);
  r.setProperty('--back',backCss(b));
  for(const k of ['felt','felt2','bar','box','mute','acc'])r.setProperty('--'+k,f[k]);
  const n=parseInt(f.acc.slice(1),16);r.setProperty('--accs',`rgba(${n>>16},${n>>8&255},${n&255},.14)`);
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=f.bar;
}
const webPattern=applyLook; // старое имя: страницы вызывают его при загрузке
applyLook();

function openSet(){
  if(!$('set')){
    document.body.insertAdjacentHTML('beforeend',`<div id="set" class="ov" hidden>
  <div class="box wide" role="dialog" aria-modal="true" aria-labelledby="setH">
    <button id="setX" class="x" aria-label="Закрыть">×</button>
    <h2 id="setH">Настройки</h2>
    <div id="setCards">
    <h4>Колода</h4>
    <div class="decks" id="setD">${DECKS.map(d=>`<button data-id="${d.id}"><span class="dk" data-deck="${d.id}"></span><span>${d.name}</span></button>`).join('')}</div>
    <h4>Ход по нажатию на карту</h4>
    <div class="seg3" id="setT">${TAPS.map(t=>`<button data-id="${t.id}">${t.name}</button>`).join('')}</div>
    <h4>Карты сами уходят в «дом» <small>(FreeCell)</small></h4>
    <div class="seg3" id="setA">${AUTOS.map(t=>`<button data-id="${t.id}">${t.name}</button>`).join('')}</div>
    <h4>Рубашка карт</h4>
    <div class="backs" id="setB">${BACKS.map(b=>`<button data-id="${b.id}"><i style="background:${esc(backCss(b))}"></i><span>${b.name}</span></button>`).join('')}</div>
    </div>
    <h4>Цвет стола</h4>
    <div class="felts" id="setF">${FELTS.map(f=>`<button data-id="${f.id}"><i style="background:radial-gradient(120% 90% at 50% 0%,${f.felt2},${f.felt} 70%)"></i><span>${f.name}</span></button>`).join('')}</div>
    <button id="setOk" class="go">Готово</button>
  </div>
</div>`);
    const close=()=>{$('set').hidden=true};
    $('setX').onclick=close;$('setOk').onclick=close;
    $('set').addEventListener('click',e=>{if(e.target.id==='set')close()});
    const pick=(box,key)=>$(box).addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||LOOK[key]===b.dataset.id)return;
      LOOK[key]=b.dataset.id;
      // к «Алисе» — рубашка с Чеширским Котом, но её можно поменять
      if(key==='deck')LOOK.back=LOOK.deck==='alice'?'cat':LOOK.back==='cat'?'web':LOOK.back;
      lsSet(SETKEY,LOOK);applyLook();if(key==='deck')refaceAll();markSet();
      dispatchEvent(new Event('lookchange'));
    });
    pick('setD','deck');pick('setB','back');pick('setF','felt');pick('setT','tap');pick('setA','auto');
  }
  $('setCards').hidden=GAMES[HK&&HK.game]?.sec!=='cards';
  markSet();$('set').hidden=false;
}
// ---------- правила ----------
const RULES={
spider:{t:'Паук',h:`<p class="lead">Две колоды, 104 карты. Цель — собрать 8 рядов от короля до туза одной масти. Собранный ряд сам уходит со стола.</p>
<ul>
<li>Карту кладут на карту <b>на единицу старше</b>, масть любая: 7 на 8, дама на короля.</li>
<li>Группой переносится только ряд <b>одной масти</b> по порядку. Закрытая карта открывается, когда с неё всё убрали.</li>
<li>В пустой столбец можно положить любую карту или ряд.</li>
<li><b>Сдать</b> — по карте в каждый столбец, всего 5 сдач. Нельзя, пока есть пустой столбец.</li>
<li>Счёт: в начале 500, каждый ход и отмена −1, собранный ряд +100.</li>
<li>1, 2 или 4 масти — чем больше мастей, тем труднее.</li>
<li>Каждая раздача заранее проверена решателем: её <b>точно можно разложить</b>. Номер раздачи — в шапке; сыграть её заново можно через «Новая».</li>
</ul>`},
freecell:{t:'FreeCell',h:`<p class="lead">Одна колода, все карты открыты. Цель — переложить все карты в «дом» (справа вверху): по мастям от туза до короля.</p>
<ul>
<li>В столбцах карты кладут <b>по убыванию с чередованием цвета</b>: красную 7 на чёрную 8.</li>
<li>Слева вверху — 4 <b>свободные ячейки</b>, в каждую помещается одна любая карта.</li>
<li>Берётся верхняя карта столбца. Группу по порядку можно перенести целиком, если хватает свободных ячеек и пустых столбцов.</li>
<li>В пустой столбец можно положить любую карту.</li>
<li><b>Заново</b> — начать эту же раздачу сначала. Почти любая раздача решается.</li>
</ul>`},
mines:{t:'Сапёр',h:`<p class="lead">На поле спрятаны мины. Цель — открыть все клетки без мин.</p>
<ul>
<li>Цифра в открытой клетке — сколько мин в соседних 8 клетках.</li>
<li>Пустая клетка значит, что рядом мин нет: соседние клетки откроются сами.</li>
<li>Клетку, где точно мина, отмечают <b>флажком</b>. Счётчик «Мины» показывает, сколько мин ещё не отмечено.</li>
<li>Первая открытая клетка всегда без мины.</li>
<li>Уровни: новичок 9×9 и 10 мин, любитель 16×16 и 40 мин, профи 30×16 и 99 мин. Рекорд — самое быстрое время.</li>
</ul>`,ctl:`<li><b>Нажатие</b> открывает клетку, <b>долгое нажатие</b> или правая кнопка мыши ставит флажок.</li>
<li>Кнопка <b>Флажок</b> меняет их местами: нажатие ставит флажок, долгое — открывает.</li>
<li>Нажатие на цифру, вокруг которой уже стоят все флажки, открывает остальных соседей.</li>
<li><b>Подсказка</b> показывает клетку, которая точно без мины, если её можно вычислить.</li>`},
sokoban:{t:'Сокобан',h:`<p class="lead">Вы — кладовщик на складе. Цель — расставить все ящики на отмеченные места.</p>
<ul>
<li>Ящик можно только <b>толкать</b>, и только один за раз. Тянуть нельзя.</li>
<li>Ящик в углу или у стены без цели уже не вытащить — думайте наперёд. Ошиблись — <b>Отменить</b>.</li>
<li>Следующий уровень открывается, когда пройден предыдущий. Наборы: «Разминка», «Склад», «Мастер»; в «Своём наборе» можно играть уровни, вставленные текстом.</li>
<li>Рекорд — самый дальний пройденный уровень набора. Меньше ходов — лучше, лучший результат по каждому уровню запоминается.</li>
</ul>`,ctl:`<li><b>Смахивание</b> по полю, стрелки или WASD — шаг в эту сторону.</li>
<li><b>Нажатие</b> на свободную клетку — кладовщик сам дойдёт туда; на ящик рядом с ним — толкнёт его.</li>
<li><b>Отменить</b> (или Z) — шаг назад, <b>Заново</b> (или R) — уровень сначала.</li>`},
runner:{t:'Runner',h:`<p class="lead">Вы — искатель сокровищ в подземелье. Соберите всё золото и уйдите наверх, не попавшись стражам.</p>
<ul>
<li>Герой бегает по полу, лазает по <b>лестницам</b> и перебирается по <b>перекладинам</b>, держась руками. С перекладины можно спрыгнуть вниз. Если под ногами пусто — падает.</li>
<li><b>Кирпичный пол</b> можно прокопать слева или справа от себя (камень — нельзя). Через несколько секунд яма зарастает: кто в ней остался — погибает.</li>
<li><b>Стражи</b> гонятся за героем. Страж, упавший в яму, застревает и отдаёт золото, если нёс; по голове застрявшего стража можно пройти. Вылезает он через пару секунд. Если яма заросла вместе со стражем — он появится снова на своём месте.</li>
<li>Стражи подбирают золото по пути и потом бросают где-нибудь.</li>
<li>Когда собрано всё золото, появляется <b>лестница наверх</b>. Поднимитесь по ней до самого верха — уровень пройден.</li>
<li>Попался стражу или замуровало в яме — уровень начинается сначала, а счётчик попыток растёт. Жизней нет: пробовать можно сколько угодно.</li>
<li>Следующий уровень открывается, когда пройден предыдущий. Рекорд — самый дальний пройденный уровень набора; для каждого уровня запоминаются лучшее время и число попыток.</li>
</ul>`,ctl:`<li>На телефоне: <b>крестовина</b> слева (палец можно вести, не отрывая) и две кнопки <b>«копать»</b> справа — слева и справа от героя.</li>
<li>На компьютере: <b>стрелки</b> или WASD — идти, <b>Z</b> и <b>X</b> — копать слева и справа.</li>
<li>Уровень ждёт первого нажатия. <b>Пауза</b> (пробел или P) — остановить; игра сама встаёт на паузу, если свернуть приложение.</li>
<li><b>Заново</b> (R) — уровень сначала, это тоже попытка.</li>`},
bricks:{t:'Кирпичи',h:`<p class="lead">Отбивайте мяч платформой и разбейте все кирпичи на поле.</p>
<ul>
<li>От середины платформы мяч летит вверх, от края — в сторону: так можно целиться.</li>
<li><b>Обычный</b> кирпич разбивается с одного удара. <b>Серый с точками</b> — с двух или трёх: точек столько, сколько ударов осталось. <b>Взрывной</b> (красный со вспышкой) разносит всех соседей. <b>Тёмный камень</b> не разбить, и он не считается.</li>
<li>Из кирпичей иногда падают <b>бонусы</b> — ловите их платформой: ↔ платформа шире, ● ещё два мяча, ½ мяч медленнее, ▲ мяч пробивает насквозь, ∪ платформа ловит мяч, ♥ ещё одна жизнь.</li>
<li>На уровень три жизни. Жизнь пропадает, когда упал последний мяч. Кончились все — уровень начинается сначала, а счётчик попыток растёт.</li>
<li>Если остались один-три кирпича и в них долго не попасть, они рассыпаются сами.</li>
<li>Следующий уровень открывается, когда пройден предыдущий. Рекорд — самый дальний пройденный уровень набора; для каждого уровня запоминаются лучшее время и число попыток.</li>
</ul>`,ctl:`<li>На телефоне: <b>ведите пальцем</b> в любом месте поля — платформа поедет следом. <b>Отпустите палец</b> — мяч полетит.</li>
<li>На компьютере: платформа следует за <b>мышью</b>, нажатие запускает мяч. Или <b>стрелки</b> (A и D) и пробел.</li>
<li><b>Пауза</b> (P) — остановить; игра сама встаёт на паузу, если свернуть приложение. Начатый уровень сохраняется: разбитые кирпичи не вернутся.</li>
<li><b>Заново</b> (R) — уровень сначала, это тоже попытка.</li>`},
bukvograd:{t:'Буквоград',h:`<p class="lead">Составляйте слова из своих 7 букв на поле, как в кроссворде, и набирайте очки. Побеждает тот, у кого больше очков.</p>
<ul>
<li>Слова — <b>нарицательные существительные в начальной форме</b>: КОТ, НОЖНИЦЫ, КОФЕ. Имён, названий и сокращений нет. Ё пишется как Е.</li>
<li>Первое слово проходит через <b>звезду</b> в центре. Дальше каждое новое слово должно касаться букв, которые уже лежат на поле.</li>
<li>За один ход можно выложить <b>несколько слов</b> — в разных местах поля, по строке и по столбцу. Слова читаются слева направо и сверху вниз. (В партиях, начатых до этого правила, буквы хода ставятся в один ряд.)</li>
<li>Все слова, которые получились на поле от новых букв, должны быть настоящими — и все приносят очки.</li>
<li>Очки слова — сумма цен букв (цифра в уголке). Цветные клетки работают только в тот ход, когда на них поставили букву:</li>
</ul>
<div class="legend"><i style="background:#5d9cbf">×2</i><span>буква ×2</span><i style="background:#2f6ea3">×3</i><span>буква ×3</span><i style="background:#c77a8c">×2</i><span>слово ×2 (и звезда)</span><i style="background:#b8432f">×3</i><span>слово ×3</span></div>
<ul>
<li>Все 7 букв за один ход — <b>+20</b> очков.</li>
<li><b>Звёздочка</b> заменяет любую букву, но сама очков не приносит.</li>
<li>После хода буквы добираются из мешка до 7. Вместо хода можно <b>обменять</b> буквы (пока в мешке не меньше 7) или сказать <b>пас</b>.</li>
<li>Партия кончается, когда мешок пуст и у кого-то кончились буквы, или после 4 пропущенных ходов подряд. Оставшиеся буквы вычитаются из очков, а тому, кто выложил все, их цена прибавляется.</li>
<li><b>Новая партия</b> — на отдельном экране: соперник (бот или друзья), поле — 15×15 (классика), 17×17 или 21×21 (чем больше поле, тем больше букв в мешке) — и галочка <b>«Без слов из 2 букв»</b>: тогда в этой партии никто, и бот тоже, не может составить слово из двух букв, даже поперёк. Выбор запоминается.</li>
<li>Бот бывает трёх уровней: новичок, знаток и мастер.</li>
<li><b>С друзьями по сети</b> — от 2 до 4 игроков, каждый на своём телефоне. Соперников выбирают из общего списка игроков. Ходить можно когда удобно: партия ждёт, а на главном экране видно, где ваш ход. Любой участник может завершить партию досрочно — тогда ему засчитывается поражение.</li>
<li>Партию с ботом тоже можно завершить досрочно (в «Партиях») — это поражение. Если начать новую, не доиграв, начатая засчитывается так же; экран «Новая партия» об этом предупредит.</li>
<li><b>Счёт встреч</b> (в «Партиях» и в конце сетевой партии) — сколько партий вы сыграли с каждым соперником и кто сколько выиграл. В партии на троих-четверых каждая пара сравнивается по своим очкам.</li>
<li>Словарь: <b>OpenCorpora</b> (opencorpora.org), лицензия CC BY-SA 3.0.</li>
</ul>`,ctl:`<li><b>Нажмите</b> букву внизу, потом клетку на поле — или перетащите букву пальцем.</li>
<li><b>Двойное нажатие</b> по полю — приблизить (поле двигается пальцем), ещё раз — обратно.</li>
<li>Нажатие на свою букву на поле возвращает её. Стрелка слева от букв возвращает все, кнопка справа — перемешивает.</li>
<li>Над буквами видно, какие слова получились и сколько очков принесут. <b>Ход</b> (или Enter) — подтвердить.</li>
<li>Нажатие на счёт вверху показывает все ходы партии. <b>Партии</b> — начатые партии, новая партия и счёт встреч.</li>`}};
function openRules(){
  const r=RULES[HK.game];if(!r)return;
  if(!$('rules')){
    document.body.insertAdjacentHTML('beforeend',`<div id="rules" class="ov" hidden><div class="box wide" role="dialog" aria-modal="true" aria-labelledby="rT"><button id="rX" class="x" aria-label="Закрыть">×</button><h2 id="rT"></h2><div id="rB" class="rules"></div><h4>Управление</h4><ul id="rCtl" class="rules"></ul><button id="rOk" class="go">Понятно</button></div></div>`);
    const close=()=>{$('rules').hidden=true};
    $('rX').onclick=close;$('rOk').onclick=close;
    $('rules').addEventListener('click',e=>{if(e.target.id==='rules')close()});
  }
  $('rT').textContent=r.t;$('rB').innerHTML=r.h;
  $('rCtl').innerHTML=r.ctl||`<li>Карты перетаскивают пальцем.</li><li>${LOOK.tap==='off'?'Ход по нажатию выключен — это меняется в настройках (шестерёнка).':`${LOOK.tap==='double'?'Двойное нажатие':'Нажатие'} на карту отправляет её на лучшее место. Это меняется в настройках (шестерёнка).`}</li><li><b>Подсказка</b> показывает возможный ход, <b>Отменить</b> — шаг назад.</li>`;
  $('rules').hidden=false;
}

function markSet(){
  document.querySelectorAll('#setT button').forEach(b=>b.classList.toggle('on',b.dataset.id===LOOK.tap));
  document.querySelectorAll('#setA button').forEach(b=>b.classList.toggle('on',b.dataset.id===LOOK.auto));
  document.querySelectorAll('#setD button').forEach(b=>b.classList.toggle('on',b.dataset.id===LOOK.deck));
  document.querySelectorAll('#setD .dk').forEach(box=>{
    if(box.firstChild)return;
    const keep=LOOK.deck;LOOK.deck=box.dataset.deck;
    (DECKS.find(d=>d.id===box.dataset.deck).show||[[1,13],[0,12],[3,1]]).forEach(([s,r],i)=>{const el=cardEl({id:-1,s,r});el.classList.add('up');el.style.transform=`translate(${i*30}px,${Math.abs(i-1)*4}px) rotate(${(i-1)*8}deg)`;box.appendChild(el)});
    LOOK.deck=keep;
  });
  document.querySelectorAll('#setB button').forEach(b=>b.classList.toggle('on',b.dataset.id===backOf(LOOK.back).id));
  document.querySelectorAll('#setF button').forEach(b=>b.classList.toggle('on',b.dataset.id===feltOf(LOOK.felt).id));
}

// ---------- игроки ----------
let P=lsGet(PKEY,{list:[],cur:null});
if(!P||!Array.isArray(P.list))P={list:[],cur:null};
if(P.cur&&!P.list.some(p=>p.id===P.cur))P.cur=P.list.length?P.list[0].id:null;
function curP(){return P.list.find(p=>p.id===P.cur)}
function saveKey(game){const k=SAVEKEYS[game];return P.cur?k+':'+P.cur:k}
// Один игрок = одно имя на всех устройствах (регистр и лишние пробелы не важны).
// Если такое имя уже есть в общей базе, берём ту запись; иначе создаём новую.
const nameKey=n=>String(n).trim().replace(/\s+/g,' ').toLowerCase();
async function addPlayer(name){
  name=name.trim().replace(/\s+/g,' ').slice(0,30);
  if(!name){toast('Введите имя');return null}
  if(P.list.some(p=>nameKey(p.name)===nameKey(name))){toast('Такой игрок уже есть');return null}
  const known=(await serverPlayers(3000)).get(nameKey(name));
  if(P.list.some(p=>nameKey(p.name)===nameKey(name)))return null; // успели добавить, пока ждали ответ
  const p=known?{id:known.id,name:known.name}:{id:uid(),name};
  P.list.push(p);lsSet(PKEY,P);
  if(known)toast('Нашёлся игрок '+known.name+' — статистика общая со всех устройств');
  else queue('players',{id:p.id,name:p.name});
  return p;
}
// Игроки из общей базы: имя → самая ранняя запись с этим именем. Без связи — пустой список.
// strict — при ошибке не молчать, а бросить её дальше
async function serverPlayers(wait,strict){
  if(!SUPA.url||!SUPA.key)return new Map();
  try{
    const req=api('players?select=id,name,created_at&order=created_at.asc,id.asc&limit=2000');
    const rows=wait?await Promise.race([req,new Promise((_,no)=>setTimeout(()=>no(new Error('timeout')),wait))]):await req;
    const m=new Map();for(const r of rows){const k=nameKey(r.name);if(!m.has(k))m.set(k,r)}
    linkPlayers(m,new Map(rows.map(r=>[r.id,r.name])));
    return m;
  }catch(e){if(strict)throw e;return new Map()}
}
// Игрок, созданный на этом телефоне, когда в базе уже было такое имя (например, без связи),
// переводится на ту запись: партии, сохранённые игры и текущий игрок. Старые партии на сервере
// всё равно засчитываются этому имени — сводка stats объединяет одинаковые имена.
// Имя главнее в базе: если игрока там переименовали, телефон берёт новое имя по его id.
function linkPlayers(m,names){
  const alias=lsGet(AKEY,{});let changed=false;
  for(const p of P.list){
    const now=names.get(p.id);if(now&&now!==p.name){p.name=now;changed=true}
    const c=m.get(nameKey(p.name));
    if(!c||c.id===p.id||P.list.some(x=>x.id===c.id))continue;
    const old=p.id;alias[old]=c.id;p.id=c.id;p.name=c.name;if(P.cur===old)P.cur=c.id;changed=true;
    lsSet(GKEY,lsGet(GKEY,[]).map(g=>g.player_id===old?Object.assign(g,{player_id:c.id}):g));
    for(const k of Object.values(SAVEKEYS)){
      const sv=lsGet(k+':'+old,null);if(!sv)continue;
      if(!localStorage.getItem(k+':'+c.id)){if(sv.S)sv.S.pid=c.id;lsSet(k+':'+c.id,sv)}
      try{localStorage.removeItem(k+':'+old)}catch(_){}
    }
  }
  if(!changed)return;
  lsSet(AKEY,alias);lsSet(PKEY,P);
  if(HK){updChip();if(HK.game==='hub')HK.reload()}
}
const realId=id=>lsGet(AKEY,{})[id]||id;

// ---------- статистика ----------
// g: {id, player_id, game, suits, won, score, moves, seconds}
function recordGame(g){
  if(!g.player_id||!g.moves)return;
  g.player_id=realId(g.player_id);
  g.finished_at=new Date().toISOString();
  const all=lsGet(GKEY,[]);all.push(g);if(all.length>3000)all.splice(0,all.length-3000);lsSet(GKEY,all);
  queue('games',g);
  loadTotals(g.player_id);
}
function games(pid){return lsGet(GKEY,[]).filter(g=>realId(g.player_id)===pid)}
const vkey=g=>(g.game||'spider')+':'+g.suits;
// Рекорд: в «Пауке» — лучший счёт, во FreeCell — меньше всего ходов, в «Сапёре» — лучшее время
function summary(list){
  const o={};
  for(const v of VARIANTS){
    const a=list.filter(g=>vkey(g)===v.k),w=a.filter(g=>g.won),b=BEST[v.game];
    const time=w.length?Math.min(...w.map(g=>g.seconds)):null;
    o[v.k]={games:a.length,wins:w.length,time,
      best:!w.length?null:b==='moves'?Math.min(...w.map(g=>g.moves)):b==='time'?time:Math.max(...w.map(g=>g.score))}; // score и level — наибольший score
  }
  return o;
}
// Счёт игрока со всех устройств: снимок сводки stats с сервера (хранится и без связи) + партии этого телефона, которых в снимке ещё нет:
// законченные после него и ждавшие отправки в тот момент. Пока снимка нет — только партии этого телефона.
const TKEY='solitaire-totals-v1',TOTALS_MS=30000;
function totals(pid){
  const t=lsGet(TKEY,{})[pid],list=games(pid);
  if(pid&&SUPA.url&&SUPA.key&&Date.now()-(totalsTry[pid]||0)>TOTALS_MS)loadTotals(pid);
  if(!t)return summary(list);
  const wait=new Set(t.wait),extra=summary(list.filter(g=>Date.parse(g.finished_at)>t.at||wait.has(g.id))),n=x=>x==null?null:Number(x),s={};
  const pick=(a,b,hi)=>a==null?b:b==null?a:hi?Math.max(a,b):Math.min(a,b);
  for(const v of VARIANTS){
    const r=t.rows.find(x=>x.game+':'+x.suits===v.k)||{},w=extra[v.k],m=BEST[v.game],time=pick(n(r.best_time),w.time,false);
    s[v.k]={games:(n(r.games)||0)+w.games,wins:(n(r.wins)||0)+w.wins,time,
      best:m==='time'?time:m==='moves'?pick(n(r.best_moves),w.best,false):pick(n(r.best_score),w.best,true)}; // score и level
  }
  return s;
}
// Обновить снимок. true — получилось. Если счёт изменился, страница перерисует его сама.
const totalsTry={};
async function loadTotals(pid){
  if(!pid||!SUPA.url||!SUPA.key)return false;
  totalsTry[pid]=Date.now();
  try{
    for(let again=0;;again++){
      await sync();
      for(let i=0;syncing&&i<50;i++)await new Promise(ok=>setTimeout(ok,100)); // отправку мог начать кто-то раньше
      const at=Date.now(),wait=lsGet(QKEY,{games:[]}).games.map(g=>g.id);
      const rows=await api(`stats?select=game,suits,games,wins,best_score,best_moves,best_time&player_id=eq.${encodeURIComponent(pid)}`);
      if(again<2&&games(pid).some(g=>Date.parse(g.finished_at)>at))continue; // партия закончилась, пока ждали ответ: в снимке она или нет — неизвестно
      const all=lsGet(TKEY,{});if(all[pid]&&all[pid].at>at)return true; // соседний запрос оказался свежее
      const same=all[pid]&&JSON.stringify([all[pid].rows,all[pid].wait])===JSON.stringify([rows,wait]);
      all[pid]={at,wait,rows};lsSet(TKEY,all);
      if(!same&&P.cur===pid&&HK){if(HK.stats)HK.stats();if($('dlg')&&!$('dlg').hidden)dlgStats()}
      return true;
    }
  }catch(_){return false}
}
// Пройденные уровни «Сокобана», Runner и «Кирпичей» — общие для всех устройств: каждая победа уже лежит в базе (score — номер уровня).
// Победы с сервера добавляются к местным и никогда их не убирают, поэтому загружать можно сколько угодно раз.
// Прогресс игрока: {done:{набор:{уровень:результат}}, srv:{набор:самый дальний уровень в базе}, last, lastN}
const LEVELS_OF={
  sokoban:{key:'sokoban-prog-v1:',row:g=>({m:g.moves,t:g.seconds}),better:(a,b)=>a.m<b.m},
  runner:{key:'runner-prog-v1:',row:g=>({a:g.moves,t:g.seconds}),better:(a,b)=>a.a<b.a||a.a===b.a&&a.t<b.t},
  bricks:{key:'bricks-prog-v1:',row:g=>({a:g.moves,t:g.seconds}),better:(a,b)=>a.a<b.a||a.a===b.a&&a.t<b.t}
};
const levelsTry={};
async function syncLevels(game){
  const pid=P.cur,me=curP(),o=LEVELS_OF[game],k=game+pid;
  if(!me||!SUPA.url||!SUPA.key||Date.now()-(levelsTry[k]||0)<TOTALS_MS)return;
  levelsTry[k]=Date.now();
  try{
    // одно имя — один игрок: у него может быть несколько записей
    const same=(await api('players?select=id,name&limit=2000')).filter(p=>nameKey(p.name)===nameKey(me.name)).map(p=>p.id);
    const ids=[...new Set([pid,...same])].join(','),rows=[],N=1000;
    for(let from=0;;from+=N){
      const part=await api(`games?select=suits,score,moves,seconds&game=eq.${game}&won=is.true&player_id=in.(${ids})&order=created_at.asc,id.asc&limit=${N}&offset=${from}`);
      rows.push(...part);if(part.length<N)break;
    }
    const pr=lsGet(o.key+pid,{}),was=JSON.stringify(pr);pr.done=pr.done||{};pr.srv=pr.srv||{};
    for(const g of rows){
      const d=pr.done[g.suits]=pr.done[g.suits]||{},r=o.row(g);
      if(!d[g.score]||o.better(r,d[g.score]))d[g.score]=r;
      pr.srv[g.suits]=Math.max(pr.srv[g.suits]||0,g.score);
    }
    if(JSON.stringify(pr)===was)return;
    lsSet(o.key+pid,pr);
    if(P.cur===pid&&HK&&HK.stats)HK.stats();
  }catch(_){}
}
// С какого уровня открыть набор: где остановились, а если он уже пройден (здесь или на другом устройстве) — первый непройденный
function startLevel(pr,set,count){
  const d=(pr.done||{})[set]||{},last=(pr.lastN||{})[set]||1;
  if(!d[last])return last;
  for(let n=1;n<=count;n++)if(!d[n])return n;
  return last;
}
// Рекорд строкой: «1104», «87 ходов», «1:23»
function bestText(game,b){return b==null?'—':BEST[game]==='moves'?`${b} ${plural(b,'ход','хода','ходов')}`:BEST[game]==='time'?fmt(b):BEST[game]==='level'?`уровень ${b}`:String(b)}

// ---------- Supabase ----------
function queue(t,row){const q=lsGet(QKEY,{players:[],games:[]});q[t].push(row);lsSet(QKEY,q);sync()}
function pending(){return lsGet(QKEY,{players:[],games:[]}).games.length}
function api(path,opt){
  opt=opt||{};
  const h=Object.assign({apikey:SUPA.key},opt.headers||{});
  if(SUPA.key.startsWith('eyJ'))h.Authorization='Bearer '+SUPA.key;
  return fetch(SUPA.url.replace(/\/+$/,'')+'/rest/v1/'+path,Object.assign({},opt,{headers:h})).then(async r=>{
    if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;try{e.code=(await r.json()).code}catch(_){}throw e}
    return opt.method==='POST'?null:r.json();
  });
}
const post=(t,rows)=>api(t+'?on_conflict=id',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(rows)});
// Запись выбрасывается, только если она сама испорчена (нарушает проверки таблицы).
// Любая другая ошибка — запись остаётся в очереди до следующей попытки.
const NEWGAMES=['mines','sokoban','runner','bricks','bukvograd'];
const broken=e=>['23514','22P02','23502','22001','22003'].includes(e.code);
let syncing=false;
async function sync(){
  if(!SUPA.url||!SUPA.key||syncing)return;
  syncing=true;
  try{
    for(const t of ['players','games']){
      const rows=lsGet(QKEY,{players:[],games:[]})[t];
      if(!rows.length)continue;
      let done=rows.map(r=>r.id);
      try{await post(t,rows)}
      catch(e){
        if(e.status!==400&&e.status!==409)throw e;
        done=[];
        // Партии новых игр не выбрасываем: пока supabase.sql не обновлён, база их не примет, но они дождутся
        for(const r of rows){try{await post(t,[r]);done.push(r.id)}catch(e2){if(broken(e2)&&!(NEWGAMES.includes(r.game)&&e2.code==='23514'))done.push(r.id);else if(!broken(e2))throw e2}}
      }
      const q=lsGet(QKEY,{players:[],games:[]}),ids=new Set(done);
      q[t]=q[t].filter(r=>!ids.has(r.id));lsSet(QKEY,q);
    }
    if(!linked){linked=true;serverPlayers()}
  }catch(_){}
  syncing=false;
}
let linked=false;

// ---------- окна ----------
let HK=null,toastT=0;
function toast(m){const t=$('toast');if(!t)return;t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2300)}
const icons=g=>g.split('').map(i=>`<i class="${i%2?'rd':''}">${SU[i]}</i>`).join('');

function mountUI(hooks){
  HK=hooks;
  document.body.insertAdjacentHTML('beforeend',`
<div id="toast" role="status" aria-live="polite"></div>
<div id="dlg" class="ov" hidden>
  <div class="box wide" role="dialog" aria-modal="true" aria-labelledby="dT">
    <button id="dX" class="x" aria-label="Закрыть">×</button>
    <h2 id="dT">Новая партия</h2>
    <p id="dP">Выберите игру.</p>
    <button id="dRe" class="go" hidden>Сыграть эту раздачу заново</button>
    <div class="grp" data-sec="cards"><h4>Паук</h4><div class="lv">
      <button data-g="spider" data-s="1"><b>${icons('0')}</b><span>1 масть</span><small></small></button>
      <button data-g="spider" data-s="2"><b>${icons('01')}</b><span>2 масти</span><small></small></button>
      <button data-g="spider" data-s="4"><b>${icons('0123')}</b><span>4 масти</span><small></small></button>
    </div></div>
    <div class="grp" data-sec="cards"><h4>FreeCell</h4><div class="lv one">
      <button data-g="freecell" data-s="4"><b>${icons('0123')}</b><span>Новая раздача</span><small></small></button>
    </div></div>
    <div class="grp" data-sec="solo"><h4>Сапёр</h4><div class="lv">
      ${[1,2,4].map(n=>`<button data-g="mines" data-s="${n}"><b class="sz">${ML[n].w}×${ML[n].h}</b><span>${ML[n].name}</span><small></small></button>`).join('')}
    </div></div>
    <div class="grp" data-sec="solo"><h4>Сокобан</h4><div class="lv">
      ${[1,2,4].map(n=>`<button data-g="sokoban" data-s="${n}"><b class="sz">${'▪'.repeat(n===4?3:n)}</b><span>${SKS[n]}</span><small></small></button>`).join('')}
    </div></div>
    <div class="grp" data-sec="solo"><h4>Runner</h4><div class="lv${RN_SETS.length===1?' one':''}">
      ${RN_SETS.map(n=>`<button data-g="runner" data-s="${n}"><b class="sz">${'▪'.repeat(n===4?3:n)}</b><span>${RNS[n]}</span><small></small></button>`).join('')}
    </div></div>
    <div class="grp" data-sec="solo"><h4>Кирпичи</h4><div class="lv">
      ${BR_SETS.map(n=>`<button data-g="bricks" data-s="${n}"><b class="sz">${'▪'.repeat(n===4?3:n)}</b><span>${BRS[n]}</span><small></small></button>`).join('')}
    </div></div>
    <div class="grp" data-sec="friends"><h4>Буквоград — против бота</h4><div class="lv">
      ${[1,2,4].map(n=>`<button data-g="bukvograd" data-s="${n}"><b class="sz">${'★'.repeat(n===4?3:n)}</b><span>${BK[n]}</span><small></small></button>`).join('')}
    </div></div>
    <div class="grp" data-sec="friends"><div class="lv one">
      <button data-g="bukvograd" data-s="3"><span>С друзьями по сети</span><small></small></button>
    </div></div>
    <button id="dMenu">На главный экран</button>
  </div>
</div>
<div id="pnl" class="ov" hidden>
  <div class="box wide" role="dialog" aria-modal="true" aria-label="Игроки и статистика">
    <div class="tabs"><button data-t="pl">Игроки</button><button data-t="me">Статистика</button><button data-t="top">Рекорды</button></div>
    <section id="tpl">
      <div id="plList" class="pl"></div>
      <form id="plAdd" class="add"><input id="plName" maxlength="30" placeholder="Имя нового игрока" autocomplete="off" aria-label="Имя нового игрока"><button>Добавить</button></form>
      <h4>Все игроки</h4>
      <p id="allNote" class="note"></p>
      <div class="scroll"><table id="allTab"></table></div>
    </section>
    <section id="tme" hidden>
      <h3 id="meName"></h3>
      <p id="meNote" class="note"></p>
      <div class="scroll"><table id="meTab"></table></div>
      <h4>Последние партии</h4>
      <ol id="meLast" class="last"></ol>
    </section>
    <section id="ttop" hidden>
      <div class="seg" id="topSeg">${VARIANTS.map(v=>`<button data-k="${v.k}">${v.short}</button>`).join('')}</div>
      <p id="topNote" class="note"></p>
      <div class="scroll"><table id="topTab"></table></div>
      <p id="topWins" class="note wins"></p>
    </section>
    <button id="pClose">Закрыть</button>
  </div>
</div>
<div id="hello" class="ov" hidden>
  <form id="helloF" class="box" role="dialog" aria-modal="true" aria-labelledby="hT">
    <h2 id="hT">Кто играет?</h2>
    <p>Имя нужно для статистики и общей таблицы рекордов. Уже играли на другом устройстве — введите то же имя, и статистика будет общей. Других игроков можно добавить потом, нажав на имя вверху.</p>
    <input id="helloName" maxlength="30" placeholder="Имя" autocomplete="off" aria-label="Имя игрока">
    <button id="bHello">Играть</button>
  </form>
</div>`);

  $('bPl').onclick=()=>openPnl('pl');
  $('pClose').onclick=closePnl;
  $('pnl').addEventListener('click',e=>{if(e.target.id==='pnl')closePnl()});
  document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{tab=b.dataset.t;drawPnl()});
  document.querySelectorAll('#topSeg button').forEach(b=>b.onclick=()=>{topK=b.dataset.k;drawTop()});
  $('plList').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.id!==P.cur){HK.save();P.cur=b.dataset.id;lsSet(PKEY,P);$('dlg').hidden=true;HK.reload();toast('Играет '+curP().name)}
    closePnl();
  });
  $('plAdd').addEventListener('submit',async e=>{
    e.preventDefault();
    const b=e.submitter||$('plAdd').querySelector('button');b.disabled=true;
    const p=await addPlayer($('plName').value);b.disabled=false;if(!p)return;
    $('plName').value='';HK.save();P.cur=p.id;lsSet(PKEY,P);$('dlg').hidden=true;HK.reload();closePnl();toast('Играет '+p.name);
  });
  $('helloF').addEventListener('submit',async e=>{
    e.preventDefault();
    $('bHello').disabled=true;
    const p=await addPlayer($('helloName').value);$('bHello').disabled=false;if(!p)return;
    P.cur=p.id;lsSet(PKEY,P);
    HK.adopt(p.id);
    $('hello').hidden=true;updChip();
  });
  $('dX').onclick=closeDlg;
  $('dlg').addEventListener('click',e=>{if(e.target.id==='dlg')closeDlg()});
  $('dMenu').onclick=toHub;
  if($('bHome'))$('bHome').onclick=toHub;
  if($('bGear'))$('bGear').onclick=openSet;
  if($('bInfo'))$('bInfo').onclick=openRules;
  document.querySelectorAll('#dlg .lv button').forEach(b=>b.onclick=()=>{
    const g=b.dataset.g,s=+b.dataset.s;
    closeDlg();
    if(g===HK.game)HK.newGame(s);else go(g,s);
  });

  if(GAMES[HK.game])lsSet(LASTKEY,HK.game);
  if(!P.list.length)$('hello').hidden=false;
  updChip();
  sync();
  addEventListener('online',sync);
  setInterval(sync,60000);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)HK.save()});
}
function updChip(){const cp=curP();$('bPl').textContent=cp?cp.name:'Игрок'}
// Перейти к другой игре; с suits — сразу новая партия
function go(game,suits){
  HK.save();lsSet(LASTKEY,game);
  location.href=GAMES[game].page+(suits?'#new-'+suits:'');
}
function toHub(){HK.save();location.href=HUB}
// Если страницу открыли с #new-N — начать новую партию
function takeNewHash(){
  const m=location.hash.match(/^#new-(\d)$/);
  if(m)history.replaceState(null,'',location.pathname+location.search);
  return m?+m[1]:0;
}
function hasSaved(game){const sv=lsGet(saveKey(game),null);return!!(sv&&sv.S&&!sv.S.won&&!sv.S.lost&&!sv.S.over&&sv.S.moves>0)}

// opts: {won, title, text, current}
// В пасьянсах окно победы встаёт внизу, чтобы был виден крест из карт; в играх с полем — по центру.
// Показываются игры только того раздела, где мы сейчас
function openDlg(opts){
  const d=$('dlg'),sec=GAMES[HK.game]?.sec;
  d.hidden=false;d.classList.toggle('win',!!(opts.won||opts.title)&&sec==='cards');
  $('dT').textContent=opts.title||(opts.won?'Победа!':'Новая партия');
  $('dP').textContent=opts.text||'Выберите игру.';
  const re=$('dRe');re.hidden=!opts.restart;re.textContent=opts.restartText||'Сыграть эту раздачу заново';re.onclick=()=>{closeDlg();opts.restart()};
  document.querySelectorAll('#dlg .grp').forEach(g=>{g.hidden=!!sec&&g.dataset.sec!==sec});
  document.querySelectorAll('#dlg .lv button').forEach(b=>b.classList.toggle('sel',b.dataset.g+':'+b.dataset.s===opts.current));
  dlgStats();
}
function dlgStats(){
  const st=totals(P.cur);
  document.querySelectorAll('#dlg .lv button').forEach(b=>{
    const r=st[b.dataset.g+':'+b.dataset.s];
    b.querySelector('small').textContent=BEST[b.dataset.g]==='level'?(r.best?`пройдено ${r.best} из ${LVN[b.dataset.g]}`:'ещё не начат'):r.wins?`побед ${r.wins} · рекорд ${bestText(b.dataset.g,r.best)}`:'побед пока нет';
  });
}
function closeDlg(){$('dlg').hidden=true}

// Клавиши: true — если открыто окно и игре их обрабатывать не надо
function overlayKey(e){
  if(e.target.closest&&e.target.closest('input'))return true;
  if($('set')&&!$('set').hidden){if(e.key==='Escape')$('set').hidden=true;return true}
  if($('rules')&&!$('rules').hidden){if(e.key==='Escape')$('rules').hidden=true;return true}
  if(!$('pnl').hidden){if(e.key==='Escape')closePnl();return true}
  if(!$('hello').hidden)return true;
  if(!$('dlg').hidden){if(e.key==='Escape')closeDlg();return true}
  return false;
}

// ---------- панель игроков и статистики ----------
let tab='pl',topK='spider:4';
function openPnl(t){
  tab=t||tab;topK=HK.variant();
  // из игры — рекорды только её вариантов (один вариант — без кнопок), с главного экрана — все
  const own=GAMES[HK.game]?VARIANTS.filter(v=>v.game===HK.game):VARIANTS;
  if(!own.some(v=>v.k===topK))topK=own[0].k;
  document.querySelectorAll('#topSeg button').forEach(b=>{b.hidden=!own.some(v=>v.k===b.dataset.k)});
  $('topSeg').hidden=own.length<2;
  $('pnl').hidden=false;drawPnl();
}
function closePnl(){$('pnl').hidden=true}
function drawPnl(){
  document.querySelectorAll('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===tab));
  ['pl','me','top'].forEach(t=>{$('t'+t).hidden=t!==tab});
  if(tab==='pl')drawPlayers();else if(tab==='me')drawMe();else drawTop();
}
function drawPlayers(){
  const all=lsGet(GKEY,[]);
  $('plList').innerHTML=P.list.map(p=>{const n=all.filter(g=>g.player_id===p.id).length;
    return`<button data-id="${esc(p.id)}" class="${p.id===P.cur?'on':''}"><span>${esc(p.name)}</span><small>${p.id===P.cur?'играет · ':''}${n} ${plural(n,'партия','партии','партий')}</small></button>`}).join('');
  drawAll();
}
// Все игроки со всех устройств: из таблицы players и сводки stats
async function drawAll(){
  const draw=(rows,note)=>{
    const mine=new Set(P.list.map(p=>p.id));
    rows.sort((a,b)=>b.games-a.games||a.name.localeCompare(b.name,'ru'));
    $('allNote').textContent=note;
    $('allTab').innerHTML='<tr><th class="l">Игрок</th><th>Партий</th><th>Побед</th></tr>'+(rows.length?rows.map(r=>
      `<tr class="${mine.has(r.id)?'mine':''}"><td class="l">${esc(r.name)}</td><td>${r.games}</td><td>${r.wins}${r.games?` <small>${Math.round(r.wins/r.games*100)}%</small>`:''}</td></tr>`).join(''):'<tr><td colspan="3" class="l">Пока никого нет</td></tr>');
  };
  const local=()=>{const all=lsGet(GKEY,[]);return P.list.map(p=>{const g=all.filter(x=>x.player_id===p.id);return{id:p.id,name:p.name,games:g.length,wins:g.filter(x=>x.won).length}})};
  if(!SUPA.url||!SUPA.key){draw(local(),'Общая база не подключена — показаны игроки этого телефона.');return}
  if(!$('allTab').rows.length)draw(local(),'Загружаю…');
  try{
    await sync();
    const [pl,st]=await Promise.all([serverPlayers(0,true),api('stats?select=player_id,games,wins&limit=5000')]);
    if($('pnl').hidden||tab!=='pl')return;
    const by=new Map([...pl.values()].map(p=>[p.id,{id:p.id,name:p.name,games:0,wins:0}]));
    for(const r of st){const x=by.get(r.player_id);if(x){x.games+=Number(r.games)||0;x.wins+=Number(r.wins)||0}}
    const w=pending();
    draw([...by.values()],`Со всех устройств: ${by.size} ${plural(by.size,'игрок','игрока','игроков')}. Ваши выделены цветом.`+(w?` Ещё ${w} ${plural(w,'партия','партии','партий')} с этого телефона ждут отправки.`:''));
  }catch(e){
    if(tab!=='pl')return;
    draw(local(),'Нет связи с сервером — показаны игроки этого телефона.');
  }
}
// Таблица — со всех устройств (сводка stats + партии, что ещё ждут отправки), последние партии — с этого телефона
function drawMe(){
  const p=curP(),pid=P.cur,list=games(pid);
  $('meName').textContent=p?p.name:'';
  const table=(s,note)=>{
    $('meNote').textContent=note;
    $('meTab').innerHTML='<tr><th>Игра</th><th>Партий</th><th>Побед</th><th>Рекорд</th><th>Время</th></tr>'+VARIANTS.map(v=>{const r=s[v.k];
      return`<tr><td>${v.short}</td><td>${r.games}</td><td>${r.wins}${r.games?` <small>${Math.round(r.wins/r.games*100)}%</small>`:''}</td><td>${bestText(v.game,r.best)}</td><td>${r.time!=null&&BEST[v.game]!=='level'?fmt(r.time):'—'}</td></tr>`}).join('');
  };
  table(totals(pid),SUPA.url?'Загружаю статистику со всех устройств…':'');
  const last=list.slice(-10).reverse();
  $('meLast').innerHTML=last.length?last.map(g=>{const v=VARIANTS.find(x=>x.k===vkey(g))||VARIANTS[0];
    const res=v.game==='bukvograd'?`${g.won?'победа':'поражение'}, ${g.score} ${plural(g.score,'очко','очка','очков')}`:!g.won?(v.game==='mines'?'не вышло':'не доиграна'):BEST[v.game]==='time'?'победа':BEST[v.game]==='level'?`уровень ${g.score}, `+(v.game!=='sokoban'?`${g.moves} ${plural(g.moves,'попытка','попытки','попыток')}`:`${g.moves} ${plural(g.moves,'ход','хода','ходов')}`):'победа, '+bestText(v.game,BEST[v.game]==='moves'?g.moves:g.score);
    return`<li><span>${dt(g.finished_at)} · ${v.label}</span><span>${res} · ${fmt(g.seconds)}</span></li>`}).join(''):'<li><span>Пока нет законченных партий</span></li>';
  if(!SUPA.url||!SUPA.key||!pid)return;
  (async()=>{
    try{
      if(!await loadTotals(pid))throw new Error('offline');
      if($('pnl').hidden||tab!=='me'||P.cur!==pid)return;
      table(totals(pid),'Со всех устройств, где играл '+(p?p.name:'этот игрок')+'.');
    }catch(_){if(!$('pnl').hidden&&tab==='me'&&P.cur===pid)$('meNote').textContent='Нет связи с сервером — показан последний загруженный счёт и партии этого телефона.'}
  })();
}
// Рекорды: в «Сокобане», Runner и «Кирпичах» — одна строка на игрока (дальше всех пройденный уровень).
// В остальных играх — лучшие партии: у каждого игрока до TOP_PER лучших, всего до TOP_MAX строк,
// под таблицей — победы каждого игрока.
const TOP_PER=4,TOP_MAX=20;
async function drawTop(){
  const k=topK,v=VARIANTS.find(x=>x.k===k)||VARIANTS[0],mode=BEST[v.game];
  document.querySelectorAll('#topSeg button').forEach(b=>b.classList.toggle('on',b.dataset.k===k));
  if(mode==='level')return drawTopLevels(k,v);
  const mine=new Set(P.list.map(p=>p.id)),num=x=>x==null?null:Number(x);
  const better={score:(a,b)=>b.score-a.score||a.seconds-b.seconds,moves:(a,b)=>a.moves-b.moves||a.seconds-b.seconds,time:(a,b)=>a.seconds-b.seconds}[mode];
  const ofV=g=>vkey(g)===k;
  // партии этого телефона (и те, что ждут отправки) — игроки с этого телефона
  const localGames=()=>{const all=lsGet(GKEY,[]),q=lsGet(QKEY,{games:[]}).games,seen=new Set(),out=[];
    for(const g of all.concat(q)){if(seen.has(g.id)||!ofV(g))continue;seen.add(g.id);const pid=realId(g.player_id),p=P.list.find(x=>x.id===pid);if(p)out.push(Object.assign({},g,{pid,name:p.name}))}
    return out};
  const draw=(list,players,note)=>{
    const won=list.filter(g=>g.won).map(g=>({pid:g.pid,name:g.name,score:num(g.score),moves:num(g.moves),seconds:num(g.seconds),at:g.finished_at})).sort(better);
    const cnt=new Map(),rows=[];
    for(const g of won){const n=cnt.get(g.pid)||0;if(n>=TOP_PER)continue;cnt.set(g.pid,n+1);rows.push(g);if(rows.length>=TOP_MAX)break}
    const t=mode==='time',res=g=>mode==='score'?g.score:mode==='moves'?g.moves:fmt(g.seconds);
    const day=a=>a?new Date(a).toLocaleDateString('ru-RU',{day:'numeric',month:'short'}):'';
    $('topNote').textContent=note;
    $('topTab').innerHTML=`<tr><th>#</th><th class="l">Игрок</th><th>${t?'Время':mode==='moves'?'Ходов':'Очки'}</th>${t?'':'<th>Время</th>'}<th>Дата</th></tr>`+(rows.length?rows.map((g,i)=>
      `<tr class="${mine.has(g.pid)?'mine':''}"><td>${i+1}</td><td class="l">${esc(g.name)}</td><td>${res(g)}</td>${t?'':`<td>${fmt(g.seconds)}</td>`}<td><small>${day(g.at)}</small></td></tr>`).join(''):`<tr><td colspan="${t?4:5}" class="l">Здесь ещё никто не выиграл</td></tr>`);
    const ps=[...players.values()].filter(p=>p.games).sort((a,b)=>b.wins-a.wins||b.games-a.games);
    $('topWins').innerHTML=ps.length?'Победы: '+ps.map(p=>`<span class="${mine.has(p.pid)?'mine':''}">${esc(p.name)} — ${p.wins} из ${p.games}</span>`).join(' · '):'';
  };
  const count=list=>{const m=new Map();for(const g of list){const p=m.get(g.pid)||{pid:g.pid,name:g.name,games:0,wins:0};p.games++;if(g.won)p.wins++;m.set(g.pid,p)}return m};
  const drawLocal=note=>{const l=localGames();draw(l,count(l),note)};
  if(!SUPA.url||!SUPA.key){drawLocal('Общая таблица не подключена — показаны игроки этого телефона.');return}
  drawLocal('Загружаю общую таблицу…');
  try{
    await sync();
    const order={score:'score.desc,seconds.asc',moves:'moves.asc,seconds.asc',time:'seconds.asc'}[mode];
    const [prs,gs,st]=await Promise.all([
      api('players?select=id,name,created_at&order=created_at.asc,id.asc&limit=5000'),
      api(`games?select=id,player_id,won,score,moves,seconds,finished_at&game=eq.${v.game}&suits=eq.${v.suits}&won=is.true&order=${order}&limit=1000`),
      api(`stats?select=player_id,name,games,wins&game=eq.${v.game}&suits=eq.${v.suits}&limit=500`)]);
    if(topK!==k||$('pnl').hidden||tab!=='top')return;
    // один игрок = одно имя: как в сводке stats, партии записей с тем же именем — самой ранней записи
    const first=new Map(),canon=new Map();
    for(const r of prs){const key=nameKey(r.name);if(!first.has(key))first.set(key,r);canon.set(r.id,first.get(key))}
    const list=[],seen=new Set();
    for(const g of gs){const c=canon.get(g.player_id);if(!c)continue;seen.add(g.id);list.push(Object.assign(g,{pid:c.id,name:c.name}))}
    // ещё не отправленные партии этого телефона
    const wait=localGames().filter(g=>!seen.has(g.id)&&lsGet(QKEY,{games:[]}).games.some(q=>q.id===g.id));
    const players=new Map(st.map(r=>[r.player_id,{pid:r.player_id,name:r.name,games:num(r.games)||0,wins:num(r.wins)||0}]));
    for(const [pid,p] of count(wait)){const o=players.get(pid);if(o){o.games+=p.games;o.wins+=p.wins}else players.set(pid,p)}
    const w=pending();
    if(!gs.length&&!st.length&&localGames().length){drawLocal('В общей таблице этой игры пока пусто — показаны игроки этого телефона.'+(w?` ${w} ${plural(w,'партия ждёт','партии ждут','партий ждут')} отправки.`:''));return}
    draw(list.concat(wait),players,`Лучшие партии со всех устройств — до ${TOP_PER} у каждого игрока.`+(w?` Ещё ${w} ${plural(w,'партия','партии','партий')} с этого телефона ${plural(w,'ждёт','ждут','ждут')} отправки.`:''));
  }catch(e){
    if(topK!==k||tab!=='top')return;
    drawLocal(e.status===400?'Таблицы в Supabase устарели — нужно ещё раз выполнить supabase.sql. Пока показаны игроки этого телефона.':'Нет связи с сервером — показаны игроки этого телефона.');
  }
}
// «Сокобан», Runner, «Кирпичи»: одна строка на игрока — дальше всех пройденный уровень
async function drawTopLevels(k,v){
  const mine=new Set(P.list.map(p=>p.id));$('topWins').innerHTML='';
  const local=()=>{const all=lsGet(GKEY,[]);return P.list.map(p=>{const r=summary(all.filter(g=>g.player_id===p.id))[k];
    return{player_id:p.id,name:p.name,games:r.games,wins:r.wins,best_score:r.best}}).filter(r=>r.games)};
  const num=x=>x==null?null:Number(x);
  const draw=(rows,note)=>{
    rows=rows.map(r=>({player_id:r.player_id,name:r.name,wins:num(r.wins)||0,best:num(r.best_score)})).sort((a,b)=>(b.best??-1e9)-(a.best??-1e9)||b.wins-a.wins);
    $('topNote').textContent=note;
    $('topTab').innerHTML='<tr><th>#</th><th class="l">Игрок</th><th>Решений</th><th>Уровень</th></tr>'+(rows.length?rows.map((r,i)=>
      `<tr class="${mine.has(r.player_id)?'mine':''}"><td>${i+1}</td><td class="l">${esc(r.name)}</td><td>${r.wins}</td><td>${r.best??'—'}</td></tr>`).join(''):'<tr><td colspan="4" class="l">Здесь ещё никто не прошёл ни одного уровня</td></tr>');
  };
  if(!SUPA.url||!SUPA.key){draw(local(),'Общая таблица не подключена — показаны игроки этого телефона.');return}
  draw(local(),'Загружаю общую таблицу…');
  try{
    await sync();
    const rows=await api(`stats?select=player_id,name,games,wins,best_score&game=eq.${v.game}&suits=eq.${v.suits}&order=best_score.desc.nullslast,wins.desc&limit=50`);
    if(topK!==k||$('pnl').hidden||tab!=='top')return;
    const w=pending(),loc=local();
    if(!rows.length&&loc.length){draw(loc,'В общей таблице этой игры пока пусто — показаны игроки этого телефона.'+(w?` ${w} ${plural(w,'партия ждёт','партии ждут','партий ждут')} отправки.`:''));return}
    draw(rows,'Игроки со всех устройств.'+(w?` Ещё ${w} ${plural(w,'партия','партии','партий')} с этого телефона ждут отправки.`:''));
  }catch(e){
    if(topK!==k||tab!=='top')return;
    draw(local(),e.status===400?'Таблицы в Supabase устарели — нужно ещё раз выполнить supabase.sql. Пока показаны игроки этого телефона.':'Нет связи с сервером — показаны игроки этого телефона.');
  }
}
