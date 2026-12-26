import {vegetation,planRoad,buildRoad,strategicError,starts,setStart,isDepot,resourceName,depositCells} from './planning.js'
import {coords} from './terrain.js'
import {footprint} from './entities.js'

const $=id=>document.getElementById(id)
const num=id=>+$(id).value
const active=(bar,value)=>{
 for(const button of $(bar).children)button.classList.toggle('active',value===button.value)
}

export function planner(ui){
 const points=[]
 let page='forest',mode='oil',moving=null,lastRoute,plants,plan
 function reset(){
  points.length=0;lastRoute=null;moving=null
  $('forestArea').replaceChildren(new Option('Cała mapa',-1))
  ui.map.names.forEach((name,i)=>$('forestArea').add(new Option(name,i)))
 }
 function sync(){
  const m=ui.map,list=$('strategyList')
  m.names.forEach((name,i)=>$('forestArea').options[i+1].textContent=name)
  if(moving&&!m.resources.includes(moving))moving=null
  list.replaceChildren(new Option('Przejdź do punktu…',''))
  function add(name,i){
   if(i>=0)list.add(new Option(name+' · '+coords(m.w,i).join(', '),i))
  }
  for(const s of starts(m))add('Start '+s.side,s.index)
  for(const u of m.units)if(isDepot(u))add('Baza '+u.side+' · '+u.ident,u.index)
  for(const r of m.resources)add(resourceName(r.type),r.index)
 }
 function choose(id){
  page=id
  for(const name of ['forest','road','strategy'])$(name+'Page').hidden=page!==name
  active('planNav',id)
  moving=null
  ui.select(page)
  ui.redraw()
 }
 for(const b of $('planNav').children)b.onclick=()=>choose(b.value)
 for(const input of document.querySelectorAll('#planPanel input, #planPanel select')){
  function update(){
   if(input.type==='range')$(input.id+'Val').textContent=input.value+input.dataset.unit
  }
  update()
  input.oninput=()=>{update();ui.redraw()}
 }
 $('shuffleForest').onclick=()=>{$('forestSeed').value=Math.floor(Math.random()*1000000);ui.redraw()}
 function forest(pixels){
  const valid=$('forestSeed').value&&$('forestSeed').checkValidity()
  plants=valid?vegetation(ui.map,ui.occ,ui.library,{
   seed:num('forestSeed'),scale:num('grove'),density:num('density'),shrubs:num('shrubs'),
   glades:num('glades'),rocks:num('rocks'),biome:$('biome').value,zone:num('forestArea'),margin:$('bufferZone').checked
  }):new Map()
  let stones=0,bushes=0
  for(const [i,value] of plants){
   const key=value>>8
   if(key===12)stones++
   if(key===30)bushes++
   pixels.set(key===12?[185,190,187,224]:key===30?[144,205,85,220]:[17,91,57,227],4*i)
  }
  $('forestReport').textContent=valid?'Drzewa '+(plants.size-stones-bushes)+' · krzewy '+bushes+' · kamienie '+stones:'Ziarno musi być liczbą całkowitą od 0 do 999999.'
  $('plant').disabled=!plants.size
 }
 $('plant').onclick=()=>{
  if(!plants?.size)return
  ui.remember()
  for(const [i,value] of plants)ui.map.objects[i]=value
  ui.scene();ui.refresh()
  ui.notice('Dodane obiekty · '+plants.size+'. Sprawdź przejścia w F6.')
 }
 function road(pixels){
  const m=ui.map
  plan=planRoad(m,ui.occ,points,{width:num('roadWidth'),shoulder:num('shoulder'),smooth:num('grading'),fords:$('roadFord').checked})
  for(const [i,c] of plan.cells){
   pixels.set(c.conflict?[245,50,45,245]:c.surface?[72,196,255,242]:c.road?[255,185,69,205]:[226,203,137,77],i*4)
  }
  for(const p of points)if(!plan.cells.get(p.i)?.conflict)pixels.set([255,255,245,255],p.i*4)
  $('roadCount').textContent=points.length+' / 64'
  $('roadPop').disabled=$('roadClear').disabled=!points.length
  $('roadReport').textContent=points.length<2?'Dodaj co najmniej dwa punkty.':
   plan.conflicts?'Kolizje · '+plan.conflicts+'. Omiń jednostki, duże przeszkody i złoża. Na wodzie włącz bród lub zmień trasę.':
   'Długość · '+Math.round(plan.length)+' heksów\nPola brodu · '+plan.crossings+'\nUsuwane obiekty · '+plan.removed
  $('buildRoad').disabled=points.length<2||!!plan.conflicts
  $('roadRoute').disabled=!lastRoute||!!points.length
 }
 $('roadPop').onclick=()=>{points.pop();ui.redraw()}
 $('roadClear').onclick=()=>{points.length=0;ui.redraw()}
 $('buildRoad').onclick=()=>{
  if(!plan?.cells.size||plan.conflicts)return
  ui.remember()
  buildRoad(ui.map,plan,num('roadMaterial'))
  lastRoute=[points[0].i,points.at(-1).i]
  points.length=0;ui.refresh()
  ui.notice('Droga gotowa. Sprawdź odcinek w F6.')
 }
 $('roadRoute').onclick=()=>{if(lastRoute)ui.route(...lastRoute)}
 for(let i=1;i<=8;i++)$('planSide').add(new Option('Strona '+i,i))
 for(let i=0;i<6;i++)$('baseDir').add(new Option('Kierunek '+i+' · '+i*60+'°',i))
 function chooseMode(value){
  mode=value;moving=null
  active('strategicTools',value)
  $('baseSettings').hidden=mode!=='base'
  $('sideSettings').hidden=!['base','start'].includes(mode)
 }
 chooseMode('oil')
 for(const b of $('strategicTools').children)b.onclick=()=>{chooseMode(b.value);ui.redraw()}
 $('strategyList').onchange=()=>{
  if($('strategyList').value)ui.focus(num('strategyList'))
 }
 function depot(index){
  const m=ui.map,nation=num('baseNation'),side=num('planSide')
  const id=m.units.reduce((id,u)=>Math.max(id,u.id+1),1)
  let ident='MSBase'+id
  const used=new Set([...m.names,...m.units.map(u=>u.ident)].map(s=>s.toLowerCase()))
  while(used.has(ident.toLowerCase()))ident+='_'
  return {id,index,kind:'BUILDING',type:[0,1,34,64][nation],ident,nation,side,hp:1000,dir:num('baseDir'),
          stock:{CANS:num('cans'),OIL:num('oil'),SIBERIUM:num('siberium')}}
 }
 function markers(pixels){
  const m=ui.map
  const put=(j,color)=>{if(j>=0)pixels.set(color,j*4)}
  for(const a of ui.occ.areas){
   for(const j of a.cells)put(j,isDepot(a.unit)?[51,163,224,225]:[125,151,166,191])
   for(const j of a.doors)put(j,[144,234,216,185])
  }
  for(const r of m.resources)put(r.index,r===moving?[255,255,255,255]:r.type===1?[255,167,43,255]:[214,104,252,255])
  for(const s of starts(m))put(s.index,[82,255,133,255])
 }
 function strategy(pixels,i){
  const m=ui.map,put=(j,color)=>{if(j>=0)pixels.set(color,j*4)}
  const hints={oil:'Wskaż pole pod szyb naftowy.',sib:'Wskaż pole pod kopalnię syberytu.',
   start:'Kliknij, aby ustawić lub przesunąć start strony '+num('planSide')+'.',
   base:'Kliknij, aby ustawić magazyn główny z wybranymi zapasami.',
   moveResource:moving?'Wskaż nowe miejsce złoża.':'Kliknij złoże, a potem nowe miejsce.',
   remove:'Kliknij złoże lub start. Nowe bazy usuwaj w F5.'}
  let text=hints[mode]
  const owner=ui.occ.owners.get(i),r=m.resources.find(e=>e.index===i),start=starts(m).find(s=>s.index===i)
  if(r&&!moving)text=resourceName(r.type)+' · '+(owner?'Zajęte przez '+owner.ident:hints[mode])
  else if(start&&mode==='start')text='Start strony '+start.side+' · '+hints.start
  else if(owner&&isDepot(owner)){
   const stock=owner.stock??m.native?.baseStocks?.[owner.id]
   text='Baza '+owner.ident+' · strona '+owner.side
   if(stock)text+='\nSkrzynie '+stock.CANS+' · ropa '+stock.OIL+' · syberyt '+stock.SIBERIUM
  }else if(i>=0&&mode!=='remove'&&(mode!=='moveResource'||moving)){
   const unit=mode==='base'?depot(i):null
   const issue=strategicError(m,ui.occ,i,mode,num('planSide'),unit,moving)
   if(issue)text=issue
   const {cells,doors}=unit?footprint(m,unit):{cells:mode==='start'?[i]:depositCells(m,i),doors:[]}
   for(const j of cells)put(j,issue?[255,61,55,218]:[255,226,137,206])
   for(const j of doors)put(j,[101,255,168,239])
  }
  $('strategyHint').textContent=text
 }
 function place(i){
  const m=ui.map,side=num('planSide'),r=m.resources.find(e=>e.index===i),start=starts(m).find(s=>s.index===i)
  const owner=ui.occ.owners.get(i)
  if(mode==='remove'||mode==='moveResource'&&!moving){
   if(r){
    if(![1,2].includes(r.type)||owner){ui.notice('Złoże zajęte lub chronione.');return}
    if(mode==='moveResource'){moving=r;ui.redraw();return}
    if(r.slot!=null&&!confirm('Usunąć źródłowe złoże z kopii? Sprawdź odwołania w SAIL.'))return
    ui.remember();m.resources.splice(m.resources.indexOf(r),1)
   }else if(start&&mode==='remove'){
    if(start.j<(m.native?.areas||0)){ui.notice('Źródłowy start można przesunąć.');return}
    ui.remember();setStart(m,start.side,-1)
   }else{ui.notice('Wybierz złoże lub start.');return}
  }else{
   const unit=mode==='base'?depot(i):null
   if(unit)for(const id of ['cans','oil','siberium']){
    if(!$(id).value||!$(id).reportValidity()){ui.notice('Podaj zapasy w zakresie 0–9999.');return}
   }
   const issue=strategicError(m,ui.occ,i,mode,side,unit,moving)
   if(issue){ui.notice(issue);return}
   ui.remember()
   if(mode==='moveResource'){moving.index=i;moving=null}
   else if(mode==='start')setStart(m,side,i)
   else if(unit)m.units.push(unit)
   else m.resources.push({index:i,type:mode==='oil'?1:2})
  }
  ui.refresh()
 }
 function paint(pixels,i){
  ui.map.objects.forEach((value,j)=>{if(value)pixels.set([37,63,46,130],j*4)})
  markers(pixels)
  if(page==='forest')forest(pixels)
  else if(page==='road')road(pixels)
  else strategy(pixels,i)
 }
 return {points,paint,place,reset,sync,open:()=>choose(page)}
}
