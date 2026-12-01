/* FamilyCoins Front-End: aplicación conectada a API PHP/MySQL */
const API='./api/';
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];

let dash=null,events=[],gardenState=null,plantData=null,
achievements=[],chart=null,selectedPlant=null,selectedPersonId=null;

const dateISO=()=>{
 const d=new Date();
 return new Date(d.getTime()-d.getTimezoneOffset()*60000)
 .toISOString().slice(0,10);
};

const money=n=>Number(n||0).toLocaleString('es-ES');
const put=(s,v)=>{
 const e=$(s);
 if(e)e.textContent=v??'—';
};

async function api(path,opts={}){
 const r=await fetch(API+path,{
  credentials:'include',
  headers:{'Content-Type':'application/json'},
  ...opts
 });
 let j={};
 try{j=await r.json()}catch{}
 if(!r.ok||j.success===false)
  throw Error(j.message||`HTTP ${r.status}`);
 return j;
}

function toast(m){
 const e=$('#toast');
 if(!e){alert(m);return}
 e.textContent=m;
 e.classList.add('show');
 setTimeout(()=>e.classList.remove('show'),2600);
}

const me=()=>dash?.usuario||{};
const partner=()=>dash?.pareja||{};
const uid=p=>Number(p?.id??p?.usuario_id??p?.user_id);

function saldo(id){
 return (dash?.saldos?.usuarios||[])
 .find(x=>Number(x.usuario_id)===id)?.saldo||0;
}

function streak(id){
 const arr=dash?.streak?.miembros||dash?.cuidados?.miembros||[];
 return arr.find(x=>Number(x.usuario_id??x.id)===id)||{};
}

function plant(id){
 return plantData?.plantas?.find(x=>Number(x.usuario_id)===id)?.planta||
 (id===uid(me())?plantData?.mi_planta:null)||{};
}

function renderDash(){
 let a=me(),b=partner(),ida=uid(a),idb=uid(b);

 put('#name-me',a.nombre||a.name||'Tú');
 put('#name-partner',b.nombre||b.name||'Tu pareja');

 put('#balance-me',money(saldo(ida)));
 put('#balance-partner',money(saldo(idb)));

 let total=Number(dash?.saldos?.saldo_conjunto??saldo(ida)+saldo(idb));
 put('#total-balance',money(total));
 put('#shop-wallet',money(total));

 let sa=streak(ida),sb=streak(idb);
 put('#streak-me',`${sa.racha_actual??sa.mi_racha_actual??sa.dias??0} días`);
 put('#streak-partner',`${sb.racha_actual??sb.mi_racha_actual??sb.dias??0} días`);

 let pa=plant(ida),pb=plant(idb);
 put('#plant-me',pa.emoji||pa.icono||'🌱');
 put('#plant-partner',pb.emoji||pb.icono||'🌱');

 put('#species-me',pa.nombre||pa.nombre_planta||'Planta');
 put('#species-partner',pb.nombre||pb.nombre_planta||'Planta');

 put('#level-me',`Nivel ${pa.nivel||1}`);
 put('#level-partner',`Nivel ${pb.nivel||1}`);

 put('#shared-streak',`${dash?.streak?.racha_actual||0} días cuidando juntos`);
 put('#shared-count',`${dash?.streak?.racha_actual||0} días`);
 put('#event-count',String(events.length));

 let f=$('#event-form')?.elements?.person;
 if(f&&f.options.length>1){
  f.options[0].text=a.nombre||'Yo';
  f.options[1].text=b.nombre||'Pareja';
 }

 let fp=$('#filter-person');
 if(fp&&fp.options.length>2){
  fp.options[1].text=a.nombre||'Yo';
  fp.options[2].text=b.nombre||'Pareja';
 }
}

function normalize(e){
 return{
  title:e.nombre||e.titulo||'Movimiento',
  date:e.fecha||dateISO(),
  amount:Number(e.coste??e.amount??0),
  userId:Number(e.usuario_id),
  effect:e.efecto||e.type||'resta'
 };
}

