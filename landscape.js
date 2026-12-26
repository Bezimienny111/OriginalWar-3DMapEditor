import {groundAt,neighbors} from './terrain.js'

const blend=(a,b,t)=>a+(b-a)*t*t*(3-2*t)
export function noise(seed){
 function hash(x,y){
  let h=seed^Math.imul(x,374761393)^Math.imul(y,668265263)
  h=Math.imul(h^(h>>>13),1274126177)
  return ((h^(h>>>16))>>>0)/2147483648-1
 }
 return (x,y)=>{
  const i=Math.floor(x),j=Math.floor(y)
  return blend(blend(hash(i,j),hash(i+1,j),x-i),blend(hash(i,j+1),hash(i+1,j+1),x-i),y-j)
 }
}

export function mountains({w,h},seed,scale,peak,shape){
 const sample=noise(seed)
 const field=[]
 for(let i=0;i<w*h;i++){
  const row=i/w|0,x=(i%w+row%2*.5)/scale,y=row*.866/scale
  let u=x+.46*sample(x*.92+5,y*.92),v=y+.46*sample(x*.92,y*.92-7)
  let z=0,weight=1
  for(let k=0;k<5;k++){
   const n=sample(u,v)
   z+=weight*(shape==='ridge'?Math.pow(1-Math.abs(n),2):n)
   u=u*1.93+19.2;v=v*1.93-8.6;weight*=.48
  }
  if(shape==='valley'||shape==='cliffs'){
   const dist=Math.abs(i%w-w*(.5+.11*Math.sin(row/h*6)))/w
   const wall=shape==='cliffs'?Math.min(1,Math.max(0,(dist-.18-.037*z)*20)):Math.min(1,dist*2.35)
   z=wall*(1+.18*z)+.025*z
  }
  if(shape==='island'){
   const d=Math.hypot((i%w+.5)/w-.5,(row+.5)/h-.5)
   z=(z+2.6)*Math.max(0,1-4*d*d)
  }
  field.push(z)
 }
 const min=Math.min(...field),span=Math.max(...field)-min||1
 return field.map(z=>peak*(z-min)/span)
}

// Simultaneous downhill transfers preserve total mass before height quantization.
export function erode({w,h,level},passes=9){
 const field=Float64Array.from(level),flux=new Float64Array(w*h)
 for(let pass=0;pass<passes;pass++){
  flux.fill(0)
  for(let i=0;i<w*h;i++)neighbors(w,h,i,j=>{
   const fall=field[i]-field[j]
   if(fall<=.83)return
   const amount=(fall-.83)*.14
   flux[i]-=amount;flux[j]+=amount
  })
  for(let i=0;i<w*h;i++)field[i]+=flux[i]
 }
 return field
}

export function filter(map,type){
 const {w,h,level}=map
 if(type==='erode')return erode(map)
 if(type==='invert'){const high=Math.max(24,...level);return level.map(z=>high-z)}
 if(type==='terrace')return level.map(z=>Math.round(z/4)*4)
 return level.map((z,i)=>{
  let sum=z*2,count=2
  neighbors(w,h,i,j=>{sum+=level[j];count++})
  return sum/count
 })
}

export function maskFor(map,protect,zone){
 return map.level.map((_,i)=>(!zone||!!(map.zones[i]&zone))&&
   !(protect&&[4,5,10,11].includes(groundAt(map,i))))
}

export function graded(map,values,mask){
 const {w,h,level}=map
 // Propagate lower bounds from protected points, then trim high peaks.
 const ceiling=map.native?127:24
 function limit(field,sign){
  for(let k=0;k<Math.ceil(ceiling/5);k++){
   let changed=false
   for(let i=0;i<w*h;i++){
    neighbors(w,h,i,j=>{
     if((sign<0||mask[i])&&sign*(field[i]-field[j])>5){
      field[i]=field[j]+5*sign
      changed=true
     }
    })
   }
   if(!changed)break
  }
  return field
 }
 const floor=limit(level.map((z,i)=>mask[i]?0:z),-1)
 const next=level.map((z,i)=>mask[i]?Math.max(floor[i],Math.min(ceiling,Math.round(values[i]))):z)
 return limit(next,1)
}

export function dress(map,mask,snow,rock=3){
 const {w,h,level,ground,rules}=map
 for(let i=0;i<level.length;i++){
  const type=groundAt(map,i)
  if(!mask[i]||![1,2,7,9].includes(type))continue
  let slope=0
  neighbors(w,h,i,j=>{slope=Math.max(slope,Math.abs(level[j]-level[i]))})
  const material=snow!==25&&level[i]>=snow&&slope<rock+1?9:slope>=rock||snow!==25&&level[i]>=snow-4?7:level[i]<5||type===2?2:1
  if(map.paint&&ground[i]!==material)map.paint[i]=1
  ground[i]=material
  rules[i]=type===material?0:type
 }
}

export function heightPixels(level,high=24){
 const pixels=new Uint8ClampedArray(level.length*4)
 for(let i=0;i<level.length;i++){
  const gray=Math.round(level[i]*255/high)
  pixels.set([gray,gray,gray,255],i*4)
 }
 return pixels
}

export function readHeights(pixels,high=24){
 const z=[]
 for(let i=0;i<pixels.length;i+=4){
  const gray=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]
  z.push(Math.round(gray*high/255))
 }
 return z
}

