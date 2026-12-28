(()=>{'use strict';
const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const S={org:null,projects:[],projectId:'',roads:[],segments:[],busy:false,error:'',editRoad:null,editSegment:null,pendingRoadSource:null,selectedRoadId:null,roadMap:null,roadLayers:{},roadCoordinateLayers:{},roadPreviewLayer:null,roadGeometryRows:[],surfaceFilter:'all'};
const sb=()=>window.geoSupabase, root=()=>$('#content');
function toast(t){const e=$('#toast');if(e){e.textContent=t;e.classList.add('show');setTimeout(()=>e.classList.remove('show'),3500)}else alert(t)}
function head(title,desc,actions=''){return `<div class="heading"><div><div class="eyebrow">GEOTRACIA / CAMINOS Y TRAMOS</div><h1>${title}</h1><p>${desc}</p></div><div class="actions">${actions}</div></div>`}
function button(t,a,c=''){return `<button class="btn ${c}" type="button" data-road-action="${a}">${t}</button>`}
function kpi(n,l,d,ico,t=''){return `<article class="kpi"><span class="kpi-icon ${t}">${ico}</span><div><strong>${n}</strong><label>${l}</label><small>${d}</small></div></article>`}
function fmt(v){return v===null||v===undefined||v===''?'—':String(v)}
function coordinateMode(){return $('#grCoordSystem')?.value||'geographic'}
function selectedUtmZone(){return Number($('#grUtmZone')?.value||18)}
function parseUtmValue(value){
 const raw=String(value).trim();
 const normalized=/^\\d{1,3}(\\.\\d{3})+$/.test(raw)?raw.replace(/\\./g,''):raw;
 const n=Number(normalized);if(!Number.isFinite(n))throw new Error('Valor UTM no numérico.');return n;
}
function inputCoordinate(north,east){
 if(coordinateMode()==='utm'){
  if(!window.GeotraciaCRS?.utmToLatLon)throw new Error('No se cargó el conversor UTM WGS-84.');
  const p=window.GeotraciaCRS.utmToLatLon(parseUtmValue(east),parseUtmValue(north),selectedUtmZone());return [p.lat,p.lng];
 }
 const lat=Number(north),lng=Number(east);
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat>90||lng < -180||lng>180)throw new Error('Latitud o longitud fuera de rango.');
 return [lat,lng];
}
function updateCoordinateMode(){
 const utm=coordinateMode()==='utm',zone=$('#grUtmZoneWrap');
 if(zone)zone.hidden=!utm;
 const defs=[['grStartLat','grStartLng','grStartNorthLabel','grStartEastLabel'],['grEndLat','grEndLng','grEndNorthLabel','grEndEastLabel'],['grCaptureLat','grCaptureLng','grCaptureNorthLabel','grCaptureEastLabel']];
 defs.forEach(([n,e,nl,el])=>{const a=$('#'+nl),b=$('#'+el),x=$('#'+n),y=$('#'+e);if(a)a.textContent=utm?'Norte (m)':'Latitud (Y)';if(b)b.textContent=utm?'Este (m)':'Longitud (X)';if(x){x.min=utm?'0':(nl.includes('Start')||nl.includes('End')?'-90':'-90');x.max=utm?'10000000':'90';x.placeholder=utm?'5646840':'-38.7224969'}if(y){y.min=utm?'100000':'-180';y.max=utm?'900000':'180';y.placeholder=utm?'740578':'-72.576825'}});
 const note=$('#grCoordinateModeNote');if(note)note.textContent=utm?`UTM WGS-84 · Huso ${selectedUtmZone()} Sur · EPSG:${selectedUtmZone()===18?32718:32719}. Los valores se transforman a latitud/longitud para dibujar el mapa.`:'WGS-84 geográficas · Latitud y longitud en grados decimales.';
}

function km(v){return v===null||v===undefined||v===''?'—':Number(v).toLocaleString('es-CL',{minimumFractionDigits:3,maximumFractionDigits:3})}
function roadAttr(r,key,fallback){return r?.[key]??r?.attributes?.[fallback]??null}
function roadSurface(r){
 const raw=String(r?.surface_type??r?.attributes?.surface??r?.attributes?.source_surface??'').trim().toLowerCase()
   .normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
 if(/chipseal|tratamiento superficial|surface treatment|surface_treatment/.test(raw))return 'treatment';
 if(/asphalt|asfalto|bitumen/.test(raw))return 'asphalt';
 if(/gravel|fine_gravel|compacted|ripio|estabilizado/.test(raw))return 'gravel';
 if(/concrete|paving_stones|concreto|hormigon|adoquin|pavimento/.test(raw))return 'pavement';
 if(/dirt|earth|ground|unpaved|mud|sand|tierra/.test(raw))return 'earth';
 return 'unknown';
}
const SURFACE_META={
 asphalt:{label:'Asfalto',color:'#2563eb'},
 gravel:{label:'Ripio',color:'#d69e36'},
 pavement:{label:'Pavimento / hormigón',color:'#737b87'},
 treatment:{label:'Tratamiento superficial',color:'#16a085'},
 earth:{label:'Tierra / no pavimentado',color:'#a66b3f'},
 unknown:{label:'Sin clasificar',color:'#9ca3af'}
};
function mapMarkup(){return `<section class="panel road-map-panel"><div class="panel-head"><div><h2>Cartografía del proyecto</h2><div class="sub">Colores por tipo de superficie · selecciona una fila o un trazado</div></div><div class="actions"><button class="btn" type="button" data-road-action="show-all">Mostrar todos</button><button class="btn primary" type="button" data-road-action="rebuild-selected" title="Reconstruir la geometría del camino seleccionado">Reconstruir camino</button></div></div><div class="road-surface-tools"><label for="roadSurfaceFilter">Filtrar superficie</label><select id="roadSurfaceFilter" class="field"><option value="all" ${S.surfaceFilter==='all'?'selected':''}>Todas las superficies</option>${Object.entries(SURFACE_META).map(([k,v])=>`<option value="${k}" ${S.surfaceFilter===k?'selected':''}>${v.label}</option>`).join('')}</select><div class="road-surface-legend">${Object.entries(SURFACE_META).map(([k,v])=>`<span class="road-surface-key"><i style="--surface-color:${v.color}"></i>${v.label}</span>`).join('')}<span class="road-surface-key"><i style="background:#16a34a;border-radius:50%;width:9px;height:9px"></i>Inicio registrado</span><span class="road-surface-key"><i style="background:#dc2626;border-radius:50%;width:9px;height:9px"></i>Término registrado</span></div></div><div class="road-map-layout"><div id="geoProjectRoadMap" class="geo-project-road-map" aria-label="Mapa de caminos del proyecto"></div><aside class="road-map-side"><div class="road-map-summary"><span class="road-map-dot"></span><div><b id="roadMapSelectedTitle">Todos los caminos</b><small id="roadMapSelectedMeta">${S.roads.length} caminos cargados</small></div></div><div class="road-map-list">${S.roads.map(r=>`<button type="button" class="road-map-item ${S.selectedRoadId===r.id?'is-selected':''}" data-road-select="${r.id}"><span class="road-map-line" style="--road-color:${SURFACE_META[roadSurface(r)].color}"></span><span class="road-map-item-text"><b>${esc(r.code)}</b><small>${esc(r.name)} · ${SURFACE_META[roadSurface(r)].label}</small></span><span class="road-map-item-km">${r.length_m==null?'—':(Number(r.length_m)/1000).toLocaleString('es-CL',{maximumFractionDigits:2})+' km'}</span></button>`).join('')||'<div class="empty">No hay caminos en este proyecto.</div>'}</div></aside></div><div class="road-map-footnote">La clasificación utiliza surface_type y, como respaldo, los atributos surface/source_surface. Los caminos sin dato quedan en gris; la clasificación visual no modifica la información guardada.</div></section>`}
function roadCoordinatePair(road,side){const a=road?.attributes||{},lat=Number(a[side+'_latitude']),lng=Number(a[side+'_longitude']);if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||(!lat&&!lng))return null;return [lat,lng]}
function drawRoadCoordinateReferences(road){if(!S.roadMap||!road)return null;const start=roadCoordinatePair(road,'start'),end=roadCoordinatePair(road,'end');if(!start&&!end)return null;const layers=[];if(start){const marker=L.circleMarker(start,{radius:7,color:'#fff',weight:2,fillColor:'#16a34a',fillOpacity:1});marker.bindTooltip(`${esc(road.code)} · Inicio registrado (coordenadas actuales)`);marker.addTo(S.roadMap);layers.push(marker)}if(end){const marker=L.circleMarker(end,{radius:7,color:'#fff',weight:2,fillColor:'#dc2626',fillOpacity:1});marker.bindTooltip(`${esc(road.code)} · Término registrado (coordenadas actuales)`);marker.addTo(S.roadMap);layers.push(marker)}if(start&&end){const guide=L.polyline([start,end],{color:'#64748b',weight:2,opacity:.85,dashArray:'3 7',interactive:false});guide.bindTooltip('Referencia entre coordenadas; no representa el trazado vial');guide.addTo(S.roadMap);layers.push(guide)}const group=L.featureGroup(layers);S.roadCoordinateLayers[road.id]=group;return group}
function initRoadMap(){const el=$('#geoProjectRoadMap');if(!el||!window.L)return;if(S.roadMap){S.roadMap.remove();S.roadMap=null;S.roadLayers={};S.roadCoordinateLayers={}}S.roadMap=L.map(el,{preferCanvas:true,zoomControl:true}).setView([-38.7359,-72.5904],9);if(navigator.onLine)L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(S.roadMap);else el.style.background='linear-gradient(0deg,#edf4f5 1px,transparent 1px),linear-gradient(90deg,#edf4f5 1px,transparent 1px)';const all=[];for(const row of S.roadGeometryRows){const road=S.roads.find(r=>r.id===row.road_id);if(!road||!row.geojson)continue;let gj=row.geojson;try{if(typeof gj==='string')gj=JSON.parse(gj);if(gj?.type==='Feature')gj=gj.geometry;if(!gj?.type||!gj.coordinates)continue;const layer=L.geoJSON(gj,{style:()=>roadStyle(road.id),onEachFeature:(_,ly)=>{ly.on('click',()=>selectRoad(road.id,true));ly.bindTooltip(`${esc(road.code)} · ${esc(road.name)} · ${SURFACE_META[roadSurface(road)].label}`)}});layer.addTo(S.roadMap);S.roadLayers[road.id]=layer;all.push(layer)}catch(e){console.warn('Geometría vial no interpretable',road.code,e)}}for(const road of S.roads)drawRoadCoordinateReferences(road);setTimeout(()=>{if(!S.roadMap)return;S.roadMap.invalidateSize();if(all.length){const group=L.featureGroup(all);S.roadMap.fitBounds(group.getBounds().pad(.08),{maxZoom:13})}refreshRoadMapStyles()},100)}
function roadStyle(id){const road=S.roads.find(r=>r.id===id),selected=S.selectedRoadId===id,meta=SURFACE_META[roadSurface(road)];return {color:meta.color,weight:selected?7:4,opacity:selected?1:.82,lineCap:'round',lineJoin:'round'}}
function refreshRoadMapStyles(){Object.entries(S.roadLayers).forEach(([id,layer])=>{const road=S.roads.find(r=>r.id===id),visible=S.surfaceFilter==='all'||roadSurface(road)===S.surfaceFilter;if(visible){if(!S.roadMap.hasLayer(layer))layer.addTo(S.roadMap);layer.setStyle(roadStyle(id))}else if(S.roadMap.hasLayer(layer))S.roadMap.removeLayer(layer)});document.querySelectorAll('[data-road-select]').forEach(b=>b.classList.toggle('is-selected',b.dataset.roadSelect===S.selectedRoadId));document.querySelectorAll('[data-road-select] .road-map-line').forEach(line=>{const b=line.closest('[data-road-select]'),r=S.roads.find(x=>x.id===b?.dataset.roadSelect);if(r)line.style.setProperty('--road-color',SURFACE_META[roadSurface(r)].color)});const r=S.roads.find(x=>x.id===S.selectedRoadId);const t=$('#roadMapSelectedTitle'),m=$('#roadMapSelectedMeta');if(t)t.textContent=r?`${r.code} · ${r.name}`:'Todos los caminos';if(m)m.textContent=r?`${r.length_m==null?'Longitud no informada':(Number(r.length_m)/1000).toLocaleString('es-CL',{maximumFractionDigits:3})+' km'} · ${SURFACE_META[roadSurface(r)].label}`:`${S.roads.length} caminos cargados`}

