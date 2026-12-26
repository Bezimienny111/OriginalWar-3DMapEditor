// Original seamless materials. Swatch colors follow the muted earth and olive range of the Siberian maps.
export const palette = [
 ['Ziemia','#816c4a'], ['Igliwie','#595334'], ['Blokada','#524434'],
 ['Głębia','#253f3e'], ['Woda','#405f53'], ['Urwisko','#79614a'],
 ['Skały','#9c8565'], ['Bagno','#494a30'], ['Śnieg','#d1d6cf'],
 ['Droga','#9c7d54'], ['Brzeg','#ad946b']
]
const mix=(a,b,f)=>a+(b-a)*f
const smooth=x=>x*x*(3-2*x)
const clamp=n=>Math.min(1,Math.max(0,n))
const tau=Math.PI*2

export function texture(layer){
 const c=document.createElement('canvas')
 c.width=c.height=128
 const ctx=c.getContext('2d',{willReadFrequently:true}),image=ctx.createImageData(128,128)
 let seed=1271+layer
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const samples=Float32Array.from({length:128*128},()=>rand()-.5)
 function noise(x,y,n){
  const u=x*n/128,v=y*n/128,i=Math.floor(u),j=Math.floor(v)
  const at=(a,b)=>samples[(b&(n-1))*128+(a&(n-1))]
  const f=smooth(u-i),g=smooth(v-j)
  return mix(mix(at(i,j),at(i+1,j),f),mix(at(i,j+1),at(i+1,j+1),f),g)
 }
 // Distance to fractured rock edges in a periodic field of cells.
 function rock(x,y,n){
  const u=x*n/128,v=y*n/128
  let near=8,next=8,shade=0
  for(let j=Math.floor(v)-1;j<=Math.floor(v)+1;j++)for(let i=Math.floor(u)-1;i<=Math.floor(u)+1;i++){
   const k=((j+n)%n*n+(i+n)%n)*3
   const dx=i+.5+samples[k]*.85-u,dy=j+.5+samples[k+1]*.85-v
   const d=dx*dx+dy*dy
   if(d<near){
    next=near;near=d;shade=samples[k+2]*45+18*(dx+dy)
   }else next=Math.min(next,d)
  }
  const gap=Math.sqrt(next)-Math.sqrt(near)
  return shade-55*clamp(1-10*gap)+18*clamp(1-12*Math.abs(gap-.11))
 }
 const base=palette[layer][1].slice(1).match(/../g).map(s=>parseInt(s,16))
 for(let i=0;i<16384;i++){
  const x=i%128,y=i>>7
  const broad=noise(x,y,4),moss=noise(x,y,8),patch=noise(x,y,16)
  const grit=noise(x,y,32)*31+noise(x,y,64)*38+samples[i]*48
  let l=broad*36+moss*38+patch*27+grit,green=0
  if(layer===3||layer===4){
   const phase=y*tau/128+noise(x,y,4)*.26
   const ripple=Math.sin(phase*14+Math.sin(x*tau/32))+Math.cos(phase*28+moss*2)
   l=broad*29+patch*11+grit*.22+ripple*4+clamp(ripple-1.42)*28
  }else if(layer===5||layer===6){
   l=rock(x+patch*3,y+moss*5,layer===5?5:10)+grit*.85+moss*26+broad*25
  }else if(layer===8){
   l=l*.47+18*Math.sin(y*tau/64+broad*3)
  }else if(layer===9||layer===10){
   l=l*.71+patch*13
  }else{
   green=clamp(.32+1.6*moss+patch+broad)*25
   if(layer===7)l=l*.66-16*clamp(.5+2*broad+patch)
  }
  image.data.set([base[0]+l-green*.64,base[1]+l+green*.15,base[2]+l-green*.72,255],i*4)
 }
 ctx.putImageData(image,0,0)
 if([0,1,7].includes(layer)){
  // Fine stems grouped into tufts, mixed with fallen needles.
  for(let i=0;i<340;i++){
   const x=4+rand()*120,y=4+rand()*120
   if(noise(x,y,8)<-.15)continue
   for(let j=0;j<7;j++){
    const dx=(rand()-.5)*5,dy=layer===1?(rand()-.5)*6:-rand()*3
    ctx.strokeStyle=rand()<.48?'#2a231ac9':'#c3ab65a6'
    ctx.lineWidth=.55+rand()*.45
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);ctx.stroke()
   }
  }
 }
 if([0,2,6,9,10].includes(layer)){
  for(let i=0;i<(layer===6?220:95);i++){
   const x=4+rand()*120,y=4+rand()*120,r=.45+rand()**3*1.65
   ctx.fillStyle='#2d2119ba';ctx.beginPath();ctx.ellipse(x,y,r*1.25,r,.3,0,tau);ctx.fill()
   ctx.fillStyle='#e3c696c2';ctx.fillRect(x-r,y-r,r*1.3,r*.8)
  }
 }
 return c
}
