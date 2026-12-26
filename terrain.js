import {occupied,definition} from './entities.js'
// Estimates for authoring. Engine movement costs and dynamic obstacles vary at runtime.
export const groundAt=(map,i)=>map.rules[i]||map.ground[i]
export const blocked=g=>g===3||g===4||g===6
export const reasons=['zwykły teren','granica mapy','zakaz wejścia','obiekt','woda','bagno','stromy stok','budynek','za mało miejsca','zbyt stromo']
export const risky=n=>n>=4&&n<=6
export const free=n=>n===0||risky(n)
export const coords=(w,i)=>[i%w+Math.ceil((i/w|0)/2),i/w|0]

export function neighbors(w,h,i,visit){
 const x=i%w,y=i/w|0,odd=y%2
 if(x>0)visit(i-1)
 if(x<w-1)visit(i+1)
 for(const j of [i-w,i+w]){
  if(j<0||j>=w*h)continue
  if(x+odd>0)visit(j+odd-1)
  if(x+odd<w)visit(j+odd)
 }
}

export function inspect(map,profile='foot',occ=occupied(map)){
 const {w,h,level}=map
 const info=new Uint8Array(w*h),wide=['wheel','track','hover'].includes(profile)
 const slope={foot:5,ape:6,wheel:3,track:4,hover:4}[profile]
 info.maxStep=slope-1
 for(let i=0;i<info.length;i++){
  const g=groundAt(map,i),x=i%w,y=i/w|0
  if(Math.min(x,y,w-x-1,h-y-1)<2)info[i]=1
  else if(blocked(g)&&!(profile==='hover'&&g===4)||profile==='wheel'&&[5,8].includes(g))info[i]=2
  else if(occ.props[i])info[i]=3
  else if(occ.owners.get(i)?.kind==='BUILDING')info[i]=7
  else{
   if(profile!=='hover')info[i]=g===5?4:g===8?5:0
   let dz=0,min=Infinity
   neighbors(w,h,i,j=>{
    const d=Math.abs(level[i]-level[j])
    dz=Math.max(dz,d);min=Math.min(min,d)
   })
   if((wide?dz:min)>=slope)info[i]=9
   else if(dz>=3)info[i]=6
  }
 }
 if(wide){
  const base=info.slice()
  for(let i=0;i<info.length;i++)if(free(base[i]))neighbors(w,h,i,j=>{
   if(!free(base[j]))info[i]=8
   else if(!info[i]&&base[j])info[i]=base[j]
  })
 }
 return info
}

// A ridge alongside a level path limits crossing the ridge, not walking along it.
export function canStep(map,info,i,j){
 return free(info[j])&&Math.abs(map.level[i]-map.level[j])<=(info.maxStep??Infinity)
}

