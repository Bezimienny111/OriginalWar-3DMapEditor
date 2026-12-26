// Coordinates use one hex width as a unit. Positive Y points south.
const step = Math.sqrt(3)/2
const rise = .155
const corners = [[1,2],[2,1],[1,-1],[-1,-2],[-2,-1],[-1,1]]
import {prop,definition} from './entities.js'
import {palette} from './materials.js'

const vertex=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 info;
layout(location=2) in vec3 origin;
layout(location=3) in vec3 orientation;
layout(location=4) in float surfaceZ;
out float bed;
uniform vec4 view;
uniform float heightScale;
uniform vec2 size, pan;
uniform int mode;
uniform bool props;
out vec3 world;
out float edge;
flat out vec2 cell;
flat out vec3 tint;
void main(){
 float seed=fract(sin(dot(origin.xy,vec2(71.3,15.2)))*783.1);
 world=props?origin+position*vec3(.86+seed*.33,.86+seed*.33,.85+seed*.55):position;
 bed=world.z;
 if(!props&&mode!=2)world.z=max(world.z,surfaceZ);
 cell=info.xy; edge=info.z; tint=info;
 if(props&&orientation.z>0.){
  float a=orientation.x*1.04719755;
  world=origin+vec3(mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*orientation.z,position.z);
  if(info.r>.88&&info.b<.2){
   tint=orientation.y==1.?vec3(.17,.61,.92):orientation.y==3.?vec3(.84,.24,.14):vec3(.97,.69,.19);
  }
 }
 vec2 p=world.xy-pan;
 vec2 rot=vec2(view.x*p.x-view.y*p.y,view.y*p.x+view.x*p.y);
 float tilt=view.z;
 float z=world.z+(props?origin.z:world.z)*(heightScale-1.);
 vec2 screen=vec2(rot.x,rot.y*sin(tilt)-z*cos(tilt))*view.w;
 float depth=rot.y*cos(tilt)+z*sin(tilt);
 if(mode==2){
  screen=vec2(56.,84.)+world.xy*vec2(28.,20.78460969)-vec2(0.,2.*world.z/.155)-size*.5;
  depth=world.y+world.z;
 }
 gl_Position=vec4(screen*vec2(2.,-2.)/size,-depth/512.,1.);
}`
const fragment=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform sampler2DArray textures;
uniform sampler2D materials, overlay, backdrop, climate;
uniform float mixing,moisture,phase,weathering,haze,bounce;
uniform sampler2D masks;
uniform vec4 styles[4];
uniform vec2 weather[4];
uniform bool draft,painted;
in float bed;
uniform bool projected,nativeImage,partial;
uniform float opacity,pixelScale;
uniform float strength;
uniform bool diagnostic,showObjects;
uniform vec3 brush,sun;
uniform bool grid,props;
uniform int mode;
in vec3 world;
in float edge;
flat in vec2 cell;
flat in vec3 tint;
out vec4 color;
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 a=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y)-.5;
}
ivec2 cellAt(vec2 p){
 vec2 uv=vec2(p.x-ceil(p.y*.5),p.y);
 return ivec2(clamp(uv,vec2(0),vec2(textureSize(materials,0)-1)));
}
vec4 surface(vec2 p, vec2 xy){
 ivec2 coord=cellAt(p);
 vec4 texel=texelFetch(materials,coord,0);
 float layer=round(texel.r*255.)-1.;
 vec4 fine=texture(textures,vec3(xy*.234,layer));
 if(draft)return vec4(fine.rgb*texel.g,layer==3.||layer==4.?1.:0.);
 vec4 broad=texture(textures,vec3(mat2(.8,.6,-.6,.8)*xy*.102,layer));
 vec4 sampleColor=mix(fine,broad,.32);
 bool wet=layer==3.||layer==4.;
 float relief=(sampleColor.a-.5)*(wet?.18:layer==5.||layer==6.?.93:.55);
 float shade=texel.g+(texel.a-.5)*.48;
 if(mode==0&&showObjects&&!diagnostic)shade*=texel.b==0.?1.:texel.b;
 return vec4(sampleColor.rgb*(1.+strength*(relief+shade-1.)),wet?1.:0.);
}
void main(){
 if(mode==1){color=vec4(mod(cell,256.)/255.,(floor(cell.x/256.)+2.*floor(cell.y/256.))/255.,1.);return;}
 vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
 if(normal.z<0.) normal=-normal;
 float light=dot(normal,sun);
 if(props){color=vec4(tint*(.65+.5*light),1.);return;}
 vec2 xy=world.xy;
 float macro=noise(xy*.117)+.57*noise(xy*.37);
 float detail=noise(xy*2.7)+.5*noise(xy*6.4);
 // Warp the sampling coordinates continuously, including across triangle edges.
 vec2 warped=xy+vec2(detail,noise(xy.yx*3.1))*(.12+.25*mixing);
 vec2 p=vec2(warped.x+warped.y*.577350269,warped.y*1.154700538);
 vec2 a=floor(p),f=fract(p);
 vec3 w=vec3(1.-max(f.x,f.y),abs(f.x-f.y),min(f.x,f.y));
 w=pow(w,vec3(mix(4.5,1.05,mixing)));
 w/=dot(w,vec3(1));
 vec4 base=surface(a,xy)*w.x+surface(a+step(f.yx,f),xy)*w.y+surface(a+1.,xy)*w.z;
 vec4 climateA=texelFetch(climate,cellAt(a),0),climateB=texelFetch(climate,cellAt(a+step(f.yx,f)),0);
 vec4 climateC=texelFetch(climate,cellAt(a+1.),0);
 vec4 local=climateA*w.x+climateB*w.y+climateC*w.z;
 float slope=1.-normal.z;
 float damp=clamp(moisture*(.65+macro)+local.r*.84,0.,1.);
 float layer=round(texelFetch(materials,ivec2(cell),0).r*255.);
 // Blend rock bands on exposed faces and moss on damp flats.
 vec3 rock=texture(textures,vec3(vec2(xy.x+xy.y*.6,world.z*.8+detail*.07)*.38,6.)).rgb;
 vec3 moss=texture(textures,vec3(xy*.16+macro*.05,1.)).rgb;
 float ledge=smoothstep(.018,.19,slope+detail*.043);
 if(layer<=2.||layer==6.||layer==7.||layer==11.){
  float shade=clamp(dot(base.rgb,vec3(.8,1.5,.7)),.38,1.12);
  float cover=smoothstep(.24,.91,damp+detail*.3-world.z*.047);
  base.rgb=mix(base.rgb,moss*shade*vec3(.87,1.1,.77),mixing*cover*(1.-ledge)*.8);
  base.rgb=mix(base.rgb,rock*shade,mixing*ledge);
 }

 // Deposit grit below cliffs and expose fine sediment along the waterline.
 if(!draft&&weathering>0.&&base.a<.1&&layer!=10.&&layer!=9.){
  float shore=smoothstep(.71,1.,local.r+detail*.24+macro*.13)*(1.-ledge);
  float debris=smoothstep(.08,.47,slope+detail*.095+macro*.085)*(1.-smoothstep(.34,.66,slope));
  vec3 sand=texture(textures,vec3(xy*.32+detail*.014,10.)).rgb;
  vec3 grit=texture(textures,vec3(xy*.57,6.)).rgb;
  vec3 strata=texture(textures,vec3(vec2(xy.x*.7-xy.y*.45,world.z*1.35+macro*.3)*.51,5.)).rgb;
  float shade=clamp(dot(base.rgb,vec3(.7,1.3,.7)),.43,1.15);
  base.rgb=mix(base.rgb,mix(grit,strata,ledge)*shade,weathering*max(ledge,debris));
  base.rgb=mix(base.rgb,sand*shade,shore*weathering*.85);
 }
 vec3 diffuse=base.rgb*(1.+strength*(mix(.24,.62,smoothstep(.04,.18,slope))*(light-sun.z)+macro*.38+detail*.10-.24*slope));
 // Weathered ochre and moss, with pale glints and a damp waterline.
 diffuse+=vec3(.047,.021,-.021)*macro;
 diffuse*=1.-.17*damp;
 float angle=texelFetch(climate,ivec2(cell),0).b*6.283185;
 vec2 flow=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*xy;
 flow.x-=phase*(.34+local.a*1.65);
 float ripple=noise(flow*vec2(2.4,11.))+.4*noise(flow*vec2(4.,24.));
 float streak=noise(flow*vec2(1.3,17.)+detail*.38);
 vec3 water=base.rgb*mix(vec3(1.05,1.32,1.24),vec3(.38,.81,.94),local.g);
 water*=1.+macro*.26+ripple*.19;
 water+=vec3(.28,.34,.3)*smoothstep(.31,.67,ripple);
 float foam=smoothstep(.04,.96,local.a+detail*.16)*clamp(.71+streak*.67+detail*.35,0.,1.);
 water=mix(water,vec3(.82,.93,.91),foam);
 // Submerged gravel at crossings keeps the surface continuous over the road.
 float ford=layer==10.?smoothstep(.06,.21,local.g):0.;
 water=mix(water,base.rgb*vec3(.62,.95,1.04)+vec3(.02,.12,.13)*(1.+ripple),ford);
 vec3 rgb=mix(diffuse,water,max(ford,smoothstep(.13,.82,base.a)));
 rgb+=vec3(.19,.21,.17)*smoothstep(.23,.6,base.a)*(1.-smoothstep(.6,.9,base.a))*(1.+detail);
 // Warm grazing sunlight and cooler indirect light in shaded valleys.
 float dusk=1.-smoothstep(.15,.72,sun.z);
 rgb*=mix(vec3(1.),vec3(1.12,.93,.76),dusk*max(light,0.)*strength);
 rgb+=vec3(.014,.019,.04)*dusk*(1.-max(light,0.))*strength;
 if(opacity>0.){
  vec2 extent=vec2(textureSize(materials,0));
  vec2 uv=(vec2(xy.x,xy.y*1.154700538)+vec2(.25,.5))/extent;
  if(projected){
   vec2 px=vec2(56.,84.)+xy*vec2(28.,20.78460969)-vec2(0.,2.*bed/.155);
   uv=nativeImage?px/vec2(textureSize(backdrop,0)):px/(ceil((extent*vec2(28.,18.)+vec2(112.,192.))/vec2(56.,48.))*vec2(56.,48.));
  }
  vec4 paint=texture(backdrop,uv);
  rgb=mix(rgb,paint.rgb,paint.a*opacity*step(.01,texelFetch(materials,ivec2(cell),0).b));
 }
 vec4 shading=texelFetch(materials,cellAt(a),0)*w.x+texelFetch(materials,cellAt(a+step(f.yx,f)),0)*w.y+
              texelFetch(materials,cellAt(a+1.),0)*w.z;
 float coverage=0.;
 if(painted){
  vec4 weights=texelFetch(masks,cellAt(a),0)*w.x+texelFetch(masks,cellAt(a+step(f.yx,f)),0)*w.y+
               texelFetch(masks,cellAt(a+1.),0)*w.z;
  for(int j=0;j<4;j++){
   vec4 style=styles[j];
   float amount=weights[j]*style.w;
   if(amount<=.001)continue;
   vec2 uv=mat2(style.x,style.y,-style.y,style.x)*xy;
   vec4 coat=textureLod(textures,vec3(uv,style.z),max(0.,log2(length(style.xy)*128./max(1.,pixelScale))));
   float shade=shading.g+(shading.a-.5)*.48;
   if(mode==0&&showObjects&&!diagnostic&&!nativeImage)shade*=shading.b;
   float relief=(coat.a-.5)*.62+shade-1.+.47*(light-sun.z);
   vec3 tint=coat.rgb*(1.+strength*relief)*(1.+weather[j].y*(macro*.48+detail*.28));
   tint*=mix(vec3(1.),vec3(.59,.68,.72),weather[j].x);
   rgb=mix(rgb,tint,amount);
   coverage=max(coverage,amount);
  }
 }
 float exposure=clamp(shading.g+.3*(light-sun.z),0.,1.);
 vec3 sky=vec3(.69,.78,.85);
 vec3 lit=rgb+vec3(.09,.125,.16)*bounce*(1.-exposure)*strength;
 float mist=clamp(haze*exp(-max(0.,world.z)*.58)*(.46+macro*.16),0.,.68);
 float effect=opacity>0.&&texelFetch(materials,ivec2(cell),0).b>.01?max(1.-opacity,coverage):1.;
 rgb=mix(rgb,mix(lit,sky,mist),effect);
 if(mode==0){
  if(diagnostic){
   vec4 layer=texelFetch(overlay,ivec2(cell),0);
   rgb=mix(rgb,layer.rgb,layer.a);
  }
  float line=1.-smoothstep(0.,max(.01,fwidth(edge)*1.15),edge);
  if(grid) rgb=mix(rgb,vec3(.07,.10,.08),line*.54);
  vec2 d=cell-brush.xy;
  d.x+=ceil(cell.y*.5)-ceil(brush.y*.5);
  float dist=max(max(abs(d.x),abs(d.y)),abs(d.x-d.y));
  if(dist<=brush.z) rgb=mix(rgb,vec3(1.,.89,.5),.24+.52*line);
 }
 color=partial&&coverage<=.001&&texelFetch(materials,ivec2(cell),0).b>.01?vec4(0.):vec4(rgb,1.);
}`