function renderEvents(){
 let h=$('#event-list');
 if(!h)return;
 h.replaceChildren();

 let search=($('#search-events')?.value||'').toLowerCase();
 let pf=$('#filter-person')?.value||'all';
 let tf=$('#filter-type')?.value||'all';
 let a=uid(me()),b=uid(partner());

 let rows=events.map(normalize)
 .filter(e=>e.title.toLowerCase().includes(search))
 .filter(e=>pf==='all'||pf===(e.userId===a?'me':e.userId===b?'partner':''))
 .filter(e=>tf==='all'||tf===e.effect)
 .sort((x,y)=>y.date.localeCompare(x.date));

 if($('#events-empty'))$('#events-empty').hidden=rows.length>0;

 rows.forEach(e=>{
  let row=document.createElement('article');
  row.className='event-item';

  let t=document.createElement('b');
  t.textContent=e.title;

  let who=document.createElement('small');
  who.textContent=`${e.userId===a?(me().nombre||'Tú'):(partner().nombre||'Pareja')} · ${new Date(e.date+'T12:00:00').toLocaleDateString('es-ES')}`;

  let amt=document.createElement('strong');
  amt.textContent=`${e.effect==='suma'?'+':'−'}${money(e.amount)} FamilyCoins`;
  amt.className=e.effect==='suma'?'income':'expense';

  row.append(t,who,amt);
  h.append(row);
 });
}

function renderShop(){
 let h=$('#shop-grid');
 if(!h)return;
 h.replaceChildren();

 let items=gardenState?.catalogo||[];

 items.forEach(it=>{
  let key=it.clave;
  if(!key)return;

  let card=document.createElement('article');
  card.className='shop-item';

  let title=document.createElement('h3');
  title.textContent=it.nombre||key;

  let desc=document.createElement('p');
  desc.textContent=it.descripcion||'';

  let btn=document.createElement('button');
  btn.type='button';
  btn.className='button button-soft';
  btn.dataset.buyItem=key;
  btn.textContent=it.comprado?'Comprado':`${money(it.precio)} FamilyCoins`;
  btn.disabled=!!it.comprado||it.comprable===false;

  card.append(title,desc,btn);
  h.append(card);
 });
}

function renderPlants(){
 let h=$('#plant-choices');
 if(!h)return;
 h.replaceChildren();

 (plantData?.catalogo||[]).forEach(p=>{
  let key=p.id||p.planta_id||p.clave;
  if(!key)return;

  let b=document.createElement('button');
  b.type='button';
  b.className='plant-choice';

  if(String(key)===String(selectedPlant))
   b.classList.add('selected');

  let em=document.createElement('span');
  em.textContent=p.emoji||'🌱';

  let n=document.createElement('b');
  n.textContent=p.nombre||key;

  let d=document.createElement('small');
  d.textContent=p.descripcion||'';

  b.append(em,n,d);

  b.onclick=()=>{
   selectedPlant=key;
   renderPlants();
  };

  h.append(b);
 });
}

function renderAchievements(){
 let h=$('#achievement-list');
 if(!h)return;
 h.replaceChildren();

 achievements.forEach(x=>{
  let card=document.createElement('article');
  card.className='achievement-item';

  let title=document.createElement('b');
  title.textContent=`${x.emoji||'✦'} ${x.titulo||x.nombre||'Logro'}`;

  let desc=document.createElement('p');
  desc.textContent=x.detalle||'';

  let status=document.createElement('small');
  status.textContent=x.desbloqueado?'Desbloqueado':`${x.progreso||0}/${x.objetivo||1}`;

  card.append(title,desc,status);
  h.append(card);
 });
}

async function refresh(){
 let r=await api('dashboard.php');
 dash=r.data;

 if(!dash?.tiene_pareja)
  throw Error('Tu cuenta no está vinculada.');

 let [ev,g,p,l]=await Promise.all([
  api('eventos_list.php?orden=fecha&dir=desc&limite=100'),
  api('jardin.php'),
  api('planta.php'),
  api('logros.php')
 ]);

 events=Array.isArray(ev.data)?ev.data:(ev.data?.items||ev.items||[]);
 gardenState=g.data;
 plantData=p.data;
 achievements=l.data||[];

 renderDash();
 renderEvents();
 renderShop();
 renderPlants();
 renderAchievements();
 renderAnniversaryFromDashboard();
}

function renderAnniversaryFromDashboard(){
 /* La fecha especial queda configurable sin almacenar datos demo localmente. */
}

