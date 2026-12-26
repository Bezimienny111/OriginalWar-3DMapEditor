import assert from 'node:assert/strict'
import {initArt,rectangle,capturePatch,patchTargets,pastePatch,newBrush,paintMask,terrainMask} from './art.js'
import {groundAt} from './terrain.js'

const w=22,h=18,layer=n=>Array(w*h).fill(n),at=(x,y)=>x+w*y
const m={w,h,ground:layer(2),rules:layer(0),paint:layer(0),water:layer(0),flow:layer(0),objects:layer(0),level:layer(3)}
initArt(m)
const c=m.coats[0],i=at(8,8)
const brush=newBrush(c,{shape:'round',radius:2,hardness:0,power:.5,seed:1})
assert(paintMask(c,w,i,i,brush))
assert.equal(c.mask[i],128)
assert.equal(paintMask(c,w,i,i,brush),false)
assert(paintMask(c,w,i,i+1,brush))
assert(c.mask[i+1]<c.mask[i])
c.locked=true
assert(!paintMask(c,w,i,i-1,brush))
c.locked=false
const bad=structuredClone(m)
bad.coats[2].angle=400
assert.throws(()=>initArt(bad))
m.water[i]=4;m.flow[i]=361;m.ground[i]=5
m.level[i+2]=7
assert(terrainMask(m,'coast')[i+1]>0)
assert(terrainMask(m,'scree')[i+1]>0)
assert(terrainMask(m,'cliff')[i+2]>0)
assert.equal(terrainMask(m,'groves')[i],0)
const rect=rectangle(m,at(7,7),at(9,9))
const patch=capturePatch(m,rect)
assert.deepEqual(patchTargets(m,patch,i,0,false),rect)
assert.deepEqual(patchTargets(m,patch,i,6,false),rect)
for(let turn=0;turn<6;turn++)for(const mirror of [true,false]){
 const targets=patchTargets(m,patch,at(14,11),turn,mirror)
 assert.equal(new Set(targets).size,9)
 const copy=pastePatch(m,patch,targets,{material:true,relief:true,masks:true,turn,mirror})
 assert.equal(copy.coats[0].mask[at(14,11)],128)
 assert.equal(copy.flow[at(14,11)],361+((mirror?180:0)+turn*60)%360)
 assert.equal(m.flow[at(14,11)],0)
 const visual=pastePatch(m,patch,targets,{material:true})
 assert.equal(groundAt(visual,at(14,11)),2)
 assert.equal(visual.ground[at(14,11)],5)
}
assert.throws(()=>pastePatch(m,patch,patchTargets(m,patch,0,1,false),{material:true}))
assert.throws(()=>pastePatch(m,patch,rect,{turn:2,mirror:true}))
m.level[at(15,11)]=15
assert.throws(()=>pastePatch(m,patch,patchTargets(m,patch,at(13,11),0,false),{relief:true,material:true}))
console.log('OK · maski, pędzle, transformacje heksów, typ terenu i obrót nurtu')
