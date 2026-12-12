/* Guided intake edits the same configuration draft used by Config Data. */
(() => {
 const host=$('intakeHost');let step=0,busy=false,message='',newKind='LRU';
 const stages=['Program','Approval & Scope','People & Dates'];
 const paths={...CONFIG_APPROVAL_BASIS,MILITARY:null,OTHER:null};
 const pathLabels={TSOA:'FAA TSO authorization',TC:'Aircraft type certificate (TC)',AMENDED_TC:'Amended TC',STC:'Supplemental type certificate (STC)',AMENDED_STC:'Amended STC',SUPPLIER_TC:'Supplier support to an aircraft TC applicant',SUPPLIER_STC:'Supplier support to an aircraft STC applicant',TSOA_TC:'TSO authorization plus TC installation support',TSOA_STC:'TSO authorization plus STC installation support',ETSO:'ETSO authorization',LODA:'FAA letter of TSO design approval (foreign applicant)',PMA:'Parts manufacturer approval (PMA)',MILITARY:'Military airworthiness approval',OTHER:'Other — describe in survey notes'};
 const intakeMeta={
 cage_code:['CAGE Code','Five-character Commercial and Government Entity code for the legal company, when assigned. A non-U.S. organization may use an NCAGE. Used on generated document covers; it is never part of a document PN.'],
 company_address:['Company Address','Legal or controlled program address used with the company identity on generated document covers.'],
 approval_path:['Approval Path','Select the approval or support package your company is preparing. Program Type defines the product boundary; Approval Path defines the approval sought. Only the paths that fit the Program Type are listed (an LRU or System supplier does not hold an aircraft TC; an Aircraft program does not use TSO, PMA or supplier-support paths).'],
 include_scp:['Supplier Certification Plan','Suppliers to a TC or STC applicant: Yes makes the program-level plan the Supplier Certification Plan (your commitment dates and the customer gates they lead); No puts those dates in the PSAC and PHAC. Blank: Yes for a System or LRU program.'],
 customer_pscp_number:['Customer / Installer PSCP Number','Document number of the customer\'s or installer\'s PSCP, listed in the reference tables.'],
 customer_pscp_revision:['Customer / Installer PSCP Revision','Revision of that PSCP.'],
 include_pmp:['Program Management Plan','Yes when a customer statement of work or prime contract calls for a Program Management Plan (business and contractual execution plan, integrated master schedule; internal, never submitted to the authority). Default No.'],
 separate_cdp:['Separate Certification Data Plan','Select Yes only when your company or the aircraft applicant requires a separate controlled plan for certification-data ownership, delivery, configuration and submission status. Select No when this information is managed in the Certification Plan, PSCP, compliance matrix or document register.'],
 installation_applicant:['Aircraft Applicant / Integrator','Company responsible for the aircraft TC/STC or installation approval. Used to plan the interface and delivery responsibilities.'],
 installation_basis:['Aircraft Certification Basis / Allocation Reference','Record the aircraft certification basis and the document allocating requirements to your product. This intake record does not establish approval.'],
 aircraft_name:['Aircraft Name (if available)','The aircraft the product will be installed on, when known. Optional. Documents say "as installed on the <aircraft>" only when it is filled in.'],
 product_description:['Product Function And Boundary','Describe what the product does, what is included and which installation responsibilities are outside your scope.'],
 software_scope:['Software In Scope','Whether airborne software lifecycle data are part of this program. Add every applicable software item in the next step.'],
 hardware_scope:['Hardware In Scope','Whether airborne electronic hardware lifecycle data are part of this program. Add every applicable hardware item in the next step.'],
 supplier_scope:['External Suppliers In Scope','Whether outside organizations supply development work, hardware, software or lifecycle evidence for this program.'],
 supplier_scope_basis:['Supplier Work Share Definition','Describe whether percentages measure engineering hours, contract value or another quantity. Use the same stated basis when comparing suppliers.'],
 oversight_plan:['Supplier Oversight And Authority Coordination','Record proposed reviews, data access, foreign-site coordination and questions for the certification lead. ActaCert does not calculate FAA level of involvement.'],
 authority_project_reference:['Authority Project Reference','Project identifier assigned by the authority, when available. Retained with the intake planning record.'],
 export_jurisdiction:['Export Control Jurisdiction','The country whose export-control law governs the technical data, normally where your company is. It chooses the export-control paragraph on the document covers; blank means United States. Choose the United States paragraph for data not subject to a license only if your company\'s classification says so. ActaCert prints the paragraph you choose; it does not classify items or determine export authorization.'],
 export_legend:['Custom Export Legend','With Export Control Jurisdiction Custom: your company\'s export-control paragraph, printed on the document covers after the export classification. Leave blank to print the classification alone.'],
 doa_reference:['DOA Approval Number','EASA programs: the applicant\'s Design Organisation Approval number (for example EASA.21J.123), or the reference of its alternative procedures to DOA. Printed in the certification liaison sections of the plans.'],
 production_quality_plan:['Production And Quality Arrangements','Identify manufacturing sites, quality-system ownership and the applicable quality manual or planned evidence.'],
 application_records_plan:['Application And Approval Records Plan','Identify the application, conformance and delegated approval records agreed with the certification lead. Issued FAA/designee records must be obtained and imported through the program register.'],
 survey_owner:['Intake Owner','Person who coordinates completing this configuration and resolving its open items. When you mark a field TBD, ActaCert records this name as the owner of that open decision, so every TBD has someone accountable. Not an app login or approval signature, and not printed in generated documents.'],
 survey_notes:['Intake Notes','Working notes for this configuration: assumptions, open scope questions and the references used to answer them. When you mark an optional field Not applicable, ActaCert adds the field name and your reason here, so the decision stays on record. Not printed in generated documents.'],
 country:['Supplier Home Country','Country where the supplier organization is based. Work locations may differ; record them separately.'],
 work_countries:['Countries Where Work Is Performed','List the actual development, verification, manufacturing and lower-tier work locations relevant to this supplier.'],
 outside_us_percent:['Work Outside The US (%)','Estimate the percentage of this supplier’s scoped work performed outside the United States, from 0 to 100. State the measurement basis and source; this is not an FAA involvement score.'],
 percentage_basis:['Percentage Basis And Source','Explain whether the work share is based on engineering hours, value or another quantity, and record the source/date of the estimate.'],
 oversight_notes:['Supplier Oversight Notes','Record site access, evidence access, lower-tier suppliers and coordination needs for review by the certification lead.']
 };
 Object.entries(intakeMeta).forEach(([key,[label,desc]])=>{FIELD_META[key]={label,desc};CONFIG_FIELD_HELP[key]=desc;});
 FIELD_META.approval_path={...FIELD_META.approval_path,options:['',...Object.keys(paths)],optionLabels:pathLabels};
 for(const key of ['software_scope','hardware_scope','supplier_scope','separate_cdp'])FIELD_META[key]={...FIELD_META[key],options:['','Yes','No']};
 FIELD_META.export_jurisdiction={...FIELD_META.export_jurisdiction,options:['','US','US_NLR','EU','UK','CUSTOM'],optionLabels:{'':'United States (default)',US:'United States',US_NLR:'United States, no license required',EU:'European Union',UK:'United Kingdom',CUSTOM:'Custom paragraph'}};
FIELD_META.fdal={label:'FDAL',options:['','A','B','C','D','E']};FIELD_META.idal_max={label:'Maximum IDAL',options:['','A','B','C','D','E']};
 const templates={
 systems:{id:'',name:'',pn:'',pn_dash:'',short_name:'',function_summary:'',fdal:'',idal_max:'',software_item_count:'',hardware_item_count:'',primary_supplier:'',ata_chapter:'',unit_type:'',parent_unit:'',tso_numbers:'',modification_standard:'',unit_weight:'',unit_dimensions:'',time_rating:'',radio_transmitter:'',pressure_loads:'',measuring_accuracy:''},
 software_items:{id:'',name:'',pn:'',pn_dash:'',parent_system:'',dal:'',supplier:'',language:'',loc_estimate:'',formal_methods:false,multicore:false,notes:'',additional_documents:'',software_control_category:'',worst_case_severity:'',ata_chapter:'',plans_scope:''},
 hardware_items:{id:'',name:'',pn:'',pn_dash:'',parent_system:'',dal:'',supplier:'',technology:'',complexity:'',notes:'',language:'',additional_documents:'',do160_applies:false,ata_chapter:'',plans_scope:''},
 suppliers:{id:'',name:'',role:'',items_delivered:[],highest_dal:'',cert_lead_name:'',cert_lead_email:'',flow_down_signed:'No',flow_down_date:'',country:'',work_countries:'',outside_us_percent:'',percentage_basis:'',oversight_notes:''},
 tools:{id:'',name:'',vendor:'',intended_use:'',lifecycle_data_affected:'',qualification_required:false,tql:'',qualification_status:''}
 };
 for(const section of ['environmental_baseline','environmental_flow_down','program_milestones'])templates[section]=Object.fromEntries(ENGINEERING_FIELDS[section].fields.map(f=>[f.key,f.key==='tested'?false:'']));
 const clone=x=>JSON.parse(JSON.stringify(x));
 const unresolved=path=>openDecisionList().some(d=>d.path===path);
 function mark(path,yes){if(yes&&unresolved(path))return;const list=openDecisionList().filter(d=>d.path!==path);if(yes){const m=/^(\w+)\[(\d+)\]/.exec(path);list.push({path,item_id:m?String(configData[m[1]]?.[Number(m[2])]?.id||''):'',owner:configData.intake?.survey_owner||'',target_date:''});}commitOpenDecisions(list);}
 function put(path,value){const parts=path.replace(/\[(\d+)\]/g,'.$1').split('.');let o=configData;for(const k of parts.slice(0,-1))o=o[k]??={};o[parts.at(-1)]=value;configDraftMods[path]=value;mark(path,false);}
 function button(text,fn,secondary=true){const b=document.createElement('button');b.type='button';b.className=secondary?'secondary':'';b.textContent=text;b.disabled=busy;b.onclick=fn;return b;}
 function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;}
 function field(path){
  const key=path.split('.').at(-1),required=configRequired(path),value=configAt(path),pending=unresolved(path);
  const box=node('div','intake-field');box.dataset.unresolved=String(pending);
  // Company Address and Company Logo Path take a full row each, so the logo path sits directly under the address (owner, 29 November 2026).
  if(path==='intake.company_address'||path==='program.logo_path')box.style.gridColumn='1 / -1';
  const heading=node('div','intake-field-heading'),id='intake-field-'+path.replace(/[^a-z0-9]/gi,'_'),label=node('label','',({'program.name':'Program Name','program.short_name':'Program Short Name','program.doc_prefix':'Document Prefix'}[path]||configLabel(key,path)));label.htmlFor=id;
  if(required)heading.appendChild(node('span','required-marker','*'));heading.appendChild(label);
  // Contextual guidance belongs in the field it is about, on demand. It used to be one floating
  // paragraph under the whole card, detached from the fields that trigger it and on screen for
  // every program, which is how guidance stops being read.
  let info=makeInfoBtn(key,getFieldMeta(key,path.split('.')[0]),path).replaceAll('pop-','intake-pop-');
  const contextNote=path==='program.target_authority_primary'?authorityNote():path==='intake.approval_path'?approvalPathNote():path==='program.export_control_marking'?EXPORT_MARKING_HINT[exportJurisdictionOf()][1]:'';
  if(contextNote)info=info.replace(/(<\/div>\s*<\/span>)$/,'<p class="popover-note">'+escapeHtml(contextNote)+'</p>$1');
  heading.insertAdjacentHTML('beforeend',info);box.appendChild(heading);
  const control=node('div');control.innerHTML=makeValueCell(key,value,path.slice(0,path.lastIndexOf('.'))).replace(/^<td>|<\/td>$/g,'');
  let input=control.querySelector('input,select,textarea');
  // Every notes or free-text answer is a textarea, so all of them can be dragged taller the way the
  // address field could (owner, 16 November 2026). The second list is CONFIG_LONG_FIELDS, kept in
  // step with the config tabs' own idea of a long field.
  const FREE_TEXT=new Set(['product_description','installation_basis','oversight_plan','production_quality_plan',
   'application_records_plan','survey_notes','oversight_notes','percentage_basis','supplier_scope_basis',
   'function_summary','notes','distribution_statement','independence_description','company_address',
   'additional_documents','intended_use','lifecycle_data_affected','particular_risks','items_delivered',
   'work_countries','description','justification','rationale','export_control_notes','retention_notes','export_legend']);
  // The address and the distribution statement open at one line: both were three rows of mostly
  // empty box. They still drag taller, and a long value scrolls rather than being cut off.
  const ONE_LINE=new Set(['company_address','distribution_statement']);
  if(FREE_TEXT.has(key)&&input.tagName!=='TEXTAREA'){
   const area=document.createElement('textarea');area.dataset.path=input.dataset.path;area.value=input.value;
   area.rows=ONE_LINE.has(key)?1:3;input.replaceWith(area);input=area;
  }
  // A long field now arrives from makeValueCell already a textarea, at the one row a table row can
  // afford. The intake has the space, so it opens at three unless it is one of the two the owner
  // asked to start at one line.
  if(input.tagName==='TEXTAREA')input.rows=ONE_LINE.has(key)?1:3;
  input.id=id;input.setAttribute('aria-required',String(required));if(key==='id')input.readOnly=true;
  if(key==='cage_code'){input.maxLength=5;input.pattern='[A-Za-z0-9]{5}';input.placeholder='Example: 1AB23';input.addEventListener('input',()=>{input.value=input.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5);});}
  if(pending){if(input.tagName==='SELECT'){input.prepend(new Option('To Be Determined',''));input.value='';}else{input.value='';input.placeholder='To Be Determined';}}
  // No "To Be Determined" hint beside the buttons: the button already reads "Undo TBD", the input
  // carries the placeholder and the field carries the amber unresolved border, so a fourth copy on
  // the title row said nothing and was the widest thing competing with the label (owner,
  // 15 November 2026).
  const actions=node('div','intake-field-actions');
  if(key!=='id'&&input.dataset.derived!=='approval-path')actions.appendChild(button(pending?'Undo TBD':'TBD',()=>{mark(path,!pending);render();}));
  if(pending&&!required&&!CONFIG_BOOLEAN_KEYS.has(key))actions.appendChild(button('Not applicable',()=>{
   const reason=prompt('Reason this field does not apply:');if(!reason?.trim())return;
   put(path,'');put('intake.survey_notes',(configData.intake?.survey_notes||'')+'\n'+configLabel(key,path)+': Not applicable — '+reason.trim());render();
  }));
  // The actions sit on the title row, right justified, not under the input. Under it they read as
  // a control belonging to the next field down, and on a three-column grid they pushed every
  // neighbouring field out of alignment (owner, 15 November 2026). .intake-field-actions carries
  // margin-left:auto, so the heading's flex row does the justification.
  heading.appendChild(actions);
  input.addEventListener('input',()=>{
   if(input.value===''){if(required||pending)mark(path,true);else applyConfigInput(input);}
   else{applyConfigInput(input);mark(path,false);}
   box.dataset.unresolved=String(unresolved(path));
   message='Unsaved intake changes.';updateProgress();
  });
  if(path==='intake.approval_path')input.addEventListener('change',()=>{syncApprovalBasis();render();});
  if(path==='intake.export_jurisdiction')input.addEventListener('change',render);
  if(path==='program.export_control_marking'&&!pending){const j=exportJurisdictionOf();input.placeholder=EXPORT_MARKING_HINT[j][0];
   // The chooser opens the list of the jurisdiction (U.S. ECCNs, EU or UK dual-use entries); none for Custom.
   const pick=control.querySelector('[data-eccn-picker]'),list=window.exportControlList?.(j);if(pick){pick.hidden=!list;if(list)pick.textContent=list.button;}}
  if(path==='program.target_authority_primary'||path==='program.target_authority_secondary')input.addEventListener('change',render);
  if(path==='program.type'||/^intake\.(software|hardware|supplier)_scope$/.test(path))input.addEventListener('change',render);
  box.append(control);return box;
 }
 function card(title,fields,note){
  const c=node('section','intake-card');c.appendChild(node('h3','',title));
  if(note)c.appendChild(node('p','hint intake-section-note',note));
  const grid=node('div','intake-grid');
  fields.forEach(path=>grid.appendChild(field(path)));
  c.appendChild(grid);return c;
 }
 function progress(){const all=configFields().filter(f=>configRequired(f.path));const missing=all.filter(f=>unresolved(f.path)||String(configAt(f.path)??'').trim()==='');return {all,missing};}
 function updateProgress(){const el=$('intakeProgress');if(!el)return;const {all,missing}=progress();el.textContent=`${all.length-missing.length} of ${all.length} required configuration fields entered · ${openDecisionList().length} TBD decisions. Review the values before building.`;}
 // Split in two so each note sits in the info box of the field it is about: which authorities
 // are in scope belongs to Primary Authority, what the approval path implies belongs to
 // Approval Path. Both are reached on demand rather than printed under the card.
 function authorityNote(){const p=configData.intake?.approval_path||'',primary=configData.program?.target_authority_primary||'',secondary=configData.program?.target_authority_secondary||'';
 if(primary==='FAA'&&secondary!=='EASA'&&p!=='ETSO')return 'FAA-only scope: EASA certification rules and guidance are not applicable unless EASA approval or validation is also sought, or a contract/customer or installation requirement calls for them. RTCA standards may also carry EUROCAE ED identifiers; those are counterpart standard references, not a separate EASA approval requirement. For a TSO article, record installation approval separately because a TSO authorization alone does not approve installation.';
 if(p==='ETSO'||primary==='EASA'||secondary==='EASA')return 'EASA/ETSO requirements apply to the extent the program seeks EASA approval or validation. Record any FAA approval or validation separately and confirm the authority-specific basis and evidence with your certification lead.';
 return '';}
 // Export control (owner, 8 December 2026): the jurisdiction comes first and sets what the marking below it is; the
 // custom paragraph shows only with Custom. The examples are suggestions in the box, never filled in for the user:
 // the customer chooses its own classification (contract term 5.6).
 function exportJurisdictionOf(){return String(configData.intake?.export_jurisdiction||'').trim().toUpperCase()||'US';}
 const EXPORT_MARKING_HINT={
  US:['Example: EAR99, ECCN 7E994 or USML Category XI(d)','United States: enter the ECCN, EAR99 or USML category your company assigned to the document contents.'],
  US_NLR:['Example: EAR99 or Not Export Controlled','United States, no license required: enter the classification that makes no license necessary, such as EAR99 or Not Export Controlled.'],
  EU:['Example: Not listed, or Annex I entry 7E001','European Union: enter the Regulation (EU) 2021/821 Annex I entry, or Not listed.'],
  UK:['Example: Not listed, or control list entry 7E001','United Kingdom: enter the UK control list rating, or Not listed.'],
  CUSTOM:['Your company\u2019s classification','Custom: enter your company\u2019s classification; your own paragraph goes in Custom Export Legend below.'],
 };
 function approvalPathNote(){const p=configData.intake?.approval_path||'';
 if(!p)return 'Choose the approval path separately from Aircraft, System or LRU. Your certification lead confirms the applicable basis, data and authority involvement.';
 if(p==='MILITARY')return 'Record the service airworthiness authority, military certification basis and agreed tailoring. This choice preserves the basis already entered; it does not apply civil FAA TSO requirements.';
 if(/TSOA|LODA/.test(p))return 'This profile records the article authorization and any aircraft installation work separately. Review the exact TSO, application data, production/quality evidence and installation limitations with your certification lead.';
 if(/TC|STC/.test(p))return 'Record the aircraft applicant and allocated requirements. The evidence package must follow the aircraft certification basis and the agreed supplier responsibilities.';
 return 'Record the agreed approval basis and application evidence with your certification lead. The profile is a planning input; it does not validate a complete submission package.';}
 function sectionRows(section,title){
  const c=node('section','intake-card'),head=node('div','intake-item-title');head.appendChild(node('h3','',title));head.appendChild(button('Add '+({'Environmental Evidence':'Evidence Row','Environmental Requirements':'Requirement Row'}[title]||title.replace(/s$/,'')),()=>addRow(section)));c.appendChild(head);
  const rows=configData[section]||[];
  if(!rows.length)c.appendChild(node('p','hint','No items entered. Add applicable items, or record No in the scope question.'));
  rows.forEach((item,i)=>{const sub=node('details','intake-card');sub.open=true;const summary=node('summary','intake-item-summary'),label=node('span','intake-item-summary-label',`${i+1}. ${item.name||(item.hw_id?item.hw_id+' / Section '+item.section:'New item')}${item.pn?' · '+item.pn:''}`),removeLabel=section==='suppliers'?'Remove this Supplier':section.startsWith('environmental_')?'Remove this Row':'Remove this Item',remove=makeRowIconButton('remove',removeLabel);remove.disabled=busy;remove.classList.add('intake-item-remove');remove.setAttribute('aria-label',`${removeLabel.replace('Remove this ','Remove ')}: ${item.name||item.id||'item'}`);remove.onclick=e=>{e.preventDefault();e.stopPropagation();if(!busy)removeRow(section,i);};summary.append(label);
   // Duplicate is offered where rows have an id of their own; environmental rows have none.
   const actions=node('div','intake-item-actions row-icon-group');
   if(!section.startsWith('environmental_')){
    // Duplicate and Remove are picture buttons beside each other (owner, 19 November 2026).
    const dup=makeRowIconButton('duplicate','Duplicate: copy this item\u2019s details into a new one. The copy gets its own ID and an empty PN.');
    dup.disabled=busy;dup.classList.add('intake-item-duplicate');
    dup.setAttribute('aria-label',`Duplicate ${item.name||item.id||'item'}`);
    dup.onclick=e=>{e.preventDefault();e.stopPropagation();if(!busy)duplicateRow(section,i);};
    actions.append(dup);
   }
   actions.append(remove);summary.classList.add('has-actions');sub.append(summary,actions);
   const grid=node('div','intake-grid');Object.keys({...templates[section],...item}).filter(k=>k!=='flow_down_letter_signed'&&!['software_control_category','worst_case_severity'].includes(k)||String(configData.program.cert_regime).startsWith('MILITARY')&&['software_control_category','worst_case_severity'].includes(k)).forEach(k=>grid.appendChild(field(`${section}[${i}].${k}`)));
   sub.appendChild(grid);c.appendChild(sub);
  });return c;
 }
 function refreshConfig(){if(typeof renderConfigTabs==='function'&&document.getElementById('configTabContent')?.offsetParent)renderConfigTabs();}
 function syncAll(){for(const section of Object.keys(configDraftMods._intakeRows||{}))syncRows(section);}
 function syncRows(section){
  configDraftMods._intakeRows??={};configDraftMods._intakeRows[section]=clone(configData[section]);
  for(const k of Object.keys(configDraftMods))if(k.startsWith(section+'['))delete configDraftMods[k];
 }
 function addRow(section,preset={}){const rows=configData[section]??=[];
  // Licensed unit caps (Customer app): refuse a System or LRU the license does not allow.
  if(section==='systems'&&typeof window.unitCapBlock==='function'){const why=window.unitCapBlock(preset.unit_type);if(why){message=why;render();return why;}}
 const limit={systems:25,software_items:55,hardware_items:55,suppliers:45,tools:55,environmental_baseline:495,environmental_flow_down:495,program_milestones:495}[section];if(rows.length>=limit){message='This workbook supports at most '+limit+' rows for this section.';render();return message;}
  // A new LRU's ID starts LRU.item_ (owner, 19 November 2026); a System keeps sys.item_.
  let n=1,prefix=section==='systems'&&String(preset.unit_type||'').toUpperCase()==='LRU'?'LRU':{systems:'sys',software_items:'sw',hardware_items:'hw',suppliers:'sup',tools:'tool'}[section],id;do{id=prefix+'.item_'+String(n++).padStart(3,'0');}while(rows.some(r=>r.id===id));
  // preset: values the new row starts with, e.g. unit_type when the System/LRU tab asked which to add.
  rows.push({...clone(templates[section]),...(!section.startsWith('environmental_')?{id}:{}),...preset});syncRows(section);const i=rows.length-1;
  for(const k of Object.keys(rows[i]))if(k!=='id'&&configRequired(`${section}[${i}].${k}`)||CONFIG_BOOLEAN_KEYS.has(k))mark(`${section}[${i}].${k}`,true);
  message='New item added. Enter its company-controlled PN and applicable details.';render();refreshConfig();return '';
 }
 // Duplicate a card (owner, v5.3.40): everything that saves typing is copied - parent system, DAL,
 // supplier, language, notes - while the two fields that must be unique are not. The id is derived
 // from the source so the pair is recognizable, and the PN is cleared because it is company
 // controlled and no two items may share one. The copy is appended rather than inserted, so the
 // indexes of existing rows, and the open-decision paths that reference them, do not move.
 function duplicateRow(section,index){
  const rows=configData[section]||[],source=rows[index];
  if(!source)return '';
  const limit={systems:25,software_items:55,hardware_items:55,suppliers:45,tools:55}[section];
  if(limit&&rows.length>=limit){message='This workbook supports at most '+limit+' rows for this section.';render();return message;}
  if(section==='systems'&&typeof window.unitCapBlock==='function'){const why=window.unitCapBlock(source.unit_type);if(why){message=why;render();return why;}}
  const copy=clone(source);
  const base=String(source.id||'').trim();
  if(base){let id=base+'_copy',n=2;while(rows.some(r=>r.id===id))id=base+'_copy'+(n++);copy.id=id;}
  else{let n=1,prefix=section==='systems'&&String(source.unit_type||'').toUpperCase()==='LRU'?'LRU':{systems:'sys',software_items:'sw',hardware_items:'hw',suppliers:'sup',tools:'tool'}[section],id;
   do{id=prefix+'.item_'+String(n++).padStart(3,'0');}while(rows.some(r=>r.id===id));copy.id=id;}
  if('pn' in copy)copy.pn='';
  if(copy.name)copy.name=String(copy.name)+' (copy)';
  rows.push(copy);syncRows(section);
  const i=rows.length-1;
  // Only the PN was cleared, so only the PN is unresolved. Everything else carries the source's
  // value and its resolved state; marking it all would hand the owner a page of false findings.
  if('pn' in copy)mark(`${section}[${i}].pn`,true);
  message=`Copied ${source.name||source.id||'the row'} as ${copy.id}. Give it its own PN and name before building.`;
  render();refreshConfig();return '';
 }
 // Reorder rows (owner, 6 December 2026: program milestones). The whole table is saved in its new order; open
 // decisions that name a row follow it.
 function reorder(section,order){
  const rows=configData[section]||[];if(order.every((from,to)=>from===to))return false;
  configData[section]=order.map(i=>rows[i]);syncRows(section);
  const where=new Map(order.map((from,to)=>[from,to]));
  if(typeof openDecisionList==='function'&&typeof commitOpenDecisions==='function'&&openDecisionList().length){
   commitOpenDecisions(openDecisionList().map(d=>{const m=new RegExp('^'+section+'\\[(\\d+)\\]').exec(d.path);return m&&where.has(Number(m[1]))?{...d,path:d.path.replace('['+m[1]+']','['+where.get(Number(m[1]))+']')}:d;}));
  }
  render();refreshConfig();return true;
 }
 function moveRow(section,index,by){
  const rows=configData[section]||[],to=index+by;if(!rows[index]||to<0||to>=rows.length)return '';
  const order=rows.map((_,i)=>i);order.splice(index,1);order.splice(to,0,index);
  reorder(section,order);return `Moved ${rows[index]?.milestone||rows[index]?.name||rows[index]?.id||'the row'} ${by<0?'up':'down'}.`;
 }
 function sortMilestonesByDate(){
  const rows=configData.program_milestones||[];
  const day=r=>{const v=String(r?.target_date||'').trim();return /^\d{4}-\d{2}-\d{2}$/.test(v)?v:'';};
  const order=rows.map((_,i)=>i).sort((a,b)=>{const x=day(rows[a]),y=day(rows[b]);if(x&&y)return x<y?-1:x>y?1:a-b;if(x)return -1;if(y)return 1;return a-b;});
  const undated=order.filter(i=>!day(rows[i])).length;
  return reorder('program_milestones',order)?`Milestones sorted by target date.${undated?` ${undated} without a date kept their order at the end.`:''}`:'The milestones are already in date order.';
 }
 // options.confirmed: the caller has already asked (the Diagram's delete dialog, graphical builder chunk 6).
 function removeRow(section,index,options={}){
  const item=configData[section][index];if(!item)return;if(!options.confirmed&&!confirm('Remove '+(item.name||item.id)+' from this configuration draft? Review any references to its ID. Stored documents are retained.'))return;
  configData[section].splice(index,1);syncRows(section);
  const decisions=openDecisionList().filter(d=>!d.path.startsWith(`${section}[${index}].`)).map(d=>{const m=new RegExp('^'+section+'\\[(\\d+)\\]').exec(d.path);return m&&Number(m[1])>index?{...d,path:d.path.replace('['+m[1]+']','['+(Number(m[1])-1)+']')}:d;});commitOpenDecisions(decisions);render();refreshConfig();
 }
 async function responseData(r){const data=await r.json();if(!r.ok)throw Error(data.error+(data.detail?'\n'+data.detail:''));return data;}
 function fileOf(result){const bytes=Uint8Array.from(atob(result.workbook),c=>c.charCodeAt(0));return new File([bytes],result.filename,{type:result.mime});}
 function workbookName(value,fallback='Program_Config.xlsx'){
  let name=String(value||'').trim().split(/[\\/]/).pop().replace(/[<>:"/\\|?*\x00-\x1f]/g,'_');
  if(!name)name=fallback;if(!/\.xlsx$/i.test(name))name+='.xlsx';return name;
 }
 // Hosted sites have no Save As window on the server: the browser saves the workbook on the user's computer.
 async function browserDestination(suggested){
  if(window.showSaveFilePicker){
   try{const handle=await window.showSaveFilePicker({suggestedName:suggested,types:[{description:'Excel workbook',accept:{'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]});return {download:true,handle,name:workbookName(handle.name,suggested)};}
   catch(error){if(error?.name==='AbortError')return null;}
  }
  const name=prompt('Save the configuration workbook as (it downloads to your computer):',suggested);
  return name&&name.trim()?{download:true,name:workbookName(name.trim(),suggested)}:null;
 }
 async function deliverWorkbook(file,destination){
  const named=new File([file],destination.name,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  if(destination.handle){const writer=await destination.handle.createWritable();await writer.write(named);await writer.close();}
  else{const url=URL.createObjectURL(named),a=document.createElement('a');a.href=url;a.download=named.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
  return named;
 }
 // A browser Save As window creates the file when the name is chosen. If the save then fails, remove that
 // file while it is still empty, so an empty "workbook" is not left on the computer.
 async function discardEmptyDestination(destination){try{if(destination?.handle&&!destination.overwrite&&(await destination.handle.getFile()).size===0)await destination.handle.remove?.();}catch{}}
 // saveAs false (the Save Configuration Workbook buttons): write over the loaded workbook when ActaCert knows where it is
 // (workbookTarget, index.html), with no Save As window (owner, 21 November 2026). saveAs true (File → Save
 // Configuration…), or nothing known yet: ask for the name and folder.
 async function chooseWorkbookDestination(saveAs){
  const known=!saveAs&&typeof workbookTarget!=='undefined'?workbookTarget:null;
  if(known?.target)return {target:known.target,name:known.name,overwrite:true};
  if(known?.handle){
   // A browser asks once per visit before a site may write to a file it opened.
   let allowed='prompt';try{allowed=await known.handle.queryPermission?.({mode:'readwrite'})||'granted';if(allowed!=='granted')allowed=await known.handle.requestPermission({mode:'readwrite'});}catch{}
   if(allowed==='granted')return {download:true,handle:known.handle,name:known.handle.name,overwrite:true};
  }
  const prefix=String(configData?.program?.doc_prefix||'Program').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,60)||'Program';
  const suggested=workbookName(selectedFile?.name||selectedDemoPath?.split('/').pop(),prefix+'_Config.xlsx');
  if(typeof isHostedService!=='undefined'&&isHostedService)return browserDestination(suggested);
  const response=await fetch('/api/config-save-as?name='+encodeURIComponent(suggested),{headers:authHeaders()});
  const result=await response.json().catch(()=>({error:'The Save As response could not be read.'}));
  if(!response.ok||result.error)throw Error(result.error||'Save As could not be opened.');
  return result.cancelled?null:{token:result.token,name:workbookName(result.filename,suggested)};
 }
 async function writeWorkbook(file,destination){
  if(destination.download)return deliverWorkbook(file,destination);
  const named=new File([file],destination.name,{type:file.type||'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),body=new FormData();
  body.append('workbook',named);if(destination.target)body.append('target',destination.target);else body.append('token',destination.token);
  const response=await fetch('/api/config-save-file',{method:'POST',headers:authHeaders(),body});
  const result=await response.json().catch(()=>({error:'The saved-workbook response could not be read.'}));
  if(!response.ok||result.error)throw Error(result.error||'The configuration workbook could not be saved.');
  destination.saved=result.target||null;
  return new File([named],result.filename,{type:named.type});
 }
 // Where the saved workbook lives, so the next save writes over it.
 const savedTarget=(destination,saved)=>destination.handle?{handle:destination.handle,name:saved.name}:destination.saved?{target:destination.saved,name:saved.name}:null;
 // Program types this app may start: all three, or those of the customer's license (licensedProgramTypes), or the
 // one Program Type the license fixes (licensedValues). Both come from index.html.
 function allowedKinds(){
  const fixed=typeof licensedValues!=='undefined'&&licensedValues['program.type']?String(licensedValues['program.type']).toUpperCase():'';
  if(fixed)return [fixed];
  return typeof licensedProgramTypes!=='undefined'&&licensedProgramTypes.length?licensedProgramTypes.map(t=>String(t).toUpperCase()):['AIRCRAFT','SYSTEM','LRU'];
 }
 const kindLabel=t=>t==='LRU'?'LRU':configTitle(t.toLowerCase());
 function kindDialog(){
  let d=document.getElementById('intakeKindDialog');if(d)return d;
  d=document.createElement('dialog');d.id='intakeKindDialog';d.style.cssText='margin:auto;width:min(560px,92vw);box-sizing:border-box;border:1px solid #c7d2df;border-radius:8px;padding:1.3rem 1.4rem;';d.setAttribute('aria-labelledby','intakeKindTitle');
  d.innerHTML='<h3 id="intakeKindTitle" style="margin:0 0 .5rem">Start a new program intake</h3>'
   +'<p class="hint" id="intakeKindPrompt" style="margin:0 0 .4rem">Choose the program type for the new, blank configuration.</p>'
   +'<p class="hint" id="intakeKindReplace" style="margin:0 0 .9rem">The configuration loaded now is replaced in this browser: save any edits first. Its saved workbook and its program register are kept.</p>'
   +'<div id="intakeKindButtons" role="group" aria-label="Program type" style="display:flex;gap:.5rem;flex-wrap:wrap">'
   +['AIRCRAFT','SYSTEM','LRU'].map(t=>`<button type="button" class="secondary" data-intake-kind="${t}">${kindLabel(t)}</button>`).join('')+'</div>'
   +'<div id="intakeKindWorking" hidden role="status" aria-live="polite"><p style="margin:.2rem 0 .6rem"></p><progress style="width:100%"></progress></div>';
  // No Cancel button (as on the Add Item chooser): Escape or a click outside the window closes it, except while
  // the configuration is being created.
  d.addEventListener('click',e=>{if(busy)return;const b=e.target.closest('[data-intake-kind]');if(b){newKind=b.dataset.intakeKind;start(true);return;}if(e.target===d)d.close();});
  d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  document.body.appendChild(d);return d;
 }
 // With a program loaded, the inline type picker is not shown (one Program Type per program, owner 16 November
 // 2026), so Start New Intake and File → New Program Intake always ask for the new program's type here. An app
 // licensed for one program type has nothing to choose: with nothing loaded it starts at once; with a program
 // loaded it only asks to replace it (owner, 19 November 2026).
 function chooseKind(){
  if(busy)return;
  const allowed=allowedKinds(),only=allowed.length===1?allowed[0]:'';
  if(only&&!configData){newKind=only;start(true);return;}
  const d=kindDialog();
  d.querySelector('#intakeKindWorking').hidden=true;d.querySelector('#intakeKindButtons').style.display='flex';
  d.querySelector('#intakeKindPrompt').hidden=!!only;
  d.querySelector('#intakeKindReplace').hidden=!configData;
  d.querySelectorAll('[data-intake-kind]').forEach(b=>{const t=b.dataset.intakeKind,ok=allowed.includes(t);
   b.hidden=!!only&&!ok;b.disabled=!ok;b.textContent=only?`Start a new ${kindLabel(t)} intake`:ok?kindLabel(t):kindLabel(t)+' (not licensed)';});
  if(!d.open)d.showModal();(d.querySelector(`[data-intake-kind="${newKind}"]:not(:disabled)`)||d.querySelector('[data-intake-kind]:not(:disabled)'))?.focus();
 }
 async function start(chosen){
  if(busy)return;
  if(chosen!==true){chooseKind();return;}
  // Creating the blank configuration takes a moment (longer on a hosted app), so the window says so until it is done.
  const d=kindDialog();d.querySelector('#intakeKindButtons').style.display='none';d.querySelector('#intakeKindPrompt').hidden=true;d.querySelector('#intakeKindReplace').hidden=true;
  const working=d.querySelector('#intakeKindWorking');working.hidden=false;working.querySelector('p').textContent=`Creating a blank ${kindLabel(newKind)} configuration… On a hosted app this can take a little while.`;
  if(!d.open)d.showModal();
  busy=true;message='Creating a blank '+kindLabel(newKind)+' configuration…';render();
  const request=++parseRequestId;window.repoUI?.invalidateSwitch();
  try{const result=await fetch('/api/intake/new',{method:'POST',headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({type:newKind})}).then(responseData);if(request!==parseRequestId)return;window.repoWorkbook.apply(fileOf(result),result.data);await window.repoUI?.forConfiguration();step=0;message='Blank configuration created. A and DO-160G are initial defaults; confirm them. Complete each step or keep unresolved inputs as TBD.';}
  catch(e){message=e.message;}finally{busy=false;if(d.open)d.close();render();}
 }
 function collectMods(){
  for(const f of configFields())if(configRequired(f.path)&&String(configAt(f.path)??'').trim()==='')mark(f.path,true);
  // Capture current values after Config Data edits, then drop obsolete row-index cell patches.
  for(const section of Object.keys(configDraftMods._intakeRows||{}))syncRows(section);
  if(configDraftMods._layout&&window.architectureBuilder?.layoutSnapshot)configDraftMods._layout=window.architectureBuilder.layoutSnapshot();
  return clone(configDraftMods);
 }
 async function createWorkbook(saveAs=false){
  if(busy||!configData)return;
  let destination;try{destination=await chooseWorkbookDestination(saveAs===true);}catch(error){message='The Save As window could not be opened: '+error.message;render();return;}
  if(!destination){message='Save canceled. Your configuration changes are still in this browser.';render();return;}
  const mods=collectMods(),source=selectedFile,sourceDemo=selectedDemoPath,dataRef=configData,request=parseRequestId;
  busy=true;message='Creating the config workbook…';render();
  try{
   let file=source;
   if(!file&&sourceDemo){const r=await fetch('/api/intake/demo-file',{method:'POST',headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({path:sourceDemo})});if(!r.ok)throw Error('Could not read the selected sample workbook.');file=new File([await r.blob()],sourceDemo.split('/').pop());}
   if(!file)throw Error('Load a workbook or start a new intake first.');
   const body=new FormData();body.append('workbook',file);body.append('modifications',JSON.stringify(mods));
   const result=await fetch('/api/intake/workbook',{method:'POST',headers:authHeaders(),body}).then(responseData);
   const saved=await writeWorkbook(fileOf(result),destination);
   if(dataRef===configData&&request===parseRequestId){window.repoWorkbook.apply(saved,result.data,savedTarget(destination,saved));await window.repoUI?.forConfiguration();message=(destination.overwrite?'Saved over ':'Saved and loaded ')+saved.name+'. The Build tab now uses this workbook. '+(openDecisionList().length?`${openDecisionList().length} TBD decisions remain; resolve them before building.`:'Review Config Data and the applicable engineering evidence before building.');}
  }catch(e){message=e.message;await discardEmptyDestination(destination);}finally{busy=false;render();}
 }
 function reviewNotes(){
  const {missing}=progress();
  const notes=[`Company: ${configData.program.customer_name||'TBD'}`,`Program: ${configData.program.name||'TBD'}`,`Boundary: ${configData.program.type}`,`Approval path: ${pathLabels[configData.intake?.approval_path]||'TBD'}`,`${missing.length} required fields still need answers. ${openDecisionList().length} decisions are marked TBD.`];
  for(const [key,section] of [['software_scope','software_items'],['hardware_scope','hardware_items'],['supplier_scope','suppliers']]){const answer=configData.intake?.[key];if(answer==='Yes'&&!configData[section]?.length)notes.push(configTitle(section)+': scope is Yes but no rows have been entered.');if(answer==='No'&&configData[section]?.length)notes.push(configTitle(section)+': scope is No but rows are still configured. Review them before building.');}
  const expected=paths[configData.intake?.approval_path];if(expected&&expected!==configData.program.cert_basis_type)notes.push('Approval Path and Certification Basis Type differ. Correct them in Approval & Scope before building.');
  if(configYes(configData.program.do160_in_scope)){const ids=new Set((configData.hardware_items||[]).map(h=>h.id));for(const section of ['environmental_baseline','environmental_flow_down'])(configData[section]||[]).forEach((r,i)=>{if((r.hw_id||r.section)&&!ids.has(r.hw_id))notes.push(`${configTitle(section)} row ${i+1}: hardware item "${r.hw_id||''}" is not a configured Hardware Item ID.`);});}
  for(const s of configData.suppliers||[])if(s.outside_us_percent!==''&&s.outside_us_percent!=null&&(!Number.isFinite(Number(s.outside_us_percent))||Number(s.outside_us_percent)<0||Number(s.outside_us_percent)>100))notes.push('Outside-US work percentage for '+(s.name||s.id)+' must be between 0 and 100.');
    return {notes,missing};
 }
 function reviewPanel(){
  if(!configData)return null;const {notes,missing}=reviewNotes();const out=node('details','config-review');out.open=notes.length>5||missing.length>0;
  out.appendChild(node('summary','','Review checks'));const list=node('ul','intake-review-list');notes.forEach(n=>list.appendChild(node('li','',n)));out.appendChild(list);
  if(missing.length){const ul=node('ul','intake-review-list');missing.forEach(f=>ul.appendChild(node('li','',f.label)));const d=node('details');d.appendChild(node('summary','',`Required fields to complete (${missing.length})`));d.appendChild(ul);out.appendChild(d);}
  return out;
 }
 // Moving to another intake step (Continue, Back or a step tab) starts at the top of that step.
 function toTop(target){requestAnimationFrame(()=>{const el=document.querySelector('.main-tab-bar')||target||document.getElementById('panel-intake');if(!el)return;const chrome=document.getElementById('appChrome')?.offsetHeight||0;const y=el.getBoundingClientRect().top+window.scrollY-chrome-8;window.scrollTo({top:Math.max(0,y),behavior:'auto'});});}
 function render(){
  if(!host)return;syncApprovalBasis();host.replaceChildren();
  const heading=node('div','intake-heading'),text=node('div');text.appendChild(node('h2','','Program Intake'));text.appendChild(node('p','hint','Set up your program, record its approval path and collect the program and people information used by the config workbook. Enter systems, items, suppliers, tools and environmental data in Config Data. Answers are shared with Config Data. Save a workbook to keep your progress.'));
  heading.appendChild(text);const actions=node('div','intake-actions');
  // A program carries ONE boundary (owner, 16 November 2026): once a program exists the setting is the Program
  // Type field in step 1. A NEW intake always asks for its type in the chooser (chooseKind), whether or not a
  // program is loaded; the inline picker that sat beside this button was easy to miss (owner, 19 November 2026).
  actions.appendChild(button('Start New Intake',start));
  actions.appendChild(button('Load Existing Config',()=>{switchMainTab('build');openWorkbook();}));actions.appendChild(button('Save Configuration Workbook',()=>createWorkbook(false),false));actions.lastChild.disabled=busy||!configData;heading.appendChild(actions);host.appendChild(heading);
  const status=node('p','hint intake-status status-box',message);status.setAttribute('role','status');host.appendChild(status);
  if(!configData){host.appendChild(node('div','intake-empty','Select Start New Intake to choose Aircraft, System or LRU and start a blank configuration, or load a saved workbook.'));return;}
  configData.intake??={};for(const key of Object.keys(intakeMeta).filter(k=>!['country','work_countries','outside_us_percent','percentage_basis','oversight_notes'].includes(k)))configData.intake[key]??='';
  const nav=node('nav','intake-steps');nav.setAttribute('aria-label','Intake steps');stages.forEach((name,i)=>{const b=button(`${i+1}. ${name}`,()=>{step=i;message='';render();toTop();});if(step===i)b.setAttribute('aria-current','step');nav.appendChild(b);});host.appendChild(nav);const prog=node('p','intake-progress');prog.id='intakeProgress';host.appendChild(prog);
  if(step===0){host.appendChild(card('Company And Program',['program.customer_name','intake.cage_code','intake.company_address','program.logo_path','program.customer_short_name','program.name','program.short_name','program.type','program.doc_prefix','program.doc_revision','intake.survey_owner','intake.product_description','intake.aircraft_name','program.no_end_user','program.purchaser_name','program.purchaser_address','program.contract_number','intake.export_jurisdiction','program.export_control_marking',...(exportJurisdictionOf()==='CUSTOM'?['intake.export_legend']:[]),'program.distribution_statement','program.document_retention_years']));if(configData.program.type==='AIRCRAFT')host.appendChild(card('Aircraft And Operational Context',['program.mtow_kg','program.passenger_count','program.annual_flight_hours']));}
  if(step===1){host.appendChild(card('Approval And Aircraft Integration',['intake.approval_path','intake.separate_cdp','intake.include_pmp','intake.include_scp','intake.customer_pscp_number','intake.customer_pscp_revision','program.cert_basis_type','program.target_authority_primary','program.target_authority_secondary','program.cert_basis_part','program.tso_category','program.cert_regime','program.arp4754_revision','intake.authority_project_reference','intake.doa_reference']));if(/TC|STC/.test(configData.intake.approval_path))host.appendChild(card('Aircraft Applicant And Allocations',['intake.installation_applicant','intake.installation_basis']));host.appendChild(card('Technical Scope',['intake.software_scope','intake.hardware_scope','program.software_plans_scope','program.hardware_plans_scope','intake.supplier_scope','program.do160_in_scope','program.do160_revision','program.security_assurance_level']));host.appendChild(card('Safety Inputs',Object.keys(configData.safety||{}).map(k=>'safety.'+k),'Enter allocated classifications, scope and counts from your safety work. Leave unfinished assessment results as TBD.'));host.appendChild(card('Authority Coordination',configObjectEntries(configData.authority||{},'authority').filter(f=>!f.path.startsWith('authority.items')).map(f=>f.path)));}
  if(step===2){for(const [role,person] of Object.entries(configData.personnel||{}))if(person&&typeof person==='object')host.appendChild(card(configTitle(role),['name','email','title','signatory'].map(k=>'personnel.'+role+'.'+k)));host.appendChild(card('Assurance Independence',['personnel.independence_mechanism','personnel.independence_description']));host.appendChild(card('Remaining Intake Notes',['intake.survey_notes']));}
  const footer=node('div','intake-footer');footer.appendChild(button('Back',()=>{step=Math.max(0,step-1);render();toTop();}));if(step===stages.length-1){footer.appendChild(button('Save Configuration Workbook',()=>createWorkbook(false)));footer.appendChild(button('Continue to Config Data',()=>{switchMainTab('config');renderConfigTabs();toTop(document.getElementById('panel-config'));},false));}else footer.appendChild(button('Continue',()=>{step++;render();toTop();},false));host.appendChild(footer);updateProgress();if(typeof enhanceDateInputs==='function')enhanceDateInputs(host);
  if(busy)host.querySelectorAll('button,input,select,textarea').forEach(e=>e.disabled=true);
  if(typeof sizeRowIconButtons==='function')sizeRowIconButtons(host);
 }
 window.addEventListener('beforeunload',event=>{if(Object.keys(configDraftMods).length){event.preventDefault();event.returnValue='';}});
 // File → New Program Intake: open the intake at the top with the program type ready to choose.
 function prepareNew(){if(busy)return;message='';render();toTop();chooseKind();}
 // File → Save Configuration (outside Config Data): the intake save, or a prompt when nothing is loaded.
 function save(saveAs){if(busy)return;if(!configData){message='Nothing to save yet. Start a new intake or load a configuration first.';render();toTop();return;}toTop();createWorkbook(saveAs===true);}
 window.intakeUI={prepareNew,save,render,chooseWorkbookDestination,deliverWorkbook,discardEmptyDestination,addRow,removeRow,duplicateRow,moveRow,sortMilestonesByDate,lastMessage:()=>message,reviewPanel,syncAll,canAddRows:section=>section in templates};render();
})();
