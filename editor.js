import {configure,definition,prop,footprint,offsets,occupied,conflict} from './entities.js'
import {initArt} from './art.js'
import {workshop,saveLocal} from './workshop.js'
import {planner} from './planner.js'
import {starts,resourceName,isDepot,depositCells} from './planning.js'
import {scene} from './scene.js'
import {mountains,channel,carve,runoff,filter,maskFor,graded,dress,heightPixels,readHeights} from './landscape.js'
import {palette,texture} from './materials.js'
import {groundAt,blocked,coords,reasons,inspect,route,analyze} from './terrain.js'
const $=id=>document.getElementById(id)
const canvas=$('view'), menus=['tools','props','textures','movement','areaTools','brushes','unitTools']
const sizes=[48,64,80,96,120,160]
let data,tool='paint',layer=0,dirty=false,drag,space=false,timer,frame
const undo=[],redo=[]
function message(title,text){
 $('headline').textContent=title
 $('message').textContent=text
 $('result').showModal()
}
function notice(text){
 $('notice').textContent=text
 $('notice').hidden=false
 clearTimeout(timer)
 timer=setTimeout(()=>$('notice').hidden=true,3200)
}
let library,occ,selected=null
async function api(path,key){
 const response=await fetch('/'+path+(key?'?key='+encodeURIComponent(key):''),{headers:{'X-Studio':location.hash.slice(1)}})
 if(!response.ok)throw Error(await response.text())
 return path==='ground'?createImageBitmap(await response.blob()):response.json()
}
function listMissions(){
 const search=$('filter').value.toLowerCase(),list=$('missions')
 list.replaceChildren()
 for(const key of library.missions)if(key.toLowerCase().includes(search))list.add(new Option(key,key))
 list.selectedIndex=0
 $('loadMission').disabled=!list.length
 $('importState').textContent='Znaleziono misji · '+list.length
}
$('import').onclick=()=>{
 $('filter').value='';listMissions();$('imports').showModal();$('filter').focus()
}
$('cancelImport').onclick=()=>$('imports').close()
$('filter').oninput=listMissions
$('missions').ondblclick=()=>$('loadMission').click()
$('loadMission').onclick=async()=>{
 if((dirty||hasDraft())&&!confirm('Otworzyć misję i porzucić niezapisane zmiany?'))return
 const key=$('missions').value
 $('loadMission').disabled=$('cancelImport').disabled=$('filter').disabled=true
 $('importState').textContent='Wczytuję teren, obiekty i podkład…'
 try{
  await load(await api('import',key),true)
  $('imports').close()
  notice('Wczytano '+key+'. Eksport utworzy kopię.')
 }catch(err){$('importState').textContent=err.message}
 finally{$('loadMission').disabled=$('cancelImport').disabled=$('filter').disabled=false}
}
$('imports').oncancel=e=>{if($('cancelImport').disabled)e.preventDefault()}
async function backdrop(p){
 if(p.background)return decodeBackground(p.background)
 if(!p.applyNative||!p.native?.gbi)return null
 const img=await api('ground',p.source)
 if(Math.max(img.width,img.height)>view.maxSize){img.close();throw Error('Rozmiar GBI przekracza możliwości karty graficznej.')}
 return img
}
function areas(){
 $('area').replaceChildren()
 $('destination').replaceChildren(new Option('Tylko wykryte wyjścia',-1))
 $('extent').replaceChildren(new Option('Cała mapa',0))
 data.names.forEach((name,i)=>{
  $('area').add(new Option((i+1)+' · '+name,i))
  $('destination').add(new Option(name,i))
  $('extent').add(new Option(name,i+1))
 })
 $('level').max=maxLevel()
 $('source').hidden=!data.source
 $('source').textContent=data.source?data.source+' · '+(data.native.gbi||'Brak lokalnego GBI. Zachowam odwołanie')+
   (data.native.unknown?' · wpisy poza siatką lub bez definicji '+data.native.unknown:'')+
   (data.native.bin2?' · źródłem jest map.txt':''):''
}
const maxLevel=()=>data.native?127:24
const zonePage=(n=zone())=>n<30?data.zones:data.pages[Math.floor(n/30)-1]
let view
try{view=scene(canvas)}catch(e){message('Błąd grafiki',e.message);throw e}
const camera=view.camera
const plan=planner({
 get map(){return data},get occ(){return occ},get library(){return library},
 select,focus,notice,remember,refresh,redraw(){updateLayer();draw()},
 scene(){changeLayer('scene')},route(a,b){start=a;end=b;changeLayer('move')}
})
const art=workshop({
 get map(){return data},view,swatches:()=>swatches,api,select,around,notice,remember,refresh,draw,
 redraw(){updateLayer();draw()}
})
const hasDraft=()=>points.length||plan.points.length
function draw(){
 view.draw()
 $('zoom').textContent=Math.round(camera.scale)+' px / heks'
}
function refresh(){
 if(tab==='art')art.update()
 if(tab==='lab')renderHeight()
 view.update(data)
 occ=occupied(data)
 info=inspect(data,$('profile').value,occ)
 listUnits();plan.sync()
 data.names.forEach((s,i)=>{$('area').options[i].textContent=(i+1)+' · '+s;$('destination').options[i+1].textContent=s})
 $('areaName').value=data.names[zone()]
 updateLayer()
 draw()
 const mini=$('mini'), c=mini.getContext('2d')
 mini.width=data.w;mini.height=data.h
 mini.style.width=Math.min(168,138*data.w/data.h)+'px'
 for(let i=0;i<data.level.length;i++){
  const x=i%data.w,y=i/data.w|0
  c.fillStyle=data.objects[i]?'#293e25':palette[data.ground[i]-1][1]
  c.fillRect(x,y,1,1)
  c.fillStyle='rgba(255,255,255,'+data.level[i]*.013+')'
  c.fillRect(x,y,1,1)
 }
 function mark(i,color){
  if(i<0)return
  c.fillStyle=color
  c.fillRect(i%data.w-1,(i/data.w|0)-1,3,3)
 }
 for(const u of data.units)if(isDepot(u))mark(u.index,'#33a3e0')
 for(const r of data.resources)mark(r.index,r.type===1?'#ffa72b':'#d668fc')
 for(const s of starts(data))mark(s.index,'#52ff85')
 $('undo').disabled=!undo.length
 $('redo').disabled=!redo.length
}
function select(key){
 tool=key
 for(const menu of menus) for(const b of $(menu).children)
  b.classList.toggle('active',menu==='textures'?+b.value===layer:b.value===tool)
 $('flatPanel').hidden=tool!=='flat'
 $('ruleBrush').classList.toggle('active',tool==='rule')
 $('selected').textContent=palette[layer][0]
 $('env').classList.toggle('active',tool==='env')
 $('relocate').classList.toggle('active',tool==='relocate')
 $('radius').disabled=tool==='river'||tool==='sample'||tool==='route'||tool==='patch'||tab==='unit'||tab==='plan'
 camera.radius=$('radius').disabled?0:+$('radius').value
 $('rad').textContent=$('radius').disabled?'punkt':camera.radius
 $('val').textContent=$('level').value
}
function button(menu,key,text,action){
 const b=document.createElement('button')
 b.value=key;b.innerHTML=text;b.onclick=action
 $(menu).append(b)
 return b
}
for(const [id,title] of Object.entries({paint:'✎ Maluj',raise:'↑ Podnieś',lower:'↓ Obniż',smooth:'≈ Wygładź',flat:'━ Wyrównaj',sample:'⊙ Pipeta',
 obj1:'♠ Sosna',obj2:'⬟ Głaz',obj3:'♣ Wierzba',erase:'× Usuń'}))
 button(id.startsWith('obj')||id==='erase'?'props':'tools',id,'<b>'+title[0]+'</b>'+title.slice(1),()=>select(id))
