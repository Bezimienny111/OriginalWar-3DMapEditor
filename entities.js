// SHAPE and ENTRANCES use local offsets in the OW hex coordinate system.
let library={props:{},buildings:{},vehicles:{},people:{}}
export function configure(c){library=c}
export function definition(u){
 if(u.kind==='BUILDING')return library.buildings[u.type]
 if(u.kind==='VEHICLE')return library.vehicles[u.type]
 if(u.kind==='HUMAN')return {name:library.people[u.type]}
}
const origin=[[0,0]],ring=[[0,1],[-1,0],[-1,-1],[0,-1],[1,0],[1,1]]
export function prop(value){
 const [id,v]=[null,[9,2],[12,5],[7,1]][value]||[value>>8,value&255]
 const item=library.props[id]
 return {model:id===30?11:item?.model||value,block:item?.block??(value===1||value===3),
         name:item?.name||'Obiekt',variant:v,shape:item?.shapes[v]||origin}
}
export function offsets({w,h},index,points,dir=0){
 const y=index/w|0,x=index%w+Math.ceil(y/2)
 return points.map(([a,b])=>{
  for(let n=0;n<dir%6;n++)[a,b]=[a-b,a]
  const row=y+b,col=x+a-Math.ceil(row/2)
  return row<0||row>=h||col<0||col>=w?-1:row*w+col
 })
}
const vehicleShapes={7:[...origin,...ring],10:[...origin,...ring,[-1,-2],[0,-2],[1,-1]],
 19:[...origin,...ring,...ring.flatMap(([x,y],i)=>[[2*x,2*y],[x+ring[(i+1)%6][0],y+ring[(i+1)%6][1]]])]}
export function footprint(map,u){
 const item=definition(u)
 const shape=item?.shape||vehicleShapes[item?.size]||origin
 return {cells:offsets(map,u.index,shape,u.dir),doors:offsets(map,u.index,item?.entrances||[],u.dir)}
}
export function occupied(map){
 const props=new Uint8Array(map.w*map.h),owners=new Map(),areas=[],collisions=new Set()
 map.objects.forEach((value,i)=>{
  if(!value)return
  const obj=prop(value)
  if(obj.block)for(const j of offsets(map,i,obj.shape))if(j>=0)props[j]=1
 })
 for(const unit of map.units||[]){
  if(unit.index<0)continue
  const area={unit,...footprint(map,unit)}
  areas.push(area)
  for(const i of area.cells){
   if(i<0||props[i]||owners.has(i))collisions.add(unit.id)
   if(owners.has(i))collisions.add(owners.get(i).id)
   if(i>=0)owners.set(i,unit)
  }
 }
 return {props,owners,areas,collisions}
}
export function conflict(map,u,occ){
 const {cells,doors}=footprint(map,u)
 const hover=definition(u)?.movement==='Hover'
 const obstructed=i=>{
  const x=i%map.w,y=i/map.w|0
  return i<0||Math.min(x,y,map.w-x-1,map.h-y-1)<2||
    [3,6,...(hover?[]:[4])].includes(map.rules[i]||map.ground[i])||
    occ.props[i]||occ.owners.has(i)&&occ.owners.get(i).id!==u.id
 }
 if(cells.some(obstructed))return 'Obrys nachodzi na przeszkodę, jednostkę lub granicę.'
 if(doors.length&&doors.every(obstructed))return 'Wszystkie wejścia są zablokowane.'
 return ''
}