function selectRoad(id,fromMap=false){S.selectedRoadId=id||null;refreshRoadMapStyles();if(!id){const ls=[...Object.values(S.roadLayers)];if(ls.length&&S.roadMap){const g=L.featureGroup(ls);S.roadMap.fitBounds(g.getBounds().pad(.08),{maxZoom:13})}return}const layers=[S.roadLayers[id],S.roadCoordinateLayers[id]].filter(Boolean);if(layers.length&&S.roadMap){const g=L.featureGroup(layers);const b=g.getBounds();if(b.isValid())S.roadMap.fitBounds(b.pad(.12),{maxZoom:15})}if(fromMap){const row=document.querySelector(`[data-road-select="${CSS.escape(id)}"]`);row?.scrollIntoView({block:'nearest',behavior:'smooth'})}}
async function loadRoadGeometries(){S.roadGeometryRows=[];if(!S.roads.length)return;S.roadGeometryRows=S.roads.filter(r=>r.geom).map(r=>({road_id:r.id,geojson:r.geom}));}
function page(){if(!sb())return head('Caminos y tramos','Supabase no está configurado.')+'<div class="note">No se encontró el cliente de Supabase.</div>';if(S.busy)return head('Caminos y tramos','Consultando el catastro vial…')+'<section class="panel"><div class="panel-body">Cargando datos reales…</div></section>';if(S.error)return head('Caminos y tramos','No fue posible cargar los datos.',button('↻ Reintentar','reload','primary'))+`<div class="note">${esc(S.error)}</div>`;if(!S.org)return head('Caminos y tramos','Primero crea una organización en el módulo Proyectos.')+'<div class="note">No se encontró una organización activa para tu usuario.</div>';if(!S.projects.length)return head('Caminos y tramos','Primero crea un proyecto en el módulo Proyectos.')+'<div class="note">No hay proyectos disponibles para esta organización.</div>';
const roads=S.roads.map(r=>`<tr class="road-data-row ${S.selectedRoadId===r.id?'is-selected':''}" data-road-select="${r.id}"><td><b>${esc(r.code)}</b><small class="road-subvalue">Rol: ${esc(fmt(roadAttr(r,'road_role','institutional_road_role')))}</small></td><td>${esc(r.name)}<small class="road-subvalue">Red: ${esc(fmt(roadAttr(r,'road_network_type','network_type')))}</small></td><td>${esc(r.road_type||'—')}</td><td>${esc(r.surface_type||'—')}<small class="road-subvalue">Carpeta / modalidad: ${esc(fmt(roadAttr(r,'contracting_modality','contracting_modality')))}</small></td><td>${r.length_m==null?'—':(Number(r.length_m)/1000).toLocaleString('es-CL',{maximumFractionDigits:3})+' km'}${r.official_length_m!=null?`<small class="road-subvalue">Oficial: ${(Number(r.official_length_m)/1000).toLocaleString('es-CL',{maximumFractionDigits:3})} km</small>`:''}${r.geometry_length_m!=null?`<small class="road-subvalue">Geometría: ${(Number(r.geometry_length_m)/1000).toLocaleString('es-CL',{maximumFractionDigits:3})} km</small>`:''}<small class="road-subvalue">Km ${esc(km(roadAttr(r,'intervention_start_km','km_start')))} – ${esc(km(roadAttr(r,'intervention_end_km','km_end')))}</small></td><td><div class="row-actions"><button data-road-rebuild="${r.id}" title="Reconstruir geometría desde el catálogo nacional" aria-label="Reconstruir geometría">Reconstruir</button><button data-road-edit="${r.id}" title="Editar">✎</button><button data-road-segments="${r.id}" title="Nuevo tramo para este camino">＋</button><button data-road-delete="${r.id}" title="Eliminar">×</button></div></td></tr>`).join('');
const segs=S.segments.map(s=>{let r=S.roads.find(x=>x.id===s.road_id);return `<tr><td><b>${esc(s.code)}</b></td><td>${esc(r?.code||'—')}</td><td>${Number(s.start_km).toLocaleString('es-CL',{maximumFractionDigits:3})}</td><td>${Number(s.end_km).toLocaleString('es-CL',{maximumFractionDigits:3})}</td><td>${(Number(s.end_km)-Number(s.start_km)).toLocaleString('es-CL',{maximumFractionDigits:3})} km</td><td>${esc(s.condition||'Sin evaluar')}</td><td><div class="row-actions"><button data-segment-edit="${s.id}" title="Editar">✎</button><button data-segment-delete="${s.id}" title="Eliminar">×</button></div></td></tr>`}).join('');
let total=S.roads.reduce((n,r)=>n+(Number(r.length_m)||0),0)/1000;
return `${head('Caminos y tramos',`Organización: <b>${esc(S.org.name)}</b> · Catastro vial del proyecto seleccionado`,button('↻ Actualizar','reload')+button('＋ Agregar camino','new-road','road-add'))}<div class="road-toolbar"><label class="field-label" for="roadProject">Proyecto activo</label><select class="field" id="roadProject">${S.projects.map(p=>`<option value="${p.id}" ${p.id===S.projectId?'selected':''}>${esc(p.code?p.code+' · '+p.name:p.name)}</option>`).join('')}</select></div><div class="kpis">${kpi(S.roads.length,'Caminos','Registros de Supabase','⌁')}${kpi(S.segments.length,'Tramos','Del proyecto seleccionado','▤','teal')}${kpi(total.toLocaleString('es-CL',{maximumFractionDigits:2})+' km','Longitud declarada','Suma de caminos','↗','purple')}${kpi(S.segments.filter(s=>s.condition==='Malo').length,'Tramos en mal estado','Requieren revisión','△','red')}</div>${mapMarkup()}<section class="panel"><div class="panel-head"><div><h2>Inventario de caminos</h2><div class="sub">${S.roads.length} caminos · códigos únicos dentro del proyecto</div></div>${button('＋ Agregar camino','new-road','road-add')}</div><div class="panel-body"><div class="table-scroll"><table><thead><tr><th>CÓDIGO</th><th>NOMBRE</th><th>TIPO DE VÍA</th><th>SUPERFICIE</th><th>LONGITUD</th><th>ACCIONES</th></tr></thead><tbody>${roads||'<tr><td colspan="6"><div class="empty">Todavía no hay caminos. Crea el primero.</div></td></tr>'}</tbody></table></div></div></section><section class="panel" style="margin-top:14px"><div class="panel-head"><div><h2>Tramos y progresivas</h2><div class="sub">${S.segments.length} tramos · progresivas expresadas en kilómetros</div></div>${button('＋ Nuevo tramo','new-segment','primary')}</div><div class="panel-body"><div class="table-scroll"><table><thead><tr><th>CÓDIGO</th><th>CAMINO</th><th>KM INICIAL</th><th>KM FINAL</th><th>LONGITUD</th><th>CONDICIÓN</th><th>ACCIONES</th></tr></thead><tbody>${segs||'<tr><td colspan="7"><div class="empty">No hay tramos registrados para este proyecto.</div></td></tr>'}</tbody></table></div></div></section><div class="note" style="margin-top:12px">Datos persistidos en PostgreSQL/PostGIS cuando hay geometría. La longitud declarada, la oficial y la calculada desde la geometría se muestran por separado; las geometrías deben cargarse o validarse desde una fuente confiable.</div>`}
function render(){if(root())root().innerHTML=page();document.body.classList.toggle('geo-roads-view',window.__geotraciaRoadsActive===true);if(window.__geotraciaRoadsActive&&!S.busy&&!S.error&&S.projects.length)setTimeout(initRoadMap,50)}
function errMsg(e){let m=e?.message||'Error desconocido';if(/relation .* does not exist|schema cache/i.test(m))return 'Faltan tablas o columnas de roads/segments. Ejecuta la migración SQL v0.4.';if(/row-level security|permission denied|violates row-level/i.test(m))return 'Supabase rechazó la operación por RLS. Ejecuta la migración v0.4 y revisa la pertenencia a la organización.';return m}
async function loadLocalRoadSnapshot(){try{if(!('indexedDB' in window))return false;const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('geotracia-offline-v2',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});const rows=await new Promise((resolve,reject)=>{const tx=db.transaction('entries','readonly'),r=tx.objectStore('entries').getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close()});const snaps=rows.filter(x=>x.type==='project-snapshot'&&x.projectId);const snap=snaps.find(x=>x.projectId===S.projectId)||snaps.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];if(!snap?.dashboard)return false;S.org=snap.organization||{id:snap.organizationId,name:'Organización local'};S.projects=snap.project?[snap.project]:[];S.projectId=snap.projectId;S.roads=snap.extra?.roads?.length?snap.extra.roads:(snap.dashboard.roads||[]);S.segments=snap.extra?.segments?.length?snap.extra.segments:(snap.dashboard.segments||[]);S.roadGeometryRows=snap.dashboard.geometries||[];S.error='';return true}catch(e){console.warn('[GEOTRACIA OFFLINE] No se pudo recuperar el catastro local',e);return false}}
async function load(){S.busy=true;S.error='';render();if(!navigator.onLine){try{if(!await loadLocalRoadSnapshot())S.error='No hay una copia local de caminos y trazados. Con conexión, abre Trabajo sin conexión y pulsa Preparar proyecto.'}finally{S.busy=false;render()}return}try{let c=sb();if(!c)throw Error('No se encontró Supabase');let {data:u,error:ue}=await c.auth.getUser();if(ue)throw ue;if(!u.user)throw Error('Tu sesión expiró. Inicia sesión nuevamente.');let {data:mm,error:me}=await c.from('members').select('organization_id,role,organizations(id,name)').eq('user_id',u.user.id).eq('active',true).limit(1);if(me)throw me;let m=mm?.[0];if(!m){S.org=null;S.projects=[];S.roads=[];S.segments=[];return}S.org={id:m.organization_id,name:m.organizations?.name||'Organización',role:m.role};let {data:pp,error:pe}=await c.from('projects').select('id,name,code,status').eq('organization_id',S.org.id).order('created_at',{ascending:false});if(pe)throw pe;S.projects=pp||[];if(!S.projectId||!S.projects.some(p=>p.id===S.projectId))S.projectId=S.projects[0]?.id||'';if(!S.projectId){S.roads=[];S.segments=[];return}let {data:rr,error:re}=await c.from('roads').select('id,organization_id,project_id,code,name,road_type,surface_type,length_m,official_length_m,geometry_length_m,road_role,contracting_modality,road_network_type,intervention_start_km,intervention_end_km,geom,data_source,attributes,created_at,updated_at').eq('organization_id',S.org.id).eq('project_id',S.projectId).order('code');if(re)throw re;S.roads=rr||[];if(S.selectedRoadId&&!S.roads.some(r=>r.id===S.selectedRoadId))S.selectedRoadId=null;await loadRoadGeometries();let {data:ss,error:se}=await c.from('segments').select('id,organization_id,project_id,road_id,code,start_km,end_km,condition,geometry_length_m,data_source,attributes,created_at,updated_at').eq('organization_id',S.org.id).eq('project_id',S.projectId).order('start_km');if(se)throw se;S.segments=ss||[]}catch(e){const restored=await loadLocalRoadSnapshot();if(!restored){S.error=errMsg(e);S.roads=[];S.segments=[]}else{S.error='Mostrando copia local guardada; las modificaciones requieren conexión.'}}finally{S.busy=false;render()}}
function dlg(title,html,foot){const t=$('#toast');if(t){t.classList.remove('show');t.textContent='';}$('#dialogEyebrow').textContent='GEOTRACIA · CATASTRO VIAL';$('#dialogTitle').textContent=title;$('#dialogBody').innerHTML=html;$('#dialogFoot').innerHTML=foot;const d=$('#dialog');if(d.open)d.close();d.showModal()}
function field(label,id,val='',placeholder='',type='text',attrs=''){return `<div><label class="field-label" for="${id}">${label}</label><input class="field" id="${id}" type="${type}" value="${esc(val)}" placeholder="${esc(placeholder)}" ${attrs}></div>`}
async function ensureRoadContext(){
 if(S.org&&S.projectId)return;
 const c=sb();if(!c)throw Error('No se encontró Supabase');
 const {data:u,error:ue}=await c.auth.getUser();if(ue)throw ue;if(!u.user)throw Error('Tu sesión expiró. Inicia sesión nuevamente.');
 const {data:mm,error:me}=await c.from('members').select('organization_id,role,organizations(id,name)').eq('user_id',u.user.id).eq('active',true).limit(1);if(me)throw me;
 const m=mm?.[0];if(!m)throw Error('Tu usuario no tiene una organización activa.');
 S.org={id:m.organization_id,name:m.organizations?.name||'Organización',role:m.role};
 const {data:pp,error:pe}=await c.from('projects').select('id,name,code,status').eq('organization_id',S.org.id).order('created_at',{ascending:false});if(pe)throw pe;
 S.projects=pp||[];if(!S.projectId||!S.projects.some(p=>p.id===S.projectId))S.projectId=S.projects[0]?.id||'';
 if(!S.projectId)throw Error('Crea un proyecto antes de agregar caminos desde RVI.');
}

