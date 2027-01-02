'use strict';
// Standalone family album. The key stays in the URL fragment. Only numbered
// encrypted files are fetched. No cookies, analytics, or server-side form.
(async function(){
 const $=id=>document.getElementById(id);
 const main=$('ta'),panel=$('unlock'),entry=$('pass'),button=$('open'),status=$('status');
 const utf=new TextEncoder(),plain=new TextDecoder();
 const cache=new Map(),loaded=new Set();
 let session,opening=false,vol,invitation,viewer;
 async function unseal(name){
  if(!/^(?:book|film|\d{3})\.bin$/.test(name))throw Error('Entry');
  const response=await fetch('./media/'+name+(name==='book.bin'?'?v=32bef74b4236e74d':name==='film.bin'?'?v=81eefbe27d240bca':''),{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache',redirect:'error'});
  if(!response.ok)throw Error('Unavailable');
  const block=new Uint8Array(await response.arrayBuffer());
  return crypto.subtle.decrypt({name:'AES-GCM',iv:block.subarray(0,12),additionalData:utf.encode('album/1/'+name),tagLength:128},session,block.subarray(12));
 }
 function unbox(name,mime){
  if(!cache.has(name)){
   cache.set(name,unseal(name).then(buf=>URL.createObjectURL(new Blob([buf],{type:mime}))).catch(err=>{cache.delete(name);throw err}));
  }
  return cache.get(name)
 }
 async function photograph(im){
  if(!im.isConnected||im.getAttribute('src')||im.dataset.pending)return;
  const filename=im.dataset.photo;
  im.dataset.pending='yes';
  try{
   const src=await unbox(filename,'image/jpeg');
   if(im.isConnected){im.src=src;im.alt=im.dataset.text||im.alt;im.removeAttribute('data-broken')}
  }catch{
   im.dataset.text=im.dataset.text||im.alt;im.alt='Picture unavailable. Tap to retry.';im.setAttribute('data-broken','');
  }finally{delete im.dataset.pending}
 }
 async function movie(video,note){
  try{
   let u=await unbox('film.bin','video/mp4');if(!video.isConnected)return;
   video.src=u;note.textContent='3 minutes 31 seconds · Silent film';
   video.onerror=()=>{note.textContent='This browser can’t play the film. Try opening the invitation in Safari or Chrome.'};
   video.play().catch(()=>{if(video.isConnected)note.textContent='Press play to start the film. Silent · 3 min 31 sec'})
  }catch{
   if(note.isConnected)note.textContent='The film couldn’t load. Check the connection, then reopen the film.'
  }
 }
 function watch(){
  const look=window.IntersectionObserver?new IntersectionObserver(changes=>{
   for(let c of changes)if(c.isIntersecting){look.unobserve(c.target);photograph(c.target)}
  },{rootMargin:'275px'}):null;
  const inspect=el=>{
   if(!el||el.nodeType!==1)return;
   const imgs=el.matches('img[data-photo]')?[el]:el.querySelectorAll('img[data-photo]');
   for(let im of imgs)if(!im.src){
     if(look&&im.closest('.tm-shelf'))look.observe(im);else photograph(im)
   }
  };
  const obs=new MutationObserver(ms=>{for(let m of ms){for(let el of m.addedNodes)inspect(el);if(look)for(let el of m.removedNodes)if(el.nodeType===1){if(el.matches('img[data-photo]'))look.unobserve(el);for(let im of el.querySelectorAll('img[data-photo]'))look.unobserve(im)}}});
  obs.observe(main,{childList:true,subtree:true});inspect(main);
  main.addEventListener('click',ev=>{if(ev.target.matches('img[data-broken]')){ev.preventDefault();ev.stopPropagation();photograph(ev.target)}},true)
 }
 function tools(){
  main.insertAdjacentHTML('beforeend','<footer id="tools"><span id="lmsg" role="status">Please keep the full link in the family.</span><span class="choice"><button type="button" id="copyinvite">Copy family link</button><button type="button" id="lock">Close album</button></span></footer>');
  $('copyinvite').onclick=async()=>{
    try{await navigator.clipboard.writeText(invitation);$('lmsg').textContent='Copied. Anyone with this link can open the album.'}
    catch{$('lmsg').textContent='Copy the complete address from your browser, including the code after #.'}
  };
  $('lock').onclick=()=>{
    history.replaceState(null,'',location.pathname);location.reload()
  }
 }
 function promptUser(msg){
  if(msg)status.textContent=msg;panel.hidden=false;button.disabled=false;entry.value='';opening=false;
 }
 async function open(raw){
  if(opening)return;
  const end=raw.trim().split('#').pop().trim(),[code,suffix='']=end.split('/');
  const jump=/^(?:\d{1,3}[A-Z]?|tree|cone|(?:cone|ancestry)\d{1,3}-\d{1,3}|desk\d{0,2}|plates\d{3}|questions|p\d{1,3}|q\d{1,2}|stories|photos|b\d{1,3}|link\d{1,3}-\d{1,3}|life\d{4}|research|updates|walk|case\d{1,3}|log|ideas|checks\d{1,3}|fan\d{1,3}|refs\d{1,3}|sources|source\d{1,3})$/.test(suffix)?suffix:'';
  if(!/^(?:F2-)?[A-Za-z0-9_-]{43}$/.test(code)){promptUser(code?'That code looks incomplete. Copy the whole link from your invitation.':'');return}
  if(!window.isSecureContext||!window.crypto?.subtle){promptUser('Please open the full link in a current browser using https.');return}
  opening=true;button.disabled=true;panel.hidden=true;
  status.textContent='Opening the family album…';
  try{
   const shared=code.length===46;
   const encoded=shared?code.slice(3):code;
   const rawBytes=Uint8Array.from(atob(encoded.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
   try{
    if(shared){
     const wrapped=Uint8Array.from(atob('Xrdgtw7QILCCllx8cCa0AhGuuoH4WldtnxNThoct+5ZT1mYzv1qYSA=='),c=>c.charCodeAt(0));
     const wrapper=await crypto.subtle.importKey('raw',rawBytes,'AES-KW',false,['unwrapKey']);
     session=await crypto.subtle.unwrapKey('raw',wrapped,wrapper,'AES-KW','AES-GCM',false,['decrypt']);
    }else session=await crypto.subtle.importKey('raw',rawBytes,'AES-GCM',false,['decrypt']);
   }finally{rawBytes.fill(0)}
   vol=JSON.parse(plain.decode(await unseal('book.bin')));
   if(vol.formatVersion!==3)throw Error('Version');
  }catch(err){
    session=null;
    promptUser(err.name==='OperationError'?'The code didn’t open this album. Try the complete link again.':'The album couldn’t be opened. Check your internet connection and try again.');return
  }
  entry.value='';invitation=location.origin+location.pathname+'#'+code;
  history.replaceState(null,'',location.pathname+'#'+code+(jump?'/'+jump:''));document.title=vol.uiTitle;
  const assets=vol.assets;delete vol.assets;
  vol.web={film:movie,reply:vol.reply,share:async(suffix,el)=>{
    if(!/^(?:\d{1,3}[A-Z]?|tree|cone|(?:cone|ancestry)\d{1,3}-\d{1,3}|desk\d{0,2}|plates\d{3}|questions|p\d{1,3}|q\d{1,2}|stories|photos|b\d{1,3}|link\d{1,3}-\d{1,3}|life\d{4}|research|updates|walk|case\d{1,3}|log|ideas|checks\d{1,3}|fan\d{1,3}|refs\d{1,3}|sources|source\d{1,3})$/.test(suffix))return;
    const value=invitation+'/'+suffix;
    try{await navigator.clipboard.writeText(value);el.textContent='Link copied · family only'}
    catch{const field=document.createElement('input');field.setAttribute('aria-label','Family link to copy');field.readOnly=true;field.value=value;el.after(field);el.textContent='Copy the selected link';field.select()}
   }};delete vol.reply;
  try{viewer=mountAlbum(main,vol,assets,null);watch();tools();if(jump)viewer.openEntry(jump)}
  catch(e){main.textContent='This browser couldn’t display the album. Please open your invitation in an up-to-date browser.';throw e}
 }
 button.onclick=()=>open(entry.value);
 entry.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();open(entry.value)}};
 window.addEventListener('hashchange',()=>{if(viewer)location.reload();else open(location.hash)});
 await open(location.hash);
})();

function mountAlbum(root,db,images,inside) {
 const {events:E,places:P,names:N,outlines:G,labels:B,colours:C,tour,stories:S,titles:T}=db;
 const priv=!!inside, qs=t=>root.querySelector(t), get=id=>qs('#tm-'+id);
 const es=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’‘']/g,'').replace(/[^a-z0-9\u0400-\u04ff]+/g,' ').trim();
 const ls=(a,fn)=>a.map(fn).join(''), pad=x=>String(x).padStart(2,'0'), as=(v,t)=>'<option value="'+es(v)+'">'+es(t)+'</option>';
 const action=(key,tx,cl='',title='')=>'<button type="button" data-do="'+es(key)+'" class="'+cl+'"'+(title?' aria-label="'+es(title)+'" title="'+es(title)+'"':'')+'>'+tx+'</button>';
 const jump=(key,tx)=>'<a href="#'+es(key)+'">'+es(tx)+'</a>';
 const opts=(name,text,options,cl='')=>'<label class="tm-field '+cl+'"><span>'+text+'</span><select id="tm-'+name+'">'+options+'</select></label>';
 const loc=k=>P[k].title, age=e=>e.d+(e.q?' (TBC)':''), sn=(n)=>'Story '+pad(n), docTitle=k=>priv?inside.titles[k].title:T[k];
 const nl=Object.keys(N).sort((a,b)=>N[a].localeCompare(N[b],'en-GB'));
 const towns=Object.keys(P).sort((a,b)=>loc(a).localeCompare(loc(b),'en-GB'));
 const by=(arr,fun)=>arr.map(fun).join(' · ');
 // The timeline is chronological. IDs stay fixed so an older family link keeps its destination.
 const eventIndex=new Map(E.map((e,i)=>[e.id,i]));
 const item=id=>E[eventIndex.get(Number(id))];
 const positionOfEvent=e=>eventIndex.get(e.id);
 const eventStep=(e,delta)=>E[Math.max(0,Math.min(E.length-1,positionOfEvent(e)+delta))].id;
 const atTimelineEnd=e=>e===E[E.length-1];
 const sv=Object.fromEntries(E.map(e=>[e.id,norm([e.id,e.d,e.h,e.b,loc(e.p),P[e.p].aliases||'',e.o&&loc(e.o),e.k,...e.w.map(i=>N[i]),...e.s].join(' '))]));
 const heading=priv?'Family map':db.ui[0];
 const label=priv?db.ui[1]:'Family album  ·  1799–2026';
 const booklet=priv?'':action('index','All '+S.length+' stories')+action('idpics','Photographs to identify')+action('note:general',db.ui[2],'tm-deep');
 const defaultMain='<div class="tm-top"><div><div class="tm-label">'+label+'</div><h1>'+heading+'</h1></div><div class="tm-wrap tm-quick">'+booklet+'</div></div>';
 const areas={auto:'Follow',gb:'Britain',ldn:'London',eu:'Europe',world:'World'};
 const filters=opts('section','Follow',as('tour','Short tour · '+tour.length)+as('all','All '+E.length+' entries')+ls(Object.entries(B),([k,v])=>as(k,v)))+
 opts('who','Person',as('','Everyone')+ls(nl,k=>as(k,N[k])))+
 opts('town','Place',as('','Everywhere')+ls(towns,k=>as(k,loc(k))))+
 '<label class="tm-check"><input type="checkbox" id="tm-tbc" checked> Include TBC</label>'+action('clear','Reset','tm-text');
 const keys=ls(Object.entries(areas),([k,name])=>action('view:'+k,name,'tm-frame'));
 root.innerHTML='<section class="tm" aria-label="Family map">'+defaultMain+
 '<div class="tm-filter">'+filters+'</div>'+
 '<div class="tm-bed"><div class="tm-left"><div class="tm-controls"><button id="tm-play" type="button" data-do="play" class="tm-play">▶ &nbsp;Play</button>'+
 '<button type="button" id="tm-prev" class="tm-step" data-do="prev" aria-label="Previous entry">‹</button><button type="button" id="tm-next" class="tm-step" data-do="next" aria-label="Next entry">›</button>'+
 '<label class="tm-scale"><span class="tm-rs">Move through the years</span><input aria-label="Year" type="range" id="tm-year" min="1799" max="2026" step="1"></label>'+
 opts('speed','Speed',as('1','1×')+as('2','2×')+as('3','3×')+as('0.5','½×'),'tm-speed')+'</div>'+
 '<div class="tm-board" id="tm-board"><div class="tm-surface" id="tm-geo"></div><div id="tm-stamp"></div><div class="tm-zoom">'+action('in','+','','Zoom in')+action('out','−','','Zoom out')+action('centre','⌖','','Centre on this entry')+'</div></div>'+
 '<div class="tm-views" aria-label="Map area">'+keys+'<label class="tm-traces"><input type="checkbox" id="tm-trail" checked> Earlier paths</label></div></div>'+
 '<div class="tm-right"><div id="tm-card" aria-live="off"></div></div></div>'+
 '<div class="tm-key"><span><i class="tm-spot"></i>Selected entry</span><span><i class="tm-old"></i>Earlier</span><span><i class="tm-new"></i>Later</span><span><i class="tm-tent"></i>TBC</span><span class="tm-extra">Lines join places in the same person’s story. They don’t give the route.</span></div>'+
 '<div class="tm-start"><div><h2 id="tm-count">Places and dates</h2><div id="tm-hint"></div></div><label><span class="tm-rs">Search all the map entries</span><input id="tm-find" placeholder="Search the map" type="search"></label></div>'+
 '<div id="tm-stops"></div>'+
 '<div class="tm-notes"><div><strong>Reading the map</strong><p>Dots stand for towns or districts. Rings with a soft edge cover a wider area. A letter has a place of origin, even when its recipient never went there. The map includes work, weddings, visits, and journeys as well as homes.</p><p>‘TBC’ means the date, place, or identification still needs checking. A year on the slider stands for the period on the card. If we only know a range, the order of events within it is uncertain.</p></div>'+
 db.ui[3]+(priv?jump('sources','Full list of sources')+' &nbsp; '+jump('evidence','Questions for the family'):action('credits','Sources and picture credits','tm-text'))+'</p></div></div>'+
 '<div class="tm-fine">Maps drawn from Natural Earth, GeoNames (CC BY 4.0, generalised), and the London Datastore via Vega (Open Government Licence). Contains National Statistics data © Crown copyright and database right 2015. Contains Ordnance Survey data © Crown copyright and database right 2015. Modern outlines. The Thames is drawn approximately.<br>Private family copy &nbsp;·&nbsp; 28 December 2026</div>'+
 '<div class="tm-rs" id="tm-reader" aria-live="polite"></div>'+
 (priv?'':'<dialog class="tm-dlg" id="tm-dialog" aria-labelledby="tm-title"><div class="tm-bar" id="tm-bar"></div><div id="tm-content"></div></dialog>')+'</section>';
 const field=['section','who','town','tbc','find','year','speed','trail','play','prev','next','stamp','geo','board','card','count','hint','stops','reader','content','dialog','bar'].reduce((o,k)=>(o[k]=get(k),o),{});
 let timer=0, view='auto', pos=0, current=null, active=[], remembered=[], state=null, userBox=null, atEnd=false, started=false, drag=null, small=0, stopScroll=0;
 const reduced=window.matchMedia('(prefers-reduced-motion:reduce)').matches;
 const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
 const trim=x=>+x.toFixed(1);
 const sizes={gb:[-1.53,52.23,6.96,3.96,0.612],ldn:[-.177,51.497,.696,.308,.623],eu:[8.6,49.35,30,14.6,.643],world:[14,10,315,132,.86],usa:[-113.5,37.4,25.5,11.4,.787]};
 function auto(e){
  const k=P[e.p],zones=[k.zone,...(e.o?[P[e.o].zone]:[])];
  if(zones.every(v=>v==='ldn'))return 'ldn';
  if(zones.every(v=>v==='world')&&[e.p,e.o].every(v=>!v||P[v].xy[0]<-95))return 'usa';
  if(zones.includes('world'))return 'world';
  if(zones.includes('eu'))return 'eu';
  return 'gb'
 }
 function projection(f,w,h){
  let [cx,cy,xSpan,ySpan,fac]=f;
  let sc=Math.min((w-48)/(xSpan*fac),(h-52)/ySpan);
  const point=([x,y])=>[trim(w/2+(x-cx)*sc*fac),trim(h/2+(cy-y)*sc)];
  return {point,sc,fac,cx,cy};
 }
 const baseCache=new Map();
 function base(which,box,w,h,f){
  const {point,sc,fac,cx,cy}=f, key=which+'|'+box.join()+'|'+w+'x'+h;
  if(baseCache.has(key))return baseCache.get(key);
  const land=which==='ldn'?G.borough:which==='gb'?G.gb:G.world;
  const outline=which==='ldn'?'#d2d2bc':'#91b1a8';
  const bg=which==='ldn'?'#e7ead8':'#cee4e4';
  const path=a=>'M'+a.map(p=>point(p).join(',')).join('L');
  let svg='<rect width="100%" height="100%" fill="'+bg+'"/>';
  const grid=which==='ldn'?.05:which==='gb'?1:which==='world'?15:5;
  for(let lat=-90;lat<=90;lat+=grid){
   if(Math.abs(lat-cy)*sc>h/2)continue;
   svg+='<path d="M0 '+point([0,lat])[1]+'h'+w+'" stroke="#79a39f" opacity=".23" stroke-dasharray="1 5"/>'
  }
  for(let lng=-180;lng<=180;lng+=grid){
   if(Math.abs(lng-cx)*sc*fac>w/2)continue;
   svg+='<path d="M'+point([lng,0])[0]+' 0v'+h+'" stroke="#79a39f" opacity=".23" stroke-dasharray="1 5"/>'
  }
  let all='';
  for(const [name,shapes] of Object.entries(land)){
   let d='';
   for(const cs of shapes){
    if(cs._bb===undefined){
     const xs=cs.map(z=>z[0]),ys=cs.map(z=>z[1]);
     cs._bb=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)]
    }
    const [x0,x1,y0,y1]=cs._bb;
    if((x0-cx)*sc*fac>w/2+1||(x1-cx)*sc*fac< -w/2-1||(y0-cy)*sc>h/2+1||(y1-cy)*sc< -h/2-1)continue;
    d+=path(cs)+'Z'
   }
   if(d)all+='<path d="'+d+'" fill="'+(which==='ldn'?'#f5f1df':name==='Wales'?'#e6ecd7':'#f4f1df')+'"/>'
  }
  svg+='<g stroke="'+outline+'" stroke-width=".8" stroke-linejoin="round">'+all+'</g>';
  if(which==='ldn')svg+='<path d="'+path(G.thames)+'" fill="none" stroke="#86babe" stroke-width="'+Math.max(3.7,sc*.0031)+'" stroke-linejoin="round"/>';
  if(which==='gb')svg+='<g stroke="#a6cdcd" stroke-width=".95" fill="none">'+ls(G.river,a=>'<path d="'+path(a)+'"/>')+'</g>';
  const labels={gb:[[-3.66,52.18,'WALES'],[-1.01,52.93,'ENGLAND'],[1.53,51.13,'Channel'],[-4.53,53.87,'Irish Sea'],[2.11,53.36,'North Sea']],ldn:[[-.295,51.53,'WEST LONDON'],[-.028,51.567,'NORTH LONDON'],[-.097,51.417,'SOUTH LONDON'],[-.242,51.462,'Thames']],eu:[[-2.5,53.65,'BRITAIN'],[2.02,47.08,'FRANCE'],[10.2,51.05,'GERMANY'],[20.8,52.42,'POLAND'],[15.68,47.52,'AUSTRIA'],[21.24,43.45,'SERBIA'],[3.07,54.66,'North Sea']],world:[[-101,52,'CANADA'],[-90,35,'USA'],[-52,-12,'BRAZIL'],[-37,29,'North Atlantic'],[-15,-19,'South Atlantic'],[12,19,'AFRICA'],[15,56,'EUROPE']],usa:[[-117.5,39.7,'NEVADA'],[-111.4,40.5,'UTAH'],[-111.5,34.8,'ARIZONA'],[-105.8,37.5,'COLORADO'],[-121.7,36,'CALIFORNIA']]};
  if(!userBox)for(let [x,y,txt]of labels[which]){
   let [u,v]=point([x,y]);if(w<565||u<64||u>w-64||v<22||v>h-24||txt==='Thames'||u<154&&v<85)continue;
   const sea=/[a-z]/.test(txt);
   svg+='<text x="'+u+'" y="'+v+'" text-anchor="middle" style="font:'+(sea?'italic 13px Georgia,serif':'600 '+(w<490?'9':'10.5')+'px Segoe UI,sans-serif')+';letter-spacing:'+(sea?'.3':'1.25')+'px;fill:'+(sea?'#497c84':'#73866d')+'">'+txt+'</text>'
  }
  svg+='<g transform="translate('+(w-29)+' 28)" fill="#325c59"><path d="M0 -8l-5 17l5 -5l5 5z"/><text y="-11" text-anchor="middle" style="font:bold 9px sans-serif;fill:#325c59">N</text></g>';
  if(baseCache.size>7)baseCache.clear();
  baseCache.set(key,svg);return svg
 }
 function draw(animate=false){
  if(!current)return;
  const w=Math.round(field.board.clientWidth)||700,h=Math.round(field.board.clientHeight)||435;
  const which=view==='auto'?auto(current):view, box=userBox||sizes[which], f=projection(box,w,h);
  state={...f,box,w,h,which};field.geo.classList.toggle('isZoomed',!!userBox);
  const at=k=>f.point(P[k].xy),inBox=([x,y],r=7)=>x>=r&&x<=w-r&&y>=r&&y<=h-r;
  const now=current,clr=C[now.g],first=now.o,place=now.p,target=at(place),origin=first?at(first):null;
  const locs=new Map();
  for(const e of active)if(!locs.has(e.p))locs.set(e.p,e);
  let bits=base(which,box,w,h,f);
  const circle=(xy,r,fill,extra='')=>'<circle cx="'+xy[0]+'" cy="'+xy[1]+'" r="'+r+'" fill="'+fill+'" '+extra+'/>';
  const curve=(a,b)=>{
   const l=dist(a,b),s=Math.min(48,l*.23),i=a[0]<=b[0]?1:-1;
   return 'M'+a.join(' ')+'Q'+trim((a[0]+b[0])/2+i*s*(b[1]-a[1])/Math.max(1,l))+' '+trim(Math.max(6,(a[1]+b[1])/2-i*s*(b[0]-a[0])/Math.max(1,l)))+' '+b.join(' ')
  };
  let earlier='';
  for(const e of active){
   if(positionOfEvent(e)>=positionOfEvent(now))break;
   if(!field.trail.checked||!e.o)continue;
   const a=at(e.o),b=at(e.p);
   if(dist(a,b)<9||!(inBox(a)&&inBox(b)))continue;
   earlier+='<path d="'+curve(a,b)+'" fill="none" stroke="'+C[e.g]+'" stroke-width="1.6" stroke-opacity=".33" '+(e.q?'stroke-dasharray="3 4"':'')+'/>'
  }
  bits+=earlier;
  if(origin&&inBox(origin)&&inBox(target)&&dist(origin,target)>5){
   const d=curve(origin,target);
   bits+='<path d="'+d+'" fill="none" stroke="#fffdf7" stroke-width="5"/><path d="'+d+'" fill="none" stroke="'+clr+'" stroke-width="2.4" '+(now.q?'stroke-dasharray="4 5"':'')+'/>';
   if(animate&&!reduced)bits+='<circle fill="'+clr+'" stroke="white" stroke-width="2" r="6.2"><animateMotion dur="'+Math.min(2.4,2.1/Number(field.speed.value))+'s" fill="freeze" path="'+d+'"/></circle>'
  }
  let boxes=[[0,0,w>410?130:110,56],[w-45,0,w,46],[w-59,h-146,w,h]];
  const flag=(k,xy,selected,from,sub=false)=>{
   const [x,y]=xy, nm=loc(k),lw=Math.min(w-24,Math.round((w<440?6.45:7.05)*nm.length+25)),lh=sub?21:25;
   const choices=[[x+14,y-lh/2],[x-lw-14,y-lh/2],[x-lw/2,y-17-lh],[x-lw/2,y+16],[x-lw,y+19],[x,y-15-lh],[x-lw/2,y+36],[x-lw/2,y-44-lh]];
   let chosen=null;
   for(let [left,top] of choices){
    const l=Math.max(5,Math.min(left,w-lw-5)),t=top;
    if(t<4||t+lh>h-4||boxes.some(([x0,y0,x1,y1])=>l+lw+2>x0&&l-2<x1&&t+lh+2>y0&&t-2<y1))continue;
    chosen=[l,t];break
   }
   if(!chosen&&sub)return '';
   if(!chosen)chosen=[Math.min(w-lw-4,Math.max(4,x-lw/2)),y<85?y+16:y-40];
   const [l,t]=chosen;boxes.push([l,t,l+lw,t+lh]);
   const bg=selected?clr:from?'#fffef8':'#fffef8e3';
   return '<g pointer-events="none"><path d="M'+x+' '+y+'L'+(l+lw/2)+' '+(t+lh/2)+'" fill="none" stroke="'+(sub?'#839990':clr)+'" stroke-width="1.15"/><rect x="'+l+'" y="'+t+'" width="'+lw+'" height="'+lh+'" rx="4" fill="'+bg+'" stroke="'+(from?clr:'none')+'"/><text text-anchor="middle" x="'+(l+lw/2)+'" y="'+(t+lh/2+4)+'" style="font:'+(sub?'500 11.4':'bold '+(w<440?12:13))+'px Segoe UI,Arial,sans-serif;fill:'+(selected?'white':'#173c37')+'">'+es(nm)+'</text></g>';
  };
  if(inBox(target))boxes.push([target[0]-10,target[1]-10,target[0]+10,target[1]+10]);
  if(origin&&inBox(origin))boxes.push([origin[0]-7,origin[1]-7,origin[0]+7,origin[1]+7]);
  let mainLabel=inBox(target)?flag(place,target,true,false):'';
  const fromOK=origin&&inBox(origin)&&dist(origin,target)>13;
  if(fromOK)mainLabel+=flag(first,origin,false,true);
  const drawn=[];const toLabel=[];
  let minor='',dots='',main='';
  let nm=0;
  for(const [k,e] of [...locs.entries()].sort((a,b)=>Math.abs(positionOfEvent(a[1])-positionOfEvent(now))-Math.abs(positionOfEvent(b[1])-positionOfEvent(now)))){
   const point=at(k);
   if(k===place||k===first||!inBox(point,10)||dist(point,target)<14||(fromOK&&dist(point,origin)<12))continue;
   if(drawn.some(z=>dist(z,point)<10))continue;
   const old=positionOfEvent(e)<=positionOfEvent(now), colour=old?'#477973':'#7b938c';
   const [xx,yy]=point;if(boxes.some(([x0,y0,x1,y1])=>xx>x0-6&&xx<x1+6&&yy>y0-6&&yy<y1+6))continue;
   boxes.push([xx-6,yy-6,xx+6,yy+6]);
   if(dist(point,target)>65&&!P[k].area)toLabel.push([k,point])
   const q=point;
   dots+='<g data-do="spot:'+es(k)+'" tabindex="0" role="button" aria-label="Show '+es(loc(k))+'" style="cursor:pointer"><title>'+es(loc(k))+'</title>'+circle(q,11,'transparent')+circle(q,4.4,old?colour:'#fdfbf2','stroke="'+(old?'#fffef7':colour)+'" stroke-width="1.65"'+(e.q?' stroke-dasharray="3 2"':''))+'</g>';
   drawn.push(point)
  }
  for(const [k,point] of toLabel){if(nm>=(w>590?5:1))break;const mark=flag(k,point,false,false,true);if(mark){minor+=mark;nm++}}
  if(fromOK)main+=circle(origin,6.1,'#fffdf6','stroke="'+clr+'" stroke-width="2.5"');
  if(inBox(target)){
   if(P[place].area)main+=circle(target,Math.min(51,Math.max(22,.31*f.sc)),clr,'opacity=".14"');
   main+=circle(target,13,'none','stroke="'+clr+'" stroke-width="1.75" '+(now.q?'stroke-dasharray="3.6 3"':''))+circle(target,8,clr,'stroke="white" stroke-width="2.4"');
   main+='<g data-do="town:'+es(place)+'" role="button" tabindex="0" style="cursor:pointer" aria-label="Select all entries for '+es(loc(place))+'">'+circle(target,15,'transparent')+'</g>'
  }
  bits+=minor+dots+mainLabel+main;
  field.geo.innerHTML='<svg role="group" aria-label="Map. '+es(age(now)+' · '+loc(place)+' · '+now.h)+'" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">'+bits+'</svg>';
  field.stamp.innerHTML='<b>'+es(now.untimed?'Undated':now.y)+'</b><small>'+es({ldn:'London',gb:'Britain',eu:'Europe',world:'World',usa:'Western US'}[which])+'</small>'+(!inBox(target)?action('centre','Find '+es(loc(place))+' ›'):'');
  root.querySelectorAll('.tm-frame').forEach(b=>b.setAttribute('aria-pressed',b.dataset.do==='view:'+view?'true':'false'))
 }
 function frame(){
  field.play.innerHTML=timer?'Ⅱ &nbsp; Pause':atEnd?'↺ &nbsp; Replay':'▶ &nbsp; Play';
  field.play.setAttribute('aria-pressed',timer?'true':'false');
 }
 function pause(){if(timer)clearTimeout(timer);timer=0;frame()}
 function run(){
  if(!active.length)return;
  if(pos===active.length-1&&active.length>1)select(0,true);
  else draw(true);
  function schedule(){
   timer=setTimeout(()=>{
    if(!root.isConnected||document.hidden){pause();return}
    if(pos>=active.length-1){atEnd=true;pause();return}
    select(pos+1,true);if(pos===active.length-1){atEnd=true;pause()}else schedule()
   },7600/Number(field.speed.value));frame()
  }
  schedule()
 }
 function focusSpot(k){
  const same=active.filter(e=>e.p===k),e=same.find(x=>positionOfEvent(x)>positionOfEvent(current))||same[0];
  if(e){pause();select(active.indexOf(e),true)}
 }
 const countAt=k=>E.filter(e=>e.p===k).length;
 const picture=(key,tx='')=>priv?'<button type="button" class="tm-art" data-do="pic:'+key+'"><img data-photo="'+images[key]+'" alt="'+es(tx||docTitle(key))+'"></button>':action('pic:'+key,'<img data-photo="'+images[key]+'" loading="lazy" alt="'+es(tx||docTitle(key))+'">','tm-art','Enlarge '+(tx||docTitle(key)));
 function changeCard(){
  const e=current,k=e.p,col=C[e.g],n=e.s[0];
  const spot=e.o?es(loc(e.o))+' <span aria-hidden="true">→</span> '+es(loc(k)):es(loc(k));
  const jumpers=ls(e.s,n=>priv?jump('story/'+n,sn(n)+' ›'):action('read:'+n,sn(n)+' ›','tm-text'));
  const who=ls(e.w,a=>action('person:'+a,es(N[a]),'tm-link'));
  field.card.style.setProperty('--branch',col);qs('.tm').style.setProperty('--spot',col);
  const what=es(e.k)+(P[k].area?' · '+(k==='Wales'?'Area only':'County only'):'');
  field.card.innerHTML='<div class="tm-snippet"><div class="tm-card-head"><div class="tm-chip">'+es(age(e))+' <span>·</span> '+what+'</div><div class="tm-line">'+spot+'</div></div>'+
   '<div class="tm-record">'+picture(e.i)+'<div class="tm-desc"><h2>'+es(e.h)+'</h2><p>'+es(e.b)+'</p></div></div>'+
   '<p class="k-tour-source"><strong>Source</strong> '+es(e.source)+'</p><div class="tm-links">'+action('located:'+e.id,'Map &amp; tree','tm-text')+jumpers+(!priv?action('note:'+n,'Add a note','tm-text'):'')+'</div>'+
   '<div class="tm-at">'+action('town:'+k,es(loc(k))+' · '+countAt(k),'tm-deep')+who+'</div></div>';
  field.reader.textContent=age(e)+' · '+loc(k)+'. '+e.h+'. '+e.b;
 }
 function drawList(){
  field.stops.innerHTML=ls(active,(e,i)=>'<button type="button" class="tm-entry" data-do="to:'+i+'" style="--branch:'+C[e.g]+'"><b>'+(e.untimed?'n.d.':e.y)+'</b><span><strong>'+es(loc(e.p))+(e.q?' <small>TBC</small>':'')+'</strong><span>'+es(e.h)+'</span></span></button>');
 }
 function select(i,motion=true,scrolled=false){
  if(!active.length)return;
  pos=Math.min(active.length-1,Math.max(0,i));
  current=active[pos];atEnd=active.length>1&&pos===active.length-1;
  field.year.classList.toggle('unplaced',!!current.untimed);field.year.value=current.y;field.year.setAttribute('aria-valuetext',age(current));field.year.style.setProperty('--play',100*(current.y-+field.year.min)/Math.max(1,field.year.max-field.year.min)+'%');
  field.prev.disabled=pos===0;field.next.disabled=atEnd||active.length<2;
  field.hint.textContent='Entry '+(pos+1)+' of '+active.length+' · '+[field.section.selectedOptions[0].text.split(' · ')[0],N[field.who.value],field.town.value&&loc(field.town.value)].filter(Boolean).join(' · ');
  const row=qs('.tm-entry[aria-current]');if(row)row.removeAttribute('aria-current');
  const pick=field.stops.children[pos];
  if(pick){
   pick.setAttribute('aria-current','true');
   const top=pick.offsetTop,btm=top+pick.offsetHeight;
   if(top<field.stops.scrollTop||btm>field.stops.scrollTop+field.stops.clientHeight)field.stops.scrollTop=Math.max(0,top-58)
  }
  changeCard();draw(motion);frame();
  if(scrolled)qs('.tm-controls').scrollIntoView({block:'start',behavior:'instant'})
 }
 function filter(want=0){
  pause();userBox=null;view='auto';
  const topic=field.section.value,who=+field.who.value,town=field.town.value,tbc=field.tbc.checked,s=norm(field.find.value);
  active=E.filter(e=>(topic==='all'||(topic==='tour'?tour.includes(e.id):e.g===topic))&&(!who||e.w.includes(who))&&(!town||e.p===town)&&(tbc||!e.q)&&(!s||s.split(' ').every(a=>sv[e.id].includes(a))));
  drawList();field.stops.scrollTop=0;
  if(!active.length){
   current=null;atEnd=false;
   field.play.disabled=field.next.disabled=field.prev.disabled=field.year.disabled=true;field.geo.innerHTML='';field.stamp.textContent='';field.hint.textContent='No matching places';
   field.card.innerHTML='<div class="tm-empty"><h2>No matching entries</h2><p>Try fewer filters or include the entries marked TBC.</p>'+action('clear','Show the full map','tm-deep')+'</div>';
   return
  }
  field.year.min=active[0].y;field.year.max=active[active.length-1].y;
  field.year.disabled=field.year.min===field.year.max;field.play.disabled=active.length<2;
  select(Math.max(0,active.findIndex(e=>e.id===want)),false)
 }
 function clearAll(topic='all'){field.section.value=topic;field.who.value='';field.town.value='';field.tbc.checked=true;field.find.value='';userBox=null;view='auto'}
 function setChoice(kind,val,source){
  const pick=current?.id;
  clearAll();
  if(kind==='person')field.who.value=val;
  if(kind==='town')field.town.value=val;
  filter(source?pick:0)
 }
 function bounds(factor){
  if(!state||!current)return;
  const b=state.box,xy=atCentre();
  const scale=Math.min(2,Math.max(.17,b[2]*factor/sizes[state.which][2]));
  userBox=[...xy,sizes[state.which][2]*scale,sizes[state.which][3]*scale,b[4]];draw()
 }
 function atCentre(){return userBox?userBox.slice(0,2):P[current.p].xy.slice()}
 const stack=[];let message=null,lastPicture=null,backEl=null;
 const bodyContent=()=>field.content;
 function modal(title,inset,ctx,back=false){
  releasePlate();
  leaveClip();
  if(!field.dialog.open){
   backEl=document.activeElement;
   field.dialog.showModal()
  }
  if(!back)stack.push(ctx);
  field.bar.innerHTML=(stack.length>1?action('back','‹ Back','tm-back'):'')+'<h2 id="tm-title">'+es(title)+'</h2>'+action('close','×','tm-close','Close');
  field.content.innerHTML=inset;
  field.dialog.scrollTop=0;
  qs('.tm-close').focus({preventScroll:true})
 }
 function dismiss(){
  releasePlate();
  leaveClip();
  stack.length=0;
  if(!priv&&field.dialog.open){if(get('movie'))get('movie').pause();field.dialog.close()}
  if(!priv){field.content.innerHTML='';if(backEl?.isConnected)backEl.focus({preventScroll:true})}
 }
 let shelfGroup=0;
 const idsInStory=id=>(db.peopleByStory||{})[id]||[];
 const guideLine=id=>db.guides?.[id]||'';

 function linksHTML(items){
  return ls(items.filter(p=>/^https?:\/\//i.test(p[1])),([name,url])=>'<a target="_blank" rel="noreferrer noopener" referrerpolicy="no-referrer" href="'+es(url)+'">'+es(name)+' ↗</a>')
 }
 const mapWords=S.map(s=>E.filter(e=>e.s.includes(s.id)).map(e=>[loc(e.p),P[e.p].aliases||''].join(' ')).join(' '));
 const storyPlaces=n=>mapWords[n-1]||'';
 const storyPic=(k,n)=>S[n-1]?.pics.includes(k)?n:entryPic(k)?.id;
 function photoLink(k,n,cl='tm-art',txt=''){
  return action('pic:'+k+'~'+storyPic(k,n),'<img data-photo="'+images[k]+'" alt="'+es(docTitle(k))+'">'+(txt?'<span>'+es(txt)+'</span>':''),cl,'Open '+docTitle(k))
 }
 function comparisonHTML(n,idx=0,pair=false){
  const [heading,items]=db.comparison[n];
  const choice=(v,j)=>action('compare:'+n+'-'+j+'-'+Number(pair&&j>0),es(v[1]),'fp-chip').replace('<button ','<button aria-pressed="'+(idx===j)+'" ');
  const single=([k,line,caption])=>'<figure>'+photoLink(k,n)+'<figcaption><b>'+es(line)+'</b> · '+es(caption)+'</figcaption></figure>';
  const show=pair?[items[0],items[idx||1]]:[items[idx]];
  return '<div class="fp-fit"><h3>'+es(heading)+'</h3><div class="fp-tabs">'+ls(items,choice)+
   action('compare:'+n+'-'+(pair?idx:idx||1)+'-'+Number(!pair),pair?'One picture':'Side by side','fp-swap')+'</div></div>'+
   '<div class="fp-pairphotos'+(pair?' fp-two':'')+'">'+ls(show,single)+'</div>'+
   '<p class="fp-sub">Select a picture to enlarge it or leave a note.'+(pair&&items.length>2?' Choose another date or slide to compare it with the first.':'')+'</p>'
 }
 function houseRows(){
  return '<section class="fp-directory"><h3>Two lists of neighbours</h3><p>'+es(db.houseNote)+'</p>'+
   '<table><thead><tr>'+ls(db.houseTitles,v=>'<th scope="col">'+es(v)+'</th>')+'</tr></thead><tbody>'+
   ls(db.houses,([number,a,b,c])=>'<tr'+(number==='3'?' class="fp-interest"':'')+'><th scope="row">'+es(number)+'</th><td>'+es(a)+'</td><td>'+es(b)+(number!=='1'?' <small>TBC</small>':'')+'</td><td>'+es(c)+'</td></tr>')+'</tbody></table></section>'
 }
 function roomBlock(i=2){
  const [title,brief,n]=db.housePlan[i];
  const pick=j=>action('room:'+j,es(db.housePlan[j][0]),'fp-room fp-r'+j).replace('<button ','<button aria-pressed="'+(i===j)+'" ');
  return '<div class="fp-house"><h3>'+es(db.roomTitle)+'</h3><p>Choose a room. The sketch follows the family’s memories and isn’t to scale.</p>'+
   '<div class="fp-cut"><div class="fp-rooms"><div class="fp-roof">'+pick(5)+'</div><div class="fp-floor">'+pick(4)+'<span>Bathroom and spare room</span></div>'+
   '<div class="fp-floor fp-ground">'+pick(1)+pick(2)+pick(3)+'</div><div class="fp-door">'+pick(0)+'</div></div>'+
   '<div class="fp-roomtext" aria-live="polite"><h4>'+es(title)+'</h4><p>'+es(brief)+'</p><div class="fp-actions">'+action('read:'+n,es(S[n-1].title),'tm-text')+
   action('note:'+n+'--room'+i,'Add a memory','tm-text')+'</div></div></div></div>'
 }
 const placeAction=(id,txt)=>action('located:'+id,es(txt),'tm-text');
 function streetWalk(){
  return '<section class="fp-walk"><h3>'+es(db.roadTitle)+'</h3><p>'+es(db.roadIntro)+'</p><div class="fp-walksteps">'+
   ls(db.road,([title,town,brief,n,k,event],j)=>'<article>'+photoLink(k,n)+'<div><small>'+(j+1)+' · '+es(town)+'</small><h4>'+es(title)+'</h4><p>'+es(brief)+'</p>'+
    '<div class="fp-actions">'+action('read:'+n,'Read the story','tm-text')+placeAction(event,'See the map')+'</div></div></article>')+'</div>'+
   '<div class="fp-links">'+linksHTML(db.routeLinks)+'</div><div class="fp-plan">'+roomBlock()+'</div></section>'
 }
 function caseView(n,summary=false){
  const row=db.research.cases.find(item=>item[0]===n);
  if(!row)return '';
  const [id,title,first,doubt,next,g,k]=row;
  return '<section class="fp-case">'+(summary?'<div class="fp-casephoto">'+photoLink(k,n)+'</div>':'')+'<div><h3>'+es(title)+'</h3>'+
   '<dl><dt>What we have</dt><dd>'+es(first)+'</dd><dt>Still uncertain</dt><dd>'+es(doubt)+'</dd><dt>What might settle it</dt><dd>'+es(next)+'</dd></dl>'+
   '<div class="fp-actions">'+(summary?action('read:'+id,es(S[id-1].title),'tm-text'):'')+action('note:'+id+'--case','Answer this question','tm-deep')+
   action('gototopic:'+g,'Related questions','tm-text')+shareLink('case'+id,'Copy question link')+'</div></div></section>'
 }
 function storyExtra(n){
  let html=db.comparison?.[n]?'<section class="fp-compare">'+comparisonHTML(n)+'</section>':'';
  if(n===167)html+=houseRows();
  if([152,153,170].includes(n))html+='<section class="fp-plan">'+roomBlock()+'</section>';
  if([1,152,153,165,170].includes(n))html+='<div class="fp-actions">'+action('research:walk',es(db.roadTitle),'tm-text')+'</div>';
  return html
 }
 function storyTail(n){
  const html=caseView(n);
  const other=db.newStories.filter(x=>n!==x&&db.cross[x].includes(n)).slice(0,3);
  return html+(other.length?'<div class="fp-follow"><h3>From the family papers</h3>'+ls(other,id=>action('read:'+id,es(S[id-1].title),'tm-text'))+'</div>':'')
 }
 function picQuestion(k,n){
  const guide=db.groupGuide[k],q=db.prompts?.[k]||db.help?.[k]?.[3];
  if(q)return q;
  if(guide?.some(x=>!x[2]))return 'Do you recognise anyone we haven’t named? Choose their number to tell us.';
  if(guide?.some(x=>x[3]))return 'Can you confirm any of the names marked TBC?';
  if(guide?.length)return 'What do you remember about the people in this picture?';
  return 'What can you tell us about ‘'+docTitle(k)+'’?'
 }
 function picFooter(k,n,letter){
  const a=S[n-1],caption=db.captions?.[k]||a.caption,q=picQuestion(k,n),link=db.photoEdges?.[k];
  const tip=link?action('relationship:'+link.join('-'),'How are '+es(db.rel[link[0]].short)+' and '+es(db.rel[link[1]].short)+' related?','tm-text'):'';

  const ref=db.photoReferences?.[k];
  const credit=ref?'<div class="fp-links va-photo-credit">'+linksHTML([ref])+whoBtn(ref[2],db.rel[ref[2]].n+' on the tree')+'</div>':'';
  const sub=caption&&caption!==q?'<p>'+es(caption)+'</p>':'';
  return '<h3>'+es(docTitle(k))+'</h3>'+sub+credit+
   '<div class="fp-invite"><p>'+es(q)+'</p><div class="fp-actions">'+action('note:'+n+'-'+letter+'-photo','Write an answer','tm-deep')+
    action('voice:'+n+'-'+letter+'-photo','Leave a voice note')+'</div></div>'+
   '<div class="fp-actions">'+action('read:'+n,'Read '+es(a.title),'tm-text')+tip+shareLink(''+n+(letter||'A'),'Copy picture link')+'</div>'
 }
 function replySubject(arg,s,letter,marker){
  const slot=letter?letter.charCodeAt(0)-65:0;
  const k=s?.pics[slot],index=Number(marker);
  let ref=s?db.ui[6]+sn(s.id)+(letter?', picture '+letter:''):'';
  if(index>0)ref+=(db.photoDetails[k]?', '+db.photoDetails[k]:'')+', number '+index;
  if(marker==='case')ref+=' · '+db.research.cases.find(v=>v[0]===s.id)?.[1];
  if(/^room\d+$/.test(marker))ref+=' · '+db.housePlan[Number(marker.slice(4))][0];
  const tag=index>0&&db.groupGuide?.[k]?.[index-1]?.[4];
  const ask=index>0?'Who is number '+index+(tag?' (‘'+tag+'’)':'')+'? A name, a nickname, or how you know them would help.':
    marker==='photo'||letter?picQuestion(k,s.id):marker==='case'?db.research.cases.find(v=>v[0]===s.id)?.[4]:'';
  const task=/^job\d+$/.test(marker)&&jobById(marker.slice(3));
  if(task)return {ref,ask:task.ask};
  return {ref,ask}
 }
// One family question at a time. The page remains readable without our
 // suggested wording. Only the reader can pass a draft to the usual form.
 const workList=db.desk||[],workState=new Map();
 let workFilter='all',workSearch='';
 const kinds={read:'Read a page',record:'Check a record',ask:'Ask an archive',memory:'Share a memory'};
 const jobById=id=>workList.find(task=>task.id===Number(id));
 function jobButtons(n,wrap=true){
  const buttons=ls(workList.filter(j=>j.s===n||j.related?.includes(n)),j=>action('review:'+j.id,es(j.title),'tm-text'));
  return wrap&&buttons?'<div class="tm-wrap wk-related"><b>Can you help?</b>'+buttons+'</div>':buttons
 }
 function stateFor(task){
  if(!workState.has(task.id))workState.set(task.id,{literal:'',meaning:'',other:'',source:'',sure:'',checked:false});
  return workState.get(task.id)
 }
 function workListHTML(){
  const tabs=[['all','All'],...Object.entries(kinds),['checked','Checked this visit']];
  const option=([k,label])=>action('workfilter:'+k,es(label),'fp-chip').replace('<button ','<button aria-pressed="'+(workFilter===k)+'" ');
  return '<section class="wk"><h3>Can you help?</h3><p>Pick a question you know something about. If you read a page, you can see the original before looking at the family’s answer. You can send your notes to '+es(db.rel[1].short)+' to check.</p>'+
   '<div class="wk-tools"><div class="fp-tabs">'+ls(tabs,option)+'</div><input id="tm-worksearch" type="search" value="'+es(workSearch)+'" placeholder="Name, place, or subject" aria-label="Search these questions"></div>'+
   '<p id="tm-workcount" role="status"></p><div id="tm-workitems" class="wk-grid"></div>'+
   '<p class="tm-quiet">A tick marks a question for this visit. It doesn’t change the family tree. Closing or reloading the page clears the ticks and drafts.</p></section>'
 }
 function renderJobs(){
  if(!get('workitems'))return;
  const search=norm(workSearch).split(' ').filter(Boolean);
  const rows=workList.filter(j=>(workFilter==='all'||(workFilter==='checked'?stateFor(j).checked:workFilter===j.kind))&&
   search.every(s=>norm([j.title,j.ask,j.context,j.query,...idsInStory(j.s).map(i=>db.rel[i].n)].join(' ')).includes(s)));
  const n=workList.filter(j=>stateFor(j).checked).length;
  get('workcount').textContent=rows.length+' of '+workList.length+' questions · '+n+' checked on this visit';
  get('workitems').innerHTML=ls(rows,j=>{
   const st=stateFor(j),mark=st.checked?'✓ Checked':st.literal||st.meaning?'Draft':'';
   return '<article>'+action('review:'+j.id,'<img alt="" data-photo="'+images[j.code]+'"><span><small>'+es(kinds[j.kind])+(mark?' · '+mark:'')+'</small><strong>'+es(j.title)+'</strong></span>','wk-launch')+
    '<p>'+es(j.ask)+'</p><div class="wk-links">'+action('review:'+j.id,(j.kind==='read'?'See the page':j.kind==='memory'?'See the photograph':'See the details')+' ›','tm-text')+
    shareLink('desk'+j.id,'Copy link')+'</div></article>'
  })||'<div class="wk-empty"><p>'+(workFilter==='checked'&&!n?'No questions ticked yet.':'No matching questions.')+'</p>'+action('workfilter:reset','Show all questions')+'</div>';
  get('worksearch').oninput=e=>{workSearch=e.target.value;renderJobs()}
 }
// The album contains a page guide only. The reader can open the university
 // copy in a separate tab or display selected plates from a matching local PDF.
 const vg=db.volumeGuide;
 let localPlates=null,releasePlate=()=>{};
 const plateLink=(n,style='tm-text')=>vg?action('plates:'+n,es(vg.title),style):'';
 function recentStories(){
  const latest=db.discoveries;
  if(!latest)return '';
  return '<section class="va-feature"><img alt="'+es(docTitle(latest.image))+'" data-photo="'+images[latest.image]+'"><div><h3>'+es(latest.heading)+'</h3><p>'+es(latest.note)+'</p><div class="wk-links">'+plateLink(vg.defaultPage,'tm-deep')+ls(latest.stories,n=>action('read:'+n,es(S[n-1].title),'tm-text'))+'</div></div></section>'
 }
 function showPlates(arg,ctx,back){
  if(!vg)return;
  const rows=vg.pages,find=n=>rows.findIndex(row=>row[0]===+n);
  let pos=find(arg);if(pos<0)pos=find(vg.defaultPage);
  const origin='<div class="fp-links">'+linksHTML([['Open the university copy',vg.read],['Download the PDF · '+Math.round(vg.size/1e5)/10+' MB',vg.download]])+'</div>';
  const list='<ol class="va-numbers">'+ls(rows,([p,title])=>'<li><span>'+p+'</span>'+es(title)+'</li>')+'</ol>';
  modal(vg.title,'<div class="va"><div id="tm-va-intro"><p>'+es(vg.overview)+'</p><p class="va-first" id="tm-va-first"></p>'+origin+
    '<div class="va-source"><b>See the pictures here</b><p>Download the university PDF once, then choose it below. Your browser displays these '+rows.length+' pages from your copy. No file is uploaded.</p>'+
    '<button class="tm-deep" id="tm-va-open" type="button">Choose the downloaded PDF</button><input type="file" id="tm-va-file" hidden accept=".pdf,application/pdf">'+
    '<div id="tm-va-status" role="status" aria-live="polite"></div></div></div>'+
    '<div id="tm-va-plate" hidden><div class="va-pager"><button type="button" id="tm-va-prev" aria-label="Previous photograph">‹</button><select id="tm-va-choice" aria-label="Photograph">'+
    ls(rows,([p,title])=>as(p,p+' · '+title))+'</select><button type="button" id="tm-va-next" aria-label="Next photograph">›</button></div>'+
    '<div class="va-controls"><button type="button" id="tm-va-fitpic">Fit photo</button><button type="button" id="tm-va-fit">Fit page</button><button type="button" id="tm-va-out" aria-label="Zoom out">−</button><button type="button" id="tm-va-in" aria-label="Zoom in">+</button><span id="tm-va-label" role="status"></span></div>'+
    '<div class="va-window" id="tm-va-window" role="region" aria-label="Photograph. Tap to enlarge or use the zoom controls and arrow keys." tabindex="0"><div class="va-sheet" id="tm-va-sheet"><img draggable="false" id="tm-va-img" alt=""></div></div>'+
    '<p class="va-say" id="tm-va-caption"></p><div class="wk-links"><button type="button" id="tm-va-release">Close my copy</button><small>Only open in this tab</small></div></div>'+
    '<div class="va-notes" id="tm-va-notes"><h3>Pages in the PDF</h3>'+list+'</div>'+
    '<p class="va-credit">'+es(vg.credit)+'</p><div class="wk-links">'+action('read:'+vg.story,es(S[vg.story-1].title),'tm-text')+'<span id="tm-va-share"></span></div></div>',ctx,back);
  const at=name=>get('va-'+name);
  const view=at('window'),sheet=at('sheet'),pic=at('img'),input=at('file'),state=at('status'),open=at('open');
  let src='',scale=1,active=true,observer=null,framed=false;
  const revoke=()=>{if(src)URL.revokeObjectURL(src);src=''};
  releasePlate=()=>{active=false;observer?.disconnect();revoke();releasePlate=()=>{}};
  const zoom=(next,centre,fit=false)=>{
   const w=view.clientWidth,h=view.clientHeight;
   if(!w||!h)return;
   const r=sheet.getBoundingClientRect(),box=view.getBoundingClientRect();
   const ratio=(x,y)=>Math.max(0,Math.min(1,x/Math.max(1,y)));
   let x=ratio((centre?.x??(box.left+w/2))-r.left,r.width),y=ratio((centre?.y??(box.top+h/2))-r.top,r.height);
   framed=fit;
   if(fit){
    const [left,top,right,bottom]=rows[pos][4]||[0,0,188,265];
    x=(left+right)/376;y=(top+bottom)/530;
    next=Math.min(w*188/(right-left),h*265/(bottom-top)*2482/3510)/Math.min(w,h*2482/3510)
   }
   scale=Math.min(6,Math.max(1,next));
   const width=Math.floor(Math.min(w,h*2482/3510)*scale),height=Math.floor(width*3510/2482);
   sheet.style.width=width+'px';sheet.style.height=height+'px';
   sheet.style.marginTop=Math.max(0,(h-height)/2)+'px';
   view.scrollLeft=x*width-view.clientWidth/2;view.scrollTop=y*height-view.clientHeight/2;
   view.classList.toggle('va-enlarged',scale>1&&!fit);
   at('fitpic').setAttribute('aria-pressed',String(fit));at('fit').setAttribute('aria-pressed',String(!fit&&scale<=1));
   at('out').disabled=scale<=1;at('in').disabled=scale>=6
  };
  const paint=()=>{
   if(!active)return;
   const [n,title]=rows[pos],loaded=!!localPlates;
   ctx[1]=String(n);revoke();
   at('intro').hidden=loaded;at('notes').hidden=loaded;at('plate').hidden=!loaded;
   at('share').innerHTML=shareLink('plates'+n,loaded?'Copy link to this page':'Copy guide link');
   if(!loaded){
    pic.removeAttribute('src');
    at('first').textContent='PDF page '+n+' · '+title;
    at('notes').querySelectorAll('li').forEach((li,i)=>i===pos?li.setAttribute('aria-current','page'):li.removeAttribute('aria-current'));
    return
   }
   at('label').textContent=(pos+1)+' of '+rows.length+' · PDF '+n;
   at('choice').value=n;at('caption').textContent=title;
   pic.alt=title;pic.src=src=URL.createObjectURL(localPlates[pos]);
   at('prev').disabled=pos===0;at('next').disabled=pos===rows.length-1;
   zoom(1,null,true)
  };
  open.onclick=()=>input.click();
  input.onchange=async()=>{
   const file=input.files?.[0];input.value='';
   if(!file)return;
   state.textContent='Checking the university edition…';open.disabled=true;
   try{
    const fail='This doesn’t match the university edition. Choose the unaltered PDF from the download above. You can also use the page numbers below.';
    if(file.size!==vg.size){state.textContent=fail;return}
    const copy=await file.arrayBuffer(),digest=new Uint8Array(await crypto.subtle.digest('SHA-256',copy));
    if(!active)return;
    if(Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')!==vg.hash){state.textContent=fail;return}
    localPlates=rows.map(([,,offset,len])=>new Blob([copy.slice(offset,offset+len)],{type:'image/jpeg'}));
    state.textContent='';paint();at('choice').focus({preventScroll:true});field.dialog.scrollTop=0
   }catch{if(active)state.textContent='Couldn’t open the file. Use the page numbers below in your PDF reader.'}
   finally{if(active)open.disabled=false}
  };
  at('release').onclick=()=>{localPlates=null;paint();state.textContent='Closed. Your downloaded PDF stays on your device.';open.focus({preventScroll:true});field.dialog.scrollTop=0};
  at('choice').onchange=e=>{const n=find(e.target.value);if(n>=0){pos=n;paint()}};
  at('prev').onclick=()=>{if(pos>0){pos--;paint()}};
  at('next').onclick=()=>{if(pos<rows.length-1){pos++;paint()}};
  at('in').onclick=()=>zoom(scale*1.6);at('out').onclick=()=>zoom(scale/1.6);at('fit').onclick=()=>zoom(1);
  at('fitpic').onclick=()=>zoom(1,null,true);
  let pan=null;
  view.onpointerdown=e=>{
   if(e.button!==0||pan)return;
   view.setPointerCapture(e.pointerId);pan={id:e.pointerId,left:view.scrollLeft,top:view.scrollTop,x:e.clientX,y:e.clientY}
  };
  view.onpointermove=e=>{
   if(!pan||pan.id!==e.pointerId)return;
   const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
   if(Math.hypot(dx,dy)>5)pan.moved=true;
   if(pan.moved){view.scrollLeft=pan.left-dx;view.scrollTop=pan.top-dy}
  };
  view.onpointerup=e=>{
   if(pan?.id!==e.pointerId)return;
   if(!pan.moved)zoom(scale>4?1:scale*2,{x:e.clientX,y:e.clientY});
   pan=null
  };
  view.onpointercancel=view.onlostpointercapture=()=>{pan=null};
  view.onkeydown=e=>{
   if(e.ctrlKey||e.altKey||e.metaKey)return;
   if(e.key==='+'||e.key==='=')zoom(scale*1.6);
   else if(e.key==='-')zoom(scale/1.6);
   else if(e.key==='0')zoom(1);
   else if(e.key==='ArrowLeft'&&scale===1&&pos>0){pos--;paint()}
   else if(e.key==='ArrowRight'&&scale===1&&pos<rows.length-1){pos++;paint()}
   else return;
   e.preventDefault();e.stopPropagation()
  };
  if(typeof ResizeObserver==='function'){observer=new ResizeObserver(()=>{if(active&&localPlates)zoom(scale,null,framed)});observer.observe(view)}
  paint()
 }

 function workActions(k,arg,el){
  if(k==='plates'){book(k,arg);return true}
  if(k==='workfilter'){
   if(arg==='reset'){workSearch='';get('worksearch').value=''}
   workFilter=arg==='reset'?'all':arg;
   for(const b of root.querySelectorAll('.wk .fp-tabs [data-do]'))b.setAttribute('aria-pressed',String(b.dataset.do==='workfilter:'+workFilter));
   renderJobs()
  }else if(k==='review'||k==='lens')book(k,arg);
  else return false;
  return true
 }
 function readingPage(task,ctx,back,onlyImage=false){
  const {s:n,code:key,letter,kind}=task,work=stateFor(task),scand=kind==='read';
  const place=[key,task.pair].filter(Boolean),s=S[n-1],p=work.pic&&place.includes(work.pic)?work.pic:key;
  const pictureLabel=pic=>'Story '+n+', picture '+String.fromCharCode(65+s.pics.indexOf(pic));
  const label=pictureLabel(p);
  const thumb=ls(place,(pic,i)=>'<button type="button" data-wkpic="'+es(pic)+'" aria-pressed="'+(pic===p)+'">'+(i?'Compare picture '+String.fromCharCode(65+s.pics.indexOf(pic)):'Picture '+letter)+'</button>');
  const area=(id,text,value='')=>'<label class="wk-field">'+text+'<textarea id="tm-wk-'+id+'" rows="2">'+es(value)+'</textarea></label>';
  const doc=place.length>1?'<div class="wk-links">'+thumb+'</div>':'';
  const context='<p>'+es(task.context)+'</p>'+
   (task.links?.length?'<div class="fp-links">'+linksHTML(task.links)+'</div>':'');
  const question=task.query?'<div class="wk-query"><strong>'+(kind==='ask'?'Wording for an enquiry':'Search details')+'</strong><textarea readonly aria-label="Details to copy" id="tm-wk-request" rows="'+(kind==='ask'?5:3)+'">'+es(task.query)+'</textarea><button type="button" id="tm-wk-copy">Copy '+(kind==='ask'?'enquiry':'search details')+'</button><small id="tm-wk-copied" role="status"></small></div>':'';
  const top='<div class="wk-lead"><div><div class="tm-label" id="tm-wk-label">'+es(label)+'</div><p>'+es(task.ask)+'</p></div>'+doc+'</div>';
  const lens='<div class="wk-lens"><div class="wk-bar"><button type="button" id="tm-wk-minus" aria-label="Zoom picture out">−</button><output id="tm-wk-zoom" aria-live="polite">100%</output><button type="button" id="tm-wk-plus" aria-label="Zoom picture in">+</button><button type="button" id="tm-wk-fit">Fit page</button><label><input type="checkbox" id="tm-wk-contrast"> More contrast</label></div>'+
   '<div class="wk-paper" id="tm-wk-paper" role="region" tabindex="0" aria-label="Original picture. Use the arrow keys to move when enlarged."><img draggable="false" id="tm-wk-main" alt="Original picture for '+es(label)+'" data-photo="'+images[p]+'"></div>'+
   ''+(!onlyImage&&!scand&&task.hint?'<p class="wk-hint">'+es(task.hint)+'</p>':'')+'<p class="wk-instruct">Tap to enlarge. Drag to move across the page. ‘Fit page’ brings back the whole picture.</p></div>';
  const compare='<details class="wk-compare"><summary>Compare with the family’s reading</summary>'+context+'<div class="wk-reading">'+ls(s.body,t=>'<p>'+es(t)+'</p>')+'</div></details>';
  const fillIn='<div class="wk-fields">'+(!scand?context+question:'')+
    (kind!=='memory'?area('literal',scand?'What does the page say?':'What did you find? Copy the wording if you can.',work.literal)+
     '<label class="wk-field">How sure are you?<select id="tm-wk-sure">'+as('','Choose if useful')+ls((scand?['Clear','Some letters are doubtful','Two possible readings','I can’t make it out']:['I saw the original','I found an index entry','I have a possible match','I searched but couldn’t find it','I couldn’t get access']),k=>as(k,k))+'</select></label>':'')+
    (scand?area('other','Another possible reading (optional)',work.other)+compare:'')+
    area('meaning',kind==='memory'?'What do you remember?':'What might it mean for the family? (optional)',work.meaning)+
    area('source',scand?'Where on the page?':'Where does this come from? A name, page, date, or reference will help.',work.source)+
    '<label class="wk-flag"><input type="checkbox" id="tm-wk-check"'+(work.checked?' checked':'')+'> I’ve checked this one for now</label>'+
    '<div class="wk-links"><button type="button" class="tm-deep" id="tm-wk-review">Review my note</button>'+action('read:'+n,'Read story '+n)+shareLink('desk'+task.id,'Copy question link')+'</div>'+
    '<p class="tm-quiet" id="tm-wk-state" role="status">Nothing is sent automatically. Closing or reloading the page clears drafts and ticks.</p></div>';
  modal(onlyImage?'Read the original':task.title,'<div class="wk-dialog'+(onlyImage?' wk-image':'')+'">'+top+'<div class="wk-body">'+lens+(onlyImage?'<div class="wk-links">'+action('note:'+n+'-'+letter+'-photo','Add a note')+action('read:'+n,'Read story '+n)+'</div>':fillIn)+'</div></div>',ctx,back);
  const at=id=>get('wk-'+id),paper=at('paper');
  let main=at('main'),factor=1,natW=1,natH=1,drag=null;
  function adjust(next,anchor){
   const w=paper.clientWidth,h=paper.clientHeight;
   if(!w||!h||!main.naturalWidth)return;
   natW=main.naturalWidth;natH=main.naturalHeight;
   const box=main.getBoundingClientRect();
   const x=anchor?clip01((anchor.x-box.left)/box.width):(paper.scrollLeft+w/2)/Math.max(w,box.width);
   const y=anchor?clip01((anchor.y-box.top)/box.height):(paper.scrollTop+h/2)/Math.max(h,box.height);
   factor=Math.max(1,Math.min(8,next));
   const unit=Math.min(w/natW,h/natH)*factor,W=Math.floor(natW*unit),H=Math.floor(natH*unit);
   main.style.width=W+'px';main.style.height=H+'px';main.style.margin=Math.max(0,(h-H)/2)+'px auto 0';
   paper.scrollLeft=clip01(x)*W-w/2;paper.scrollTop=clip01(y)*H-h/2;
   paper.style.cursor=factor===1?'zoom-in':'grab';paper.style.touchAction=factor===1?'pan-y':'none';
   at('zoom').textContent=Math.round(100*factor)+'%';at('minus').disabled=factor<=1;at('plus').disabled=factor>=8
  }
  function clip01(v){return Math.max(0,Math.min(1,v))}
  function watchPage(){
   main.onload=()=>{if(main.isConnected)adjust(1)};
   if(main.complete&&main.naturalWidth)adjust(1)
  }
  watchPage();
  if(typeof ResizeObserver==='function'){
   const observer=new ResizeObserver(()=>{if(!paper.isConnected)observer.disconnect();else adjust(factor)});
   observer.observe(paper)
  }
  for(const btn of field.content.querySelectorAll('[data-wkpic]'))btn.onclick=()=>{
   const pic=btn.dataset.wkpic;
   if(main.dataset.photo===images[pic])return;
   work.pic=pic;factor=1;at('label').textContent=pictureLabel(pic);
   const fresh=document.createElement('img');fresh.alt='Original picture '+String.fromCharCode(65+s.pics.indexOf(pic))+' for story '+n;
   fresh.draggable=false;fresh.dataset.photo=images[pic];fresh.id=main.id;main.replaceWith(fresh);main=fresh;watchPage();
   for(const other of field.content.querySelectorAll('[data-wkpic]'))other.setAttribute('aria-pressed',String(btn===other))
  };
  at('plus').onclick=()=>adjust(factor*1.6);
  at('minus').onclick=()=>adjust(factor/1.6);
  at('fit').onclick=()=>adjust(1);
  at('contrast').onchange=e=>paper.classList.toggle('wk-ink',e.target.checked);
  paper.onpointerdown=e=>{
   if(e.button||e.target!==main||main.hasAttribute('data-broken'))return;
   paper.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:paper.scrollLeft,top:paper.scrollTop,moved:false}
  };
  paper.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return;
   const x=e.clientX-drag.x,y=e.clientY-drag.y;
   if(Math.hypot(x,y)<5&&!drag.moved)return;
   drag.moved=true;paper.scrollLeft=drag.left-x;paper.scrollTop=drag.top-y
  };
  paper.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   if(!drag.moved)adjust(factor>=7.9?1:factor*2,{x:e.clientX,y:e.clientY});
   drag=null
  };
  paper.onlostpointercapture=paper.onpointercancel=()=>{drag=null};
  if(onlyImage)return;
  if(at('sure'))at('sure').value=work.sure;
  const fieldNames=['literal','meaning','other','source','sure'];
  const refresh=()=>{for(const id of fieldNames)if(at(id))work[id]=at(id).value;work.checked=at('check').checked};
  for(const id of fieldNames)if(at(id))at(id).oninput=refresh;
  at('check').onchange=()=>{refresh();renderJobs();at('state').textContent=work.checked?'Ticked for this visit. Nothing has been sent.':'Tick removed.'};
  if(at('copy'))at('copy').onclick=async()=>{
   const msg=at('copied'),req=at('request');
   try{await navigator.clipboard.writeText(task.query);msg.textContent='Copied. Nothing has been sent.'}
   catch{if(req.isConnected){req.select();msg.textContent='Copy the selected text.'}}
  };
  at('review').onclick=()=>{
   refresh();
   if(!fieldNames.some(key=>work[key]?.trim())){at('state').textContent='Add a reading, a memory, or the result of your search first.';return}
   const ref=n+'-'+letter+'-job'+task.id;
   const value=[task.title,task.pair?'Pictures '+letter+' and '+String.fromCharCode(65+s.pics.indexOf(task.pair)):'',work.literal.trim()?(scand?'My reading':'What I found')+'\n'+work.literal.trim():'',work.sure,
    work.other.trim()?'Another reading\n'+work.other.trim():'',work.meaning.trim()?(kind==='memory'?'My memory':'What I think it means')+'\n'+work.meaning.trim():'',work.source.trim()?(scand?'Where on the page':'Source or reference')+'\n'+work.source.trim():''].filter(Boolean).join('\n\n');
   const m=draft[ref]||(draft[ref]={only:true,body:''});
   if(!m.body||m.body===work.transfer)m.body=value;
   else if(value!==work.transfer&&!m.body.includes(value))m.body+='\n\n'+value;
   work.transfer=value;renderJobs();book('note',ref)
  }
 }

 function articleActions(k,arg,el){
  if(workActions(k,arg,el))return true;
  if(k==='compare'){
   const [n,i,b]=arg.split('-').map(Number),area=el.closest('.fp-compare');
   area.innerHTML=comparisonHTML(n,i,!!b);
   area.querySelector('.fp-chip[aria-pressed="true"]')?.focus({preventScroll:true})
  }else if(k==='room'){
   const area=el.closest('.fp-plan');area.innerHTML=roomBlock(+arg);area.querySelector('.fp-r'+arg)?.focus({preventScroll:true})
  }else if(k==='research'){dismiss();if(arg==='sources')overview.openSources();else overview.openResearch(arg||'new')}
  else if(k==='relationship'){const [start,end]=arg.split('-').map(Number);dismiss();overview.openFinder(start,'link',end)}
  else if(k==='voice'){book('note',arg);openRecording()}
  else return false;
  return true
 }


 // Voice recordings live in memory. They can leave the page only by a
 // deliberate save or the device's share sheet. Never include the URL.
 const voiceNotes=new Map(),voiceLabels=new Map(),savedNotes=new Set();
 function listClips(){
  let box=get('myclips');
  if(!box){
   qs('.tm').insertAdjacentHTML('beforeend','<section id="tm-myclips" aria-label="Your recordings" hidden></section>');box=get('myclips')
  }
  box.hidden=!voiceNotes.size;
  box.innerHTML='<h3>Your recordings in this tab</h3><p>Choose a recording to listen, share, or save. Closing this page clears these copies.</p>'+
   '<div class="fp-actions">'+ls([...voiceNotes.keys()],id=>action('note:'+id,es(voiceLabels.get(id)||voiceName(id))+(savedNotes.has(id)?'':' · unsaved'),'tm-text'))+'</div>'
 }
 function keepVoice(id,file){voiceNotes.set(id,file);savedNotes.delete(id);listClips()}
 function protectVoice(e){
  if(recording||[...voiceNotes.keys()].some(id=>!savedNotes.has(id))){e.preventDefault();e.returnValue=''}
 }
 window.addEventListener('beforeunload',protectVoice);
 let recording=null,clipUrl='',clipId='',voiceLabel='';
 const voiceReady=()=>!!(navigator.mediaDevices?.getUserMedia&&window.MediaRecorder);
 const micTime=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
 function clearAudio(){
  if(clipUrl){URL.revokeObjectURL(clipUrl);clipUrl=''}
 }
 function stopClip(){
  const s=recording;if(!s)return;
  s.wait=false;clearInterval(s.clock);
  if(s.recorder&&s.recorder.state!=='inactive')try{s.recorder.stop()}catch{}
  if(s.stream)for(const track of s.stream.getTracks())track.stop();
  if(!s.recorder){recording=null;showVoice('Microphone request cancelled.')}
 }
 function leaveClip(){
  clipId='';stopClip();clearAudio()
 }
 function voiceForm(){
  return '<details class="fp-voice" id="tm-voice"><summary>Record or attach a voice note</summary>'+
   '<p>Say who you are and what you remember. Please say whether the family can hear your recording. It stays in this tab until you save or share it. Closing or reloading the page loses this copy.</p>'+
   '<div id="tm-voicedesk"></div><p id="tm-vnotice" role="status"></p></details>'
 }
 function openRecording(){
  const el=get('voice');if(!el)return;
  el.open=true;el.scrollIntoView({block:'nearest'});el.querySelector('button')?.focus({preventScroll:true})
 }
 function showVoice(notice=''){
  const desk=get('voicedesk');if(!desk||!clipId)return;
  const file=voiceNotes.get(clipId);
  clearAudio();
  if(recording){
   desk.innerHTML='<div class="fp-actions"><span class="fp-time" id="tm-clock">'+(recording.wait?'Waiting for permission…':'0:00')+'</span>'+action('mic:stop',recording.wait?'Cancel':'Stop recording','fp-stop')+'</div>';
  }else if(file){
   clipUrl=URL.createObjectURL(file);
   let native=false;
   try{native=!!navigator.share&&!!navigator.canShare?.({files:[file]})}catch{}
   desk.innerHTML='<audio id="tm-listen" controls playsinline></audio><div class="fp-actions">'+
    action('mic:save','Save recording','tm-deep')+(native?action('mic:send','Share recording…'):'')+action('mic:remove','Remove','tm-text')+'</div>'+
    '<p class="fp-sub">Save a copy, then attach it to your message. '+(native?'You can also use Share recording to choose an app and a recipient. ':'')+'The email and WhatsApp buttons below don’t attach a recording.</p>';
   get('listen').src=clipUrl
  }else{
   desk.innerHTML='<div class="fp-actions">'+(voiceReady()?action('mic:record','Start recording','tm-deep')+'<span>Up to 4 minutes</span>':'<span>Recording isn’t available here. You can record in WhatsApp or choose a sound file.</span>')+'</div>'+
    '<label for="tm-sound">Choose an existing recording</label><input type="file" id="tm-sound" accept="audio/*,.m4a,.ogg,.webm">';
   get('sound').onchange=ev=>{
    const f=ev.target.files?.[0];if(!f)return;
    if(!/^audio\//i.test(f.type)&&!/\.(m4a|aac|ogg|mp3|wav|webm|mp4|opus)$/i.test(f.name)){showVoice('Choose an audio recording.');return}
    if(f.size>32*1024*1024||!f.size){showVoice('Choose a recording of up to 32 MB.');return}
    const ext=f.name.split('.').pop().toLowerCase();
    const t=f.type||({'m4a':'audio/mp4','mp3':'audio/mpeg','webm':'audio/webm','ogg':'audio/ogg','wav':'audio/wav'}[ext])||'audio/mp4';
    const suffix=['mp3','ogg','mp4','opus','aac','wav','m4a','webm','flac','caf'].includes(ext)?ext:'m4a';
    keepVoice(clipId,new File([f],voiceName(clipId)+'.'+suffix,{type:t}));
    showVoice('Ready to listen. A copy is in this tab only.')
   }
  }
  get('vnotice').textContent=notice
 }
 const voiceName=id=>'Family-'+id.replaceAll(/[^a-zA-Z0-9-]/g,'').replaceAll(/-+/g,'-').replace(/-$/,'')+'-voice';
 async function startClip(){
  if(recording||!clipId||!voiceReady()||voiceNotes.has(clipId))return;
  const id=clipId,s={wait:true,stream:null,recorder:null,chunks:[],clock:null};
  recording=s;showVoice();
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(recording!==s||!s.wait||id!==clipId){stream.getTracks().forEach(t=>t.stop());return}
   s.stream=stream;s.wait=false;
   const mime=['audio/mp4','audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported?.(t));
   const rec=new MediaRecorder(stream,mime?{mimeType:mime}:{});s.recorder=rec;
   rec.ondataavailable=e=>{if(e.data?.size)s.chunks.push(e.data)};
   rec.onerror=()=>{s.failed=true;stopClip();if(recording===s){recording=null;showVoice('Recording stopped. Please try again or attach a sound file.')}};
   rec.onstop=()=>{
    clearInterval(s.clock);stream.getTracks().forEach(t=>t.stop());if(recording===s)recording=null;
    if(s.failed)return;
    const type=(rec.mimeType||s.chunks[0]?.type||'audio/webm').split(';')[0],ext=/mp4|aac/.test(type)?'m4a':/ogg/.test(type)?'ogg':'webm';
    if(s.chunks.length)keepVoice(id,new File(s.chunks,voiceName(id)+'.'+ext,{type}));
    if(clipId&&(!recording||recording===s))showVoice(clipId===id?(s.chunks.length?'Listen back before saving or sharing.':'No sound was captured. Please try again.'):'')
   };
   rec.start(1000);s.time=Date.now();showVoice('Recording. Stop when you’ve finished.');
   s.clock=setInterval(()=>{
    if(recording!==s||!get('clock')){clearInterval(s.clock);return}
    const seconds=Math.floor((Date.now()-s.time)/1000);get('clock').textContent=micTime(seconds);
    if(seconds>=240)stopClip()
   },250)
  }catch(e){
   clearInterval(s.clock);s.stream?.getTracks().forEach(t=>t.stop());
   if(recording===s){recording=null;showVoice('The microphone isn’t available. You can choose a recording or send a voice note in WhatsApp.')}
  }
 }
 async function micAction(arg){
  if(arg==='record'){await startClip();return}
  if(arg==='stop'){stopClip();return}
  const file=voiceNotes.get(clipId),status=get('vnotice');if(!file||!status)return;
  if(arg==='remove'){
   status.innerHTML='Remove the recording from this tab? '+action('mic:delete','Remove it')+' '+action('mic:cancel','Keep it');return
  }
  if(arg==='cancel'){status.textContent='Recording kept in this tab.';return}
  if(arg==='delete'){voiceNotes.delete(clipId);savedNotes.delete(clipId);voiceLabels.delete(clipId);listClips();showVoice('Removed from this tab.');return}
  if(arg==='save'){
   const a=document.createElement('a');a.download=file.name;a.href=clipUrl;a.click();savedNotes.add(clipId);listClips();
   status.textContent='Check your downloads for '+file.name+'. Attach the file to your message.';return
  }
  if(arg==='send'){
   const sentId=clipId,text=voiceLabel+(get('only')?.checked?' · Please keep this between us.':'');
   try{await navigator.share({files:[file],title:'Family recording',text});savedNotes.add(sentId);listClips();status.textContent='Check the message in the app you chose.'}
   catch(e){status.textContent=e.name==='AbortError'?'Sharing cancelled.':'This app couldn’t accept the recording. Save it and attach it to a message.'}
  }
 }
 window.addEventListener('pagehide',leaveClip);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopClip()});

 const storyEntries=S?S.map(z=>norm([pad(z.id),z.title,z.when,z.keywords||'',...z.body,z.caption,storyPlaces(z.id),guideLine(z.id),...idsInStory(z.id).flatMap(i=>[db.rel[i].n,db.rel[i].full,db.rel[i].search])].join(' '))):[];
 const whoBtn=(i,name='')=>action('gotoperson:'+i,es(name||db.rel[i].n),'ft-who');
 const sections=()=>'<label class="tm-seek">Family or subject<select id="tm-shelfpick">'+as(0,'All stories')+ls(db.shelves,([title],i)=>as(i+1,title))+'</select></label>';
 function feedList(txt=''){
  const words=norm(txt).split(' ').filter(Boolean),branch=shelfGroup?db.shelves[shelfGroup-1]:null;
  const found=branch?branch[2].map(n=>S[n-1]):S;
  let show=found.filter(o=>!words.length||words.every(v=>storyEntries[o.id-1].includes(v)));
  if(/^\d{1,3}$/.test(txt)&&+txt>0)show.sort((a,b)=>Number(b.id===+txt)-Number(a.id===+txt));
  let top='';
  if(!words.length&&!branch){
   const openers=[...new Set([...(db.featuredStories||[]),165,...(db.discoveries?.stories||[]).filter((id,j,arr)=>arr.findIndex(n=>S[n-1].pics[0]===S[id-1].pics[0])===j),152,53,147,124,142,5,166,168])];
   top='<div class="ft-browse">'+ls(openers,n=>{
    const z=S[n-1];const k=n===147?z.pics[4]:z.pics[0];
    const thumbnail=picture(k).replace('data-do="pic:'+k+'"','data-do="read:'+n+'"').replace(/aria-label="[^"]*"/,'aria-label="'+es(z.title)+'"');
    return '<div>'+thumbnail+action('read:'+n,es(z.title),'ft-choose')+'<span>'+es(z.when)+'</span></div>'
   })+'</div><details class="ft-branches"><summary>Browse all nine sections</summary>'+ls(db.shelves,([title,desc,ids],i)=>action('shelf:'+(i+1),'<b>'+es(title)+'</b><small>'+es(desc)+'</small>','ft-shelf'))+'</details>'
  }
  let count=show.length===1?'1 story':show.length+' stories';
  get('chapters').innerHTML=top+(branch?'<p class="ft-lead">'+es(branch[1])+'</p>':'')+
   '<div class="ft-count">'+count+(words.length||branch?action('shelf:0','Clear filters','tm-text'):'')+'</div>'+
   (show.length?ls(show,z=>action('read:'+z.id,'<b>'+pad(z.id)+'</b><span><strong>'+es(z.title)+'</strong><small>'+es(z.when)+'</small><span class="ft-sentence">'+es(guideLine(z.id))+'</span></span>','tm-ridx')):'<p>Try another name, place, or year.</p>')
 }
 function explainArticle(n,s,picks,associated){
  const people=idsInStory(n),references=db.albumSources?.[n]||[];
  const suggestions=(db.topics||[]).filter(t=>t.s.includes(n));
  const related=db.cross?.[n]||[];
  const lead='<p class="ft-lead">'+es(guideLine(n))+'</p>';
  const who=people.length?'<div class="ft-roster"><span>On the tree</span>'+ls(people,i=>whoBtn(i))+'</div>':'';
  const family=(db.records||[]).filter(row=>!row[1]&&row[5].includes(n));
  const testimony=family.length?'<details class="ft-memory"><summary>Family recollections ('+family.length+')</summary>'+
   ls(family,([title,,,note])=>'<p><strong>'+es(title)+'</strong><br>'+es(note)+'</p>')+'</details>':'';
  const after='<section class="ft-after">'+testimony+(references.length?'<details><summary>Published records and sources ('+references.length+')</summary><ul>'+ls(references,([name,url])=>'<li><a target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="'+es(url)+'">'+es(name)+' ↗</a></li>')+'</ul></details>':'')+
   (suggestions.length?'<div class="ft-qrel"><strong>Questions for the family</strong>'+ls(suggestions.slice(0,3),t=>action('gototopic:'+t.id,es(t.t),'tm-text'))+'</div>':'')+
   (related.length?'<h3>Related stories</h3>'+ls(related,k=>action('read:'+k,'<b>'+es(S[k-1].title)+'</b><small>'+es(guideLine(k))+'</small>','ft-shelf')):'')+'</section>';
  const intro='<div class="tm-label">'+es(s.when)+'</div><h2>'+es(s.title)+'</h2>'+lead;
  const images='<div class="tm-shelf'+(s.pics.length===1?' tm-one':'')+'">'+picks+'</div><p class="tm-caption">'+es(s.caption)+'</p>';
  const mapped=ls(associated,e=>action('located:'+e.id,es(loc(e.p)+' · '+(e.untimed?'undated':e.d))+' on the map'));
  const text=ls(s.body,p=>'<p class="tm-sbody">'+es(p)+'</p>')+(n===80?db.ui[4]+ls(db.tale,x=>'<p class="tm-sbody">'+es(x)+'</p>')+'</details>':'');
  return '<article class="tm-ch ft-story">'+intro+who+text+(s.listen?'<div class="fp-links wk-listen">'+linksHTML([s.listen])+'</div>':'')+(s.plates?'<div class="va-cta">'+plateLink(s.plates,'tm-deep')+'</div>':'')+storyExtra(n)+images+
   '<div class="tm-wrap">'+action('note:'+n,'Add a memory or a correction','tm-deep')+shareLink(''+n,'Copy story link')+mapped+'</div>'+jobButtons(n)+storyTail(n)+after+
   '<div class="tm-wrap tm-ends">'+(n>1?action('turn:'+(n-1),'‹ '+sn(n-1)):'')+action('index','All stories')+(n<S.length?action('turn:'+(n+1),sn(n+1)+' ›'):'')+'</div></article>'
 }
 function captioned(k,n,letter){
  const points=db.groupGuide?.[k]||[],photo='<img data-photo="'+images[k]+'" alt="'+es(docTitle(k))+'">';
  if(!points.length)return '<button type="button" class="tm-blow" data-do="bigger" aria-label="Enlarge or reduce picture">'+photo+'</button>';
  const dense=points.length>15;
  const mark=(p,i,list)=>{
   const [x,y,id,guess,role]=p,label=(role||(id?db.rel[id].n:'Who is this?'))+(guess?' (TBC)':''),doit=id?'gotoperson:'+id:'note:'+n+'-'+(letter||'')+'-'+(i+1);
   if(list)return action(doit,'<b>'+(i+1)+'</b> '+es(label),guess?'ft-tag ft-uncertain':'ft-tag');
   return '<button type="button" class="ft-badge'+(guess?' ft-guess':'')+'" data-do="'+doit+'" aria-label="'+es((i+1)+'. '+label)+'" title="'+es(label)+'" style="left:'+(100*x)+'%;top:'+(100*y)+'%">'+(i+1)+'</button>'
  };
  return '<div class="ft-keyed'+(dense?' ft-crowd':'')+'"><div class="tm-blow"><div class="ft-target'+(dense?' ft-muted':'')+'">'+photo+ls(points,(p,i)=>mark(p,i,false))+'</div></div>'+
   '<div class="tm-wrap">'+action('markers',dense?'Show numbers':'Hide numbers','ft-toggle')+(dense?'<small>Drag the enlarged picture sideways to see the whole group.</small>':'')+'<small>'+(points.some(t=>t[2])?'Choose a name to see the person on the tree.':es(db.badgeCaptions?.[k]||''))+''+(points.some(q=>q[3])?' TBC marks a suggested identification.':'')+(points.some(q=>!q[2])?' Select a number to add a name or a voice note.':'')+'</small></div>'+
   (dense?'<details class="ft-people"><summary>Choose from the numbered list ('+points.length+')</summary>':'')+
   '<div class="ft-tags">'+ls(points,(p,i)=>mark(p,i,true))+'</div>'+(dense?'</details>':'')+'</div>'
 }
 function entryPic(k){return S.find(z=>z.pics.includes(k))}
 let shelfWord='',shelfAt=0;
 function galleryData(){
  const seen=new Set(),photos=[];
  S.forEach(s=>s.pics.forEach((key,i)=>{
   if(!seen.has(key)&&images[key]){
    seen.add(key);
    const letter=s.pics.length>1?String.fromCharCode(65+i):'';
    const sign=pad(s.id)+(letter?' '+letter:'');
    const terms=norm([sign,sign.replace(/ /g,''),docTitle(key),s.title,s.when,s.caption,storyPlaces(s.id),db.prompts?.[key]||'',db.help?.[key]?.[3]||'',...s.body,...idsInStory(s.id).flatMap(i=>[db.rel[i].n,db.rel[i].search])].join(' '));
    photos.push({s,key,sign,terms})
   }
  }));
  return photos
 }
 function fillShelf(items){
  const words=norm(shelfWord).split(' ').filter(Boolean),rows=items.filter(x=>words.every(w=>x.terms.includes(w)));
  const count=rows.length,take=18;
  if(shelfAt>=count||shelfAt<0)shelfAt=0;
  const shown=rows.slice(shelfAt,shelfAt+take);
  const ends=()=>'<div class="tm-wrap tm-ends">'+(shelfAt?action('shelfp:-1','‹ Previous'):'')+'<small>'+(count?(shelfAt+1)+'–'+(shelfAt+shown.length)+' of '+count:'No matching pictures')+'</small>'+(shelfAt+take<count?action('shelfp:1','Next ›'):'')+'</div>';
  get('gallery').innerHTML=ends()+'<div class="tm-shelf">'+ls(shown,({s,key,sign})=>'<div>'+picture(key).replace('data-do="pic:'+key+'"','data-do="pic:'+key+'~'+s.id+'"')+'<strong>'+sign+' · '+es(docTitle(key))+'</strong>'+action('read:'+s.id,es(s.title),'tm-text')+'</div>')+'</div>'+(count>4?ends():'')
 }
 const shareLink=(suffix,label)=>db.web&&db.web.share?action('share:'+suffix,label,'k-share'):'';
 function openEntry(request){
  if(/^plates\d{3}$/.test(request)&&vg){book('plates',request.slice(6));return}
  if(/^desk\d{0,2}$/.test(request)){
   const task=jobById(request.slice(4));overview.openResearch('desk');
   if(task)book('review',task.id);
   return
  }
  const coneLink=/^(cone|ancestry)(\d+)-(\d+)$/.exec(request);
  if(request==='cone'||coneLink){
   if(coneLink&&db.rel[coneLink[2]]&&db.rel[coneLink[3]])overview.openCone(+coneLink[3],+coneLink[2],coneLink[1]==='ancestry');
   else overview.openCone();
   return
  }
  if(request==='sources'||/^(?:refs|source)\d+$/.test(request)){
   overview.openSources(request.startsWith('refs')?Number(request.slice(4)):0,request.startsWith('source')?Number(request.slice(6)):0);return
  }
  const novel=/^(b|link|life|case|checks|fan)(\d+)(?:-(\d+))?$/.exec(request);
  if(novel){
   const [,prefix,a,b]=novel,n=+a;
   if(prefix==='life')overview.openLife(n);
   else if(prefix==='case')overview.openResearch('case',n);
   else if(prefix==='checks')overview.openResearch('check',n);
   else if(db.rel[n])overview.openFinder(n,prefix==='b'?'branch':prefix==='fan'?'fan':'link',+b||0);
   return
  }
  if(['research','updates','walk','ideas','log'].includes(request)){overview.openResearch(request==='research'?'new':request);return}
  if(request==='tree'||/^p\d+$/.test(request)){const i=+request.slice(1);overview.openFull(db.rel[i]?i:1);return}
  if(request==='questions'||/^q\d+$/.test(request)){overview.openQuestions(+request.slice(1)||'list');return}
  if(request==='stories'||request==='photos'){book(request==='photos'?'gallery':'index','');return}
  const hit=/^(\d{1,3})([A-Z])?$/.exec(request);
  if(!hit||!S[Number(hit[1])-1])return;
  const item=S[Number(hit[1])-1],key=hit[2]&&item.pics[hit[2].charCodeAt(0)-65];
  if(key)book('pic',key+'~'+item.id);else book('read',''+item.id)
 }
 function book(doit,arg,back=false){
  const ctx=[doit,arg];let s;
  if(doit==='plates'){showPlates(arg,ctx,back)}else if(doit==='review'){
   const task=jobById(arg);if(task)readingPage(task,ctx,back)
  }else if(doit==='lens'){
   const [num,key]=arg.split('~'),s=S[+num-1];
   if(!s?.pics.includes(key))return;
   const letter=String.fromCharCode(65+s.pics.indexOf(key));
   readingPage({s:s.id,code:key,letter,id:'lens'+s.id+letter,ask:docTitle(key)},ctx,back,true)
  }else if(doit==='film'&&db.web){
   modal('The family map','<div class="k-movie"><video playsinline controls aria-label="The family map" id="tm-movie"></video><p id="tm-loading" role="status">Opening the film…</p></div>',ctx,back);
   db.web.film(get('movie'),get('loading'))
  }else if(doit==='index'){
   modal('Stories and photographs',db.ui[5]+action('read:1','The original tree')+action('gallery','All pictures')+action('idpics','Who’s in these pictures?')+action('research:updates','Family updates')+action('research:new','New research')+action('research:desk','Can you help?')+action('research:sources','Sources')+action('credits','Acknowledgements')+'</div><div class="ft-filters">'+sections()+'<label class="tm-seek">Find a story<input type="search" id="tm-seek" placeholder="Name, place, story number, or any words"></label></div><div id="tm-chapters"></div></div>',ctx,back);
   get('shelfpick').value=shelfGroup;get('shelfpick').onchange=e=>{shelfGroup=+e.target.value;feedList(stateBook)};
   get('seek').value=stateBook;get('seek').oninput=e=>{stateBook=e.target.value;feedList(stateBook)};feedList(stateBook)
  }else if(doit==='credits'){
   modal('Photographs and sources','<div class="tm-ch">'+ls(db.credit,([n,t])=>'<h3>'+es(n)+'</h3><p>'+es(t)+'</p>')+'</div>',ctx,back)
  }else if(doit==='gallery'){
   const all=galleryData();
   modal('All '+all.length+' pictures','<div class="tm-ch"><div class="tm-wrap">'+action('idpics','Photographs to identify')+action('index','All stories')+(vg?plateLink(vg.defaultPage,'tm-deep'):'')+'</div><label class="tm-seek">Find a picture or a story<input id="tm-look" type="search" placeholder="Name, place, date, or picture number"></label><div id="tm-gallery"></div></div>',ctx,back);
   get('look').value=shelfWord;get('look').oninput=e=>{shelfWord=e.target.value;shelfAt=0;fillShelf(all)};fillShelf(all)
  }else if(doit==='idpics'){
   modal('Photographs to identify','<div class="tm-ch"><p>If you recognise someone, count from the left as you look at the picture. A date, a place, or a memory of who took the photograph would also help.</p><div class="tm-wrap">'+action('gallery','All '+galleryData().length+' pictures','tm-deep')+action('index','All stories')+'</div><div class="tm-shelf">'+ls(Object.entries(db.help),([k,[n,a,t,p]])=>'<div>'+picture(k)+'<strong>'+pad(n)+' '+es(a)+' · '+es(t)+'</strong><p>'+es(p)+'</p>'+action('note:'+n+'-'+a,'Add a name or a note','tm-text')+'</div>')+'</div></div>',ctx,back)
  }else if(doit==='read'){
   const n=Number(arg);s=S[n-1];
   if(!s)return;
   const associated=E.filter(e=>e.s.includes(n));
   const picks=ls(s.pics,(k,i)=>'<figure>'+picture(k).replace('data-do="pic:'+k+'"','data-do="pic:'+k+'~'+n+'"')+'<figcaption>'+(s.pics.length>1?String.fromCharCode(65+i)+' · ':'')+es(docTitle(k))+(db.groupGuide?.[k]?action('pic:'+k+'~'+n,'Who’s who in this picture?','tm-text'):'')+'</figcaption></figure>');
   modal(sn(n),explainArticle(n,s,picks,associated),ctx,back)
  }else if(doit==='pic'){
   const [k,num]=arg.split('~'),a=stack[stack.length-(back?2:1)];
   s=S[(Number(num)||(a?.[0]==='read'?Number(a[1]):a?.[0]==='idpics'?db.help[k]?.[0]:current?.s.find(id=>S[id-1].pics.includes(k))))-1]||entryPic(k);
   if(!s?.pics.includes(k))s=entryPic(k);if(!s)return;
   const n=s.id,i=s.pics.indexOf(k),lettr=s.pics.length>1?String.fromCharCode(65+i):'';
   const footer=picFooter(k,n,lettr);
   modal(sn(n)+(lettr?' · Picture '+lettr:''),'<div class="tm-ch tm-photo">'+captioned(k,n,lettr)+'<div class="tm-wrap">'+(i? action('other:'+s.pics[i-1]+'~'+n,'‹ Previous'):'')+action('bigger','Change size')+action('lens:'+n+'~'+k,'Look closely')+ls(workList.filter(t=>t.s===n&&t.code===k),t=>action('review:'+t.id,t.kind==='read'?'Read the writing':'Help with this question'))+(i<s.pics.length-1?action('other:'+s.pics[i+1]+'~'+n,'Next ›'):'')+'</div>'+footer+'</div>',ctx,back)
  }else if(doit==='note'){
   const [num,letter='',marker='']=String(arg||'general').split('-');
   const s=S[Number(num)-1];
   const subject=num.startsWith('p')?db.rel[+num.slice(1)]:null;
   const familyEntry=!!subject&&letter==='relative';
   const reply=familyEntry?{ask:''}:replySubject(arg,s,letter,marker),memoId=[num,letter,marker].join('-');
   const reference=num.startsWith('ref')?db.records[Number(num.slice(3))-1]:null;const prefix=familyEntry?'Family of '+subject.n+' · tree entry '+subject.id:reference?'Source · '+reference[0]:subject?'Family tree · '+subject.n:s?reply.ref+' · '+s.title:db.ui[7];
   const familyFields=familyEntry?
     '<div class="ft-relative"><h3>'+es(subject.n)+'</h3><p>A first name or nickname is enough. For children, please leave out birthdays, schools, and addresses.</p>'+
     '<div id="tm-relatives"></div><button type="button" id="tm-add-person">+ Add another relative</button></div>':'';
   modal(familyEntry?'Add a child or relative':db.ui[8],'<div class="tm-ch">'+(familyEntry?familyFields:'<h3>'+es(prefix)+db.ui[9])+
   (reply.ask?'<p class="fp-ask">'+es(reply.ask)+'</p>':'')+voiceForm()+
   '<label class="tm-seek">'+(familyEntry?'Anything else, including what still needs checking':'Your note')+'<textarea rows="'+(familyEntry?2:5)+'" id="tm-note" placeholder="I remember …"></textarea></label><label class="tm-seek">Your name, if you’d like to add it<input id="tm-sender" type="text"></label>'+
   (familyEntry?'<p class="ft-permission">Leave the box ticked to tell Benjamin privately. This applies to everyone in the note. Untick it only with permission from each person or, for a child, their parent or guardian.</p>':'')+
   db.ui[10]+'<p class="fp-policy">'+es(db.reviewNote)+'</p>'+
   db.ui[11]+action('copy','Copy note','tm-deep')+action('text','Save as text')+'<a class="tm-wa" href="https://wa.me/" id="tm-wa" rel="noreferrer noopener" target="_blank">Open WhatsApp ↗</a></div>'+
   '<p class="tm-quiet" id="tm-say" role="status">Nothing is sent automatically. A draft stays here until you close this file.</p><textarea class="tm-selectable" id="tm-fallback" readonly hidden aria-label="Note to copy"></textarea></div>',ctx,back);
   clipId=memoId;voiceLabel=prefix;voiceLabels.set(clipId,prefix);showVoice();if(voiceNotes.has(clipId))get('voice').open=true;
   const memo=draft[memoId]||(draft[memoId]={body:'',only:familyEntry});
   const relRows=[];
   const insertRelative=(saved={})=>{
    const section=document.createElement('fieldset'),row={section,saved};
    section.className='ft-relrow';
    section.innerHTML='<legend>Relative '+(relRows.length+1)+'</legend>'+
     '<label class="tm-seek">Name to use on the tree<input type="text" maxlength="110" autocomplete="off"></label>'+
     '<label class="tm-seek">How are they related to '+es(subject.n)+'?<select>'+
     ['Choose a relationship','Child','Parent','Partner or spouse','Sibling','Grandchild','Grandparent','Cousin','Stepchild','Stepparent','Half-sibling','Other or unsure'].map((name,i)=>as(i?name:'',name)).join('')+'</select></label>'+
     '<label class="tm-seek" hidden>Other parent, if known<input type="text" maxlength="110" autocomplete="off"><small>Leave this blank if you’re unsure. We’ll only link a parent you name.</small></label>'+
     '<label class="tm-seek">How do you know, or who can confirm it?<input type="text" maxlength="240" autocomplete="off" placeholder="For example, I’m their aunt"></label>'+
     (relRows.length?'<button type="button" class="tm-text">Leave this person out</button>':'');
    [row.name,row.role,row.parent,row.source]=section.querySelectorAll('input,select');
    for(const key of ['name','role','parent','source'])row[key].value=saved[key]||'';
    row.omit=section.querySelector('button');
    if(row.omit)row.omit.onclick=()=>{
     saved.out=!saved.out;
     if(!saved.out)get('only').checked=true;
     fill();
    };
    section.oninput=fill;
    relRows.push(row);get('relatives').appendChild(section);
    return row;
   };
   get('note').value=memo.body;get('sender').value=signature;get('only').checked=memo.only;
   const fill=()=>{
    memo.body=get('note').value;memo.only=get('only').checked;signature=get('sender').value;
    let details='';
    if(familyEntry){
     memo.people=relRows.map(row=>row.saved);
     details=relRows.map((row,i)=>{
      const saved=row.saved;
      for(const key of ['name','role','parent','source'])saved[key]=row[key].value;
      const [name,role,parent,source]=[saved.name,saved.role,saved.parent,saved.source].map(s=>s.trim());
      const child=role==='Child'||role==='Stepchild';
      row.parent.closest('label').hidden=!child;
      if(row.omit){
       row.omit.textContent=saved.out?'Include this person again':'Leave this person out';
       row.section.classList.toggle('ft-omitted',!!saved.out);
      }
      row.section.querySelector('legend').textContent='Relative '+(i+1)+(saved.out?' · left out':'');
      if(saved.out||(!name&&!role&&!source))return '';
      return [name?'Name · '+name:'Name to check',role?role+' of '+subject.n:'Relationship to check',child?(parent?'Other parent · '+parent:'No other parent specified'):'',source?'Source · '+source:'Source to check'].filter(Boolean).join('\n');
     }).filter(Boolean).join('\n\n');
    }
    message=[prefix,details,memo.body.trim(),signature.trim(),memo.only?'Please keep this between us.':familyEntry?'The family may see this on the tree once Benjamin has checked it.':''].filter(Boolean).join('\n\n');
    get('wa').href='https://wa.me/?text='+encodeURIComponent((s?(db.ui[6]+sn(s.id)+(letter?', picture '+letter:'')+(Number(marker)?', number '+Number(marker):'')+(marker==='case'?', question':'')):db.ui[7])+'\n');
    if(db.web&&db.web.reply){
     if(!get('email')){
      const button=document.createElement('a');button.id='tm-email';button.className='tm-wa';button.textContent=db.ui[12];get('wa').after(button);
     }
     get('email').href='mailto:'+db.web.reply+'?subject='+encodeURIComponent(prefix)+'&body='+encodeURIComponent(message);
     get('wa').parentElement.previousElementSibling.textContent=db.ui[13];
    }
    get('fallback').value=message;get('fallback').hidden=true;
    get('say').textContent=message.length>1200?'For a longer message, use Copy note or Save as text.':'Nothing is sent automatically. A draft stays here until you close this file.'
   };
   for(let q of ['note','sender','only'])get(q).oninput=fill;
   if(familyEntry){
    (memo.people||[{}]).forEach(saved=>insertRelative(saved));
    get('add-person').onclick=()=>{
     const row=insertRelative();
     get('only').checked=true;
     fill();
     row.section.scrollIntoView({block:'start'});row.name.focus({preventScroll:true});
    };
   }
   fill()
  }
 }
 let draft={},signature='',stateBook='';
 async function copyNote(){
  const fallback=get('fallback'),say=get('say');
  try{
   await navigator.clipboard.writeText(message);
   say.textContent=db.ui[14]
  }catch{
   fallback.hidden=false;fallback.focus();fallback.select();
   say.textContent=db.ui[15]
  }
 }
 function downloadNote(){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([message],{type:'text/plain;charset=utf-8'}));
  a.href=url;a.download=db.ui[16];a.click();setTimeout(()=>URL.revokeObjectURL(url),15000)
 }
 function act(ev){
  const el=ev.target.closest('[data-do]');if(!el||!root.contains(el))return;
  const [k,arg='']=el.dataset.do.split(':');
  if(k==='play'){if(timer)pause();else if(current){if(userBox||view!=='auto'){userBox=null;view='auto'} run()}return}
  pause();
  if(k==='mic'){micAction(arg);return}
  if(!priv&&articleActions(k,arg,el))return;
  if(k==='view'){view=arg;userBox=null;draw()}
  else if(k==='centre'){view='auto';userBox=null;draw()}
  else if(k==='in'||k==='out')bounds(k==='in'?.64:1.56);
  else if(k==='spot')focusSpot(arg);
  else if(k==='prev'||k==='next'||k==='to'){userBox=null;select(k==='to'?+arg:pos+(k==='prev'?-1:1),true,k==='to')}
  else if(k==='town'||k==='person'){setChoice(k,arg,false)}
  else if(k==='clear'){clearAll();filter()}
  else if(k==='located'){dismiss();overview.resumeAt(+arg)}
  else if(priv){if(k==='pic')inside.picture(arg,el)}
  else if(k==='gotoperson'){dismiss();overview.openFull(+arg)}
  else if(k==='gototopic'){dismiss();overview.openQuestions(+arg)}
  else if(k==='close')dismiss();
  else if(k==='back'){stack.pop();const z=stack[stack.length-1];if(z)book(z[0],z[1],true);else dismiss()}
  else if(k==='shelfp'){shelfAt+=Number(arg)*18;fillShelf(galleryData());field.dialog.scrollTop=0;qs('.tm-close').focus({preventScroll:true})}
  else if(k==='share'&&db.web?.share){db.web.share(arg,el)}
  else if(k==='shelf'){shelfGroup=+arg;stateBook='';get('seek').value='';get('shelfpick').value=shelfGroup;feedList('');field.dialog.scrollTop=0}
  else if(k==='markers'){
   const target=qs('.ft-target'),hidden=target.classList.toggle('ft-muted');
   el.textContent=hidden?'Show numbers':'Hide numbers';el.setAttribute('aria-pressed',String(!hidden));
   if(target.closest('.ft-crowd')){
    const box=target.parentElement;
    box.classList.toggle('tm-max',!hidden);
    if(!hidden){box.scrollLeft=Math.max(0,(box.scrollWidth-box.clientWidth)/2);box.scrollTop=Math.max(0,box.scrollHeight*.6-box.clientHeight/2)}
    box.scrollIntoView({block:'center'})
   }
  }
  else if(k==='bigger'){
   const box=qs('.tm-blow'),large=box.classList.toggle('tm-max');
   if(box.closest('.ft-crowd')){
    if(!large){box.querySelector('.ft-target').classList.add('ft-muted');const toggle=qs('.ft-toggle');toggle.textContent='Show numbers';toggle.setAttribute('aria-pressed','false')}
    if(large){box.scrollLeft=Math.max(0,(box.scrollWidth-box.clientWidth)/2);box.scrollTop=Math.max(0,box.scrollHeight*.6-box.clientHeight/2)}
   }
  }
  else if(k==='copy')copyNote();
  else if(k==='text')downloadNote();
  else if(k==='other'||k==='turn'){stack.pop();book(k==='other'?'pic':'read',arg)}
  else book(k,arg)
 }
 function keysIn(ev){
  if(overview?.shown||ev.target.closest('input,select,textarea,button,a,dialog'))return;
  if(ev.target.closest('svg [data-do]')&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();act(ev);return}
  if(ev.key==='ArrowLeft'||ev.key==='ArrowRight'){ev.preventDefault();pause();select(pos+(ev.key==='ArrowLeft'?-1:1))}
 }
 field.section.onchange=()=>{field.who.value='';field.town.value='';field.find.value='';filter()};
 function changeLimit(e){
  if(field.section.value==='tour'||e.target.value)field.section.value='all';
  field.find.value='';
  filter()
 }
 field.town.onchange=changeLimit;field.who.onchange=changeLimit;
 field.tbc.onchange=()=>filter(current?.id);
 field.trail.onchange=()=>draw();
 field.speed.onchange=()=>{if(timer){pause();run()}};
 field.find.oninput=()=>{field.section.value='all';field.town.value='';field.who.value='';filter()};
 field.year.oninput=()=>{
  pause();userBox=null;const y=+field.year.value;
  let index=active.findIndex(e=>e.y===y);
  if(index<0){index=active.findIndex(e=>e.y>y);index=index<0?active.length-1:Math.max(0,index-1)}
  select(index,false);field.year.value=y
 };
 field.year.onchange=()=>{if(current)select(pos,false)};
 if(!priv)field.dialog.oncancel=e=>{e.preventDefault();dismiss()};
 const redraw=()=>{cancelAnimationFrame(small);small=requestAnimationFrame(()=>{if(root.isConnected&&current)draw()})};
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(redraw):null;
 resize?.observe(field.board);
 const shell=qs('.tm');
 shell.addEventListener('click',act);shell.addEventListener('keydown',keysIn);
 function vis(){if(document.hidden)pause()}
 document.addEventListener('visibilitychange',vis);
 field.geo.onpointerdown=ev=>{
  if(!state||ev.target.closest('[data-do]')||ev.pointerType==='touch'&&!userBox)return;
  pause();ev.preventDefault();field.geo.setPointerCapture(ev.pointerId);
  drag=[ev.clientX,ev.clientY,state.cx,state.cy];field.geo.style.cursor='grabbing'
 };
 field.geo.onpointermove=ev=>{
  if(!drag||!state)return;
  userBox=state.box.slice();userBox[0]=drag[2]-(ev.clientX-drag[0])/(state.sc*state.fac);userBox[1]=drag[3]+(ev.clientY-drag[1])/state.sc;
  redraw()
 };
 field.geo.onpointercancel=field.geo.onpointerup=field.geo.onlostpointercapture=()=>{drag=null;field.geo.style.cursor=''};

 function combinedView(){
  const rm=db.rel,F=db.unions,people=Object.values(rm),shell=qs('.tm');
  const menuName=n=>n.menu||n.n;
  const surn=x=>x.n.split(' ').slice(-1)[0];
  const byname=people.slice().sort((a,b)=>surn(a).localeCompare(surn(b),'en')||a.n.localeCompare(b.n,'en'));
  const byTown=Object.fromEntries(towns.map(k=>[k,E.filter(e=>e.p===k)])),byPerson=id=>E.filter(e=>e.w.includes(Number(id)));
  const str=(k,v,cl='',aria='')=>'<button type="button" class="'+cl+'" data-kin="'+es(k)+'"'+(aria?' aria-label="'+es(aria)+'" title="'+es(aria)+'"':'')+'>'+v+'</button>';
  const stbtn=(n,title)=>priv?jump('story/'+n,title):action('read:'+n,es(title),'tm-text');
  const noSrc='_none_';
  const parts=['world','eu','gb','ldn'];
  const pf=id=>qs('#ka-'+id);
  const leaf=ev=>ev.target.closest('[data-kin]');
  const titleOf=key=>P[key].title;
  const peopleNames=(arr)=>arr.map(i=>rm[i].n).join(', ');
  const stops=Object.keys(P),per=(arr)=>[...new Set(arr)].sort((a,b)=>a-b);
  const guide={gb:'Britain',ldn:'London',eu:'Europe',world:'World',all:'All places'};
  let sel=item(db.start),pick=0,zone='all',scope='place',bag=byTown[sel.p],runTimer=null,playing=false;
  let wanted=new Set(),win=0,shown=true,wide=false,freeFrame=null,middle=null,treeModel=null,centreTree=true;
  const nodeMaps=new Map(),tiny=()=>window.innerWidth<=730,clip=(x,a,b)=>Math.max(a,Math.min(b,x));
  const otherGuide=priv?'':str('album','Stories')+str('pictures','Photos')+str('research','Research')+str('tour','Tour')+(db.web?str('film','Film','k-film','Watch the family film · 3 min 31 sec'):'')+str('feedback',db.ui[17],'k-contact',db.ui[18]);
  const tabbar='<nav class="k-switch" aria-label="Family album">'+str('main','Map &amp; tree')+str('full','Full tree','ft-go')+str('circle','Circle')+str('cone','3D cone')+(!priv?str('find','Find me')+str('questions','Questions'):str('tour','Tour'))+otherGuide+'</nav>';
  const led=(txt,id,opts,descr)=>'<label class="k-dropdown"><span>'+txt+'</span><select id="ka-'+id+'" aria-label="'+descr+'">'+opts+'</select></label>';
  const detail='<div id="ka-detail"></div>';
  const mapzone='<section class="k-side"><div class="k-controls">'+led('Place','pin',ls(towns,k=>as(k,loc(k)+(byTown[k].length>1?' · '+byTown[k].length:''))),'Choose a place')+
    '<div class="k-mapviews">'+ls(Object.entries({all:'All',gb:'Britain',ldn:'London',world:'World'}),([k,v])=>str('map:'+k,v,'','Map · '+guide[k]))+'</div></div>'+
    '<div class="k-map" id="ka-map"><div id="ka-plot"></div><div class="k-toolbar">'+str('zoom:in','+','','Zoom map in')+str('zoom:out','−','','Zoom map out')+str('map:all','⌂','','Fit all places')+'</div></div></section>';
  const treezone='<section class="k-side k-names"><div class="k-controls">'+led('Person','name',as('','Family at this place')+ls(byname,n=>as(n.id,menuName(n)+(byPerson(n.id).length?' · '+byPerson(n.id).length:''))),'Choose someone in the tree')+
    '<div class="k-mapviews">'+str('lives','Lifetimes','','See lifetimes and dated records')+str('wide','Show all','','Show everyone alongside the map')+'</div></div>'+
    '<div class="k-context" id="ka-context" role="status"></div><div class="k-tree" id="ka-tree" tabindex="0" role="region" aria-label="Family tree. Select a person to see their places."><div id="ka-graph"></div></div></section>';
  const timeline='<div class="k-dates"><div class="k-period"><button type="button" data-kin="tick" id="ka-play" title="Play through the years" aria-label="Play through the years">▶</button><span id="ka-when"></span></div>'+
    '<div class="k-axis" id="ka-axis"><div id="ka-bands"></div><input type="range" id="ka-range" min="1799" max="2026" step="1" aria-label="Move to the nearest family event"><div class="k-years">'+ls([1799,1825,1850,1875,1900,1925,1950,1975,2000,2026],(y,i)=>'<span style="left:'+((y-1799)*100/227)+'%">'+y+'</span>')+'</div></div>'+
    '<div class="k-arrows">'+str('event:prev','‹','','Previous event by date')+str('event:next','›','','Next event by date')+'</div></div>';
  const content='<div class="k-view">'+timeline+'<div class="k-atlas">'+mapzone+treezone+'</div><div id="ka-life" hidden></div><div id="ka-tabs"></div>'+detail+'<div class="k-key"><span><b></b>Selected</span><span><b></b>Also linked</span><span><b></b>Other places</span><span class="k-lkey">Dotted line or TBC · family link or detail to check</span></div>'+
    '<div class="k-family-help"><p>Choose a dot for everyone connected with the place. Choose a name to see that person’s places. The dates beside each highlighted name belong to these entries. You can move through the years above.</p><p>When the dots would overlap, a fine line points to the place. A halo means a wider area. A hollow dot means every entry there has a detail to check. A letter, photograph, or family recollection can connect someone to a place they never visited.</p></div></div>';
  const nav=qs('.tm-top');nav.insertAdjacentHTML('beforeend',tabbar);
  nav.insertAdjacentHTML('afterend',content);
  const controls={map:pf('map'),plot:pf('plot'),tree:pf('tree'),graph:pf('graph'),dates:pf('bands'),slider:pf('range'),axis:pf('axis'),pin:pf('pin'),name:pf('name'),when:pf('when'),detail:pf('detail'),list:pf('tabs'),play:pf('play')};
  const emit=txt=>{field.reader.textContent=txt};
  function stop(){clearTimeout(runTimer);runTimer=null;playing=false;controls.play.textContent='▶';controls.play.setAttribute('aria-label','Play through the years');controls.play.title='Play through the years'}
  function showMode(flag,resetTour=false){
   stop();pause();shown=flag;setPane('');shell.classList.toggle('k-overview',flag);
   for(let n of ['tour','main'])qs('[data-kin="'+n+'"]').setAttribute('aria-pressed',String(flag===(n==='main')));
   if(flag){render();resizeMap()}
   else if(resetTour){clearAll('tour');filter();requestAnimationFrame(()=>draw())}
   else requestAnimationFrame(()=>draw())
  }
  function idset(list){return new Set(list.flatMap(e=>e.w))}
  function showPlace(k,id=null,fit=true,atYear=null){
   stop();yearMark=life?atYear:null;pick=0;scope='place';bag=byTown[k]||[];
   if(!bag.length)return;
   if(life&&atYear==null&&!id&&bag.some(e=>matchesYear(e,sel.y)))yearMark=sel.y;
   sel=bag.find(e=>e.id===id)||(life&&yearMark!=null&&bag.find(e=>matchesYear(e,yearNow())))||bag[0];centreTree=true;
   if(fit&&(!inScope(sel.p)||freeFrame)){freeFrame=null;zone='all'}
   render()
  }
  function showPerson(n){
   stop();yearMark=null;pick=+n;scope='person';bag=byPerson(pick);
   if(bag.length&&!bag.includes(sel))sel=bag.reduce((p,b)=>Math.abs(b.y-sel.y)<Math.abs(p.y-sel.y)?b:p);
   centreTree=true;freeFrame=null;zone='all';render()
  }
  function onEvent(id,auto=false,atYear=null){
   if(!auto)stop();yearMark=life?atYear:null;
   let e=item(+id);if(!e)return;
   if(!bag.includes(e)||auto){pick=0;bag=byTown[e.p];scope='place'}
   sel=e;centreTree=true;if(!inScope(e.p)||freeFrame){zone='all';freeFrame=null}render()
  }
  function gotoYear(value){
   stop();const y=+value;
   const near=E.filter(e=>!e.untimed&&e.y===y);let z=(life&&matchesYear(sel,y)?sel:null)||near.find(e=>bag.includes(e))||near[0]||E.find(e=>y>=e.span[0]&&y<=e.span[1]);
   if(!z)z=E.filter(e=>!e.untimed).reduce((x,e)=>Math.min(...e.span.map(t=>Math.abs(t-y)))<Math.min(...x.span.map(t=>Math.abs(t-y)))?e:x);
   if(pick&&!bag.includes(z))pick=0;
   onEvent(z.id,false,y)
  }
  function start(){
   if(playing){stop();return}
   pause();if(!bag.length||atTimelineEnd(sel))onEvent(E[0].id,true);
   playing=true;controls.play.textContent='Ⅱ';controls.play.title='Pause';controls.play.setAttribute('aria-label','Pause');
   const next=()=>{if(!shell.isConnected||document.hidden||!shown||atTimelineEnd(sel)){stop();return}
    onEvent(eventStep(sel,1),true);if(atTimelineEnd(sel))stop();else runTimer=setTimeout(next,4700)};
   runTimer=setTimeout(next,2200)
  }
  function drawDates(){
   const s=controls.slider,now=bag.length&&sel;
   const posx=v=>clip((v-1799)*100/227,0,100);
   const lines=E.filter(e=>!e.untimed).map(e=>'<i style="left:'+posx(e.y)+'%" title="'+es(loc(e.p)+' · '+age(e))+'"></i>').join('');
   controls.dates.innerHTML=lines+ls(bag.filter(e=>!e.untimed),e=>'<b class="'+(e===now?'k-on':'')+'" style="left:'+posx(e.span[0])+'%;width:calc('+Math.max(0,posx(e.span[1])-posx(e.span[0]))+'% + 5px)"></b>');
   s.value=sel.y;s.classList.toggle('unplaced',!!sel.untimed||!now);s.setAttribute('aria-valuetext',now?age(sel)+' · '+loc(sel.p):'No dated place');
   s.style.setProperty('--pc',posx(sel.y)+'%');
   controls.when.textContent=now&&sel.untimed?"Undated":now?(sel.span[1]===sel.span[0]?sel.y:(sel.approx?'c. ':'')+sel.span.join('–')):'—';
   controls.when.classList.toggle('long',!!now&&(sel.untimed||sel.span[1]!==sel.span[0]));
   if(life){
    const y=yearNow();s.value=y;s.classList.remove('unplaced');s.setAttribute('aria-valuetext',String(y));
    s.style.setProperty('--pc',posx(y)+'%');controls.when.textContent=y;controls.when.classList.remove('long')
   }
   qs('[data-kin="event:prev"]').disabled=!!now&&sel===E[0];
   qs('[data-kin="event:next"]').disabled=!!now&&atTimelineEnd(sel)
  }
  const marea=k=>P[k].zone;
  function inScope(k){return zone==='all'||zone==='world'||(zone==='eu'&&marea(k)!=='world')||zone===marea(k)||(zone==='gb'&&marea(k)==='ldn')}
  const frameFit={
   gb:[-1.77,52.39,6.05,3.75,.627],ldn:[-.213,51.484,.651,.318,.635],
   world:[14,10,315,132,.86],eu:[9.65,49.35,28.5,14.6,.64]};
// Never send a place far across the map to make room for all its neighbours.
  // Groups are calculated in screen pixels and opened from the same keyboard and
  // touch controls as the other markers. Detail panes still have individual dots.
  function packTowns(raw,m,all,box,selected,lit){
   if(priv)return raw;
   const groups=[],bands=db.mapBands||{};
   const band=k=>bands[k]||(marea(k)==='ldn'&&m!=='gb'?'gb':marea(k));
   for(const pt of raw){
    const kind=band(pt.k);
    const detail=m==='world'&&box[2]<70&&marea(pt.k)==='world';
    const r=detail?0:m==='world'?(all?15:24):m==='gb'&&!all&&kind==='ldn'?22:m==='eu'&&kind==='gb'?16:0;
    if(!r){groups.push(pt);continue}
    let best=null,dist=r;
    for(const a of groups){
     if(a.band!==kind)continue;
     const d=Math.hypot(pt.x-a.x,pt.y-a.y);
     if(d<dist){best=a;dist=d}
    }
    if(!best){groups.push({...pt,band:kind,near:[pt.k]});continue}
    const n=best.near.push(pt.k);
    best.x=best.sx+=(pt.x-best.sx)/n;best.y=best.sy+=(pt.y-best.sy)/n
   }
   for(const o of groups){
    if(o.near?.length>1){
     o.near.sort((a,b)=>Number(selected===b)-Number(selected===a)||Number(lit.has(b))-Number(lit.has(a))||byTown[b].length-byTown[a].length||loc(a).localeCompare(loc(b),'en'));
     o.k=o.near[0];
     const whole=o.near.length===stops.filter(k=>band(k)===o.band).length;
     const region={ldn:'London',gb:'Britain',eu:'Europe'}[o.band]||bands[o.k];
     o.caption=whole&&region?region:loc(o.k).split(',')[0]+' +'+(o.near.length-1)
    }
   }
   return groups
  }
  function pickTownGroup(list){
   const keys=list.split(',').map(k=>stops[Number(k)]).filter(k=>byTown[k]?.length);
   if(!keys.length)return;
   const near=keys.slice().sort((a,b)=>Number(b===sel.p)-Number(a===sel.p)||loc(a).localeCompare(loc(b),'en'));
   const lead='<div class="mp-group"><p>The number on the map counts nearby places. Choose one to follow the family there.</p>';
   const filter=keys.length>2?'<label class="tm-seek">Find a place or person<input id="tm-map-filter" type="search" placeholder="Town, name, or year"></label>':'';
   const rows=near.map(k=>{
    const entries=byTown[k];
    const heading=[loc(k),P[k].aliases||''].join(' ');
    return [k,entries.map(e=>[e,norm([heading,e.d,e.h,e.k,...e.w.map(i=>rm[i].n+' '+rm[i].search)].join(' '))])]
   });
   function showRows(q){
    const words=norm(q).split(' ').filter(Boolean);
    let count=0;
    const result=ls(rows,([k,pairs])=>{
    const entries=pairs.filter(([,t])=>words.every(w=>t.includes(w))).map(v=>v[0]);
    if(!entries.length)return '';
    count++;
    const first=entries.includes(sel)?sel:entries[0],who=[...idset(entries)],n=entries.length;
    const names=peopleNames(who.slice(0,3))+(who.length>3?' +'+(who.length-3):'');
    const val='<span><b>'+es(loc(k))+'</b><small>'+n+(n===1?' entry':' entries')+'</small></span><span>'+es(names)+'</span><span>'+es(age(first))+' · '+es(first.h)+'</span>';
    return str('choosetown:'+first.id,val,'mp-town').replace('<button ','<button aria-pressed="'+(sel.id===first.id)+'" ')
    });
    get('map-results').innerHTML=result;
    get('map-total').textContent=count?(filter?count+' of '+near.length+' places':''):'No matching places in this group.'
   }
   modal('Choose a place',lead+filter+'<div role="status" id="tm-map-total"></div><div class="mp-places" id="tm-map-results"></div></div>',['mapgroup',list],false);
   const search=get('map-filter');
   if(search)search.oninput=()=>showRows(search.value);
   showRows('')
  }
  function followTown(id){
   const hit=item(+id);if(!hit)return;
   const k=hit.p;
   dismiss();const target=marea(k);
   if(target==='gb'||target==='ldn'||target==='eu'){
    zone=target;freeFrame=null
   }else{
    zone='world';
    const [x,y]=P[k].xy,ref=frameFit.world;
    freeFrame=[x,y,ref[2]*.18,ref[3]*.18,ref[4]]
   }
   showPlace(k,hit.id,false);
   controls.pin.focus({preventScroll:true});nav.scrollIntoView({block:'start'})
  }

  function paintMap(){
   let W=controls.map.clientWidth||620,H=controls.map.clientHeight||360;
   const all=zone==='all',little=W<475;
   const cut=Math.round(W*(little?.54:.54)),h1=Math.round(H*(little?.57:.601));
   const panes=all?[
    [0,0,cut,H,'gb',stops.filter(k=>marea(k)==='gb')],
    [cut+2,0,W-cut-2,h1,'ldn',stops.filter(k=>marea(k)==='ldn')],
    [cut+2,h1+2,W-cut-2,H-h1-2,'world',stops.filter(k=>!['gb','ldn'].includes(marea(k)))]
   ]:[[0,0,W,H,zone,stops.filter(inScope)]];
   const selected=bag.length?sel.p:null;const lit=new Set((life?yearEntries(yearNow()):bag).map(e=>e.p));
   const dot=(x,y,r,fill,rest='')=>'<circle cx="'+trim(x)+'" cy="'+trim(y)+'" r="'+r+'" fill="'+fill+'" '+rest+'/>';
   let joined='';
   for(let [left,top,w,h,m,keys]of panes){
    const r=all&&little?(m==='ldn'?3.7:4):all&&m==='ldn'?4.4:5.1;
    const hit=all&&little?7.7:9.1;
    const box=freeFrame||frameFit[m];
    const f=projection(box,w,h);
    if(!all)middle={m,w,h,f,box};
    const bg=base(m,box,w,h,f).replace(/<g transform="translate\([^)]+\)" fill="#325c59">[\s\S]*?<\/g>$/,'');
    const can=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const rawPoints=keys.map((k,i)=>{const [x,y]=f.point(P[k].xy);return {k,x,y,sx:x,sy:y,i}}).filter(p=>p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h);
    const pos=packTowns(rawPoints,m,all,box,selected,lit);
    const clustered=pos.some(o=>o.near?.length>1);
    const middleY=h*.5;
    const margin=clustered?(all?10:13):hit+1;
    const adjust=o=>{
     o.x=clip(o.x,margin,w-margin);o.y=clip(o.y,margin,h-margin);
     if(o.x<65&&o.y<22)o.y=22;
     if(!all&&o.x>w-46&&o.y>h-122)o.x=w-47
    };
    const pitch=Math.min(clustered?(all?19:24):hit*2+.7,Math.sqrt(w*h/(pos.length||1))*.86);
    for(let pass=0;pass<102;pass++){
     let moves=0;
     for(let z of pos){
      if(pass<55){z.x+=(z.sx-z.x)*.022;z.y+=(z.sy-z.y)*.022}
      adjust(z)
     }
     for(let i=0;i<pos.length;i++)for(let j=i+1;j<pos.length;j++){
      const a=pos[i],b=pos[j],d=can(a,b);
      if(d>=pitch-.005)continue;
      let dx=d?(a.x-b.x)/d:1,dy=d?(a.y-b.y)/d:0,amount=(pitch-d)*.503;
      const wa=a.near?.length>1?8:1,wb=b.near?.length>1?8:1,stepA=2*wb*amount/(wa+wb),stepB=2*wa*amount/(wa+wb);
      a.x+=dx*stepA;a.y+=dy*stepA;b.x-=dx*stepB;b.y-=dy*stepB;adjust(a);adjust(b);moves++
     }
     if(!moves&&pass>55)break
    }
    let paths='',dots='',tags='',legend='';
    let avoid=[[0,0,(m==='world'?89:65),22]];
    if(!all)avoid.push([w-46,h-122,w,h]);
    for(let p of pos){
     const {x,y,sx,sy}=p;
     if(Math.hypot(x-sx,y-sy)>3.5)paths+='<path d="M'+trim(sx)+' '+trim(sy)+'L'+trim(x)+' '+trim(y)+'" stroke="#6b847d" stroke-opacity=".76" fill="none" stroke-width=".82"/>'+dot(sx,sy,1.25,'#506c65');
     avoid.push([x-hit+1,y-hit+1,x+hit-1,y+hit-1])
    }
    let preferred=pos.slice().sort((a,b)=>Number(b.k===selected)-Number(a.k===selected)||Number(lit.has(b.k))-Number(lit.has(a.k))||byTown[b.k].length-byTown[a.k].length);
    const selectedHere=preferred[0]?.k===selected;
    let labelled=0;
    for(const o of preferred){
     let {x,y,k}=o;x=trim(x);y=trim(y);
     const here=k===selected,rel=lit.has(k),count=byTown[k].length;
     let col=here?'#a64222':rel?'#c48a33':life?'#78918b':'#21645a',size=here?r+2:rel?r+1:r;
     const many=o.near?.length>1;
     const pending=byTown[k].every(e=>e.q);
     const label=many?o.caption+' · '+o.near.length+' places · choose a place'+(here?' · selected '+loc(k):''):loc(k)+' · '+count+' '+(count===1?'entry':'entries')+(P[k].area?' · approximate area':'')+(pending?' · TBC':'');
     let symbol=P[k].area?dot(x,y,size+5,col,'opacity=".15"'):'';
     if(here)symbol+=dot(x,y,size+3,'none','stroke="'+col+'" stroke-width="1.6"');
     symbol+=dot(x,y,size,col,'stroke="#fffdf5" stroke-width="1.4"');
     if(pending)symbol+=dot(x,y,Math.max(1.4,size*.43),'#fffdf5');
     const target=many?'mapgroup:'+o.near.map(q=>stops.indexOf(q)).join(','):'place:'+k;
     if(many){
      const radius=all?(little?8.4:9):11;
      const tone=here?'#9d3919':rel?'#7d521c':'#175c50';
      symbol=dot(x,y,radius,tone,'stroke="#fffdf5" stroke-width="1.6"')+
        '<text text-anchor="middle" x="'+x+'" y="'+(y+(all?3:3.5))+'" style="pointer-events:none;font:bold '+(all?9:11)+'px Segoe UI,sans-serif;fill:white">'+o.near.length+'</text>'
     }
     const body='<g class="k-dot" tabindex="0" data-kin="'+es(target)+'" role="button" aria-pressed="'+here+'" aria-label="'+es(label)+'"><title>'+es(label)+'</title>'+dot(x,y,Math.max(hit,size+2),'transparent')+symbol+'</g>';
     dots=body+dots;
     if(!here&&labelled>=(all?(little?m==='gb'?3:0:m==='gb'?7:3):little?5:13))continue;
     let txt=many&&!here?o.caption:loc(k);let fs=little?10.5:11.5;
     let tw=Math.min(w-8,Math.ceil(txt.length*fs*.574+14)),th=little?17.5:19;
     let pin=null;
     for(let [dx,dy]of [[11,-th/2],[-tw-11,-th/2],[-tw/2,-th-12],[-tw/2,12],[13,-th-6],[-tw-13,6],[13,7],[-tw-13,-th-8],[18,-th-23],[-tw-18,22],[-tw/2,29],[-tw/2,-th-29]]){
      const l=clip(x+dx,3,w-tw-3),t=y+dy;
      if(t<2||t+th>h-2||(!all&&l+tw>w-45&&t+th>h-120))continue;
      if(avoid.some(([a,b,c,d])=>l+tw+2>a&&l-2<c&&t+th+2>b&&t-2<d))continue;
      pin=[trim(l),trim(t)];break
     }
     if(!pin&&here){
      let best=Infinity;
      for(let yy=23;yy<=h-th-2;yy+=5)for(let xx=3;xx<w-tw-2;xx+=6){
       const d=Math.hypot(xx+tw/2-x,yy+th/2-y);
       if(d>=best||avoid.some(([a,b,c,d])=>xx+tw+1>a&&xx-1<c&&yy+th+1>b&&yy-1<d))continue;
       best=d;pin=[xx,yy]
      }
     }
     if(!pin)continue;
     let [l,t]=pin;avoid.push([l,t,l+tw,t+th]);labelled++;
     tags+='<g pointer-events="none"><path d="M'+x+' '+y+'L'+(l+tw/2)+' '+(t+th/2)+'" fill="none" stroke="'+col+'" opacity=".67"/><rect x="'+l+'" y="'+t+'" width="'+tw+'" height="'+th+'" rx="3" fill="'+(here?col:'#fffdf5')+'" opacity="'+(here?1:.94)+'"/><text x="'+(l+tw/2)+'" y="'+(t+th/2+fs*.345)+'" text-anchor="middle" style="font:'+(here?700:500)+' '+fs+'px Segoe UI,Arial,sans-serif;fill:'+(here?'#fff':'#234842')+'">'+es(txt)+'</text></g>'
    }
    const smallLab=m==='world'&&all?'Overseas':guide[m];
    legend='<g role="button" tabindex="0" aria-label="'+(all?'Enlarge '+smallLab:'Show all places')+'" data-kin="map:'+(all?m:'all')+'"><rect x="0" y="0" width="'+(smallLab.length*6.6+23)+'" height="19" fill="#164942" opacity=".92" rx="1"/><text y="13" x="6" style="font:600 10px Segoe UI,sans-serif;fill:#fff;letter-spacing:.3px">'+smallLab+(all?' ↗':' ×')+'</text></g>';
    joined+='<svg role="group" aria-label="'+es(guide[m])+'" x="'+left+'" y="'+top+'" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" overflow="hidden">'+bg+paths+tags+dots+legend+'</svg>'
   }
   controls.plot.innerHTML='<svg role="group" aria-label="Places in the family album" viewBox="0 0 '+W+' '+H+'" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">'+joined+'</svg>';
   controls.map.classList.toggle('k-all',all);
   shell.querySelectorAll('.k-mapviews [data-kin^="map:"]').forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.kin==='map:'+zone)))
  }
  const extraKin=id=>(db.extraTies||[]).filter(e=>e[0]===id||e[1]===id).map(e=>e[0]===id?[e[1],e[2]]:[e[0],e[3]]);
  const adj=id=>[...rm[id].pa,...rm[id].mates,...rm[id].ch,...extraKin(id).map(x=>x[0])];
  function pathTo(n,goal){
   const seen=new Set([n]),todo=[[n]];
   for(let way of todo){
    const end=way.at(-1);if(goal.has(end))return way;
    for(let id of adj(end))if(!seen.has(id)){seen.add(id);todo.push([...way,id])}
   }
   return [n]
  }
  let trace=false;
  function collect(primary,near){
   const root=pick||sel.w[0];
   if(wide)return new Set(people.map(n=>n.id));
   let keep=new Set([root]);
   const join=i=>{for(let v of pathTo(i,keep))keep.add(v)};
   for(let i of primary)join(i);
   if(trace)join(1);
   const best=pick?[pick]:sel.w;
   const available=tiny()?4:5;
   const add=i=>{
    let l=rm[i].l,as=[...keep].map(k=>rm[k].l);
    if(as.filter(v=>v===l).length>=available)return;
    if(Math.max(l,...as)-Math.min(l,...as)>(trace?6:3)&&!keep.has(i))return;
    keep.add(i)
   };
   if(pick&&sel.w.includes(pick))for(let n of sel.w)join(n);
   if(!trace)for(let n of near){
    const way=pathTo(n,keep);
    join(n)
   }
   const rnd=[...keep];
   if(!trace){
    for(let p of best)for(let n of rm[p].pa)add(n);
    for(let p of best)for(let n of rm[p].mates)add(n);
    const tohome=new Set([1]);
    for(let p of best)for(let n of pathTo(p,tohome).slice(1,3)){
     if(adj(n).some(k=>keep.has(k)))add(n)
    }
    // Keep the children of each selected parent together even on a narrow screen.
    for(let p of best)for(let n of rm[p].ch)keep.add(n);
    if(pick)for(let parent of rm[pick].pa)for(let sib of rm[parent].ch)keep.add(sib);
    for(let p of best)for(let parent of rm[p].pa)for(let sib of rm[parent].ch)add(sib);
    if(keep.size<=4)for(let n of rnd)for(let i of rm[n].pa.flatMap(g=>rm[g].pa))add(i)
   }
   return keep
  }
  function paintTree(){
   const context=pf('context');
   if(context)context.innerHTML=bag.length?'<span>'+es(loc(sel.p))+'</span><span>'+es(sel.k)+'</span><strong>'+es(age(sel))+'</strong>':'<span>Close family</span>';
   const primary=new Set(bag.length?sel.w:[]);if(pick)primary.add(pick);
   const linked=idset(bag);
   const keep=collect(primary,linked);
   const graph=controls.graph,holder=controls.tree,w=holder.clientWidth||550,h=holder.clientHeight||345;
   const gens=per([...keep].map(i=>rm[i].l));
   const lev=gens.map(g=>[...keep].filter(i=>rm[i].l===g).sort((i,j)=>rm[i].x-rm[j].x));
   const nmax=Math.max(...lev.map(v=>v.length)),mbl=h<260||w<420;
   const dx=mbl?6:11,gap=wide?14:dx,edge=mbl?6:13;
   const nodeW=wide?123:clip(Math.floor((w-2*edge+gap)/nmax)-gap,mbl&&nmax===5?62:mbl?78:91,mbl?120:151);
   const cw=nodeW+gap;
   const gapY=wide?36:mbl?13:24;
   const nh=wide?61:clip(Math.floor((h-2*edge+gapY)/lev.length)-gapY,mbl?43:53,mbl?57:68);
   const pitch=nh+gapY;
   const ww=Math.max(w,nmax*cw-gap+2*edge),hh=Math.max(h,lev.length*pitch-gapY+2*edge);
   const points={},startY=(hh-(lev.length*pitch-gapY))/2;
   for(let [ix,ids]of lev.entries()){
    const offset=(ww-(ids.length-1)*cw)/2,top=startY+ix*pitch;
    ids.forEach((n,i)=>points[n]={x:offset+i*cw,y:top})
   }
   let used=F.map(f=>({p:f.p.filter(i=>keep.has(i)),c:f.c.filter(i=>keep.has(i)),q:f.q})).filter(f=>f.p.length&&(f.c.length||f.p.length>1));
   const mean=ids=>ids.reduce((sum,i)=>sum+points[i].x,0)/ids.length;
   function align(row){
    const low=edge+nodeW/2,high=ww-low;
    for(let i=0;i<row.length;i++){
     let P=points[row[i]];
     P.x=Math.min(high-(row.length-i-1)*cw,Math.max(i?points[row[i-1]].x+cw:low,P.x))
    }
   }
   for(let t=0;t<10;t++){
    for(let f of used){
     if(!f.c.length)continue;
     const d=mean(f.c)-mean(f.p);
     for(let n of f.p)points[n].x+=d*.46;
     for(let n of f.c)points[n].x-=d*.38
    }
    for(let row of lev)align(row)
   }
   const highlight=[...primary],track=key=>bag.filter(t=>t.w.includes(key));
   const pipes=ls(used,f=>{
    const [a,b]=f.p,kids=f.c,pa=points[a],pb=b?points[b]:null;
    const py=pa.y+nh,mx=mean(f.p),q=kids.some(i=>rm[i].q);
    const fg=f.p.some(i=>primary.has(i))&&(f.c.some(i=>primary.has(i))||(b&&primary.has(a)&&primary.has(b)));
    const ink=fg?'#a64222':'#7c978c',narrow=(p,d=false)=>'<path d="'+p+'" stroke="'+ink+'" stroke-width="'+(fg?1.9:1.42)+'" fill="none" '+(d?'stroke-dasharray="3 3"':'')+'/>';
    let joins='';
    if(b){
     const sy=py-nh*.47;
     joins+=narrow('M'+pa.x+' '+sy+'H'+pb.x,f.q);
     if(kids.length)joins+=narrow('M'+mx+' '+sy+'V'+py,q)
    }
    if(kids.length){
     const cy=py+gapY*.48,min=Math.min(mx,...kids.map(k=>points[k].x)),max=Math.max(mx,...kids.map(k=>points[k].x));
     joins+=narrow('M'+mx+' '+py+'V'+cy+'M'+min+' '+cy+'H'+max,q);
     for(let i of kids)joins+=narrow('M'+points[i].x+' '+cy+'V'+points[i].y,rm[i].q)
    }
    return joins
   });
   const nodes=ls([...keep],i=>{
    const n=rm[i],on=primary.has(i),also=linked.has(i),rows=track(i);
    const {x,y}=points[i];
    const when=n.b||'';
    const nText=n.n.split(' ');
    const f=n.card||nText[0],sur=nText.length>1?nText.at(-1):'';
    const tx=nText.length>2&&nodeW>=130&&n.n.length<24?nText.slice(0,-1).join(' '):f;
    const short=nodeW<94&&tx.length>10?tx.slice(0,9)+'…':tx;
    const stamp=when?'<small>'+es(when)+'</small>':'';
    const tip=menuName(n)+(when?' · '+when:'')+(rows.length?' · '+rows.map(e=>e.k+' · '+loc(e.p)+' · '+age(e)).join(' / '):'')+(n.q?' · Parent link TBC':'');
    return '<button type="button" data-kin="who:'+i+'" data-id="'+i+'" title="'+es(tip)+'" aria-label="'+es(tip)+'" aria-pressed="'+(pick===i)+'" class="k-node '+(on?'k-hit':also?'k-related':'')+(nodeW<102?' k-tight':'')+'" style="left:'+trim(x-nodeW/2)+'px;top:'+trim(y)+'px;width:'+nodeW+'px;height:'+nh+'px">'+
      '<span>'+es(short)+'</span>'+(sur?'<span>'+es(sur)+'</span>':'')+stamp+'</button>'
   });
   graph.style.width=ww+'px';graph.style.height=hh+'px';
   graph.innerHTML='<svg aria-hidden="true" viewBox="0 0 '+ww+' '+hh+'" width="'+ww+'" height="'+hh+'">'+pipes+'</svg>'+nodes;
   if(centreTree){
    const pt=points[pick||sel.w[0]];
    holder.scrollLeft=Math.max(0,pt.x-w/2);holder.scrollTop=Math.max(0,pt.y+nh/2-h/2)
   }
   const toggle=qs('[data-kin="wide"]');toggle.textContent=wide?'Close family':'Show all';
   toggle.setAttribute('aria-label',wide?'Return to close family':'Show everyone alongside the map');
   toggle.setAttribute('aria-pressed',String(wide));
   const row=qs('.k-tree-tools');
   if(row)row.remove();
   if(wide){
    holder.insertAdjacentHTML('afterend','<div class="k-tree-tools">'+str('home','Centre on selection')+'<span>Scroll the tree to see everyone.</span></div>')
   }
  }
  function drawInfo(){
   const active=bag.length>0;
   let title=pick?rm[pick].n:loc(sel.p),n=bag.length;
   const assoc=pick?rm[pick].books:[];
   const near=pick?[]:[...idset(bag)];
   const where=pick?bag.map(t=>loc(t.p)):bag.map(t=>t.y);
   const mapDot=sel.p;
   const whereNow=pick&&n?'<span class="k-loc">'+es(loc(sel.p))+'</span>':'';
   function displayGroup(){
    const dates=bag.map(x=>x.span);
    const info=pick?'':(near.length===1?'1 person':near.length+' people')+' · ';
    const stamp=n<2?'':info+n+' entries';
    return '<div class="k-placehead"><div><h2>'+es(title)+'</h2>'+(stamp?'<small>'+es(stamp)+'</small>':'')+'</div>'+
     '<div class="k-chips">'+ls(bag,e=>'<button type="button" data-kin="at:'+e.id+'" aria-label="'+es(age(e)+' · '+loc(e.p)+' · '+e.h)+'" title="'+es(e.h)+'" aria-current="'+(sel.id===e.id)+'"><b>'+es(e.d.length<14?e.d:e.untimed?'Undated':e.span[0]!==e.span[1]?((e.approx?'c. ':'')+e.span[0]+'–'+String(e.span[1]).slice(-2)):e.y)+(e.q?' ?':'')+'</b><span>'+es(pick?loc(e.p):e.k)+'</span></button>')+'</div>'+
     (n>1?'<div class="k-step">'+str('cross:back','‹','','Previous related entry')+str('cross:next','›','','Next related entry')+'</div>':'')+'</div>'
   }
   controls.list.innerHTML=displayGroup();
   const walk=!!bag.length&&db.road.some(r=>item(r[5])?.p===sel.p);
   const intro=pick?str('from:'+pick,'Four branches','tm-text')+str('relate:'+pick,'How are we related?','tm-text'):
    walk?str('research:updates','Family updates','tm-text')+str('research:walk',es(db.roadTitle),'tm-text')+str('case:'+db.newStories[0],'Compare the garden slides','tm-text'):'';
   const when=life?str('lifemode:place','People at this place','tm-text'):'';
   if(intro||when)controls.list.insertAdjacentHTML('beforeend','<div class="fp-shortcut">'+intro+when+'</div>');
   const cur=qs('.k-chips [aria-current="true"]');
   if(cur){const o=cur.parentNode;o.scrollLeft=cur.offsetLeft-(o.clientWidth-cur.offsetWidth)/2}
   let record='';
   if(active){
    const {s,i,k,d,code,source,scan,h,b,q,archive}=sel;
    const link=db.links[code],start=s[0],t=sn(start),crop=scan&&scan!==i&&docTitle(scan);
    const via=crop?(priv?action('pic:'+scan,'View picture','tm-text'):action('pic:'+scan,'See the document','tm-text')):'';
    const sortedMarks=[...new Set([...sel.w,...near])].map(i=>str('who:'+i,es(rm[i].n)+(sel.w.includes(i)?'':' · '+es([...new Set(bag.filter(t=>t.w.includes(i)).map(t=>t.y))].join(', '))),'k-who'+(sel.w.includes(i)?'':' k-peer'))).join('');
    const literal=link?'<a target="_blank" rel="noreferrer noopener" referrerpolicy="no-referrer" href="'+es(link)+'">'+es(archive)+' ↗</a>':'';
    const label=age(sel)+' · '+loc(sel.p)+(P[sel.p].area?' · area only':'');
    const news=priv?jump('story/'+start,t+' ›'):action('read:'+start,'Read '+t.toLowerCase()+' ›','tm-text');
    const add=priv?'':str('correct:'+start,'Add a memory or correction','tm-text');
    const image=priv?picture(i):action('pic:'+i+'~'+(s.find(n=>S[n-1].pics.includes(i))||start),'<img data-photo="'+images[i]+'" alt="'+es(docTitle(i))+'">','tm-art','Enlarge '+docTitle(i));
    record='<article class="k-fact"><div class="k-thumb">'+image+'</div><div class="k-text"><div class="tm-label">'+es(label)+'</div><h2>'+es(h)+'</h2><p>'+es(b)+'</p>'+
     '<div class="k-links">'+news+ls(s.slice(1),a=>stbtn(a,sn(a)))+'</div></div><div class="k-source"><h3>Where this comes from</h3><p>'+es(source)+'</p>'+
     '<div class="k-links">'+literal+via+(sel.indexRef?str('refone:'+sel.indexRef,'Read the index note','tm-text'):'')+add+((db.townOrigins?.[sel.p]||P[sel.p].aliases)?'<details class="fp-precision"><summary>About this pin</summary><p>'+es(db.townOrigins?.[sel.p]||'The marker gives a place connected with the story.')+'</p>'+(P[sel.p].aliases?'<small>Other search terms · '+es(P[sel.p].aliases)+'</small>':'')+'</details>':'')+'</div></div></article>'+
     '<div class="k-members">'+sortedMarks+(pick?str('place:'+mapDot,'All at '+es(loc(mapDot))+' ›','tm-text'):'')+'</div>';
    emit(label+'. '+h+'. '+peopleNames(sel.w)+'. '+source)
   }else{
    record='<article class="k-blank"><h2>'+es(title)+'</h2><p>No place has been identified for '+es(title)+'. The family tree shows the connection. Select a relative or open a story below.</p>'+str('reset','Back to all places','tm-text')+'</article>';
    emit(title+'. No location recorded.')
   }
   if(pick){
    const r=rm[pick],others=per(adj(pick));
    const rels=arr=>ls(arr,k=>str('who:'+k,es(rm[k].n),'k-who'));
    const describe=(names,txt)=>names.length?'<div class="k-rlist"><strong>'+txt+'</strong>'+rels(names)+'</div>':'';
    record+='<section class="k-profile"><h3>'+es(r.n)+(r.b?' &nbsp; '+es(r.b):'')+'</h3>'+
      describe(r.pa,'Parents'+(r.q?' (TBC)':''))+describe(r.mates,r.mates.length>1?'Partners':'Partner')+describe(r.ch,'Children')+
      '<div class="k-books">'+ls(assoc,num=>stbtn(num,pad(num)+' · '+(priv?inside.stories?.[num-1]?.title||'Story':S[num-1].title)))+'</div></section>'
   }
   controls.detail.innerHTML=record;
  }
  function render(){
   if(!shown||pane)return;
   controls.pin.value=bag.length?sel.p:'';controls.name.value=pick?String(pick):'';
   drawDates();paintMap();paintTree();drawInfo();drawLife()
  }
  function resizeMap(){cancelAnimationFrame(win);win=requestAnimationFrame(()=>{if(shown&&!pane&&shell.isConnected){paintMap();paintTree()}})}
  function resumeAt(n){showMode(true);showPlace(item(+n).p,+n);nav.scrollIntoView({block:'start'})}
  function zoom(factor){
   stop();if(zone==='all'){zone=P[sel.p].zone;freeFrame=null;paintMap();return}
   if(!middle)return;
   const b=middle.box,sz=frameFit[zone],place=freeFrame?b:inScope(sel.p)?P[sel.p].xy:b;
   const z=clip(b[2]*factor/sz[2],.18,1.65);
   freeFrame=[place[0],place[1],sz[2]*z,sz[3]*z,sz[4]];paintMap()
  }
  let pull=null;
  controls.plot.addEventListener('pointerdown',ev=>{
   if(!middle||zone==='all'||leaf(ev)||(ev.pointerType==='touch'&&!freeFrame))return;
   stop();ev.preventDefault();pull={x:ev.clientX,y:ev.clientY,b:middle.box.slice(),f:middle.f};
   controls.plot.setPointerCapture(ev.pointerId)
  });
  controls.plot.addEventListener('pointermove',ev=>{
   if(!pull)return;
   const {x,y,b,f}=pull;freeFrame=b.slice();freeFrame[0]-=(ev.clientX-x)/(f.sc*f.fac);freeFrame[1]+=(ev.clientY-y)/f.sc;resizeMap()
  });
  controls.plot.onpointerup=controls.plot.onpointercancel=controls.plot.onlostpointercapture=()=>{pull=null};
  function operate(ev){
   const el=leaf(ev);
   if(!el){
    if(ev.target.closest('[data-do]'))stop();
    return
   }
   const [what,arg]=el.dataset.kin.split(':');if(what!=='tick')stop();
   if(whoCommands(what,arg)||lifeCommands(what,arg)||researchCommands(what,arg))return;
   if(what==='mapgroup'){pickTownGroup(arg);return}
   if(what==='choosetown'){followTown(arg);return}
   if(what==='map'){zone=arg;freeFrame=null;paintMap()}
   if(what==='cleartrace'){pathOther=0;treeSelect(spot,true);return}
   if(what==='main'||what==='mapfrom'){
    let prior=pane==='full'||pane==='cone'||(pane==='find'&&findMode==='fan')?treeFocus():0;showMode(true);if(prior&&byPerson(prior).length)showPerson(prior);nav.scrollIntoView({block:'start'})
   }
   if(what==='full')openFull(treeFocus());
   if(what==='circle'){const i=+arg||treeFocus()||1;fanPick=i;openFinder(i,'fan')}
   if(what==='cone')openCone(+arg||(pane==='cone'?0:treeFocus()));
   if(what==='member')openFull(+arg);
   if(what==='ft')fullAction(arg);
   if(what==='ftplace')resumeAt(+arg);
   if(what==='questions')openQuestions();
   if(what==='qa')qAction(arg);
   if(what==='tour'){if(!shown&&timer){pause();return}showMode(false,true);run()}
   if(what==='home'){centreTree=true;paintTree()}
   if(what==='wide'){wide=!wide;centreTree=true;paintTree()}
   if(what==='zoom')zoom(arg==='in'?.56:1.85);
   if(what==='tick')start();
   if(what==='event')onEvent(eventStep(sel,arg==='prev'?-1:1));
   if(what==='who'){showPerson(arg);if(el.closest('.k-profile,.k-members'))nav.scrollIntoView({block:'start'})}
   if(what==='at')onEvent(arg);
   if(what==='place'){showPlace(arg,null,!!el.closest('.k-members'));if(el.closest('.k-members'))nav.scrollIntoView({block:'start'})}
   if(what==='cross')onEvent(bag[(bag.indexOf(sel)+(arg==='back'?-1:1)+bag.length)%bag.length].id);
   if(what==='reset')resumeAt(db.start);
   if(what==='album'||what==='pictures'||what==='feedback'||what==='correct'){
    pause();book(what==='album'?'index':what==='pictures'?'gallery':'note',arg||'general')
   }
   if(what==='film'&&db.web){pause();book('film','')}
  }
  function press(ev){
   if(pane==='find'&&ev.target.matches('svg [data-kin],svg [data-kin] *')&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();operate(ev);return}
   if(!shown||pane||ev.target.closest('input,textarea,select,dialog,a,button'))return;
   const key=ev.key;
   if((key==='Enter'||key===' ')&&leaf(ev)){ev.preventDefault();operate(ev);return}
   if(key==='ArrowLeft'||key==='ArrowRight'){ev.preventDefault();onEvent(eventStep(sel,key==='ArrowLeft'?-1:1))}
  }
  controls.slider.oninput=ev=>gotoYear(ev.target.value);
  controls.pin.onchange=ev=>showPlace(ev.target.value);
  controls.name.onchange=ev=>ev.target.value?showPerson(ev.target.value):showPlace(sel.p,sel.id);
  let spot=0,pane='',lastTree=0,pathOther=0,goBack=[],viewbox=null,drawNav=null;
  const titleBook=n=>(priv?inside.stories:S)[n-1].title;
  const getFt=k=>qs('#ft-'+k);
  const keyBtn=(id,txt='',cl='')=>str('member:'+id,es(txt||rm[id].n),cl);
  const selectNames=(title='',omit=0)=>as('',title)+ls(byname.filter(d=>d.id!==omit),d=>as(d.id,menuName(d)+(d.b?' · '+d.b:'')));
  const related=s=>[...new Set(s.pa.flatMap(a=>rm[a].ch))].filter(i=>i!==s.id);
  const social=(u,v)=>extraKin(u).find(t=>t[0]===v)?.[1]||'';
  const linkKind=(id,i)=>{
   const a=rm[id],b=rm[i],sp=F.find(f=>f.p.includes(id)&&f.p.includes(i)&&i!==id);
   if(social(id,i))return social(id,i);
   if(a.pa.includes(i))return (b.sex==='F'?'Mother':b.sex==='M'?'Father':'Parent')+(a.ties.includes(i)?' (TBC)':'');
   if(a.ch.includes(i))return (b.sex==='F'?'Daughter':b.sex==='M'?'Son':'Child')+(b.ties.includes(id)?' (TBC)':'');
   if(sp)return (sp.past?(b.sex==='F'?'Former wife':'Former husband'):sp.status==='Parents'?'Co-parent':sp.id===1||sp.status.includes('marriage')||sp.status.includes('Married')||sp.year?(b.sex==='F'?'Wife':'Husband'):'Partner')+(sp.year?' · '+sp.year:'')+(sp.q?' (TBC)':'');
   const shared=a.pa.filter(p=>b.pa.includes(p)),tentative=shared.length&&!shared.some(p=>!a.ties.includes(p)&&!b.ties.includes(p));
   return (b.sex==='F'?'Sister':b.sex==='M'?'Brother':'Sibling')+(tentative?' (TBC)':'')
  };
  function setPane(mode){
   if(pane==='cone'&&mode!=='cone')cone?.suspend();
   pane=mode;shell.classList.toggle('k-special',!!mode);
   for(const btn of nav.querySelectorAll('[data-kin]')){
    if(['main','tour','full','questions','find','research','circle','cone'].includes(btn.dataset.kin))btn.setAttribute('aria-pressed',String(btn.dataset.kin===(mode==='find'&&findMode==='fan'?'circle':mode||(shown?'main':'tour'))))
   }
   if(getFt('whole'))getFt('whole').hidden=mode!=='full';
   if(getFt('questions'))getFt('questions').hidden=mode!=='questions';
   for(const id of ['find','research','cone'])if(fst(id))fst(id).hidden=mode!==id;
   if(mode){stop();pause();nav.scrollIntoView({block:'start'})}
  }
  const nodeWidth=176,nodeHeight=86,stepY=206;
  const coord=id=>({x:rm[id].tx,y:60+rm[id].l*stepY});
  const naturalW=Math.max(...people.map(r=>r.tx))+150,naturalH=120+nodeHeight+stepY*Math.max(...people.map(r=>r.l));
  function inkTree(){
   const tag=(line,pat,cls='')=>'<path class="ft-wire '+(pat?'ft-loose ':'')+cls+'" d="'+line+'"/>';
   const dot=(x,y,cl='')=>'<circle cx="'+x+'" cy="'+y+'" r="4.1" class="ft-centre '+cl+'"/>';
   const traces=ls(F,f=>{
    const m=f.p.map(coord).sort((a,b)=>a.x-b.x),kids=f.c.map(coord).sort((a,b)=>a.x-b.x);
    const y=m[0].y,ys=y+nodeHeight,yp=y+nodeHeight/2;
    let x=m[0].x,sy=ys,line='';
    if(m.length===2){
     const [a,b]=m,rc=a.x+nodeWidth/2,lc=b.x-nodeWidth/2;
     x=(a.x+b.x)/2;
     if(b.x-a.x<269){
      line=tag('M'+rc+' '+yp+'H'+lc,f.q,'ft-bond')+dot(x,yp);
      sy=yp;
     }else{
      const rank=rm[f.p[0]].mates.length>1?rm[f.p[0]].mates.indexOf(f.p[1]):rm[f.p[1]].mates.indexOf(f.p[0]);
      let yp2=ys+12+Math.max(1,rank)*13;
      line=tag('M'+(a.x+30+rank*8)+' '+ys+'V'+yp2+'H'+b.x+'V'+ys,f.q,'ft-bond')+dot(x,yp2);
      sy=yp2
     }
    }
    if(kids.length){
     const ty=y+stepY-32,mt=ys+57+f.lane*8;
     const at=f.toX;
     line+=tag('M'+x+' '+sy+'V'+mt+'H'+at+'V'+ty,false)+tag('M'+kids[0].x+' '+ty+'H'+kids.at(-1).x,false);
     for(let i of f.c){let b=coord(i);line+=tag('M'+b.x+' '+ty+'V'+b.y,f.weak.includes(i))}
    }
    return '<g data-fil="'+f.id+'">'+line+'</g>'
   });
   const other=ls(db.extraTies,([id,j,rel])=>{
    if(rm[id].l===rm[j].l&&rm[id].origin&&rm[id].origin===rm[j].origin)return '';
    const a=coord(id),b=coord(j);
    if(rm[id].l===rm[j].l){
     const y=a.y+nodeHeight,base=y+(rm[id].mates.length?36:19);
     return '<g class="ft-social" data-pair="'+id+'-'+j+'">'+tag('M'+a.x+' '+y+'V'+base+'H'+b.x+'V'+y,false)+'</g>'
    }
    if(rm[id].l-rm[j].l===2){
     const centres=people.filter(v=>v.l===rm[j].l+1).map(v=>v.tx).sort((a,b)=>a-b);
     const gaps=centres.slice(1).map((x,i)=>(x+centres[i])/2);
     const col=gaps.sort((x,y)=>Math.abs(x-(a.x+b.x)/2)-Math.abs(y-(a.x+b.x)/2))[0];
     const p='M'+(a.x+36)+' '+a.y+'V'+(a.y-20)+'H'+col+'V'+(b.y+nodeHeight+28)+'H'+(b.x-26)+'V'+(b.y+nodeHeight);
     return '<g class="ft-social" data-pair="'+id+'-'+j+'">'+tag(p,false)+'</g>';
    }
    const X=a.x+(rel==='Aunt'?25:43),yy=b.y+nodeHeight+(rel==='Aunt'?15:29);
    return '<g class="ft-social" data-pair="'+id+'-'+j+'">'+tag('M'+X+' '+a.y+'V'+yy+'H'+(b.x-32)+'V'+(b.y+nodeHeight),false)+'</g>'
   });
   const nodes=ls(people.slice().sort((a,b)=>a.l-b.l||a.tx-b.tx),d=>{
    const {x,y}=coord(d.id),status=d.pending?'TBC':d.id===177||d.id===201?'Died':d.id===203?'Kuma':'';
    let subtitle=[d.b,status,d.subtitle].filter(Boolean).join(' · ');
    return '<button type="button" class="ft-node'+(d.subtitle?' ft-labelled':'')+'" data-kin="member:'+d.id+'" data-pid="'+d.id+'" style="left:'+(x-nodeWidth/2)+'px;top:'+y+'px;width:'+nodeWidth+'px;height:'+nodeHeight+'px" aria-pressed="false" title="'+es(d.full+(subtitle?' · '+subtitle:''))+'"><b>'+es(d.n)+'</b>'+(subtitle?'<small>'+es(subtitle)+'</small>':'')+'</button>'
   });
   return '<svg width="'+naturalW+'" height="'+naturalH+'" viewBox="0 0 '+naturalW+' '+naturalH+'" aria-hidden="true">'+other+traces+'</svg>'+nodes
  }
  function treeMount(){
   const names=ls(byname,n=>as(n.id,menuName(n)+(n.b?' · '+n.b:'')));
   const ix=db.kinIndex;
   const kinGroups=ids=>ls(ids,uid=>{
     const family=F.find(f=>f.id===uid);
     if(!family)return '';
     const parents=family.p.map(id=>rm[id].short).join(' & ');
     return '<div class="ft-branch"><span>'+es(parents)+'</span><div>'+ls(family.c,id=>str('member:'+id,es(rm[id].short)+(family.weak.includes(id)?' (TBC)':''),'ft-jump',menuName(rm[id])+' · '+parents))+'</div></div>'
    });
   const relativeLinks=!ix?'':'<details class="ft-cousins" open><summary>'+es(ix.label)+'</summary><div class="ft-groups">'+kinGroups(ix.branches)+'</div>'+
    (ix.other?'<details class="ft-later"><summary>'+es(ix.otherLabel)+'</summary><div class="ft-groups">'+kinGroups(ix.other)+'</div></details>':'')+'</details>';
   const full='<section class="ft-page" id="ft-whole" aria-label="Full family tree" hidden>'+
    '<div class="ft-tabs"><div class="ft-find"><input type="search" id="ft-query" placeholder="Find a name or nickname" aria-label="Find a name or nickname" autocomplete="off" aria-controls="ft-picklist" aria-expanded="false"><div id="ft-picklist" hidden></div></div>'+
    '<select id="ft-name" aria-label="Go to a person">'+names+'</select>'+
    '<div class="ft-zooms">'+str('ft:back','‹','ft-back','Previous person')+str('ft:out','−','','Zoom tree out')+'<span id="ft-z"></span>'+str('ft:in','+','','Zoom tree in')+str('ft:fit','Fit all')+str('ft:centre','Centre')+str('ft:collapse','Tree only')+'</div></div>'+
    relativeLinks+'<div id="ft-stage">'+
     '<div class="ft-left"><div id="ft-desk" tabindex="0" role="region" aria-label="All '+people.length+' people. Drag the chart or use the arrow keys. Select a name to read about the person."><div id="ft-paper">'+inkTree()+'</div></div>'+
     '<div id="ft-rail" aria-label="People close to the selection"></div>'+
     '<div class="ft-caption"><div class="ft-mini" id="ft-mini" title="Jump to part of the tree"><svg viewBox="0 0 '+naturalW+' '+naturalH+'" preserveAspectRatio="none" aria-hidden="true">'+ls(people,r=>'<rect x="'+(r.tx-90)+'" y="'+coord(r.id).y+'" width="179" height="95" rx="15" fill="#75a497"/>')+'<rect id="ft-focusmark" width="180" height="102" fill="#b14921"/><rect id="ft-pos" stroke="#18493f" stroke-width="38" fill="#c38932" fill-opacity=".14"/></svg></div><span><b>'+people.length+' people</b> · '+(1+Math.max(...people.map(r=>r.l)))+' generations<br>Drag to move. Select any name.</span><span class="ft-key"><i></i> To check <i></i> Other ties</span></div></div>'+
     '<aside id="ft-info" aria-label="About the person"></aside></div>'+
     '<div class="ft-summary"><p>Partners are joined side by side. Lines down lead to children. Broken lines or ‘TBC’ mark details to check. A blue dotted line shows a family role, such as an aunt whose side we haven’t established. The order across the page isn’t birth order.</p>'+
     '<div class="tm-wrap">'+shareLink('tree','Copy tree link')+str('mapfrom','Return to map')+'</div></div></section>';
   nav.insertAdjacentHTML('afterend',full);
   const desk=getFt('desk'),paper=getFt('paper'),find=getFt('query'),list=getFt('picklist');
   const paneW=()=>desk.clientWidth||644,paneH=()=>desk.clientHeight||420;
   const zoomFit=()=>Math.min(paneW()/naturalW,paneH()/naturalH,1);
   const visibleZoom=()=>paneW()<470?.53:paneW()<700?.69:.87;
   let x=0,y=0,z=0,fit=false,hasMoved=false;
   viewbox=(cmd,i,extra)=>{
    if(cmd==='zoom'||cmd==='pan'||cmd==='mini')hasMoved=true;else if(cmd==='fit'||cmd==='centre'||z<.39)hasMoved=false;
    if(cmd==='fit'){fit=true;z=zoomFit();x=0;y=0}
    if(cmd==='centre'||cmd==='follow'){
     let t=coord(i);fit=false;
     if(cmd==='centre'||z<.39)z=visibleZoom();
     if(paneW()>590&&(cmd==='centre'||!hasMoved)){
      const focus=pathOther?pathTo(i,new Set([pathOther])):[i,...rm[i].pa,...rm[i].mates];
      const xx=focus.map(id=>coord(id).x),yy=focus.map(id=>coord(id).y+nodeHeight/2);
      const l=Math.min(...xx),r=Math.max(...xx),lo=Math.min(...yy),hi=Math.max(...yy);
      const fitZ=Math.min(visibleZoom(),(paneW()-28)/(r-l+nodeWidth),(paneH()-36)/(hi-lo+nodeHeight));
      if(fitZ>=.52){z=fitZ;t={x:(l+r)/2,y:(hi+lo-nodeHeight)/2}}
     }
     x=paneW()/2-z*t.x;y=paneH()*.5-z*(t.y+nodeHeight/2)
    }
    if(cmd==='resize'&&fit){z=zoomFit();x=0;y=0}
    if(cmd==='pan'){x+=i;y+=extra;fit=false}
    if(cmd==='mini'){fit=false;z=Math.max(z,visibleZoom());x=paneW()/2-i*z;y=paneH()/2-extra*z}
    if(cmd==='zoom'){
     fit=false;
     const [sx,sy]=extra||[paneW()/2,paneH()/2],next=clip(i*z,zoomFit(),2.4);
     x=sx-(sx-x)*next/z;y=sy-(sy-y)*next/z;z=next
    }
    x=z*naturalW<=paneW()?(paneW()-z*naturalW)/2:clip(x,paneW()-z*naturalW,0);
    y=z*naturalH<=paneH()?(paneH()-z*naturalH)/2:clip(y,paneH()-z*naturalH,0);
    paper.style.transform='translate('+x+'px,'+y+'px) scale('+z+')';
    paper.classList.toggle('ft-distant',z<.39);paper.classList.toggle('ft-smaller',z<.64);
    getFt('z').textContent=Math.round(z*100)+'%';
    const pos=getFt('pos'),dot=getFt('focusmark');
    for(const [key,val] of Object.entries({x:Math.max(0,-x/z),y:Math.max(0,-y/z),width:Math.min(naturalW,paneW()/z),height:Math.min(naturalH,paneH()/z)}))pos.setAttribute(key,val);
    if(spot){dot.setAttribute('x',coord(spot).x-90);dot.setAttribute('y',coord(spot).y)}
   };
   paper.style.width=naturalW+'px';paper.style.height=naturalH+'px';
   getFt('name').onchange=ev=>treeSelect(+ev.target.value);
   const reveal=show=>{list.hidden=!show;find.setAttribute('aria-expanded',String(show))};
   function suggest(){
    const result=resultNames(find.value);
    list.innerHTML=ls(result,d=>str('member:'+d.id,'<strong>'+es(d.n)+'</strong><span>'+es(d.about.split('. ')[0])+'</span>'))||'<p>No match. Try a first name.</p>';
    list.scrollTop=0;reveal(true)
   }
   find.oninput=suggest;find.onfocus=suggest;
   find.onkeydown=e=>{if(e.key==='Escape'){reveal(false)}if(e.key==='Enter'||e.key==='ArrowDown'){e.preventDefault();const a=list.querySelector('button');if(a){if(e.key==='Enter')a.click();else a.focus()}}};
   list.onkeydown=e=>{if(e.key==='Escape'){find.focus();reveal(false)}if(/^Arrow(Up|Down)$/.test(e.key)){e.preventDefault();(e.key==='ArrowUp'?e.target.previousElementSibling||find:e.target.nextElementSibling||e.target).focus()}};
   root.addEventListener('pointerdown',ev=>{if(!ev.target.closest('.ft-find'))reveal(false)});
   getFt('mini').onclick=e=>{let b=e.currentTarget.getBoundingClientRect();viewbox('mini',(e.clientX-b.left)*naturalW/b.width,(e.clientY-b.top)*naturalH/b.height)};
   let drag=null,skip=false,touches=new Map(),pair=0;
   function dist(){let [a,b]=[...touches.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
   desk.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});skip=false;
    if(touches.size===2){pair=dist();skip=true;drag=null;return}
    drag={sx:e.clientX,sy:e.clientY,x:e.clientX,y:e.clientY,key:e.pointerId}
   });
   desk.addEventListener('pointermove',e=>{
    if(!touches.has(e.pointerId))return;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.size===2){
     let [a,b]=[...touches.values()],d=dist(),rect=desk.getBoundingClientRect();
     if(pair>1)viewbox('zoom',d/pair,[(a.x+b.x)/2-rect.left,(a.y+b.y)/2-rect.top]);pair=d;return
    }
    if(!drag||e.pointerId!==drag.key)return;
    if(!skip&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<5)return;
    skip=true;desk.classList.add('ft-panning');
    if(!desk.hasPointerCapture(e.pointerId))desk.setPointerCapture(e.pointerId);
    viewbox('pan',e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY
   });
   const finish=e=>{touches.delete(e.pointerId);if(drag?.key===e.pointerId)drag=null;desk.classList.remove('ft-panning')};
   desk.onpointerup=desk.onpointercancel=desk.onlostpointercapture=finish;
   desk.onpointerleave=e=>{if(!desk.hasPointerCapture(e.pointerId))finish(e)};
   desk.addEventListener('click',e=>{if(skip&&e.detail){e.stopPropagation();skip=false}},true);
   desk.addEventListener('wheel',e=>{
    if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&Math.abs(e.deltaX)<2)return;
    e.preventDefault();
    if(e.ctrlKey||e.metaKey){let b=desk.getBoundingClientRect();viewbox('zoom',Math.exp(-e.deltaY*.005),[e.clientX-b.left,e.clientY-b.top])}
    else viewbox('pan',e.shiftKey?-e.deltaY:-e.deltaX,e.shiftKey?0:-e.deltaY)
   },{passive:false});
   desk.onkeydown=e=>{
    const d={ArrowRight:[-120,0],ArrowLeft:[120,0],ArrowDown:[0,-116],ArrowUp:[0,116]};
    if(d[e.key]){e.preventDefault();viewbox('pan',...d[e.key])}
    if(['+','=','-','0','Home'].includes(e.key)){e.preventDefault();if(e.key==='Home')viewbox('centre',spot);else if(e.key==='0')viewbox('fit');else viewbox('zoom',e.key==='-'?.82:1.2)}
   };
   desk.addEventListener('focusin',e=>{
    let tile=e.target.closest('[data-pid]');if(tile&&tile.matches(':focus-visible')){desk.scrollLeft=0;desk.scrollTop=0;viewbox('follow',+tile.dataset.pid)}
   });
   if(typeof ResizeObserver==='function'){drawNav=new ResizeObserver(()=>{if(pane==='full')viewbox('resize')});drawNav.observe(desk)}
  }
  function openFull(i){
   if(!getFt('whole'))treeMount();
   if(pane!=='full')setPane('full');
   treeSelect(+i||pick||lastTree||mine||1)
  }
  function treeSelect(i,back=false,stay=false){
   const r=rm[i];if(!r)return;
   if(!back&&spot&&spot!==i)goBack.push(spot);
   if(goBack.length>80)goBack.shift();
   spot=lastTree=i;
   if(pathOther===spot)pathOther=0;
   const route=pathOther?pathTo(spot,new Set([pathOther])):[i];
   familyRail(i,route);
   for(const b of root.querySelectorAll('.ft-jump'))b.setAttribute('aria-pressed',String(b.dataset.kin==='member:'+i));
   const seen=new Set(route),ties=new Set([...adj(i),...related(r)]);
   getFt('query').value='';getFt('picklist').hidden=true;
   getFt('query').setAttribute('aria-expanded','false');getFt('name').value=i;
   qs('.ft-back').disabled=!goBack.length;
   for(let e of getFt('paper').querySelectorAll('[data-pid]')){
    let id=Number(e.dataset.pid);
    e.setAttribute('aria-pressed',String(id===i));
    e.classList.toggle('ft-rel',ties.has(id));e.classList.toggle('ft-track',seen.has(id)&&id!==i)
   }
   for(let group of F){
    const node=qs('[data-fil="'+group.id+'"]'),members=group.p.concat(group.c);
    const near=members.includes(i),on=pathOther&&members.filter(x=>seen.has(x)).length>1;
    node.classList.toggle('ft-track',!!on);
    node.classList.toggle('ft-near',near)
   }
   for(let e of getFt('paper').querySelectorAll('[data-pair]')){
    const pair=e.dataset.pair.split('-').map(Number);
    e.classList.toggle('ft-near',pair.includes(i));
    e.classList.toggle('ft-track',pair.every(x=>seen.has(x)))
   }
   let links=arr=>ls(arr,k=>keyBtn(k,'','ft-kin')+'<span>'+es(linkKind(i,k))+'</span>');
   let relatives=[...new Set([...r.pa,...r.mates,...related(r),...r.ch,...extraKin(i).map(t=>t[0])])];
   let stops=byPerson(i),all=r.books;
   const path=pathOther?detailsPath(route,true):'';
   const compare='<div class="ft-compare"><label for="ft-trace">How is '+es(r.n)+' connected to…</label><select id="ft-trace">'+selectNames('Choose someone',i)+'</select>'+path+'</div>';
   const photos=db.portraits[i]?.[0]||'';
   const icon=photos?'<div class="ft-portrait">'+photoLink(photos,entryPic(photos)?.id)+'</div>':'';
   const topics=(db.topics||[]).filter(t=>t.p.includes(i));
   const calls=priv?'':'<div class="tm-wrap">'+action('note:p'+i,'Add a memory or correction','tm-deep')+shareLink('p'+i,'Copy link')+'</div>';
   const details=(heading,items,fn,limit)=>items.length?'<h4>'+heading+'</h4>'+ls(items.slice(0,limit),fn)+(items.length>limit?'<details><summary>Show '+(items.length-limit)+' more</summary>'+ls(items.slice(limit),fn)+'</details>':''):'';
   const aside=getFt('info');
   let old=aside.scrollTop;
   aside.innerHTML='<div class="ft-intro">'+icon+'<h2>'+es(r.n)+'</h2>'+
    (r.full!==r.n&&r.full!=='?'?'<div class="ft-full">'+es(r.full)+'</div>':'')+
    (r.b?'<span class="ft-year">'+es(r.b)+'</span>':'')+'<p>'+es(r.about)+'</p></div>'+
    (priv?'':'<div class="ft-addkin">'+action('note:p'+i+'-relative','Add a child or relative','tm-deep')+'</div>')+
    (r.birthNote?'<p class="ft-proof">'+es(r.birthNote)+'</p>':'')+
    (r.source?'<div class="ft-proof">Source · '+es(r.source)+'</div>':'')+
    '<div class="fp-viewrow">'+str('from:'+i,'Four branches','tm-text')+str('circle:'+i,'Circle','tm-text')+str('cone:'+i,'3D cone','tm-text')+str('relate:'+i,'How are we related?','tm-text')+
    (db.cited[i].length||db.papers[i].length?refFor(i,'Sources and papers'):'')+(db.caseLinks[i]?str('case:'+db.caseLinks[i],'Open question','tm-text'):'')+(db.reading[i]?stbtn(db.reading[i],S[db.reading[i]-1].title):'')+'</div>'+
    (relatives.length?'<div class="ft-family">'+links(relatives)+'</div>':'')+
    (r.q?'<p class="ft-proof">TBC marks a connection still to check.</p>':'')+
    compare+
    details('Stories',all,n=>'<div class="ft-more">'+stbtn(n,titleBook(n))+'</div>',4)+
    details('Places',stops,e=>str('ftplace:'+e.id,'<b>'+es(loc(e.p))+'</b> · '+es(age(e))+'<small>'+es(e.h)+'</small>','ft-stop'),3)+
    (priv?'':details('Questions for the family',topics,t=>str('qa:'+t.id,es(t.t),'tm-text'),3))+calls;
   getFt('trace').value=pathOther||'';
   getFt('trace').onchange=e=>{pathOther=+e.target.value;treeSelect(i,true,true);getFt('trace').focus({preventScroll:true});showConnection()};
   aside.scrollTop=stay?old:0;
   if(!stay){
    getFt('desk').scrollLeft=0;getFt('desk').scrollTop=0;
    viewbox('follow',i);
    if(getFt('whole').getBoundingClientRect().top< -64)nav.scrollIntoView({block:'start'})
   }
   emit(r.n+'. '+r.about)
  }
  function fullAction(arg){
   if(arg==='collapse'){
    const only=getFt('stage').classList.toggle('ft-only');
    qs('[data-kin="ft:collapse"]').textContent=only?'Show details':'Tree only';
    viewbox('follow',spot)
   }else if(arg==='back'){
    if(goBack.length)treeSelect(goBack.pop(),true)
   }else if(arg==='fit'||arg==='centre')viewbox(arg,spot);
   else viewbox('zoom',arg==='in'?1.24:1/1.24)
  }

  let qPictures=false,qSkip=false,qPick=0,qReview=false,qBrowse=false,qFilter='',qOnly=false,qSaved='',whoAnswers='';
  const qAnswers=new Map(),oldText=new Map();
  const qTotal=()=>db.topics.reduce((n,t)=>n+t.qs.filter(Boolean).length,0);
  const qWording=(t,i)=>t.qs[i]||oldText.get(qNumber(t,i))||'';
  const qTaken=()=>Array.from(qAnswers).filter(([,v])=>v.trim()).sort((e,r)=>e[0]-r[0]);
  const qNumber=(t,i)=>10*(t.id-1)+i+1;
  const qPrint=n=>'Q'+String(n).padStart(3,'0');
  function qSummary(all=false){
   let last=0;
   let rows=all?db.topics.flatMap(t=>t.qs.flatMap((q,i)=>q?[[qNumber(t,i),'']]:[])):qTaken();
   const arr=[all?'Questions for the family':'Notes for the family tree'];
   if(!all&&whoAnswers.trim())arr.push('From '+whoAnswers.trim());
   if(!all&&qOnly)arr.push(db.ui[19]);
   for(const [n,ans]of rows){
    let t=db.topics[Math.floor((n-1)/10)];
    if(last!==t.id){arr.push(t.t);last=t.id}
    arr.push(qPrint(n)+'  '+qWording(t,(n-1)%10)+(all?'\n\n':('\n'+ans.trim())))
   }
   return arr.join('\n\n')
  }
  function qSave(all=false){
   const a=document.createElement('a');
   let link=URL.createObjectURL(new Blob(['\ufeff',qSummary(all)],{type:'text/plain;charset=utf-8'}));
   a.download=all?'Questions for the family.txt':'My family notes.txt';a.href=link;root.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(link),15000);
   if(!all){
    qSaved=qSummary();qUpdate();
    getFt('status').textContent="Download requested. Check Files or Downloads for My family notes.txt. Next, open an email to Benjamin and attach the file. Nothing has been sent by this website.";
   }
  }
  const qImages={
   23:'158C',25:'157A',26:'157B',19:'1B',21:'146A',22:'147C',24:'146C',27:'146D',28:'146E',29:'147B',30:'147E',33:'145C',34:'145C',36:'158D',37:'148E',
   48:'147E',50:'147E',46:'145A',47:'145A',55:'148A',59:'84C',65:'112A',66:'112D',67:'118A',69:'40A',78:'35B',85:'84A',86:'151A',102:'159C',104:'50C',108:'82A',120:'50A',
   118:'159A',119:'159A',127:'107B',128:'150A',130:'85C',131:'106A',134:'107A',135:'149A',137:'116A',138:'116B',
   141:'53A',142:'53A',143:'53A',144:'53A',145:'53C',146:'106A',147:'53B',148:'53A',149:'53B',150:'53A',
   160:'160A',161:'39B',167:'83D',168:'83E',169:'39A',170:'83F',171:'152A',172:'155A',173:'36A',176:'156A',177:'155C',179:'113A',180:'111B',182:'35A',183:'35A',184:'161D',185:'114B',186:'110B',191:'1A',193:'1B',195:'92A',196:'92A',
   201:'111B',202:'112B',203:'119C',204:'58A',205:'55A',206:'40A',207:'42C',208:'42D',209:'44A',210:'83A',
   211:'133C',212:'134C',213:'135B',214:'136A',215:'105A',216:'108A',217:'72C',219:'109A',220:'115C',
   221:'60A',222:'117A',223:'60A',224:'60A',225:'139C',226:'123B',227:'129A',228:'131B',229:'132A',230:'96A',
   231:'141A',232:'15B',233:'141B',234:'93A',235:'66C',236:'97B',237:'59A',238:'59B',239:'141A',240:'142A',
   241:'4A',242:'91B',243:'91A',244:'89A',246:'5C',247:'121C',248:'99D',249:'90A',250:'143B',
   251:'63A',252:'63B',253:'140A',254:'101A',255:'7A',256:'64C',257:'103B',258:'11B',259:'14B',260:'6A'
  };
  Object.assign(qImages,db.photoQuestions||{});
  function qPhotoButton(n){
   if(!qImages[n])return '';
   return str('qa:photo-'+n,'View picture '+qImages[n],'qa-illustration').replace('data-kin=','aria-expanded="false" aria-controls="ft-image'+n+'" data-kin=')+'<div hidden id="ft-image'+n+'" class="qa-print"></div>'
  }
  function qView(n){
   let ref=qImages[n],slot=getFt('image'+n);
   if(!slot||!ref)return;
   const page=+ref.slice(0,-1),pos=ref.charCodeAt(ref.length-1)-65,k=S[page-1].pics[pos],btn=slot.previousElementSibling;
   slot.hidden=!slot.hidden;
   btn.setAttribute('aria-expanded',String(!slot.hidden));
   btn.textContent=slot.hidden?'View picture '+ref:'Hide picture '+ref;
   if(!slot.hidden&&!slot.childElementCount){
    slot.innerHTML=picture(k).replace('data-do="pic:'+k+'"','data-do="pic:'+k+'~'+page+'"')+'<p>'+es(docTitle(k))+' · '+action('pic:'+k+'~'+page,'Enlarge','tm-text')+'</p>'
   }
  }
  function qReadText(txt){
   const earlier=line=>(db.headingAliases||[]).reduce((s,[id,pos])=>s.split(rm[id].search.split(' ')[pos]).join(rm[id].short),line.replace(new RegExp('\\b'+db.formerFirst+'\\b','g'),rm[1].short));
   const knownHeading=line=>db.topics.some(t=>t.t===earlier(line)||t.oldHeadings?.includes(earlier(line)));
   const lines=txt.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');
   if(!['Notes for the family tree','Questions for the family'].includes(lines[0])||txt.includes('\u0000'))throw Error('format');
   let header=true,by='',only=false,active=0,answer=[],items=new Map(),legacy=new Map(),count=0;
   const flush=()=>{
    let v=answer.join('\n').trim();
    if(active&&v&&v.toLowerCase()!=='remove this question'){
     if(items.has(active))throw Error('duplicate');
     items.set(active,v)
    }
    answer=[]
   };
   for(let i=1;i<lines.length;i++){
    let line=lines[i],tag=line.match(/^Q(\d{3})\s+(.+)$/);
    if(tag){
     let n=Number(tag[1]),t=db.topics[Math.floor((n-1)/10)];
     if(!t)throw Error('version');
     const q=t.qs[(n-1)%10],title=earlier(tag[2].trim());
     if(!q)legacy.set(n,'Earlier note '+qPrint(n));
     else if(title!==q&&title!==t.prior?.[n]&&title!==t.previous?.[n]&&!t.earlier?.[n]?.includes(title))throw Error('version');
     flush();active=n;header=false;count++;continue
    }
    if(!line&&knownHeading(lines[i+1]||'')&&!lines[i+2]){
     let j=i+2;while(j<lines.length&&!lines[j].trim())j++;
     if(/^Q\d{3}\s+/.test(lines[j]||'')){i=j-1;continue}
    }
    if(header){
     if(line.startsWith('From '))by=line.slice(5).trim();
     else if(earlier(line)===db.ui[20])only=true;
     else if(line.trim()&&!knownHeading(line))throw Error('format')
    }else answer.push(line)
   }
   flush();
   if(!count||!items.size)throw Error('empty');
   return {by,only,items,legacy}
  }
  async function qImport(file){
   if(!file)return;
   const alert=msg=>{const m=getFt('restore');m.textContent=msg;m.hidden=false;m.scrollIntoView({block:'nearest'})};
   try{
    if(file.size>4000000)throw Error('limit');
    let original=await file.text(),{by,only,items,legacy}=qReadText(original);
    if(whoAnswers.trim()&&by&&norm(whoAnswers.trim())!==norm(by))throw Error('author');
    let kept=[],added=0,prior=qTaken().length;
    for(const [n,v]of items){
     if(legacy.has(n))oldText.set(n,legacy.get(n));
     let here=(qAnswers.get(n)||'').trim();
     if(!here){qAnswers.set(n,v);added++}
     else if(here!==v)kept.push(qPrint(n))
    }
    if(!whoAnswers.trim()&&by)whoAnswers=by;
    if(only)qOnly=true;
    if(!prior&&!kept.length&&qSummary()===original.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim())qSaved=qSummary();
    openQuestions('review');
    alert((added?'Opened '+added+(added===1?' answer.':' answers.'):'No new answers.')+(kept.length?' Kept the answers you typed here for '+kept.join(', ')+'. The versions in the file are different.':'')+' The file on your device is unchanged. Save a new copy after editing.')
   }catch(e){
    alert(({limit:'Please choose a text file smaller than 4 MB.',author:'This file has a different name on it. Open the album in a separate tab to read it.',version:'The questions in this file differ from this edition. Open the file as text to check the wording.',empty:'No answers found. Choose the file you saved after answering.',duplicate:'This file has two answers to one question. Check the file and try again.'})[e.message]||'Choose ‘My family notes.txt’ or a completed copy of ‘Questions for the family.txt’. Your answers here are unchanged.')
   }
  }
  function qFits(t,q,i,words){
   const n=qNumber(t,i),sel=qImages[n];q=qWording(t,i);if(!q)return false;
   if(qPictures&&!sel)return false;
   if(qSkip&&(qAnswers.get(n)||'').trim())return false;
   const hay=norm([t.t,q,qPrint(n),...(t.s||[]).map(storyPlaces),sel||'',...t.p.map(k=>rm[k].n),...t.p.map(k=>rm[k].search)].join(' '));
   return words.every(w=>hay.includes(w))
  }
  function qSide(){
   let words=norm(qFilter).split(' ').filter(Boolean);
   let matches=db.topics.filter(t=>t.qs.some((q,i)=>qFits(t,q,i,words)));
   getFt('topiclist').innerHTML=ls(matches,t=>str('qa:'+t.id,'<small>'+pad(t.id)+'</small><span>'+es(t.t)+'</span><b id="ft-ans'+t.id+'"></b>',t.id===qPick&&!qReview&&!qBrowse?'ft-current':''))||'<p>No matching subjects.</p>';
   qUpdate()
  }
  function qUpdate(){
   const answers=qTaken();
   for(let e of getFt('questions').querySelectorAll('[data-kin="qa:review"]')){
    e.textContent='Save and send answers ('+answers.length+')';e.disabled=!answers.length
   }
   db.topics.forEach(t=>{
    let n=answers.filter(([k])=>1+Math.floor((k-1)/10)===t.id).length;
    let b=getFt('ans'+t.id);if(b)b.textContent=n?''+n:''
   });
   let msg=qSummary(),email=getFt('mail'),big=getFt('bigmail'),state=getFt('sendstate');
   if(state){
    const count=answers.length===1?'1 answer':answers.length+' answers';
    state.textContent=!answers.length?'Answers stay in this tab until you save them.':msg===qSaved
      ?count+' – a matching file was opened or a download was requested. Check your Files/Downloads. The site has not sent an email.'
      :count+' in this tab. Save and send your answers before closing or refreshing.';
   }
   const save=getFt('questions').querySelector('[data-kin="qa:save"]');
   if(save)save.textContent='1. Download '+answers.length+(answers.length===1?' answer':' answers');
   if(getFt('result'))getFt('result').value=msg;
   if(email){
    const subject='Family tree – '+(whoAnswers.trim()||'Answers');
    const address=db.web.reply;
    const href='mailto:'+address+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(msg);
    const tooBig=href.length>1800;
    email.href=tooBig?'mailto:'+address+'?subject='+encodeURIComponent(subject):href;
    email.textContent=tooBig?'2. Open email – attach your file':'2. Open email with answers';
    big.textContent=tooBig
     ?'Your answers are too long to fill into an email automatically. Attach My family notes.txt from Files or Downloads, or copy the text below and paste it into the email.'
     :'Your email app should open a draft containing your answers. Check it includes the full text, or attach the downloaded file. You still need to press Send.';
   }
  }
  function qEditor(t,plain=false){
   const arr=t.qs.map((q,i)=>{
    const n=qNumber(t,i),id='answer'+n;q=qWording(t,i);if(!q)return '';
    return '<div class="qa-q"><label for="ft-'+id+'"><small>'+qPrint(n)+'</small>'+es(q)+'</label>'+qPhotoButton(n)+'<textarea rows="2" id="ft-'+id+'" data-answer="'+n+'" placeholder="Your answer, if you know…">'+es(qAnswers.get(n)||'')+'</textarea></div>'
   });
   if(plain)return '<section class="qa-block" id="ft-block'+t.id+'"><div class="qa-line"><h2>'+es(t.t)+'</h2>'+str('qa:'+t.id,'Open this set')+'</div>'+arr.join('')+'</section>';
   return '<h2>'+es(t.t)+'</h2><div class="qa-help">If someone told you the story, it helps to know who. '+shareLink('q'+t.id,'Copy link to these questions')+'</div>'+
    '<details class="qa-more"><summary>People, stories, and pictures</summary><div class="tm-wrap">'+ls(t.p,i=>keyBtn(i))+'</div>'+ls(t.s,n=>'<div>'+stbtn(n,titleBook(n))+'</div>')+'</details>'+
    arr.join('')+'<div class="tm-wrap">'+(t.id>1?str('qa:'+(t.id-1),'‹ Previous set'):'')+str('qa:review','Save and send answers','tm-deep')+(t.id<db.topics.length?str('qa:'+(t.id+1),'Next set ›'):'')+'</div>'
  }
  function qListed(){
   return '<div class="qa-indexhead"><span id="ft-visible"></span>'+str('qa:review','Save and send answers','tm-deep')+'</div><p hidden id="ft-none">No questions match. '+str('qa:list','Clear search and filters')+'</p>'+ls(db.topics,t=>qEditor(t,true))+'<div class="tm-wrap">'+str('qa:review','Save and send answers','tm-deep')+'</div>'
  }
  function qMatch(){
   let count=0,words=norm(qFilter).split(' ').filter(Boolean);
   for(const t of db.topics){
    const block=getFt('block'+t.id);let active=false;
    t.qs.forEach((q,i)=>{
     const n=qNumber(t,i),box=getFt('answer'+n);if(!box)return;const part=box.parentElement;
     const wanted=qFits(t,q,i,words);
     part.hidden=!wanted;if(wanted){active=true;count++}
    });
    block.hidden=!active
   }
   getFt('visible').textContent=count===1?'1 question':count+' questions';getFt('none').hidden=!!count
  }
  function qCheck(){
   const prev=qTaken().map(([n])=>n),ids=[...new Set(prev.map(n=>1+Math.floor((n-1)/10)))];
   const recipient=db.web?.reply;
   return '<h2>Save and send your answers</h2><p>You can answer as many questions as you like. Review any answer below before sending. The website never sends or stores your notes on a server.</p>'+
    '<label for="ft-author">Your name or how you\'re related (optional)</label><input id="ft-author" autocomplete="off" value="'+es(whoAnswers)+'">'+
    '<label class="qa-tick"><input type="checkbox" id="ft-qonly"'+(qOnly?' checked':'')+db.ui[23]+
    '<section class="qa-send" aria-label="Save and email your answers"><h3>Send your answers to Benjamin</h3>'+
    '<p><strong>First download a copy, then send it by email.</strong> The site cannot check whether you sent the email.</p>'+
    '<div class="tm-wrap">'+str('qa:save','1. Download answers','tm-deep')+(recipient?'<a id="ft-mail" class="qa-email"></a>':'')+'</div>'+
    (recipient?'<p>Send to <strong>'+es(recipient)+'</strong>. If an email app does not open, address a new message yourself.</p>':'')+
    '<p id="ft-bigmail"></p><p id="ft-status" role="status" aria-live="polite"></p></section>'+
    '<details class="qa-preview" open><summary>Review or copy your answer text</summary><textarea id="ft-result" rows="10" aria-label="Your complete answers to copy" readonly></textarea>'+
    '<div class="tm-wrap">'+str('qa:copy','Copy all answers')+'</div></details>'+
    '<div class="tm-wrap">'+ls(ids,n=>str('qa:'+n,'Edit – '+es(db.topics[n-1].t)))+'</div>'+
    db.ui[24]
  }
  function qWarn(e){
   if(qTaken().length&&qSummary()!==qSaved){e.preventDefault();e.returnValue=''}
  }
  function openQuestions(id=0){
   if(priv||!db.topics)return;
   const old=pane;
   if(!getFt('questions')){
    nav.insertAdjacentHTML('afterend','<section class="ft-page" id="ft-questions" hidden aria-label="Questions for the family"></section>');
    window.addEventListener('beforeunload',qWarn);
    getFt('questions').addEventListener('input',e=>{
     let t=e.target;
     if(t===getFt('topicfind')||t===getFt('filterphoto')||t===getFt('filterskip')){
      qFilter=getFt('topicfind').value;qPictures=getFt('filterphoto').checked;qSkip=getFt('filterskip').checked;
      if(!qBrowse){
       qReview=false;qBrowse=true;
       const a=getFt('answers'),select=getFt('topic');select.value='';a.innerHTML=qListed();a.prepend(select);
       if(!select.querySelector('option[value=""]'))select.insertAdjacentHTML('afterbegin',as('','Jump to a topic…'));select.value=''
      }
      qSide();qMatch();
      if(window.innerWidth>=740&&getFt('answers').getBoundingClientRect().top<0)getFt('answers').scrollIntoView({block:'start'});
      return
     }
     if(t.dataset.answer){let n=+t.dataset.answer;if(t.value)qAnswers.set(n,t.value);else qAnswers.delete(n)}
     if(t===getFt('author'))whoAnswers=t.value;
     if(t===getFt('qonly'))qOnly=t.checked;
     qUpdate()
    })
   }
   qPick=+id&&db.topics[id-1]?+id:qPick||1;
   if(id!=='review'||qBrowse){qFilter='';qSkip=false;qPictures=false}
   qBrowse=id==='list'||(!id&&(!qPick||!getFt('answers')||qBrowse));
   qReview=id==='review'&&qTaken().length>0;
   setPane('questions');
   const head='<div class="qa-head"><div><h2>Questions for the family</h2><p>Answer any question you like. Try a name, a place, or a picture number. <strong>Use Save and send answers when you are ready. Download your notes before closing this tab.</strong> You can reopen the file and carry on later.</p></div>'+
    '<div class="tm-wrap">'+str('qa:list','See all '+qTotal())+str('qa:all','Download questions')+str('qa:load','Open saved answers')+str('qa:review','Save and send answers','tm-deep')+'</div></div><p id="ft-sendstate" class="qa-sendstate" role="status" aria-live="polite"></p>';
   const side='<aside id="ft-topics"><input id="ft-topicfind" type="search" placeholder="Search all '+qTotal()+' questions" aria-label="Find a topic or a name" value="'+es(qFilter)+'"><div class="qa-toggles"><label><input type="checkbox" id="ft-filterphoto"'+(qPictures?' checked':'')+'> With pictures</label><label><input type="checkbox" id="ft-filterskip"'+(qSkip?' checked':'')+'> Unanswered</label></div><div id="ft-topiclist"></div></aside>';
   getFt('questions').innerHTML=head+'<input id="ft-import" type="file" hidden accept=".txt,text/plain"><p id="ft-restore" hidden role="status"></p><div class="qa-grid">'+side+'<section id="ft-answers"><select aria-label="Choose a topic" id="ft-topic">'+ls(db.topics,t=>as(t.id,pad(t.id)+' · '+t.t))+'</select>'+(qReview?qCheck():qBrowse?qListed():qEditor(db.topics[qPick-1]))+'</section></div>';
   getFt('import').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)qImport(file)};
   if(qBrowse){getFt('topic').insertAdjacentHTML('afterbegin',as('', 'Jump to a topic…'));qMatch()}
   getFt('topic').value=qReview||qBrowse?'':qPick;
   getFt('topic').onchange=e=>openQuestions(e.target.value);
   qSide();
   const el=qs('#ft-topiclist .ft-current');if(el)getFt('topiclist').scrollTop=el.offsetTop-140;
   if(old==='questions'&&id&&window.innerWidth<740)getFt('answers').scrollIntoView({block:'start'})
  }
  async function qAction(arg){
   if(arg==='load'){getFt('import').click();return}
   if(arg.startsWith('photo-')){qView(+arg.slice(6));return}
   if(arg==='all'||arg==='save'){qSave(arg==='all');return}
   if(arg==='copy'){
    const text=qSummary();
    try{await navigator.clipboard.writeText(text);getFt('status').textContent='Copied. Paste the complete text into your email, then send it yourself. Download a copy before closing if you want to keep it.'}
    catch(e){getFt('result').focus();getFt('result').select();getFt('status').textContent='Select Copy on your device, then paste the text into your email. Download a copy to keep it.'}
    return
   }
   openQuestions(arg)
  }


  // The choice of a reader is separate from the person currently on the map.
  // Remembering a number is optional. The invitation never goes into storage.
  const homeKey='family-album:starting-person:v1';
  function rememberedStart(){
   try{const n=Number(localStorage.getItem(homeKey));return rm[n]?n:0}catch{return 0}
  }
  let mine=rememberedStart(), anchor=mine||1, findMode='branch', other=0;
  const uniq=arr=>[...new Set(arr)];
  const fst=id=>qs('#family-'+id);
  const chosenStart=()=>rememberedStart()===anchor;
  const famPage='<section class="fp" id="family-cone" aria-label="3D family cone" hidden></section><section class="fp" id="family-find" aria-label="Find my family" hidden></section><section class="fp" id="family-research" aria-label="Family research" hidden></section>';
  nav.insertAdjacentHTML('afterend',famPage);
  function onoff(markup,pressed){return markup.replace('<button ','<button aria-pressed="'+String(!!pressed)+'" ')}
  function chip(command,text,active){return onoff(str(command,es(text),'fp-chip'),active)}
  function cue(n){return menuName(n)+(n.b?' · '+n.b:'')}
  function resultNames(filter){
   const s=norm(filter),terms=s.split(' ').filter(Boolean);
   const rank=d=>!s?0:norm(d.short||'')===s&&d.full!==d.n?-1:[d.n,d.full].some(n=>norm(n)===s)?0:norm(d.n).startsWith(s)?1:norm(d.n).split(' ').includes(terms[0])?2:3;
   return byname.filter(d=>terms.every(w=>norm([d.n,d.full,d.search,d.birthNote].join(' ')).split(' ').some(k=>k.startsWith(w)))).sort((a,b)=>rank(a)-rank(b))
  }
  function proofOf(id,preferred=0){
   const r=rm[id],fav=db.quick?.[id],scope=preferred?[preferred]:r.books;
   if(fav&&!preferred)return fav;
   const best=scope.find(n=>db.albumSources[n]?.length&&S[n-1].pics.length)||scope.find(n=>S[n-1].pics.length);
   return best?[S[best-1].pics[0],best]:null
  }
  function personPhoto(i){
   const r=rm[i],k=db.portraits?.[i]?.[0],label=r.n.split(' ').filter(x=>x).slice(0,2).map(n=>n[0]).join('');
   if(!k)return '<span class="fp-monogram" aria-hidden="true">'+es(label)+'</span>';
   return '<img class="fp-face'+(db.photoReferences?.[k]?' va-group':'')+'" alt="" data-photo="'+images[k]+'">'
  }
  const proofButton=(id,txt='')=>{
   const pair=proofOf(id);if(!pair)return keyBtn(id,'On the tree');
   return action('pic:'+pair[0]+'~'+pair[1],es(txt||docTitle(pair[0])),'tm-text')
  };

  const rememberedFourth=i=>db.seats?.[i];
  function orderedParents(i){
   if(!i)return [0,0];
   const parents=[...rm[i].pa],slots=[0,0];
   for(const p of parents){let n=rm[p].sex==='F'?1:0;if(slots[n])n=1-n;slots[n]=p}
   return slots
  }
  function branchHTML(i){
   const ps=orderedParents(i),gp=ps.flatMap(orderedParents);
   // An independently remembered grandparent does not establish the missing parent link.
   let memory=rememberedFourth(i);
   if(memory&&!gp.includes(memory)&&!gp[2]){[gp[2],gp[3]]=[gp[3],memory];memory=3}else memory=-1;
   const gap=(txt,who)=>'<div class="fp-hole"><span>'+es(txt)+'</span>'+action('note:p'+who+'-relative','Add a relative','tm-text')+'</div>';
   const tile=(person,txt,k=-1)=>{
    if(!person)return gap(txt,ps[Math.floor(k/2)]||i);
    const r=rm[person],uncertain=(k>=0?rm[ps[Math.floor(k/2)]]?.ties.includes(person):rm[i].ties.includes(person));
    let tag=db.branchLabels?.[i]?.[person]||(k===memory&&k>=0?'Remembered · TBC':uncertain?'Link TBC':txt);
    const grandparents=k>=0?orderedParents(person):[];
    const support=grandparents.length?'<div class="fp-older">'+(grandparents.some(Boolean)?ls(grandparents,p=>p?str('from:'+p,es(rm[p].n)+(r.ties.includes(p)?' · TBC':'')):'<span>Name unknown</span>'):'<span>Earlier names unknown</span>')+'</div>':'';
    const item=k>=0?proofOf(person):null;
    const main=str(item?'evidence:'+person:'from:'+person,
      '<small>'+es(tag)+'</small><strong>'+es(r.n)+'</strong>'+(r.b?'<span>'+es(r.b)+'</span>':'')+(item?'<span class="fp-doc">'+(db.quick?.[person]?'View source':'Related picture')+' ↗</span>':''),'fp-tile',
       item?(db.quick?.[person]?'View source for ':'Related picture for ')+r.n:'Start with '+r.n);
    return support+main+(k>=0?'<div class="fp-under">'+str('from:'+person,'Start here','tm-text')+str('member:'+person,'Tree','tm-text')+'</div>':'')
   };
   const half=j=>{
    const p=ps[j],arr=gp.slice(j*2,j*2+2);
    return '<div class="fp-side">'+
     '<div class="fp-pair">'+ls(arr,(g,t)=>'<div class="fp-line fp-c'+(j*2+t)+(j*2+t===memory?' fp-memory':'')+'">'+tile(g,g?rm[g].sex==='F'?'Grandmother':rm[g].sex==='M'?'Grandfather':'Grandparent':'Grandparent unknown',j*2+t)+'</div>')+'</div>'+
     '<div class="fp-parent">'+(p?tile(p,rm[p].sex==='F'?'Mother':rm[p].sex==='M'?'Father':'Parent'):gap('Parent unknown',i))+'</div></div>'
   };
   const label=rm[i];
   const sibs=uniq([...related(label),...extraKin(i).filter(t=>/^(sister|brother|sibling)$/i.test(t[1])).map(t=>t[0])]);
   const memoryStory=db.branchStory?.[i];
   return '<div class="fp-chart" aria-label="Four grandparent branches"><div class="fp-halves">'+half(0)+half(1)+'</div>'+
    '<div class="fp-subject">'+str('member:'+i,personPhoto(i)+'<span><small>Starting person</small><strong>'+es(label.n)+'</strong></span>','fp-tile')+'</div></div>'+
    (memoryStory?'<div class="fp-letter">'+picture(memoryStory[3])+'<div><h4>'+es(memoryStory[1])+'</h4><p>'+es(memoryStory[2])+'</p>'+stbtn(memoryStory[0],S[memoryStory[0]-1].title)+'</div></div>':'')+
    (memory!==-1?'<p class="fp-memo">'+es(rm[gp[memory]].about)+' '+proofButton(gp[memory],'Read the letter')+'</p>':'')+
    (!gp.some(Boolean)?'<p class="fp-memo">We haven’t established any grandparents here. Try a child, partner, or sibling below, or add a name from your own records.</p>':'')+
    '<div class="fp-strip">'+(sibs.length?'<div><b>Siblings</b>'+ls(sibs,k=>str('from:'+k,es(rm[k].n)+(linkKind(i,k).includes('TBC')?' · TBC':'')))+'</div>':'')+
    (label.mates.length?'<div><b>Partners</b>'+ls(label.mates,k=>str('from:'+k,es(rm[k].n)))+'</div>':'')+
    (label.ch.length?'<div><b>Children</b>'+ls(label.ch,k=>str('from:'+k,es(rm[k].n)+(rm[k].ties.includes(i)?' · TBC':'')))+'</div>':'')+'</div>'
  }
  function evidence(id){
   const p=proofOf(id);
   if(p)book('pic',p[0]+'~'+p[1]);else openFull(id)
  }
  function relationship(a,c){
   const x=rm[a],y=rm[c],family=F.find(f=>f.p.includes(a)&&f.p.includes(c)),socialRole=social(a,c);
   const pair=socialRole||linkKind(a,c);
   let weak=x.ties.includes(c)||y.ties.includes(a)||!!family?.q||(!socialRole&&pair.includes('TBC'));
   const step=socialRole?'role':family?'pair':x.pa.includes(c)?'up':'down';
   const common=x.books.filter(n=>y.books.includes(n));
   const first=common[0],sharedFile=db.papers[a].some(k=>db.papers[c].includes(k))||db.cited[a].some(k=>db.cited[c].includes(k));
   const text=db.branchRoles?.[a+'-'+c]||(weak?'The family tree marks this connection TBC.':socialRole?'This is how the family describes their connection.':!common.length?(sharedFile?'There are records under both names.':'No story in the album names both people together.'):first&&guideLine(first)?guideLine(first):'Both appear in the same family account.');
   return {a,c,role:pair.replace(' (TBC)',''),step,weak,first,text,common,level:weak?3:socialRole?2:(!first&&!sharedFile)?1:0}
  }
  function relativeWord(route){
   if(route.length===2)return relationship(...route).role.split(' · ')[0].toLowerCase();
   const steps=route.slice(1).map((id,j)=>relationship(route[j],id));
   const role=steps.at(-1)?.role,sex=rm[route.at(-1)].sex,gen=(m,f,n)=>sex==='M'?m:sex==='F'?f:n;
   const pre=n=>'great-'.repeat(Math.max(0,n));
   if(/^(sister|brother|sibling)/i.test(role||'')&&steps.slice(0,-1).every(s=>s.step==='up'))return pre(steps.length-2)+gen('uncle','aunt','parent’s sibling');
   if(steps.some(v=>v.step==='pair'||v.step==='role'))return '';
   let ups=steps.findIndex(e=>e.step!=='up');if(ups===-1)ups=steps.length;
   if(steps.slice(ups).some(s=>s.step!=='down'))return '';
   const down=steps.length-ups;
   if(!down)return pre(ups-2)+gen('grandfather','grandmother','grandparent');
   if(!ups)return pre(down-2)+gen('grandson','granddaughter','grandchild');
   if(ups===1&&down===1)return gen('brother','sister','sibling');
   if(down===1)return pre(ups-2)+gen('uncle','aunt','parent’s sibling');
   if(ups===1)return pre(down-2)+gen('nephew','niece','sibling’s child');
   const dist=Math.min(ups,down)-1,off=Math.abs(ups-down),rank=['','first','second','third','fourth','fifth','sixth','seventh','eighth'][dist]||dist+'th';
   return rank+' cousin'+(off===0?'':off===1?' once removed':off===2?' twice removed':' '+off+' times removed')
  }
  function detailsPath(route,compact=false){
   if(route.length<2)return '<p>We don’t have a recorded connection between these two people yet.</p>';
   const steps=route.slice(1).map((v,j)=>relationship(route[j],v)),top=Math.max(...steps.map(z=>z.level)),name=relativeWord(route);
   const one=(v)=>'<li class="'+(v.level===top&&top?'fp-check':'')+'"><span>'+es(v.role)+(v.weak?' · TBC':'')+'</span>'+keyBtn(v.c)+
    (v.level===top&&top?'<span class="fp-alert">'+(v.weak?'Check this link':v.step==='role'?'Family account':'Source needed')+'</span>':'')+'</li>';
   const cards=steps.map(v=>{
    const items=v.common.slice(0,3),brief=v.level===top&&top;
    return '<div class="fp-test'+(brief?' fp-check':'')+'"><b>'+es(rm[v.a].n)+' → '+es(rm[v.c].n)+(v.weak?' · TBC':'')+'</b>'+
      '<p>'+es(v.text)+'</p><div class="tm-wrap">'+ls(items,n=>stbtn(n,S[n-1].title))+
      action('note:p'+v.c,'Add a source','tm-text')+'</div>'+sharedSources(v.a,v.c)+'</div>'}).join('');
   const end=rm[route.at(-1)],start=rm[route[0]];
   const headline=name?'<p class="fp-relationship">'+es(end.n)+(steps.some(t=>t.weak)?' may be ':' is ')+es(start.n)+'’s '+es(name)+(steps.some(t=>t.weak)?' (TBC)':'')+'.</p>':'<p>From '+es(start.n)+' to '+es(end.n)+' · '+steps.length+' connections</p>';
   const note=top===3?'The highlighted links still need checking.':top===2?'The highlighted link comes directly from a family account.':top===1?'The highlighted links don’t yet have a shared story.':'There’s no TBC link on this route. The sources below may still need checking.';
   return '<section class="fp-trace'+(compact?' fp-compact':'')+'">'+headline+'<ol class="fp-run"><li><span>Start</span>'+keyBtn(route[0])+'</li>'+ls(steps,one)+'</ol>'+
    '<p class="fp-sub">'+es(note)+'</p><details class="fp-detail"'+(compact?'':' open')+'><summary>Evidence for each step</summary><p class="fp-sub">Shared stories give context. They don’t always establish a relationship. TBC comes from the family tree.</p>'+cards+'</details></section>'
  }
  function branchTools(){
   return '<div class="fp-actions">'+str('member:'+anchor,'Full tree','fp-dark')+str('atmap:'+anchor,'Places')+
    str('relate:'+anchor,'How are we related?')+action('note:p'+anchor+'-relative','Add a child or relative')+shareLink('b'+anchor,'Copy branch link')+'</div>'
  }
  function listResults(input){
   const el=fst('results'),res=resultNames(input.value);
   if(!input.value.trim()){el.hidden=true;input.setAttribute('aria-expanded','false');return}
   el.hidden=false;input.setAttribute('aria-expanded','true');
   el.innerHTML=ls(res,d=>str('from:'+d.id,'<b>'+es(cue(d))+'</b><span>'+es(d.about.split('. ')[0])+'</span>','fp-option'))||
    '<div class="fp-none">Try a parent or grandparent, a nickname, or another surname. '+action('note:general','Tell us who’s missing','tm-text')+'</div>';
   el.scrollTop=0
  }
  // The cone shares the people and relationships used by the printed tree.
  // Generations come only from the tree rows or explicit parents, never dates.
  let cone=null;
  const treeFocus=()=>pane==='cone'?cone.selection():pane==='full'?spot:pane==='find'?(findMode==='fan'&&fanPick||anchor):pick||lastTree||mine||0;
  function openCone(id=0,start=0,ancestors=false){
   if(!cone)cone=createCone();
   setPane('cone');cone.open(id,start,ancestors)
  }
  function createCone(){
   const host=fst('cone'),tau=2*Math.PI;
   const branches=uniq(people.map(p=>p.branch)).sort((a,b)=>people.filter(r=>r.branch===b).length-people.filter(r=>r.branch===a).length||a.localeCompare(b,'en'));
   const inks=['#125851','#963e5a','#245888','#a95420','#765898','#467437','#9c7212','#007981'];
   const colour=b=>inks[branches.indexOf(b)%inks.length];
   const tone=i=>colour(rm[i].branch);
   const oldest=Math.min(...people.map(r=>r.l)),youngest=Math.max(...people.map(r=>r.l));
   const edges=[],edgeIndex=new Map(),tag=(a,b)=>a<b?a+'-'+b:b+'-'+a;
   function edge(a,b,type){
    const k=tag(a,b);
    if(edgeIndex.has(k))return;
    const e={a,b,type,weak:relationship(a,b).weak,k};
    edgeIndex.set(k,e);edges.push(e)
   }
   for(const r of people){
    for(const p of r.pa)edge(r.id,p,'parent');
    for(const i of r.mates)edge(r.id,i,'partner')
   }
   for(const [a,b]of db.extraTies||[])edge(a,b,'role');
   const sortTree=(x,y)=>rm[x].tx-rm[y].tx||x-y;
   function lineage(id){
    const levels=new Map([[id,0]]);
    for(const [k,row] of levels)for(const p of rm[k].pa)if(!levels.has(p))levels.set(p,row+1);
    return levels
   }
   function lineTo(a,b){
    // Prefer a line of parents for a direct ancestor. For cousins, friends of
    // the family and partners, retain the actual relationship at each step.
    const seen=new Set([a]),todo=[[a]];
    for(const ids of todo){
     const last=ids.at(-1);
     if(last===b)return ids;
     for(const i of rm[last].pa)if(!seen.has(i)){seen.add(i);todo.push(ids.concat(i))}
    }
    const route=pathTo(a,new Set([b]));
    return route.at(-1)===b?route:[]
   }
   const allLevels=new Map(people.map(p=>[p.id,youngest-p.l]));
   const c=id=>qs('#cone-'+id);
   const tool=(key,label,aria='')=>'<button type="button" data-cone="'+key+'"'+(aria?' aria-label="'+aria+'" title="'+aria+'"':'')+'>'+label+'</button>';
   const nameList=ls(byname,r=>as(r.id,cue(r)));
   const filters=ls(branches,(k,i)=>tool('branch-'+i,'<i style="--dot:'+colour(k)+'"></i>'+es(k)));
   host.innerHTML='<div class="co-heading"><h2>Family in 3D</h2><p id="cone-count"></p><div class="co-pair">'+tool('all','Whole family')+tool('parents','Ancestors')+'</div></div>'+
    '<div class="co-layout"><div class="co-sheet"><div class="co-select">'+
     '<label>Start with<select aria-label="Start the cone with" id="cone-start">'+nameList+'</select></label>'+
     '<label>Trace to<select aria-label="Trace a connection to" id="cone-end"></select></label>'+
     '<label class="co-depth"><span>Generations <output id="cone-n" for="cone-level"></output></span><input type="range" min="1" step="1" id="cone-level" aria-label="Generations shown"></label></div>'+
     '<div class="co-stage" id="cone-stage"><canvas tabindex="0" id="cone-view" role="img" aria-label="Family tree in three dimensions" aria-describedby="cone-help cone-summary"></canvas>'+
     '<div class="co-views">'+tool('angle','Cone')+tool('above','Above')+tool('side','Side')+'</div>'+
     '<div class="co-zoom">'+tool('in','+','Zoom cone in')+tool('fit','100%','Fit cone')+tool('out','−','Zoom cone out')+'</div>'+
     '<div class="co-motion">'+tool('turn','↻ <span>Rotate</span>','Start rotation')+tool('reset','Reset','Reset the view')+'</div>'+
     '<div class="co-fold">'+tool('fold','Hide details')+'</div>'+
     '<div id="cone-tip" hidden></div></div>'+
    '<p class="co-help" id="cone-help">Choose a dot or a name. Drag to turn and tilt. Zoom with two fingers, the wheel, or + and −. Use the arrow keys to rotate.</p>'+
    '<div class="co-branches" aria-label="Filter by branch">'+tool('every','All branches')+filters+'</div>'+
    '<details id="cone-years" class="co-read co-years"><summary>People and birth years by generation</summary><p>G1 is the ring at the tip. Open a row for the names in that ring and choose one to see the connection. The bars run from the earliest to the latest recorded birth in each row. Some dates are approximate. People without a birth year are included in the list.</p><div id="cone-register"></div></details>'+
    '<div class="co-key"><span><i></i>Parent</span><span><i></i>Couple</span><span><i></i>Family account</span><span><i></i>TBC</span><span><i></i>Selected route</span></div>'+
    '<details class="co-read"><summary>How to read the cone</summary><p>Each ring is one generation, starting at the narrow end. ‘b.’ shows only the birth years we have for that ring. In the whole family, the rings follow the rows of the full tree. Switch to ‘Ancestors’ to put one person at the tip and follow their parents back. Dots are spaced to help you see them. Their positions don’t tell you anyone’s age. When you filter a branch or shorten the tree, the selected route stays visible.</p><p>The colours group people by branch in the family papers. A branch can include spouses. A dotted line shows a relationship described by the family, including people known as aunts. A dashed line means the link still needs checking. A gold line follows the selected route, which may include a partner or family friend.</p><p>Choose ‘Trace to’ to reach any name, including dots behind one another. Shift and drag to move a magnified view. Press Home to fit the cone.</p></details></div>'+
    '<aside id="cone-info" aria-label="Selected person and connection"></aside></div><div id="cone-summary" class="tm-rs" role="status"></div>';
   const canvas=c('view'),ctx=canvas.getContext('2d'),info=c('info'),stage=c('stage'),tip=c('tip');
   const button=k=>host.querySelector('[data-cone="'+k+'"]');
   const pressed=(k,val)=>{const b=button(k);if(b.getAttribute('aria-pressed')!==String(val))b.setAttribute('aria-pressed',String(val))};
   let base=mine||1,chosen=base,direct=false,levels=allLevels,maximum=youngest-oldest+1,limit=maximum,branch='',solo=false;
   let route=[],lit=new Set(),activeEdges=new Set(),nodes=[],visible=[],shownEdges=[],rows=[],points=[],hover=0;
   let tilt=.245,turn=-.04,zoom=1,dx=0,dy=0,spin=false,last=0,frame=0,width=0,height=0,ratio=1,mounted=false;
   const fingers=new Map();
   let gesture=null,labels=[],bands=[];
   // Only read actual birth labels. Never use map events, deaths, or inferred generation lengths.
   function readBirth(id){
    const m=/^(?:b\.\s*)?((?:c\.\s*)?((?:1[6789]|20)\d\d)(?:\/\d{1,4})?)(?=$|[–-])/.exec(rm[id].b||'');
    return m?{text:m[1],year:+m[2]}:null
   }
   const birth=new Map(people.map(p=>[p.id,readBirth(p.id)]));
   const allYears=[...birth.values()].filter(Boolean).map(b=>b.year);
   const lowYear=Math.floor(Math.min(...allYears,1800)/10)*10,highYear=Math.ceil(Math.max(...allYears,2000)/10)*10;
   const pct=year=>100*(year-lowYear)/(highYear-lowYear);
   function groupRings(){
    const byRing=rows.map(()=>[]);
    for(const n of visible)byRing[n.row].push(n.id);
    bands=byRing.map((ids,l)=>{
     const dates=ids.map(id=>birth.get(id)).filter(Boolean).sort((a,b)=>a.year-b.year);
     const lo=dates[0],hi=dates.at(-1);
     return {l,ids,n:dates.length,lo,hi,dates:lo?lo.text+(lo.year<hi.year?'–'+hi.text:''):''}
    });
    if(c('years').open)listRings()
   }
   function listRings(){
    const out=c('register'),opened=new Set([...out.querySelectorAll('details[open]')].map(el=>+el.dataset.ring));
    out.innerHTML='<div class="co-axis"><span>'+lowYear+'</span><span>Birth years</span><span>'+highYear+'</span></div>'+
     ls(bands.filter(b=>b.ids.length),({ids,l,n,lo,hi,dates})=>{
      const line=n?'<i style="left:'+pct(lo.year)+'%;width:'+Math.max(0,pct(hi.year)-pct(lo.year))+'%"></i>':'';
      const who=ls(ids,id=>{
       const when=birth.get(id);
       return tool('ringpick-'+id,'<i style="--dot:'+tone(id)+'"></i><span>'+es(rm[id].n)+'</span>'+(when?'<small>b. '+es(when.text)+'</small>':'')).replace('<button ','<button aria-pressed="'+(chosen===id)+'" ')
      });
      return '<details data-ring="'+l+'"'+(opened.has(l)?' open':'')+'><summary><b>G'+(l+1)+'</b> · '+ids.length+(ids.length===1?' person':' people')+'<span>'+(n?es(dates)+' · '+n+(n===1?' birth':' births'):'No birth years recorded')+'</span><em aria-hidden="true">'+line+'</em></summary><div class="co-names">'+who+'</div></details>'
     })
   }
   c('years').ontoggle=()=>{if(c('years').open)listRings()};
   function foremost(id){
    const family=lineage(id);
    return [...family.keys()].sort((a,b)=>family.get(b)-family.get(a)||a-b)[0]
   }
   function open(i,start,ancestors){
    if(start&&rm[start]){base=Number(start);direct=!!ancestors;branch='';limit=Infinity}
    if(!mounted&&!start)base=mine||1;
    if(i&&rm[i]){
     chosen=Number(i);
     if(!start&&direct&&!lineage(base).has(chosen))direct=false;
     if(!start&&branch&&branch!==rm[chosen].branch)branch='';
     limit=Infinity
    }else if(!mounted||start)chosen=foremost(base);
    mounted=true;solo=false;host.classList.remove('co-only');info.hidden=false;button('fold').textContent='Hide details';
    build();reset();resize()
   }
   function build(){
    levels=direct?lineage(base):allLevels;
    maximum=Math.max(...levels.values())+1;limit=clip(limit,1,maximum);
    if(!levels.has(chosen))chosen=base;
    if(direct)branch='';
    c('start').value=base;
    const end=c('end');
    end.innerHTML=direct?ls(byname.filter(r=>levels.has(r.id)),p=>as(p.id,cue(p))):nameList;
    end.value=chosen;
    host.querySelector('.co-branches').hidden=direct;
    pressed('parents',direct);pressed('all',!direct);
    c('level').max=maximum;c('level').disabled=maximum<2;
    // Give each known ancestry line its own arc. A sole recorded
    // parent keeps the child's bearing. The full view also respects
    // the horizontal positions on the paper tree.
    const pedigree=new Map();
    if(direct){
     const mass=new Map();
     function weigh(i){
      if(mass.has(i))return mass.get(i);
      mass.set(i,1);
      const weight=Math.max(1,rm[i].pa.reduce((w,id)=>w+weigh(id),0));
      mass.set(i,weight);return weight
     }
     function split(i,begin,end){
      if(pedigree.has(i))return;
      pedigree.set(i,(begin+end)/2);
      let x=begin;
      for(const id of rm[i].pa.slice().sort(sortTree)){
       const y=x+(end-begin)*(.5*weigh(id)/weigh(i)+.5/rm[i].pa.length);
       split(id,x,y);x=y
      }
     }
     split(base,0,1)
    }
    rows=Array.from({length:maximum},()=>[]);
    for(const [id,l] of levels)rows[l].push(id);
    nodes=[];
    for(let row=0;row<maximum;row++){
     const line=rows[row].sort(sortTree),size=line.length;
     for(const [index,id]of line.entries()){
      const uniform=(index+.5)/size;
      const ordered=direct?pedigree.get(id):.48*uniform+.52*(rm[id].tx/naturalW);
      nodes.push({id,row,angle:(ordered-.5)*tau+.038*row,r:radius(row)})
     }
    }
    update(true)
   }
   function radius(row){
    const f=row/Math.max(1,maximum-1);
    return direct?f:.083+.917*Math.pow(f,.78)
   }
   function update(profile=false){
    hover=0;tip.hidden=true;
    route=lineTo(base,chosen);lit=new Set([base,chosen,...route]);
    activeEdges=new Set(route.slice(1).map((i,j)=>tag(route[j],i)));
    const matched=p=>p.row<limit&&(!branch||rm[p.id].branch===branch);
    visible=nodes.filter(p=>matched(p)||lit.has(p.id));
    const ids=new Set(visible.map(p=>p.id));
    shownEdges=edges.filter(e=>ids.has(e.a)&&ids.has(e.b)&&(!direct||e.type==='parent'||activeEdges.has(e.k)));
    const count=visible.filter(matched).length,extra=visible.length-count;
    c('count').textContent=count===0?'No matches · Showing the selected route':count+(count===1?' person':' people')+(extra?' + '+extra+' on the route':'')+' · '+(direct?'From '+rm[base].short:maximum+' generations in the tree');
    c('level').value=limit;c('n').textContent=limit+' / '+maximum;
    c('level').setAttribute('aria-valuetext',limit+' of '+maximum+' generations, selected route kept in view');
    pressed('every',!branch);branches.forEach((k,i)=>pressed('branch-'+i,k===branch));
    c('end').value=chosen;
    groupRings();if(profile)renderProfile();
    request()
   }
   function renderProfile(){
    const p=rm[chosen],start=rm[base],pictures=db.portraits?.[chosen]||[],events=byPerson(chosen);
    const steps=route.slice(1).map((id,i)=>relationship(route[i],id));
    const uncertain=steps.some(x=>x.weak),rel=steps.length?relativeWord(route):'';
    const sentence=chosen===base?'Starting person':!route.length?'No connection recorded':rel?start.short+'’s '+rel+(uncertain?' (TBC)':''):'From '+start.short+' in '+steps.length+' steps'+(uncertain?' (TBC)':'');
    const via=ls(route,(id,j)=>{
     const step=steps[j-1],who=rm[id],label=step?step.role+(step.weak?' (TBC)':''):'Start';
     return '<li style="--dot:'+tone(id)+'"'+(step?.weak?' class="co-weak"':'')+'><span>'+es(label)+'</span>'+tool('pick-'+id,es(who.n))+'</li>'
    });
    const line=route.length>1?'<div class="co-chain"><h4>From '+es(start.short)+' to '+es(p.short)+'</h4><ol>'+via+'</ol>'+str('checkpair:'+base+'-'+chosen,'Evidence for each step','tm-text')+'</div>':'';
    const plus=direct&&levels.size===1?'<p class="co-empty">We haven’t recorded a parent for '+es(p.short)+' yet. '+tool('all','See the whole family')+'</p>':'';
    const near=uniq(adj(chosen)).filter(i=>!direct||levels.has(i));
    const detail=ls(near,id=>tool('pick-'+id,'<small>'+es(linkKind(chosen,id))+'</small>'+es(rm[id].n)));
    const links=ls(p.books.slice(0,3),k=>stbtn(k,S[k-1].title))+
     ls(events.slice(0,3),e=>str('ftplace:'+e.id,es(loc(e.p))+' · '+es(age(e)),'tm-text'))+
     ls(pictures.slice(0,2),k=>action('pic:'+k+'~'+entryPic(k)?.id,es(docTitle(k)),'tm-text'));
    const portrait=pictures.length?action('pic:'+pictures[0]+'~'+entryPic(pictures[0])?.id,personPhoto(chosen),'co-portrait','Open photograph of '+p.n):personPhoto(chosen);
    info.innerHTML='<div class="co-id">'+portrait+'<div><span><i style="--dot:'+tone(chosen)+'"></i>'+es(p.branch)+' · '+es(sentence)+'</span><h3>'+es(p.n)+'</h3>'+(p.b?'<strong>'+es(p.b)+'</strong>':'')+'</div></div>'+plus+
     '<p>'+es(p.about)+'</p><div class="co-links">'+keyBtn(chosen,'Full tree')+str('circle:'+chosen,'Circle')+
     (events.length?str('atmap:'+chosen,'Map'):'')+(db.cited[chosen]?.length?refFor(chosen,'Sources · '+db.cited[chosen].length):'')+'</div>'+
     (base!==chosen?'<div class="co-links">'+tool('base','Start here')+tool('parents-here','Trace ancestors')+'</div>':'')+
     line+(links?'<div class="co-more"><h4>Stories, places, and pictures</h4>'+links+'</div>':'')+
     (detail?'<div class="co-near"><h4>Other connections</h4>'+detail+'</div>':'')+
     '<div class="co-links">'+action('note:p'+chosen,'Add a note')+shareLink((direct?'ancestry':'cone')+base+'-'+chosen,'Copy cone link')+'</div>';
    info.scrollTop=0;
    c('summary').textContent=p.n+'. '+sentence+'. '+route.map(i=>rm[i].n).join(' → ');
    canvas.setAttribute('aria-label','Family tree in 3D. Selected person, '+p.n+'. Use Trace to for a list of names.')
   }
   function select(id,bring=true){
    if(!levels.has(id))return;
    halt();chosen=id;if(solo)fold();
    update(true);
    if(bring){
     const m=nodes.find(n=>n.id===id);
     if(m){turn=2.52-m.angle;fit()}
    }else request()
   }
   function changeStart(i,parents=direct){
    halt();base=i;direct=parents;limit=Infinity;branch='';
    if(direct||chosen===base)chosen=foremost(i);
    build();reset()
   }
   function fold(){
    solo=!solo;info.hidden=solo;host.classList.toggle('co-only',solo);
    button('fold').textContent=solo?'Show details':'Hide details';resize()
   }
   function fit(){zoom=1;dx=0;dy=0;request()}
   function reset(){
    halt();fit();tilt=.245;
    const m=nodes.find(n=>n.id===chosen);
    turn=m?2.52-m.angle:0;request()
   }
   function scale(next,x=width/2,y=height/2){
    const old=zoom;zoom=clip(next,.7,5);
    dx=(dx+width/2-x)*(zoom/old)+x-width/2;dy=(dy+height/2-y)*(zoom/old)+y-height/2;
    if(zoom<=1){dx=0;dy=0}request()
   }
   function halt(){
    spin=false;last=0;
    if(button('turn').getAttribute('aria-pressed')!=='false'){
     pressed('turn',false);button('turn').innerHTML='↻ <span>Rotate</span>';button('turn').setAttribute('aria-label','Start rotation');button('turn').title='Start rotation'
    }
   }
   function suspend(){halt();cancelAnimationFrame(frame);frame=0;gesture=null;fingers.clear();hover=0;tip.hidden=true}
   function request(){if(pane==='cone'&&!frame)frame=requestAnimationFrame(paint)}
   function resize(){
    if(pane!=='cone')return;
    width=stage.clientWidth;height=stage.clientHeight;ratio=Math.min(2.5,window.devicePixelRatio||1);
    if(!width||!height)return;
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);request()
   }
   const resizeCone=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
   resizeCone?.observe(stage);
   function paint(t){
    frame=0;if(pane!=='cone'||!width||!height)return;
    if(spin){
     if(last)turn+=Math.min(70,t-last)*.00024;
     last=t;request()
    }
    const flat=tilt>1.55,mini=width<510;
    const ct=Math.cos(tilt),st=Math.sin(tilt),top=mini?49:47,bottom=mini?48:51;
    const left=mini?22:43,right=mini?22:43,w=width-left-right,h=height-top-bottom;
    // Orthographic in plan and elevation. In the oblique view the near
    // side is subtly enlarged, so the same coordinates support every view.
    const extent=Math.max(0,...visible.map(p=>p.row)),rr=Math.max(.15,radius(extent));
    const ratioY=clip((h/w)*2.20,1.16,2.86);
    const perspective=.115*Math.sin(tilt*2);
    const proj=(r,a,l)=>{
     const x=r*Math.sin(a),z=r*Math.cos(a),y=extent?(l/extent-.5)*ratioY:0;
     const behind=z*ct+y*st,scale=1/(1-behind*perspective);
     return {u:x*scale,v:(-y*ct+z*st)*scale,z:behind,face:z,size:scale}
    };
    const guide=[],box=[];
    for(let n=0;n<=extent;n++){
     const ring=[];
     for(let j=0;j<=80;j++)ring.push(proj(radius(n)/rr,j*tau/80,n));
     guide.push(ring);box.push(...ring)
    }
    const lo=Math.min(...box.map(p=>p.v)),hi=Math.max(...box.map(p=>p.v)),half=Math.max(...box.map(p=>Math.abs(p.u)));
    const units=Math.min(w/(2*half||1),h/(hi-lo||1))*zoom;
    dx=clip(dx,-width*Math.max(0,zoom-1)*.52,width*Math.max(0,zoom-1)*.52);
    dy=clip(dy,-height*Math.max(0,zoom-1)*.52,height*Math.max(0,zoom-1)*.52);
    const midX=width/2+dx,midY=top+h/2-(lo+hi)*units/2+dy;
    function xy(p){p.x=midX+p.u*units;p.y=midY+p.v*units;return p}
    const extentZ=clip(Math.sqrt(zoom),.94,1.58);
    points=visible.map(node=>{
     const p=xy(proj(node.r/rr,node.angle+turn,node.row));
     p.id=node.id;p.row=node.row;
     p.front=flat?.68:clip(.5+.5*p.face,.04,1);
     p.rad=(mini?3.35:4.6)*(.75+p.front*.54)*extentZ;
     return p
    }).sort((a,b)=>a.z-b.z);
    const dict=new Map(points.map(p=>[p.id,p]));
    ctx.clearRect(0,0,width,height);
    ctx.lineCap='round';ctx.lineJoin='round';
    const path=(pts,stroke,size,alpha=1,dash=[])=>{
     ctx.globalAlpha=alpha;ctx.strokeStyle=stroke;ctx.lineWidth=size;ctx.setLineDash(dash);
     ctx.beginPath();for(const [i,p] of pts.entries())if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);
     ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1
    };
    const disk=(p,r,fill)=>{
     ctx.beginPath();ctx.arc(p.x,p.y,r,0,tau);ctx.fillStyle=fill;ctx.fill()
    };
    const used=[];labels=[];
    function caption(x,y,label,ink,bold=false,dark=false){
     const size=mini?11.5:13;
     ctx.font=(bold?'600 ':'')+size+'px "Segoe UI",sans-serif';
     const bw=Math.ceil(ctx.measureText(label).width)+12,bh=size+8;
     if(x+bw>width-4||x<4||y<3||y+bh>height-3||used.some(b=>x<b[0]+b[2]+2&&x+bw>b[0]-2&&y<b[1]+b[3]+2&&y+bh>b[1]-2))return false;
     used.push([x,y,bw,bh]);
     ctx.fillStyle=dark?'#153e38':'rgba(255,253,245,.94)';ctx.beginPath();
     if(ctx.roundRect)ctx.roundRect(x,y,bw,bh,4);else ctx.rect(x,y,bw,bh);
     ctx.fill();ctx.fillStyle=dark?'#ffffff':ink;ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(label,x+6,y+bh/2);return true
    }
    for(const [l,ring]of guide.entries()){
     ring.forEach(xy);path(ring,'#699184',.85,l<limit?.5:.24);
     if(!flat&&!mini&&zoom<=1.1&&extent){
      const a=ring.reduce((q,p)=>p.x<q.x?p:q);
      const key='G'+(l+1),stamp=bands[l]?.dates;
      const s=stamp&&width>680&&(bands[l].n>=2||bands[l].ids.length===1)?key+' · b. '+stamp.replace('–',' to '):'';
      ctx.font='13px "Segoe UI",sans-serif';
      if(!s||!caption(a.x-Math.ceil(ctx.measureText(s).width)-19,a.y-10,s,'#425e54'))caption(a.x-40,a.y-10,key,'#57726a')
     }
    }
    if(!flat)for(const s of [20,60])path(guide.map(r=>r[s]),'#648980',.85,.38,[2,5]);
    const tangent=(a,b)=>{
     const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,z=Math.hypot(a.x-b.x,a.y-b.y)||1;
     return {x:mx-3*(b.y-a.y)/z,y:my+3*(b.x-a.x)/z}
    };
    function link(e,chosenPath){
     const a=dict.get(e.a),b=dict.get(e.b),mean=(a.front+b.front)*.5;
     const dashed=e.weak?[5,4]:e.type==='role'?[1,4]:[];
     const focus=hover&&(e.a===hover||e.b===hover);
     const colours=e.type==='partner'?'#80502e':e.type==='role'?'#486b62':tone(e.b);
     if(chosenPath){
      path([a,b],'#fffdf4',6.7,.98);path([a,b],'#dca43b',5.1);path([a,b],'#213c38',2.2,1,dashed)
     }else{
      const alpha=focus?.96:(direct?.38:.16)+.4*mean;
      path([a,b],colours,focus?2.4:direct?1.65:1.12,alpha,dashed);
      if(e.type==='partner')path([a,tangent(a,b),b],colours,1,alpha,dashed)
     }
    }
    for(const e of shownEdges)if(!activeEdges.has(e.k))link(e,false);
    for(const p of points)if(!lit.has(p.id)){
     ctx.globalAlpha=.58+.42*p.front;
     disk(p,p.rad+1.25,'#fffdf4');disk(p,p.rad,tone(p.id));
     ctx.globalAlpha=1
    }
    for(const e of shownEdges)if(activeEdges.has(e.k))link(e,true);
    for(const p of points)if(lit.has(p.id)||hover===p.id){
     const r=Math.max(p.rad,mini?4.3:5.4)+(p.id===chosen?1.7:.5);
     disk(p,r+3.6,'#fffdf4');disk(p,r+2.4,'#153e38');disk(p,r,p.id===chosen?'#ffca56':tone(p.id));
     if(p.id===base)disk(p,2.15,'#fffdf4')
    }
    const labelled=new Set();
    used.push([7,7,mini?166:190,33],[width-55,7,52,117],[6,height-42,155,39],[width-122,height-42,120,39]);
    function callout(id,short=false,by=false){
     const p=dict.get(id);if(!p||labelled.has(id)||p.x<0||p.x>width||p.y<0||p.y>height)return;
     const label=short?rm[id].short:rm[id].n;
     ctx.font='600 '+(mini?11.5:13)+'px "Segoe UI",sans-serif';
     const bw=Math.ceil(ctx.measureText(label).width)+12,x=p.x,y=p.y;
     const locations=[[x+12,y-10],[x-bw-12,y-10],[x-bw/2,y-34],[x-bw/2,y+13],[x+10,y-30],[x-bw-10,y-30],[x+10,y+9],[x-bw-10,y+9]];
     for(const [cx,cy]of locations){
      if(points.some(q=>q.id!==id&&(lit.has(q.id)||by)&&q.x>cx-5&&q.x<cx+bw+5&&q.y>cy-5&&q.y<cy+25))continue;
      if(caption(cx,cy,label,by?tone(id):'#213d38',true,id===chosen)){labelled.add(id);labels.push([id,...used.at(-1)]);return}
     }
     if(!short)callout(id,true,by)
    }
    callout(chosen);callout(base,mini);
    for(const id of route.slice(1,-1).reverse())callout(id,true);
    if(!spin&&!fingers.size){
     for(const p of points.slice().reverse())if(!lit.has(p.id)&&(direct||zoom>1.45||p.row===extent||points.length<=22)&&labelled.size<(mini?9:17))callout(p.id,true,true)
    }
    if(hover&&dict.has(hover)){
     const pt=dict.get(hover);tip.textContent=cue(rm[hover]);tip.hidden=false;
     tip.style.left=clip(pt.x-tip.offsetWidth/2,5,width-tip.offsetWidth-5)+'px';tip.style.top=(pt.y<57?pt.y+15:pt.y-tip.offsetHeight-15)+'px'
    }else tip.hidden=true;
    for(const [name,v]of [['angle',.245],['above',Math.PI/2],['side',0]])pressed(name,Math.abs(tilt-v)<.002);
    const pct=Math.round(zoom*100)+'%';if(button('fit').textContent!==pct)button('fit').textContent=pct;
    if(button('in').disabled!==(zoom>=5))button('in').disabled=zoom>=5;
    if(button('out').disabled!==(zoom<=.7))button('out').disabled=zoom<=.7
   }
   function at(p,max){
    for(const [who,x,y,w,h] of labels)if(p.x>=x&&p.x<=x+w&&p.y>=y&&p.y<=y+h)return who;
    let id=0,best=max;
    for(const m of points){
     const d=Math.hypot(m.x-p.x,m.y-p.y);
     if(d<=best){id=m.id;best=d}
    }
    return id
   }
   const local=e=>{const rect=canvas.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top}};
   function begin(){
    const [a,b]=fingers.values();
    gesture=a?{a,b,turn,tilt,dx,dy,zoom,dist:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0,move:!!b}:null
   }
   canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    halt();canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,local(e));begin();hover=0;tip.hidden=true
   };
   canvas.onpointermove=e=>{
    const p=local(e);
    if(!fingers.has(e.pointerId)){
     if(e.pointerType==='mouse'&&!spin){const id=at(p,12);canvas.style.cursor=id?'pointer':'grab';if(hover!==id){hover=id;request()}}
     return
    }
    fingers.set(e.pointerId,p);const g=gesture,[a,b]=fingers.values();
    if(!g)return;
    const x=a.x-g.a.x,y=a.y-g.a.y;
    if(!g.move&&Math.hypot(x,y)<4)return;
    g.move=true;canvas.style.cursor='grabbing';
    if(g.b&&b){
     zoom=clip(g.zoom*Math.hypot(a.x-b.x,a.y-b.y)/g.dist,.7,5);
     dx=(g.dx+width/2-(g.a.x+g.b.x)/2)*zoom/g.zoom+(a.x+b.x-width)/2;
     dy=(g.dy+height/2-(g.a.y+g.b.y)/2)*zoom/g.zoom+(a.y+b.y-height)/2
    }else if(e.shiftKey&&zoom>1){dx=g.dx+x;dy=g.dy+y}
    else{turn=g.turn+x*5/width;tilt=clip(g.tilt-y*3/height,0,Math.PI/2)}
    request()
   };
   function finish(e){
    if(!fingers.has(e.pointerId))return;
    const tap=e.type==='pointerup'&&gesture&&!gesture.move&&fingers.size===1;
    fingers.delete(e.pointerId);begin();if(gesture)gesture.move=true;canvas.style.cursor='grab';
    if(tap){const id=at(local(e),e.pointerType==='touch'?19:13);if(id)select(id,false)}
    request()
   }
   canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=finish;
   canvas.onpointerleave=()=>{hover=0;tip.hidden=true;request()};
   canvas.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey)return;
    e.preventDefault();halt();const p=local(e);scale(zoom*Math.exp(-clip(e.deltaY,-160,160)*.0022),p.x,p.y)
   },{passive:false});
   canvas.onkeydown=e=>{
    const k=e.key;
    if(k==='ArrowLeft'||k==='ArrowRight')turn+=k==='ArrowLeft'?-.16:.16;
    else if(k==='ArrowUp'||k==='ArrowDown')tilt=clip(tilt+(k==='ArrowUp'?.10:-.10),0,Math.PI/2);
    else if(['+','=','-','−'].includes(k))scale(zoom*(k==='+'||k==='='?1.23:1/1.23));
    else if(k==='Home'||k==='0')reset();
    else if(k==='Escape')halt();
    else return;
    e.preventDefault();halt();request()
   };
   c('start').onchange=e=>changeStart(+e.target.value);
   c('end').onchange=e=>select(+e.target.value);
   c('level').oninput=e=>{halt();limit=+e.target.value;fit();update()};
   host.addEventListener('click',ev=>{
    const ctrl=ev.target.closest('[data-cone]'),key=ctrl?.dataset.cone;
    if(!key){halt();return}
    if(key==='turn'&&!spin){
     hover=0;tip.hidden=true;spin=true;last=0;pressed('turn',true);
     ctrl.textContent='Ⅱ Pause';ctrl.setAttribute('aria-label','Pause rotation');ctrl.title='Pause rotation';request();return
    }
    halt();
    if(key==='in'||key==='out')scale(zoom*(key==='in'?1.25:.8));
    if(key==='fit')fit();
    if(key==='reset'){limit=maximum;branch='';update();reset()}
    if(key==='fold')fold();
    if(key==='base'||key==='parents-here')changeStart(chosen,key==='parents-here');
    if(key==='parents'||key==='all'){
     direct=key==='parents';branch='';limit=Infinity;
     if(direct&&!lineage(base).has(chosen))chosen=foremost(base);
     build();reset()
    }
    if(key==='every'||key.startsWith('branch-')){
     const focus=branches[Number(key.slice(7))];
     branch=key==='every'||focus===branch?'':focus;fit();update()
    }
    if(key.startsWith('pick-'))select(+key.slice(5));
    if(key.startsWith('ringpick-')){
     c('years').open=false;select(+key.slice(9));
     canvas.focus({preventScroll:true});stage.scrollIntoView({block:'center',behavior:'instant'})
    }
    if(['angle','above','side'].includes(key)){tilt=key==='angle'?.245:key==='above'?Math.PI/2:0;fit()}
   });
   window.addEventListener('blur',halt);
   return {open,selection:()=>chosen,suspend,destroy(){suspend();resizeCone?.disconnect();window.removeEventListener('blur',halt)}}
  }
  function openFinder(i,mode='branch',goal=0,search=false){
   if(rm[i])anchor=Number(i);
   findMode=mode;
   if(goal&&rm[goal]&&+goal!==anchor)other=+goal;
   if(other===anchor)other=0;
   const already=pane==='find';if(!already)setPane('find');
   for(const key of ['circle','find'])nav.querySelector('[data-kin="'+key+'"]')?.setAttribute('aria-pressed',String(key===(mode==='fan'?'circle':'find')));
   const picker='<label for="family-query">Look for yourself, a parent, or a grandparent</label><div class="fp-search"><input type="search" autocomplete="off" id="family-query" placeholder="First name, nickname, or surname" aria-expanded="false" aria-controls="family-results"><div id="family-results" hidden></div></div>';
   const opts='<select id="family-names" aria-label="Starting person">'+selectNames()+'</select>';
   const label=rm[anchor];
   const intro='<div class="fp-head"><div><h2>'+(mode==='fan'?'Family circle':'Find me')+'</h2><p>'+(mode==='fan'?'Each ring takes you back one generation. Choose what the colours show.':es(db.findHint))+'</p></div><div class="fp-lookup">'+picker+'</div></div>'+
    '<div class="fp-set"><label>Start with '+opts+'</label><div class="fp-memory-box">'+(mine===anchor?'<b>Your starting person</b> '+str('forget','Clear','tm-text'):str('remember','Remember on this device'))+
    (mine&&mine!==anchor?str('from:'+mine,'Back to '+es(rm[mine].short),'tm-text'):'')+'<small id="family-status" role="status">'+(mine&&chosenStart()?'Only the person’s number is saved on this browser.':'You can change the starting person at any time.')+'</small></div></div>';
   const tabs='<div class="fp-tabs">'+chip('mode:branch','Four branches',mode==='branch')+chip('mode:link','How are we related?',mode==='link')+chip('mode:fan','Circle · what’s missing?',mode==='fan')+'</div>';
   let body='';
   if(mode==='link'){
    body='<div class="fp-connect"><label>How is <b>'+es(label.n)+'</b> connected to <select id="family-other">'+selectNames('Choose someone',anchor)+'</select></label>'+
     (!other?'<div class="fp-strip">'+ls(uniq([mine,...(db.suggested||[]),...adj(anchor)]).filter(x=>x&&x!==anchor).slice(0,6),id=>str('other:'+id,es(rm[id].n)))+'</div><p>Choose any two people. We’ll follow the shortest route recorded in the tree, including marriages and family roles.</p>':
     detailsPath(pathTo(anchor,new Set([other])))+'<div class="fp-actions">'+str('reverse','Reverse route')+str('trace:'+other,'Highlight on full tree')+shareLink('link'+anchor+'-'+other,'Copy connection link')+'</div>')+'</div>'
   }else if(mode==='fan')body=coverageHTML();
   else body='<div class="fp-branch-title"><div><h3>'+es(label.n)+'’s grandparents</h3><p>Choose a coloured name for a photograph, letter, or family paper. Choose ‘Start here’ to move up a generation.</p></div>'+branchTools()+'</div>'+branchHTML(anchor);
   const host=fst('find');host.innerHTML=intro+(mode==='fan'?'':tabs)+body;
   const inp=fst('query'),results=fst('results');
   inp.oninput=()=>listResults(inp);inp.onfocus=()=>listResults(inp);
   const hide=()=>{inp.setAttribute('aria-expanded','false');results.hidden=true};
   host.onfocusout=e=>{if(e.relatedTarget&&!e.relatedTarget.closest('.fp-search'))hide()};
   host.onpointerdown=e=>{if(!e.target.closest('.fp-search'))hide()};
   inp.onkeydown=e=>{
    if(e.key==='Escape')hide();
    const f=results.querySelector('button[data-kin]');
    if(!results.hidden&&f&&['Enter','ArrowDown'].includes(e.key)){e.preventDefault();e.key==='Enter'?f.click():f.focus()}
   };
   results.onkeydown=e=>{if(e.key==='Escape'){inp.focus();hide()}if(/^Arrow(Up|Down)$/.test(e.key)){e.preventDefault();(e.key==='ArrowUp'?e.target.previousElementSibling||inp:e.target.nextElementSibling||e.target).focus()}};
   fst('names').value=anchor;fst('names').onchange=e=>openFinder(+e.target.value,mode);
   if(fst('other')){fst('other').value=other||'';fst('other').onchange=e=>{other=Number(e.target.value);openFinder(anchor,'link');fst('other')?.focus({preventScroll:true})}}
   if(search&&!tiny())inp.focus({preventScroll:true});
   if(already&&mode==='branch'&&nav.getBoundingClientRect().bottom<0)nav.scrollIntoView({block:'start'});
   emit('Starting with '+label.n)
  }
  function remember(value){
   mine=value;
   let saved=true;
   try{if(value)localStorage.setItem(homeKey,String(value));else localStorage.removeItem(homeKey)}catch{saved=false}
   openFinder(anchor,findMode);
   fst('status').textContent=saved?(value?'Only the person’s number is saved. Use Clear on a shared device.':'Saved choice cleared.'):value?'This browser won’t save the choice. It will last for this visit.':'Browser storage is unavailable.'
  }


  let layer='photo',fanPick=0,lookMissing='ancestors';
  const placesFor=id=>byPerson(id).map(e=>e.p);
  function coverageHTML(){
   const mode=layer,names={photo:'Named photo',story:'Stories',record:'Sources',place:'Map entries'};
   const members=[{id:anchor,depth:0,cell:0,uncertain:false}],unique=new Set();
   for(let n=0;n<31;n++){
    const z=members[n];if(z.id)unique.add(z.id);
    if(z.depth<4)orderedParents(z.id).forEach((p,t)=>members.push({id:p,depth:z.depth+1,cell:z.cell*2+t,uncertain:z.uncertain||!!(p&&rm[z.id].ties.includes(p))}))
   }
   function hits(id){
    if(!id)return 0;
    const r=rm[id];
    return mode==='photo'?db.portraits?.[id]?.length||0:mode==='story'?r.books.length:mode==='place'?byPerson(id).length:db.cited[id].length
   }
   const point=(angle,r)=>[220+Math.sin(angle)*r,220-Math.cos(angle)*r].map(t=>t.toFixed(2)).join(' ');
   const ordered=[...unique],n=ordered.length;
   if(!unique.has(fanPick))fanPick=anchor;
   function sector(z,i){
    const d=z.depth,j=z.cell,id=z.id,count=hits(id);
    const fill=!id?'#e5e3d9':count===0?'#f7d8b5':count===1?'#a3cabb':count<=4?'#488677':'#165348';
    let shape,text='',pt=[220,220],ro=0;
    if(!d){shape='<circle cx="220" cy="220" r="43"';text=rm[id].short}
    else{
     const R=43+42*d,r=R-40,s=Math.PI*2/2**d,a=j*s+.009,b=(j+1)*s-.009,m=(a+b)/2;
     shape='<path d="M '+point(a,r)+' L '+point(a,R)+' A '+R+' '+R+' 0 0 1 '+point(b,R)+' L '+point(b,r)+' A '+r+' '+r+' 0 0 0 '+point(a,r)+' Z"';
     pt=point(m,(r+R)/2).split(' ');ro=d===1?0:m*180/Math.PI+(m>Math.PI/2&&m<3*Math.PI/2?180:0);
     text=id?rm[id].short:'?'
    }
    const label=text.length>(d>2?9:11)?text.slice(0,d>2?8:10)+'…':text;
    const name=id?rm[id].n+' · '+names[mode]+' · '+count+(z.uncertain?' · TBC':''):'Name missing';
    return '<g '+(id?'role="button" tabindex="0" aria-label="'+es(name)+'" data-kin="fanpick:'+id+'"':'aria-hidden="true"')+'><title>'+es(name)+'</title>'+shape+' fill="'+fill+'" stroke="'+(id&&id===fanPick?'#ad4624':'#fffdf6')+'" stroke-width="'+(id===fanPick?3:1)+'"'+(z.uncertain?' stroke-dasharray="3 2"':'')+'/><text x="'+pt[0]+'" y="'+pt[1]+'" dy=".32em" text-anchor="middle" transform="rotate('+ro+' '+pt.join(' ')+')" fill="'+(count>1?'white':'#143d37')+'" font-weight="600" font-size="'+(d>2?10.5:12)+'" pointer-events="none">'+es(label)+'</text></g>'
   }
   const found=ordered.filter(i=>hits(i)).length;
   const missing=byname.filter(r=>!hits(r.id)&&(lookMissing==='all'||unique.has(r.id)));
   const detail=rm[fanPick],books=detail.books;
   const media=db.portraits[fanPick]||[];
   const refs=db.cited[fanPick];
   const examples=mode==='photo'?ls(media.slice(0,5),k=>action('pic:'+k+'~'+entryPic(k)?.id,es(docTitle(k)),'tm-text')):mode==='story'?ls(books.slice(0,5),k=>stbtn(k,S[k-1].title)):mode==='place'?ls(byPerson(fanPick).slice(0,5),e=>str('ftplace:'+e.id,es(loc(e.p))+' · '+es(e.d),'tm-text')):ls(refs.slice(0,4),n=>str('refone:'+(n+1),es(db.records[n][0]),'tm-text'))+(refs.length?refFor(fanPick,'See all references'):'');
   const def={photo:'Named photos include identified groups. A person may appear in an unlabelled photograph.',story:'A story may mention someone briefly or follow their whole life.',place:'A pin can record a letter or a picture as well as a personal visit.',record:'These references are filed with this person in the original research. Some describe a place or an event.'};
   return '<div class="fp-coverage"><div class="fp-tabs">'+ls(Object.entries(names),([k,t])=>chip('layer:'+k,t,mode===k))+'</div>'+
   '<div class="fp-covergrid"><div><svg class="fp-fan" viewBox="0 0 440 440" role="group" aria-label="Four generations of parents around '+es(rm[anchor].n)+'">'+ls(members,sector)+'</svg>'+
   '<div class="fp-legend"><span>Unknown</span><span>Missing</span><span>1</span><span>2–4</span><span>5+</span></div></div>'+
   '<div class="fp-coverside"><h3>'+found+' of '+n+' named people</h3><p>The centre is '+es(rm[anchor].n)+'. Each ring moves back a generation through recorded parents. Choose a name to see what we have. Dotted edges mark a link to check.</p><p class="fp-sub">'+es(def[mode])+'</p>'+
   '<div class="fp-active"><h4>'+es(detail.n)+' · '+hits(fanPick)+'</h4><div class="fp-flow">'+(examples||'No entry yet.')+'</div><div class="fp-actions">'+keyBtn(fanPick,'Full tree')+str('cone:'+fanPick,'3D cone')+action('note:p'+fanPick,mode==='photo'?'Offer a photograph':'Add a note','fp-dark')+'</div></div>'+
   '<div class="fp-tabs">'+chip('missing:ancestors','These branches',lookMissing!=='all')+chip('missing:all','Whole tree',lookMissing==='all')+'</div><h4>Missing · '+missing.length+'</h4><div class="fp-missing">'+(ls(missing,n=>str('member:'+n.id,es(n.n)))||'Every named person has an entry here.')+'</div></div></div><div class="fp-actions">'+shareLink('fan'+anchor,'Copy chart link')+str('checkfor:'+anchor,'Which connections need checking?')+'</div></div>'
  }
  function whoCommands(what,arg){
    if(what==='find')openFinder(mine||anchor,'branch',0,true);
    else if(what==='from'){fanPick=0;openFinder(+arg)}
    else if(what==='mode')openFinder(anchor,arg);
    else if(what==='layer'){layer=arg;openFinder(anchor,'fan')}
    else if(what==='missing'){lookMissing=arg;openFinder(anchor,'fan')}
    else if(what==='fanpick'){fanPick=+arg;openFinder(anchor,'fan');if(tiny())qs('.fp-active').scrollIntoView({block:'nearest'})}
    else if(what==='remember')remember(anchor);
    else if(what==='forget')remember(0);
    else if(what==='other')openFinder(anchor,'link',+arg);
    else if(what==='reverse'){if(other)openFinder(other,'link',anchor)}
    else if(what==='trace'){pathOther=+arg;openFull(anchor);if(!tiny())showConnection()}
    else if(what==='relate'){const i=+arg;other=0;openFinder(mine&&mine!==i?mine:i,'link',mine&&mine!==i?i:0)}
    else if(what==='atmap'){showMode(true);showPerson(+arg);nav.scrollIntoView({block:'start'})}
    else if(what==='evidence')evidence(+arg);
    else return false;
    return true
  }
  function showConnection(){
   if(!pathOther)return;
   const a=qs('.ft-compare');if(!a)return;
   if(tiny())a.scrollIntoView({block:'start'});
   else getFt('info').scrollTop+=a.getBoundingClientRect().top-getFt('info').getBoundingClientRect().top-12
  }


  // Some rows have only a single date, a visit, or years supported by records.
  let life=false,yearMark=null,lifeFilter='year',lifePick=0;
  const yearNow=()=>yearMark??sel.y;
  const matchesYear=(e,y)=>!e.untimed&&e.span[0]<=y&&y<=e.span[1];
  const yearEntries=y=>E.filter(e=>matchesYear(e,y));
  const percent=v=>clip((v-1799)*100/227,0,100);
  const lifeTick=y=>'<i aria-hidden="true" style="left:'+percent(y)+'%"></i>';
  function lifeRow(id){
   const p=db.spans[id],r=rm[id];if(!p)return {id,r,p,first:Infinity};
   const start=p.lo??p.hi,last=(p.kind==='bound'?p.lo:p.hi)??p.lo;
   const yes=yearNow()>=start&&yearNow()<=last;
   const solid=p.kind==='life'&&p.lo!=null&&p.hi!=null;
   const kind=solid?'Lifetime':p.kind==='bound'?'Birth and latest possible death':p.kind==='visit'?'Visit':p.kind==='life'?(p.lo==null?'Death':'Birth'):'Dated records';
   const label=p.label||r.b;
   return {id,r,p,first:start,last,yes,solid,kind,label}
  }
  function drawLife(){
   const panel=pf('life'),button=qs('[data-kin="lives"]');
   button.setAttribute('aria-pressed',String(life));button.setAttribute('aria-expanded',String(life));button.setAttribute('aria-controls','ka-life');
   button.textContent=life?'Hide lifetimes':'Lifetimes';
   panel.hidden=!life;
   qs('.k-view').classList.toggle('fp-calendar',life);
   controls.slider.setAttribute('aria-label',life?'Choose an exact year for the family timeline':'Move to the nearest family event');
   if(!life)return;
   const y=yearNow(),at=yearEntries(y),atPlace=bag.length?byTown[sel.p]:[],present=idset(at),here=idset(atPlace),inYear=at.filter(e=>e.p===sel.p),named=idset(inYear);
   const all=people.map(p=>lifeRow(p.id)),yearList=all.filter(row=>row.yes||present.has(row.id));
   const count=yearList.filter(row=>row.yes&&row.solid).length;
   const filtered=lifeFilter==='year'?yearList:lifeFilter==='place'?all.filter(row=>here.has(row.id)):lifeFilter==='dated'?all.filter(row=>row.p):all.filter(row=>!row.p);
   const score=row=>pick===row.id?0:named.has(row.id)?1:present.has(row.id)?2:row.yes?3:4;
   filtered.sort((a,b)=>score(a)-score(b)||a.first-b.first||a.r.n.localeCompare(b.r.n));
   const opts=[['year',y+' · '+yearList.length],['place',bag.length?loc(sel.p)+' · '+here.size:'At this place'],['dated','All dates · '+Object.keys(db.spans).length],['unknown','Dates wanted · '+(all.length-Object.keys(db.spans).length)]];
   const where=bag.length?'<span class="fp-placecount">'+es(loc(sel.p))+' · '+(inYear.length?inYear.length+(inYear.length===1?' entry':' entries')+' for '+y:'no dated entry for '+y)+'</span>':'';
   const jumpYears='<div class="fp-years-nav">'+ls(db.timelines,([year,id,title])=>str('timejump:'+id,es(title)+' · '+year,'tm-text'))+'</div>';
   const thisYear=ls([...new Set(at.map(e=>e.p))],k=>chip('yearpin:'+at.find(e=>e.p===k).id,loc(k),k===sel.p));
   const explain=sel.untimed?'This map entry is undated. Choose a year to compare other records.':!at.length?'No map entry covers this year. The map and tree show the nearest dated entry.':!matchesYear(sel,y)?'The selected entry falls outside this year.':'';
   const scale='<div class="fp-scale"><span>Choose a name for the evidence</span><div>'+ls([1799,1850,1900,1950,2000,2026],q=>'<b style="left:'+percent(q)+'%">'+q+'</b>')+'</div></div>';
   const rowMarkup=t=>{
    const {p,r,id,first,last,yes,kind,solid,label}=t;
    const list=at.filter(e=>e.w.includes(id)),att=list.length;
    const shade=!p?'':p.uncertain?' fp-est':'';
    const ends=p&&(first===last?(p.kind==='bound'?'b. ':'')+first:first+'–'+last);
    const sub=!p?'Dates wanted':ends+(p.uncertain?' · approx.':'')+(!solid?' · '+(p.kind==='bound'?'birth':kind.toLowerCase()):'');
    const width=p?percent(last)-percent(first):0;
    const line=p?'<i class="fp-duration'+(solid?'':' fp-observed')+(width?'':' fp-point')+shade+'" style="left:'+percent(first)+'%;width:'+width+'%"></i>':'';
    const pin=ls(list.slice(0,1),e=>'<i class="fp-moment" style="left:'+percent(clip(y,e.span[0],e.span[1]))+'%"></i>');
    const track='<span class="fp-track" aria-hidden="true">'+line+lifeTick(y)+pin+'</span>';
    const detail=lifePick!==id?'':'<div class="fp-tell"><p>'+(p?'<b>'+es(kind)+'</b> · '+es(label):'We haven’t put a dated line here yet.')+'</p>'+(db.dateProof[id]?'<p>'+es(db.dateProof[id])+'</p>':'')+
     '<div class="fp-actions">'+(p?.story?stbtn(p.story,S[p.story-1].title):'')+keyBtn(id,'Full tree')+str('from:'+id,'Four branches')+(db.cited[id].length?refFor(id):'')+
     (byPerson(id).length?str('atmap:'+id,'All places'):'')+action('note:p'+id,'Add dates or a source','tm-text')+'</div>'+
     (list.length?'<div class="fp-year-place">'+ls(list,e=>str('yearpin:'+e.id,es(loc(e.p)+' · '+age(e)+' · '+e.h),'tm-text'))+'</div>':'')+'</div>';
    return '<div class="fp-timeperson'+(yes?' fp-then':'')+(att?' fp-seen':'')+'">'+str('lifeid:'+id,'<span><b>'+es(r.n)+'</b><small>'+es(sub)+'</small></span>'+track,'fp-linebtn',r.n+' · '+sub+(att?' · linked to '+att+' map entries':'' )).replace('<button ','<button aria-expanded="'+(lifePick===id)+'" ')+detail+'</div>'
   };
   const scroll=pf('years')?.scrollTop||0,hold=pf('years')?.dataset.group===lifeFilter+'|'+y+'|'+sel.p;
   panel.innerHTML='<div class="fp-lhead"><div><h2>Who was alive in '+y+'?</h2><p>'+count+' recorded '+(count===1?'lifetime overlaps':'lifetimes overlap')+' this year. Other names come from dated records and map entries.</p></div>'+
    '<div class="fp-yearbox">'+str('yearstep:-1','−','','Previous year')+'<label>Year <input id="ka-chooseyear" inputmode="numeric" type="number" min="1799" max="2026" value="'+y+'"></label>'+str('yearstep:1','+','','Next year')+shareLink('life'+y,'Copy year link')+'</div></div>'+
    jumpYears+'<div class="fp-yearmap">'+where+thisYear+(explain?'<span>'+es(explain)+'</span>':'')+'</div>'+
    '<div class="fp-tabs">'+ls(opts,([k,v])=>chip('lifemode:'+k,v,lifeFilter===k))+'</div>'+
    '<div class="fp-lkey"><span>Birth to death</span><span>Dated records or visit</span><span>Approximate</span><span>Map entry</span></div>'+
    scale+'<div id="ka-years" tabindex="0" role="region" aria-label="People on the timeline" data-group="'+es(lifeFilter+'|'+y+'|'+sel.p)+'">'+
    (ls(filtered,rowMarkup)||'<p>No entries here. Choose another year or see all dates.</p>')+'</div>'+
    '<p class="fp-sub">A dot on its own gives one date. A dashed line joins the earliest and latest records we’ve used. Neither end gives a birth or death unless we say so. A map entry can be a letter, a photograph, or a memory.</p>';
   const input=pf('chooseyear');
   const choose=()=>{const k=Number(input.value);if(Number.isInteger(k)&&k>=1799&&k<=2026){gotoYear(k);pf('chooseyear').focus({preventScroll:true})}else input.value=yearNow()};
   input.onchange=choose;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();choose()}};
   if(hold)pf('years').scrollTop=scroll
  }
  function openLife(year,filter='year'){
   if(pane||!shown)showMode(true);
   life=true;lifeFilter=filter;lifePick=0;
   if(year&&+year>=1799&&+year<=2026){gotoYear(+year);if(tiny())pf('life').scrollIntoView({block:'start'})}else render()
  }
  function lifeCommands(what,arg){
   if(what==='lives'){
    if(life){life=false;yearMark=null;render()}
    else{openLife();const target=pf('life');if(target.getBoundingClientRect().top>innerHeight-175)target.scrollIntoView({block:'start'})}
   }else if(what==='lifemode'){lifeFilter=arg;lifePick=0;drawLife();qs('[data-kin="lifemode:'+arg+'"]').focus({preventScroll:true})}
   else if(what==='lifeid'){
    lifePick=lifePick===+arg?0:+arg;drawLife();
    const selected=qs('[data-kin="lifeid:'+arg+'"]');selected?.focus({preventScroll:true});selected?.parentElement.scrollIntoView({block:'nearest'})
   }else if(what==='yearstep'){
    gotoYear(clip(yearNow()+Number(arg),1799,2026));qs('[data-kin="yearstep:'+arg+'"]').focus({preventScroll:true})
   }else if(what==='timejump'){const e=item(+arg);lifeFilter='year';lifePick=0;showPlace(e.p,e.id,true,e.y)}
   else if(what==='yearpin'){let e=item(+arg);if(e){const y=yearNow();showPlace(e.p,e.id,true,y)}}
   else return false;
   return true
  }


  let focusChecks=0;
  function uncertainLinks(){
   const start=focusChecks||mine||anchor;
   const scope=rm[start];
   function ancestors(i,child=0,parent=0){
    const seen=new Set(),remaining=[i];
    while(remaining.length){
     const k=remaining.pop();
     for(const p of rm[k].pa){
      if(child===k&&parent===p||seen.has(p))continue;
      remaining.push(p);seen.add(p)
     }
    }
    return seen
   }
   const all=ancestors(start),checks=[];
   for(const k of [start,...all]){
    for(const p of rm[k].pa.filter(id=>rm[k].ties.includes(id))){
     const without=ancestors(start,k,p),lost=[...all].filter(id=>!without.has(id));
     checks.push({k,p,lost})
    }
   }
   checks.sort((a,b)=>b.lost.length-a.lost.length||rm[a.k].n.localeCompare(rm[b.k].n));
   const row=({k,p,lost})=>{
    const from=rm[k],to=rm[p];
    const common=from.books.filter(n=>to.books.includes(n)),ask=db.caseLinks[k]||db.caseLinks[p];
    return '<details class="fp-dependency"><summary><b>'+lost.length+'</b><span>'+es(from.n)+' → '+es(to.n)+' <small>Parent TBC</small></span></summary>'+
     '<p>'+es(from.about)+'</p><div class="fp-actions">'+str('checkpair:'+k+'-'+p,'See connection')+(ask?str('case:'+ask,'Open question','tm-text'):'')+
     action('note:p'+k,'Suggest a correction','tm-text')+'</div>'+
     (common.length?'<div class="fp-flow">'+ls(common.slice(0,4),n=>stbtn(n,S[n-1].title))+'</div>':'')+
     (lost.length?'<h4>Earlier names that depend on this link</h4><div class="fp-flow">'+ls(lost,id=>keyBtn(id))+'</div>':'<p>These names are also connected through a different branch.</p>')+'</details>'
   };
   return '<section class="fp-checklist"><h3>Which names depend on a doubtful link?</h3>'+
    '<p>The number beside a parent is how many ancestors would drop out of this person’s branches if that one link proved wrong. It includes the parent. A second route to the same name still counts as a connection.</p>'+
    '<div class="fp-set"><label>Start with <select id="family-check-person">'+selectNames()+'</select></label>'+str('from:'+start,'Four branches')+'</div>'+
    '<p><b>'+es(scope.n)+'</b> · '+all.size+' recorded ancestors · '+checks.length+' parent links marked TBC</p>'+
    (ls(checks,row)||'<p>No parent link marked TBC appears on this route. There may still be names missing.</p>')+
    '<div class="fp-actions">'+str('checkfan:'+start,'Find gaps in pictures and records')+shareLink('checks'+start,'Copy link')+'</div></section>'
  }
  // Use the same reviewed accounts as the story credits and the sources list.
  // Optional picture keys refer to a photograph in the first linked story.
  function familyUpdates(){
   const rows=db.records.filter(([,url,kind,,,stories])=>!url&&kind==='Family recollections'&&stories.length).reverse();
   return '<section class="fp-searchlog" id="family-updates"><h3>Family updates</h3>'+
    '<p>These corrections and memories are now in the album. Open a story to read the full account. If you remember it differently, you can add your own note.</p>'+
    '<label>Find a change <input type="search" id="family-log-query" placeholder="Name, place, story number, or date"></label><div id="family-log-items">'+
    ls(rows,([title,,,note,,stories,,photo])=>{
     const credit=note.match(/^(.+?, \d{1,2} [A-Za-z]+ \d{4})\. (.+)$/s);
     const [n,...other]=stories,story=S[n-1],pos=photo?story.pics.indexOf(photo):-1;
     const letter=pos>=0?String.fromCharCode(65+pos):'';
     const showPhoto=letter?action('pic:'+photo+'~'+n,'See picture '+letter,'tm-text'):'';
     const related=other.length?'<details><summary>Also in '+other.length+(other.length===1?' story':' stories')+'</summary><div class="fp-actions">'+
      ls(other,k=>stbtn(k,k+' · '+S[k-1].title))+'</div></details>':'';
     return '<article class="fp-logitem"><div><small>'+es(credit?credit[1]:'Family recollection')+'</small><h4>'+es(title)+'</h4></div>'+
      '<div><p>'+es(credit?credit[2]:note)+'</p><div class="fp-actions">'+stbtn(n,n+' · '+story.title)+showPhoto+
      action('note:'+n+(letter?'-'+letter+'-photo':''),'Add a correction','tm-text')+'</div>'+related+'</div></article>'
    })+'</div><p id="family-nomatch" role="status" hidden>Try another name, place, or story number.</p></section>'
  }
  function workLog(){
   const rows=db.research.log;
   return '<section class="fp-searchlog"><h3>Search notes · '+es(db.reportDate)+'</h3><p>'+es(db.sourceIntro)+'</p>'+
   '<label>Search these notes <input type="search" id="family-log-query" placeholder="Name, place, year, or archive"></label><div id="family-log-items">'+
   ls(rows,([n,t,status,body])=>'<article class="fp-logitem"><div><small>'+es(status)+'</small><h4>'+es(t)+'</h4></div><div><p>'+es(body)+'</p>'+
    '<div class="fp-actions">'+stbtn(n,S[n-1].title)+(db.research.cases.some(it=>it[0]===n)?str('case:'+n,'Open question','tm-text'):jobButtons(n,false))+'</div>'+
    (db.albumSources[n]?.length?'<details><summary>Sources for this story</summary><div class="fp-links">'+linksHTML(db.albumSources[n])+'</div></details>':'')+
    '</div></article>')+'</div><p id="family-nomatch" hidden>Try another name or year.</p><p class="fp-sub">'+es(db.research.author)+'</p></section>'
  }
  function ideas(){
   return '<section class="fp-method"><h3>Where the ideas came from</h3><p>'+es(db.methodIntro)+'</p>'+
    ls(db.research.further,([heading,sub])=>'<details class="fp-detail"><summary>'+es(heading)+'</summary>'+
     ls(sub,([title,items])=>'<div class="fp-reading"><h4>'+es(title)+'</h4><div class="fp-links">'+linksHTML(items)+'</div></div>')+'</details>')+
    '<div class="fp-actions">'+action('credits','Photographs and acknowledgements')+'</div></section>'
  }
  function newFindings(){
   return recentStories()+'<h3>'+es(db.research.head)+'</h3><div class="fp-discover">'+ls(db.research.cases,([n,title,evidence,question,next,topic,k])=>
    '<article>'+str('case:'+n,'<img data-photo="'+images[k]+'" alt="'+es(docTitle(k))+'"><span><small>'+es(S[n-1].when)+'</small><strong>'+es(title)+'</strong></span>','fp-question')+
     '<p>'+es(guideLine(n))+'</p><div class="fp-actions">'+str('case:'+n,'What we know','tm-text')+stbtn(n,'Read story '+n)+'</div></article>')+'</div>'
  }
  function oneCase(n){
   const s=S[n-1],p=db.research.cases.findIndex(x=>x[0]===n),next=db.research.cases[(p+1)%db.research.cases.length][0];
   if(!s||p<0)return newFindings();
   const log=db.research.log.filter(row=>row[0]===n);
   return '<div class="fp-folder"><div class="fp-breadcrumb">'+str('research:new','‹ All six questions','tm-text')+
    '<span>'+es(s.when)+' · '+(p+1)+' of '+db.research.cases.length+'</span>'+str('case:'+next,'Next question ›','tm-text')+'</div>'+
    '<p class="ft-lead">'+es(guideLine(n))+'</p>'+caseView(n,true)+storyExtra(n)+
    '<div class="fp-flow">'+ls(idsInStory(n),id=>keyBtn(id))+'</div>'+
    '<div class="fp-references"><h3>Search notes</h3>'+ls(log,([i,t,status,b])=>'<div><b>'+es(t)+'</b> · '+es(status)+'<p>'+es(b)+'</p></div>')+
    '<div class="fp-links">'+linksHTML(db.albumSources[n]||[])+'</div></div></div>'
  }
  function openResearch(mode='new',id=0){
   const same=pane==='research';if(!same)setPane('research');
   const tabs=[['new','New stories'],['desk','Can you help?'],['updates','Family updates'],['walk',db.roadTitle],['check','Links to check'],['sources','Sources'],['log','Search notes'],['ideas','Ideas and tools']];
   if(mode==='check'&&id&&rm[id])focusChecks=id;
   const el=fst('research'),section=mode==='case'?'new':mode;
   const content=mode==='desk'?workListHTML():mode==='new'?newFindings():mode==='updates'?familyUpdates():mode==='walk'?streetWalk():mode==='sources'?registryShell():mode==='log'?workLog():mode==='check'?uncertainLinks():mode==='case'?oneCase(+id):ideas();
   const share=mode==='sources'?(refOne>=0?'source'+(refOne+1):refWho?'refs'+refWho:'sources'):mode==='case'?'case'+id:mode==='new'?'research':mode==='check'?'checks'+(focusChecks||mine||anchor):mode;
   el.innerHTML='<div class="fp-head"><div><h2>Family research</h2><p>Follow an address, compare the photographs, or help with a name.</p></div><div class="fp-actions">'+
    str('questions','All questions')+(section==='sources'?shareLink('sources','Copy sources link'):shareLink(share,'Copy page link'))+'</div></div><div class="fp-tabs">'+ls(tabs,([k,t])=>chip('research:'+k,t,section===k))+'</div>'+content;
   if(mode==='sources')mountRefs();
   if(mode==='desk')renderJobs();
   const sel=fst('check-person'),query=fst('log-query');
   if(sel){sel.value=focusChecks||mine||anchor;sel.onchange=e=>{if(rm[e.target.value])openResearch('check',+e.target.value)}}
   if(query)query.oninput=e=>{
    const t=norm(query.value).split(' ').filter(Boolean);let n=0;
    for(const v of fst('log-items').children){const val=norm(v.textContent);v.hidden=!t.every(x=>val.includes(x));n+=!v.hidden}
    fst('nomatch').hidden=!!n
   };
   if(same)nav.scrollIntoView({block:'start'});
   emit('Research · '+(mode==='case'?S[id-1]?.title:tabs.find(r=>r[0]===mode)?.[1]))
  }
  function researchCommands(what,arg){
   if(sourceActions(what,arg))return true;
   if(what==='research'&&arg==='sources')openSources();
   else if(what==='research')openResearch(arg||'new');
   else if(what==='case')openResearch('case',+arg);
   else if(what==='checkfor')openResearch('check',+arg);
   else if(what==='checkpair'){const pair=arg.split('-').map(Number);openFinder(pair[0],'link',pair[1])}
   else if(what==='checkfan'){fanPick=0;openFinder(+arg,'fan')}
   else return false;
   return true
  }


  // Contributions from the family have no public URL. A source can be an index,
  // an original, or background to a place. Do not infer proof from a mention.
  const recordTypes=[...new Set(db.records.map(row=>row[2]))].sort((a,b)=>a.localeCompare(b,'en'));
  const registryIndex=db.records.map(([title,url,kind,note,ids,stories,code])=>
    norm([title,url?new URL(url).hostname:'',kind,note,code,...ids.flatMap(i=>[rm[i].n,rm[i].full,rm[i].search]),...stories.flatMap(i=>[S[i-1].title,storyPlaces(i)])].join(' ')));
  const registryOrder=db.records.map((_,i)=>i).sort((a,b)=>db.records[a][0].localeCompare(db.records[b][0],'en-GB',{numeric:true}));
  let refWho=0,refLimit=18,refTerm='',refType='',refOne=-1;
  const refFor=(id,caption='')=>str('refs:'+id,es(caption||'Sources · '+db.cited[id].length),'tm-text');
  function sharedSources(a,b){
   const common=db.cited[a].filter(i=>db.cited[b].includes(i));
   const paper=db.papers[a].filter(k=>db.papers[b].includes(k));
   const order=k=>db.quick?.[a]?.[0]===k||db.quick?.[b]?.[0]===k?0:db.portraits?.[a]?.includes(k)&&db.portraits?.[b]?.includes(k)?1:2;
   const images=paper.sort((a,b)=>order(a)-order(b)).slice(0,2);
   const records=common.slice().sort((a,b)=>Number(db.records[b][2]==='Records and archives')-Number(db.records[a][2]==='Records and archives')).slice(0,3);
   return images.length||records.length?'<div class="fp-stepfiles"><small>Filed with both names</small><div class="fp-flow">'+
    ls(images,k=>action('pic:'+k+'~'+entryPic(k).id,es(docTitle(k)),'tm-text'))+
    ls(records,i=>str('refone:'+(i+1),es(db.records[i][0]),'tm-text'))+'</div></div>':''
  }
  function paperRow(i){
   const docs=db.papers[i]||[];if(!docs.length)return '';
   return '<details class="fp-detail fp-docs"><summary>Family photographs and papers · '+docs.length+'</summary>'+
    '<p class="fp-sub">Filed with '+es(rm[i].n)+'. A paper might be about a place or a relative.</p><div class="fp-flow">'+
    ls(docs,k=>action('pic:'+k+'~'+entryPic(k).id,es(docTitle(k)),'tm-text'))+'</div></details>'
  }
  function registryShell(){
   const pick=as(0,'Everyone')+ls(byname,p=>as(p.id,menuName(p)+' · '+db.cited[p.id].length));
   return '<section class="fp-registry"><h3>Records and family recollections</h3><p>'+es(db.registryIntro)+'</p>'+
    '<div class="fp-ref-controls"><label>Search titles and notes<input id="family-rquery" type="search" autocomplete="off" placeholder="Name, street, year, archive, or reference"></label>'+
    '<label>Filed with<select id="family-rwho">'+pick+'</select></label><label>Type of source<select id="family-rtype">'+as('','All types')+ls(recordTypes,k=>as(k,k))+'</select></label>'+
    str('refclear','Clear filters','tm-text')+'</div><div id="family-files"></div><div id="family-rcount" role="status"></div><div id="family-ritems"></div>'+
    '<p class="fp-sub">'+es(db.registryNote)+'</p></section>'
  }
  function sourceItem(index){
   const [title,url,kind,note,ids,stories,code]=db.records[index];
   const site=url?new URL(url).hostname.replace(/^www\./,''):'';
   const origin=site+(url.startsWith('http://')?' · HTTP':'');
   return '<article class="fp-sourceitem"><div><span class="fp-sourcecat">'+es(kind)+(code?' · '+es(code):'')+'</span><h4>'+es(title)+'</h4>'+
    (url?'<div class="fp-links">'+linksHTML([[origin,url]])+'</div>':'')+'</div><div>'+
    (note?'<p>'+es(note)+'</p>':'')+
    (ids.length?'<div class="fp-refnames"><span>Filed with</span>'+ls(ids,id=>keyBtn(id,'','tm-text'))+'</div>':'')+
    (stories.length?'<div class="fp-refsbooks">'+ls(stories,n=>stbtn(n,n+' · '+S[n-1].title))+'</div>':'')+
    '<div class="fp-actions">'+action('note:ref'+(index+1),'Add a note','tm-text')+shareLink('source'+(index+1),'Copy reference link')+'</div></div></article>'
  }
  function applyRefs(){
   const words=norm(refTerm).split(' ').filter(Boolean),list=refOne>=0?[refOne]:registryOrder.filter(i=>
     (!refType||db.records[i][2]===refType)&&(!refWho||db.cited[refWho].includes(i))&&words.every(w=>registryIndex[i].includes(w)));
   const count=fst('rcount');
   count.innerHTML='<b>'+list.length+(list.length===1?' reference':' references')+'</b> '+
    (refOne>=0?str('refclear','See all sources','tm-text'):refWho?keyBtn(refWho,rm[refWho].n+' on the tree','tm-text')+shareLink('refs'+refWho,'Copy person’s sources'):' · '+new Set(list.map(i=>db.records[i][1]).filter(Boolean)).size+' web addresses');
   fst('files').innerHTML=refWho&&refOne===-1?paperRow(refWho):'';
   fst('ritems').innerHTML=(list.length?ls(list.slice(0,refLimit),sourceItem):'<p>No matching reference here. Try another surname, or clear a filter.</p>')+
    (list.length>refLimit?str('refmore','Show the next '+Math.min(list.length-refLimit,18)+' of '+(list.length-refLimit)+' remaining','fp-dark'):'')
  }
  function mountRefs(){
   const who=fst('rwho'),type=fst('rtype'),query=fst('rquery');
   who.value=refWho;type.value=refType;query.value=refTerm;
   const read=()=>{refOne=-1;refTerm=query.value;refType=type.value;refWho=+who.value;refLimit=18;applyRefs()};
   who.onchange=type.onchange=query.oninput=read;applyRefs()
  }
  function openSources(id=0,one=0){
   refWho=rm[id]?Number(id):0;refLimit=18;refOne=db.records[one-1]?Number(one)-1:-1;
   refType=refTerm='';openResearch('sources');
  }
  function sourceActions(what,arg){
   if(what==='refs')openSources(+arg);
   else if(what==='refone')openSources(0,+arg);
   else if(what==='refclear')openSources();
   else if(what==='refmore'){
    const i=refLimit;refLimit+=18;applyRefs();
    const el=fst('ritems').children[i];if(el){el.scrollIntoView({block:'start'});el.querySelector('a,button')?.focus({preventScroll:true})}
   }else return false;
   return true
  }


  function familyRail(i,route){
   const r=rm[i],box=getFt('rail'),path=pathOther&&route.length>1;
   const people=path?route:uniq([...r.pa,...r.mates,...r.ch,...related(r),...extraKin(i).map(t=>t[0])]);
   const head=path?'Connection':'Close family';
   box.innerHTML='<span>'+head+'</span><div>'+ls(people,(n,j)=>{
    const label=path?(j?linkKind(route[j-1],n):'Start'):linkKind(i,n);
    return str('member:'+n,'<small>'+es(label)+'</small>'+es(rm[n].n.length<rm[n].short.length?rm[n].n:rm[n].short),'fp-step',label+' · '+rm[n].n)
   })+'</div>'+(path?str('cleartrace','Clear','tm-text'):'');
   box.classList.toggle('fp-route',!!path);box.hidden=!people.length;
   box.querySelector('div').scrollLeft=0
  }

  const sizeWatch=typeof ResizeObserver==='function'?new ResizeObserver(resizeMap):null;
  sizeWatch?.observe(controls.map);sizeWatch?.observe(controls.tree);
  function hide(){if(document.hidden){stop();cone?.suspend()}}
  document.addEventListener('visibilitychange',hide);
  shell.addEventListener('click',operate);
  shell.addEventListener('keydown',press);
  shell.classList.add('k-mounted');
  showMode(!priv||!inside.mode||inside.mode==='overview');
  return {resumeAt,openFull,openCone,openQuestions,openFinder,openResearch,openLife,openSources,get shown(){return !!pane||shown},stop,destroy(){stop();cone?.destroy();drawNav?.disconnect();window.removeEventListener('beforeunload',qWarn);cancelAnimationFrame(win);sizeWatch?.disconnect();document.removeEventListener('visibilitychange',hide);shell.removeEventListener('click',operate);shell.removeEventListener('keydown',press)}}
 }

 let overview=null;
 if(priv&&inside.mode==='person'&&N[inside.key])setChoice('person',inside.key);
 else if(priv&&inside.mode==='story'){clearAll();filter(E.find(e=>e.s.includes(+inside.key))?.id||0)}
 else if(priv&&inside.mode==='stop'&&item(+inside.key)){clearAll();filter(+inside.key)}
 else filter()
 overview=combinedView();
 if(priv&&inside.mode==='play')run();
 return {openEntry,pause(){pause();overview?.stop()},close(){overview?.destroy();pause();resize?.disconnect();cancelAnimationFrame(small);document.removeEventListener('visibilitychange',vis);shell.removeEventListener('click',act);shell.removeEventListener('keydown',keysIn)}}
}
