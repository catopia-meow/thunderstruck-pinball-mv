// 追拍场景的着色器。写出的三张图和出膛段一致，印刷与套色共用 shaders.js。
import { HEAD } from './shaders.js';

export const VARS = 40;
const COMMON = `
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform sampler2D uLampTex;     // 每盏灯的亮度和颜色（0 灯黄、1 信号红、2 米白）
uniform vec4 uBeat;             // 脆击数、过了几帧，低鼓数、过了几帧
uniform float uSquat, uPump, uNow;   // uNow 是全片帧号
uniform vec4 uVar[${VARS}];     // 机关用的数：x 是行程、角度或翻了几面，y 是亮度，z 是发光，w 是翻完过了几帧
in vec3 position, normal;
in vec4 aPar, aFx, aHub;
float back(float k){            // 14 帧到顶，冲过一成再坐稳
  if(k<=0.) return 0.;
  float x = min(k/14.,1.);
  return k<14. ? 1.1*(1.-pow(1.-x,3.)) : 1.+.1*cos((k-14.)*.35)*exp(-(k-14.)/7.);
}
vec3 about(vec3 p, vec3 k, float a){ float c = cos(a), s = sin(a); return p*c + cross(k,p)*s + k*dot(k,p)*(1.-c); }
// 翻到第几面：每下脆击翻半圈，五帧到位。wait 是这一块比别的晚几帧
float flips(vec2 beat, float wait){
  float k = beat.y-wait;
  return k<0. ? beat.x-1. : beat.x-1.+smoothstep(0.,5.,k)+.10*sin(min(k,14.)*.9)*exp(-max(k-4.,0.)/3.)*step(4.,k);
}
void act(inout vec3 w, inout vec3 n){
  int kind = int(aFx.x+.5);
  vec3 c = aHub.xyz, dir = vec3(cos(aHub.w),sin(aHub.w),0.);
  if(kind==1){ float a = 3.14159265*flips(aFx.z<.5 ? uBeat.xy : uBeat.zw, aFx.y); w = c+about(w-c,dir,a); n = about(n,dir,a); }
  else if(kind==2){ w += (aFx.z>.5 ? vec3(0.,0.,-1.) : dir)*uPump*aFx.y; }
  else if(kind==3){                 // 落靶：单双数轮流倒下、弹起
    float f = flips(uBeat.xy, aFx.w>9. ? 1. : 0.)+aFx.z, m = mod(floor(f),2.), q = fract(f);
    w.z -= aFx.y*mix(m, 1.-m, q);
  }
  else if(kind==4){ float h = back(uVar[int(aFx.y+.5)].x-aFx.z); w.z = c.z+(w.z-c.z)*h; }
  else if(kind==5){ float h = w.z-c.z; w += dir*h*uVar[int(aFx.y+.5)].x; }
  else if(kind==6){ float a = uVar[int(aFx.y+.5)].x*aFx.z; vec3 k = aHub.w>9. ? vec3(0.,0.,1.) : dir; w = c+about(w-c,k,a); n = about(n,k,a); }
  else if(kind==7){ w += dir*uVar[int(aFx.y+.5)].x*aFx.z; }
  else if(kind==8){ float k = uBeat.w-aFx.z; w.z += aFx.y*max(0.,sin(clamp(k/13.,0.,1.)*3.14159)); }
  else if(kind==10){                // 定帧弹出或收回：到了帧号 y，五帧走完 z。z 为正是弹出，没到时候不露面
    if(aFx.z>0. && uNow<aFx.y){ w = c; return; }
    float k = clamp((uNow-aFx.y)/5.,0.,1.); k = 1.-pow(1.-k,3.);
    w += dir*(aFx.z>0. ? -aFx.z*(1.-k) : aFx.z*k);
  }
  else if(kind==13){ if(uNow<aFx.y) w = c; }        // 到了帧号才露面
  else if(kind==14) w.z += uVar[int(aFx.y+.5)].x*aFx.z;   // 按机关表升降
  else if(kind==12){ float k = clamp((uNow-aFx.y)/5.,0.,1.); w.z -= aFx.z*pow(1.-k,3.); }   // 从台面下顶上来
  else if(kind==11){ if(aFx.z>.5 && uNow<=aFx.y){ w = c; return; } float h = back(uNow-aFx.y); w.z = c.z+(w.z-c.z)*h; }
  else if(kind==15){ float a = 3.14159265*flips(uVar[int(aFx.y+.5)].xw, aFx.z); w = c+about(w-c,dir,a); n = about(n,dir,a); }   // 按机关表翻面，离撞点远的晚几帧
  else if(kind==9){ float a = uVar[int(aFx.y+.5)].x*aFx.z; w = c+about(w-c,dir,a); n = about(n,dir,a); }
  else if(kind==16){ vec4 q = uVar[int(aFx.y+.5)]; w.xy += vec2(cos(q.w),sin(q.w))*q.x; if(aFx.z>.5) w.z += uVar[int(aFx.z+.5)].x; }   // 朝球顶出去，方向在机关表里；z 有数的同时按那一格升降
  if(kind!=3) w.z -= uSquat*aFx.w;
}
vec2 lampAt(float i){ int k = int(i+.5); return texelFetch(uLampTex, ivec2(k&63,k>>6), 0).rg; }
`;