// Captura de trazado vial del operador: puntos GPS, clics en mapa o coordenadas pegadas.
// La geometría capturada se conserva como referencia y se usa como geom al crear/actualizar el camino.
const ROAD_CAPTURE={points:[],map:null,line:null,markers:[],watchId:null,recording:false,method:'manual',mapClickHandler:null};
function roadCaptureStopGps(){
 if(ROAD_CAPTURE.watchId!==null&&navigator.geolocation){try{navigator.geolocation.clearWatch(ROAD_CAPTURE.watchId)}catch{}}
 ROAD_CAPTURE.watchId=null;ROAD_CAPTURE.recording=false;
 const b=$('#grCaptureGps');if(b)b.textContent='● Iniciar captura GPS';
 const st=$('#grCaptureStatus');if(st)st.textContent='GPS detenido. Los puntos capturados se mantienen.';
}
function roadCaptureDistance(a,b){
 const R=6371000,rad=x=>x*Math.PI/180,lat1=rad(a[0]),lat2=rad(b[0]),dlat=lat2-lat1,dlon=rad(b[1]-a[1]);
 const h=Math.sin(dlat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dlon/2)**2;
 return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
}
function roadCaptureLength(points=ROAD_CAPTURE.points){let n=0;for(let i=1;i<points.length;i++)n+=roadCaptureDistance(points[i-1],points[i]);return n}
function roadCaptureParse(text){
 const out=[];
 for(const [i,line] of String(text||'').split(/\\r?\\n/).entries()){
  const t=line.trim();if(!t)continue;
  const parts=t.split(/[ ,\\t;]+/).filter(Boolean);
  if(parts.length<2)throw new Error(`Coordenada inválida en la línea ${i+1}. Usa Norte, Este (UTM) o latitud, longitud.`);
  const first=parts[0],second=parts[1];
  try{out.push(coordinateMode()==='utm'?inputCoordinate(first,second):[Number(parts[0]),Number(parts[1])]);}
  catch(e){throw new Error(`Línea ${i+1}: ${e.message}`)}
 }
 if(out.length<2)throw new Error('Ingresa al menos 2 puntos para formar el camino.');
 return out;
}
function roadCaptureText(){
 const el=$('#grCaptureCoordinates');if(!el)return;
 el.value=ROAD_CAPTURE.points.map(p=>{if(coordinateMode()==='utm'){const q=window.GeotraciaCRS.latLonToUtm(p[0],p[1],selectedUtmZone());return `${q.northing.toFixed(3)}, ${q.easting.toFixed(3)}`}return `${p[0].toFixed(7)}, ${p[1].toFixed(7)}`}).join('\n');
}
function roadCaptureRender(){
 const map=ROAD_CAPTURE.map;if(!map)return;
 ROAD_CAPTURE.markers.forEach(m=>{try{map.removeLayer(m)}catch{}});ROAD_CAPTURE.markers=[];
 if(ROAD_CAPTURE.line){try{map.removeLayer(ROAD_CAPTURE.line)}catch{}ROAD_CAPTURE.line=null}
 if(ROAD_CAPTURE.points.length){
  ROAD_CAPTURE.points.forEach((p,i)=>ROAD_CAPTURE.markers.push(L.circleMarker(p,{radius:i===0||i===ROAD_CAPTURE.points.length-1?6:4,color:'#ffffff',weight:2,fillColor:i===0?'#16a34a':i===ROAD_CAPTURE.points.length-1?'#dc2626':'#2563eb',fillOpacity:1}).bindTooltip(`Punto ${i+1}`).addTo(map)));
  if(ROAD_CAPTURE.points.length>1)ROAD_CAPTURE.line=L.polyline(ROAD_CAPTURE.points,{color:'#e11d48',weight:5,opacity:.92,lineCap:'round',lineJoin:'round'}).addTo(map);
  if(ROAD_CAPTURE.points.length===1)map.setView(ROAD_CAPTURE.points[0],16);
  else map.fitBounds(L.latLngBounds(ROAD_CAPTURE.points).pad(.15),{maxZoom:17});
 }
 const count=$('#grCaptureCount');if(count)count.textContent=`${ROAD_CAPTURE.points.length} puntos · ${roadCaptureLength().toLocaleString('es-CL',{maximumFractionDigits:1})} m`;
 const length=$('#grLength');if(length&&ROAD_CAPTURE.points.length>1)length.value=(roadCaptureLength()/1000).toFixed(3);
}
function roadCaptureSetCoordinateFields(lat,lng){
 const a=$('#grCaptureLat'),b=$('#grCaptureLng');let n=lat,e=lng;
 if(lat!==''&&coordinateMode()==='utm'){const p=window.GeotraciaCRS.latLonToUtm(lat,lng,selectedUtmZone());n=p.northing.toFixed(3);e=p.easting.toFixed(3)}
 if(a)a.value=lat===''?'':coordinateMode()==='utm'?String(n):Number(n).toFixed(7);
 if(b)b.value=lng===''?'':coordinateMode()==='utm'?String(e):Number(e).toFixed(7);
}
function roadCaptureReadCoordinate(){
 const n=$('#grCaptureLat')?.value,e=$('#grCaptureLng')?.value;
 if(n===''||n===undefined||e===''||e===undefined)throw new Error('Ingresa ambas coordenadas.');
 return inputCoordinate(n,e);
}
function roadCaptureGoCoordinate(){
 try{const [lat,lng]=roadCaptureReadCoordinate();if(!ROAD_CAPTURE.map)throw new Error('El mapa todavía no está disponible.');
 ROAD_CAPTURE.map.setView([lat,lng],17);const mark=L.circleMarker([lat,lng],{radius:7,color:'#fff',weight:2,fillColor:'#7c3aed',fillOpacity:1}).bindTooltip('Coordenada indicada').addTo(ROAD_CAPTURE.map);
 ROAD_CAPTURE.markers.push(mark);const st=$('#grCaptureStatus');if(st)st.textContent='Mapa centrado en la coordenada indicada. Pulsa “Agregar punto” para incorporarla al trazado.'}
 catch(e){toast(e.message)}
}
function roadCaptureAddCoordinate(){
 try{const [lat,lng]=roadCaptureReadCoordinate();roadCaptureAdd(lat,lng,'manual');}
 catch(e){toast(e.message)}
}
function roadCaptureReadEndpoint(prefix){
 const n=$(`#gr${prefix}Lat`)?.value,e=$(`#gr${prefix}Lng`)?.value;
 if(n===''||n===undefined||e===''||e===undefined)throw new Error(`Ingresa ambas coordenadas del punto de ${prefix==='Start'?'inicio':'fin'}.`);
 return inputCoordinate(n,e);
}
function roadCaptureAddEndpoint(which){
 try{
  const p=roadCaptureReadEndpoint(which==='start'?'Start':'End');
  if(which==='start'){
   ROAD_CAPTURE.points=ROAD_CAPTURE.points.filter((_,i)=>i!==0);
   ROAD_CAPTURE.points.unshift(p);
  }else{
   ROAD_CAPTURE.points=ROAD_CAPTURE.points.filter((_,i)=>i!==ROAD_CAPTURE.points.length-1);
   ROAD_CAPTURE.points.push(p);
  }
  ROAD_CAPTURE.method='manual';roadCaptureText();roadCaptureRender();
  const st=$('#grCaptureStatus');if(st)st.textContent=which==='start'?'Coordenada de inicio fijada como primer punto. Agrega puntos intermedios y luego el fin.':'Coordenada de fin fijada como último punto.';
 }catch(e){toast(e.message)}
}
function roadCaptureAdd(lat,lng,source='manual',accuracy=null){
 lat=Number(lat);lng=Number(lng);
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat>90||lng < -180||lng>180){toast('Coordenadas inválidas.');return}
 const p=[lat,lng],last=ROAD_CAPTURE.points[ROAD_CAPTURE.points.length-1];
 roadCaptureSetCoordinateFields(lat,lng);
 if(last&&roadCaptureDistance(last,p)<2){const st=$('#grCaptureStatus');if(st)st.textContent='Punto omitido: está a menos de 2 m del anterior.';return}
 ROAD_CAPTURE.points.push(p);ROAD_CAPTURE.method=source;
 roadCaptureText();roadCaptureRender();
 const st=$('#grCaptureStatus');if(st)st.textContent=source==='gps'?`GPS: punto agregado${accuracy?` · precisión ±${Math.round(accuracy)} m`:''}`:'Punto agregado. Puedes seguir marcando el recorrido.';
}
function roadCaptureApplyText(){
 try{ROAD_CAPTURE.points=roadCaptureParse($('#grCaptureCoordinates')?.value);ROAD_CAPTURE.method='manual';const last=ROAD_CAPTURE.points[ROAD_CAPTURE.points.length-1];roadCaptureSetCoordinateFields(last[0],last[1]);roadCaptureRender();const st=$('#grCaptureStatus');if(st)st.textContent='Coordenadas cargadas y validadas.'}
 catch(e){toast(e.message)}
}
function roadCaptureStartGps(){
 if(!navigator.geolocation){toast('Este navegador no ofrece geolocalización.');return}
 if(!window.isSecureContext){toast('La captura GPS requiere HTTPS o localhost.');return}
 if(ROAD_CAPTURE.recording){roadCaptureStopGps();return}
 ROAD_CAPTURE.recording=true;const b=$('#grCaptureGps');if(b)b.textContent='■ Detener GPS';
 const st=$('#grCaptureStatus');if(st)st.textContent='Solicitando GPS… Mantén el dispositivo con buena visibilidad del cielo.';
 ROAD_CAPTURE.watchId=navigator.geolocation.watchPosition(pos=>{
  const c=pos.coords;if(c.accuracy>60){const s=$('#grCaptureStatus');if(s)s.textContent=`Precisión GPS insuficiente (±${Math.round(c.accuracy)} m); esperando una mejor señal.`;return}
  roadCaptureAdd(c.latitude,c.longitude,'gps',c.accuracy);
 },err=>{roadCaptureStopGps();toast(err.code===1?'Permite el acceso a ubicación para capturar el camino.':err.code===2?'No se pudo obtener la ubicación GPS.':'Tiempo de espera del GPS agotado.')},{enableHighAccuracy:true,maximumAge:1500,timeout:20000});
}
function roadCaptureInitMap(){
 const el=$('#grCaptureMap');if(!el||!window.L)return;
 if(ROAD_CAPTURE.map){try{ROAD_CAPTURE.map.remove()}catch{}}
 ROAD_CAPTURE.map=L.map(el,{zoomControl:true,preferCanvas:true}).setView([-38.7359,-72.5904],12);
 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(ROAD_CAPTURE.map);
 ROAD_CAPTURE.map.on('click',e=>roadCaptureAdd(e.latlng.lat,e.latlng.lng,'map'));
 setTimeout(()=>ROAD_CAPTURE.map?.invalidateSize(),120);
}
function roadCaptureReset(){roadCaptureStopGps();ROAD_CAPTURE.points=[];ROAD_CAPTURE.method='manual';roadCaptureSetCoordinateFields('','');roadCaptureText();roadCaptureRender();const st=$('#grCaptureStatus');if(st)st.textContent='Trazado limpio. Haz clic en el mapa, ingresa coordenadas o inicia GPS.'}
$('#dialog')?.addEventListener('close',()=>{roadCaptureStopGps();if(ROAD_CAPTURE.map){try{ROAD_CAPTURE.map.remove()}catch{}ROAD_CAPTURE.map=null;ROAD_CAPTURE.line=null;ROAD_CAPTURE.markers=[];}});
function roadDialog(r=null,source=null){roadCaptureStopGps();ROAD_CAPTURE.points=[];ROAD_CAPTURE.method='manual';if(ROAD_CAPTURE.map){try{ROAD_CAPTURE.map.remove()}catch{}ROAD_CAPTURE.map=null;ROAD_CAPTURE.line=null;ROAD_CAPTURE.markers=[];}S.editRoad=r?.id||null;S.pendingRoadSource=source||null;
const src=S.pendingRoadSource;
const sourceId=src?.source_id||src?.id||'';
const suggestedCode=src?(src.road_ref||('OSM-'+String(sourceId))):(r?.code||'');
const name=src?(src.road_name||''):(r?.name||'');
const t=String(src?.road_type||r?.road_type||'').toLowerCase();
const typeGuess=/motorway|trunk|primary|secondary|tertiary|route|road/.test(t)?'Ruta':/residential|living_street|service/.test(t)?'Calle urbana':/track|path|unclassified|rural/.test(t)?'Camino rural':/forest/.test(t)?'Camino forestal':t?'Otro':'Sin especificar';
const surf=String(src?.surface||r?.surface_type||'').toLowerCase();
const surfaceGuess=/asphalt/.test(surf)?'Asfalto':/concrete/.test(surf)?'Hormigón':/gravel|fine_gravel|compacted/.test(surf)?'Ripio':/dirt|earth|ground|unpaved|mud|sand/.test(surf)?'Tierra':surf?'Otro':'Sin especificar';
const len=src?.length_m!=null&&Number(src.length_m)>0?Number(src.length_m)/1000:(r?.length_m!=null?Number(r.length_m)/1000:'');
const geom=src?.geometry?JSON.stringify(src.geometry):'';
dlg(r?'Editar camino':src?'Agregar camino al proyecto':'Nuevo camino',`<form id="geoRoadForm" class="form-grid">
${src?field('ID de registro de origen','grSourceId',sourceId,'','text','readonly'):''}
${field('Ruta N° *','grRouteNumber',r?.attributes?.route_number??r?.attributes?.ruta_numero??src?.attributes?.route_number??src?.attributes?.ruta_numero??'','Ej. 1','text','required maxlength="30"')}
${field(src?'Código interno *':'Código *','grCode',suggestedCode,src?'Código del proyecto; sugerido desde la referencia o ID':'Ej. R-720','text','required maxlength="60"')}
${field('Rol *','grRoadRole',r?.road_role||r?.attributes?.institutional_road_role||src?.road_role||src?.attributes?.institutional_road_role||'','Ej. Rol vial oficial','text','required maxlength="100"')}
${field('Nombre ruta *','grName',name,'Ej. Ruta Freire–Villarrica','text','required maxlength="180"')}
<div><label class="field-label" for="grContractMode">Modalidad de contratación *</label><select class="field" id="grContractMode" required>${['Nivel de servicio','Precio unitario'].map(x=>`<option ${(r?.contracting_modality||r?.attributes?.contracting_modality||src?.contracting_modality||src?.attributes?.contracting_modality||'Nivel de servicio')===x?'selected':''}>${x}</option>`).join('')}</select></div>
${field('Km inicio *','grKmStart',r?.intervention_start_km??r?.attributes?.km_start??src?.km_start??'','Ej. 0.000','number','required min="0" step="0.001"')}
${field('Km fin *','grKmEnd',r?.intervention_end_km??r?.attributes?.km_end??src?.km_end??'','Ej. 5.600','number','required min="0" step="0.001"')}
<div class="full" style="border:1px solid var(--border,#dbe3e8);border-radius:10px;padding:12px">
 <div class="form-grid">
  <div><label class="field-label" for="grCoordSystem">Sistema de coordenadas *</label><select class="field" id="grCoordSystem"><option value="geographic" ${r?.attributes?.coordinate_reference_system==='WGS84 / UTM'?'':'selected'}>Geográficas · WGS-84 (latitud/longitud)</option><option value="utm" ${r?.attributes?.coordinate_reference_system==='WGS84 / UTM'?'selected':''}>UTM · WGS-84 (Norte/Este)</option></select></div>
  <div id="grUtmZoneWrap" hidden><label class="field-label" for="grUtmZone">Huso UTM *</label><select class="field" id="grUtmZone"><option value="18" ${Number(r?.attributes?.utm_zone||18)===18?'selected':''}>18 Sur · EPSG:32718</option><option value="19" ${Number(r?.attributes?.utm_zone||18)===19?'selected':''}>19 Sur · EPSG:32719</option></select></div>
  <div class="note full" id="grCoordinateModeNote">WGS-84 geográficas · Latitud y longitud en grados decimales.</div>
 </div>
</div>
<div><label class="field-label" id="grStartNorthLabel" for="grStartLat">Latitud (Y) inicio *</label><input class="field" id="grStartLat" type="number" step="any" required value="${esc(r?.attributes?.start_northing_m??r?.attributes?.start_north??'')}" placeholder="-38.7224969"></div>
<div><label class="field-label" id="grStartEastLabel" for="grStartLng">Longitud (X) inicio *</label><input class="field" id="grStartLng" type="number" step="any" required value="${esc(r?.attributes?.start_easting_m??r?.attributes?.start_east??'')}" placeholder="-72.576825"></div>
<div><label class="field-label" id="grEndNorthLabel" for="grEndLat">Latitud (Y) fin *</label><input class="field" id="grEndLat" type="number" step="any" required value="${esc(r?.attributes?.end_northing_m??r?.attributes?.end_north??'')}" placeholder="-38.7260634"></div>
<div><label class="field-label" id="grEndEastLabel" for="grEndLng">Longitud (X) fin *</label><input class="field" id="grEndLng" type="number" step="any" required value="${esc(r?.attributes?.end_easting_m??r?.attributes?.end_east??'')}" placeholder="-72.5753791"></div>
${field('Longitud geométrica (km)','grLength',len,'Ej. 5,000 km · se calcula desde la geometría','number','min="0" step="0.001"')}
<input type="hidden" id="grType" value="${esc(r?.road_type||'Ruta')}"><input type="hidden" id="grSurface" value="${esc(r?.surface_type||'Sin especificar')}"><input type="hidden" id="grNetworkType" value="${esc(r?.road_network_type||'Sin especificar')}">
<section class="full" style="border:1px solid var(--border,#dbe3e8);border-radius:12px;padding:12px;background:var(--panel,#fff)">
<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><div><b>Captura de trazado vial</b><div class="sub" style="margin-top:3px">Marca puntos en el mapa, registra el recorrido con GPS o pega coordenadas.</div></div><strong id="grCaptureCount" style="font-size:12px">0 puntos · 0 m</strong></div>
<div id="grCaptureMap" style="height:260px;margin:10px 0;border-radius:9px;overflow:hidden;background:#eaf0f2;cursor:crosshair"></div>
<div class="form-grid" style="margin:8px 0">
<div class="full" style="font-weight:600">Coordenadas obligatorias del recorrido</div>
<div class="full note">Las coordenadas Norte/Este de inicio y fin se ingresan en los campos superiores. El trazado debe comenzar y terminar en esos puntos.</div>
<div style="display:flex;gap:7px;flex-wrap:wrap;align-items:end">
<button class="btn" type="button" data-road-capture="add-start">Fijar inicio</button>
<button class="btn" type="button" data-road-capture="add-end">Fijar fin</button>
</div>
<div class="note">Define primero inicio y fin. Fija ambos en el trazado y agrega los puntos intermedios siguiendo la calle.</div>
<div class="full" style="border-top:1px solid var(--border,#dbe3e8);padding-top:8px;font-weight:600">Agregar coordenada intermedia</div>
<div><label class="field-label" id="grCaptureNorthLabel" for="grCaptureLat">Latitud (Y)</label><input class="field" id="grCaptureLat" type="number" step="any" min="-90" max="90" placeholder="-38.7224969"></div>
<div><label class="field-label" id="grCaptureEastLabel" for="grCaptureLng">Longitud (X)</label><input class="field" id="grCaptureLng" type="number" step="any" min="-180" max="180" placeholder="-72.576825"></div>
<div style="display:flex;gap:7px;flex-wrap:wrap;align-items:end">
<button class="btn" type="button" data-road-capture="goto-coordinate">Ubicar mapa</button>
<button class="btn primary" type="button" data-road-capture="add-coordinate">Agregar punto</button>
</div>
<div class="note">Ingresa las coordenadas según el sistema seleccionado. Geotracia transforma UTM a WGS-84 geográfico antes de dibujar.</div>
</div>
<div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:8px">
<button class="btn" type="button" data-road-capture="gps" id="grCaptureGps">● Iniciar captura GPS</button>
<button class="btn" type="button" data-road-capture="undo">↶ Quitar último punto</button>
<button class="btn" type="button" data-road-capture="reset">Limpiar trazado</button>
<button class="btn" type="button" data-road-capture="apply">Aplicar coordenadas</button>
</div>
<label class="field-label" for="grCaptureCoordinates">Coordenadas — una por línea: latitud, longitud</label>
<textarea class="field" id="grCaptureCoordinates" rows="4" placeholder="-38.7224969, -72.576825&#10;-38.7234931, -72.5764258" style="font-family:monospace;font-size:12px"></textarea>
<div id="grCaptureStatus" class="note" style="margin-top:8px">Haz clic en el mapa para agregar puntos. La captura GPS funciona con permiso de ubicación y HTTPS.</div>
<div class="note" style="margin-top:8px">La geometría del operador se guardará como referencia original. El sistema no ajusta automáticamente el recorrido a otra calle: evita sustituir una ruta validada por una candidata dudosa.</div>
</section>
${src?`<input type="hidden" id="grSourceIdHidden" value="${esc(sourceId)}"><input type="hidden" id="grSourceGeometry" value="${esc(geom)}"><input type="hidden" id="grSourceAttributes" value="${esc(JSON.stringify(src.attributes||{}))}"><div class="note full">Se guardará en el proyecto activo con la geometría original de RVI. El ID de origen se conservará separado del código interno. Los datos institucionales se guardarán en los atributos del camino, sin eliminar los campos existentes.</div>`:`<div class="note full">El código debe ser único dentro del proyecto. Los datos institucionales se guardarán en los atributos del camino, sin eliminar los campos existentes.</div>`}</form>`, `<button class="btn" data-close>Cancelar</button><button class="btn primary" data-road-action="save-road">${r?'Guardar cambios':'Crear camino'}</button>`);
setTimeout(()=>{updateCoordinateMode();roadCaptureInitMap()},180)}
function segmentDialog(s=null,roadId=''){if(!S.roads.length){toast('Primero crea un camino.');return}S.editSegment=s?.id||null;dlg(s?'Editar tramo':'Nuevo tramo',`<form id="geoSegmentForm" class="form-grid"><div class="full"><label class="field-label" for="gsRoad">Camino *</label><select class="field" id="gsRoad" required>${S.roads.map(r=>`<option value="${r.id}" ${(s?.road_id||roadId)===r.id?'selected':''}>${esc(r.code)} · ${esc(r.name)}</option>`).join('')}</select></div>${field('Código del tramo *','gsCode',s?.code||'','Ej. R720-000-005','text','required maxlength="60"')}${field('Progresiva inicial (km) *','gsStart',s?.start_km??'','Ej. 0.000','number','required min="0" step="0.001"')}${field('Progresiva final (km) *','gsEnd',s?.end_km??'','Ej. 5.000','number','required min="0" step="0.001"')}<div><label class="field-label" for="gsCondition">Condición</label><select class="field" id="gsCondition">${['Sin evaluar','Bueno','Regular','Malo'].map(x=>`<option ${s?.condition===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="note full">La progresiva final debe ser mayor que la inicial. La longitud se calcula automáticamente.</div></form>`,`<button class="btn" data-close>Cancelar</button><button class="btn primary" data-road-action="save-segment">${s?'Guardar cambios':'Crear tramo'}</button>`)}
function roadRebuildSeedFromAttributes(road){
 const a=road?.attributes||{};
 const num=v=>{const n=Number(v);return Number.isFinite(n)?n:null};
 const slat=num(a.start_latitude??a.start_north),slng=num(a.start_longitude??a.start_east);
 const elat=num(a.end_latitude??a.end_north),elng=num(a.end_longitude??a.end_east);
 if([slat,slng,elat,elng].some(v=>v===null)||Math.abs(slat)>90||Math.abs(elat)>90||Math.abs(slng)>180||Math.abs(elng)>180) throw new Error('El camino no tiene coordenadas geográficas válidas en sus atributos. Guarda primero las coordenadas de inicio y fin.');
 return {type:'MultiLineString',coordinates:[[[slng,slat],[elng,elat]]]};
}
function roadExpectedLengthMeters(road){
 const a=road?.attributes||{};
 const start=Number(road?.intervention_start_km??a.km_start);
 const end=Number(road?.intervention_end_km??a.km_end);
 if(Number.isFinite(start)&&Number.isFinite(end)&&end>start)return (end-start)*1000;
 const official=Number(road?.official_length_m);
 if(Number.isFinite(official)&&official>0)return official;
 return null;
}
function assertRoadRebuildLength(result,target){
 if(target===null)return;
 const actual=Number(result?.length_m),tolerance=Math.max(target*.03,50);
 if(!Number.isFinite(actual)||Math.abs(actual-target)>tolerance)throw new Error(`La ruta calculada (${Number.isFinite(actual)?(actual/1000).toFixed(3):'sin longitud'} km) no cumple la longitud objetivo de ${(target/1000).toFixed(3)} km. No se acepta como reconstrucción válida.`);
}
async function saveRoad(){
 const f=$('#geoRoadForm');if(!f.reportValidity())return;
 const c=sb(),src=S.pendingRoadSource;
 let operatorPoints=null,attributes={};
 const coordinateText=$('#grCaptureCoordinates')?.value.trim()||'';
 if(coordinateText){try{operatorPoints=roadCaptureParse(coordinateText)}catch(e){toast('Revisa el trazado: '+e.message);return}}
 if(operatorPoints){
  try{
   const start=roadCaptureReadEndpoint('Start'),end=roadCaptureReadEndpoint('End');
   if(operatorPoints.length<2)throw new Error('El trazado debe contener al menos inicio y fin.');
   const startGap=roadCaptureDistance(operatorPoints[0],start),endGap=roadCaptureDistance(operatorPoints[operatorPoints.length-1],end);
   if(startGap>3||endGap>3)throw new Error(`El trazado debe coincidir con las coordenadas declaradas. Diferencia: inicio ${startGap.toFixed(1)} m, fin ${endGap.toFixed(1)} m.`);
   operatorPoints[0]=start;operatorPoints[operatorPoints.length-1]=end;
  }catch(e){toast('Revisa coordenadas inicio/fin: '+e.message);return}
 }
 if(src){try{attributes=src.attributes||{};}catch(e){toast('No se pueden leer los atributos de origen: '+e.message);return;}}
 const endpointValues=['#grStartLat','#grStartLng','#grEndLat','#grEndLng'].map(sel=>$(sel).value);
 if(endpointValues.some(v=>v==='')){toast('Completa las coordenadas de inicio y fin.');return;}
 const kmStartRaw=$('#grKmStart').value,kmEndRaw=$('#grKmEnd').value;
 const kmStart=kmStartRaw===''?null:Number(kmStartRaw),kmEnd=kmEndRaw===''?null:Number(kmEndRaw);
 if(kmStart===null||kmEnd===null||!Number.isFinite(kmStart)||!Number.isFinite(kmEnd)){toast('Completa los kilómetros de inicio y fin.');return;}
 if(kmEnd<=kmStart){toast('El kilómetro de término debe ser mayor que el de inicio.');return;}
 let geographicStart,geographicEnd;
 try{geographicStart=inputCoordinate($('#grStartLat').value,$('#grStartLng').value);geographicEnd=inputCoordinate($('#grEndLat').value,$('#grEndLng').value)}catch(e){toast('Coordenadas de inicio/fin: '+e.message);return}
 const existingRoad=S.editRoad?S.roads.find(x=>x.id===S.editRoad):null;
 const baseAttributes={...(existingRoad?.attributes||{}),...(src?.attributes||attributes||{})};
 const roadAttributes={...baseAttributes,route_number:$('#grRouteNumber').value.trim(),ruta_numero:$('#grRouteNumber').value.trim(),start_north:geographicStart[0],start_east:geographicStart[1],end_north:geographicEnd[0],end_east:geographicEnd[1],coordinate_reference_system:coordinateMode()==='utm'?'WGS84 / UTM':'WGS84 / Geographic',coordinate_epsg:coordinateMode()==='utm'?(selectedUtmZone()===18?32718:32719):4326,utm_zone:coordinateMode()==='utm'?selectedUtmZone():null,utm_hemisphere:coordinateMode()==='utm'?'S':null,start_latitude:geographicStart[0],start_longitude:geographicStart[1],end_latitude:geographicEnd[0],end_longitude:geographicEnd[1],...(coordinateMode()==='utm'?{start_northing_m:Number($('#grStartLat').value),start_easting_m:Number($('#grStartLng').value),end_northing_m:Number($('#grEndLat').value),end_easting_m:Number($('#grEndLng').value)}:{}),institutional_road_role:$('#grRoadRole').value.trim()||null,contracting_modality:$('#grContractMode').value,network_type:$('#grNetworkType').value,km_start:kmStart,km_end:kmEnd,...(operatorPoints?{operator_trace:{type:'LineString',coordinates:operatorPoints.map(([lat,lng])=>[lng,lat]),captured_at:new Date().toISOString(),capture_method:ROAD_CAPTURE.method,point_count:operatorPoints.length,start_coordinate:operatorPoints[0],end_coordinate:operatorPoints[operatorPoints.length-1]}}:{})};
 const institutional={road_role:$('#grRoadRole').value.trim()||null,contracting_modality:$('#grContractMode').value,road_network_type:$('#grNetworkType').value,intervention_start_km:kmStart,intervention_end_km:kmEnd};
 const payload={organization_id:S.org.id,project_id:S.projectId,code:$('#grCode').value.trim(),name:$('#grName').value.trim(),road_type:$('#grType').value,surface_type:$('#grSurface').value,length_m:null,attributes:roadAttributes,...institutional};
 if(src){payload.data_source='osm';payload.source_id=String(src.source_id||src.id||'');payload.attributes={...roadAttributes,source:'OSM / Geofabrik Chile',source_record_id:payload.source_id,source_geometry_type:src.geometry?.type||null};}
 const b=$('[data-road-action="save-road"]');if(b?.dataset.busy==='1')return;if(b){b.disabled=true;b.dataset.busy='1';b.textContent='Guardando y reconstruyendo…';}
 let insertedId=null,reconstructionApplied=false;
 try{
  const coordinateSeed={type:'MultiLineString',coordinates:[[[geographicStart[1],geographicStart[0]],[geographicEnd[1],geographicEnd[0]]]]};
  if(S.editRoad){
   const {error}=await c.from('roads').update({code:payload.code,name:payload.name,road_type:payload.road_type,surface_type:payload.surface_type,length_m:null,geom:coordinateSeed,attributes:payload.attributes,road_role:payload.road_role,contracting_modality:payload.contracting_modality,road_network_type:payload.road_network_type,intervention_start_km:payload.intervention_start_km,intervention_end_km:payload.intervention_end_km,updated_at:new Date().toISOString()}).eq('id',S.editRoad).eq('organization_id',S.org.id).eq('project_id',S.projectId);
   if(error)throw error;insertedId=S.editRoad;
  }else{
   const {data:userData,error:userError}=await c.auth.getUser();if(userError)throw userError;
   const {data,error}=await c.from('roads').insert({...payload,geom:coordinateSeed,created_by:userData.user.id}).select('id').single();if(error)throw error;insertedId=data.id;
  }
  // La semilla espacial ahora refleja las coordenadas recién guardadas, no la geometría histórica.
  const {data:result,error:rebuildError}=await c.rpc('geotracia_rebuild_road_geometry_auto',{p_road_id:insertedId,p_apply:true});
  if(rebuildError)throw rebuildError;
  if(result?.status!=='applied'||result?.applied!==true)throw Error(result?.message||`El motor no confirmó la reconstrucción (estado: ${result?.status||'desconocido'}).`);
  assertRoadRebuildLength(result,roadExpectedLengthMeters({attributes:roadAttributes,intervention_start_km:kmStart,intervention_end_km:kmEnd,official_length_m:existingRoad?.official_length_m}));
  reconstructionApplied=true;
  roadCaptureStopGps();if(ROAD_CAPTURE.map){try{ROAD_CAPTURE.map.remove()}catch{}ROAD_CAPTURE.map=null;}
  $('#dialog').close();S.pendingRoadSource=null;
  toast(`Camino ${S.editRoad?'actualizado':'creado'} y geometría reconstruida: ${(Number(result.length_m)/1000).toFixed(3)} km.`);
  if(window.__geotraciaRoadsActive)await load();
  try{if(window.parent&&window.parent!==window)window.parent.postMessage({type:'geotracia:road-geometry-updated',projectId:S.projectId,roadId:insertedId},location.origin)}catch(e){console.warn('[GEOTRACIA] No se pudo notificar el mapa Global',e)}
 }catch(e){
  // Compensación: si la ruta no se pudo construir, se revierte el registro recién creado.
  // En edición se restaura el registro previo para no dejar atributos nuevos con geometría antigua.
  try{
   if(!reconstructionApplied&&insertedId&&!S.editRoad){const {error:rollbackError}=await c.from('roads').delete().eq('id',insertedId).eq('organization_id',S.org.id).eq('project_id',S.projectId);if(rollbackError)console.error('[GEOTRACIA] Falló la reversión del nuevo camino',rollbackError)}
   else if(!reconstructionApplied&&insertedId&&existingRoad){const restore={code:existingRoad.code,name:existingRoad.name,road_type:existingRoad.road_type,surface_type:existingRoad.surface_type,length_m:existingRoad.length_m,geom:existingRoad.geom,attributes:existingRoad.attributes,road_role:existingRoad.road_role,contracting_modality:existingRoad.contracting_modality,road_network_type:existingRoad.road_network_type,intervention_start_km:existingRoad.intervention_start_km,intervention_end_km:existingRoad.intervention_end_km,updated_at:existingRoad.updated_at};const {error:rollbackError}=await c.from('roads').update(restore).eq('id',insertedId).eq('organization_id',S.org.id).eq('project_id',S.projectId);if(rollbackError)console.error('[GEOTRACIA] Falló la reversión de la edición',rollbackError)}
  }catch(rollbackError){console.error('[GEOTRACIA] Error durante compensación',rollbackError)}
  toast('No se completó la operación: '+errMsg(e));console.error('[GEOTRACIA] Guardar/reconstruir camino falló',e);
  if(window.__geotraciaRoadsActive)await load();
 }finally{if(b){b.disabled=false;delete b.dataset.busy;b.textContent=S.editRoad?'Guardar cambios':'Crear camino';}}
}
async function rebuildRoadGeometry(id){
 const road=S.roads.find(r=>r.id===id);if(!road)return;
 const c=sb();if(!c)return toast('Supabase no está disponible.');
 const buttons=[...document.querySelectorAll(`[data-road-rebuild="${CSS.escape(id)}"], [data-road-action="rebuild-selected"]`)];
 if(buttons.some(b=>b.dataset.busy==='1'))return;
 buttons.forEach(b=>{b.dataset.busy='1';b.disabled=true;});
 try{
  const t=$('#toast');if(t){t.classList.remove('show');t.textContent='';}
  const seed=roadRebuildSeedFromAttributes(road);
  const {error:seedError}=await c.from('roads').update({geom:seed,updated_at:new Date().toISOString()}).eq('id',id).eq('organization_id',S.org.id).eq('project_id',S.projectId);
  if(seedError)throw seedError;
  const {data:result,error}=await c.rpc('geotracia_rebuild_road_geometry_auto',{p_road_id:id,p_apply:true});
  if(error)throw error;
  if(result?.status!=='applied'||result?.applied!==true)throw Error(result?.message||`La reconstrucción no fue aplicada (estado: ${result?.status||'desconocido'}).`);
  assertRoadRebuildLength(result,roadExpectedLengthMeters(road));
  if(S.roadPreviewLayer&&S.roadMap){S.roadMap.removeLayer(S.roadPreviewLayer);S.roadPreviewLayer=null;}
  await load();
  toast(`Geometría reconstruida correctamente: ${(Number(result.length_m)/1000).toFixed(3)} km.`);
  try{if(window.parent&&window.parent!==window)window.parent.postMessage({type:'geotracia:road-geometry-updated',projectId:S.projectId,roadId:id},location.origin)}catch(e){console.warn('[GEOTRACIA] No se pudo notificar la actualización del mapa',e)}
 }catch(e){
  try{if(road?.geom){const {error:restoreError}=await c.from('roads').update({geom:road.geom}).eq('id',id).eq('organization_id',S.org.id).eq('project_id',S.projectId);if(restoreError)console.error('[GEOTRACIA] No se pudo restaurar la geometría anterior',restoreError)}}catch(restoreError){console.error('[GEOTRACIA] Error restaurando geometría anterior',restoreError)}
  console.error('[GEOTRACIA] Reconstrucción automática fallida',e);dlg('Reconstrucción no completada',`<div class="note">${esc(errMsg(e))}</div>`,`<button class="btn" data-close>Cerrar</button>`);
 }
 finally{buttons.forEach(b=>{b.disabled=false;delete b.dataset.busy;});}
}
async function saveSegment(){let f=$('#geoSegmentForm');if(!f.reportValidity())return;let start=Number($('#gsStart').value),end=Number($('#gsEnd').value);if(end<=start){toast('La progresiva final debe ser mayor que la inicial.');return}let c=sb(),payload={organization_id:S.org.id,project_id:S.projectId,road_id:$('#gsRoad').value,code:$('#gsCode').value.trim(),start_km:start,end_km:end,condition:$('#gsCondition').value};let b=$('[data-road-action="save-segment"]');b.disabled=true;try{let out;if(S.editSegment)out=await c.from('segments').update({road_id:payload.road_id,code:payload.code,start_km:start,end_km:end,condition:payload.condition,updated_at:new Date().toISOString()}).eq('id',S.editSegment).eq('organization_id',S.org.id).eq('project_id',S.projectId);else{let {data,error}=await c.auth.getUser();if(error)throw error;out=await c.from('segments').insert({...payload,created_by:data.user.id})}if(out.error)throw out.error;$('#dialog').close();toast(S.editSegment?'Tramo actualizado.':'Tramo guardado en Supabase.');await load()}catch(e){toast(errMsg(e));b.disabled=false}}
async function delRoad(id){let r=S.roads.find(x=>x.id===id);if(!r||!confirm(`¿Eliminar ${r.code} y sus tramos asociados? Esta acción no se puede deshacer.`))return;try{let {error}=await sb().from('roads').delete().eq('id',id).eq('organization_id',S.org.id).eq('project_id',S.projectId);if(error)throw error;toast('Camino eliminado.');await load()}catch(e){toast(errMsg(e))}}
async function delSegment(id){let s=S.segments.find(x=>x.id===id);if(!s||!confirm(`¿Eliminar el tramo ${s.code}? Esta acción no se puede deshacer.`))return;try{let {error}=await sb().from('segments').delete().eq('id',id).eq('organization_id',S.org.id).eq('project_id',S.projectId);if(error)throw error;toast('Tramo eliminado.');await load()}catch(e){toast(errMsg(e))}}
function activate(){window.__geotraciaRoadsActive=true;document.body.classList.add('geo-roads-view');document.querySelectorAll('[data-go]').forEach(x=>x.classList.toggle('active',x.dataset.go==='caminos'));load()}
function deactivate(){window.__geotraciaRoadsActive=false;document.body.classList.remove('geo-roads-view')}
document.addEventListener('click',e=>{const cap=e.target.closest('[data-road-capture]');if(cap){e.preventDefault();e.stopImmediatePropagation();switch(cap.dataset.roadCapture){case'gps':roadCaptureStartGps();break;case'goto-coordinate':roadCaptureGoCoordinate();break;case'add-coordinate':roadCaptureAddCoordinate();break;case'add-start':roadCaptureAddEndpoint('start');break;case'add-end':roadCaptureAddEndpoint('end');break;case'undo':roadCaptureStopGps();ROAD_CAPTURE.points.pop();roadCaptureText();roadCaptureRender();break;case'reset':roadCaptureReset();break;case'apply':roadCaptureApplyText();break}return}},true);
document.addEventListener('click',e=>{let n=e.target.closest('[data-go="caminos"]');if(n){e.preventDefault();e.stopImmediatePropagation();activate();return}let sel=e.target.closest('[data-road-select]');if(sel&&!e.target.closest('[data-road-edit],[data-road-segments],[data-road-delete],[data-road-rebuild]')){e.preventDefault();e.stopImmediatePropagation();selectRoad(sel.dataset.roadSelect,true);return}let a=e.target.closest('[data-road-action]');if(a){e.preventDefault();e.stopImmediatePropagation();switch(a.dataset.roadAction){case'reload':load();break;case'show-all':selectRoad(null);break;case'rebuild-selected':if(S.selectedRoadId)rebuildRoadGeometry(S.selectedRoadId);else toast('Selecciona primero un camino en el mapa o en la tabla.');break;case'new-road':roadDialog();break;case'save-road':saveRoad();break;case'new-segment':segmentDialog();break;case'save-segment':saveSegment();break}return}let rebuild=e.target.closest('[data-road-rebuild]');if(rebuild){e.preventDefault();e.stopImmediatePropagation();rebuildRoadGeometry(rebuild.dataset.roadRebuild);return}let x=e.target.closest('[data-road-edit]');if(x){e.preventDefault();e.stopImmediatePropagation();roadDialog(S.roads.find(r=>r.id===x.dataset.roadEdit));return}x=e.target.closest('[data-road-segments]');if(x){e.preventDefault();e.stopImmediatePropagation();segmentDialog(null,x.dataset.roadSegments);return}x=e.target.closest('[data-road-delete]');if(x){e.preventDefault();e.stopImmediatePropagation();delRoad(x.dataset.roadDelete);return}x=e.target.closest('[data-segment-edit]');if(x){e.preventDefault();e.stopImmediatePropagation();segmentDialog(S.segments.find(s=>s.id===x.dataset.segmentEdit));return}x=e.target.closest('[data-segment-delete]');if(x){e.preventDefault();e.stopImmediatePropagation();delSegment(x.dataset.segmentDelete);return}let nav=e.target.closest('[data-go]');if(nav&&nav.dataset.go!=='caminos')deactivate()},true);
document.addEventListener('change',e=>{if(e.target.id==='grCoordSystem'||e.target.id==='grUtmZone'){updateCoordinateMode();if(ROAD_CAPTURE.points.length)roadCaptureText();return}if(e.target.id==='roadProject'){S.projectId=e.target.value;load();return}if(e.target.id==='roadSurfaceFilter'){S.surfaceFilter=e.target.value;refreshRoadMapStyles()}},true);window.__geoGlobalOpenNewRoad=async function(){try{await ensureRoadContext();S.pendingRoadSource=null;roadDialog(null,null);return true;}catch(error){toast(errMsg(error));console.error('[GEOTRACIA] No se pudo abrir el formulario Agregar camino:',error);return false;}};
window.addEventListener('geotracia:rvi-add-road',async event=>{try{await ensureRoadContext();const source=event.detail?.road;if(source){roadDialog(null,source);}else{S.pendingRoadSource=null;roadDialog(null,null);}}catch(error){toast(errMsg(error));console.error('[GEOTRACIA] Error en evento RVI:',error);}});
window.addEventListener('geotracia:global-rebuild-road',async event=>{try{const detail=event.detail||{};if(!detail.roadId||!detail.projectId)throw Error('Falta identificar el camino o el proyecto.');if(detail.organizationId&&S.org?.id!==detail.organizationId)S.org=null;if(S.projectId!==detail.projectId){S.projectId=detail.projectId;await load()}else{await ensureRoadContext()}if(detail.organizationId&&S.org.id!==detail.organizationId)throw Error('La organización del proyecto no coincide con la sesión activa.');const {data:road,error}=await sb().from('roads').select('id,organization_id,project_id,code,name,road_type,surface_type,length_m,official_length_m,geometry_length_m,road_role,contracting_modality,road_network_type,intervention_start_km,intervention_end_km,geom,data_source,attributes,created_at,updated_at').eq('id',detail.roadId).eq('organization_id',S.org.id).eq('project_id',S.projectId).maybeSingle();if(error)throw error;if(!road)throw Error('El camino no existe en el proyecto seleccionado o no tienes permiso para reconstruirlo.');S.roads=S.roads.filter(x=>x.id!==road.id).concat(road);await rebuildRoadGeometry(road.id)}catch(error){toast(errMsg(error));console.error('[GEOTRACIA] No se pudo iniciar la reconstrucción desde Global:',error);}});
window.addEventListener('geotracia:global-edit-road',async event=>{try{const detail=event.detail||{};if(!detail.roadId||!detail.projectId)throw Error('Falta identificar el camino o el proyecto.');if(detail.organizationId&&S.org?.id!==detail.organizationId)S.org=null;S.projectId=detail.projectId;await ensureRoadContext();if(detail.organizationId&&S.org.id!==detail.organizationId)throw Error('La organización del proyecto no coincide con la sesión activa.');const {data:road,error}=await sb().from('roads').select('id,organization_id,project_id,code,name,road_type,surface_type,length_m,official_length_m,geometry_length_m,road_role,contracting_modality,road_network_type,intervention_start_km,intervention_end_km,geom,data_source,attributes,created_at,updated_at').eq('id',detail.roadId).eq('organization_id',S.org.id).eq('project_id',S.projectId).maybeSingle();if(error)throw error;if(!road)throw Error('El camino no existe en el proyecto seleccionado o no tienes permiso para editarlo.');S.roads=S.roads.filter(x=>x.id!==road.id).concat(road);S.pendingRoadSource=null;roadDialog(road,null);}catch(error){toast(errMsg(error));console.error('[GEOTRACIA] No se pudo abrir la edición del camino desde Global:',error);}});
window.addEventListener('geotracia:session',()=>{if(window.__geotraciaRoadsActive)load()});if(location.hash==='#caminos')activate();
})();
