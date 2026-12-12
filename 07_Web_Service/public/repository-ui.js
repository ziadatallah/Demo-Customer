(() => {
 const $=id=>document.getElementById(id),esc=value=>escapeHtml(value),base='/api/repository';
 let program=null,programs=[],selectedDoc=null,loadSequence=0;
 const tokens=new Map();
 const storage={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}}};
 // The name recorded with every register action is the user's own name, as shown in Info → User Information:
 // the named user of a personal access key or single sign-on (the server prefers that identity when it has it),
 // the Demo recipient, or else the company. There is no separate typed name (Program Focal removed, v5.3.47).
 let demoUser='';
 const actor=()=>String(window.isafUserName||demoUser||window.isafCompanyName||'').trim()||'ActaCert user';
 let selectedId='';
 // List or Document tree (owner, 6 December 2026); the tree draws the same register (document-tree.js).
 let docView='list';
 const tokenKey=(pid,did)=>'isaf.checkout.'+pid+'.'+did;
 const token=(did)=>tokens.get(tokenKey(program.id,did))||storage.get(tokenKey(program.id,did));
 const remember=(did,value)=>{const k=tokenKey(program.id,did);value?tokens.set(k,value):tokens.delete(k);storage.set(k,value);};
 const route=(suffix='')=>base+'/programs/'+program.id+suffix;
 const notify=(text,error=false)=>{const e=$('repoMessage');e.textContent=text;e.className='status-box'+(error?' error':'');};
 async function api(url,{method='GET',body}={}){const multipart=body instanceof FormData;const r=await fetch(url,{method,headers:{...authHeaders(),...(!multipart&&body?{'Content-Type':'application/json'}:{})},body:body?(multipart?body:JSON.stringify(body)):undefined});const data=await r.json().catch(()=>({error:'Unexpected server response.'}));if(!r.ok)throw Error(data.error||'Repository request failed.');return data;}
 async function action(fn){try{await fn();}catch(e){notify(e.message,true);const status=$('repoDialogMessage');if(status)status.textContent=e.message;}}
 async function download(url,name){const r=await fetch(url,{headers:authHeaders()});if(!r.ok){const e=await r.json();throw Error(e.error);}const object=URL.createObjectURL(await r.blob()),link=document.createElement('a');link.href=object;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(object),1000);}
 function button(label,fn){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.addEventListener('click',()=>action(fn));return b;}
 function documentLink(d,v){return route(`/documents/${d.id}/versions/${v.id}/file`);}
 function version(d,id){return d.versions.find(v=>v.id===id);}
 async function refresh(preferred){programs=await api(base+'/programs');const selected=preferred||selectedId;selectedId=programs.some(p=>p.id===selected)?selected:'';await loadProgram(selectedId);}
 async function loadProgram(id){const sequence=++loadSequence;const p=id?await api(base+'/programs/'+id):null;if(sequence!==loadSequence)return;selectedId=p?.id||'';if(program?.id!==p?.id)$('repoAcknowledge').checked=false;program=p;render();}
 async function saveCurrentConfiguration(id){if(!selectedFile&&!selectedDemoPath)return;const body=selectedFile?new FormData():{demoPath:selectedDemoPath,actor:actor()};if(selectedFile){body.append('file',selectedFile);body.append('actor',actor());}await api(base+'/programs/'+id+'/configuration',{method:'POST',body});}
 function render(){
  const controlStatus=$('repoControlState');
  controlStatus.textContent=program?(program.underDocumentControl?'Document control: On':'Document control: Off'):'No program selected';
  controlStatus.dataset.state=program?(program.underDocumentControl?'on':'off'):'none';
  $('repoControl').disabled=!program;$('repoControl').textContent=program?.underDocumentControl?'Turn document control off':'Enable document control';
  $('repoImport').disabled=!program;$('repoBaseline').disabled=!program?.underDocumentControl;
  renderBuildSource();
  renderDocuments();renderRecords();action(renderRoadmap);window.packageUI?.render(program);
 }
 function renderBuildSource(){const templates=$('repoBuildMode').value==='template-candidates',controlled=!!program?.underDocumentControl;
  $('repoBuildModeNote').textContent=templates?'New template drafts: generate documents from ActaCert templates using the loaded config. For documents already in the register, save separate drafts for you to compare and accept. Your current documents stay in place.':controlled?'Standard build: use the latest checked-in documents for this program. Generate documents that are missing from ActaCert templates and the loaded config. Existing documents are not automatically updated with config changes.':'Standard build: generate documents from ActaCert templates using the loaded config. Preserve any customer-edited documents and save new template versions separately for review. Once document control is enabled, this option uses checked-in documents.';
  $('repoAcknowledgeArea').classList.toggle('hidden',!controlled||templates);$('repoAcknowledge').disabled=!controlled||templates;if(!controlled||templates)$('repoAcknowledge').checked=false;
 }
 // Documents that take imported requirements (requirements_docs.js TARGETS). An edited one keeps the requirements it
 // has until the user chooses to update it here (owner, 6 December 2026); a generated one takes them at the next build.
 const REQUIREMENT_TARGETS=new Set(['HLR','LLR','HRD','REQ-Sys','Trace','SVCP','VMAT-Sys','PR-SWRD','PR-SDD','PR-HRD','Sys-SRR']);
 let nameSort='';
 let shownDocs=[];
 const EXPORT_COLUMNS=['Document PN','Name','Category','Owner','Milestone','Working version','Released','Checkout','Pending review','Requirements'];
 const EXPORT_WIDTHS=[26,34,16,18,12,16,14,16,10,22];
 function exportRow(d){const head=version(d,d.head),released=version(d,d.released),state=requirementsState(d);
  return [d.pn,d.title,d.category,d.owner||'Unassigned',d.milestone||'—',head?.label||'—',released?.label||'—',d.checkout?.owner||'Available',
   String(d.versions.filter(v=>v.status==='Candidate'&&!d.candidateDecisions[v.id]).length),
   state==='current'?'Current':state==='next-build'?'At next build':state==='older'?(d.applyRequirements?'Older, update at next build':'Older, keep'):'—'];}
 async function exportDocuments(buttonEl){
  if(!program)return;
  const docs=shownDocs;
  buttonEl.disabled=true;
  try{
   const r=await fetch(`/api/repository/programs/${encodeURIComponent(program.id)}/documents-export`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({columns:EXPORT_COLUMNS,widths:EXPORT_WIDTHS,rows:docs.map(exportRow)})});
   if(!r.ok){let m=`Export failed (${r.status}).`;try{m=(await r.json()).error||m;}catch{}throw new Error(m);}
   const blob=await r.blob(),name=/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition')||'')?.[1]||'Program_Documents.xlsx';
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
   setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
  }catch(e){notify(e.message,true);}finally{buttonEl.disabled=false;}
 }
 function requirementsState(d){
  const code=String(d.generationKey||'').split('::')[0];
  if(!REQUIREMENT_TARGETS.has(code)||!program.requirementsHash)return '';
  const head=version(d,d.head);if(!head)return '';
  if((head.source?.requirements||'')===program.requirementsHash)return 'current';
  return head.source?.kind==='generated'?'next-build':'older';
 }
 async function chooseRequirements(ids,apply){if(!ids.length)return;await api(route('/requirements-choice'),{method:'POST',body:{documentIds:ids,apply,actor:actor()}});for(const d of program.documents)if(ids.includes(d.id)){if(apply)d.applyRequirements=true;else delete d.applyRequirements;}renderDocuments();notify(apply?`${ids.length} document(s) will take the imported requirements at the next build.`:`${ids.length} document(s) will keep their current requirements.`);}
 function renderDocuments(){const host=$('repoDocuments');host.replaceChildren();if(!program){host.classList.remove('hidden');$('repoTree').classList.add('hidden');host.innerHTML='<p class="repo-empty">Load a configuration and build documents, or create a program here to import existing files.</p>';$('repoRequirementsBar').classList.add('hidden');return;}
  const q=$('repoSearch').value.toLowerCase(),category=$('repoCategory').value,olderOnly=$('repoRequirementsOlder').checked;
  let docs=program.documents.filter(d=>(!category||d.category===category)&&(!olderOnly||requirementsState(d)==='older')&&[d.pn,d.title,d.code,d.owner,d.item,d.milestone,d.category].join(' ').toLowerCase().includes(q));
  const tree=$('repoTree');$('repoViewList').setAttribute('aria-pressed',String(docView==='list'));$('repoViewTree').setAttribute('aria-pressed',String(docView==='tree'));
  host.classList.toggle('hidden',docView==='tree');tree.classList.toggle('hidden',docView!=='tree');
  if(docView==='tree'){const shown=new Set(docs.map(d=>d.id)),filtered=docs.length!==program.documents.length;$('repoRequirementsBar').classList.add('hidden');$('repoDocumentCount').textContent=filtered?`${docs.length} of ${program.documents.length} documents match; the others are dimmed`:'';
   window.isafDocTree.render(tree,{documents:program.documents,structure:program.structure,builds:program.builds,match:filtered?d=>shown.has(d.id):null,onOpen:id=>showDocument(id)});return;}
  tree.replaceChildren();
  if(nameSort)docs=[...docs].sort((a,b)=>(nameSort==='asc'?1:-1)*String(a.title).localeCompare(String(b.title),'en',{sensitivity:'base',numeric:true})||String(a.pn).localeCompare(String(b.pn),'en'));
  const older=program.documents.filter(d=>requirementsState(d)==='older');
  $('repoRequirementsBar').classList.toggle('hidden',!older.length&&!olderOnly);
  $('repoRequirementsNote').textContent=older.length?`${older.length} edited document(s) hold older imported requirements. Tick the ones that should take the current requirements at the next build; the others keep what they have.`:'No edited document holds older imported requirements.';
  // Export to Excel, top right of the table (owner, 7 December 2026, Admin and Customer apps): exactly the rows the
  // table shows (search, category and Show only these applied), in its sort, with its columns.
  shownDocs=docs;
  const tools=document.createElement('div');tools.className='repo-table-tools';
  const exportButton=document.createElement('button');exportButton.type='button';exportButton.id='repoExportXlsx';exportButton.className='repo-icon-button';
  exportButton.title=`Export the ${docs.length} document${docs.length===1?'':'s'} shown to Excel`;exportButton.setAttribute('aria-label',exportButton.title);
  exportButton.innerHTML='<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="15" rx="1.5" fill="#fff" stroke="#1d6f42" stroke-width="1.4"/><path d="M5 6.5h6M5 9.5h6M5 12.5h6M8 5v10" stroke="#1d6f42" stroke-width="1.1"/><path d="M13 10h5.5M16 7.5l2.5 2.5-2.5 2.5" fill="none" stroke="#1d6f42" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  exportButton.addEventListener('click',()=>exportDocuments(exportButton));tools.appendChild(exportButton);host.appendChild(tools);
  const table=document.createElement('table');table.className='repo-table repo-docs-table';
  const sortTitle=dir=>dir==='asc'?'Sort by name, A to Z':'Sort by name, Z to A';
  table.innerHTML=`<thead><tr><th>Document PN</th><th>Name <span class="repo-sort"><button type="button" data-sort="asc" title="${sortTitle('asc')}" aria-label="${sortTitle('asc')}"${nameSort==='asc'?' aria-pressed="true"':''}>&#9650;</button><button type="button" data-sort="desc" title="${sortTitle('desc')}" aria-label="${sortTitle('desc')}"${nameSort==='desc'?' aria-pressed="true"':''}>&#9660;</button></span></th><th>Category</th><th>Owner</th><th>Milestone</th><th>Working version</th><th>Released</th><th>Checkout</th><th>Pending review</th><th>Requirements</th></tr></thead>`;
  table.querySelectorAll('[data-sort]').forEach(b=>b.addEventListener('click',()=>{nameSort=nameSort===b.dataset.sort?'':b.dataset.sort;renderDocuments();}));
  const body=document.createElement('tbody');
  for(const d of docs){const head=version(d,d.head),released=version(d,d.released),row=document.createElement('tr'),state=requirementsState(d);
   row.innerHTML=`<td></td><td class="repo-name" title="${esc(d.title)}">${esc(d.title)}</td><td>${esc(d.category)}</td><td>${esc(d.owner||'Unassigned')}</td><td>${esc(d.milestone||'—')}</td><td>${esc(head?.label||'—')}</td><td>${esc(released?.label||'—')}</td><td>${esc(d.checkout?.owner||'Available')}</td><td>${d.versions.filter(v=>v.status==='Candidate'&&!d.candidateDecisions[v.id]).length}</td><td></td>`;
   row.firstElementChild.appendChild(button(d.pn,()=>showDocument(d.id)));
   const cell=row.lastElementChild;
   if(state==='current')cell.textContent='Current';
   else if(state==='next-build'){cell.textContent='At next build';cell.title='Not edited: the next build regenerates it with the current requirements.';}
   else if(state==='older'){const label=document.createElement('label');label.className='repo-req-choice';label.title='Edited document with older imported requirements. Tick to write the current requirements in at the next build.';const box=document.createElement('input');box.type='checkbox';box.checked=!!d.applyRequirements;box.addEventListener('change',()=>action(()=>chooseRequirements([d.id],box.checked)));label.append(box,document.createTextNode(' Update'));cell.appendChild(label);}
   else cell.textContent='—';
   body.appendChild(row);}
  table.appendChild(body);host.appendChild(table);$('repoDocumentCount').textContent=`${docs.length} of ${program.documents.length} documents`;
  $('repoRequirementsAll').onclick=()=>action(()=>chooseRequirements(docs.filter(d=>requirementsState(d)==='older'&&!d.applyRequirements).map(d=>d.id),true));
  $('repoRequirementsNone').onclick=()=>action(()=>chooseRequirements(docs.filter(d=>requirementsState(d)==='older'&&d.applyRequirements).map(d=>d.id),false));
 }
 function renderRecords(){const host=$('repoRecords');host.replaceChildren();if(!program)return;const audit=document.createElement('details');audit.innerHTML='<summary>Recent activity</summary>';for(const event of [...program.events].reverse().slice(0,100)){const line=document.createElement('p');line.className='repo-muted';line.textContent=new Date(event.at).toLocaleString()+' · '+event.actor+' · '+event.action+' · '+JSON.stringify(event.detail);audit.appendChild(line);}host.appendChild(audit);for(const [title,kind]of [['Build snapshots','builds'],['Baselines','baselines']]){const details=document.createElement('details');details.className='repo-records';const summary=document.createElement('summary');summary.textContent=`${title} (${program[kind].length})`;details.appendChild(summary);for(const record of [...program[kind]].reverse()){const row=document.createElement('p');row.className='repo-muted';row.textContent=`${record.name} · ${record.entries.length} versions · ${new Date(record.createdAt).toLocaleString()} `;row.appendChild(button('Download exact set',()=>download(route(`/${kind}/${record.id}/download`),record.name+'.zip')));details.appendChild(row);}host.appendChild(details);}
  renderSupportRecords(host);}
 // Support records (owner, 22 November 2026): each build's record, source workbook and reports, and the copies of
 // documents a build or an Import update replaced in the user's folder. Shown only to Admins: the server refuses the
 // list to anyone else, and the section then stays hidden. The support bundle is the ZIP to send to MX Aero.
 // How a version's state reads (owner, 22 November 2026): a version waiting for a decision is "Pending review"; its
 // name is an ordinary draft name.
 function versionState(d,v){const decision=d.candidateDecisions?.[v.id];if(v.status==='Candidate')return decision?.action==='accept'?'Accepted after review':decision?.action==='reject'?'Rejected':'Pending review';if(v.acceptedFrom)return 'Draft (accepted after review)';return v.status;}
 async function renderSupportRecords(host){
  const forProgram=program?.id;let records;
  try{records=await api(route('/records'));}catch{return;}
  if(!program||program.id!==forProgram||!host.isConnected)return;
  const details=document.createElement('details');details.className='repo-records repo-support-records';
  const summary=document.createElement('summary');summary.textContent=`Support records (${records.length})`;details.appendChild(summary);
  const intro=document.createElement('p');intro.className='repo-muted';intro.textContent='Kept for problem investigation, not in the users\' folders: each build\'s record, source workbook and reports, and the copies of documents that a build or an Import update replaced. Only Admins see this section. To ask MX Aero for support, download the support bundle and send it.';details.appendChild(intro);
  const bundle=document.createElement('p');bundle.appendChild(button('Download support bundle',()=>download(route('/support-bundle'),`ActaCert_Support_Bundle_${program.prefix||program.name}.zip`)));details.appendChild(bundle);
  for(const r of records){
   const row=document.createElement('div');row.className='repo-support-record';
   const line=document.createElement('p');line.className='repo-muted';const replaced=r.files.filter(f=>f.role==='replaced').length;
   line.textContent=`${r.title} · ${new Date(r.createdAt).toLocaleString()} · ${r.actor} · ${r.files.length-replaced} record file${r.files.length-replaced===1?'':'s'}${replaced?`, ${replaced} replaced document${replaced===1?'':'s'}`:''} `;
   line.appendChild(button('Download (ZIP)',()=>download(route(`/records/${r.id}/download`),`${r.title}.zip`)));row.appendChild(line);
   const files=document.createElement('details');files.innerHTML='<summary>Files</summary>';
   for(const f of r.files){const item=document.createElement('p');item.className='repo-muted';item.textContent=`${f.name} (${Math.max(1,Math.round(f.size/1024))} KB) `;item.appendChild(button('Download',()=>download(route(`/records/${r.id}/file?name=${encodeURIComponent(f.name)}`),f.name.split('/').pop())));files.appendChild(item);}
   row.appendChild(files);details.appendChild(row);
  }
  host.appendChild(details);
 }
 async function renderRoadmap(){const host=$('repoRoadmap');if(!program){host.innerHTML='<p class="repo-empty">Load a configuration and build its documents to see document actions.</p>';return;}const pid=program.id,rows=await api(route('/roadmap'));if(program?.id!==pid)return;const q=$('repoRoadmapSearch').value.toLowerCase(),filter=$('repoRoadmapFilter').value;const selected=rows.filter(r=>[r.pn,r.title,r.owner,r.milestone].join(' ').toLowerCase().includes(q)&&(!filter||filter==='blocked'&&r.blockedBy.length||filter==='overdue'&&r.overdue||filter==='mine'&&r.owner===actor()));
  host.innerHTML='<table class="repo-table repo-roadmap-table"><thead><tr><th>Document</th><th>Owner</th><th>Target</th><th>Milestone</th><th>Status</th><th>Next action</th></tr></thead><tbody>'+selected.map(r=>`<tr><td class="repo-roadmap-doc" title="${esc(r.pn+' '+r.title)}">${esc(r.pn)} <span class="repo-roadmap-name">${esc(r.title)}</span></td><td>${esc(r.owner||'Assign owner')}</td><td>${esc(r.targetDate||'Set date')}${r.overdue?' · Overdue':''}</td><td>${esc(r.milestone||'—')}</td><td>${esc(r.status)}</td><td>${esc(r.blockedBy.length?'Waiting for '+r.blockedBy.join(', '):r.checkedOutBy?'Check-in pending: '+r.checkedOutBy:r.pendingCandidates?'Review '+r.pendingCandidates+' pending version(s)':r.status==='Released'?'Released':r.status==='Ready for release'?'Record release':'Complete preparation / review')}</td></tr>`).join('')+'</tbody></table>';
  roadmapColumns(host.querySelector('table'));
 }
 // Roadmap columns (owner, 21 November 2026): the document PN and name sit on one line, so each row stays one line
 // high; the Document column starts wide enough for the longest name (up to a limit) and Milestone starts narrow.
 // Every column can be resized by dragging the right edge of its heading (or with the arrow keys on that edge); the
 // widths are kept while the page is open and in this browser.
 let roadmapWidths=null;
 try{roadmapWidths=JSON.parse(localStorage.getItem('isaf_roadmap_columns')||'null');}catch{}
 function roadmapColumns(table){
  if(!table)return;const heads=[...table.querySelectorAll('thead th')];
  if(!Array.isArray(roadmapWidths)||roadmapWidths.length!==heads.length){
   // Measured from the text, not the layout: the table is often drawn while the Roadmap tab is hidden.
   const ctx=document.createElement('canvas').getContext('2d'),cells=[...table.querySelectorAll('td.repo-roadmap-doc')];
   const longest=Math.max(0,...cells.map(td=>{const cs=getComputedStyle(td),name=td.querySelector('.repo-roadmap-name');ctx.font=cs.font;
    return ctx.measureText(td.textContent).width+parseFloat(cs.paddingLeft||0)+parseFloat(cs.paddingRight||0)+parseFloat(name?getComputedStyle(name).marginLeft:0)||0;}));
   roadmapWidths=[Math.min(560,Math.max(280,Math.ceil(longest)+8)),170,130,110,150,260];
  }
  const group=document.createElement('colgroup');heads.forEach(()=>group.appendChild(document.createElement('col')));table.prepend(group);
  // Next action takes any width left over, so the other columns keep the widths set here.
  table.style.tableLayout='fixed';table.style.width='100%';
  const apply=()=>{const last=heads.length-1;[...group.children].forEach((col,i)=>col.style.width=i===last?'':roadmapWidths[i]+'px');table.style.minWidth=roadmapWidths.reduce((a,b)=>a+b,0)+'px';};apply();
  const keep=()=>{try{localStorage.setItem('isaf_roadmap_columns',JSON.stringify(roadmapWidths));}catch{}};
  heads.forEach((h,i)=>{const grip=document.createElement('span');grip.className='config-resizer';grip.tabIndex=0;grip.setAttribute('role','separator');grip.setAttribute('aria-orientation','vertical');grip.setAttribute('aria-label',`Resize ${h.textContent.trim()} column`);grip.setAttribute('aria-valuenow',String(Math.round(roadmapWidths[i])));
   const resize=n=>{roadmapWidths[i]=Math.max(70,Math.min(1200,Math.round(n)));apply();grip.setAttribute('aria-valuenow',String(roadmapWidths[i]));};
   grip.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();resize(roadmapWidths[i]+(e.key==='ArrowRight'?20:-20));keep();}});
   grip.addEventListener('pointerdown',e=>{e.preventDefault();const start=e.clientX,width=roadmapWidths[i];grip.setPointerCapture(e.pointerId);const move=ev=>resize(width+ev.clientX-start);const up=()=>{grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',up);grip.removeEventListener('pointercancel',up);keep();};grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',up);grip.addEventListener('pointercancel',up);});
   h.appendChild(grip);});
 }
 function dialog(title,content,{resizable=false}={}){const d=$('repoDialog');d.dataset.resizable=String(resizable);if(!resizable){d.style.removeProperty('width');d.style.removeProperty('height');}d.innerHTML=`<button type="button" class="secondary repo-close">Close</button><h3>${esc(title)}</h3><p id="repoDialogMessage" class="repo-error" role="status"></p>${content}`;d.querySelector('.repo-close').onclick=()=>d.close();if(!d.open)d.showModal();return d;}
 async function showDocument(docId){selectedDoc=docId;const d=program.documents.find(x=>x.id===docId);if(!d)return;const head=version(d,d.head),release=version(d,d.released);
  const markup=`<p class="repo-muted">Working: ${esc(head?.label)} · Released: ${esc(release?.label||'None')} · ${d.checkout?'Checked out by '+esc(d.checkout.owner):'Available'}</p>
  <form id="repoMetadata" class="repo-form"><div class="repo-grid">${['title','category','owner','reviewers','item','milestone','delivery'].map(k=>`<label>${esc({title:'Title',category:'Category',owner:'Owner',reviewers:'Reviewers',item:'Related item',milestone:'Milestone',delivery:'Delivery obligations'}[k])}<input name="${k}" value="${esc(d[k])}"></label>`).join('')}<label>Target date<input type="date" name="targetDate" value="${esc(d.targetDate)}"></label><label>Workflow<select name="workflow">${(d.workflow==='Released'?['Released']:['In preparation','In review','Ready for release']).map(v=>`<option ${d.workflow===v?'selected':''}>${v}</option>`).join('')}</select></label><label>Dependencies<select multiple name="dependencies">${program.documents.filter(x=>x.id!==d.id).map(x=>`<option value="${x.id}" ${d.dependencies.includes(x.id)?'selected':''}>${esc(x.pn+' · '+x.title)}</option>`).join('')}</select></label></div><div class="repo-toolbar"><button>Save metadata</button></div></form>
  <div id="repoDocActions" class="repo-toolbar"></div><div class="repo-section"><h4>Check in edited file</h4><form id="repoCheckin" class="repo-form"><div class="repo-grid"><label>Edited file<input type="file" name="file" required></label><label>Revision change<select name="change"><option value="minor">Next draft of current revision</option><option value="major">Start next release revision</option></select></label><label>Next release revision (optional)<input name="nextRevision" placeholder="Auto for A, B or numeric revisions"></label><label>Change summary<input name="comment" required></label></div><label class="repo-checkbox"><input type="checkbox" name="updateWordRevision" value="true" checked>Update the Word cover revision automatically</label><p id="repoRevisionPreview" class="repo-muted"></p><div class="repo-toolbar"><button ${!d.checkout||!token(d.id)?'disabled':''}>Check in</button></div></form></div>
  <h4>Version history</h4><p class="repo-muted">ActaCert updates a supported Word cover revision during check-in and release. Verify the stored document before recording release. A version generated from the template for review does not contain customer edits.</p><div id="repoVersionHistory"></div><details><summary>Baseline membership</summary><p>${esc(program.baselines.filter(b=>b.entries.some(e=>e.documentId===d.id)).map(b=>b.name).join(', ')||'None')}</p></details>`;
  const panel=dialog(d.pn+' — '+d.title,'<p class="repo-muted">Drag the lower-right corner to resize this window.</p>'+markup,{resizable:true}),actions=$('repoDocActions');
  if(head)actions.appendChild(button('Download working version',()=>download(documentLink(d,head),safeFilename(d,head))));
  if(!d.checkout)actions.appendChild(button('Check out and download',async()=>{const result=await api(route(`/documents/${d.id}/checkout`),{method:'POST',body:{actor:actor(),expectedVersion:d.head}});remember(d.id,result.token);await download(documentLink(d,result.version),safeFilename(d,result.version));await refresh(program.id);await showDocument(d.id);}));
  else if(token(d.id))actions.appendChild(button('Cancel my checkout',async()=>{await api(route(`/documents/${d.id}/cancel-checkout`),{method:'POST',body:{actor:actor(),token:token(d.id)}});remember(d.id,null);await refresh(program.id);await showDocument(d.id);}));
  if(d.checkout&&!token(d.id))actions.appendChild(button('Recover abandoned checkout',async()=>{if(!confirm('Recover this checkout only after coordinating with '+d.checkout.owner+'. Their old checkout will no longer be valid. Stored document versions remain unchanged.'))return;const reason=prompt('Reason and coordination reference:');if(!reason)return;await api(route(`/documents/${d.id}/recover-checkout`),{method:'POST',body:{actor:actor(),confirm:true,reason}});await refresh(program.id);await showDocument(d.id);}));
  if(!d.checkout&&d.workflow==='Ready for release')actions.appendChild(button('Record reviewed release',async()=>{const comment=prompt('Record the review/approval reference supporting this release. For supported Word files, ActaCert will change the cover from the draft label to the released revision.');if(!comment)return;const result=await api(route(`/documents/${d.id}/release`),{method:'POST',body:{actor:actor(),comment,expectedVersion:d.head}});await refresh(program.id);await showDocument(d.id);notify(result.revisionUpdate?.updated?`Released ${result.label}. The stored Word cover revision matches the release.`:result.revisionUpdate?.requested?`Released ${result.label}. ActaCert could not find a supported Word cover revision field; verify the document manually.`:`Released ${result.label}.`);}));
  if(!d.generationKey)actions.appendChild(button('Link to generated document',async()=>{const generationKey=prompt('Enter document code::item ID (example: PSAC::sw.firmware). Leave the item ID empty for a program-level document.');if(!generationKey)return;await api(route(`/documents/${d.id}/link`),{method:'POST',body:{actor:actor(),generationKey}});await refresh(program.id);await showDocument(d.id);}));
  const history=$('repoVersionHistory');for(const v of [...d.versions].reverse()){const row=document.createElement('p');row.className='repo-note repo-muted';row.textContent=`${v.label} · ${versionState(d,v)} · ${v.actor} · ${new Date(v.createdAt).toLocaleString()}\n${v.comment} `;row.appendChild(button('Download',()=>download(documentLink(d,v),safeFilename(d,v))));if(v.status==='Candidate'&&!d.candidateDecisions[v.id])for(const a of ['accept','reject'])row.appendChild(button(a==='accept'?'Accept as working draft':'Reject',async()=>{const comment=prompt(a==='accept'?'This version was generated for review and may not contain your edits. Enter your review reason for accepting it.':'Reason for rejecting this version:');if(!comment)return;await api(route(`/documents/${d.id}/candidate`),{method:'POST',body:{actor:actor(),versionId:v.id,action:a,expectedVersion:d.head,comment}});await refresh(program.id);await showDocument(d.id);}));history.appendChild(row);}
  $('repoMetadata').onsubmit=e=>{e.preventDefault();action(async()=>{const data=Object.fromEntries(new FormData(e.target));data.dependencies=[...e.target.elements.dependencies.selectedOptions].map(x=>x.value);data.actor=actor();if(data.workflow==='Released')delete data.workflow;await api(route(`/documents/${d.id}`),{method:'PATCH',body:data});await refresh(program.id);await showDocument(d.id);});};
  const nextMajor=value=>{if(/^\d+$/.test(value))return String(Number(value)+1);if(!/^[A-Z]+$/.test(value))return '';let n=0;for(const c of value)n=n*26+c.charCodeAt(0)-64;n++;let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;};
  const previewRevision=()=>{const form=$('repoCheckin'),change=form.elements.change.value,requiresMajor=change==='major'||head?.status==='Released';form.elements.nextRevision.disabled=!requiresMajor;const requested=form.elements.nextRevision.value.trim(),major=requiresMajor?(requested||nextMajor(head?.major||'')):head?.major;if(!major){$('repoRevisionPreview').textContent='Enter the next release revision so ActaCert can determine the new draft label.';return;}const minor=Math.max(0,...d.versions.filter(v=>v.major===major&&v.status!=='Released').map(v=>v.minor))+1,label=`${major}-draft.${minor}`,file=form.elements.file.files[0];$('repoRevisionPreview').textContent=`New repository version: ${label}. ${file&&/\.docx$/i.test(file.name)&&form.elements.updateWordRevision.checked?'ActaCert will write this label into the Word cover revision field before storing it.':'Update the revision inside the document manually.'}`;};
  for(const field of ['change','nextRevision','file','updateWordRevision'])$('repoCheckin').elements[field].addEventListener(field==='nextRevision'?'input':'change',previewRevision);previewRevision();
  $('repoCheckin').onsubmit=e=>{e.preventDefault();action(async()=>{const data=new FormData(e.target);if(!e.target.elements.updateWordRevision.checked)data.append('updateWordRevision','false');data.append('actor',actor());data.append('token',token(d.id));const result=await api(route(`/documents/${d.id}/checkin`),{method:'POST',body:data});remember(d.id,null);await refresh(program.id);await showDocument(d.id);notify(result.revisionUpdate?.updated?`Checked in as ${result.label}. The stored Word cover revision was updated automatically.`:result.revisionUpdate?.requested?`Checked in as ${result.label}. ActaCert could not find a supported Word cover revision field; verify the document manually.`:`Checked in as ${result.label}. Update the revision inside the file manually.`);});};
 }
 function safeFilename(d,v){return (d.pn+'_'+(d.code||d.title).slice(0,45)+'_Rev '+v.label+(v.filename.match(/\.[^.]+$/)?.[0]||'')).replace(/[<>:"/\\|?*]/g,'_');}
 function importDialog(){if(!program)return;dialog('Import program document',`<form id="repoImportForm" class="repo-form"><div class="repo-grid"><label>Document PN<input name="pn" required></label><label>Title<input name="title" required></label><label>Category<select name="category">${['Certification support','Engineering','Company process','Supplier','Meeting','Other'].map(v=>`<option>${v}</option>`).join('')}</select></label><label>Initial release revision<input name="major" value="A" required></label><label>Owner<input name="owner"></label><label>Milestone<input name="milestone"></label><label>File<input type="file" name="file" required></label><label>Import note<input name="comment" value="Initial import" required></label></div><p class="repo-muted">The imported file becomes a working draft. Import does not mark it approved.</p><button>Import document</button></form>`);$('repoImportForm').onsubmit=e=>{e.preventDefault();action(async()=>{const data=new FormData(e.target);data.append('actor',actor());await api(route('/documents'),{method:'POST',body:data});$('repoDialog').close();await refresh(program.id);notify('Document imported.');});};}
 function createDialog(){if(Object.keys(configDraftMods).length){notify('Save your configuration first. On Program Intake, use Save Configuration Workbook to save and load the current answers.',true);return;}const p=configData?.program||{};dialog('Create program',`<form id="repoCreateForm" class="repo-form"><div class="repo-grid"><label>Company<input name="company" value="${esc(p.customer_name)}" required></label><label>Program name<input name="name" value="${esc(p.name)}" required></label><label>Document prefix (optional)<input name="prefix" value="${esc(p.doc_prefix)}"></label></div><p class="repo-muted">Creates a saved document register for this program. It does not generate documents. When a config is loaded, Build can create this register automatically.</p><button>Create program</button></form>`);$('repoCreateForm').onsubmit=e=>{e.preventDefault();notify('');$('repoDialogMessage').textContent='';action(async()=>{const data=Object.fromEntries(new FormData(e.target));data.actor=actor();const p=await api(base+'/programs',{method:'POST',body:data});$('repoDialog').close();await refresh(p.id);try{await saveCurrentConfiguration(p.id);}catch(error){notify('Program created, but its workbook could not be connected: '+error.message,true);return;}notify(`Program created: ${p.name}. Its document register is ready. Use Build to generate documents, or Program Documents to import files.`);});};}
 function baselineDialog(){if(!program)return;dialog('Establish baseline',`<form id="repoBaselineForm" class="repo-form"><div class="repo-grid"><label>Baseline name<input name="name" placeholder="SOI1-BL-001" required></label><label>Milestone<input name="milestone" placeholder="SOI-1"></label><label>Baseline note<input name="comment" required></label></div><p class="repo-muted">Choose exact released versions. Drafts and checked-out documents cannot be baselined.</p>${program.documents.filter(d=>d.released).map(d=>`<label class="repo-checkbox"><input type="checkbox" name="document" value="${d.id}" ${d.checkout?'disabled':''}>${esc(d.pn+' · Revision '+version(d,d.released).label+' · '+d.title)}</label>`).join('')||'<p>No released documents are available.</p>'}<div class="repo-toolbar"><button>Establish immutable baseline</button></div></form>`);$('repoBaselineForm').onsubmit=e=>{e.preventDefault();action(async()=>{const fd=new FormData(e.target),entries=fd.getAll('document').map(id=>({documentId:id,versionId:program.documents.find(d=>d.id===id).released}));await api(route('/baselines'),{method:'POST',body:{name:fd.get('name'),milestone:fd.get('milestone'),comment:fd.get('comment'),entries,actor:actor()}});$('repoDialog').close();await refresh(program.id);notify('Baseline recorded. Its document versions will not change.');});};}
 $('repoImport').onclick=()=>importDialog();$('repoBaseline').onclick=()=>baselineDialog();
 $('repoControl').onclick=()=>action(async()=>{if(!program)return;const enabled=!program.underDocumentControl;const message=enabled?`Enable document control for ${program.documents.length} documents? Current versions become the starting inventory; they are not automatically approved.`:'Turn document control off? History and baselines remain protected; new builds of documents that were controlled are still saved for review (Pending review).';if(!confirm(message))return;const reason=prompt('Reason for this change:');if(!reason)return;await api(route('/control'),{method:'POST',body:{enabled,confirm:true,reason,actor:actor()}});await refresh(program.id);});
 $('repoBuildMode').onchange=()=>{$('repoAcknowledge').checked=false;renderBuildSource();};
 $('repoViewList').onclick=()=>{docView='list';renderDocuments();};$('repoViewTree').onclick=()=>{docView='tree';renderDocuments();};
 $('repoSearch').oninput=renderDocuments;$('repoRequirementsOlder').onchange=renderDocuments;$('repoCategory').onchange=renderDocuments;$('repoRoadmapSearch').oninput=()=>action(renderRoadmap);$('repoRoadmapFilter').onchange=()=>action(renderRoadmap);
 // Hosted trial: Document Control is off, so repository calls are skipped (index.html sets hostedTrial).
 const trial=()=>typeof hostedTrial!=='undefined'&&hostedTrial;
 window.repoUI={current:()=>program,showDocument:id=>showDocument(id),actor,create:()=>{if(!trial())createDialog();},invalidateSwitch(){++loadSequence;},refresh:()=>trial()?Promise.resolve():action(()=>refresh()),onTab:()=>{if(!trial())action(()=>refresh());},async forConfiguration(){if(trial())return;const data=configData?.program;if(!data)return;await refresh();const match=programs.find(p=>p.name===data.name&&p.company===data.customer_name&&p.prefix===data.doc_prefix);await loadProgram(match?.id||'');if(match)await saveCurrentConfiguration(match.id);},buildOptions(){return {programId:program?.id||'',actor:actor(),mode:$('repoBuildMode').value,acknowledge:$('repoAcknowledge').checked};},async afterBuild(result){if(trial())return;await refresh(result.programId);try{await saveCurrentConfiguration(result.programId);}catch(error){notify('Build saved; configuration connection needs attention: '+error.message,true);return;}notify(`${result.buildName}: ${result.docCount} document versions recorded.`);}};
 (window.isafEditionReady||Promise.resolve({edition:document.body.dataset.edition||'full'})).then(health=>{demoUser=health?.edition==='demo'?String(health.demoProfile?.user||''):'';if(health?.authRequired&&!$('apiKey')?.value){const editionName=health?.edition==='demo'?'Demo':'Customer';notify(`Enter the ${editionName} access key under Tools \u2192 Access key\u2026, then select a sample workbook.`);render();return;}if(trial())return;return action(()=>refresh());});
})();
