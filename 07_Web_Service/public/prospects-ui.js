// Admin-only Prospects tab (owner, 11 December 2026): one card per potential customer, the NDA sent to them
// (one-way or mutual, every section editable on the card), and Make customer. Server routes: /api/admin/prospects.
(()=>{
 // Today's date on this computer, not in UTC (owner, 11 December 2026).
 const localDayNow=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`;};
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const copy=v=>JSON.parse(JSON.stringify(v));
 let state={prospects:[],options:{status:[],entity_type:[]},nda:null},selected=null,draft=null;
 const status=(text,error=false)=>{const el=$('prospectStatus');el.textContent=text;el.classList.toggle('error',error);};
 async function api(url,options={}){
  const response=await fetch(url,{...options,headers:{...(window.authHeaders?authHeaders():{}),...(options.body?{'Content-Type':'application/json'}:{})}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data.error)throw Error(data.error||`Request failed (${response.status}).`);
  return data;
 }
 const KIND_NAME={one_way:'One-way (MX Aero discloses only)',mutual:'Mutual (both sides disclose)'};
 const today=()=>localDayNow();
 const standard=kind=>({kind,effective_date:draft?.nda?.effective_date||today(),...copy(state.nda[kind])});
 const sameText=(a,b)=>JSON.stringify([a?.title,a?.preamble,a?.sections,a?.closing])===JSON.stringify([b?.title,b?.preamble,b?.sections,b?.closing]);
 const paras=text=>String(text||'').replace(/\r\n?/g,'\n').split(/\n\s*\n/).map(t=>t.trim()).filter(Boolean);
 const joined=list=>(list||[]).join('\n\n');
 const article=w=>/^[aeiou]/i.test(w)?'an':'a';
 function entity(p){
  if(p.entity_type==='Individual')return 'an individual';
  const type=p.entity_type==='Other'?(p.entity_other||''):(p.entity_type||'').toLowerCase();
  const words=`${p.state||'[STATE]'} ${type||'[ENTITY TYPE]'}`;return `${article(words)} ${words}`;
 }

 async function load(keep){
  try{
   const data=await api('/api/admin/prospects');
   state={prospects:data.prospects||[],options:data.options||state.options,nda:data.nda};
   const id=keep?.id;selected=id&&id!=='new'?state.prospects.find(p=>p.id===id)||null:(id==='new'?selected:null);
   draft=id==='new'?draft:(selected?copy(selected):null);
   renderList();renderForm();
  }catch(e){status(e.message,true);}
 }
 function renderList(){
  const list=$('prospectList');list.replaceChildren();
  if(!state.prospects.length){list.innerHTML='<p class="repo-muted">No prospects yet. Choose New prospect.</p>';return;}
  [...state.prospects].sort((a,b)=>String(a.company).localeCompare(String(b.company))).forEach(p=>{
   const b=document.createElement('button');b.type='button';b.className='customer-item'+(selected?.id===p.id?' active':'');
   const follow=p.next_followup?` · follow up ${p.next_followup}`:'';
   b.innerHTML=`<strong>${esc(p.company)}</strong><span>${esc(p.status||'New')}${esc(follow)}</span>`;
   b.onclick=async()=>{if(selected&&selected.id!=='new')await saveQuietly();selected=state.prospects.find(x=>x.id===p.id);draft=copy(selected);renderList();renderForm();status('');};
   list.appendChild(b);
  });
 }
 const txt=(key,label,value,type='text',extra='')=>`<label>${label}<input type="${type}" data-key="${key}" value="${esc(value)}" ${extra}></label>`;
 const sel=(key,label,opts,value)=>`<label>${label}<select data-key="${key}">${['',...opts].map(o=>`<option ${o===(value||'')?'selected':''} value="${esc(o)}">${esc(o||'—')}</option>`).join('')}</select></label>`;
 function renderForm(){
  const host=$('prospectForm');
  $('prospectDelete').disabled=!selected||selected.id==='new';$('prospectMakeCustomer').disabled=!selected||selected.id==='new';
  if(!selected){host.innerHTML='<p class="repo-muted">Select a prospect or choose New prospect.</p>';return;}
  const p=draft,o=state.options;
  if(!p.nda?.sections?.length)p.nda=standard(p.nda?.kind==='mutual'?'mutual':'one_way');
  const n=p.nda,kindStd=state.nda[n.kind];
  host.innerHTML=`
   <div class="customer-actions"><button type="button" id="prospectSave">Save</button></div>
   <section class="customer-section"><h3>Company</h3><div class="customer-grid">
    ${txt('company','Company (or person) name',p.company)}${sel('entity_type','Entity type',o.entity_type,p.entity_type)}
    ${txt('state','State or country where organized',p.state,'text','placeholder="e.g. Delaware"')}
    ${p.entity_type==='Other'?txt('entity_other','Entity type (other)',p.entity_other,'text','placeholder="e.g. German GmbH"'):''}
    ${txt('website','Website',p.website,'url')}</div>
    <label>Address<textarea data-key="address" rows="2">${esc(p.address)}</textarea></label>
    <label>Business or role (completes "WHEREAS, the Recipient …" in the NDA)<textarea data-key="business" rows="2" placeholder="e.g. provides certification engineering services to aerospace manufacturers">${esc(p.business)}</textarea></label></section>
   <section class="customer-section"><h3>Contact</h3><div class="customer-grid">
    ${txt('contact_name','Name',p.contact_name)}${txt('contact_title','Title',p.contact_title)}
    ${txt('contact_email','Email',p.contact_email,'email')}${txt('contact_phone','Phone',p.contact_phone,'tel')}</div></section>
   <section class="customer-section"><h3>Status and dates</h3><div class="customer-grid">
    ${sel('status','Status',o.status,p.status||'New')}${txt('first_contact','First contact',p.first_contact,'date')}
    ${txt('nda_sent','NDA sent',p.nda_sent,'date')}${txt('nda_signed','NDA signed',p.nda_signed,'date')}
    ${txt('next_followup','Next follow-up',p.next_followup,'date')}</div>
    ${p.converted_customer_id?'<p class="repo-muted">Made a customer: see the Customers tab.</p>':''}</section>
   <section class="customer-section" id="prospectNdaSection"><h3>NDA</h3>
    <div class="prospect-nda-kind" role="radiogroup" aria-label="NDA type">${['one_way','mutual'].map(k=>`<label><input type="radio" name="prospectNdaKind" value="${k}" ${n.kind===k?'checked':''}> ${KIND_NAME[k]}</label>`).join('')}</div>
    <div class="customer-grid">${`<label>Effective date<input type="date" id="prospectNdaDate" value="${esc(n.effective_date)}"></label>`}</div>
    <p class="prospect-fill">Filled in from this card: <b>${esc(p.company||'[COMPANY NAME]')}</b>, ${esc(entity(p))}, with an address at ${esc((p.address||'[ADDRESS]').replace(/\n+/g,', '))}; WHEREAS, the ${n.kind==='mutual'?'Company':'Recipient'} ${esc(p.business||'[DESCRIBE …]')}. Anything still in [brackets] is highlighted in the Word file.</p>
    <p class="repo-muted">Edit any section below for this prospect. Text in {{double braces}} is filled from the card. Paragraphs are separated by a blank line; a paragraph starting with (a), (b) … is indented as a list item. Section numbers are added in order.</p>
    <div class="prospect-nda-section"><div class="prospect-nda-head"><input id="prospectNdaTitle" aria-label="Title" value="${esc(n.title)}"></div>
     <label>Opening paragraphs<textarea data-nda="preamble" rows="10">${esc(joined(n.preamble))}</textarea></label></div>
    ${n.sections.map((s,i)=>{const stdS=kindStd.sections[i];const edited=!stdS||stdS.heading!==s.heading||JSON.stringify(stdS.paragraphs)!==JSON.stringify(s.paragraphs);
     return `<div class="prospect-nda-section"><div class="prospect-nda-head"><span>${i+1}.</span><input data-nda-heading="${i}" aria-label="Section ${i+1} title" value="${esc(s.heading)}">${stdS?`<button type="button" class="secondary" data-nda-reset="${i}" ${edited?'':'disabled'} title="Put back the standard ${n.kind==='mutual'?'mutual':'one-way'} text of this section">Standard text</button>`:''}<button type="button" class="secondary" data-nda-remove="${i}" title="Remove this section">Remove</button></div>
      <textarea data-nda-section="${i}" rows="${Math.min(14,Math.max(3,Math.ceil(joined(s.paragraphs).length/95)+s.paragraphs.length))}">${esc(joined(s.paragraphs))}</textarea></div>`;}).join('')}
    <div class="prospect-nda-section"><label>Closing line<input id="prospectNdaClosing" value="${esc(n.closing)}"></label></div>
    <div class="customer-actions"><button type="button" class="secondary" id="prospectNdaAdd">Add section</button><button type="button" class="secondary" id="prospectNdaResetAll" ${sameText(n,kindStd)?'disabled':''}>Standard text for all sections</button><button type="button" id="prospectNdaGenerate">Generate NDA (Word)</button></div>
    <p class="repo-muted">The Word file uses your NDA's formatting and signature block. The standard texts are kept with the Admin app (admin_templates/nda_texts.json); edits here apply to this prospect only.</p></section>
   <section class="customer-section"><h3>NDA history</h3>${(p.nda_history||[]).length?`<table class="customer-table"><thead><tr><th>Date</th><th>Type</th><th>Effective date</th><th>File</th></tr></thead><tbody>${p.nda_history.slice().reverse().map(h=>`<tr><td>${esc(h.date)}</td><td>${h.kind==='mutual'?'Mutual':'One-way'}${h.source==='loaded'?' (loaded from file)':''}</td><td>${esc(h.effective_date||'')}</td><td>${esc(h.filename)}</td></tr>`).join('')}</tbody></table>`:'<p class="repo-muted">No NDA generated or loaded yet.</p>'}</section>
   <section class="customer-section"><h3>Notes</h3><textarea data-key="notes" rows="4">${esc(p.notes)}</textarea></section>`;
  window.collapsibleSections?.apply(host,'isafProspectSections');
  host.querySelectorAll('[data-key]').forEach(el=>el.addEventListener(el.tagName==='SELECT'?'change':'input',()=>{draft[el.dataset.key]=el.value;if(el.dataset.key==='entity_type')renderKeepingScroll();}));
  host.querySelector('[data-nda="preamble"]').addEventListener('input',e=>{n.preamble=paras(e.target.value);});
  $('prospectNdaTitle').addEventListener('input',e=>{n.title=e.target.value;});
  $('prospectNdaClosing').addEventListener('input',e=>{n.closing=e.target.value;});
  $('prospectNdaDate').addEventListener('input',e=>{n.effective_date=e.target.value;});
  host.querySelectorAll('[data-nda-heading]').forEach(el=>el.addEventListener('input',()=>{n.sections[+el.dataset.ndaHeading].heading=el.value;}));
  host.querySelectorAll('[data-nda-section]').forEach(el=>el.addEventListener('input',()=>{n.sections[+el.dataset.ndaSection].paragraphs=paras(el.value);}));
  host.querySelectorAll('[name=prospectNdaKind]').forEach(el=>el.addEventListener('change',()=>{
   const to=el.value;if(to===n.kind)return;
   if(!sameText(n,state.nda[n.kind])&&!confirm(`Switch to the standard ${to==='mutual'?'mutual':'one-way'} NDA text? The edits you made to this prospect's NDA text are replaced.`)){renderKeepingScroll();return;}
   draft.nda=standard(to);renderKeepingScroll();
  }));
  host.querySelectorAll('[data-nda-reset]').forEach(b=>b.addEventListener('click',()=>{const i=+b.dataset.ndaReset;n.sections[i]=copy(state.nda[n.kind].sections[i]);renderKeepingScroll();}));
  host.querySelectorAll('[data-nda-remove]').forEach(b=>b.addEventListener('click',()=>{const i=+b.dataset.ndaRemove;if(!confirm(`Remove section ${i+1}, ${n.sections[i].heading}, from this prospect's NDA? Later sections are renumbered; check any "Section" references in the text.`))return;n.sections.splice(i,1);renderKeepingScroll();}));
  $('prospectNdaAdd').onclick=()=>{n.sections.push({heading:'New section',paragraphs:[]});renderKeepingScroll();};
  $('prospectNdaResetAll').onclick=()=>{if(!confirm(`Put back the standard ${n.kind==='mutual'?'mutual':'one-way'} text for the title, opening and every section? This prospect's edits to the NDA text are replaced.`))return;draft.nda=standard(n.kind);renderKeepingScroll();};
  $('prospectNdaGenerate').onclick=generate;
  $('prospectSave').onclick=save;
 }
 function renderKeepingScroll(){const y=window.scrollY;renderForm();window.scrollTo(0,y);}
 async function save(){
  if(!draft)return;
  if(!String(draft.company||'').trim()){status('Enter the company (or person) name first.',true);return false;}
  try{const d=await api('/api/admin/prospects/'+encodeURIComponent(selected.id),{method:'PUT',body:JSON.stringify(draft)});await load(d.prospect);status(`${d.prospect.company} saved.`);return true;}
  catch(e){status(e.message,true);return false;}
 }
 async function saveQuietly(){
  if(!draft||!String(draft.company||'').trim()||JSON.stringify(draft)===JSON.stringify(selected))return;
  const d=await api('/api/admin/prospects/'+encodeURIComponent(selected.id),{method:'PUT',body:JSON.stringify(draft)});
  selected=d.prospect;draft=copy(selected);const i=state.prospects.findIndex(p=>p.id===selected.id);if(i>=0)state.prospects[i]=selected;else state.prospects.push(selected);
 }
 async function generate(){
  if(!String(draft.company||'').trim()){status('Enter the company (or person) name first.',true);return;}
  try{
   await saveQuietly();
   const r=await fetch('/api/admin/prospects/'+encodeURIComponent(selected.id)+'/nda',{method:'POST',headers:window.authHeaders?authHeaders():{}});
   if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.error||`Request failed (${r.status}).`);}
   const blob=await r.blob(),name=decodeURIComponent((/filename\*=UTF-8''([^;]+)/.exec(r.headers.get('Content-Disposition')||'')||[])[1]||'MX Aero NDA.docx');
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
   await load(selected);status(`${name} generated. Check it in Word before you send it.`);
  }catch(e){status(e.message,true);}
 }
 $('prospectNew').onclick=async()=>{if(selected&&selected.id!=='new'){try{await saveQuietly();}catch(e){status(e.message,true);return;}}selected={id:'new'};draft={id:'new',status:'New',first_contact:today(),nda:null,nda_history:[]};renderList();renderForm();status('Enter the prospect and choose Save.');};
 $('prospectDelete').onclick=async()=>{if(!selected||selected.id==='new')return;if(!confirm(`Delete the prospect ${selected.company}? Its card and NDA history are removed. NDA files you saved are not affected.`))return;try{await api('/api/admin/prospects/'+encodeURIComponent(selected.id),{method:'DELETE'});selected=null;draft=null;await load();status('Prospect deleted.');}catch(e){status(e.message,true);}};
 $('prospectMakeCustomer').onclick=async()=>{if(!selected||selected.id==='new')return;try{await saveQuietly();const d=await api('/api/admin/prospects/'+encodeURIComponent(selected.id)+'/make-customer',{method:'POST'});await load(d.prospect);status(`${d.customer.company} added on the Customers tab, and marked Won here. Complete its license there.`);}catch(e){status(e.message,true);}};

 // Load existing NDA (owner, 11 December 2026): read one of MX Aero's NDAs (Word) and fill a new card, or the open one,
 // with its fields and its text. What was found is shown first; nothing is saved until a choice is made.
 const FIELD_NAMES={company:'Company',entity_type:'Entity type',state:'State or country',entity_other:'Entity type (other)',address:'Address',business:'Business or role',nda_effective_date:'Effective date'};
 function showLoaded(data,filename){
  const box=$('prospectLoaded'),f=data.fields||{},open=selected&&(selected.id==='new'||selected.company);
  const found=Object.keys(FIELD_NAMES).filter(k=>f[k]).map(k=>`<li>${FIELD_NAMES[k]}: <b>${esc(f[k])}</b></li>`).join('');
  const missing=['company','address','business','nda_effective_date'].filter(k=>!f[k]).map(k=>FIELD_NAMES[k]);
  box.innerHTML=`<p><b>${esc(filename)}</b>: ${data.kind==='mutual'?'mutual':'one-way'} NDA, ${data.sections.length} sections.</p>
   ${found?`<ul>${found}</ul>`:'<p>No card fields were filled in this file.</p>'}
   ${missing.length?`<p class="repo-muted">Not filled in the file: ${esc(missing.join(', '))}. Enter ${missing.length===1?'it':'them'} on the card.</p>`:''}
   <p class="repo-muted">The file's NDA text becomes the card's NDA text; the values above become the card's fields.</p>
   <div class="customer-actions">${open?`<button type="button" id="prospectLoadedFill">Fill ${esc(selected.id==='new'?'the new card':selected.company)}</button>`:''}<button type="button" ${open?'class="secondary"':''} id="prospectLoadedNew">New prospect card</button><button type="button" class="secondary" id="prospectLoadedCancel">Cancel</button></div>`;
  box.classList.remove('hidden');
  const apply=async fresh=>{
   if(fresh){if(selected&&selected.id!=='new'){try{await saveQuietly();}catch(e){status(e.message,true);return;}}selected={id:'new'};draft={id:'new',status:'New',nda_history:[]};}
   for(const k of ['company','entity_type','state','entity_other','address','business'])if(f[k])draft[k]=f[k];
   draft.nda={kind:data.kind,title:data.title,preamble:data.preamble,sections:data.sections,closing:data.closing,effective_date:f.nda_effective_date||draft.nda?.effective_date||''};
   draft.nda_loaded={filename};
   box.classList.add('hidden');box.replaceChildren();
   if(!String(draft.company||'').trim()){renderList();renderForm();status(`Read ${filename}. Enter the company name and choose Save.`);return;}
   if(await save())status(`Filled ${draft?.company||selected?.company||'the card'} from ${filename}. Check the card, then save again if you change anything.`);
  };
  if($('prospectLoadedFill'))$('prospectLoadedFill').onclick=()=>apply(false);
  $('prospectLoadedNew').onclick=()=>apply(true);
  $('prospectLoadedCancel').onclick=()=>{box.classList.add('hidden');box.replaceChildren();status('');};
 }
 $('prospectLoadNda').onclick=()=>{$('prospectNdaFile').value='';$('prospectNdaFile').click();};
 $('prospectNdaFile').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  if(!/\.docx$/i.test(file.name)){status('Choose a Word (.docx) NDA.',true);return;}
  try{
   const r=await fetch('/api/admin/prospects/read-nda',{method:'POST',headers:{...(window.authHeaders?authHeaders():{}),'Content-Type':'application/octet-stream'},body:await file.arrayBuffer()});
   const data=await r.json().catch(()=>({}));if(!r.ok||data.error)throw Error(data.error||`Request failed (${r.status}).`);
   status('');showLoaded(data,file.name);
  }catch(err){status(err.message,true);}
 });
 window.prospectsUI={refresh:()=>load(selected)};
})();
