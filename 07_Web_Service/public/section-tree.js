// Section tree (owner, 11 December 2026; a preview he turns on with View → Section Tree): the main tabs and the Config
// Data sheets as a tree in a left column, instead of the tab rows. A button folds the tree to a narrow strip. In the
// Admin app the Business group (Prospects, Customers, Create Demo) comes first. The tabs stay in the page, hidden: the
// tree clicks them, and it follows them when another part of the app changes tab, so every page works as before.
(()=>{
 const $=id=>document.getElementById(id);
 const KEY='isaf_section_tree',FOLD='isaf_section_tree_folded';
 const get=k=>{try{return localStorage.getItem(k);}catch{return null;}},put=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
 const admin=()=>{try{return typeof isAdminEdition!=='undefined'?!!isAdminEdition:document.body.dataset.edition==='full';}catch{return false;}};
 const GROUPS={
  business:['Business',[['prospects','Prospects'],['customers','Customers'],['create-demo','Create Demo']]],
  program:['Program',[['intake','Program Intake'],['config','Config Data'],['import','Import'],['pns','Document PNs'],['build','Build']]],
  documents:['Documents',[['documents','Program Documents'],['roadmap','Roadmap']]],
  settings:['Settings',[['administration','Administration']]],
 };
 // Line icons drawn for ActaCert (24×24, stroke currentColor; owner approved the look, 11 December 2026).
 const ICON={
  prospects:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
  customers:'<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-5h6v5"/><path d="M9 10h.01M15 10h.01"/>',
  'create-demo':'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M10 8l5 2-5 2z"/><path d="M8 20h8M12 16v4"/>',
  intake:'<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 10h6M9 14h6M9 18h3"/>',
  config:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  import:'<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
  pns:'<path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18"/>',
  build:'<path d="M8 5v14l11-7z"/>',
  documents:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  roadmap:'<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  administration:'<circle cx="12" cy="12" r="3"/><path d="M10.3 3h3.4l.5 2.4 1.8.8 2.1-1.4 2.4 2.4-1.4 2.1.8 1.8 2.4.5v3.4l-2.4.5-.8 1.8 1.4 2.1-2.4 2.4-2.1-1.4-1.8.8-.5 2.4h-3.4l-.5-2.4-1.8-.8-2.1 1.4-2.4-2.4 1.4-2.1-.8-1.8L3 13.7v-3.4l2.4-.5.8-1.8-1.4-2.1 2.4-2.4 2.1 1.4 1.8-.8z"/>',
 };
 const icon=id=>`<svg class="st-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[id]||''}</svg>`;
 let nav=null,configOpen=true,filter='';
 const shown=id=>{const t=$('tab-'+id);return !!t&&!t.classList.contains('hidden')&&getComputedStyle(t).display!=='none';};
 const activeMain=()=>document.querySelector('.main-tab.active')?.id?.replace(/^tab-/,'')||'';
 const sheets=()=>[...document.querySelectorAll('#configTabBar > button')].map(b=>({b,label:(b.dataset.label||b.textContent).trim(),active:b.classList.contains('active')}));
 function build(){
  if(!nav){
   nav=document.createElement('nav');nav.id='sectionTree';nav.setAttribute('aria-label','Sections');
   document.body.appendChild(nav);
  }
  const folded=get(FOLD)==='1';
  document.body.classList.toggle('section-tree-folded',folded);
  const main=activeMain(),order=admin()?['business','program','documents','settings']:['program','documents','settings','business'];
  const q=filter.trim().toLowerCase(),hit=t=>!q||t.toLowerCase().includes(q);
  let html=`<div class="st-head"><button type="button" class="st-fold" title="${folded?'Show the section tree':'Fold the section tree'}" aria-label="${folded?'Show the section tree':'Fold the section tree'}" aria-expanded="${!folded}">${folded?'»':'«'}</button>${folded?'':`<input class="st-find" type="search" placeholder="Find a section…" aria-label="Find a section" value="${filter.replace(/"/g,'&quot;')}">`}</div>`;
  if(folded){
   // Folded: every section as an icon, grouped as in the tree; hover shows the name.
   const parts=order.map(g=>GROUPS[g][1].filter(([id])=>shown(id)).map(([id,label])=>`<button type="button" class="st-rail-item${main===id?' active':''}" data-tab="${id}" title="${label}" aria-label="${label}">${icon(id)}</button>`).join('')).filter(Boolean);
   html+=`<div class="st-rail">${parts.join('<hr>')}</div>`;
  }else{
   for(const g of order){
    const [title,items]=GROUPS[g];
    const rows=[];
    for(const [id,label] of items){
     if(!shown(id))continue;
     if(id==='config'){
      const subs=sheets().filter(s=>hit(s.label)||hit(label));
      if(!hit(label)&&!subs.length)continue;
      const open=configOpen||!!q;
      rows.push(`<button type="button" class="st-item st-parent${main==='config'?' active':''}${open?' open':''}" data-tab="config" aria-expanded="${open}">${icon(id)}<span>${label}</span><span class="st-chev" aria-hidden="true"></span></button>`);
      if(open&&subs.length)rows.push(`<div class="st-children">${subs.map(s=>`<button type="button" class="st-item st-sub${main==='config'&&s.active?' active':''}" data-sheet="${s.label.replace(/"/g,'&quot;')}">${s.label}</button>`).join('')}</div>`);
     }else if(hit(label))rows.push(`<button type="button" class="st-item${main===id?' active':''}" data-tab="${id}">${icon(id)}<span>${label}</span></button>`);
    }
    if(rows.length)html+=`<div class="st-group"><div class="st-title">${title}</div>${rows.join('')}</div>`;
   }
  }
  nav.innerHTML=html;
  nav.querySelector('.st-fold').onclick=()=>{put(FOLD,folded?'0':'1');build();};
  const find=nav.querySelector('.st-find');
  if(find){find.oninput=()=>{filter=find.value;const pos=find.selectionStart;build();const f=nav.querySelector('.st-find');f.focus();f.setSelectionRange(pos,pos);};}
  nav.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
   const id=b.dataset.tab;
   if(id==='config'&&activeMain()==='config'&&!b.classList.contains('st-rail-item')){configOpen=!configOpen;build();return;}
   if(id==='config')configOpen=true;
   $('tab-'+id)?.click();window.scrollTo(0,0); // the tab's own click, so it does what the tab does (Config Data draws its sheets)
  });
  nav.querySelectorAll('[data-sheet]').forEach(b=>b.onclick=()=>{
   if(activeMain()!=='config')$('tab-config')?.click();
   const target=sheets().find(s=>s.label===b.dataset.sheet);target?.b.click();window.scrollTo(0,0);
  });
  place();
 }
 // The column starts under the menu bar and stays on screen when the page scrolls.
 function place(){if(!nav)return;const bar=$('topBar');const top=bar?Math.max(0,bar.getBoundingClientRect().bottom):0;nav.style.top=top+'px';
  // The app's text-size setting zooms the page, which scales a fixed position too: correct for it.
  const got=nav.getBoundingClientRect().top;if(top>0&&got>0&&Math.abs(got-top)>0.5)nav.style.top=(top*top/got)+'px';}
 let pending=false;const soon=()=>{if(pending||!document.body.classList.contains('section-tree'))return;pending=true;requestAnimationFrame(()=>{pending=false;build();});};
 const observer=new MutationObserver(soon);
 function enable(on){
  document.body.classList.toggle('section-tree',on);
  const item=$('topViewTree');if(item)item.setAttribute('aria-checked',String(on));
  put(KEY,on?'1':'0');
  if(on){
   build();
   const bar=document.querySelector('.main-tab-bar .tab-group'),cfg=$('configTabBar');
   if(bar)observer.observe(bar,{subtree:true,attributes:true,attributeFilter:['class']});
   if(cfg)observer.observe(cfg,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
  }else{observer.disconnect();nav?.remove();nav=null;}
 }
 window.addEventListener('scroll',place,{passive:true});window.addEventListener('resize',place);
 function start(){
  const item=$('topViewTree');
  if(item)item.addEventListener('click',()=>{document.querySelectorAll('.top-menu').forEach(m=>m.classList.add('hidden'));enable(item.getAttribute('aria-checked')!=='true');});
  enable(get(KEY)==='1');
  setTimeout(()=>{if(document.body.classList.contains('section-tree'))build();},1500); // after the edition is known
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
 window.sectionTree={enable,refresh:soon};
})();
