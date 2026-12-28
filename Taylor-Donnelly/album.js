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
  const response=await fetch('./media/'+name,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache',redirect:'error'});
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
   video.src=u;note.textContent='2 minutes 33 seconds · Silent film';
   video.onerror=()=>{note.textContent='This browser can’t play the film. Try opening the invitation in Safari or Chrome.'};
   video.play().catch(()=>{if(video.isConnected)note.textContent='Press play to start the film. Silent · 2 min 33 sec'})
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
  const jump=/^\d{1,3}[A-Z]?$/.test(suffix)?suffix:'';
  if(!/^[A-Za-z0-9_-]{43}$/.test(code)){promptUser(code?'That code looks incomplete. Copy the whole link from your invitation.':'');return}
  if(!window.isSecureContext||!window.crypto?.subtle){promptUser('Please open the full link in a current browser using https.');return}
  opening=true;button.disabled=true;panel.hidden=true;
  status.textContent='Opening the family album…';
  try{
   const rawBytes=Uint8Array.from(atob(code.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
   session=await crypto.subtle.importKey('raw',rawBytes,'AES-GCM',false,['decrypt']);rawBytes.fill(0);
   vol=JSON.parse(plain.decode(await unseal('book.bin')));
   if(vol.formatVersion!==2)throw Error('Version');
  }catch(err){
    session=null;
    promptUser(err.name==='OperationError'?'The code didn’t open this album. Try the complete link again.':'The album couldn’t be opened. Check your internet connection and try again.');return
  }
  entry.value='';invitation=location.origin+location.pathname+'#'+code;
  history.replaceState(null,'',location.pathname+'#'+code+(jump?'/'+jump:''));document.title=vol.uiTitle;
  const assets=vol.assets;delete vol.assets;
  vol.web={film:movie,reply:vol.reply,share:async(suffix,el)=>{
    if(!/^\d{1,3}[A-Z]?$/.test(suffix))return;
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
 const norm=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’‘']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const ls=(a,fn)=>a.map(fn).join(''), pad=x=>String(x).padStart(2,'0'), as=(v,t)=>'<option value="'+es(v)+'">'+es(t)+'</option>';
 const action=(key,tx,cl='',title='')=>'<button type="button" data-do="'+es(key)+'" class="'+cl+'"'+(title?' aria-label="'+es(title)+'" title="'+es(title)+'"':'')+'>'+tx+'</button>';
 const jump=(key,tx)=>'<a href="#'+es(key)+'">'+es(tx)+'</a>';
 const opts=(name,text,options,cl='')=>'<label class="tm-field '+cl+'"><span>'+text+'</span><select id="tm-'+name+'">'+options+'</select></label>';
 const loc=k=>P[k].title, age=e=>e.d+(e.q?' (TBC)':''), sn=(n)=>'Story '+pad(n), docTitle=k=>priv?inside.titles[k].title:T[k];
 const nl=Object.keys(N).sort((a,b)=>N[a].localeCompare(N[b],'en-GB'));
 const towns=Object.keys(P).sort((a,b)=>loc(a).localeCompare(loc(b),'en-GB'));
 const by=(arr,fun)=>arr.map(fun).join(' · '), item=e=>E[e-1];
 const sv=Object.fromEntries(E.map(e=>[e.id,norm([e.id,e.d,e.h,e.b,loc(e.p),e.o&&loc(e.o),e.k,...e.w.map(i=>N[i]),...e.s].join(' '))]));
 const heading=priv?'Family map':db.ui[0];
 const label=priv?db.ui[1]:'Family album  ·  1826–2026';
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
 '<label class="tm-scale"><span class="tm-rs">Move through the years</span><input aria-label="Year" type="range" id="tm-year" min="1826" max="2026" step="1"></label>'+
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
 const sizes={gb:[-1.53,52.23,6.96,3.96,0.612],ldn:[-.177,51.497,.696,.308,.623],eu:[8.6,50.4,30,12.2,.643],world:[-51.7,17.2,161,112,.88],usa:[-113.5,37.4,25.5,11.4,.787]};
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
   if(e.id>=now.id)break;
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
  for(const [k,e] of [...locs.entries()].sort((a,b)=>Math.abs(a[1].id-now.id)-Math.abs(b[1].id-now.id))){
   const point=at(k);
   if(k===place||k===first||!inBox(point,10)||dist(point,target)<14||(fromOK&&dist(point,origin)<12))continue;
   if(drawn.some(z=>dist(z,point)<10))continue;
   const old=e.id<=now.id, colour=old?'#477973':'#7b938c';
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
  field.stamp.innerHTML='<b>'+es(now.y)+'</b><small>'+es({ldn:'London',gb:'Britain',eu:'Europe',world:'World',usa:'Western US'}[which])+'</small>'+(!inBox(target)?action('centre','Find '+es(loc(place))+' ›'):'');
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
  const same=active.filter(e=>e.p===k),e=same.find(x=>x.id>current.id)||same[0];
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
  field.stops.innerHTML=ls(active,(e,i)=>'<button type="button" class="tm-entry" data-do="to:'+i+'" style="--branch:'+C[e.g]+'"><b>'+e.y+'</b><span><strong>'+es(loc(e.p))+(e.q?' <small>TBC</small>':'')+'</strong><span>'+es(e.h)+'</span></span></button>');
 }
 function select(i,motion=true,scrolled=false){
  if(!active.length)return;
  pos=Math.min(active.length-1,Math.max(0,i));
  current=active[pos];atEnd=active.length>1&&pos===active.length-1;
  field.year.value=current.y;field.year.setAttribute('aria-valuetext',age(current));field.year.style.setProperty('--play',100*(current.y-+field.year.min)/Math.max(1,field.year.max-field.year.min)+'%');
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
  if(!field.dialog.open){
   backEl=document.activeElement;
   field.dialog.showModal()
  }
  if(!back)stack.push(ctx);
  field.bar.innerHTML=(stack.length>1?action('back','‹ Back','tm-back'):'')+'<h2 id="tm-title">'+es(title)+'</h2>'+action('close','×','tm-close','Back to the map');
  field.content.innerHTML=inset;
  field.dialog.scrollTop=0;
  qs('.tm-close').focus({preventScroll:true})
 }
 function dismiss(){
  stack.length=0;
  if(!priv&&field.dialog.open){if(get('movie'))get('movie').pause();field.dialog.close()}
  if(!priv){field.content.innerHTML='';if(backEl?.isConnected)backEl.focus({preventScroll:true})}
 }
 function feedList(txt=''){
  const pattern=norm(txt),show=S.filter(o=>!pattern||pattern.split(' ').every(v=>norm([pad(o.id),o.title,o.when,o.body.join(' '),o.caption].join(' ')).includes(v)));
  get('chapters').innerHTML=show.length?ls(show,z=>action('read:'+z.id,'<b>'+pad(z.id)+'</b><span><strong>'+es(z.title)+'</strong><small>'+es(z.when)+'</small></span>','tm-ridx')):'<p>No matching stories.</p>'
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
    const terms=norm([sign,sign.replace(/ /g,''),docTitle(key),s.title,s.when,s.caption,...s.body].join(' '));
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
  const hit=/^(\d{1,3})([A-Z])?$/.exec(request);
  if(!hit||!S[Number(hit[1])-1])return;
  const item=S[Number(hit[1])-1],key=hit[2]&&item.pics[hit[2].charCodeAt(0)-65];
  if(key)book('pic',key+'~'+item.id);else book('read',''+item.id)
 }
 function book(doit,arg,back=false){
  const ctx=[doit,arg];let s;
  if(doit==='film'&&db.web){
   modal('The family map','<div class="k-movie"><video playsinline controls aria-label="The family map" id="tm-movie"></video><p id="tm-loading" role="status">Opening the film…</p></div>',ctx,back);
   db.web.film(get('movie'),get('loading'))
  }else if(doit==='index'){
   modal('Stories and photographs',db.ui[4]+action('read:1','The original tree')+action('gallery','All pictures')+action('idpics','Who’s in these pictures?')+action('credits','Sources')+'</div><label class="tm-seek">Find a story<input type="search" id="tm-seek" placeholder="Name, place, story number, or any words"></label><div id="tm-chapters"></div></div>',ctx,back);
   get('seek').value=stateBook;get('seek').oninput=e=>{stateBook=e.target.value;feedList(stateBook)};feedList(stateBook)
  }else if(doit==='credits'){
   modal('Photographs and sources','<div class="tm-ch">'+ls(db.credit,([n,t])=>'<h3>'+es(n)+'</h3><p>'+es(t)+'</p>')+'</div>',ctx,back)
  }else if(doit==='gallery'){
   const all=galleryData();
   modal('All '+all.length+' pictures','<div class="tm-ch"><div class="tm-wrap">'+action('idpics','Photographs to identify')+action('index','All stories')+'</div><label class="tm-seek">Find a picture or a story<input id="tm-look" type="search" placeholder="Name, place, date, or picture number"></label><div id="tm-gallery"></div></div>',ctx,back);
   get('look').value=shelfWord;get('look').oninput=e=>{shelfWord=e.target.value;shelfAt=0;fillShelf(all)};fillShelf(all)
  }else if(doit==='idpics'){
   modal('Photographs to identify','<div class="tm-ch"><p>If you recognise someone, count from the left as you look at the picture. A date, a place, or a memory of who took the photograph would also help.</p><div class="tm-wrap">'+action('gallery','All '+galleryData().length+' pictures','tm-deep')+action('index','All stories')+'</div><div class="tm-shelf">'+ls(Object.entries(db.help),([k,[n,a,t,p]])=>'<div>'+picture(k)+'<strong>'+pad(n)+' '+es(a)+' · '+es(t)+'</strong><p>'+es(p)+'</p>'+action('note:'+n+'-'+a,'Add a name or a note','tm-text')+'</div>')+'</div></div>',ctx,back)
  }else if(doit==='read'){
   const n=Number(arg);s=S[n-1];
   if(!s)return;
   const associated=E.filter(e=>e.s.includes(n));
   const picks=ls(s.pics,(k,i)=>'<figure>'+picture(k)+'<figcaption>'+(s.pics.length>1?String.fromCharCode(65+i)+' · ':'')+es(docTitle(k))+'</figcaption></figure>');
   modal(sn(n),'<article class="tm-ch"><div class="tm-label">'+es(s.when)+'</div><h2>'+es(s.title)+'</h2><div class="tm-shelf'+(s.pics.length===1?' tm-one':'')+'">'+picks+'</div><p class="tm-caption">'+es(s.caption)+'</p>'+
    ls(s.body,p=>'<p class="tm-sbody">'+es(p)+'</p>')+(n===80?db.ui[5]+ls(db.tale,x=>'<p class="tm-sbody">'+es(x)+'</p>')+'</details>':'')+
    '<div class="tm-wrap">'+action('note:'+n,'Add a memory or a correction','tm-deep')+shareLink(''+n,'Copy story link')+ls(associated,e=>action('located:'+e.id,es(loc(e.p)+' · '+e.y)+' on the map'))+'</div>'+
    '<div class="tm-wrap tm-ends">'+(n>1?action('turn:'+(n-1),'‹ '+sn(n-1)):'')+action('index','All stories')+(n<S.length?action('turn:'+(n+1),sn(n+1)+' ›'):'')+'</div></article>',ctx,back)
  }else if(doit==='pic'){
   const [k,num]=arg.split('~'),a=stack[stack.length-(back?2:1)];
   s=S[(Number(num)||(a?.[0]==='read'?Number(a[1]):a?.[0]==='idpics'?db.help[k]?.[0]:current?.s.find(id=>S[id-1].pics.includes(k))))-1]||entryPic(k);
   const n=s.id,i=s.pics.indexOf(k),lettr=s.pics.length>1?String.fromCharCode(65+i):'';
   const q=db.help[k];
   modal(sn(n)+(lettr?' · Picture '+lettr:''),'<div class="tm-ch tm-photo"><button type="button" class="tm-blow" data-do="bigger" aria-label="Enlarge or reduce picture"><img data-photo="'+images[k]+'" alt="'+es(docTitle(k))+'"></button><div class="tm-wrap">'+(i? action('other:'+s.pics[i-1]+'~'+n,'‹ Previous'):'')+action('bigger','Change size')+(i<s.pics.length-1?action('other:'+s.pics[i+1]+'~'+n,'Next ›'):'')+'</div><h3>'+es(docTitle(k))+'</h3><p>'+es(q&&q[0]===n?q[3]:s.caption)+'</p><div class="tm-wrap">'+action('note:'+n+'-'+lettr,'Add a name or a memory','tm-deep')+action('read:'+n,'Read '+sn(n).toLowerCase())+shareLink(''+n+(lettr||'A'),'Copy picture link')+'</div></div>',ctx,back)
  }else if(doit==='note'){
   const [num,letter='']=String(arg||'general').split('-');
   const s=S[Number(num)-1];
   const prefix=s?db.ui[6]+sn(s.id)+(letter?', picture '+letter:'')+' · '+s.title:db.ui[7];
   modal(db.ui[8],'<div class="tm-ch"><h3>'+es(prefix)+db.ui[9]+
   '<label class="tm-seek">Your note<textarea rows="5" id="tm-note" placeholder="I remember …"></textarea></label><label class="tm-seek">Your name, if you’d like to add it<input id="tm-sender" type="text"></label>'+
   db.ui[10]+
   db.ui[11]+action('copy','Copy note','tm-deep')+action('text','Save as text')+'<a class="tm-wa" href="https://wa.me/" id="tm-wa" rel="noreferrer noopener" target="_blank">Open WhatsApp ↗</a></div>'+
   '<p class="tm-quiet" id="tm-say" role="status">Nothing is sent automatically. A draft stays here until you close this file.</p><textarea class="tm-selectable" id="tm-fallback" readonly hidden aria-label="Note to copy"></textarea></div>',ctx,back);
   const memo=draft[num+'-'+letter]||(draft[num+'-'+letter]={body:'',only:false});
   get('note').value=memo.body;get('sender').value=signature;get('only').checked=memo.only;
   const fill=()=>{
    memo.body=get('note').value;memo.only=get('only').checked;signature=get('sender').value;
    message=[prefix,memo.body.trim(),signature.trim(),memo.only?'Please keep this between us.':''].filter(Boolean).join('\n\n');
    get('wa').href='https://wa.me/?text='+encodeURIComponent(prefix.split(' · ').slice(0,2).join(' · ')+'\n');
    if(db.web&&db.web.reply){
     if(!get('email')){
      const button=document.createElement('a');button.id='tm-email';button.className='tm-wa';button.textContent=db.ui[12];get('wa').after(button);
     }
     get('email').href='mailto:'+db.web.reply+'?subject='+encodeURIComponent(prefix)+'&body='+encodeURIComponent(message);
     qs('.tm-quiet').textContent=db.ui[13];
    }
    get('fallback').value=message;get('fallback').hidden=true;
    get('say').textContent=message.length>1200?'For a longer message, use Copy note or Save as text.':'Nothing is sent automatically. A draft stays here until you close this file.'
   };
   for(let q of ['note','sender','only'])get(q).oninput=fill;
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
  if(k==='view'){view=arg;userBox=null;draw()}
  else if(k==='centre'){view='auto';userBox=null;draw()}
  else if(k==='in'||k==='out')bounds(k==='in'?.64:1.56);
  else if(k==='spot')focusSpot(arg);
  else if(k==='prev'||k==='next'||k==='to'){userBox=null;select(k==='to'?+arg:pos+(k==='prev'?-1:1),true,k==='to')}
  else if(k==='town'||k==='person'){setChoice(k,arg,false)}
  else if(k==='clear'){clearAll();filter()}
  else if(k==='located'){dismiss();overview.resumeAt(+arg)}
  else if(priv){if(k==='pic')inside.picture(arg,el)}
  else if(k==='close')dismiss();
  else if(k==='back'){stack.pop();const z=stack[stack.length-1];if(z)book(z[0],z[1],true);else dismiss()}
  else if(k==='shelfp'){shelfAt+=Number(arg)*18;fillShelf(galleryData());field.dialog.scrollTop=0;qs('.tm-close').focus({preventScroll:true})}
  else if(k==='share'&&db.web?.share){db.web.share(arg,el)}
  else if(k==='bigger')qs('.tm-blow').classList.toggle('tm-max');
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
  const otherGuide=priv?'':str('album','Stories')+str('pictures','Photos')+(db.web?str('film','Film','k-film','Watch the family film · 2 min 33 sec'):'')+str('feedback',db.ui[17],'k-contact',db.ui[18]);
  const tabbar='<nav class="k-switch" aria-label="Family album">'+str('main','Map &amp; tree')+str('tour','Tour')+otherGuide+'</nav>';
  const led=(txt,id,opts,descr)=>'<label class="k-dropdown"><span>'+txt+'</span><select id="ka-'+id+'" aria-label="'+descr+'">'+opts+'</select></label>';
  const detail='<div id="ka-detail"></div>';
  const mapzone='<section class="k-side"><div class="k-controls">'+led('Place','pin',ls(towns,k=>as(k,loc(k)+(byTown[k].length>1?' · '+byTown[k].length:''))),'Choose a place')+
    '<div class="k-mapviews">'+ls(Object.entries({all:'All',gb:'Britain',ldn:'London',world:'World'}),([k,v])=>str('map:'+k,v,'','Map · '+guide[k]))+'</div></div>'+
    '<div class="k-map" id="ka-map"><div id="ka-plot"></div><div class="k-toolbar">'+str('zoom:in','+','','Zoom map in')+str('zoom:out','−','','Zoom map out')+str('map:all','⌂','','Fit all places')+'</div></div></section>';
  const treezone='<section class="k-side k-names"><div class="k-controls">'+led('Person','name',as('','Family at this place')+ls(byname,n=>as(n.id,n.n+(byPerson(n.id).length?' · '+byPerson(n.id).length:''))),'Choose someone in the tree')+
    '<div class="k-mapviews">'+str('wide','Whole tree','','See the whole family tree')+'</div></div>'+
    '<div class="k-tree" id="ka-tree" tabindex="0" role="region" aria-label="Family tree. Select a person to see their places."><div id="ka-graph"></div></div></section>';
  const timeline='<div class="k-dates"><div class="k-period"><button type="button" data-kin="tick" id="ka-play" title="Play through the years" aria-label="Play through the years">▶</button><span id="ka-when"></span></div>'+
    '<div class="k-axis" id="ka-axis"><div id="ka-bands"></div><input type="range" id="ka-range" min="1826" max="2026" step="1" aria-label="Move to the nearest family event"><div class="k-years">'+ls(Array.from({length:9},(_,v)=>v?1825+25*v:1826),(y,i)=>'<span style="left:'+((y-1826)/2)+'%">'+(i===8?'2026':y)+'</span>')+'</div></div>'+
    '<div class="k-arrows">'+str('event:prev','‹','','Previous event by date')+str('event:next','›','','Next event by date')+'</div></div>';
  const content='<div class="k-view">'+timeline+'<div class="k-atlas">'+mapzone+treezone+'</div><div id="ka-tabs"></div>'+detail+'<div class="k-key"><span><b></b>Selected</span><span><b></b>Also linked</span><span><b></b>Other places</span><span class="k-lkey">Dotted line or TBC · family link or detail to check</span></div>'+
    '<div class="k-family-help"><p>Choose a dot for everyone connected with the place. Choose a name to see that person’s places. The dates beside each highlighted name belong to these entries. You can move through the years above.</p><p>When the dots would overlap, a fine line points to the place. The map marks a town, district, or wider area. A letter, photograph, or family recollection can connect someone to a place they never visited.</p></div></div>';
  const nav=qs('.tm-top');nav.insertAdjacentHTML('beforeend',tabbar);
  nav.insertAdjacentHTML('afterend',content);
  const controls={map:pf('map'),plot:pf('plot'),tree:pf('tree'),graph:pf('graph'),dates:pf('bands'),slider:pf('range'),axis:pf('axis'),pin:pf('pin'),name:pf('name'),when:pf('when'),detail:pf('detail'),list:pf('tabs'),play:pf('play')};
  const emit=txt=>{field.reader.textContent=txt};
  function stop(){clearTimeout(runTimer);runTimer=null;playing=false;controls.play.textContent='▶';controls.play.setAttribute('aria-label','Play through the years');controls.play.title='Play through the years'}
  function showMode(flag,resetTour=false){
   stop();pause();shown=flag;shell.classList.toggle('k-overview',flag);
   for(let n of ['tour','main'])qs('[data-kin="'+n+'"]').setAttribute('aria-pressed',String(flag===(n==='main')));
   if(flag){render();resizeMap()}
   else if(resetTour){clearAll('tour');filter();requestAnimationFrame(()=>draw())}
   else requestAnimationFrame(()=>draw())
  }
  function idset(list){return new Set(list.flatMap(e=>e.w))}
  function showPlace(k,id=null,fit=true){
   stop();pick=0;scope='place';bag=byTown[k]||[];
   if(!bag.length)return;
   sel=bag.find(e=>e.id===id)||bag[0];centreTree=true;
   if(fit&&(!inScope(sel.p)||freeFrame)){freeFrame=null;zone='all'}
   render()
  }
  function showPerson(n){
   stop();pick=+n;scope='person';bag=byPerson(pick);
   if(bag.length&&!bag.includes(sel))sel=bag.reduce((p,b)=>Math.abs(b.y-sel.y)<Math.abs(p.y-sel.y)?b:p);
   centreTree=true;freeFrame=null;zone='all';render()
  }
  function onEvent(id,auto=false){
   if(!auto)stop();
   let e=item(+id);if(!e)return;
   if(!bag.includes(e)||auto){pick=0;bag=byTown[e.p];scope='place'}
   sel=e;centreTree=true;if(!inScope(e.p)||freeFrame){zone='all';freeFrame=null}render()
  }
  function gotoYear(value){
   stop();const y=+value;
   const near=E.filter(e=>e.y===y);let z=near.find(e=>bag.includes(e))||near[0]||E.find(e=>y>=e.span[0]&&y<=e.span[1]);
   if(!z)z=E.reduce((x,e)=>Math.abs(e.y-y)<Math.abs(x.y-y)?e:x);
   if(pick&&!bag.includes(z))pick=0;
   onEvent(z.id)
  }
  function start(){
   if(playing){stop();return}
   pause();if(!bag.length||sel.id===E.length)onEvent(1,true);
   playing=true;controls.play.textContent='Ⅱ';controls.play.title='Pause';controls.play.setAttribute('aria-label','Pause');
   const next=()=>{if(!shell.isConnected||document.hidden||!shown||sel.id===E.length){stop();return}
    onEvent(sel.id+1,true);if(sel.id===E.length)stop();else runTimer=setTimeout(next,4700)};
   runTimer=setTimeout(next,2200)
  }
  function drawDates(){
   const s=controls.slider,now=bag.length&&sel;
   const posx=v=>clip((v-1826)/2,0,100);
   const lines=E.map(e=>'<i style="left:'+posx(e.y)+'%" title="'+es(loc(e.p)+' · '+age(e))+'"></i>').join('');
   controls.dates.innerHTML=lines+ls(bag,e=>'<b class="'+(e===now?'k-on':'')+'" style="left:'+posx(e.span[0])+'%;width:calc('+Math.max(0,posx(e.span[1])-posx(e.span[0]))+'% + 5px)"></b>');
   s.value=sel.y;s.setAttribute('aria-valuetext',now?age(sel)+' · '+loc(sel.p):'No dated place');
   s.style.setProperty('--pc',posx(sel.y)+'%');
   controls.when.textContent=now?(sel.span[1]===sel.span[0]?sel.y:(sel.approx?'c. ':'')+sel.span.join('–')):'—';
   controls.when.classList.toggle('long',!!now&&sel.span[1]!==sel.span[0]);
   qs('[data-kin="event:prev"]').disabled=!!now&&sel.id===1;
   qs('[data-kin="event:next"]').disabled=!!now&&sel.id===E.length
  }
  const marea=k=>P[k].zone;
  function inScope(k){return zone==='all'||zone==='world'||(zone==='eu'&&marea(k)!=='world')||zone===marea(k)||(zone==='gb'&&marea(k)==='ldn')}
  const frameFit={
   gb:[-1.77,52.39,6.05,3.75,.627],ldn:[-.213,51.484,.651,.318,.635],
   world:[-51.5,13.3,153,103,.884],eu:[9.65,50.12,27.2,13.6,.64]};
  function paintMap(){
   let W=controls.map.clientWidth||620,H=controls.map.clientHeight||360;
   const all=zone==='all',little=W<475;
   const cut=Math.round(W*(little?.54:.54)),h1=Math.round(H*(little?.57:.601));
   const panes=all?[
    [0,0,cut,H,'gb',stops.filter(k=>marea(k)==='gb')],
    [cut+2,0,W-cut-2,h1,'ldn',stops.filter(k=>marea(k)==='ldn')],
    [cut+2,h1+2,W-cut-2,H-h1-2,'world',stops.filter(k=>!['gb','ldn'].includes(marea(k)))]
   ]:[[0,0,W,H,zone,stops.filter(inScope)]];
   const selected=bag.length?sel.p:null;const lit=new Set(bag.map(e=>e.p));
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
    const pos=keys.map((k,i)=>{const [x,y]=f.point(P[k].xy);return {k,x,y,sx:x,sy:y,i}}).filter(p=>p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h);
    const middleY=h*.5;
    const margin=hit+1;
    const adjust=o=>{
     o.x=clip(o.x,margin,w-margin);o.y=clip(o.y,margin,h-margin);
     if(o.x<65&&o.y<22)o.y=22;
     if(!all&&o.x>w-46&&o.y>h-122)o.x=w-47
    };
    const pitch=Math.min(hit*2+.7,Math.sqrt(w*h/(pos.length||1))*.86);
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
      a.x+=dx*amount;a.y+=dy*amount;b.x-=dx*amount;b.y-=dy*amount;adjust(a);adjust(b);moves++
     }
     if(!moves&&pass>55)break
    }
    let paths='',dots='',tags='',legend='';
    let avoid=[[0,0,(m==='world'?89:65),22]];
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
     let col=here?'#a64222':rel?'#c48a33':'#21645a',size=here?r+2:rel?r+1:r;
     const pending=byTown[k].every(e=>e.q);
     const label=loc(k)+' · '+count+' '+(count===1?'entry':'entries');
     let symbol=P[k].area?dot(x,y,size+5,col,'opacity=".15"'):'';
     if(here)symbol+=dot(x,y,size+3,'none','stroke="'+col+'" stroke-width="1.6"');
     symbol+=dot(x,y,size,col,'stroke="#fffdf5" stroke-width="1.4"');
     if(pending)symbol+=dot(x,y,Math.max(1.4,size*.43),'#fffdf5');
     const body='<g class="k-dot" tabindex="0" data-kin="place:'+es(k)+'" role="button" aria-pressed="'+here+'" aria-label="'+es(label)+'"><title>'+es(label)+'</title>'+dot(x,y,Math.max(hit,size+2),'transparent')+symbol+'</g>';
     dots=body+dots;
     if(!here&&labelled>=(all?(little?m==='gb'?3:0:m==='gb'?7:3):little?5:13))continue;
     let txt=loc(k);let fs=little?10.5:11.5;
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
  const adj=id=>[...rm[id].pa,...rm[id].mates,...rm[id].ch];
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
    for(let p of best)for(let n of rm[p].ch)add(n);
    for(let p of best)for(let parent of rm[p].pa)for(let sib of rm[parent].ch)add(sib);
    if(keep.size<=4)for(let n of rnd)for(let i of rm[n].pa.flatMap(g=>rm[g].pa))add(i)
   }
   return keep
  }
  function paintTree(){
   const primary=new Set(bag.length?sel.w:[]);if(pick)primary.add(pick);
   const linked=idset(bag);
   const keep=collect(primary,linked);
   const graph=controls.graph,holder=controls.tree,w=holder.clientWidth||550,h=holder.clientHeight||345;
   const gens=per([...keep].map(i=>rm[i].l));
   const lev=gens.map(g=>[...keep].filter(i=>rm[i].l===g).sort((i,j)=>rm[i].x-rm[j].x));
   const nmax=Math.max(...lev.map(v=>v.length)),mbl=h<260||w<420;
   const dx=mbl?6:11,gap=wide?14:dx,edge=mbl?6:13;
   const nodeW=wide?123:clip(Math.floor((w-2*edge+gap)/nmax)-gap,mbl?78:91,mbl?120:151);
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
    const {x,y}=points[i],year=rows.length?per(rows.map(e=>e.y)):[];
    const fmt=d=>d.span[1]===d.span[0]?d.y:d.span[0]+'–'+String(d.span[1]).slice(-2);
    let when=n.b||'';
    if(rows.length){
     const first=rows[0].span[0],last=rows.at(-1).span[1];
     when=rows.length===1?String(fmt(rows[0])):year.length===1?String(year[0]):year.length===2?year.join(' · '):year[0]+' … '+year.at(-1);
     if(rows.includes(sel)&&rows.length>2)when=fmt(sel)+' · '+(rows.length-1)+' more';
     if(pick===i&&!rows.includes(sel))when=''
    }
    const cond=on&&bag.length&&n.id!==pick&&sel.q;
    const nText=n.n.split(' ');
    const f=nText[0],sur=nText.length>1?nText.at(-1):'';
    const tx=nText.length>2&&nodeW>=130&&n.n.length<24?nText.slice(0,-1).join(' '):f;
    const short=nodeW<94&&tx.length>10?tx.slice(0,9)+'…':tx;
    const mark=on&&sel.q&&rows.includes(sel)?' ?':'';
    const stamp=when?'<small>'+es(when)+mark+'</small>':'';
    const tip=n.n+(rows.length?' · '+rows.map(e=>age(e)+' · '+loc(e.p)).join(' / '):n.b?' · '+n.b:'')+(n.q?' · Parent link TBC':'');
    return '<button type="button" data-kin="who:'+i+'" data-id="'+i+'" title="'+es(tip)+'" aria-label="'+es(tip)+'" aria-pressed="'+(pick===i)+'" class="k-node '+(on?'k-hit':also?'k-related':'')+(nodeW<102?' k-tight':'')+'" style="left:'+trim(x-nodeW/2)+'px;top:'+trim(y)+'px;width:'+nodeW+'px;height:'+nh+'px">'+
      '<span>'+es(short)+'</span>'+(sur?'<span>'+es(sur)+'</span>':'')+stamp+'</button>'
   });
   graph.style.width=ww+'px';graph.style.height=hh+'px';
   graph.innerHTML='<svg aria-hidden="true" viewBox="0 0 '+ww+' '+hh+'" width="'+ww+'" height="'+hh+'">'+pipes+'</svg>'+nodes;
   if(centreTree){
    const pt=points[pick||sel.w[0]];
    holder.scrollLeft=Math.max(0,pt.x-w/2);holder.scrollTop=Math.max(0,pt.y+nh/2-h/2)
   }
   const toggle=qs('[data-kin="wide"]');toggle.textContent=wide?'Close tree':'Whole tree';
   toggle.setAttribute('aria-label',wide?'Return to close family':'See the whole family tree');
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
     '<div class="k-chips">'+ls(bag,e=>'<button type="button" data-kin="at:'+e.id+'" aria-label="'+es(age(e)+' · '+loc(e.p)+' · '+e.h)+'" title="'+es(e.h)+'" aria-current="'+(sel.id===e.id)+'"><b>'+es(e.d.length<14?e.d:e.y)+(e.q?' ?':'')+'</b><span>'+es(pick?loc(e.p):e.k)+'</span></button>')+'</div>'+
     (n>1?'<div class="k-step">'+str('cross:back','‹','','Previous related entry')+str('cross:next','›','','Next related entry')+'</div>':'')+'</div>'
   }
   controls.list.innerHTML=displayGroup();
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
     '<div class="k-links">'+literal+via+add+'</div></div></article>'+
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
   if(!shown)return;
   controls.pin.value=bag.length?sel.p:'';controls.name.value=pick?String(pick):'';
   drawDates();paintMap();paintTree();drawInfo()
  }
  function resizeMap(){cancelAnimationFrame(win);win=requestAnimationFrame(()=>{if(shown&&shell.isConnected){paintMap();paintTree()}})}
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
   if(what==='map'){zone=arg;freeFrame=null;paintMap()}
   if(what==='main')showMode(true);
   if(what==='tour'){if(!shown&&timer){pause();return}showMode(false,true);run()}
   if(what==='home'){centreTree=true;paintTree()}
   if(what==='wide'){wide=!wide;centreTree=true;paintTree()}
   if(what==='zoom')zoom(arg==='in'?.56:1.85);
   if(what==='tick')start();
   if(what==='event')onEvent(clip(sel.id+(arg==='prev'?-1:1),1,E.length));
   if(what==='who'){showPerson(arg);if(el.closest('.k-profile,.k-members'))nav.scrollIntoView({block:'start'})}
   if(what==='at')onEvent(arg);
   if(what==='place'){showPlace(arg,null,!!el.closest('.k-members'));if(el.closest('.k-members'))nav.scrollIntoView({block:'start'})}
   if(what==='cross')onEvent(bag[(bag.indexOf(sel)+(arg==='back'?-1:1)+bag.length)%bag.length].id);
   if(what==='reset')resumeAt(db.start);
   if(what==='album'||what==='pictures'||what==='feedback'||what==='correct'){
    pause();book(what==='album'?'index':what==='pictures'?'idpics':'note',arg||'general')
   }
   if(what==='film'&&db.web){pause();book('film','')}
  }
  function press(ev){
   if(!shown||ev.target.closest('input,textarea,select,dialog,a,button'))return;
   const key=ev.key;
   if((key==='Enter'||key===' ')&&leaf(ev)){ev.preventDefault();operate(ev);return}
   if(key==='ArrowLeft'||key==='ArrowRight'){ev.preventDefault();onEvent(clip(sel.id+(key==='ArrowLeft'?-1:1),1,E.length))}
  }
  controls.slider.oninput=ev=>gotoYear(ev.target.value);
  controls.pin.onchange=ev=>showPlace(ev.target.value);
  controls.name.onchange=ev=>ev.target.value?showPerson(ev.target.value):showPlace(sel.p,sel.id);
  const sizeWatch=typeof ResizeObserver==='function'?new ResizeObserver(resizeMap):null;
  sizeWatch?.observe(controls.map);sizeWatch?.observe(controls.tree);
  function hide(){if(document.hidden)stop()}
  document.addEventListener('visibilitychange',hide);
  shell.addEventListener('click',operate);
  shell.addEventListener('keydown',press);
  shell.classList.add('k-mounted');
  showMode(!priv||!inside.mode||inside.mode==='overview');
  return {resumeAt,get shown(){return shown},stop,destroy(){stop();cancelAnimationFrame(win);sizeWatch?.disconnect();document.removeEventListener('visibilitychange',hide);shell.removeEventListener('click',operate);shell.removeEventListener('keydown',press)}}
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
