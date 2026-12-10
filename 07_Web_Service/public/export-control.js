/* Offline BIS reference picker. It writes only the user's selected marking; no classification inference. */
(() => {
 const categories=['Nuclear / Miscellaneous','Special Materials','Materials Processing','Electronics','Computers','Telecommunications / Information Security','Sensors And Lasers','Navigation And Avionics','Marine','Aerospace And Propulsion'];
 const groups={A:'Equipment / Components',B:'Test / Inspection / Production Equipment',C:'Materials',D:'Software',E:'Technology'};
 let origin,selected;
 const dialog=document.createElement('dialog');dialog.className='eccn-dialog';dialog.setAttribute('aria-labelledby','eccn-title');
 dialog.innerHTML=`<div class="eccn-heading"><h2 id="eccn-title">Choose export classification</h2><button type="button" class="secondary" data-close>Close</button></div>
 <p class="hint">Use the classification approved for this document’s contents. Equipment, software and technical information can have different classifications.</p>
 <div class="eccn-filters"><label>Search code or description<input id="eccn-search" type="search" placeholder="For example, 7E994 or avionics"></label><label>Category<select id="eccn-category"><option value="">All categories</option>${categories.map((x,i)=>`<option value="${i}">${i} — ${x}</option>`).join('')}</select></label><label>Product group<select id="eccn-group"><option value="">All product groups</option>${Object.entries(groups).map(([k,v])=>`<option value="${k}">${k} — ${v}</option>`).join('')}</select></label></div>
 <p id="eccn-count" class="hint" role="status"></p><label for="eccn-results" class="eccn-list-label">Matching classifications</label><select id="eccn-results" size="8" aria-describedby="eccn-description"></select>
 <p id="eccn-description" class="eccn-description">Select an entry to read its description.</p>
 <p class="hint" id="eccn-disclaimer"></p>
 <div class="eccn-links"><a id="eccn-reference" href="https://www.bis.gov/regulations/ear/interactive-commerce-control-list" target="_blank" rel="noopener noreferrer">Read full entry at BIS</a><a id="eccn-guidance" href="https://www.bis.gov/licensing/classify-your-item" target="_blank" rel="noopener noreferrer">BIS classification guidance</a></div>
 <p id="eccn-source" class="hint"></p><div class="eccn-actions"><button type="button" class="secondary" data-close>Cancel</button><button type="button" id="eccn-use" disabled>Use selected classification</button></div>`;
 document.body.appendChild(dialog);
 const el=id=>dialog.querySelector('#eccn-'+id);
 // One chooser, three lists (owner, 8 December 2026): the list follows Program Intake, Export Control Jurisdiction. The
 // EU and UK dual-use lists share the U.S. list's structure (categories 0 to 9, groups A to E). A list whose file is
 // not shipped (available:false) offers no button; the user types the entry.
 const LISTS={
  US:{file:'export-control-catalog.json',available:true,title:'Choose export classification',button:'Choose ECCN',noun:'ECCN',prefix:'ECCN ',
   extra:{code:'EAR99',description:'Items subject to the EAR that are not described by any Commerce Control List ECCN. End-use, end-user and destination restrictions can still require authorization.'},
   disclaimer:'These are reference headings. Read the full technical criteria and the CCL order of review before confirming a classification. EAR99 is not an ECCN and does not mean unrestricted. A selection does not determine whether an export is authorized.',
   reference:c=>'https://www.bis.gov/regulations/ear/interactive-commerce-control-list'+(c&&c!=='EAR99'?'?keyword='+encodeURIComponent(c):''),referenceLabel:'Read full entry at BIS',
   guidance:'https://www.bis.gov/licensing/classify-your-item',guidanceLabel:'BIS classification guidance',
   source:c=>'BIS reference snapshot: '+c.retrieved+'. '+c.entries.length+' ECCN headings plus EAR99. Reserved and explicitly ITAR-only cross-references are excluded. Check the current BIS list before use.'},
  EU:{file:'export-control-catalog-eu.json',available:true,title:'Choose EU dual-use entry',button:'Choose EU entry',noun:'Annex I entry',prefix:'EU ',
   extra:{code:'Not listed',description:'Not described by any entry of Annex I to Regulation (EU) 2021/821. The catch-all controls of the Regulation and national measures can still require authorization.'},
   disclaimer:'These are reference headings of Annex I to Regulation (EU) 2021/821. Read the full entry and its technical notes before confirming a classification. A selection does not determine whether an export is authorized.',
   reference:()=>'https://eur-lex.europa.eu/eli/reg/2021/821/oj/eng',referenceLabel:'Regulation (EU) 2021/821 on EUR-Lex',
   guidance:'https://policy.trade.ec.europa.eu/help-exporters-and-importers/exporting-dual-use-items_en',guidanceLabel:'European Commission dual-use guidance',
   source:c=>'EU reference snapshot: consolidated text of '+c.sourceAsOf+', retrieved '+c.retrieved+'. '+c.entries.length+' Annex I headings plus Not listed. Check the current consolidated text before use.'},
  UK:{file:'export-control-catalog-uk.json',available:true,title:'Choose UK dual-use entry',button:'Choose UK entry',noun:'control list entry',prefix:'UK ',
   extra:{code:'Not listed',description:'Not described by any entry of the UK dual-use list. End-use controls can still require a licence.'},
   disclaimer:'These are reference headings of the UK dual-use list in the UK Strategic Export Control Lists. Read the full entry and its technical notes before confirming a classification. A selection does not determine whether an export is authorized.',
   reference:()=>'https://www.gov.uk/government/publications/uk-strategic-export-control-lists-the-consolidated-list-of-strategic-military-and-dual-use-items',referenceLabel:'UK Strategic Export Control Lists on GOV.UK',
   guidance:'https://www.gov.uk/guidance/export-controls-dual-use-items-software-and-technology-goods-for-torture-and-radioactive-sources',guidanceLabel:'UK dual-use export guidance',
   source:c=>'UK reference snapshot: list of '+c.sourceAsOf+', retrieved '+c.retrieved+'. '+c.entries.length+' dual-use headings plus Not listed. Check the current list before use.'},
 };
 // configData is the page's configuration (index.html), a global binding shared by the page's scripts.
 const jurisdiction=()=>{let j='';try{j=String(configData?.intake?.export_jurisdiction||'').trim().toUpperCase();}catch{}return j==='EU'||j==='UK'?j:'US';};
 // Program Intake and the Config tab ask which list, if any, the button opens.
 window.exportControlList=j=>{const l=LISTS[j==='EU'||j==='UK'?j:(j==='CUSTOM'?'':'US')];return l&&l.available?{button:l.button}:null;};
 let list=LISTS.US;const promises={};
 let entries=[];
 function details(){
  selected=entries.find(x=>x.code===el('results').value);
  el('description').textContent=selected?selected.code+' — '+selected.description:'Select an entry to read its description.';
  el('use').disabled=!selected;
  el('reference').href=selected?.code===list.extra.code?list.guidance:list.reference(selected?.code);
 }
 function filter(){
  const words=el('search').value.trim().toLowerCase().split(/\s+/).filter(Boolean),category=el('category').value,group=el('group').value;
  const matches=entries.filter(x=>(!category||x.code[0]===category)&&(!group||x.code[1]===group)&&words.every(w=>(x.code+' '+x.description+' '+(categories[Number(x.code[0])]||'')+' '+(groups[x.code[1]]||'')).toLowerCase().includes(w)));
  const current=selected?.code;el('results').replaceChildren(...matches.map(x=>new Option(x.code+' — '+x.description,x.code)));
  el('results').value=matches.some(x=>x.code===current)?current:'';
  el('count').textContent=matches.length+' matching '+(matches.length===1?'entry':'entries')+(matches.length?'':'. Clear a filter or enter your company-approved marking directly.');details();
 }
 dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>dialog.close());
 el('search').addEventListener('input',filter);el('category').addEventListener('change',filter);el('group').addEventListener('change',filter);el('results').addEventListener('change',details);
 el('use').onclick=()=>{
  if(!selected||!origin?.isConnected){dialog.close();return;}
  origin.value=selected.code===list.extra.code?list.extra.code:list.prefix+selected.code;
  // Both editors use their normal change handler, including shared draft/TBD bookkeeping.
  origin.dispatchEvent(new Event('input',{bubbles:true}));origin.dispatchEvent(new Event('change',{bubbles:true}));dialog.close();
 };
 document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-eccn-picker]');if(!button)return;
  origin=button.closest('.export-marking-control').querySelector('input[data-path]');selected=null;
  list=LISTS[jurisdiction()];el('title').textContent=list.title;el('disclaimer').textContent=list.disclaimer;
  el('reference').textContent=list.referenceLabel;el('guidance').href=list.guidance;el('guidance').textContent=list.guidanceLabel;
  el('search').value='';el('category').value='';el('group').value='';el('results').replaceChildren();el('description').textContent='Select an entry to read its description.';el('use').disabled=true;el('source').textContent='';el('count').textContent='Loading the reference list…';dialog.showModal();el('search').focus();
  try{
   const file=list.file;promises[file]??=fetch(file).then(r=>{if(!r.ok)throw Error('Reference list unavailable');return r.json();}).catch(e=>{delete promises[file];throw e;});
   const catalog=await promises[file];entries=[...catalog.entries,list.extra];filter();
   el('source').textContent=list.source(catalog);
  }catch(e){entries=[];el('count').textContent='The local reference list could not be loaded. Use the links below and enter the approved marking directly.';}
 });
})();