export const worldVert = `${HEAD}
${COMMON}
uniform float uLevel, uEdge, uBallS, uPlate, uAlt, uLead, uOff;   // uOff 为 1 是断了电，牌子上的灯也不亮
uniform vec4 uWaves[4];         // 中心路程、半宽、强度
uniform vec4 uShock[3];         // 撞点和红轨跳起的高度
uniform vec3 uShade;            // 球在轨面上的落点
in vec4 aInk;
in vec2 uv;
out vec3 vN, vW;
out vec4 vInk;
out vec2 vUv;
flat out vec4 vMeta;
flat out vec2 vSkin;
out float vOwn, vShadow;
void main(){
  vec4 w = modelMatrix*vec4(position,1.);
  vec3 n = mat3(modelMatrix)*normal;
  act(w.xyz, n);
  int cls = int(aPar.y+.5);
  float own = uLevel, hot = 0., mech = 0., s = aPar.z, k = aPar.w;
  vec4 ink = aInk;
  vShadow = 0.; vUv = uv; vSkin = vec2(0.);
  if(cls==0){ own = k>0. ? max(uLevel, k) : uLevel; }
  else if(cls==1){
    float lead = s-uBallS;
    own = .34;
    if(k>.5) own = .42+uEdge*.9*exp(-abs(lead-3.5)/3.6);
    vShadow = 1.;
  }
  else if(cls==2){
    own = uEdge*(.72+.4*exp(-abs(s-uBallS-2.)/5.));
    for(int i=0;i<4;i++) { float q=(s-uWaves[i].x)/max(uWaves[i].y,.01); own += uWaves[i].z*exp(-q*q); }
    mech = .35;
    for(int i=0;i<3;i++){ float d = distance(w.xyz,uShock[i].xyz); w.z += uShock[i].w*exp(-d*d/9.); }
  }
  else if(cls==3){                 // 机关：s 是跟着发光的份量，加 2 就接球底下的影子
    vec4 v = k>.5 ? uVar[int(k+.5)] : vec4(0.,1.,0.,0.);
    if(s>1.5){ s -= 2.; vShadow = 1.; }
    own = v.y; hot = max(s*v.z, s*step(k,.5)); mech = 1.;
  }
  else if(cls==4){                 // 灯：s 为 1 是灯泡，为 0 是灯座
    vec2 l = lampAt(k); float b = l.x;
    own = max(max(b,.16), uLevel); hot = b*s;
    vec4 hue = l.y>1.5 ? vec4(0.) : (l.y>.5||ink.y>.5) ? vec4(0.,1.,0.,0.) : vec4(0.,.10,1.,0.);
    ink = mix(ink, hue, smoothstep(.05,.4,b)*s);
    mech = .6*s;
  }
  else if(cls==7){
    // s 为负的牌子一直亮着，其余按单双数跟着脆击换班
    vSkin = vec2(k, s<-.5 ? 1. : max(step(.5, fract((s+uBeat.x)*.5+.25)), uAlt));
    if(s<-.5) own = 1.; else vSkin.y *= 1.-uOff;
  }
  else if(cls==8){ own = 1.; }
  else if(cls==9){ own = 1.; hot = s; mech = .9; }
  else if(cls==10){ vSkin = vec2(1.,0.); own = uLevel; vShadow = k; }
  else if(cls==11){                // 人影和远处的画：s 的十位以上是机关号，亮度跟着它走，个位是自己的亮度
    float v = floor(s/10.);
    float g = v>.5 ? uVar[int(v+.5)].y : 0.;
    vSkin = vec2(k,step(.25,g)); own = (s-10.*v)*(v>.5 ? g : uLevel);
  }
  vN = n; vW = w.xyz; vInk = ink; vOwn = own;
  vMeta = vec4(aPar.x, own, hot, mech);
  gl_Position = projectionMatrix*viewMatrix*w;
  // n 是往镜头方向让出的厚度。平贴的星芒只让一点，压过彩绘和亮轨，压不过拨板。断电后那点反光立着，要多让些才不会被台面切掉
  if(cls==9 && k>0.){ vec4 v = viewMatrix*w; v.z += k; v = projectionMatrix*v; gl_Position.z = v.z/v.w*gl_Position.w; }
}`;

