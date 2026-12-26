import assert from 'node:assert/strict'
import {neighbors,groundAt,inspect,route} from './terrain.js'
import {heightPixels,readHeights,erode,graded,dress,maskFor,mountains,filter,channel,carve,runoff} from './landscape.js'

const w=64,h=48,n=w*h
const layer=value=>new Array(n).fill(value)
const map={w,h,level:layer(4),zones:layer(1),ground:layer(1),rules:layer(0),objects:layer(0)}
for(let i=0;i<n;i++){
 if(i%w<10)map.zones[i]=2
 if(i%w===32)map.ground[i]=5
 if((i/w|0)===22)map.ground[i]=10
}
const allowed=maskFor(map,true,1)
assert.equal(allowed.filter(Boolean).length,53*47)
assert.equal(maskFor(map,false,0).filter(Boolean).length,n)
const types=()=>map.ground.map((_,i)=>groundAt(map,i))
const before=types()
function verify(level){
 assert.deepEqual(readHeights(heightPixels(level)),level)
 level.forEach((z,i)=>{
  assert(Number.isInteger(z)&&z>=0&&z<=24)
  if(!allowed[i])assert.equal(z,4)
  neighbors(w,h,i,j=>assert(Math.abs(z-level[j])<=5))
 })
}
for(const shape of ['ridge','island','rolling','cliffs','valley']){
 const field=mountains(map,127,19,24,shape)
 assert.deepEqual(field,mountains(map,127,19,24,shape))
 assert.notDeepEqual(field,mountains(map,128,19,24,shape))
 map.level=graded(map,field,allowed)
 verify(map.level)
 const sum=a=>a.reduce((s,z)=>s+z,0)
 assert(Math.abs(sum(erode(map))-sum(map.level))<1e-6)
 for(const op of ['erode','invert','smooth','terrace'])verify(graded(map,filter(map,op),allowed))
 dress(map,allowed,16)
 assert.deepEqual(types(),before)
 const result=route(map,inspect(map),w*22+3,w*22+60)
 assert(result)
 assert(result.path.some(i=>i%w===32))
}
verify(graded(map,layer(0).map((_,i)=>i%2*24),allowed))
console.log('OK · krajobrazy, maski, sąsiedztwo, erozja, materiały i poziomy PNG')

const high=[0,24,37,48,96,127]
assert.deepEqual(readHeights(heightPixels(high,127),127),high)

const river={w,h,level:layer(6),objects:layer(0),ground:layer(1),rules:layer(0),
 water:layer(0),flow:layer(0),paint:layer(0)}
const points=[{i:32},{i:w*14+35,kind:'fall'},{i:w*32+30,kind:'ford'},{i:w*(h-1)+32}]
const options={width:6,depth:3,bank:2,outlet:4,drop:4,roads:true}
const cells=channel(river,points,options)
assert.equal(cells.get(points[0].i).water,8)
assert.equal(cells.get(points.at(-1).i).water,4)
assert(cells.get(points[1].i).flow>360)
assert.equal(cells.get(points[2].i).type,10)
assert.equal(channel(river,points.slice(0,1),options).size,0)
carve(river,cells)
assert(river.ground.includes(4)&&river.ground.includes(5)&&river.ground.includes(11))
assert.equal(river.level[0],6)
assert.equal(river.water[points[2].i]-river.level[points[2].i],1)
const cross=route(river,inspect(river),w*32+12,w*32+52)
assert(cross?.path.some(i=>river.ground[i]===10))
const erosion=runoff(river,8,allowed)
const total=field=>field.reduce((a,b)=>a+b,0)
assert(Math.abs(total(erosion)-total(river.level))<1e-6)
assert(erosion.some((z,i)=>Math.abs(z-river.level[i])>.5))
assert(erosion.every((z,i)=>allowed[i]||river.level[i]===z))
console.log('OK · erozja wodna, spadek, brzegi, wodospad i przejście przez bród')
