import {noise,sweep,graded} from './landscape.js'
import {groundAt,neighbors,blocked,inspect,free,canStep} from './terrain.js'
import {prop,offsets,definition,footprint,conflict} from './entities.js'

export const resourceName=t=>t===1?'Ropa':t===2?'Syberyt':'SPECS '+t
export const isDepot=u=>u.kind==='BUILDING'&&definition(u)?.kind===0
const page=(map,j)=>j<30?map.zones:map.pages[Math.floor(j/30)-1]

export function starts(map){
 const found=[]
 map.names.forEach((name,j)=>{
  const match=/^MSStart([1-8])$/i.exec(name)
  if(!match)return
  const bit=1<<(j%30),values=page(map,j)
  const index=values.findIndex(v=>v&bit)
  if(index>=0)found.push({index,side:+match[1],j})
 })
 return found
}

export function startSlot(map,side){
 const j=map.names.findIndex(s=>s.toLowerCase()==='msstart'+side)
 if(j>=0)return j
 return map.names.findIndex((s,k)=>k>=(map.native?.areas||0)&&/^(MS)?Area\d+$/.test(s)&&
  !page(map,k).some(v=>v&(1<<(k%30))))
}

export function setStart(map,side,index){
 const j=startSlot(map,side)
 if(j<0)throw Error('Brak wolnego obszaru SAIL.')
 const values=page(map,j),bit=1<<(j%30)
 for(let k=0;k<values.length;k++)values[k]&=~bit
 if(index>=0){
  values[index]|=bit
  if(j>=(map.native?.areas||0))map.names[j]='MSStart'+side
 }else map.names[j]=(map.native?'MSArea':'Area')+(j+1)
}

export function depositCells(map,i){
 const cells=[i]
 neighbors(map.w,map.h,i,j=>cells.push(j))
 return cells
}

export function strategicError(map,occ,i,kind,side,unit,moving=null){
 const x=i%map.w,y=i/map.w|0
 if(i<0||Math.min(x,y,map.w-x-1,map.h-y-1)<3)return 'Zachowaj trzy heksy od krawędzi mapy.'
 const start=starts(map)
 const cells=unit?footprint(map,unit).cells:kind==='start'?[i]:depositCells(map,i)
 if(unit){
  const issue=conflict(map,unit,occ)
  if(issue)return issue
 }
 if(cells.some(j=>occ.owners.has(j)||occ.props[j]||map.objects[j]))return 'Pole zajęte. Usuń przeszkodę lub wybierz inne miejsce.'
 if(cells.some(j=>blocked(groundAt(map,j))||map.water[j]||groundAt(map,j)===5))return 'Wybierz suchy, dostępny teren.'
 if(kind!=='start'&&cells.some(j=>groundAt(map,j)===10))return 'Pozostaw drogę wolną.'
 if(map.resources.some(r=>r!==moving&&depositCells(map,r.index).some(j=>cells.includes(j)))||start.some(s=>cells.includes(s.index)&&!(kind==='start'&&s.side===side)))return 'Pole zajęte przez złoże lub start.'
 if(kind==='start'){
  if(startSlot(map,side)<0)return 'Brak wolnego obszaru SAIL.'
  if(map.units.some(u=>u.ident.toLowerCase()==='msstart'+side))return 'Identyfikator startu jest już zajęty.'
 }else if(occ.areas.some(a=>a.doors.some(j=>cells.includes(j))))return 'Zostaw wolne wejście do budynku.'
 if(kind==='base'){
  const heights=cells.map(j=>map.level[j])
  if(Math.max(...heights)-Math.min(...heights)>2)return 'Wyrównaj teren pod magazynem.'
 }
 return ''
}

// A single search from all drivable road cells finds each site's shortest access.
function protectAccess(map,occ,protect){
 const {w,h}=map
 const goals=[...map.resources,...starts(map)].map(r=>r.index)
 for(const a of occ.areas)if(isDepot(a.unit))goals.push(...a.doors)
 if(!goals.length)return
 const info=inspect(map,'wheel',occ)
 const via=new Int32Array(w*h).fill(-1),queue=new Int32Array(w*h)
 let head=0,tail=0
 for(let i=0;i<via.length;i++)if(groundAt(map,i)===10&&free(info[i])){
  queue[tail++]=i
  via[i]=i
 }
 while(head<tail){
  const i=queue[head++]
  neighbors(w,h,i,j=>{
   if(via[j]!==-1||!canStep(map,info,i,j))return
   via[j]=i
   queue[tail++]=j
  })
 }
 for(let i of goals){
  if(i<0)continue
  if(via[i]===-1)neighbors(w,h,i,j=>{if(via[i]===-1&&via[j]>=0)i=j})
  while(via[i]>=0&&via[i]!==i){
   protect(i)
   i=via[i]
  }
 }
}