// Route rainfall down the steepest of six edges. Carry sediment downstream
// and deposit the remainder where the flow reaches a sink.
export function runoff(map,passes,mask){
 const {w,h}=map,z=Float64Array.from(map.level)
 const flow=new Float64Array(z.length),load=new Float64Array(z.length)
 const order=Uint32Array.from(z,(_,i)=>i)
 for(let step=0;step<passes;step++){
  // Keep the drainage graph fixed while moving sediment in this pass.
  const bed=z.slice()
  order.sort((a,b)=>bed[b]-bed[a])
  flow.fill(1);load.fill(0)
  for(const i of order){
   if(!mask[i])continue
   let next=i
   neighbors(w,h,i,j=>{if(mask[j]&&bed[j]<bed[next])next=j})
   const fall=bed[i]-bed[next]
   if(next===i){z[i]+=load[i];continue}
   const capacity=Math.min(1.6,.15*Math.sqrt(flow[i])*fall)
   const take=Math.min(.35,fall*.24,(capacity-load[i])*.43)
   z[i]-=take
   flow[next]+=flow[i]*.94
   load[next]+=load[i]+take
  }
 }
 return z
}

const stepY=Math.sqrt(3)/2
function position(w,i){
 const y=i/w|0
 return [i%w+(y%2)*.5,y*stepY]
}

// Interpolate the control points in world coordinates, not offset row numbers.
function pathSamples(w,points){
 const path=points.map(p=>position(w,p.i)),samples=[]
 let length=0
 const marks=[]
 for(let j=0;j<path.length-1;j++){
  const a=path[Math.max(0,j-1)],b=path[j],c=path[j+1],d=path[Math.min(path.length-1,j+2)]
  const count=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])*4)
  for(let k=j?1:0;k<=count;k++){
   const t=k/count
   const [x,y]=[0,1].map(m=>b[m]+.5*t*(c[m]-a[m]+t*(2*a[m]-5*b[m]+4*c[m]-d[m]+t*(3*(b[m]-c[m])+d[m]-a[m]))))
   const last=samples.at(-1)
   if(last)length+=Math.hypot(x-last.x,y-last.y)
   samples.push({x,y,length})
   if(k===0||k===count)marks.push(length)
  }
 }
 return {samples,length,marks}
}

export function sweep(map,points,reach){
 const {w,h}=map,cells=new Map()
 const {samples,length,marks}=pathSamples(w,points)
 for(let k=0;k<samples.length;k++){
  const s=samples[k]
  const a=samples[Math.max(0,k-1)],b=samples[Math.min(k+1,samples.length-1)]
  const angle=(Math.round(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI)+360)%360+1
  const top=Math.max(0,Math.ceil((s.y-reach)/stepY)),bottom=Math.min(h-1,Math.floor((s.y+reach)/stepY))
  for(let y=top;y<=bottom;y++){
   const col=s.x-y%2*.5
   for(let x=Math.max(0,Math.ceil(col-reach));x<=Math.min(w-1,col+reach);x++){
    const i=y*w+x,d=Math.hypot(x-col,y*stepY-s.y)
    if(d>reach||d>=(cells.get(i)?.distance??Infinity))continue
    cells.set(i,{distance:d,along:s.length,angle,k})
   }
  }
 }
 return {cells,samples,length,marks}
}

export function channel(map,points,options){
 const {width,depth,bank,outlet,drop,roads}=options
 const radius=width/2
 const {cells,length,marks}=sweep(map,points,radius+bank+2)
 const falls=marks.filter((_,k)=>points[k].kind==='fall')
 const fords=marks.filter((_,k)=>points[k].kind==='ford')
 for(const [i,c] of cells){
  const d=c.distance,l=c.along
  const fall=falls.some(m=>Math.abs(l-m)<1.25)
  const fraction=falls.length?falls.reduce((sum,m)=>sum+Math.max(0,Math.min(1,(m-l)/2.5+.5)),0)/falls.length:1-l/length
  const surface=outlet+Math.round(drop*fraction)
  const ford=roads&&groundAt(map,i)===10||fords.some(m=>Math.abs(l-m)<=1.55)
  if(d<=radius){
   const cut=Math.max(1,Math.round(depth*Math.sqrt(1-(d/radius)**2)))
   c.level=ford?surface-1:surface-cut
   c.water=surface
   c.type=ford?10:cut>=3?4:5
   c.flow=c.angle+(!ford&&fall?360:0)
  }else{
   const edge=d-radius
   c.level=Math.round(blend(surface+Math.min(1,edge/bank),map.level[i],Math.max(0,(edge-bank)/2)))
   if(edge<=bank)c.type=ford?10:11
  }
 }
 return cells
}

export function carve(map,cells,beforeChange){
 const mask=map.level.map((_,i)=>cells.has(i))
 const target=map.level.map((z,i)=>cells.get(i)?.level??z)
 const next=graded(map,target,mask)
 for(const [i,c] of cells)if(c.water&&next[i]>=c.water)return false
 beforeChange?.()
 map.level=next
 for(const [i,c] of cells){
  if(!c.type)continue
  map.ground[i]=c.type;map.rules[i]=0;map.paint[i]=1
  map.water[i]=c.water||0;map.flow[i]=c.flow||0
  if(c.type!==11)map.objects[i]=0
 }
 return true
}