let info,path,start=-1,end=-1,tab='edit'
const typeColors=['#958359','#457153','#ee5555','#812656','#318fc6','#a32f26','#939699','#8a9235','#edf7ff','#f0b467','#d8cc91']
const rgb=hex=>hex.slice(1).match(/../g).map(s=>parseInt(s,16))
const tinted=typeColors.map(rgb)
const movementColors=[[52,158,96],[109,38,49],[236,54,49],[198,58,50],[239,154,46],[212,135,35],[241,181,64],[154,53,61],[160,71,51],[218,92,32]]
const views={F1:'height',F2:'ground',F3:'art',F5:'unit',F6:'move',F7:'water',F8:'plan'}
const zone=()=>+$('area').value
const envValue=()=>+$('envSet').value*256+(+$('envVar').value)
const selection=()=>data.units.find(u=>u.id===selected)
const title=u=>definition(u)?.name||u.kind+' '+u.type
function focus(i){
 if(i<0)return
 camera.x=i%data.w+(i/data.w|0)%2*.5
 camera.y=(i/data.w|0)*.866
 camera.scale=Math.max(camera.scale,22)
 camera.hover=i
 updateLayer();draw()
}
function setupLibrary(){
 for(const [id,p] of Object.entries(library.props))if(id!=='1')$('envSet').add(new Option(id+' · '+p.name,id))
 $('envSet').value='9'
 $('envSet').onchange=()=>{
  const item=library.props[$('envSet').value]
  $('envVar').replaceChildren()
  for(let n=1;n<=Math.min(item.count,255);n++)$('envVar').add(new Option('Wariant '+n,n))
  envInfo()
 }
 function envInfo(){
  const p=prop(envValue())
  $('envInfo').textContent=(p.block?'Blokuje ruch':'Dekoracja')+' · pól obrysu '+p.shape.length
 }
 $('envSet').onchange()
 $('envVar').onchange=envInfo
 $('env').onclick=()=>select('env')
 for(let n=0;n<6;n++)$('direction').add(new Option(n+' · '+(n*60)+'°',n))
 for(const [id,label] of [['place','Ustaw'],['pickUnit','Wybierz']])
  button('unitTools',id,label,()=>{select(id);updateLayer();draw()})
 function labWings(){
  const item=$('kind').value==='BUILDING'&&library.buildings[$('unitType').value]
  $('labWings').hidden=!item?.slots
  if(!item?.slots)return
  $('secondWing').hidden=item.slots===1
  const wings=Object.entries(library.buildings).filter(([,b])=>b.wing&&b.kind!==9&&b.nation===item.nation)
  for(const [i,id] of ['wing1','wing2'].entries()){
   $(id).replaceChildren(...wings.map(([n,b])=>new Option(b.wing,n)))
   if(wings.length>i)$(id).selectedIndex=i
  }
 }
 function types(){
  const kind=$('kind').value,nation=+$('nation').value
  const items=kind==='BUILDING'?library.buildings:kind==='VEHICLE'?library.vehicles:library.people
  $('unitType').replaceChildren()
  for(const [id,item] of Object.entries(items)){
   if(kind!=='HUMAN'&&(item.nation!==nation||!(item.available||item.standalone)))continue
   $('unitType').add(new Option(id+' · '+(item.name||item),id))
  }
  labWings()
 }
 types()
 $('kind').onchange=$('nation').onchange=()=>{types();select('place');updateLayer();draw()}
 $('unitType').onchange=()=>{labWings();select('place');updateLayer();draw()}
 $('direction').onchange=()=>{select('place');updateLayer();draw()}
}
function candidate(index){
 const id=data.units.reduce((id,u)=>Math.max(id,u.id+1),1)
 const kind=$('kind').value,type=+$('unitType').value
 const slots=kind==='BUILDING'&&library.buildings[type]?.slots
 const lab=slots?{wings:['wing1','wing2'].slice(0,slots).map(key=>+$(key).value)}:{}
 return {id,index,kind,type,...lab,ident:$('ident').value.trim()||'MSUnit'+id,dir:+$('direction').value,
  nation:kind==='HUMAN'&&type===12?0:+$('nation').value,side:+$('side').value,hp:1000}
}
function listUnits(){
 const u=selection(),list=$('unitList')
 list.replaceChildren(new Option('Wybierz z listy…',''))
 for(const item of data.units)list.add(new Option('#'+item.id+' '+(item.ident||title(item))+(item.index<0?' · poza mapą':''),item.id))
 list.value=u?u.id:''
 $('unitCount').textContent=data.units.length
 $('unitActions').hidden=!u||u.index<0
 $('selectedUnit').textContent=u?title(u)+' · strona '+u.side+' · kierunek '+u.dir+
  (u.index<0?' · poza mapą': ' · '+coords(data.w,u.index).join(', '))+(u.original?' · ID chronione':''):''
 if(u){
  $('hp').value=u.hp
  $('deleteUnit').disabled=!!u.original
 }
 if(!u&&tool==='relocate')select('pickUnit')
}
function unitLayer(pixels){
 const put=(i,c)=>{if(i>=0)pixels.set(c,i*4)}
 for(let n=0;n<occ.props.length;n++)if(occ.props[n])put(n,[162,81,48,184])
 for(const i of data.resources)put(i.index,[200,120,255,255])
 for(const {unit,cells,doors} of occ.areas){
  const color=occ.collisions.has(unit.id)?[234,70,53,225]:unit.id===selected?[255,192,60,225]:[45,174,225,222]
  for(const j of cells)put(j,color)
  for(const j of doors)put(j,occ.props[j]||occ.owners.has(j)||blocked(groundAt(data,j))?[255,33,65,255]:[70,255,137,255])
 }
 const i=camera.hover
 let label='Kliknij obrys lub wybierz jednostkę z listy.'
 if(tool==='place'||tool==='relocate'){
  const u=tool==='place'?candidate(i):{...selection(),index:i}
  const {cells,doors}=footprint(data,u)
  label=title(u)+' · pól '+cells.length+' · wejść '+doors.length
  if(i>=0){
   const issue=conflict(data,u,occ)
   for(const j of cells)put(j,issue?[255,42,38,235]:[255,205,83,225])
   for(const j of doors)put(j,[62,255,127,245])
   if(issue)label+='\n'+issue
  }
 }else if(occ.owners.has(i))label=title(occ.owners.get(i))+' · #'+occ.owners.get(i).id
 $('unitInfo').textContent=label
}
function editUnit(i){
 if(tool==='pickUnit'){
  selected=occ.owners.get(i)?.id??null
  listUnits();updateLayer();return
 }
 const moving=tool==='relocate',u=moving?{...selection(),index:i}:candidate(i)
 if(!moving){
  if(!$('side').value||!$('side').checkValidity()){notice('Wybierz stronę 0–8.');return}
  if(!/^[a-zA-Z][a-zA-Z0-9_]{0,30}$/.test(u.ident)||[...data.names,...data.units.map(x=>x.ident)].some(n=>n.toLowerCase()===u.ident.toLowerCase())){
   notice('Wpisz unikalny identyfikator od litery, do 31 znaków.');return
  }
 }
 const issue=conflict(data,u,occ)
 if(issue){notice(issue);return}
 remember()
 if(moving){selection().index=i;select('pickUnit')}
 else{data.units.push(u);$('ident').value=''}
 selected=u.id;refresh()
}
$('unitList').onchange=()=>{
 selected=$('unitList').value?+$('unitList').value:null
 select('pickUnit');listUnits();updateLayer();draw()
 if(selection())focus(selection().index)
}
$('focusUnit').onclick=()=>focus(selection().index)
$('relocate').onclick=()=>{select('relocate');updateLayer();draw()}
$('deleteUnit').onclick=()=>{
 if(!selection()||selection().original)return
 remember();data.units=data.units.filter(u=>u.id!==selected);selected=null;refresh()
}
$('rotateUnit').onclick=()=>{
 const u=selection(),dir=(u.dir+1)%6
 const issue=conflict(data,{...u,dir},occ)
 if(issue){notice(issue);return}
 remember();u.dir=dir;refresh()
}
$('hp').onchange=()=>{
 const input=$('hp')
 if(!input.value||!input.checkValidity()){input.value=selection().hp;return}
 remember();selection().hp=+input.value;refresh()
}
function movementLayer(pixels){
 const a=analyze(data,info,start,occ,+$('destination').value)
 const hint={foot:'Pieszo. Woda i bagna wymagają sprawdzenia.',ape:'Większa tolerancja stoków.',wheel:'Szerokość 3 heksów. Omija wodę i bagna.',track:'Szerokość 3 heksów. Uwzględnia płytką wodę jako ryzyko.',hover:'Szerokość 3 heksów. Dopuszcza głęboką wodę.'}
 $('profileHint').textContent='Szacunek. '+hint[$('profile').value]+' Wskaż A i B.'
 if($('coverage').checked){
  for(let i=0;i<info.length;i++)if(a.labels[i]&&a.labels[i]!==a.source)pixels.set([120,67,182,193],i*4)
  for(const i of a.narrow)pixels.set([251,119,178,220],i*4)
 }
 for(const i of a.goal)pixels.set([80,224,210,187],i*4)
 for(const r of data.resources)pixels.set([255,218,87,255],r.index*4)
 for(const i of a.trouble)pixels.set([255,44,58,255],i*4)
 $('analysis').textContent='Zasięg '+a.reachable+' / '+a.passable+' · obszary '+a.regions+
  ' · wąskie pola '+a.narrow.length+' · strome '+a.steep+' · punkty SPECS '+data.resources.length+
  (a.goal.length?' · dostępne pola celu '+a.goal.filter(i=>a.source&&a.labels[i]===a.source).length+'/'+a.goal.length:'')
 const list=$('problems')
 list.replaceChildren(new Option('Problemy · '+a.issues.length+'   /   wąskie pola · '+a.narrow.length,''))
 const add=(i,label)=>list.add(new Option(i<0?label:coords(data.w,i).join(', ')+' · '+label,i))
 for(const {i,label} of a.issues)add(i,label)
 for(const i of a.narrow.slice(0,100))add(i,'Wąskie przejście')
 list.disabled=list.length===1
}
$('profile').onchange=()=>{info=inspect(data,$('profile').value,occ);updateLayer();draw()}
$('destination').onchange=$('coverage').onchange=()=>{updateLayer();draw()}
$('problems').onchange=()=>{if($('problems').value)focus(+$('problems').value)}
function showPanel(id){
 tab=id
 const side=document.querySelector('aside')
 side.classList.toggle('art',id==='art')
 side.classList.toggle('lab',id==='lab')
 side.classList.toggle('planning',id==='plan')
 side.scrollTop=0
 if(id==='lab')$('lightControl').append($('shadeControl'))
 else $('editPanel').append($('shadeControl'))
 for(const name of ['edit','move','area','lab','unit','plan','art']){
  $(name+'Panel').hidden=name!==id
  $(name+'Tab').classList.toggle('active',name===id)
 }
}
function changeLayer(id){
 $('layer').value=id
 if(id==='art'){showPanel('art');art.open()}
 else if(id==='plan'){showPanel('plan');plan.open()}
 else if(id==='unit'){showPanel('unit');select('pickUnit')}
 else if(id==='move'){showPanel('move');select('route')}
 else if(id==='area'){showPanel('area');select('zoneAdd')}
 else{
  const prev=tab;showPanel('edit')
  if(prev!=='edit')select('paint')
 }
 $('objects').disabled=$('animate').disabled=id!=='scene'&&!(id==='art'&&tool==='masks')
 updateLayer();draw()
}
function updateLayer(){
 const mode=$('layer').value
 const number=zone(), bit=1<<(number%30)
 $('areaName').readOnly=number<(data.native?.areas||0)
 const endpoint=i=>i<0?'—':coords(data.w,i).join(', ')
 path=route(data,info,start,end)
 const result=start<0?'Wskaż początek trasy.':end<0?'Wskaż cel trasy.':
  !path?'Brak przejścia w podglądzie.':
  (path.caution?'Trasa wymaga sprawdzenia w grze':'Znaleziono trasę po zwykłym terenie')+' · '+(path.path.length-1)+' kroków'
 $('report').textContent='A  '+endpoint(start)+'   →   B  '+endpoint(end)+'\n'+result
 $('areaInfo').textContent='Zaznaczone heksy · '+zonePage().filter(n=>n&bit).length
 if(tab==='lab'&&tool==='river'){riverPreview();return}
 if(mode==='art'){view.layer(art.preview(camera.hover));return}
 if(mode==='scene'){view.layer(null);return}
 const pixels=new Uint8Array(info.length*4)
 if(mode==='plan'){plan.paint(pixels,camera.hover);view.layer(pixels);return}
 if(mode==='unit'){unitLayer(pixels);view.layer(pixels);return}
 for(let i=0;i<info.length;i++){
  const g=groundAt(data,i),z=data.level[i],mask=zonePage()[i]
  let color,alpha=195
  switch(mode){
   case 'height':color=[35+z*9,88+z*6,110+z*3].map(n=>Math.min(n,255));break
   case 'ground':color=tinted[g-1];break
   case 'move':color=movementColors[info[i]];alpha=info[i]?209:96;break
   case 'area':color=mask&bit?[255,185,54]:[80,171,252];alpha=mask||data.zones[i]||data.pages.some(a=>a[i])?196:0;break
   case 'water':color=data.flow[i]>360?[233,249,255]:data.water[i]&&g===10?[253,181,60]:g===4?[33,64,170]:g===5?[24,188,234]:g===8?[158,172,46]:[22,25,26];alpha=data.water[i]||[4,5,8].includes(g)?218:138;break
  }
  pixels.set(color,i*4);pixels[i*4+3]=alpha
 }
 if(mode==='move'){
  movementLayer(pixels)
  if(path)for(const i of path.path)pixels.set(info[i]?[255,222,102,255]:[105,244,251,255],i*4)
  if(start>=0)pixels.set([255,255,255,255],start*4)
  if(end>=0)pixels.set([242,117,252,255],end*4)
 }
 view.layer(pixels)
}
for(const [id,title] of Object.entries({route:'Test A → B',cut:'Przecinka',zoneAdd:'Zaznacz',zoneErase:'Wymaż'})){
 button(id.startsWith('zone')?'areaTools':'movement',id,title,()=>select(id))
}
$('artTab').onclick=()=>changeLayer(tab==='art'?'scene':'art')
$('quality').onchange=()=>{camera.quality=$('quality').value;draw()}
$('planTab').onclick=()=>changeLayer(tab==='plan'?'scene':'plan')
$('unitTab').onclick=()=>changeLayer('unit')
palette.forEach(([title],i)=>$('rule').add(new Option((i+1)+' · '+title,i+1)))
$('layer').onchange=e=>changeLayer(e.target.value)
$('editTab').onclick=()=>changeLayer('scene')
$('moveTab').onclick=()=>changeLayer('move')
$('areaTab').onclick=()=>changeLayer('area')
$('rule').onchange=$('ruleBrush').onclick=()=>select('rule')
$('objects').onclick=()=>{
 $('objects').classList.toggle('active',camera.objects=!camera.objects)
 draw()
}
let points=[],marker='bend',riverCells
function riverOptions(){
 return {width:+$('widthRiver').value,bank:+$('bank').value,depth:+$('depth').value,
  drop:+$('drop').value,outlet:+$('outlet').value,roads:$('roads').checked}
}
function setMarker(kind){
 marker=kind
 for(const b of $('markers').children)b.classList.toggle('active',b.value===kind)
}
function riverPreview(){
 const settings=riverOptions()
 riverCells=channel(data,points,settings)
 $('riverCount').textContent=points.length+' / 64'
 $('popPoint').disabled=$('clearPoints').disabled=!points.length
 const pixels=new Uint8Array(data.w*data.h*4)
 const reserved=new Set([...starts(data).map(p=>p.index),...data.resources.flatMap(r=>depositCells(data,r.index))])
 let removed=0,conflict=false
 for(const [i,c] of riverCells){
  if(!c.type)continue
  const blocked=occ.owners.has(i)||reserved.has(i)
  if(blocked)conflict=true
  if(data.objects[i]&&c.type!==11)removed++
  pixels.set(blocked?[255,44,55,248]:c.type===10?[253,181,60,220]:c.type===11?[218,189,141,130]:
   c.flow>360?[233,249,255,242]:c.type===4?[24,96,162,210]:[18,190,218,191],4*i)
 }
 for(const p of points)pixels.set(p.kind==='ford'?[255,208,74,255]:p.kind==='fall'?[255,255,255,255]:[105,255,198,255],4*p.i)
 const error=points.length<2?'Dodaj co najmniej dwa punkty.':
  settings.outlet<settings.depth?'Poziom ujścia musi pomieścić głębokość koryta.':
  settings.outlet+settings.drop>maxLevel()?'Zmniejsz spadek lub poziom ujścia.':
  points.some(p=>p.kind==='fall')&&!settings.drop?'Wodospad wymaga spadku.':
  points.at(-1).kind==='fall'?'Za wodospadem dodaj punkt ujścia.':
  conflict?'Koryto przecina jednostkę, budynek, start lub złoże. Przesuń trasę.':''
 $('riverInfo').textContent=error||'Usuwane obiekty otoczenia · '+removed+'. Zmianę cofniesz przez Ctrl+Z.'
 $('carve').disabled=!!error
 view.layer(points.length?pixels:null)
}
function redrawRiver(){updateLayer();draw()}
function addPoint(i){
 if(points.length>=64||points.at(-1)?.i===i)return
 if(!points.length&&marker==='fall'){notice('Zacznij od punktu źródła.');return}
 points.push({i,kind:marker})
 setMarker('bend');redrawRiver()
}
for(const b of $('markers').children)b.onclick=()=>setMarker(b.value)
$('popPoint').onclick=()=>{points.pop();redrawRiver()}
$('clearPoints').onclick=()=>{points=[];setMarker('bend');redrawRiver()}
$('roads').onchange=redrawRiver
$('carve').onclick=()=>{
 if(!riverCells.size||$('carve').disabled)return
 if(!carve(data,riverCells,remember)){
  notice('Za wysoko względem ujścia. Poszerz brzegi, podnieś lustro lub obniż teren.');return
 }
 points=[];refresh()
 notice('Koryto zapisane. Sprawdź bród w F6.')
}
$('runoff').onclick=()=>processHeights(runoff(data,+$('rain').value,scope()))
$('hd').onchange=()=>{remember();data.hd=$('hd').checked;refresh()}
const look={shadows:72,ao:56,mixing:60,moisture:42,weathering:0,haze:0,bounce:0}
const heights=$('heights'),labKey=[...Object.keys(look),'rock','rain','widthRiver','depth','bank','outlet','drop','power','hardness','peak','scale','snow','azimuth','altitude']
let labBrush='lift'
function renderHeight(){
 const {w,h,level}=data
 heights.width=w;heights.height=h
 const scale=Math.min(272/w,195/h)
 heights.style.width=w*scale+'px';heights.style.height=h*scale+'px'
 heights.getContext('2d').putImageData(new ImageData(heightPixels(level,maxLevel()),w,h),0,0)
 $('heightInfo').textContent=Math.min(...level)+' – '+Math.max(...level)+' / '+maxLevel()
 for(const opt of $('extent').options){
  if(+opt.value)opt.textContent=data.names[opt.index-1]
 }
}
function updateSliders(){
 for(const id of labKey){
  const suffix=id==='hardness'||id in look?'%':['azimuth','altitude'].includes(id)?'°':''
  $(id+'Val').textContent=id==='snow'&&+$('snow').value===25?'wył.':$(id).value+suffix
 }
}
function syncLight(){
 for(const id in look)$(id).value=data[id]
 $('hd').disabled=!!data.source
 $('hd').checked=!!data.hd
 $('light').value=data.light
 $('lightVal').textContent=data.light+'%'
 camera.strength=data.light/100
 $('azimuth').value=data.azimuth;$('altitude').value=data.altitude
 updateSliders()
}
for(const id of labKey)$(id).oninput=()=>{updateSliders();if(tool==='river')redrawRiver()}
function syncBackdrop(){
 $('opacity').value=data.opacity
 $('alignment').value=data.alignment
 $('opacityVal').textContent=data.opacity+'%'
 const active=data.background||data.applyNative
 $('opacity').disabled=$('removeBackground').disabled=!active
 camera.opacity=active?data.opacity/100:0
 camera.projected=data.alignment==='ow'
 camera.nativeImage=data.applyNative
 $('renderSize').textContent=Math.ceil((28*data.w+112)/56)*56+' × '+Math.ceil((18*data.h+192)/48)*48
 $('imageState').textContent=active?
   (camera.projected?'Podkład ma ramkę eksportu OW. Użyj wymiarów pokazanych wyżej.':'Obraz jest rozciągnięty na powierzchni terenu.'):'Brak podkładu. Wyświetlane są materiały 3D.'
}
async function decodeBackground(url){
 if(!url)return null
 if(typeof url!=='string'||url.length>80000000||!url.startsWith('data:image/png;base64,'))throw Error('Niepoprawny podkład.')
 const img=new Image()
 img.src=url
 await img.decode()
 if(img.width*img.height>16000000||Math.max(img.width,img.height)>view.maxSize)throw Error('Podkład przekracza limit rozdzielczości.')
 return img
}
$('relief').oninput=()=>{
 camera.heightScale=+$('relief').value
 $('reliefVal').textContent=camera.heightScale+'×'
 draw()
}
$('readBackground').onclick=()=>$('backgroundFile').click()
$('backgroundFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 const target=data
 try{
  const bitmap=await createImageBitmap(file)
  const {width,height}=bitmap
  if(width*height>16000000||Math.max(width,height)>view.maxSize){
   bitmap.close()
   throw Error('Maksymalnie 16 mln pikseli i '+view.maxSize+' px na bok.')
  }
  const tmp=document.createElement('canvas')
  tmp.width=width;tmp.height=height
  tmp.getContext('2d').drawImage(bitmap,0,0);bitmap.close()
  const url=tmp.toDataURL()
  if(url.length>80000000||!url.startsWith('data:image/png;'))throw Error('Obraz jest za duży. Zmniejsz rozdzielczość.')
  if(data!==target)return
  remember()
  data.background=url;data.applyNative=false;data.replaceGround=true
  data.alignment=(width===28*data.w+112&&height===18*data.h+192)?'ow':'top'
  data.opacity=100
  view.background(tmp);syncBackdrop();refresh()
 }catch(err){message('Błąd podkładu',err.message)}
}
$('removeBackground').onclick=()=>{
 remember();data.background=null;data.applyNative=false;data.replaceGround=true
 view.background(null);syncBackdrop();refresh()
}
$('alignment').onchange=()=>{
 remember();data.alignment=$('alignment').value;syncBackdrop();refresh()
}
for(const id of ['light','azimuth','altitude','opacity',...Object.keys(look)]){
 // Commit one undo step per slider gesture.
 let editing=false
 $(id).oninput=()=>{
  if(!editing){remember();editing=true}
  data[id]=+$(id).value
  if(id==='opacity')syncBackdrop()
  else syncLight()
  if(id==='azimuth'||id==='altitude'||id in look)view.lighting(data)
  $('undo').disabled=false;$('redo').disabled=true
  draw()
 }
 $(id).onchange=$(id).onblur=()=>{editing=false}
}
for(const [id,title] of Object.entries({lift:'Podnieś',dig:'Obniż',soften:'Wygładź',plateau:'Spłaszcz'}))
 button('brushes',id,title,()=>{labBrush=id;select(id)})