function reserve(map,occ,margin){
 const used=new Uint8Array(map.w*map.h)
 function protect(i){
  if(i<0)return
  used[i]=1
  if(margin)neighbors(map.w,map.h,i,j=>{used[j]=1})
 }
 for(const a of occ.areas)for(const i of [...a.cells,...a.doors])protect(i)
 for(const point of [...map.resources,...starts(map)])protect(point.index)
 for(let i=0;i<used.length;i++){
  if(groundAt(map,i)===10)protect(i)
  if(map.objects[i]||occ.props[i])used[i]=1
 }
 if(margin)protectAccess(map,occ,protect)
 return used
}

// Deterministic clusters, with a second low-frequency field for open glades.
export function vegetation(map,occ,library,options){
 const {w,h}=map,{seed,scale,density,rocks,shrubs,glades,biome,zone,margin}=options
 const occupied=reserve(map,occ,margin)
 const cluster=noise(seed),gap=noise(seed+941),outcrop=noise(seed+1579)
 const result=new Map()
 const trees=biome==='pine'?[9,21,37]:biome==='leaf'?[7,28,47]:[9,21,28,37,47]
 let state=(seed+1)>>>0
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<w*h;i++){
  const x=i%w,y=i/w|0
  if(Math.min(x,y,w-x-1,h-y-1)<3||occupied[i]||map.water[i]||![1,2,7,9,11].includes(groundAt(map,i)))continue
  if(zone>=0&&!(page(map,zone)[i]&(1<<(zone%30))))continue
  const u=(x+.5*(y%2))/scale,v=y*.866/scale
  const canopy=.5+.62*cluster(u,v)+.24*cluster(u*2.7,v*2.7)
  if(glades>0&&gap(u*.83,v*.83)>(1-glades/65))continue
  let slope=0
  neighbors(w,h,i,j=>{slope=Math.max(slope,Math.abs(map.level[i]-map.level[j]))})
  const stone=rand()<rocks*.01*Math.max(0,1+3*outcrop(u*1.7,v*1.7))*(slope>=2||groundAt(map,i)===7?1.8:.35)
  if(!stone&&(slope>2||rand()>=density*.01*Math.max(0,Math.min(1,(canopy-.22)*1.7))))continue
  const key=stone?12:rand()<shrubs*.01?30:trees[Math.floor(rand()*trees.length)]
  const item=library.props[key]
  if(!item)continue
  const variant=1+Math.floor(rand()*Math.min(item.count,stone?30:255))
  const value=key*256+variant
  const cells=offsets(map,i,prop(value).shape)
  if(cells.some(j=>j<0||occupied[j]))continue
  for(const j of cells)occupied[j]=1
  result.set(i,value)
 }
 return result
}

export function planRoad(map,occ,points,options){
 const {width,shoulder,smooth,fords}=options
 const radius=width/2
 const {samples,cells,length}=sweep(map,points,radius+shoulder)
 const fixed=new Set(map.resources.flatMap(r=>depositCells(map,r.index)))
 const profile=samples.map(s=>{
  const y=Math.max(0,Math.min(map.h-1,Math.round(s.y/.8660254)))
  const x=Math.max(0,Math.min(map.w-1,Math.round(s.x-(y%2)*.5)))
  return map.level[y*map.w+x]
 })
 // Smooth the centreline over about five hexes and blend the shoulders back to the terrain.
 const levels=profile.map((z,k)=>{
  let sum=0,count=0
  for(let j=Math.max(0,k-10);j<=Math.min(profile.length-1,k+10);j++){
   const weight=11-Math.abs(j-k)
   sum+=weight*profile[j];count+=weight
  }
  return sum/count
 })
 const target=map.level.slice(),mask=map.level.map(()=>false)
 let crossings=0,removed=0,conflicts=0
 for(const [i,c] of cells){
  const g=groundAt(map,i),wet=!!map.water[i]||g===4||g===5
  c.road=c.distance<=radius
  if(occ.owners.has(i)||fixed.has(i)||occ.props[i]&&!map.objects[i]||c.road&&wet&&(!fords||map.flow[i]>360)){
   if(c.road){c.conflict=true;conflicts++}
   continue
  }
  if(!c.road&&(wet||g===10))continue
  if(c.road&&map.objects[i])removed++
  const factor=c.road?1:1-(c.distance-radius)/shoulder
  if(wet){
   crossings++
   c.surface=map.water[i]||map.level[i]+1
   target[i]=c.surface-1
  }else target[i]+=(levels[c.k]-target[i])*smooth*.01*factor
  mask[i]=true
 }
 const next=graded(map,target,mask)
 for(const [i,c] of cells)if(c.surface&&next[i]!==c.surface-1){conflicts++;c.conflict=true}
 return {cells,levels:next,conflicts,crossings,removed,length}
}

export function buildRoad(map,plan,material){
 if(plan.conflicts||!plan.cells.size)return false
 map.level=plan.levels
 for(const [i,c] of plan.cells){
  if(!c.road)continue
  map.objects[i]=0;map.paint[i]=1
  map.ground[i]=c.surface?10:material
  map.rules[i]=map.ground[i]===10?0:10
  map.water[i]=c.surface||0
  if(!c.surface)map.flow[i]=0
 }
 return true
}