// 贴图编号：201、202 另一镜的画面（202 永远垫在球后面），1 台面，47 背箱主画，48 台面彩绘，2 起招牌和字牌，49 侧板画，50 起楼面和路牌，100 起计分字和人影
export const worldFrag = `${HEAD}
precision highp sampler2DArray;
uniform sampler2DArray uBoards, uWalls, uCards;
uniform sampler2D uPanel;
uniform sampler2D tOInk, tOGeo, tOLit, tOLight, tOShadow;   // 另一镜的画面
uniform vec4 uOSkyTop, uOSkyLow, uORays;
uniform vec2 uOTurn;            // 那张画面的地平线和天空放射条转了多少
uniform vec3 uEye, uKey, uShade;
uniform vec4 uBeat;
uniform vec4 uFloor;            // 台面花样、尺寸、斜率、每下脆击错开几分之一格
uniform vec4 uTintA, uTintB, uTintC;
uniform sampler2D uField, uGlass;
uniform vec4 uWipe;             // 冲击环：圆心、半径、环外还剩多亮
uniform vec4 uFollow;           // 追光：圆心、半径、从多高往上才照得到
uniform float uLevel, uMargin, uMono, uPaint;   // uMono 把贴图里的暖色换成蓝版浅网，留给灯泡
uniform vec4 uHub;              // 同心圈和放射条的中心，花样整个转多少，w 为 1 时两边不对称
uniform vec3 uWash;             // 重音把台面颜色荡开：圆心和半径
uniform vec4 uWashA, uWashB;    // 荡过以后台面换成的两色
in vec3 vN, vW;
in vec4 vInk;
in vec2 vUv;
in float vOwn, vShadow;
flat in vec4 vMeta;
flat in vec2 vSkin;
layout(location=0) out vec4 oInk;
layout(location=1) out vec4 oGeo;
layout(location=2) out vec4 oLit;
vec4 crisp(vec4 t){ return smoothstep(.34,.66,t); }
// 大画缩得很小时不再提边，留下平均色交给网点，免得碎成花点
vec3 paint(sampler2D m, vec2 dx, vec2 dy, float keep){
  vec3 t = textureGrad(m, vUv, dx, dy).rgb;
  vec2 size = vec2(textureSize(m,0));
  float lod = log2(max(length(dx*size), length(dy*size))+1e-4);
  return mix(t, crisp(vec4(t,0.)).rgb, keep*(1.-smoothstep(1.2,2.8,lod)));
}
vec3 cool(vec3 c){ return mix(c, vec3(max(c.x, max(c.y, c.z*.30)), 0., 0.), uMono); }
float band(float x, float w){ float a = fwidth(x)*.75+1e-4; return smoothstep(-a,a,.5*w-abs(fract(x)-.5)); }
float line(float x, float at, float w){ float a = fwidth(x)*.75+1e-4; return smoothstep(a,-a,abs(x-at)-w*.5); }
// 台面花样，q 是沿轨路程和横向距离。贴着红轨留一道黑边和一道米白，球周围不放图案
float floorHot = 0.;
vec4 floorInk(vec2 q){
  int m = int(uFloor.x+.5);
  vec2 o = q;
  q = mat2(cos(uHub.z),-sin(uHub.z),sin(uHub.z),cos(uHub.z))*q;
  float v = uHub.w>.5 ? q.y : abs(q.y), size = uFloor.y;
  float step5 = smoothstep(0.,5.,uBeat.y)+uBeat.x-1., shift = step5*uFloor.w;
  float gone = uWash.z>0. ? length(o-uWash.xy)-uWash.z : 1.;
  vec4 tA = gone<0. ? uWashA : uTintA, tB = gone<0. ? uWashB : uTintB;
  vec4 c = tA;
  if(m==0){ vec2 t = q/vec2(64.,36.); c = vec4(cool(crisp(vec4(texture(uPanel,t).rgb,0.)).rgb),0.); }
  else if(m==1){                   // 街面：车道线、斑马线、路缘
    c = tA;
    c = mix(c, tB, line(v,4.6,.16));
    c = mix(c, tB, line(v,8.4,.22)*band(q.x/5.,.5));
    float walk = step(.86, fract(q.x/38.+.2))*step(2.9,v)*(1.-step(12.,v));
    c = mix(c, tB, walk*band(v/1.3,.5));
    c = mix(c, uTintC, line(v,12.6,.5));
    c = mix(c, tB, step(12.9,v)*(1.-step(17.,v))*max(band(q.x/3.,.04),band(v/3.,.04))*.9);
  }
  else if(m==2){ c = mix(tA, tB, band((q.x+v*uFloor.z)/size+shift,.5)); }          // 斜条
  else if(m==3){ vec2 g = q/size+vec2(shift,0.); vec2 f = fract(g*.5)-.5, a = fwidth(g)*.5+1e-4;    // 棋盘
    vec2 e = smoothstep(-a,a,.25-abs(f)); c = mix(tA, tB, e.x+e.y-2.*e.x*e.y); }
  else if(m==4){ float r = (q.x-v*uFloor.z)/size-shift; c = mix(tA, tB, band(r,.5)); c = mix(c, uTintC, band(r+.38,.12)); }  // 朝前的箭头
  else if(m==5){ vec2 g = q/size+vec2(shift,0.); g.x += .5*floor(g.y); float d = length(fract(g)-.5), a = fwidth(g.x)+1e-4; c = mix(tA, tB, smoothstep(a,-a,d-.34)); c = mix(c, uTintC, smoothstep(a,-a,d-.15)); }
  else if(m==6){ float r = v/size; c = mix(tA, tB, band(r+shift,.5)); }              // 顺轨长条
  else if(m==7){ c = tA; float l = max(band(q.x/size,.05),band(q.y/size,.05)); c = mix(c, tB, l); }   // 细格线
  else if(m==8){                   // 舞池：低鼓从正中往外推一圈亮格，黄红轮着来，脆击追一圈米白的。z 是亮格的份量
    vec2 g = q/size, f = fract(g*.5)-.5, w = fwidth(g)*.5+1e-4, e = smoothstep(-w,w,.25-abs(f));
    c = mix(tA, tB, e.x+e.y-2.*e.x*e.y);
    float d = length((floor(g)+.5)*size);
    float low = step(abs(d-20.-uBeat.w*3.4), 9.)*uFloor.z, snap = step(abs(d-20.-uBeat.y*3.4), 5.5)*uFloor.z;
    c = mix(c, vec4(0.), snap);
    c = mix(c, mod(uBeat.z,2.)<.5 ? vec4(0.,0.,1.,0.) : vec4(0.,1.,0.,0.), low);
    floorHot = max(low, snap);
  }
  else if(m==9){ float r = length(o-uHub.xy)/size-shift; c = mix(tA, tB, band(r,.5)); c = mix(c, uTintC, band(r+.38,.1)); }   // 同心圈
  else if(m==10){ vec2 d = o-uHub.xy; float r = atan(d.y,d.x)*.15915494*size+shift; c = mix(tA, tB, band(r,.5)); c = mix(c, uTintC, smoothstep(uFloor.z+.1,uFloor.z-.1,length(d))); }   // 放射条，z 是中心圆心多大
  v = abs(o.y);
  float a = fwidth(v)+1e-4;
  if(uWash.z>0.){ float e = fwidth(gone)+1e-4; c = mix(c, vec4(0.), smoothstep(e,-e,abs(gone)-.3)); }   // 荡开的前沿是一道米白
  c = mix(c, vec4(1.,0.,0.,1.), smoothstep(a,-a,v-uMargin));
  c = mix(c, vec4(0.), smoothstep(a,-a,abs(v-uMargin+.30)-.13));
  return c;
}
// 把另一镜的画面印上来：油墨、勾线编号、灯影一起搬，看着就是那间屋子。s 是在那张画面里的位置
void picture(vec2 s){
  vec4 ink = texture(tOInk,s), geo = texture(tOGeo,s), lit = texture(tOLit,s), li = texture(tOLight,s);
  if(geo.w<.5){
    vec4 sky = mix(uOSkyLow, uOSkyTop, clamp((s.y-uOTurn.x)/max(1.-uOTurn.x,.05),0.,1.));
    vec2 d = s*vec2(1.7777778,1.)-uORays.xy;
    float a = (atan(d.y,d.x)+uOTurn.y)*uORays.z*.15915494, w = fwidth(a);
    if(uORays.z>.5) sky = mix(sky, uOSkyTop, smoothstep(-w,w,abs(fract(a)-.5)-.25)*uORays.w);
    ink = vec4(sky.rgb,1.); lit = vec4(1.,0.,0.,sky.a); geo.xy = vec2(.5);
  }
  else for(int i=0;i<8;i++){        // 同一件东西前后断开的那道墨线，印平以后量不出深浅，先画好
    float a = float(i)*.7853982;
    vec4 g = texture(tOGeo, s+vec2(cos(a),sin(a))*1.9*vec2(1./1920.,1./1080.));
    if(abs(g.w-geo.w)<.25 && abs(g.z-geo.z)>.035*max(g.z,geo.z)+.12){ lit.y = 0.; lit.w = 1.; }
  }
  bool ground = abs(geo.w-1.)<.25;
  if(ground && lit.x>=.5) ink.a *= 1.-.72*texture(tOShadow,s).a;
  float halo = clamp(li.y,0.,1.), red = clamp(li.z,0.,1.);
  ink.x *= (1.-halo*.85)*(1.-red*.6); ink.y = max(ink.y, red*1.1); ink.z = max(ink.z, halo*1.15);
  lit.x = max(clamp(lit.x+li.x*(1.-lit.z*.3),0.,1.), max(halo*.92,red*.8));
  oInk = ink;
  oGeo = vec4(geo.xy, distance(vW,uEye)+(vSkin.x>201.5 ? 200. : 0.), geo.w<.5 ? 251. : ground ? 250. : geo.w);
  oLit = lit;
}
void main(){
  if(vSkin.x>199.5){ picture(vUv); return; }
  vec3 n = normalize(vN);
  if(!gl_FrontFacing) n = -n;
  vec4 ink = vInk;
  float shade = mix(.40, 1., smoothstep(-.30,.42,dot(n,uKey))), hot = vMeta.z;
  vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  float k = vSkin.x;
  if(k>.5&&k<1.5){ ink = floorInk(vUv); shade = 1.; hot = max(hot, floorHot); }
  else if(k>99.5){
    vec4 t = textureGrad(uCards, vec3(vUv,k-100.), dx, dy);
    if(t.a<.5) discard;
    if(k<112.) ink = vec4(crisp(t).rgb,0.);
  }
  else if(k>47.5&&k<48.5){
    vec3 c = paint(uField, dx, dy, .7);
    shade = 1.;
    if(uPaint<.5) ink = vec4(cool(c),0.);
    else {                          // 彩绘只留画稿，底和花换成两种颜色，重音把新的一套从撞点荡开
      float gone = uWash.z>0. ? distance(vW.xy,uWash.xy)-uWash.z : 1.;
      ink = mix(gone<0. ? uWashA : uTintA, gone<0. ? uWashB : uTintB, clamp(max(c.x,max(c.y,c.z*.3)),0.,1.));
      if(uWash.z>0.){ float e = fwidth(gone)+1e-4; ink = mix(ink, vec4(0.), smoothstep(e,-e,abs(gone)-.4)); }
    }
  }
  else if(k>46.5&&k<47.5) ink = vec4(paint(uGlass, dx, dy, 1.),0.);
  else if(k>48.5&&k<49.5) ink = vec4(cool(paint(uPanel, dx, dy, 1.)),0.);
  else if(k>1.5){
    bool wall = k>49.5;
    vec4 t = crisp(wall ? textureGrad(uWalls, vec3(vUv,k-50.), dx, dy) : textureGrad(uBoards, vec3(vUv,k-2.), dx, dy));
    ink = vec4(cool(t.rgb), 0.);
    hot = max(hot, t.a*vSkin.y);
    ink.x = max(ink.x, t.a*(1.-vSkin.y)*.5);
  }
  if(k>1.5 && abs(n.z)<.5) shade = mix(.62, 1., smoothstep(-.1,.5,dot(n,uKey)));
  shade = mix(shade, 1., hot);
  float under = vShadow*smoothstep(.62,.40,length(vW-uShade));
  ink.a = max(ink.a, under);
  float own = vOwn;
  if(uWipe.z>0.){
    float d = distance(vW.xy,uWipe.xy)-uWipe.z;
    // 追光只照球脚下的路面和路边，不漏到底下的地板上
    if(vW.z>uFollow.w) d = min(d, distance(vW.xy,uFollow.xy)-uFollow.z);
    own = mix(own, min(own,uWipe.w), step(0.,d)*step(vMeta.w,.9));
    if(d<0. && d>-1.6 && vMeta.w<.3){ ink = vec4(0.); hot = 1.; }
  }
  oInk = vec4(ink.rgb, shade);
  oGeo = vec4(n.xy*.5+.5, distance(vW,uEye), vMeta.x);
  oLit = vec4(clamp(own,0.,1.), clamp(hot,0.,1.), vMeta.w, ink.a);
}`;

