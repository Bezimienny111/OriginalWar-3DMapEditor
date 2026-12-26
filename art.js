import {palette} from './materials.js'
import {neighbors,groundAt} from './terrain.js'
import {noise} from './landscape.js'

export const ranges={size:[25,400],angle:[0,360],alpha:[0,100],damp:[0,100],variation:[0,100]}
export function initArt(map){
 const n=map.w*map.h
 map.coats??=[6,1,10,8].map(tile=>({tile,size:100,angle:0,alpha:85,damp:10,variation:25,
  visible:true,locked:false,mask:Array(n).fill(0)}))
 const valid=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
 if(!Array.isArray(map.coats)||map.coats.length!==4||map.coats.some(c=>!c||
  !valid(c.tile,0,palette.length-1)||typeof c.visible!=='boolean'||typeof c.locked!=='boolean'||
  Object.entries(ranges).some(([k,r])=>!valid(c[k],...r))||
  !Array.isArray(c.mask)||c.mask.length!==n||c.mask.some(v=>!valid(v,0,255))))
  throw Error('Niepoprawne warstwy materiałów.')
}

export function paintMask(coat,w,center,i,brush,beforeWrite){
 if(coat.locked||!coat.visible)return false
 const y=i/w|0,cy=center/w|0
 const x=i%w+.5*(y%2),cx=center%w+.5*(cy%2)
 let distance=Math.hypot(x-cx,(y-cy)*.866)/(brush.radius+.6)
 const pattern=brush.noise(x*.65,y*.56)
 if(brush.shape==='ragged')distance*=1+.48*pattern
 if(distance>=1)return false
 const edge=Math.min(1,(1-distance)/Math.max(.001,1-brush.hardness))
 const scatter=brush.shape==='spray'?Math.max(0,pattern*1.6+.26):1
 const weight=Math.min(1,scatter*edge*edge*(3-2*edge)*brush.power)
 if(weight<=brush.weights[i])return false
 brush.weights[i]=weight
 const before=brush.source[i]
 const value=Math.round(before+((brush.erase?0:255)-before)*weight)
 if(value===coat.mask[i])return false
 beforeWrite?.()
 coat.mask[i]=value
 return true
}

export function newBrush(coat,settings){
 return {...settings,noise:noise(settings.seed),source:coat.mask.slice(),weights:new Float32Array(coat.mask.length)}
}

// Capture offsets in OW hex coordinates so 60° rotations preserve adjacency.
export function rectangle(map,a,b){
 const left=Math.min(a%map.w,b%map.w),top=Math.min(a/map.w|0,b/map.w|0)
 const w=1+Math.abs(a%map.w-b%map.w),h=1+Math.abs((a/map.w|0)-(b/map.w|0))
 return Array.from({length:w*h},(_,i)=>(top+(i/w|0))*map.w+left+i%w)
}

export function capturePatch(map,indices){
 const center=indices[Math.floor(indices.length/2)]
 const x0=Math.floor((indices[0]%map.w+indices.at(-1)%map.w)/2),y0=center/map.w|0
 const cells=indices.map(i=>{
  const y=i/map.w|0
  return [i%map.w-x0+Math.ceil(y/2)-Math.ceil(y0/2),y-y0,map.level[i],map.ground[i],
   map.water[i],map.flow[i],map.objects[i],groundAt(map,i),...map.coats.map(c=>c.mask[i])]
 })
 return {cells,styles:map.coats.map(({mask,locked,...style})=>style)}
}

export function patchTargets(map,patch,center,turn,mirror){
 const row=center/map.w|0,col=center%map.w+Math.ceil(row/2)
 return patch.cells.map(([x,y])=>{
  if(mirror)x=y-x
  for(let k=0;k<turn;k++)[x,y]=[x-y,x]
  const r=row+y,c=col+x-Math.ceil(r/2)
  return c<0||c>=map.w||r<0||r>=map.h?-1:r*map.w+c
 })
}