function model(type){
 const vertices=[]
 function cone(bottom,top,r1,r2,color,segments=7){
  const point=(i,r,z)=>{
   const a=i*2*Math.PI/segments+bottom*2
   const size=r*(1+.18*Math.cos(5*a))
   return [Math.cos(a)*size,Math.sin(a)*size,z+(r>.2?.068*Math.cos(a*4):0)]
  }
  for(let i=0;i<segments;i++){
   const a=point(i,r1,bottom),b=point(i+1,r1,bottom),c=point(i,r2,top),d=point(i+1,r2,top)
   for(let p of [a,b,c,b,d,c]) vertices.push(...p,...color)
  }
 }
 if(type===11){
  cone(-.12,.24,.31,.47,[.2,.31,.12])
  cone(.24,.56,.47,.12,[.36,.42,.16])
  cone(.56,.59,.12,0,[.45,.52,.19])
 }else if(type>=4){
  const steel=[.22,.28,.29],metal=[.54,.59,.56],gold=[.92,.56,.14]
  function box(x,y,z,a,b,h,c){
   const pts=Array.from({length:8},(_,k)=>[x+(k&1?a:-a),y+(k&2?b:-b),z+(k&4?h:0)])
   for(const [i,j,k,l] of [[0,1,5,4],[1,3,7,5],[3,2,6,7],[2,0,4,6],[4,5,7,6]])
    for(const n of [i,j,k,i,k,l])vertices.push(...pts[n],...c)
  }
  if(type===4){
   box(0,0,-.2,1.22,1.45,1.05,steel)
   box(0,0,.85,1.28,1.52,.16,metal)
   box(0,-.66,1,.84,.62,.48,[.34,.42,.4])
   box(-.5,.42,1,.32,.52,.24,gold)
   box(0,1.45,0,.56,.04,.64,[.09,.12,.12])
   for(const x of [-.88,.88]){
    box(x,-.75,1,.12,.19,.85,steel)
    box(x,-.75,1.84,.14,.21,.08,gold)
   }
  }else if(type===7){
   cone(-.18,.44,1.1,.96,steel,8);cone(.44,.55,.96,0,metal,8)
   box(0,.1,.56,.52,.45,.32,steel)
   box(0,-.6,.72,.125,.71,.12,metal)
   box(0,.1,.87,.49,.42,.045,gold)
  }else if(type===8){
   box(0,0,-.2,1.03,1.02,.52,steel)
   for(const x of [-.52,.52]){
    box(x,0,.32,.08,.08,.7,metal)
    box(x,0,1,.46,.95,.08,[.21,.38,.48])
    for(const y of [-.58,0,.58])box(x,y,1.08,.46,.016,.02,metal)
   }
   box(0,0,.32,.16,.22,.35,gold)
  }else if(type===9){
   box(0,0,-.2,1.02,.92,.51,steel)
   cone(.31,2.4,.72,.25,metal,4)
   for(const z of [.6,1.5,2.4])box(0,0,z,.77-z*.17,.77-z*.17,.12,gold)
   box(.73,.65,.3,.2,.17,.55,steel)
  }else if(type===10){
   box(0,0,-.2,1.4,1.28,.96,steel)
   box(0,0,.76,1.42,1.3,.14,gold)
   cone(.9,1.46,1.1,.92,metal,12)
   cone(1.46,1.8,.92,0,[.72,.79,.78],12)
   box(1,.75,.9,.03,.03,1.55,steel)
  }else if(type===5){
   for(const y of [-.52,.52])box(0,y,-.04,.89,.18,.38,steel)
   box(0,0,.18,.87,.49,.32,[.52,.54,.32])
   box(-.14,0,.5,.38,.35,.3,gold)
   box(.58,0,.61,.52,.07,.12,metal)
  }else{
   for(const x of [-.1,.1])box(x,0,0,.07,.1,.4,steel)
   box(0,0,.36,.19,.12,.4,gold)
   cone(.76,.97,.15,.13,metal);cone(.97,1,.15,0,steel)
  }
 }else if(type===2){
  cone(-.12,.23,.47,.32,[.48,.46,.41])
  cone(.23,.36,.32,0,[.61,.59,.55])
 }else{
  cone(-.18,1,.075,.05,[.32,.19,.09])
  if(type===1){
   for(let j=0;j<6;j++){
    const radius=.56-j*.073,base=.32+j*.27
    const tip=[0,0,base+.76-j*.045]
    const rim=i=>{
     const angle=i*Math.PI/9+j*2.35
     const r=radius*(i%2?.54:1+.12*Math.sin(angle*5))
     return [Math.cos(angle)*r,Math.sin(angle)*r,base+(i%2?.14:0)+.07*Math.sin(angle*3)]
    }
    for(let i=0;i<18;i++){
     const v=j*.022+(i%3)*.016
     for(const p of [tip,rim(i),rim(i+1)])vertices.push(...p,.12+v,.22+v,.115+v*.75)
    }
   }
  }
  else{
   cone(.4,.96,.25,.58,[.15,.28,.13])
   cone(.96,1.49,.58,0,[.28,.43,.21])
  }
 }
 return vertices
}