// 落影：压到台面 z = uGround
export const worldShadowVert = `${HEAD}
${COMMON}
uniform vec3 uKey;
uniform float uGround;
out float vDeep;
void main(){
  vec4 w = modelMatrix*vec4(position,1.);
  vec3 n = normal;
  act(w.xyz, n);
  vDeep = w.z-uGround;
  float h = max(w.z-uGround,0.);
  w.xy -= uKey.xy/uKey.z*h; w.z = uGround;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

// 看台灯海：每盏灯一小片，亮度在这里算
export const crowdVert = `${HEAD}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec3 uRight, uUp, uEye;
uniform vec4 uClear;            // 球在哪里、身后多大一圈灯压暗，不用就填 0
uniform vec4 uCrowd;            // 浪头路程、半宽、底亮、整体增益
uniform vec4 uBeat;
uniform float uSquat, uLap;     // 绕场一圈的路程，直道填 0
in vec3 position;
in vec4 iPos;                   // x、y、z、沿看台的路程
in vec4 iSeed;                  // 随机数、画面灰度（不在画里的填 -1）、边（-1 右，1 左）、颜色
uniform vec2 uSides;            // 左右看台的亮度
flat out vec4 vMeta; flat out vec4 vInk; out vec3 vW; out vec2 vP; flat out float vOn;
void main(){
  float side = iSeed.z>0. ? uSides.x : uSides.y;
  float q = iPos.w-uCrowd.x;
  if(uLap>0.) q = mod(q+.5*uLap,uLap)-.5*uLap;
  float d = q/uCrowd.y;
  float wave = exp(-d*d)*uCrowd.w;
  float beat = exp(-uBeat.w/7.)*step(.35,iSeed.x);
  float on = side*clamp(uCrowd.z+wave+.35*beat*uCrowd.w, 0., 1.);
  on *= .55+.45*step(.18, fract(iSeed.x*7.3+uBeat.z*.37));
  if(iSeed.y>=0.) on = side*step(.3,iSeed.y)*(.6+.4*iSeed.y+.25*exp(-uBeat.w/7.));   // 拼画的灯只管画，不起浪
  vec3 c = (modelMatrix*vec4(iPos.xyz,1.)).xyz;
  if(uClear.w>0.){ vec3 a = normalize(uClear.xyz-uEye); vec3 b = c-uEye; float l = dot(b,a); on *= mix(.12,1.,smoothstep(.5,1.,length(b-a*l)/(uClear.w*l/length(uClear.xyz-uEye)))); }
  c.z += .35*max(0.,sin(clamp((uBeat.w-iSeed.x*5.)/13.,0.,1.)*3.14159))*side + wave*.5;
  float r = iSeed.y>=0. ? mix(.09,.27,on) : mix(.12,.27,on)*(.8+.5*iSeed.x);
  vec3 w = c + (uRight*position.x+uUp*position.y)*r;
  vOn = on; vP = position.xy; vW = w;
  vInk = iSeed.w>1.5 ? vec4(0.,1.,0.,0.) : iSeed.w>.5 ? vec4(0.) : vec4(0.,.08,1.,0.);
  vMeta = vec4(230.+mod(floor(iSeed.x*97.),7.), max(on,.10), on, .6);
  gl_Position = projectionMatrix*viewMatrix*vec4(w,1.);
}`;
export const crowdFrag = `${HEAD}
uniform vec3 uEye;
flat in vec4 vMeta, vInk; in vec3 vW; in vec2 vP; flat in float vOn;
layout(location=0) out vec4 oInk;
layout(location=1) out vec4 oGeo;
layout(location=2) out vec4 oLit;
void main(){
  if(dot(vP,vP)>1.) discard;
  oInk = vec4(mix(vec3(1.,0.,0.), vInk.rgb, step(.12,vOn)), 1.);
  oGeo = vec4(.5,.5, distance(vW,uEye), vMeta.x);
  oLit = vec4(vMeta.yzw, 0.);
}`;
