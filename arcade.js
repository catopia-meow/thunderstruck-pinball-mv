const shots = [
  [1798, 'stages/launch', '出膛', 'Launch',
    '灯带从弹簧座一路亮到出口。撞针吃下第一击，弯轨在钢珠身后翻成一片墨色。',
    'The lights run from the spring to the exit. On the first hit the whole bend flips to a sheet of black ink.'],
  [2444, 'stages/thunder', '墙上那一声', 'Off the wall',
    '两只音箱朝中间抬头。每次接住球，后墙就翻出一块新的漫画字牌。',
    'Two speakers tilt inward. Each bounce flips a new piece of hand lettering onto the back wall.'],
  [4336, 'plays', '五连击', 'Five-hit rally',
    '钢珠在三根弹射柱间连撞五下，最后一击把它弹向挡板。点数字看每次接触。',
    'Five contacts on three bumpers in under a second. Pick a number to follow the ball.'],
  [6731, 'stages/entry', '撞进夜城', 'City limits',
    '红轨从机台穿进隧道，出口的黑线一下铺成整条街。城市升起那一拍，球还在空中。',
    'The rails run into a tunnel. Its black outline unfolds into a street. When the city rises the ball is still in flight.'],
  [10462, 'stages/cubes', '哪边朝上？', 'Which way is down?',
    '墙上只有三组菱形。让灯光换个方向，屋顶变成墙，钢珠就往新的下方掉。',
    'Three fields of diamonds stay perfectly still. A shift in light turns roofs into walls, and the ball falls the other way.'],
  [11954, 'stages/relay', '换球接力', 'Pass the lead',
    '银球进槽，金球出发。等它绕完这圈，红球就会从同一个出口冲出去。',
    'Silver locks into the turntable and gold takes off. When gold comes back around, red gets the same starting gate.'],
  [12490, 'stages/tower', '走不完的楼梯', 'One floor higher',
    '最上面和最下面两级相差六个球径。只有从这个角度看，钢珠才会一直爬回原地。',
    'The top step is six ball diameters above the bottom one. From this angle the ball climbs right back to where it started.'],
  [14452, 'stages/faces', '隔空对唱', 'Call and response',
    '刚才看见的奖杯，原来是两张脸之间的空隙。左边一喊，钢珠越过鼓面，右边接住再打回来。',
    'The trophy was the space between two faces. One voice launches the ball across the drum. The other sends it back.'],
  [15382, 'stages/zones', '三球上街', 'Three in the street',
    '盯着红轨两边的线圈。镜头一切，轨道变成街道，成排的线圈变成了天际线。',
    'Watch the coils on either side of the red rail. One cut turns the track into a street and the coils into a skyline.'],
  [16774, 'stages/table', '收回机台', 'Back in the cabinet',
    '镜头一路退到弹珠厅，刚才穿过的整座城，原来一直装在玻璃下面。',
    'The camera pulls into the arcade. The entire city has been sitting under the glass all along.']
];
const rally = [
  [4336, 34.49, 35.91], [4350, 60.26, 33.64], [4364, 42.69, 9.32],
  [4377, 59.74, 34.55], [4390, 33.72, 36.82]
];
const el = id => document.getElementById(id);
const two = n => String(n).padStart(2,'0');
const still = f => f===14452 ? 'stills/cover.jpg' : 'stills/f'+f+'.jpg';
const clock = f => [Math.floor(f/3600), Math.floor(f/60)%60, f%60].map(two).join(':');
const chapter = 2;
let current = 7, hit = 0, showRing = false, lang = 0;
const tr = (zh,en) => lang===0 ? zh : en;
function select(index, contact=0) {
  current = (index + shots.length) % shots.length;
  hit = contact;
  const item = shots[current], combo = current===chapter;
  const [sample,x,y] = rally[hit];
  const frame = combo ? sample : item[0];
  el('frame').src = el('open').href = still(frame);
  el('frame').alt = item[2+lang]+' · F'+frame;
  el('open').title = tr('看原尺寸','Full resolution');
  el('name').textContent = item[2+lang];
  el('comment').textContent = item[4+lang];
  el('number').textContent = 'F'+String(frame).padStart(5,'0');
  el('stamp').textContent = clock(frame);
  el('stamp').title = tr('分 : 秒 : 帧','Minutes : seconds : frames');
  el('file').textContent = item[1].split('/').pop()+'.js ↗';
  el('file').href = 'film/src/'+item[1]+'.js';
  el('counter').textContent = two(current+1)+' / '+two(shots.length);
  el('bonus').hidden = !combo;
  el('ring').hidden = !(showRing && combo);
  el('ring').style.left = x+'%';
  el('ring').style.top = y+'%';
  el('locate').textContent = showRing ? tr('隐藏标记','Hide ring') : tr('圈出钢珠','Find the ball');
  el('locate').setAttribute('aria-pressed',showRing);
  Array.from(el('hits').children).forEach((b,i) => b.setAttribute('aria-pressed',i===contact));
  Array.from(el('strip').children).forEach((b,i) => b.setAttribute('aria-pressed',i===current));
}
function setLanguage(i) {
  lang=i;
  document.documentElement.lang = tr('zh-CN','en');
  el('lang').textContent = tr('ENGLISH','简体中文');
  el('label').textContent = tr('选镜','Shot');
  el('guide').href=tr('README.md','README.en.md');
  el('gallery').setAttribute('aria-label',tr('镜头画廊','Still gallery'));
  el('strip').setAttribute('aria-label',tr('选择镜头','Select a shot'));
  el('prev').setAttribute('aria-label',tr('上一镜','Previous shot'));
  el('next').setAttribute('aria-label',tr('下一镜','Next shot'));
  Array.from(el('strip').children).forEach((b,i)=>{
    b.title = two(i+1)+' · '+shots[i][2+lang];
    b.setAttribute('aria-label',b.title);
  });
  select(current,hit);
}
shots.forEach(([f],i)=>{
  const b=document.createElement('button');
  const image=new Image();
  image.alt=''; image.src=still(f);
  const num=document.createElement('span');
  num.textContent=two(i+1);
  b.append(image,num);
  b.onclick=()=>select(i);
  el('strip').append(b);
});
rally.forEach(([f],i)=>{
  const b=document.createElement('button');
  b.textContent=String(i+1); b.title='F'+f;
  b.onclick=()=>select(chapter,i);
  el('hits').append(b);
});
el('locate').onclick=()=>{showRing=!showRing; select(chapter,hit)};
el('lang').onclick=()=>setLanguage(1-lang);
el('next').onclick=()=>select(current+1);
el('prev').onclick=()=>select(current-1);
el('breakdown').onclick=()=>{
  showRing=true;
  select(chapter);
  el('hits').firstElementChild.focus({preventScroll:true});
  el('gallery').scrollIntoView({block:'start'});
};
document.addEventListener('keydown',e=>{
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
    e.preventDefault();
    select(current+(e.key==='ArrowRight'?1:-1));
  }
  if (current===chapter && /^[1-5]$/.test(e.key)) select(chapter,Number(e.key)-1);
});
setLanguage(0);