$('labTab').onclick=()=>{
 if(tab==='lab'){changeLayer('scene');return}
 $('layer').value='scene';$('objects').disabled=$('animate').disabled=false
 showPanel('lab')
 select($('riverPage').hidden?labBrush:'river')
 renderHeight();updateLayer();draw()
}
for(const b of $('labNav').children)b.onclick=()=>{
 for(const option of $('labNav').children){
  option.classList.toggle('active',option===b)
  $(option.value+'Page').hidden=option!==b
 }
 $('bounds').hidden=['light','backdrop','river'].includes(b.value)
 select(b.value==='river'?'river':labBrush)
 updateLayer();draw()
}
function scope(){
 const j=+$('extent').value-1
 return maskFor({...data,zones:zonePage(j)},$('protect').checked,j<0?0:1<<(j%30))
}
function processHeights(values){
 const mask=scope()
 if(!mask.includes(true)){notice('W tym zakresie nie ma pól do edycji.');return}
 const next=graded(data,values,mask)
 if(next.every((z,i)=>z===data.level[i])){notice('Wysokości pozostały bez zmian.');return}
 remember()
 data.level=next
 refresh()
}
$('makeRelief').onclick=()=>{
 if(!$('seed').reportValidity())return
 processHeights(mountains(data,+$('seed').value,+$('scale').value,+$('peak').value,$('shape').value))
}
$('randomize').onclick=()=>{$('seed').value=Math.floor(Math.random()*1000000)}
for(const option of $('filters').children)option.onclick=()=>processHeights(filter(data,option.value))
$('dress').onclick=()=>{
 const mask=scope()
 if(!mask.includes(true)){notice('W tym zakresie nie ma pól do edycji.');return}
 remember();dress(data,mask,+$('snow').value,+$('rock').value);refresh()
 notice('Dopasowano wygląd podłoża. Typy terenu w grze pozostały bez zmian.')
}
$('readHeight').onclick=()=>$('heightFile').click()
$('heightFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 const target=data
 try{
  const bitmap=await createImageBitmap(file)
  const tmp=document.createElement('canvas')
  tmp.width=target.w;tmp.height=target.h
  const ctx=tmp.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(bitmap,0,0,target.w,target.h);bitmap.close()
  if(target===data)processHeights(readHeights(ctx.getImageData(0,0,target.w,target.h).data,maxLevel()))
 }catch(err){message('Błąd importu',err.message)}
}
$('saveHeight').onclick=()=>heights.toBlob(blob=>download(blob,'-wysokosc.png'))
$('saveGround').onclick=async()=>{
 try{download(await view.capture(),'-podloze.png')}
 catch(err){message('Błąd renderowania',err.message)}
}
function sculpt(i){
 const {level,w}=data
 if(!drag.weights){
  drag.weights=new Float32Array(level.length)
  drag.mask=scope()
  drag.target=level[i]
  drag.source=level.slice()
 }
 const source=drag.source
 const [cx,cy]=coords(w,i),r=camera.radius,hard=+$('hardness').value/100
 const power=+$('power').value
 around(i,r,n=>{
  if(!drag.mask[n])return
  const [x,y]=coords(w,n)
  const d=Math.hypot(x-cx-(y-cy)/2,(y-cy)*.866)/(r+.75)
  const t=hard===1?1:Math.min(1,(1-d)/(1-hard))
  const weight=t*t*(3-2*t)
  if(weight<=drag.weights[n])return
  drag.weights[n]=weight
  let delta=power
  if(tool==='dig')delta=-power
  if(tool==='plateau')delta=drag.target-source[n]
  if(tool==='soften'){
   let sum=0,count=0
   around(n,2,j=>{sum+=source[j];count++})
   delta=(sum/count-source[n])*Math.min(1,power/4)
  }
  const value=Math.max(0,Math.min(maxLevel(),Math.round(source[n]+delta*weight)))
  if(level[n]===value)return
  if(!drag.started){remember();drag.started=true}
  level[n]=value
 })
}
function brushFrame(){
 if(drag.ink&&drag.started){view.coatings(data);art.update();draw();return}
 if(drag.weights&&drag.started)data.level=graded(data,data.level,drag.mask)
 if(drag.started)refresh()
 else draw()
}
function canvasIndex(e){
 const x=Math.floor(e.offsetX*data.w/heights.clientWidth)
 const y=Math.floor(e.offsetY*data.h/heights.clientHeight)
 return x<0||y<0||x>=data.w||y>=data.h?-1:y*data.w+x
}
heights.onpointerdown=e=>{
 if(drag||e.button!==0)return
 heights.setPointerCapture(e.pointerId)
 drag={mode:'height'}
 const i=canvasIndex(e)
 if(i>=0){sculpt(i);drag.last=i;brushFrame()}
}
heights.onpointermove=e=>{
 const i=canvasIndex(e)
 camera.hover=i
 if(drag?.mode==='height'&&i>=0){
  traceStroke(i,sculpt);drag.last=i;brushFrame()
 }else draw()
}
heights.onlostpointercapture=()=>{drag=null}
heights.onpointerleave=()=>{camera.hover=-1;draw()}
$('clearRoute').onclick=()=>{start=end=-1;select('route');updateLayer();draw()}
$('area').onchange=()=>{
 $('areaName').value=data.names[zone()]
 updateLayer();draw()
}
$('areaName').onchange=()=>{
 const value=$('areaName').value.trim()
 if(!/^[a-zA-Z][a-zA-Z0-9_]{0,23}$/.test(value)||data.names.some((name,i)=>i!==zone()&&name.toLowerCase()===value.toLowerCase())){
  $('areaName').value=data.names[zone()]
  notice('Wpisz unikalną nazwę od litery, używając A-Z, a-z, cyfr i _.')
  return
 }
 remember()
 data.names[zone()]=value;refresh()
}
const swatches=palette.map(([title],i)=>{
 const b=button('textures',i,title,()=>{layer=i;select('paint')})
 const t=texture(i)
 b.prepend(t)
 return t
})
async function applyTextures(custom){
 const images=await Promise.all(swatches.map(async (_,i)=>{
  if(!custom[i])return texture(i)
  if(typeof custom[i]!=='string'||!custom[i].startsWith('data:image/png;base64,')||custom[i].length>120000)throw Error('Niepoprawna tekstura.')
  const img=new Image()
  img.src=custom[i];await img.decode()
  if(img.width!==128||img.height!==128)throw Error('Błędny rozmiar tekstury.')
  return img
 }))
 images.forEach((img,i)=>{
  swatches[i].getContext('2d').drawImage(img,0,0)
  view.setTexture(i,swatches[i])
 })
}
async function load(p,fromServer=false){
 if(p.source&&!fromServer){
  const fresh=await api('import',p.source)
  if(fresh.stamp!==p.stamp||fresh.w!==p.w||fresh.h!==p.h||fresh.names.length!==p.names.length)
   throw Error('Misja źródłowa zmieniła się od zapisu projektu. Wczytaj ją ponownie.')
  p.native=fresh.native;p.water??=fresh.water;p.resources??=fresh.resources
 }else if(!p.source)delete p.native
 if(p.version!==1||!p.native&&(!sizes.includes(p.w)||!sizes.includes(p.h))||typeof p.name!=='string'||!Array.isArray(p.custom))throw Error('Nieznany format projektu.')
 initArt(p)
 p.resources??=[]
 if(!Array.isArray(p.resources)||p.resources.some(r=>!Number.isInteger(r.index)||r.index<0||r.index>=p.w*p.h||!Number.isInteger(r.type)))throw Error('Niepoprawne złoża.')
 p.units??=[];p.pages??=[];p.applyNative??=false;p.replaceGround??=false
 p.water??=new Array(p.w*p.h).fill(0)
 p.flow??=new Array(p.w*p.h).fill(0)
 p.hd??=false
 for(const id in look){
  p[id]??=look[id]
  if(!Number.isInteger(p[id])||p[id]<0||p[id]>100)throw Error('Niepoprawne ustawienia materiału.')
 }
 p.paint??=new Array(p.w*p.h).fill(0)
 if(!Array.isArray(p.units)||p.units.some(u=>!Number.isInteger(u.index)||u.index< -1||u.index>=p.w*p.h||
    !Number.isInteger(u.id)||!Number.isInteger(u.dir)||typeof u.ident!=='string'))throw Error('Niepoprawne jednostki.')
 p.rules??=new Array(p.w*p.h).fill(0)
 p.zones??=new Array(p.w*p.h).fill(0)
 p.names??=Array.from({length:8},(_,i)=>'Area'+(i+1))
 p.background??=null;p.opacity??=100;p.alignment??='top'
 if(!Number.isInteger(p.opacity)||p.opacity<0||p.opacity>100||!['top','ow'].includes(p.alignment))throw Error('Nieprawidłowe ustawienia podkładu.')
 p.light??=100
 p.azimuth??=320;p.altitude??=40
 if(!Number.isInteger(p.azimuth)||p.azimuth<0||p.azimuth>360||!Number.isInteger(p.altitude)||p.altitude<10||p.altitude>85)
  throw Error('Niepoprawne ustawienia słońca.')
 if(!Number.isInteger(p.light)||p.light<0||p.light>140||!Array.isArray(p.names)||!p.native&&(p.names.length!==8||
    p.names.some(name=>typeof name!=='string'||!/^[a-zA-Z][a-zA-Z0-9_]{0,23}$/.test(name))||
    new Set(p.names.map(s=>s.toLowerCase())).size!==8))throw Error('Niepoprawne ustawienia lub nazwy obszarów.')
 for(const [key,min,max] of [['ground',1,11],['level',0,p.native?127:24],['objects',0,65535],['rules',0,11],['zones',0,p.native?1073741823:255],['paint',0,1],['water',0,255],['flow',0,720]]){
  const values=p[key]
  if(!Array.isArray(values)||values.length!==p.w*p.h||values.some(z=>!Number.isInteger(z)||z<min||z>max))throw Error('Niepoprawna warstwa '+key)
 }
 if(!Array.isArray(p.pages)||p.pages.length!==Math.ceil(p.names.length/30)-1||
    p.pages.some(a=>!Array.isArray(a)||a.length!==p.w*p.h||a.some(n=>!Number.isInteger(n)||n<0||n>1073741823)))throw Error('Niepoprawne maski obszarów.')
 let image
 try{image=await backdrop(p)}
 catch(error){
  if(!p.applyNative||!p.native||!confirm(error.message+' Wczytać misję bez podglądu GBI i zachować odwołanie?'))throw error
  p.native.gbi='';p.applyNative=false;image=null
 }
 await applyTextures(p.custom)
 if(data&&pending)flushVersion()
 data=p;dirty=false;$('versions').textContent='Historia zapisu';art.reset();selected=null;areas();plan.reset();points=[];setMarker('bend');$('outlet').max=maxLevel()
 view.background(image);syncBackdrop()
 camera.heightScale=1;$('relief').value=1;$('reliefVal').textContent='1×'
 undo.length=redo.length=0
 $('name').value=p.name
 $('dimensions').textContent=p.w+' × '+p.h
 start=end=-1
 $('area').value=0;$('layer').value='scene';$('visualOnly').checked=false
 $('objects').disabled=$('animate').disabled=false
 $('extent').value=0
 syncLight()
 showPanel('edit')
 camera.hover=-1;layer=0;select('paint');$('status').textContent='Wskaż heks na mapie'
 refresh();view.fit();draw()
}
function generate(w,h,preset){
 if(preset==='canyon'){
  const p=generate(w,h,'flat')
  p.name='Kaskada3D';p.azimuth=300;p.altitude=29;p.hd=true
  const mask=p.level.map(()=>true)
  p.rules=p.level.map(()=>0);p.water=p.rules.slice();p.flow=p.rules.slice();p.paint=p.rules.slice()
  p.level=graded(p,mountains(p,172,18,19,'cliffs').map(z=>z+3),mask)
  p.level=graded(p,runoff(p,8,mask),mask)
  dress(p,mask,25,2)
  const knots=[[.48,0],[.57,.18],[.59,.34,'fall'],[.51,.49],[.42,.65,'ford'],[.40,.79],[.5,1]]
  const path=knots.map(([x,y,kind])=>({i:Math.round(y*(h-1))*w+Math.round(x*w),kind}))
  carve(p,channel(p,path,{width:7,depth:3,bank:3,outlet:4,drop:5,roads:false}))
  for(let i=0;i<w*h;i++){
   const x=i%w,y=i/w|0
   if(Math.min(x,y,w-1-x,h-1-y)<3||p.paint[i]||Math.abs(y-h*.65)<2)continue
   const cluster=Math.sin(x*.48+y*.27)+Math.cos(y*.55)+Math.sin(x*.22-y*.28)
   const chance=(Math.imul(i,2654435761)>>>0)/4294967296
   if(p.ground[i]===7&&chance<.12)p.objects[i]=2
   else if(cluster>1.3&&chance<.52)p.objects[i]=p.level[i]<8?3:1
  }
  return p
 }
 if(preset==='alpine'){
  const p=generate(w,h,'flat')
  p.name='Przelecz'
  p.rules=new Array(w*h).fill(0)
  p.azimuth=295;p.altitude=23
  const all=new Array(w*h).fill(true)
  const field=mountains(p,127,Math.min(w,h)*.47,24,'ridge')
  const road=[]
  for(let i=0;i<field.length;i++){
   const x=i%w,y=i/w|0
   const gap=Math.abs(y-h*(.52+.063*Math.sin(x*9/w)))
   field[i]=Math.min(field[i]+2,4+Math.max(0,gap-2)*1.5)
   if(gap<1.6){p.ground[i]=10;road.push(i)}
  }
  p.level=graded(p,field,all)
  p.level=graded(p,filter(p,'erode'),all)
  for(const i of road)p.level[i]=4
  dress(p,all,17)
  for(let i=0;i<w*h;i++){
   const x=i%w,y=i/w|0
   if(Math.min(x,y,w-1-x,h-1-y)<3||p.ground[i]===10)continue
   const rnd=(Math.imul(i,2654435761)>>>0)/4294967296
   if(p.level[i]>=5&&p.level[i]<10&&rnd<.18+.13*Math.cos(x*.32+y*.49))p.objects[i]=1
   else if(p.ground[i]===7&&rnd<.045)p.objects[i]=2
  }
  return p
 }
 const ground=[],level=[],objects=[]
 let seed=41
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x+(y%2)/2, river=Math.abs(u-w*.5-Math.sin(y*.129)*w*.09-Math.cos(y*.28)*1.3)
  const road=Math.abs(y-h*.52-Math.sin(u*.14)*2)
  const forest=Math.sin(u*.25)+Math.sin(y*.29)+.5*Math.cos(y*.5+u*.36)
  const hill=Math.max(0,Math.sin(u*.17)+Math.cos(y*.14)+Math.sin(u*.11+y*.17)*.6)
  let z=3+Math.round(hill*4),g=forest>.85?2:1,object=0
  if(preset==='flat'){z=3;g=1}
  else{
   if(z>=10)g=7
   if(road<1.3){g=10;z=Math.min(5,z)}
   if(preset==='river'){
    z=Math.min(z,2+Math.floor(river*.6))
    if(river<4)g=11
    if(river<2.6){g=5;z=2}
    const grade=Math.min(4,2+Math.floor(river*.27))
    z=Math.min(z,grade+Math.max(0,Math.floor((road-1.3)*1.6)))
    if(road<1.3){g=10;z=grade}
   }
   if(Math.min(x,y,w-x-1,h-y-1)>=3){
    if(g===2&&rand()<.37)object=1
    if(g===11&&rand()<.07)object=3
    if(g===7&&rand()<.14)object=2
   }
  }
  level.push(z);ground.push(g);objects.push(object)
 }
 const water=ground.map((g,i)=>g===5?Math.max(4,level[i]+1):0)
 return {version:1,w,h,level,ground,water,objects,custom:[],name:preset==='river'?'Dolina':preset==='flat'?'Rownina':'Wzgorza'}
}
function snapshot(){
 return {coats:structuredClone(data.coats),weathering:data.weathering,bounce:data.bounce,haze:data.haze,resources:structuredClone(data.resources),water:data.water.slice(),flow:data.flow.slice(),hd:data.hd,shadows:data.shadows,ao:data.ao,mixing:data.mixing,moisture:data.moisture,units:structuredClone(data.units),pages:structuredClone(data.pages),paint:data.paint.slice(),applyNative:data.applyNative,replaceGround:data.replaceGround,background:data.background,alignment:data.alignment,opacity:data.opacity,light:data.light,azimuth:data.azimuth,altitude:data.altitude,rules:data.rules.slice(),zones:data.zones.slice(),names:data.names.slice(),level:data.level.slice(),ground:data.ground.slice(),objects:data.objects.slice(),custom:data.custom.slice()}
}
function remember(){
 undo.push(snapshot())
 if(undo.length>50)undo.shift()
 redo.length=0;dirty=true
 $('undo').disabled=false;$('redo').disabled=true
 scheduleVersion()
}
async function history(from,to){
 if(!from.length||drag)return
 const prev=from.pop()
 to.push(snapshot())
 if(prev.custom.join()!==data.custom.join())await applyTextures(prev.custom)
 if(prev.background!==data.background||prev.applyNative!==data.applyNative)view.background(await backdrop({...data,...prev}))
 Object.assign(data,prev);syncLight();syncBackdrop();dirty=true;scheduleVersion();refresh()
}
$('undo').onclick=()=>history(undo,redo)
$('redo').onclick=()=>history(redo,undo)
$('radius').oninput=$('level').oninput=()=>{select(tool);draw()}
$('name').oninput=()=>{data.name=$('name').value;dirty=true;scheduleVersion()}
$('replace').onclick=()=>$('image').click()
$('image').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
  const bitmap=await createImageBitmap(file)
  const c=swatches[layer],ctx=c.getContext('2d')
  remember()
  ctx.fillStyle=palette[layer][1];ctx.fillRect(0,0,128,128)
  ctx.drawImage(bitmap,0,0,128,128);bitmap.close()
  data.custom[layer]=c.toDataURL()
  view.setTexture(layer,c);refresh()
 }catch{notice('Nie można odczytać obrazu.')}
}
$('restore').onclick=async()=>{
 remember();data.custom[layer]=null;await applyTextures(data.custom);refresh()
}
function around(i,r,visit){
 const {w,h}=data,y=i/w|0,x=i%w+Math.ceil(y/2)
 for(let dy=-r;dy<=r;dy++)for(let dx=Math.max(-r,dy-r);dx<=Math.min(r,dy+r);dx++){
  const row=y+dy,col=x+dx-Math.ceil(row/2)
  if(col>=0&&col<w&&row>=0&&row<h)visit(row*w+col,col,row)
 }
}
function edit(i){
 if(i<0||drag.last===i)return
 drag.last=i
 if(tool==='river'||tool==='road'){
  const path=tool==='river'?points:plan.points
  const handle=path.find(p=>p.i===i)
  if(handle){drag.mode='handle';drag.point=handle;drag.path=path}
  else{
   drag.mode='picked'
   if(tool==='river')addPoint(i)
   else if(path.length<64){path.push({i});updateLayer()}
  }
  return
 }
 if(tab==='art'){art.edit(i,drag);return}
 if(tab==='plan'){
  drag.mode='picked'
  if(tool==='strategy')plan.place(i)
  return
 }
 if(tab==='lab'){sculpt(i);return}
 if(tab==='unit'){drag.mode='picked';editUnit(i);return}
 if(tool==='route'){
  if(start<0||end>=0){start=i;end=-1}
  else end=i
  drag.mode='picked';updateLayer();return
 }
 if(tool==='sample'){
  if(data.objects[i]){
   const value=data.objects[i],id=value<4?[0,9,12,7][value]:value>>8
   if(id>1&&library.props[id]){
    $('envSet').value=id;$('envSet').onchange()
    $('envVar').value=prop(value).variant;$('envVar').onchange()
    select('env');drag.mode='picked';notice('Pobrano '+prop(value).name+' · '+prop(value).variant);return
   }
  }
  layer=data.ground[i]-1;$('level').value=data.level[i];select('paint');drag.mode='picked';return
 }
 if(!drag.started){remember();drag.started=true}
 const {w,h,level,objects,ground}=data
 const source=tool==='smooth'?undo.at(-1).level:null
 const changed=[]
 around(i,camera.radius,(n,x,y)=>{
  if(drag.cells.has(n))return
  drag.cells.add(n)
  const before=level[n]
  if(tool==='paint'){
   data.rules[n]=$('visualOnly').checked?groundAt(data,n):0
   data.paint[n]=1
   ground[n]=layer+1
   const groundType=groundAt(data,n)
   if(!$('visualOnly').checked){
    data.water[n]=[4,5].includes(groundType)?level[n]+(groundType===4?4:1):0
    data.flow[n]=0
   }
   if(blocked(groundType)||groundType===5)objects[n]=0
  }else if(tool==='rule'){
   const value=+$('rule').value
   const type=value||ground[n]
   if(objects[n]&&(blocked(type)||type===5)){
    notice('Najpierw usuń obiekt z heksu.')
    return
   }
   data.rules[n]=value
  }else if(tool==='cut'){
   if(Math.min(x,y,w-x-1,h-y-1)<2)return
   data.water[n]=data.flow[n]=0;data.paint[n]=1;objects[n]=0;ground[n]=10;data.rules[n]=0
  }else if(tool==='zoneAdd'){
   zonePage()[n]|=1<<(zone()%30)
  }else if(tool==='zoneErase'){
   zonePage()[n]&=~(1<<(zone()%30))
  }else if(tool==='erase')objects[n]=0
  else if(tool==='env'||tool.startsWith('obj')){
   const type=groundAt(data,n)
   if(Math.min(x,y,w-x-1,h-y-1)<3||blocked(type)||type===5)return
   const value=tool==='env'?envValue():+tool[3]
   const obj=prop(value)
   if(offsets(data,n,obj.shape).some(j=>j<0||obj.block&&occ.owners.has(j))){
    notice('Obrys obiektu wychodzi poza mapę lub przecina jednostkę.');return
   }
   objects[n]=value
  }else if(tool==='smooth'){
   let sum=0,count=0
   around(n,1,j=>{sum+=source[j];count++})
   level[n]=Math.round(sum/count)
  }else if(tool==='flat')level[n]=+$('level').value
  else level[n]=Math.max(0,Math.min(maxLevel(),level[n]+(tool==='raise'?1:-1)))
  if(level[n]!==before)changed.push(n)
 })
 // Keep sharp steps representable by the six slope grades of the exporter.
 for(let k=0;k<changed.length;k++){
  const n=changed[k]
  around(n,1,j=>{
   const diff=level[j]-level[n]
   if(Math.abs(diff)<=5)return
   level[j]=level[n]+Math.sign(diff)*5
   changed.push(j)
  })
 }
}
function point(x,y){
 const i=view.pick(x,y)
 camera.hover=i
 if(tab==='unit'||tool==='strategy'||tool==='patch')updateLayer()
 if(i>=0){
  const [col,row]=coords(data.w,i),g=groundAt(data,i)
  const obj=data.objects[i]?prop(data.objects[i]):null,owner=occ.owners.get(i)
  const deposit=data.resources.find(r=>r.index===i)
  const appearance=(deposit?' · '+resourceName(deposit.type):'')+(data.ground[i]===g?'':'   ·   tekstura '+palette[data.ground[i]-1][0])+
   (obj?' · '+obj.name+' / '+obj.variant:'')+(owner?' · '+title(owner)+' #'+owner.id:'')
  $('status').textContent='X '+col+'   Y '+row+'   ·   poziom '+data.level[i]+(data.water[i]?' · lustro '+data.water[i]+' · głębokość '+Math.max(0,data.water[i]-data.level[i]):'')+'   ·   '+palette[g-1][0]+appearance+'   ·   '+(info[i]===4||info[i]===5?'sprawdź w grze':reasons[info[i]])
 }else $('status').textContent='Poza mapą'
 return i
}
function traceStroke(end,apply){
 const start=drag.last
  if(start>=0&&end>=0&&start!==end){
   const w=data.w, y0=start/w|0, y1=end/w|0
   const x0=start%w+Math.ceil(y0/2),x1=end%w+Math.ceil(y1/2)
   const count=Math.max(Math.abs(x1-x0),Math.abs(y1-y0),Math.abs(x1-x0-y1+y0))
   for(let j=1;j<count;j++){
    const row=Math.round(y0+(y1-y0)*j/count)
    const col=Math.round(x0+(x1-x0)*j/count)-Math.ceil(row/2)
    if(col>=0&&col<w)apply(row*w+col)
   }
  }
 if(end!==start)apply(end)
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
 if(drag)return
 document.activeElement?.blur()
 e.preventDefault();canvas.setPointerCapture(e.pointerId)
 drag={mode:space||e.button===1?'pan':e.button===2?'rotate':'edit',x:e.offsetX,y:e.offsetY,cells:new Set()}
 if(drag.mode==='edit')edit(point(drag.x,drag.y))
 brushFrame()
}
canvas.onpointermove=e=>{
 const x=e.offsetX,y=e.offsetY
 if(!drag){
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{point(x,y);draw()})
  return
 }
 const dx=x-drag.x,dy=y-drag.y
 if(drag.mode==='handle'){
  const i=point(x,y)
  if(i>=0&&!drag.path.some(p=>p.i===i)){
   drag.point.i=i
   updateLayer()
  }
 }
 if(drag.mode==='pan')view.pan(dx,dy)
 if(drag.mode==='rotate'){
  camera.angle+=dx*.009
  camera.tilt=Math.min(Math.PI/2,Math.max(.24,camera.tilt+dy*.007))
 }
 if(drag.mode==='edit'){
  const end=point(x,y)
  if(end!==drag.last){
   traceStroke(end,edit)
   brushFrame()
  }
 }
 drag.x=x;drag.y=y;draw()
}
canvas.onlostpointercapture=()=>{drag=null}
canvas.onpointerleave=()=>{cancelAnimationFrame(frame);camera.hover=-1;if(tab==='unit'||tool==='strategy'||tool==='patch')updateLayer();draw()}
canvas.onwheel=e=>{
 e.preventDefault()
 const old=camera.scale
 camera.scale=Math.min(120,Math.max(2,old*Math.exp(-e.deltaY*.0012)))
 const factor=camera.scale/old-1
 view.pan((canvas.width/2-e.offsetX)*factor,(canvas.height/2-e.offsetY)*factor)
 draw()
}
$('mini').onclick=e=>{
 camera.x=e.offsetX/$('mini').clientWidth*data.w
 camera.y=e.offsetY/$('mini').clientHeight*data.h*.866
 draw()
}
let animationFrame,lastTime=0
function animateFlow(now){
 if(!camera.diagnostic&&!drag&&now-lastTime>=40){
  camera.phase=now/1000;lastTime=now;view.draw()
 }
 animationFrame=requestAnimationFrame(animateFlow)
}
$('animate').onclick=()=>{
 const enabled=$('animate').classList.toggle('active')
 $('animate').setAttribute('aria-pressed',enabled)
 if(enabled)animationFrame=requestAnimationFrame(animateFlow)
 else{cancelAnimationFrame(animationFrame);camera.phase=0;draw()}
}
$('grid').onclick=()=>{$('grid').classList.toggle('active',camera.grid=!camera.grid);draw()}
$('fit').onclick=()=>{view.fit();draw()}
$('top').onclick=()=>{camera.angle=0;camera.tilt=Math.PI/2;draw()}
for(let id of ['width','height'])for(let n of sizes)$(id).add(new Option(n,n,false,n===64))
$('new').onclick=()=>$('create').showModal()
$('cancel').onclick=()=>$('create').close()
$('generate').onclick=()=>{
 if((dirty||hasDraft())&&!confirm('Utworzyć nową mapę i zamknąć bieżący projekt?'))return
 $('create').close();load(generate(+$('width').value,+$('height').value,$('preset').value))
}
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file||(dirty||hasDraft())&&!confirm('Otworzyć projekt i porzucić niezapisane zmiany?'))return
 try{
  if(file.size>85000000)throw Error('Plik projektu jest za duży.')
  await load(JSON.parse(await file.text()))
 }catch(err){message('Błąd projektu',err.message)}
}
function download(blob,suffix){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(blob)
 link.download=(data.name||'Mapa')+suffix;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
let pending,firstChange=0,saving
function scheduleVersion(){
 const now=Date.now()
 if(!pending)firstChange=now
 clearTimeout(pending)
 pending=setTimeout(()=>{
  if(!drag)flushVersion()
  else{firstChange=Date.now();scheduleVersion()}
 },Math.max(0,Math.min(4000,30000-(now-firstChange))))
}
async function flushVersion(){
 clearTimeout(pending)
 pending=null
 const project=data
 try{
  saving=saveLocal('versions',{...project,native:undefined})
  await saving
  if(data===project)$('versions').textContent='Historia · '+new Date().toLocaleTimeString('pl-PL')
 }catch(e){
  $('versions').textContent='Błąd autozapisu'
  notice('Zapisz projekt ręcznie. '+e.message)
 }
}
$('versions').onclick=async()=>{
 try{
  if(pending)await flushVersion()
  else if(saving)await saving.catch(()=>{})
  const rows=await api('versions'),list=$('versionsList')
  list.replaceChildren(...rows.map(([id,name,t])=>new Option(new Date(t*1000).toLocaleString('pl-PL')+' · '+name,id)))
  $('recover').disabled=!rows.length
  list.selectedIndex=0
  $('historyBox').showModal()
 }catch(e){notice(e.message)}
}
$('closeHistory').onclick=()=>$('historyBox').close()
$('recover').onclick=async()=>{
 if((dirty||hasDraft())&&!confirm('Otworzyć zapisaną wersję zamiast bieżącego projektu?'))return
 try{
  await load(await api('versions',$('versionsList').value))
  $('historyBox').close();dirty=true
  notice('Otworzono kopię. Zapisz ją jako projekt .ow3d.')
 }catch(e){$('historyBox').close();message('Błąd odzyskiwania',e.message)}
}
$('save').onclick=()=>{
 if(hasDraft()&&!confirm('Szkic drogi lub rzeki jest niezatwierdzony. Zapisać projekt bez szkicu?'))return
 download(new Blob([JSON.stringify({...data,native:undefined})],{type:'application/json'}),'.ow3d')
 dirty=false
}
$('export').onclick=async()=>{
 if(hasDraft()&&!confirm('Szkic drogi lub rzeki jest niezatwierdzony. Wyeksportować bez szkicu?'))return
 if(start>=0&&end>=0&&(!path||path.caution)&&!confirm($('report').textContent+'\nWyeksportować mimo ostrzeżenia?'))return
 const check=analyze(data,info,start,occ,+$('destination').value)
 if(check.issues.length&&!confirm('Kontrola ruchu · '+$('profile').selectedOptions[0].textContent+
  '\n'+check.issues.slice(0,5).map(x=>x.label).join('\n')+
  '\n\nWyeksportować mimo ostrzeżeń? Anuluj, aby przejrzeć listę w F6.')){
  changeLayer('move');return
 }
 $('export').disabled=true
 const {custom,background,native,coats,...state}=data
 if(native&&coats.some(c=>c.visible&&c.alpha&&c.mask.some(Boolean))){
  state.paint=state.paint.slice()
  for(const c of coats)if(c.visible&&c.alpha)c.mask.forEach((v,i)=>{if(v)state.paint[i]=1})
 }
 if(native&&!native.gbi&&!state.replaceGround&&state.paint.some(Boolean)){
  if(confirm('Brakuje lokalnego GBI. OK utworzy cały nowy podkład z materiałów. Anuluj zachowa odwołanie do starego GBI i pominie zmiany wyglądu.'))state.replaceGround=true
 }
 if(native&&!native.gbi&&!state.replaceGround)state.keepReference=true
 const header=new TextEncoder().encode(JSON.stringify(state))
 try{
  notice('Tworzę podkład i pliki misji…')
  const keep=native&&!state.replaceGround&&(!native.gbi||state.applyNative&&state.opacity===100&&state.alignment==='ow'&&!state.paint.some(Boolean))
  const partial=!!(native?.gbi&&state.applyNative&&!state.replaceGround&&state.opacity===100&&state.alignment==='ow')
  const png=keep?new Blob():await view.capture(partial)
  const response=await fetch('/export',{method:'POST',headers:{'X-Studio':location.hash.slice(1),'X-Profile':String(library.revision),'X-Project-Length':header.length},body:new Blob([header,png])})
  const result=await response.text()
  if(!response.ok)throw Error(result)
  if(library.game)message('Mapa wyeksportowana',result+'\n\nSkopiuj foldery Missions i GroundBI z exports do zgodnego moda. Otwórz mapę i zapisz ją w OW Editorze.')
  else message('Mapa wyeksportowana',result+'\n\nUruchom ow_editor.exe, wybierz '+library.mod+' i otwórz misję __RU / '+state.name+'. Zapisz ją w edytorze gry, żeby utworzyć pliki binarne.\n\nZachowaj też projekt .ow3d do dalszej edycji w Map Studio.')
 }catch(err){message('Eksport nie powiódł się',err.message)}
 finally{$('export').disabled=false;$('notice').hidden=true}
}
window.onkeydown=e=>{
 if(document.querySelector('dialog[open]'))return
 if(tool==='road'&&plan.points.length&&(e.key==='Escape'||e.key==='Backspace'||e.ctrlKey&&e.key==='z')){
  e.preventDefault();$(e.key==='Escape'?'roadClear':'roadPop').click();return
 }
 if(tool==='river'&&points.length&&(e.key==='Escape'||e.key==='Backspace'||e.ctrlKey&&e.key==='z')){
  e.preventDefault();$(e.key==='Escape'?'clearPoints':'popPoint').click();return
 }
 if(tool==='patch'&&e.key==='Escape'){$('selectPatch').click();return}
 if(e.key in views||e.key==='F4'){
  document.activeElement?.blur()
  e.preventDefault()
  if(e.key==='F4'){
   if(camera.diagnostic)changeLayer('scene')
   else $('objects').click()
  }else changeLayer($('layer').value===views[e.key]?'scene':views[e.key])
  return
 }
 if(e.target.matches('input:not([type=range]):not([type=checkbox]),select'))return
 if(e.code==='Space'){space=true;e.preventDefault()}
 if(e.ctrlKey){
  if(e.target.matches('input[type=range]'))e.target.blur()
  const id={z:'undo',y:'redo',s:'save'}[e.key.toLowerCase()]
  if(id){e.preventDefault();$(id).click()}
 }else if(e.key==='g')$('grid').click()
 else if(e.key==='f')$('fit').click()
}
window.onkeyup=e=>{if(e.code==='Space')space=false}
window.onblur=()=>{space=false;drag=null}
window.onbeforeunload=e=>{if(dirty||hasDraft()){e.preventDefault();e.returnValue=''}}
const choices=$('profileChoices')
async function scanDir(){
 choices.replaceChildren();$('useProfile').disabled=true
 try{
  const items=await saveLocal('profiles',{action:'scan',path:$('profileDir').value})
  for(const item of items)choices.add(new Option(item.label,item.path))
  choices.selectedIndex=0;$('useProfile').disabled=false
  $('profileError').textContent='Wybierz źródło z listy.'
 }catch(err){$('profileError').textContent=err.message}
}
$('profileDir').oninput=()=>{choices.replaceChildren();$('useProfile').disabled=true}
$('scanDir').onclick=scanDir
$('pickDir').onclick=async()=>{
 try{
  const path=await saveLocal('profiles',{action:'pick'})
  if(path){$('profileDir').value=path;await scanDir()}
 }catch(err){$('profileError').textContent=err.message}
}
$('dataSource').onclick=()=>{
 $('profileDir').value=library.path
 $('profileState').textContent=library.path||'Tryb samodzielny · projekty i render PNG'
 $('profileError').textContent=''
 $('profilesBox').showModal()
 $('profileDir').oninput()
}
$('closeProfile').onclick=()=>$('profilesBox').close()
async function selectSource(path){
 if((dirty||hasDraft())&&!confirm('Zmiana źródła zamknie bieżący projekt i porzuci szkice. Kontynuować?'))return
 try{
  if(pending)await flushVersion()
  await saveLocal('profiles',{action:'select',path})
  window.onbeforeunload=null;location.reload()
 }catch(err){$('profileError').textContent=err.message}
}
$('useProfile').onclick=()=>{if(choices.value)selectSource(choices.value)}
$('offline').onclick=()=>selectSource('')
try{
 library=await api('catalog')
 $('targetMod').textContent=library.mod?library.mod+' / __RU':library.game?'Original War':'Tryb samodzielny'
 $('dataSource').textContent='Folder gry lub moda · '+(library.mod||(library.game?'Original War':'Wybierz…'))
 $('dataSource').title=library.path||'Wybierz folder instalacji lub moda'
 if(!library.mod){
  for(const el of [$('import'),$('unitTab'),document.querySelector('#strategicTools [value=base]'),document.querySelector('#layer [value=unit]')]){
   el.disabled=true;el.title='Wybierz folder moda.'
  }
  delete views.F5
 }
 if(!library.path){
  $('export').textContent='Zapisz PNG'
  $('export').disabled=false
  $('export').title='Zapisz obraz podłoża. Eksport OW wymaga wybrania folderu gry lub moda.'
  $('export').onclick=()=>$('saveGround').click()
 }
 configure(library)
 setupLibrary()
 await load(generate(64,64,'river'))
}catch(e){message('Błąd uruchamiania',e.message);throw e}
window.onresize=draw
