import assert from 'node:assert/strict'
import {configure,occupied} from './entities.js'
import {inspect,route,groundAt} from './terrain.js'
import {vegetation,planRoad,buildRoad,strategicError,starts,setStart,depositCells} from './planning.js'

const library={props:{},buildings:{1:{kind:0,shape:[[0,0],[1,0]],entrances:[[0,1]]}}}
for(const k of [7,9,12,21,28,30,37,47])library.props[k]={count:4,shapes:{},block:true}
configure(library)
const w=40,h=32,layer=n=>Array(w*h).fill(n),at=(x,y)=>x+w*y
const map={w,h,level:layer(4),ground:layer(1),rules:layer(0),objects:layer(0),water:layer(0),
 flow:layer(0),paint:layer(0),zones:layer(0),pages:[layer(0)],resources:[],units:[],
 names:Array.from({length:31},(_,i)=>'Area'+(i+1)),native:{areas:30}}
setStart(map,1,at(5,5))
setStart(map,1,at(6,5))
assert.equal(map.pages[0][at(5,5)],0)
assert.deepEqual(starts(map),[{index:at(6,5),side:1,j:30}])
assert.throws(()=>setStart(map,2,at(7,5)))
setStart(map,1,-1)
assert.equal(starts(map).length,0)
setStart(map,2,at(7,5))
const depot={kind:'BUILDING',type:1,id:1,index:at(12,7),dir:0,ident:'Base'}
map.units.push(depot)
const oil=at(21,8)
let occ=occupied(map)
assert.equal(strategicError(map,occ,oil,'oil',1),'')
assert(strategicError(map,occ,depot.index+2,'oil',1))
map.resources.push({index:oil,type:1})
assert(strategicError(map,occ,oil+2,'sib',1))
assert.equal(strategicError(map,occ,oil+1,'moveResource',1,null,map.resources[0]),'')
map.zones.fill(1,0,w*16)
map.rules[at(25,7)]=10
map.water[at(15,9)]=5
map.objects[at(8,10)]=9*256+2
const options={seed:41,scale:6,density:95,rocks:18,shrubs:20,glades:10,biome:'mixed',zone:0,margin:true}
const plants=vegetation(map,occ,library,options)
assert(plants.size>30)
assert.deepEqual(plants,vegetation(map,occ,library,options))
assert.notDeepEqual(plants,vegetation(map,occ,library,{...options,seed:42}))
for(const i of plants.keys())assert.equal(map.zones[i],1)
for(const i of [...depositCells(map,oil),...occ.areas[0].cells,...occ.areas[0].doors,at(7,5),
 at(25,7),at(26,7),at(15,9),at(8,10)])assert(!plants.has(i))

const a=at(6,20),b=at(34,20),ford=at(20,20),tree=at(14,20)
map.objects[tree]=9*256+1
for(let y=0;y<h;y++){
 const i=at(20,y)
 map.ground[i]=4;map.water[i]=5;map.level[i]=2
}
occ=occupied(map)
const opts={width:3,shoulder:2,smooth:90,fords:true}
const road=(points,changes)=>planRoad(map,occ,points.map(i=>({i})),{...opts,...changes})
assert(road([a,oil,b]).conflicts)
assert(road([a,depot.index,b]).conflicts)
assert.equal(route(map,inspect(map),a,b),null)
assert(!buildRoad(map,road([a,b],{fords:false}),10))
map.flow[ford]=361
assert(road([a,b]).conflicts)
map.flow[ford]=30
const plan=road([a,b])
assert.equal(plan.removed,1)
assert(plan.crossings>0)
assert(buildRoad(map,plan,7))
assert.equal(map.level[ford],map.water[ford]-1)
assert.equal(map.ground[tree],7)
assert.equal(groundAt(map,tree),10)
assert.equal(map.objects[tree],0)
assert(route(map,inspect(map),a,b))
const empty=layer(0)
const access={...map,ground:layer(1),rules:layer(0),water:empty,level:layer(3),objects:layer(0),units:[]}
for(let x=3;x<w-3;x++)for(let y=21;y<=23;y++)access.rules[at(x,y)]=10
const dense=vegetation(access,occupied(access),library,{...options,density:100,shrubs:0,rocks:0,glades:0,zone:-1})
for(const [i,obj] of dense)access.objects[i]=obj
assert(dense.size>100)
for(const i of [oil,at(7,5)])assert(route(access,inspect(access,'wheel'),at(11,22),i))
console.log('Planning tests OK')
