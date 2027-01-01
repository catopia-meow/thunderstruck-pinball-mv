// 印刷管线的着色器。
// 第一遍写出四块色版的底色、明暗和勾线信息，第二遍写出灯光，第三遍加网勾线得到色版覆盖率，
// 多个子帧累加后，合成时再套色、错版、叠上不参加错版的主球。
export const HEAD = `precision highp float;
precision highp int;
precision highp sampler2D;
`;

export const LAMP_VEC4 = 64;

export const sceneVert = `${HEAD}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec4 uLamps[${LAMP_VEC4}];
uniform vec4 uWaves[4];   // 中心路程、半宽、强度
uniform vec3 uPins;
uniform float uEdge, uFront, uBallS, uGear, uPlate, uDim, uWake;   // uWake 是机台醒了几成
uniform vec4 uShock[3];   // 首触点 x、y，竖向振幅，横向振幅
uniform vec3 uFuse;       // 槽道红边亮到哪里、多亮、前端闪多强
uniform vec2 uShade;      // 主球落影中心
in vec3 position, normal;
in vec4 aInk, aPar;
in vec2 uv;
out vec3 vN, vW;
out vec4 vInk;
out vec2 vUv;
flat out vec4 vMeta;      // 勾线编号、自身亮度、发光、种类（红边 .35，灯 .6，爆花 .9，撞针和弹簧 1）
out float vOwn, vShadow;
float lampAt(int i){ return uLamps[i>>2][i&3]; }
void main(){
  vec4 w = modelMatrix*vec4(position,1.);
  vec3 n = normalize(mat3(modelMatrix)*normal);
  int cls = int(aPar.y+.5);
  float own = 0., hot = 0., mech = 0.;
  vec4 ink = aInk;
  float shadow = 0.;
  vUv = uv;
  if(cls==0){ own = uDim; }
  else if(cls==1){
    // 槽底的路标，亮光跑在球前面
    float lead = aPar.z-uBallS;
    own = .30*uWake;
    if(aPar.w>.5) own = max(own, uEdge*(.42+.9*exp(-abs(lead-3.)/3.2)));
    shadow = 1.;
  }
  else if(cls==2){
    float s = aPar.z;
    own = .15*uWake + uEdge*smoothstep(uFront, uFront-3., s);
    own += .35*exp(-abs(s-uBallS-1.5)/3.5)*uEdge;
    own = max(own, (.15+uFuse.y)*smoothstep(uFuse.x+.12,uFuse.x-.12,s)*step(-1.5,s) + uFuse.z*.6*exp(-abs(s-uFuse.x+.7)/.7));
    for(int i=0;i<4;i++) { float q=(s-uWaves[i].x)/max(uWaves[i].y,.01); own += uWaves[i].z*exp(-q*q); }
    mech = .35;
    for(int i=0;i<3;i++){
      float d = distance(w.xy,uShock[i].xy);
      w.z += uShock[i].z*exp(-d*d/9.);
      w.xy += normalize(w.xy-uShock[i].xy+1e-4)*uShock[i].w*exp(-d*d/5.);
    }
  }
  else if(cls==3){ int i=int(aPar.w+.5); own = uPins[i]; mech = 1.; hot = aPar.z*uPins[i]; }
  else if(cls==4||cls==5){
    float b = lampAt(int(aPar.w+.5));
    own = max(b,.10*uWake); hot = b*aPar.z;
    ink = mix(ink, vec4(0.,.10,1.,0.), smoothstep(.05,.4,b)*aPar.z);
    mech = .6;
  }
  else if(cls==6){ own = uGear; mech = 1.; }
  else if(cls==8){ own = 1.; }
  else if(cls==9){ own = 1.; hot = aPar.z; mech = .9; }
  vN = n; vW = w.xyz; vInk = ink; vOwn = own; vShadow = shadow;
  vMeta = vec4(aPar.x, own, hot, mech);
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

// GROUND 贴台面彩绘，不开就是纯色件
export const sceneFrag = `${HEAD}
#ifdef GROUND
uniform sampler2D uArt;
#endif
uniform vec3 uEye, uKey;
in vec3 vN, vW;
in vec4 vInk;
in vec2 vUv;
in float vOwn, vShadow;
uniform vec2 uShade;
flat in vec4 vMeta;
layout(location=0) out vec4 oInk;
layout(location=1) out vec4 oGeo;
layout(location=2) out vec4 oLit;
vec4 crisp(vec4 t){ return smoothstep(.34,.66,t); }
void main(){
  vec3 n = normalize(vN);
  vec4 ink = vInk;
  float shade = clamp(.30+.78*dot(n,uKey),0.,1.), hot = vMeta.z;
#ifdef GROUND
  ink = crisp(texture(uArt, vUv));
#endif
  shade = mix(shade, 1., hot);
  float under = vShadow*smoothstep(.66,.44,length(vW.xy-uShade));
  ink.a = max(ink.a, under);
  oInk = vec4(ink.rgb, shade);
  oGeo = vec4(n.xy*.5+.5, distance(vW,uEye), vMeta.x);
  oLit = vec4(clamp(vOwn,0.,1.), clamp(hot,0.,1.), vMeta.w, ink.a);
}`;

// 落影：把立着的东西沿光线压到台面上
export const shadowVert = `${HEAD}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec3 uKey;
uniform float uGround;
in vec3 position;
void main(){
  vec4 w = modelMatrix*vec4(position,1.);
  float h = max(w.z-uGround,0.);
  w.xy -= uKey.xy/uKey.z*h; w.z = uGround;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;
export const shadowFrag = `${HEAD}
out vec4 o; void main(){ o = vec4(0.,0.,0.,1.); }`;

// 灯光片：贴地的光斑和朝镜头的光晕
export const lightVert = `${HEAD}
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 uRight, uUp;
in vec3 position;
in vec4 iPos;   // x、y、z、半径
in vec4 iAmp;   // 光斑、黄晕、红晕、朝向（0 贴地，1 朝镜头）
out vec2 vP; out vec4 vA;
void main(){
  vec2 q = position.xy*iPos.w;
  vec3 w = iPos.xyz + (iAmp.w>.5 ? uRight*q.x+uUp*q.y : vec3(q,0.));
  vP = position.xy; vA = iAmp;
  gl_Position = projectionMatrix*viewMatrix*vec4(w,1.);
}`;
export const lightFrag = `${HEAD}
in vec2 vP; in vec4 vA; out vec4 o;
void main(){ float r = length(vP); if(r>1.) discard; float f = pow(1.-r,1.7); o = vec4(vA.xyz*f,0.); }`;

export const quadVert = `${HEAD}
in vec3 position; out vec2 vUv;
void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`;

// 加网和勾线
export const printFrag = `${HEAD}
uniform sampler2D tInk, tGeo, tLit, tLight, tShadow;
uniform vec2 uRes, uMotion;
uniform float uStreak, uPitch, uPlate, uGroundId, uTroughId, uScale, uGain;
uniform vec3 uFocus;        // 速度线的汇聚点，像素。z 为 1 时用放射线，为 0 时用平行线
uniform vec4 uSkyTop, uSkyLow; // 天空上下两头的蓝、红、黄、墨
uniform vec4 uRays;         // 天空放射条的中心，条数，深浅
uniform float uHorizon, uRayTurn, uRush, uPen;   // uRush 是速度线多压的一层，随低鼓变重。uPen 是勾线粗细，退远了要换细笔
in vec2 vUv; out vec4 o;
float screen(vec2 p, float a, float pitch){
  float c=cos(a), s=sin(a); vec2 q = mat2(c,-s,s,c)*p/pitch*6.2831853;
  float dots = .5+.25*(cos(q.x)+cos(q.y));
  if(uStreak<=0.) return dots;
  float across = dot(p, vec2(-uMotion.y,uMotion.x))/(pitch*.86);
  if(uFocus.z>.5){
    // 汇聚的速度线。每远一倍半径线数翻倍，线宽就不会越来越粗
    vec2 d = p-uFocus.xy; float r = max(length(d),1.), oct = log2(r/90.);
    float n = 60.*exp2(floor(oct)), turn = atan(d.y,d.x)*.15915494;
    float x = abs(fract(oct)-.5)*2.;
    float l1 = .5+.5*cos(turn*n*6.2831853), l2 = .5+.5*cos(turn*n*2.*6.2831853);
    return mix(dots, mix(l1, l2, smoothstep(.75,1.,fract(oct))), uStreak);
  }
  return mix(dots, .5+.5*cos(across*6.2831853), uStreak);
}
float plate(float tone, vec2 p, float a, float pitch){
  float w = 1.5/pitch;
  return smoothstep(-w, w, mix(-w,1.+w,clamp(tone,0.,1.)) - screen(p,a,pitch));
}
// 远处看台上的灯只有几个像素，再勾一圈黑线就什么都不剩了
float lone(vec4 g){ return step(229.5,g.w)*step(g.w,236.5)*step(24.,g.z); }
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 ink = texelFetch(tInk,px,0), geo = texelFetch(tGeo,px,0), lit = texelFetch(tLit,px,0);
  vec4 li = vec4(texture(tLight,vUv).rgb, texture(tShadow,vUv).a);
  float id = geo.w, z = geo.z;
  bool empty = id<.5;
  float ground = float(abs(id-uGroundId)<.25);
  // 勾线：编号、深度断开处画粗线，折角处画细线
  float edge = 0., crease = 0.;
  if(!empty || true){
    for(int i=0;i<8;i++){
      float a = float(i)*.7853982;
      vec2 d = vec2(cos(a),sin(a));
      vec4 g = texelFetch(tGeo, clamp(px+ivec2(round(d*1.9*uScale*uPen)),ivec2(0),ivec2(uRes)-1),0);
      float far = max(g.z,z);
      edge = max(edge, step(.25,abs(g.w-id))*(1.-min(1.,lone(g)+lone(geo))));
      edge = max(edge, step(.035*far+.12, abs(g.z-z))*step(abs(g.w-id),.25)*step(.5,id));
      if(i%2==0){
        vec4 h = texelFetch(tGeo, clamp(px+ivec2(round(d*1.1*uScale*uPen)),ivec2(0),ivec2(uRes)-1),0);
        crease = max(crease, step(.42, distance(h.xy,geo.xy))*step(abs(h.w-id),.25));
      }
    }
  }
  vec2 p = gl_FragCoord.xy/uScale;
  float light = clamp(lit.x + li.x*(1.-lit.z*.3), 0., 1.);
  float shade = ink.a * (1.-.72*li.a*ground*step(.5,lit.x));
  float dark = pow(1.-light, 1.25);
  vec3 c = ink.rgb;
  float k = lit.w;
  float sh = 1.-smoothstep(.12,.98,shade);
  c.x = 1.-(1.-c.x)*(1.-.82*sh*(1.-lit.y));
  k = 1.-(1.-k)*(1.-dark);
  // 灯自身和光晕把墨洗掉，露出纸和黄
  float halo = clamp(li.y,0.,1.), red = clamp(li.z,0.,1.);
  k *= 1.-lit.y; c.x *= 1.-lit.y;
  k *= 1.-halo*.92; c.x *= 1.-halo*.85; c.z = max(c.z, halo*1.15);
  k *= 1.-red*.80; c.y = max(c.y, red*1.1);
  // 追拍时红边以外多压一层蓝版细线：看得出快，浅色也不会晃眼
  if(lit.z<.2 && abs(id-uTroughId)>.25) c.x = 1.-(1.-c.x)*(1.-uRush*uStreak);
  if(empty){
    float h = clamp((gl_FragCoord.y/uRes.y-uHorizon)/max(1.-uHorizon,.05),0.,1.);
    vec4 sky = mix(uSkyLow, uSkyTop, h);
    if(uRays.z>.5){
      vec2 d = gl_FragCoord.xy/uRes*vec2(1.7777778,1.)-uRays.xy;
      float a = (atan(d.y,d.x)+uRayTurn)*uRays.z*.15915494, w = fwidth(a);
      float ray = smoothstep(-w,w,abs(fract(a)-.5)-.25);
      sky = mix(sky, uSkyTop, ray*uRays.w);
    }
    c = max(sky.rgb*(1.-vec3(halo*.9)), vec3(0.,red,halo)); k = sky.a*(1.-max(halo*.92,red*.8));
  }
  if(uPlate>.5){
    float mech = lit.z;
    bool slotFloor = abs(id-uTroughId)<.25;
    c = mech>.8 ? vec3(0.) : vec3(1.,0.,slotFloor ? 1. : 0.);   // 黄版藏在纯黑下面，给速度线当遮罩
    k = mech>.8 ? 0. : slotFloor ? 1. : .62;
    if(mech>.2&&mech<.5){ c = vec3(0.,1.,.2); k = 0.; }
    k = mix(k, .4*sh, step(.8,mech));
  }
  // 灯泡这类小件用实色分两级，不加网
  float solid = step(.5,lit.z)*(1.-step(.8,lit.z))*(1.-uPlate);
  c = mix(c, step(.5,c), solid); k = mix(k, step(.72,k), solid);
  vec4 cov;
  cov.x = plate(c.x, p, .2618, uPitch);
  cov.y = plate(c.y, p, 1.309, uPitch);
  cov.z = plate(c.z, p, 0., uPitch);
  cov.w = plate(k, p, .7854, uPitch*1.04);
  cov.w = max(cov.w, max(edge, crease*.9));
  o = cov*uGain;
}`;

// 套色与主球
export const composeFrag = `${HEAD}
uniform sampler2D tPlates, tGeo, tLit;
uniform vec2 uRes, uShiftB, uShiftR, uShiftY;
uniform vec3 uBurst;       // 冲击墨线的中心和边长，像素
uniform float uPlate, uScale, uSet, uGuard, uHalf;   // uHalf 是槽道半宽
uniform mat4 uInvView; uniform vec4 uLens;     // tan(fov/2)*aspect、tan(fov/2)、主点偏移
uniform vec3 uEye, uTravel, uUpBall;
uniform vec4 uBalls[3];    // 球心，w 为 1 时画
uniform vec4 uSkins[3];    // 颜色（0 银、1 黄、2 红）、冷白弯光、明暗
uniform vec4 uFade;        // 蓝、红、黄、墨四块版的份量
uniform float uBlack;      // 片头片尾的黑场
uniform vec4 uGlow[16];    // 灯的位置和亮度
uniform sampler2D uArt, uStrokes;
uniform vec4 uSheet;       // 台面贴图的左下角和宽高
in vec2 vUv; out vec4 o;
// 印在纸上正好是旧纸 #F6E3BA、墨蓝 #101C36、信号红 #E0372E、灯黄 #FFB425
const vec3 PAPER = vec3(.965,.890,.729);
const vec3 INK_B = vec3(.065,.123,.291);
const vec3 INK_R = vec3(.910,.242,.248);
const vec3 INK_Y = vec3(1.,.793,.199);
const vec3 INK_K = vec3(.045,.058,.125);
const vec3 COLD = vec3(.93,.97,1.);          // 冷白只给主球
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
// 红边、撞针和弹簧不跟着错版走，别的东西的色版也不从它们身上取样
bool held(vec2 px){ float m = texelFetch(tLit, clamp(ivec2(px),ivec2(0),ivec2(uRes)-1),0).z; return m>.95 || (m>.3 && m<.5); }
bool fixedAt(vec2 px){   // 连带外面两个像素，免得抗锯齿的边漏出一道细线
  return held(px) || held(px+vec2(2.,0.)) || held(px-vec2(2.,0.)) || held(px+vec2(0.,2.)) || held(px-vec2(0.,2.));
}
vec4 tap(vec2 s, vec4 k){
  if(dot(s,s)<.01) return k;
  vec2 from = gl_FragCoord.xy - s*uScale;
  return fixedAt(gl_FragCoord.xy) || fixedAt(from) ? k : texture(tPlates, from/uRes);
}
vec3 overprint(vec4 c){
  return PAPER*mix(vec3(1.),INK_Y,c.z)*mix(vec3(1.),INK_R,c.y)*mix(vec3(1.),INK_B,c.x)*mix(vec3(1.),INK_K,c.w);
}
// 主球：解析球面，冷白弯光、墨色地平线，下半边映出红边、灯和台面彩绘
vec4 ball(vec2 px, vec3 uBall, vec4 skin, out float cover, out float depth){
  vec2 ndc = px/uRes*2.-1.;
  vec3 rd = normalize(mat3(uInvView)*vec3((ndc.x+uLens.z)*uLens.x,(ndc.y+uLens.w)*uLens.y,-1.));
  vec3 oc = uEye-uBall; float b = dot(oc,rd), L = length(oc), h = b*b-L*L+.25;
  float dist = sqrt(max(L*L-b*b,0.));                 // 视线到球心的距离
  depth = L;
  float pxD = L*uLens.y*2./uRes.y;                    // 一个像素对应的长度
  cover = clamp((.5-dist)/pxD+.5,0.,1.);
  if(cover<=0.) return vec4(0.);
  float rim = dist*2., aa = pxD*2.2;
  float t = -b-sqrt(max(h,0.));
  vec3 P = uEye+rd*t, N = normalize(P-uBall), R = reflect(rd,N);
  vec3 w = -oc/L, right = normalize(cross(w,vec3(0.,0.,1.))), up = cross(right,w);
  vec2 q = vec2(dot(N,right),dot(N,up));              // 球面在画面里的坐标
  const vec3 INK = vec3(.030,.042,.095);
  float e = R.z, az = atan(R.y,R.x);
  // 上半边：冷灰底上几道弯曲的长条灯，硬边，像丝印的镀铬
  float s1 = dot(R.xy,vec2(.86,.50)), s2 = dot(R.xy,vec2(-.50,.86));
  vec3 col = mix(vec3(.55,.64,.79), vec3(.74,.82,.93), smoothstep(-aa,aa,.52-e-.10*s2));
  col = mix(col, vec3(.40,.49,.66), smoothstep(-aa,aa,s1-.30-.10*s2)*smoothstep(-aa,aa,.80-s1));
  col = mix(col, vec3(.90,.95,1.), smoothstep(aa,-aa,abs(s1+.02+.12*s2)-.085));
  col = mix(col, vec3(.90,.95,1.), smoothstep(aa,-aa,abs(e-.17)-.075));
  if(e<0.){
    // 反射到轨面上。轨面过球底，法线是 uUpBall
    vec3 g = P + R*(dot(P-uBall,uUpBall)+.5)/max(-dot(R,uUpBall),1e-3) - uBall;
    vec3 T = normalize(uTravel), S = cross(uUpBall,T);
    float side = abs(dot(g,S)), far = length(g), bl = .03+far*.05;
    vec4 a = textureLod(uArt, (g.xy+uBall.xy-uSheet.xy)/uSheet.zw, 2.+far*.35);
    vec3 art = overprint(a)*mix(.16,.92,uSet);
    vec3 floorC = vec3(.050,.075,.155);
    col = mix(floorC, vec3(.84,.13,.10)*mix(.35,1.,uGuard), smoothstep(uHalf-bl,uHalf+bl,side));
    col = mix(col, art, smoothstep(uHalf+.29-bl,uHalf+.29+bl,side));
    col = mix(col, floorC, smoothstep(5.,11.,far));
  }
  col = mix(col, INK, smoothstep(aa,-aa,abs(e-.02)-.065));
  if(skin.x<.5) col = mix(INK, col, skin.z);
  for(int i=0;i<16;i++){
    if(uGlow[i].w<=.01) continue;
    float s = dot(R,normalize(uGlow[i].xyz-P)), on = min(uGlow[i].w,1.);
    col = mix(col, vec3(1.,.76,.20), smoothstep(.9915,.9945,s)*on);
    col = mix(col, vec3(1.,.97,.84), smoothstep(.9972,.9984,s)*on);
  }
  // 黄球和红球换成对应的油墨，领跑的那颗才有冷白弯光
  if(skin.x>.5){
    vec3 body = skin.x>1.5 ? vec3(.88,.20,.16) : vec3(1.,.70,.14), deep = skin.x>1.5 ? vec3(.36,.05,.08) : vec3(.62,.25,.05);
    float v = dot(col, vec3(.3,.5,.2));
    col = mix(deep, body, smoothstep(.12,.52,v));
    col = mix(col, mix(body,vec3(1.,.95,.80),.75), smoothstep(.80,.92,v));
    col = mix(col, INK, smoothstep(aa,-aa,abs(e-.02)-.05));
    col = mix(INK, col, skin.z);
  }
  // 左上一道冷白弯光，旁边一粒高光
  float cres = skin.y* smoothstep(aa,-aa,rim-.86)*smoothstep(-aa,aa,length(q-vec2(.150,-.175))-.745);
  float cut = smoothstep(-.10,.16, dot(normalize(q+1e-4),normalize(vec2(-.62,.78))));
  col = mix(col, COLD, cres*cut);
  col = mix(col, COLD, skin.y*smoothstep(aa,-aa,length((q-vec2(-.17,.27))*vec2(1.,1.4))-.075));
  // 一道墨线，外面留一圈套印白边
  col = mix(col, INK, smoothstep(-aa,aa,rim-.885));
  col = mix(col, mix(INK,mix(PAPER*.55,COLD,max(skin.y,.35*skin.z)),smoothstep(0.,.3,skin.z)), smoothstep(-aa,aa,rim-.952));
  return vec4(col,1.);
}
void main(){
  vec4 k = texture(tPlates, vUv);
  vec4 cov = vec4(tap(uShiftB,k).x, tap(uShiftR,k).y, tap(uShiftY,k).z, k.w);
  if(uPlate>.5){
    float s = smoothstep(.34,.66, texture(uStrokes, (gl_FragCoord.xy-uBurst.xy)/uBurst.z+.5).r);
    cov = mix(cov, vec4(0.), s*step(.5,k.x)*(1.-step(.5,k.z))*step(.5,cov.x));
  }
  vec3 col = overprint(cov*uFade);
  // 纸纹：固定在画面上，像每一格都印在同一张纸上
  vec2 g = gl_FragCoord.xy/uScale;
  float fibre = noise(g*.55)*.5+noise(g*vec2(.09,.62))*.3+noise(g*vec2(.71,.11))*.2;
  col *= .975+.05*fibre;
  vec4 geo = texelFetch(tGeo, ivec2(gl_FragCoord.xy),0);
  float near = 1e6;
  for(int i=0;i<3;i++){
    if(uBalls[i].w<.5) continue;
    float cover, depth; vec4 b = ball(gl_FragCoord.xy, uBalls[i].xyz, uSkins[i], cover, depth);
    if(cover<=0. || depth>near) continue;
    if(cover>.5) near = depth;
    float front = float(geo.w>.5 && geo.z<depth-.40);
    col = mix(col, b.rgb, cover*(1.-front));
  }
  o = vec4(clamp(col,0.,1.)*(1.-uBlack),1.);
}`;