export function analyze(map,info,start,occ=occupied(map),target=-1){
 const {w,h}=map
 const labels=new Int32Array(info.length),queue=new Int32Array(info.length),sizes=[0]
 const issues=[],narrow=[],trouble=new Set(),goal=[]
 let largest=0,passable=0,steep=0
 const warn=(i,label)=>{issues.push({i,label});if(i>=0)trouble.add(i)}
 for(let i=0;i<info.length;i++){
  if(info[i]===6||info[i]===9)steep++
  if(labels[i]||!free(info[i]))continue
  const id=sizes.length
  queue[0]=i;labels[i]=id
  let head=0,tail=1
  while(head<tail){
   const cell=queue[head++]
   const exits=[]
   neighbors(w,h,cell,j=>{
    if(!canStep(map,info,cell,j))return
    exits.push(j)
    if(labels[j])return
    labels[j]=id;queue[tail++]=j
   })
   // A narrow passage has at least two separate arcs of reachable neighbours.
   // A single open tile in a wall can have four exits on a staggered grid.
   if(exits.length>=2&&exits.length<=4){
    const shift=(cell/w|0)%2
    const ring=[cell-1,cell-w+shift-1,cell-w+shift,cell+1,cell+w+shift,cell+w+shift-1]
    let arcs=0
    for(let k=0;k<6;k++)if(exits.includes(ring[k])&&!exits.includes(ring[(k+5)%6]))arcs++
    if(arcs>1)narrow.push(cell)
   }
  }
  sizes.push(tail);passable+=tail
  if(tail>sizes[largest])largest=id
 }
 const source=start<0?largest:labels[start]
 function reaches(i){
  if(i<0||!source)return false
  if(labels[i]===source)return true
  let ok=false
  neighbors(w,h,i,j=>{if(labels[j]===source)ok=true})
  return ok
 }
 if(start>=0&&!source)warn(start,'Początek jest zablokowany')
 for(const {unit:u,cells,doors} of occ.areas){
  const name=u.ident||'#'+u.id
  if(occ.collisions.has(u.id))warn(u.index,'Kolizja · '+name)
  const invalid=definition(u)?.movement==='Hover'?[3,6]:[3,4,6]
  if(cells.some(j=>j<0||invalid.includes(groundAt(map,j))))warn(u.index,'Niedozwolony teren · '+name)
  if(doors.length){
   const bad=doors.filter(j=>j<0||!free(info[j])&&!(info[j]===8&&reaches(j)))
   if(bad.length)warn(bad[0]<0?u.index:bad[0],'Zablokowane wejścia '+bad.length+'/'+doors.length+' · '+name)
   else if(source&&!doors.some(reaches))warn(u.index,'Odcięte wejścia · '+name)
  }else if(u.kind!=='BUILDING'&&source&&!reaches(u.index))warn(u.index,'Odcięta jednostka · '+name)
 }
 for(const r of map.resources??map.native?.resources??[]){
  const owner=occ.owners.get(r.index)
  const mine=owner&&[1,2].includes(r.type)&&definition(owner)?.kind===28+r.type
  const accessible=mine?occ.areas.find(a=>a.unit===owner).cells.some(reaches):reaches(r.index)
  if(owner&&!mine||blocked(groundAt(map,r.index)))warn(r.index,'Zablokowany punkt SPECS '+r.type)
  else if(source&&!accessible)warn(r.index,'Odcięty punkt SPECS '+r.type)
 }
 for(let j=0;j<map.names?.length;j++){
  const name=map.names[j]
  if(j!==target&&!/^MSStart[1-8]$/i.test(name)&&!/exit|wyjsc|wyjśc|evac|wyjazd|escape|odwrot/i.test(name))continue
  const page=j<30?map.zones:map.pages[Math.floor(j/30)-1],mask=1<<(j%30)
  const i=page.findIndex(n=>n&mask)
  if(j===target){
   page.forEach((v,k)=>{if(v&mask)goal.push(k)})
   if(i<0)warn(-1,'Pusty obszar · '+name)
  }
  if(i>=0&&source&&!page.some((n,k)=>n&mask&&labels[k]===source))warn(i,'Odcięty obszar · '+name)
 }
 return {labels,source,goal,reachable:sizes[source],passable,regions:sizes.length-1,issues,trouble,narrow,steep}
}

export function route(map,info,start,end){
 if(start<0||end<0||!free(info[start])||!free(info[end]))return null
 const via=new Int32Array(info.length),queue=new Int32Array(info.length)
 for(const caution of [false,true]){
  if(!caution&&(info[start]||info[end]))continue
  via.fill(-1)
  via[start]=start
  queue[0]=start
  let head=0,tail=1
  while(head<tail&&via[end]===-1){
   const i=queue[head++]
   neighbors(map.w,map.h,i,j=>{
    if(via[j]!==-1||!canStep(map,info,i,j)||(!caution&&info[j]!==0))return
    via[j]=i
    queue[tail++]=j
   })
  }
  if(via[end]!==-1){
   const path=[end]
   while(path.at(-1)!==start)path.push(via[path.at(-1)])
   return {path:path.reverse(),caution}
  }
 }
 return null
}