export function scene(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,preserveDrawingBuffer:true})
 if(!gl) throw Error('Wymagany WebGL 2. Włącz akcelerację sprzętową przeglądarki.')
 const program=gl.createProgram()
 for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const s=gl.createShader(type)
  gl.shaderSource(s,code);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST)
 const u=name=>gl.getUniformLocation(program,name)
 gl.uniform1i(u('textures'),0);gl.uniform1i(u('materials'),1)
 gl.uniform1i(u('backdrop'),3)
 gl.activeTexture(gl.TEXTURE3)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
 function background(img){
  gl.activeTexture(gl.TEXTURE3)
  if(img)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
  else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.activeTexture(gl.TEXTURE1)
 }
 background(null)
 gl.uniform1i(u('masks'),5)
 gl.activeTexture(gl.TEXTURE5)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 function coatings(data){
  const pixels=new Uint8Array(w*h*4)
  let painted=false
  data.coats.forEach((c,j)=>{
   const angle=c.angle*Math.PI/180,scale=23.4/c.size
   gl.uniform4f(u('styles['+j+']'),Math.cos(angle)*scale,Math.sin(angle)*scale,c.tile,c.visible?c.alpha/100:0)
   gl.uniform2f(u('weather['+j+']'),c.damp/100,c.variation/100)
   if(c.visible&&c.alpha)for(let i=0;i<c.mask.length;i++)if(c.mask[i]){
    pixels[i*4+j]=c.mask[i];painted=true
   }
  })
  gl.uniform1i(u('painted'),painted)
  gl.activeTexture(gl.TEXTURE5)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
  gl.activeTexture(gl.TEXTURE1)
 }
 gl.uniform1i(u('climate'),4)
 gl.activeTexture(gl.TEXTURE4)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 gl.uniform1i(u('overlay'),2)
 gl.activeTexture(gl.TEXTURE2)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 gl.activeTexture(gl.TEXTURE0)
 const atlas=gl.createTexture(), materials=gl.createTexture()
 gl.bindTexture(gl.TEXTURE_2D_ARRAY,atlas)
 gl.texStorage3D(gl.TEXTURE_2D_ARRAY,8,gl.RGBA8,128,128,palette.length)
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
 gl.activeTexture(gl.TEXTURE1)
 gl.bindTexture(gl.TEXTURE_2D,materials)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 function setTexture(i,img){
  gl.activeTexture(gl.TEXTURE0)
  const pixels=img.getContext('2d').getImageData(0,0,128,128).data
  // Alpha carries the directional derivative of the height proxy.
  const height=(x,y)=>pixels[((y&127)*128+(x&127))*4+1]
  for(let y=0;y<128;y++)for(let x=0;x<128;x++)
   pixels[4*(128*y+x)+3]=128+(height(x+1,y+1)-height(x-1,y-1))*1.6
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,128,128,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(pixels.buffer))
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  gl.activeTexture(gl.TEXTURE1)
 }
 function buffer(data){
  const b=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,b)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW)
  return b
 }
 function mesh(data,instanced=false){
  const vao=gl.createVertexArray()
  gl.bindVertexArray(vao)
  const base=buffer(data)
  for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(i)
   gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)
  }
  let instances
  if(instanced){
   instances=buffer([])
   gl.enableVertexAttribArray(2)
   gl.vertexAttribPointer(2,3,gl.FLOAT,false,24,0)
   gl.enableVertexAttribArray(3)
   gl.vertexAttribPointer(3,3,gl.FLOAT,false,24,12)
   gl.vertexAttribDivisor(3,1)
   gl.vertexAttribDivisor(2,1)
  }
  return {vao,base,instances,count:data.length/6}
 }
 const land=mesh([]), props=[1,2,3,4,5,6,7,8,9,10,11].map(i=>mesh(model(i),true))
 gl.bindVertexArray(land.vao)
 const surfaceBuffer=buffer([])
 gl.enableVertexAttribArray(4)
 gl.vertexAttribPointer(4,1,gl.FLOAT,false,4,0)
 let w,h,vertices,links,centers
 const camera={angle:0,tilt:.93,scale:15,x:0,y:0,heightScale:1,grid:false,objects:true,strength:1,diagnostic:false,hover:-1,radius:1}
 function build(){
  vertices=new Float32Array(w*h*18*6)
  centers=new Float32Array(w*h*3)
  links=new Int32Array(w*h*6)
  const ids=new Map()
  for(let i=0;i<w*h;i++){
   const y=i/w|0,x=i%w+Math.ceil(y/2),px=x-y/2,py=y*step
   centers.set([px,py,0],i*3)
   const points=corners.map(([a,b],k)=>{
    const key=(3*x+a)*1024+3*y+b
    if(!ids.has(key))ids.set(key,ids.size)
    links[6*i+k]=ids.get(key)
    return [px+(a-b/2)/3,py+b*step/3,0,i%w,y,0]
   })
   for(let k=0;k<6;k++){
    const offset=i*108+k*18
    vertices.set([px,py,0,i%w,y,1],offset)
    vertices.set(points[k],offset+6);vertices.set(points[(k+1)%6],offset+12)
   }
  }
  land.count=vertices.length/6
 }
 function layer(pixels){
  camera.diagnostic=!!pixels
  if(!pixels)return
  gl.activeTexture(gl.TEXTURE2)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
  gl.activeTexture(gl.TEXTURE1)
 }
 let sun=[0,0,1]
 function update(data){
  if(w!==data.w||h!==data.h){ w=data.w;h=data.h;build() }
  const sums=new Uint16Array(w*h*6), counts=new Uint8Array(sums.length)
  const tops=new Uint8Array(sums.length),surface=new Float32Array(w*h*18)
  for(let j=0;j<links.length;j++){
   tops[links[j]]=Math.max(tops[links[j]],data.water[j/6|0])
   sums[links[j]]+=data.level[j/6|0];counts[links[j]]++
  }
  for(let j=0;j<sums.length;j++) if(counts[j]) sums[j]=Math.round(sums[j]/counts[j])
  const objects=props.map(()=>[])
  const native=data.native?.heights.length?data.native:null
  const dirty=new Uint8Array(sums.length)
  if(native)for(let i=0;i<w*h;i++)if(data.level[i]!==native.level[i])
   for(let k=0;k<6;k++)dirty[links[6*i+k]]=1
  const corner=(i,k)=>native&&!dirty[links[6*i+k]]?native.heights[i*7+1+k]/2:sums[links[6*i+k]]
  for(let i=0;i<w*h;i++){
   let total=0,touched=false
   for(let k=0;k<6;k++){
    const n=i*108+k*18, z=corner(i,k)
    const m=i*18+k*3
    surface[m]=data.water[i]*rise
    surface[m+1]=tops[links[6*i+k]]*rise
    surface[m+2]=tops[links[6*i+(k+1)%6]]*rise
    if(dirty[links[6*i+k]])touched=true
    total+=z
    vertices[n+8]=z*rise
    vertices[n+14]=corner(i,(k+1)%6)*rise
   }
   const z=(native&&!touched?native.heights[7*i]/2:Math.round(total/6))*rise
   centers[3*i+2]=z
   for(let k=0;k<6;k++)vertices[i*108+k*18+2]=z
   if(data.objects[i])objects[prop(data.objects[i]).model-1]?.push(centers[i*3],centers[i*3+1],z,0,0,0)
  }
  for(const u of data.units)if(u.index>=0){
   const item=definition(u),kind=item?.kind
   const building=kind===27?7:kind===29||kind===30?8:kind>=6&&kind<=15?9:kind>=31?6:3
   const group=u.kind==='BUILDING'?building:u.kind==='VEHICLE'?4:5
   const size=u.kind==='BUILDING'?Math.max(.4,Math.sqrt((item?.shape?.length||7)/(group===3||group===9?13:7))):1
   objects[group].push(...centers.subarray(u.index*3,u.index*3+3),u.dir,u.nation,size)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,surfaceBuffer);gl.bufferData(gl.ARRAY_BUFFER,surface,gl.DYNAMIC_DRAW)
  gl.bindBuffer(gl.ARRAY_BUFFER,land.base);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW)
  props.forEach((m,i)=>{
   gl.bindBuffer(gl.ARRAY_BUFFER,m.instances)
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(objects[i]),gl.DYNAMIC_DRAW)
   m.n=objects[i].length/6
  })
  coatings(data)
  lighting(data)
 }
 function lighting(data){
  const az=data.azimuth*Math.PI/180,alt=data.altitude*Math.PI/180
  const dx=Math.sin(az),dy=-Math.cos(az),sky=Math.tan(alt)/rise
  sun=[dx*Math.cos(alt),dy*Math.cos(alt),Math.sin(alt)]
  for(const key of ['weathering','haze','bounce'])gl.uniform1f(u(key),data[key]/100)
  gl.uniform1f(u('mixing'),data.mixing/100)
  gl.uniform1f(u('moisture'),data.moisture/100)
  const packed=new Uint8Array(w*h*4),climate=new Uint8Array(packed.length)
  const obstacles=new Float32Array(w*h)
  for(const unit of data.units)if(unit.index>=0&&unit.kind==='BUILDING')obstacles[unit.index]=1.7/rise
  const levels=Float32Array.from(data.level,(_,i)=>centers[3*i+2]/rise)
  let high=0
  for(let i=0;i<w*h;i++){
   if(data.objects[i])obstacles[i]=({1:2.1,2:.38,3:1.35,11:.59})[prop(data.objects[i]).model]/rise
   high=Math.max(high,levels[i]+obstacles[i])
  }
  const rays=Array.from({length:6},(_,k)=>[Math.cos(k*Math.PI/3),Math.sin(k*Math.PI/3)/step])
  const cast=data.shadows/100
  for(let i=0;i<w*h;i++){
   let hollow=0,shadow=0,gradient=0,propShadow=0,wet=0
   const x0=centers[i*3],y0=i/w|0,z=levels[i]
   // Approximate sky visibility by the highest horizon in six sectors.
   for(const [rx,ry] of rays){
    let horizon=0
    for(let d=1;d<=5;d++){
     const y=Math.round(y0+ry*d),x=Math.round(x0+rx*d-(y&1)*.5)
     if(x<0||x>=w||y<0||y>=h)break
     const j=y*w+x,dz=levels[j]-z
     horizon=Math.max(horizon,dz*rise/d)
     if(d===1)gradient-=dz*(rx*dx+ry*step*dy)
     if(data.ground[j]===4||data.ground[j]===5)wet=Math.max(wet,1.2-d*.2)
    }
    hollow+=horizon/Math.sqrt(1+horizon*horizon)
   }
   for(let d=1;d*sky<high-z;d++){
    const y=Math.round(y0+dy*d/step),x=Math.round(x0+dx*d-(y&1)*.5)
    if(x<0||x>=w||y<0||y>=h)break
    const j=y*w+x
    const distance=(centers[j*3]-x0)*dx+(centers[j*3+1]-centers[i*3+1])*dy
    const horizon=levels[j]-z-sky*distance
    shadow=Math.max(shadow,horizon/(1+.19*d))
    if(obstacles[j])propShadow=Math.max(propShadow,(horizon+obstacles[j])/(1+.4*d))
   }
   const shade=255-Math.min(145,data.ao*.46*hollow+124*cast*Math.min(1,shadow*.5))
   const shadeProp=255-95*cast*Math.min(1,propShadow*.27)-38*cast*Number(!!obstacles[i])
   packed.set([data.ground[i],shade,data.applyNative&&data.paint[i]?0:shadeProp,128+110*Math.cos(alt)*Math.tanh(gradient*.17)],i*4)
   const flow=data.flow[i]
   climate.set([wet*255,Math.min(255,Math.max(0,data.water[i]-z)*64),flow?((flow-1)%360)*255/360:0,flow>360?255:0],4*i)
  }
  gl.activeTexture(gl.TEXTURE4)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,climate)
  gl.activeTexture(gl.TEXTURE1)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,packed)
 }
 function draw(mode=0,partial=false,factor=1){
  const c=camera
  if(mode!==2){
   if(canvas.width!==canvas.clientWidth)canvas.width=canvas.clientWidth
   if(canvas.height!==canvas.clientHeight)canvas.height=canvas.clientHeight
  }
  gl.viewport(0,0,canvas.width,canvas.height)
  if(partial)gl.clearColor(0,0,0,0)
  else gl.clearColor(.064,.091,.092,1)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  gl.uniform4f(u('view'),Math.cos(c.angle),Math.sin(c.angle),c.tilt,c.scale)
  gl.uniform2f(u('pan'),c.x,c.y)
  gl.uniform2f(u('size'),canvas.width/factor,canvas.height/factor)
  gl.uniform1i(u('draft'),mode===0&&c.quality==='draft')
  gl.uniform1f(u('pixelScale'),mode===2?24*factor:c.scale)
  gl.uniform1i(u('mode'),mode)
  gl.uniform1i(u('grid'),c.grid)
  gl.uniform1i(u('diagnostic'),c.diagnostic)
  gl.uniform1i(u('showObjects'),c.objects)
  gl.uniform1f(u('strength'),c.strength)
  gl.uniform1f(u('phase'),mode?0:c.phase||0)
  gl.uniform3fv(u('sun'),sun)
  gl.uniform1f(u('heightScale'),c.heightScale)
  gl.uniform1f(u('opacity'),c.opacity||0)
  gl.uniform1i(u('projected'),c.projected)
  gl.uniform1i(u('nativeImage'),!!c.nativeImage)
  gl.uniform1i(u('partial'),partial)
  gl.uniform3f(u('brush'),c.hover%w,c.hover/w|0,c.hover<0?-1:c.radius)
  gl.uniform1i(u('props'),false)
  gl.bindVertexArray(land.vao)
  gl.drawArrays(gl.TRIANGLES,0,land.count)
  if(!mode&&c.objects&&!c.diagnostic){
   // Native environment sprites are placed separately by OW, never baked into the GBI.
   gl.uniform1i(u('props'),true)
   for(let m of props)if(m.n){
    gl.bindVertexArray(m.vao)
    gl.drawArraysInstanced(gl.TRIANGLES,0,m.count,m.n)
   }
  }
 }
 function pick(x,y){
  y=canvas.height-1-Math.floor(y);x=Math.floor(x)
  if(x<0||y<0||x>=canvas.width||y>=canvas.height)return -1
  const p=new Uint8Array(4)
  gl.enable(gl.SCISSOR_TEST);gl.scissor(x,y,1,1)
  draw(1)
  gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p)
  gl.disable(gl.SCISSOR_TEST)
  return p[2]>3?-1:(p[1]+(p[2]>>1)*256)*w+p[0]+(p[2]&1)*256
 }
 function capture(partial=false){
  try{
   const width=Math.ceil((28*w+112)/56)*56,height=Math.ceil((18*h+192)/48)*48
   // Keep the original binary patch mask for imported GBI files.
   const factor=camera.quality==='final'&&!partial?2:1
   if(factor===2&&(width*height>14000000||2*Math.max(width,height)>gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)))
    throw Error('Obraz 2× przekracza limit renderowania. Wybierz tryb Realistyczny.')
   canvas.width=width*factor;canvas.height=height*factor
   draw(2,partial,factor)
   if(gl.drawingBufferWidth!==canvas.width||gl.drawingBufferHeight!==canvas.height||gl.getError())
    throw Error('Karta graficzna nie obsłużyła podkładu. Spróbuj mniejszego rozmiaru.')
   let target=canvas
   if(factor===2){
    target=document.createElement('canvas')
    target.width=width;target.height=height
    target.getContext('2d').drawImage(canvas,0,0,width,height)
   }
   return new Promise((resolve,reject)=>target.toBlob(blob=>blob?resolve(blob):reject(Error('Błąd zapisu PNG.'))))
  }finally{draw()}
 }
 function fit(){
  Object.assign(camera,{angle:0,tilt:.93,x:w/2,y:h*step/2-1,scale:.9*Math.min(canvas.clientWidth/w,canvas.clientHeight/(h*step*.81+3))})
  draw()
 }
 function pan(dx,dy){
  const c=camera, a=Math.cos(c.angle), b=Math.sin(c.angle)
  dy/=Math.sin(c.tilt)
  c.x-=(a*dx+b*dy)/c.scale
  c.y-=(a*dy-b*dx)/c.scale
 }
 return {camera,maxSize:gl.getParameter(gl.MAX_TEXTURE_SIZE),layer,lighting,coatings,background,fit,pan,draw,pick,update,capture,setTexture}
}