export function pastePatch(map,patch,targets,options){
 if(targets.some(i=>i<0))throw Error('Fragment wychodzi poza granicę mapy.')
 if(!options.relief&&!options.material&&!options.environment&&!options.masks)throw Error('Wybierz przynajmniej jedną warstwę.')
 const result={}
 const keys=[]
 if(options.relief)keys.push('level','water','flow')
 if(options.material)keys.push('ground','rules','paint')
 if(options.environment)keys.push('objects')
 for(const key of keys)result[key]=map[key].slice()
 if(options.masks){
  result.coats=structuredClone(map.coats)
  result.coats.forEach((c,j)=>{
   if(c.locked||!patch.cells.some(v=>v[8+j]))return
   const style=patch.styles[j]
   if(c.mask.some(Boolean)&&Object.keys(style).some(key=>style[key]!==c[key]))
    throw Error('Inny materiał na warstwie '+(j+1)+'. Wyłącz kopiowanie masek lub zablokuj warstwę.')
   Object.assign(c,style)
  })
 }
 targets.forEach((i,k)=>{
  const [,,z,g,water,flow,object,type,...weights]=patch.cells[k]
  if(options.relief){
   if(!options.material&&!!water!==!!map.water[i])throw Error('Przy przenoszeniu wody zaznacz też podłoże.')
   result.level[i]=z;result.water[i]=water
   const angle=(flow-1)%360
   result.flow[i]=flow?1+(flow>360?360:0)+((options.mirror?180-angle:angle)+60*(options.turn||0)+360)%360:0
  }
  if(options.material){
   result.paint[i]=1;result.ground[i]=g
   const rule=options.relief?type:groundAt(map,i)
   result.rules[i]=rule===g?0:rule
  }
  if(options.environment)result.objects[i]=object
  if(options.masks)result.coats.forEach((c,j)=>{if(!c.locked)c.mask[i]=weights[j]})
 })
 if(options.environment||options.relief&&options.material)for(const i of targets){
  const object=(result.objects||map.objects)[i]
  if(!object)continue
  const x=i%map.w,y=i/map.w|0
  const g=result.rules?result.rules[i]||result.ground[i]:groundAt(map,i)
  if(Math.min(x,y,map.w-x-1,map.h-y-1)<3||[3,4,5,6].includes(g))
   throw Error('Obiekt trafiłby na granicę lub niedostępne pole.')
 }
 if(options.relief)for(const i of targets){
  const z=result.level[i]
  if(z>(map.native?127:24))throw Error('Za wysoki teren dla tej mapy.')
  neighbors(map.w,map.h,i,j=>{
   if(Math.abs(result.level[j]-z)>5)throw Error('Zbyt duży uskok. Wyrównaj teren lub wyłącz wysokość.')
  })
 }
 return result
}

// Masks use neighbouring hexes so effects remain editable after generation.
export function terrainMask(map,kind){
 const sample=noise(389)
 return map.level.map((z,i)=>{
  if(map.water[i]||[4,5,10].includes(groundAt(map,i)))return 0
  let rise=0,drop=0,shore=false
  neighbors(map.w,map.h,i,j=>{
   rise=Math.max(rise,map.level[j]-z)
   drop=Math.max(drop,z-map.level[j])
   if((map.water[j]||[4,5].includes(groundAt(map,j)))&&Math.abs(z-(map.water[j]||map.level[j]))<3)shore=true
  })
  const x=i%map.w,y=i/map.w|0
  const grain=sample(x*.45,y*.38)*.33+sample(x*.14,y*.12)*.44
  const slope=Math.max(rise,drop)
  let amount
  if(kind==='coast')amount=shore?1-.12*slope+grain:0
  else if(kind==='scree')amount=rise>=2?(rise-drop*.6-1)*.34+grain:0
  else if(kind==='cliff')amount=slope>=2?(slope-1.6)*.35+grain:0
  else amount=slope<2?.37+grain*1.6:0
  return Math.round(255*Math.max(0,Math.min(1,amount)))
 })
}
