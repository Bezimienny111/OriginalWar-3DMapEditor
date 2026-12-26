import assert from 'node:assert/strict'
import {configure,occupied,footprint,conflict,offsets} from './entities.js'
import {inspect,analyze,route,free} from './terrain.js'

configure({
 props:{9:{shapes:{2:[[0,0],[1,0]]},block:true}},
 buildings:{1:{shape:[[0,0],[1,0]],entrances:[[0,1]]}},
 vehicles:{1:{size:7},2:{size:10},3:{size:19}},people:{1:'Test'}
})
const w=18,h=16,layer=n=>Array(w*h).fill(n)
const map={w,h,ground:layer(1),level:layer(3),objects:layer(0),rules:layer(0),units:[],zones:layer(0),names:['ExitArea']}
const cell=(x,y)=>x+y*w
const start=cell(4,8),end=cell(13,8),gap=cell(9,8)
for(let y=0;y<h;y++)map.rules[cell(9,y)]=3
map.zones[end]=1
map.native={resources:[{index:end,type:1}]}
let result=analyze(map,inspect(map),start)
assert.equal(result.regions,2)
assert.equal(result.issues.length,2)
map.rules[gap]=1
result=analyze(map,inspect(map),start)
assert.equal(result.regions,1)
assert(result.narrow.includes(gap))
assert.equal(result.issues.length,0)
assert.equal(route(map,inspect(map,'wheel'),start,end),null)
for(let y=0;y<h;y++)map.rules[cell(9,y)]=4
assert(route(map,inspect(map,'hover'),start,end))
assert.equal(route(map,inspect(map,'track'),start,end),null)
map.rules.fill(1)
map.level[gap]+=5
assert(!free(inspect(map,'foot')[gap]))
assert(free(inspect(map,'ape')[gap]))
map.level[gap]-=5
const unit={kind:'BUILDING',type:1,id:1,index:start,dir:0}
assert.equal(new Set([0,1,2,3,4,5].map(dir=>offsets(map,start,[[1,0]],dir)[0])).size,6)
assert.equal(conflict(map,unit,occupied(map)),'')
for(let type=1;type<=3;type++){
 const a=footprint(map,{...unit,kind:'VEHICLE',type})
 assert.equal(new Set(a.cells).size,[0,7,10,19][type])
}
map.units.push(unit)
const shape=footprint(map,unit)
assert(!free(inspect(map)[shape.cells[1]]))
assert(conflict(map,{...unit,id:2},occupied(map)))
map.objects[shape.doors[0]]=1
assert(!free(inspect(map)[shape.doors[0]+1]))
assert(analyze(map,inspect(map),end).issues.some(a=>a.label.includes('wejścia')))
console.log('OK · profile, zasięg, cele, wąskie gardła, rotacja, obrysy i wejścia')
