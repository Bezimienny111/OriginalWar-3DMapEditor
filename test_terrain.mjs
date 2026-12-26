import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inspect,neighbors,route} from './terrain.js'

const w=10,h=9,start=4*w+2,end=4*w+7
const layer=n=>new Array(w*h).fill(n)
const map={w,h,ground:layer(1),rules:layer(0),level:layer(3),objects:layer(0)}
for(let i=0;i<w*h;i++){
 const adjacent=[]
 neighbors(w,h,i,j=>adjacent.push(j))
 for(const j of adjacent){
  const reverse=[]
  neighbors(w,h,j,k=>reverse.push(k))
  assert(reverse.includes(i))
 }
}
const cross=()=>route(map,inspect(map),start,end)
assert.equal(cross().path.length,6)
const gap=4*w+5
for(let y=0;y<h;y++)map.rules[y*w+5]=3
assert.equal(cross(),null)
map.rules[gap]=5
assert.equal(cross().caution,true)
map.rules[gap]=10
map.ground[gap]=4
assert.equal(cross().caution,false)
for(const obj of [1,3]){
 map.objects[gap]=obj
 assert.equal(cross(),null)
}
map.objects[gap]=2
assert.equal(cross().caution,false)
map.level[gap]=7
assert.equal(cross().caution,true)
const demo=JSON.parse(readFileSync(new URL('./Brod3D.ow3d',import.meta.url)))
const result=route(demo,inspect(demo),32*64+15,32*64+47)
assert.equal(result.caution,false)
assert(result.path.some(i=>demo.zones[i]&4))
console.log('OK · sąsiedztwo, teren, obiekty, uskok, trasa przez bród')