function renderChart(){
 let canvas=$('#activity-chart');
 if(!canvas||!window.Chart)return;

 api('stats.php?granularidad='+($('#chart-period')?.value==='all'?'todo':'mes'))
 .then(r=>{
  let rows=r.data||[];
  let labels=rows.map(x=>x.periodo||x.fecha||'');
  let values=rows.map(x=>Number(x.neto||0));

  if(chart)chart.destroy();

  chart=new Chart(canvas,{
   type:'bar',
   data:{
    labels,
    datasets:[{
     label:'Balance',
     data:values
    }]
   },
   options:{
    responsive:true,
    maintainAspectRatio:false
   }
  });
 }).catch(()=>{});
}

document.addEventListener('DOMContentLoaded',async()=>{
 let today=$('#today-label');

 if(today)
  today.textContent=new Date().toLocaleDateString('es-ES',{
   weekday:'long',
   day:'numeric',
   month:'long'
  });

 let date=$('#event-form')?.elements?.date;
 if(date)date.value=dateISO();

 try{
  await refresh();
  renderChart();
 }catch(e){
  toast(e.message);
 }

 $('#care-today')?.addEventListener('click',async()=>{
  try{
   let r=await api('streak_checkin.php',{
    method:'POST',
    body:'{}'
   });
   toast(r.message||'Cuidado registrado');
   await refresh();
  }catch(e){
   toast(e.message);
  }
 });

 $('#event-form')?.addEventListener('submit',async ev=>{
  ev.preventDefault();

  let f=ev.currentTarget;
  let d=new FormData(f);
  let who=d.get('person');
  let p=who==='partner'?partner():me();

  let payload={
   usuario_id:uid(p),
   nombre:String(d.get('title')||'').trim(),
   fecha:d.get('date'),
   coste:Number(d.get('amount')),
   efecto:d.get('type')==='income'?'suma':'resta'
  };

  if(!payload.nombre||payload.coste<=0){
   toast('Revisa el nombre y la cantidad.');
   return;
  }

  try{
   await api('evento_create.php',{
    method:'POST',
    body:JSON.stringify(payload)
   });

   f.reset();
   if(date)date.value=dateISO();
   await refresh();
   toast('Movimiento guardado');
  }catch(e){
   toast(e.message);
  }
 });

 $('#shop-grid')?.addEventListener('click',async ev=>{
  let b=ev.target.closest('[data-buy-item]');
  if(!b)return;

  try{
   await api('jardin_comprar.php',{
    method:'POST',
    body:JSON.stringify({clave:b.dataset.buyItem})
   });
   await refresh();
   toast('Compra realizada');
  }catch(e){
   toast(e.message);
  }
 });

 $$('.edit-plant').forEach(b=>{
  b.addEventListener('click',()=>{
   selectedPersonId=uid(b.dataset.person==='partner'?partner():me());
   selectedPlant=plant(selectedPersonId)?.id||
   plant(selectedPersonId)?.planta_id||
   plant(selectedPersonId)?.clave||null;

   renderPlants();
   $('#plant-dialog')?.showModal();
  });
 });

 $('#save-plant')?.addEventListener('click',async()=>{
  if(!selectedPlant){
   toast('Selecciona una planta');
   return;
  }

  try{
   await api('planta_elegir.php',{
    method:'POST',
    body:JSON.stringify({planta_id:selectedPlant})
   });

   $('#plant-dialog')?.close();
   await refresh();
   toast('Planta actualizada');
  }catch(e){
   toast(e.message);
  }
 });

 $('#search-events')?.addEventListener('input',renderEvents);
 $('#filter-person')?.addEventListener('change',renderEvents);
 $('#filter-type')?.addEventListener('change',renderEvents);

 $('#reset-filters')?.addEventListener('click',()=>{
  $('#search-events').value='';
  $('#filter-person').value='all';
  $('#filter-type').value='all';
  renderEvents();
 });

 $('#chart-period')?.addEventListener('change',renderChart);

 $('#theme-toggle')?.addEventListener('click',()=>{
  document.body.classList.toggle('dark-mode');
 });

 $('#edit-anniversary')?.addEventListener('click',()=>{
  $('#anniversary-dialog')?.showModal();
 });

 $('#anniversary-form')?.addEventListener('submit',async ev=>{
  ev.preventDefault();
  let d=new FormData(ev.currentTarget);

  try{
   await api('pareja_aniversario.php',{
    method:'POST',
    body:JSON.stringify({
     titulo:d.get('title'),
     fecha_aniversario:d.get('date')
    })
   });

   $('#anniversary-dialog')?.close();
   toast('Fecha especial guardada');
  }catch(e){
   toast(e.message);
  }
 });
});