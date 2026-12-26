import {palette} from './materials.js'
import {ranges,terrainMask,paintMask,newBrush,rectangle,capturePatch,patchTargets,pastePatch} from './art.js'
import {occupied} from './entities.js'

const $=id=>document.getElementById(id)
const num=id=>+$(id).value
export async function saveLocal(kind,payload){
 const response=await fetch('/'+kind,{method:'POST',headers:{'X-Studio':location.hash.slice(1)},body:JSON.stringify(payload)})
 if(!response.ok)throw Error(await response.text())
 return response.json()
}

export function workshop(ui){
 let index=0,mode='add',page='masks',first=-1,patch,selection=[],pasting=false,turn=0,mirror=false
 const coat=()=>ui.map.coats[index]
 const redraw=()=>{ui.view.coatings(ui.map);ui.draw()}
 const stack=$('stack')
 let draws=0
 function update(){
  const c=coat()
  $('tile').value=c.tile
  for(const key in ranges){
   $(key).value=c[key]
   $(key+'Out').textContent=c[key]+(key==='angle'?'°':'%')
   $(key).disabled=c.locked
  }
  $('tile').disabled=$('clearCoat').disabled=c.locked
  $('generateMask').disabled=c.locked||!c.visible
  $('upCoat').disabled=index===3||c.locked||ui.map.coats[index+1].locked
  $('downCoat').disabled=index===0||c.locked||ui.map.coats[index-1].locked
  $('coverageText').textContent=c.mask.filter(Boolean).length+' pól'
  ui.map.coats.forEach((v,j)=>{
   const [b,eye,lock]=Array.from(stack.children).slice((3-j)*3,(4-j)*3)
   b.classList.toggle('active',j===index)
   b.lastChild.textContent=(j+1)+' · '+palette[v.tile][0]
   b.firstChild.getContext('2d').drawImage(ui.swatches()[v.tile],0,0,64,40)
   eye.textContent=v.visible?'Widać':'Ukryta'
   lock.textContent=v.locked?'Blokada':'Otwarta'
   lock.classList.toggle('active',v.locked)
   eye.setAttribute('aria-pressed',v.visible)
   lock.setAttribute('aria-pressed',v.locked)
  })
 }
 function action(fn){
  ui.remember();fn();update();redraw()
 }
 for(let j=3;j>=0;j--){
  const b=document.createElement('button'),icon=document.createElement('canvas')
  icon.width=64;icon.height=40
  b.append(icon,document.createTextNode(''))
  b.onclick=()=>{index=j;update()}
  stack.append(b)
  for(const [key,title] of [['visible','Widoczność'],['locked','Blokada']]){
   const btn=document.createElement('button')
   btn.title=title+' warstwy '+(j+1)
   btn.onclick=()=>action(()=>{const v=ui.map.coats[j];v[key]=!v[key]})
   stack.append(btn)
  }
 }
 for(const [id,d] of [['upCoat',1],['downCoat',-1]]){
  $(id).onclick=()=>action(()=>{
   const a=ui.map.coats
   a.splice(index+d,0,a.splice(index,1)[0])
   index+=d
  })
 }
 $('generateMask').onclick=()=>{
  const weights=terrainMask(ui.map,$('maskSource').value)
  if(!weights.some(Boolean))return ui.notice('Brak pasujących pól na tej mapie.')
  action(()=>coat().mask=weights)
 }
 $('clearCoat').onclick=()=>action(()=>coat().mask.fill(0))
 palette.forEach(([name],i)=>$('tile').add(new Option(name,i)))
 $('tile').onchange=()=>action(()=>{coat().tile=num('tile')})
 function slider(parent,key,name,[min,max],initial){
  const label=document.createElement('label')
  label.innerHTML=name+'<output id="'+key+'Out"></output><input type="range" id="'+key+'" min="'+min+'" max="'+max+'">'
  $(parent).append(label)
  const el=$(key)
  if(initial!==undefined){
   el.value=initial
   el.oninput=()=>$(key+'Out').textContent=el.value+'%'
   el.oninput()
   return
  }
  let changing=false
  el.oninput=()=>{
   if(!changing)ui.remember()
   changing=true;coat()[key]=+el.value
   update();redraw()
  }
  el.onchange=el.onblur=()=>changing=false
 }
 for(const [k,name] of Object.entries({size:'Skala',angle:'Obrót',alpha:'Krycie',damp:'Wilgotność',variation:'Przebarwienia'}))
  slider('finish',k,name,ranges[k])
 slider('tipSettings','ink','Siła',[1,100],85)
 slider('tipSettings','edgeSoft','Twardość',[0,100],42)
 for(const b of $('maskTools').children)b.onclick=()=>{
  if(b.value==='fill'){
   if(coat().locked||!coat().visible)return ui.notice('Włącz widoczność i odblokuj warstwę.')
   action(()=>coat().mask.fill(Math.round(255*num('ink')/100)))
   return
  }
  mode=b.value
  for(const other of $('maskTools').children)other.classList.toggle('active',b===other)
 }
 function brush(i,drag){
  const c=coat()
  if(c.locked||!c.visible){ui.notice('Włącz widoczność i odblokuj warstwę.');return}
  if(!drag.ink)drag.ink=newBrush(c,{shape:$('tip').value,power:num('ink')/100,hardness:num('edgeSoft')/100,
   seed:++draws,radius:ui.view.camera.radius,erase:mode==='erase'})
  ui.around(i,drag.ink.radius,j=>{
   paintMask(c,ui.map.w,i,j,drag.ink,()=>{
    if(!drag.started){ui.remember();drag.started=true}
   })
  })
 }
 function describe(){
  $('storePatch').disabled=$('pastePatch').disabled=!patch
  $('flipPatch').disabled=$('rotatePatch').disabled=!patch
  $('selectPatch').classList.toggle('active',!pasting)
  $('pastePatch').classList.toggle('active',pasting)
  $('patchHint').textContent=(pasting?'Kliknij środek docelowego miejsca.':first>=0?'Wskaż przeciwległy narożnik.':selection.length?'Skopiowano. Wybierz Wklej lub wskaż nowy narożnik.':'Wskaż pierwszy narożnik.')+
   (patch?'\n'+patch.cells.length+' pól · '+turn*60+'°'+(mirror?' · odbicie':''):'')
  ui.redraw()
 }
 function startPaste(){
  first=-1;selection=[];turn=0;mirror=false;pasting=true;describe()
 }
 $('selectPatch').onclick=()=>{first=-1;selection=[];pasting=false;describe()}
 $('pastePatch').onclick=()=>{pasting=true;first=-1;describe()}
 $('rotatePatch').onclick=()=>{turn=(turn+1)%6;pasting=true;describe()}
 $('flipPatch').onclick=()=>{mirror=!mirror;pasting=true;describe()}
 function targets(i){return patchTargets(ui.map,patch,i,turn,mirror)}
 function preview(i){
  if(page!=='patch')return null
  let cells=selection
  if(pasting&&i>=0)cells=targets(i)
  else if(first>=0)cells=i>=0?rectangle(ui.map,first,i):[first]
  if(!cells.length)return null
  const pixels=new Uint8Array(ui.map.w*ui.map.h*4)
  const color=cells.includes(-1)?[235,76,45,165]:pasting?[250,191,65,123]:[60,205,186,128]
  for(const j of cells)if(j>=0)pixels.set(color,j*4)
  return pixels
 }
 function edit(i,drag){
  if(page==='masks'){brush(i,drag);return}
  drag.mode='picked'
  if(!pasting){
   if(first<0){first=i;selection=[]}
   else{
    selection=rectangle(ui.map,first,i)
    patch=capturePatch(ui.map,selection)
    first=-1;turn=0;mirror=false
   }
   describe();return
  }
  try{
   const m=ui.map,indices=targets(i)
   const result=pastePatch(m,patch,indices,{turn,mirror,relief:$('reliefCopy').checked,environment:$('environment').checked,
    masks:$('masksCopy').checked,material:$('material').checked})
   if(result.objects||result.level||result.ground){
    const occ=occupied(m)
    const reserved=new Set([...m.resources.map(r=>r.index),...occ.owners.keys()])
    if(indices.some(j=>reserved.has(j)))throw Error('Fragment nachodzi na jednostkę lub złoże.')
   }
   ui.remember();Object.assign(m,result);ui.refresh()
   ui.notice('Wklejono fragment. Ctrl+Z cofa operację.')
  }catch(e){ui.notice(e.message)}
 }
 async function library(){
  const list=$('libraryPatch')
  const rows=await ui.api('patches')
  list.replaceChildren(...rows.map(([id,name,t])=>new Option(name+' · '+new Date(t*1000).toLocaleString('pl-PL'),id)))
  $('readPatch').disabled=!rows.length
 }
 function failure(e){ui.notice('Biblioteka · '+e.message)}
 $('storePatch').onclick=async()=>{
  const name=$('patchName').value.trim()
  if(!name)return ui.notice('Nadaj nazwę fragmentowi.')
  try{await saveLocal('patches',{name,...patch});await library();ui.notice('Zapisano fragment · '+name)}
  catch(e){failure(e)}
 }
 $('readPatch').onclick=async()=>{
  try{
   patch=await ui.api('patches',$('libraryPatch').value)
   startPaste()
  }catch(e){failure(e)}
 }
 function open(){
  for(const b of $('artNav').children){
   b.classList.toggle('active',b.value===page)
   $(b.value+'Page').hidden=b.value!==page
  }
  $('objects').disabled=$('animate').disabled=page==='patch'
  if(page==='patch')library().catch(failure)
  ui.select(page);update();describe()
 }
 for(const b of $('artNav').children)b.onclick=()=>{page=b.value;open()}
 function reset(){first=-1;selection=[];pasting=false;index=0}
 return {reset,open,update,edit,preview}
}
