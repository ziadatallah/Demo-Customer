// Collapsible sections on the Customers and Prospects cards (owner, 11 December 2026), like the Items cards in
// Config Data: clicking a section's title folds it to the title alone. Sections start folded (owner, 11 December
// 2026); the ones opened are remembered in this browser (per tab), so an opened section stays open on another card.
(()=>{
 const load=key=>{try{return new Set(JSON.parse(localStorage.getItem(key)||'[]'));}catch{return new Set();}};
 const keep=(key,set)=>{try{localStorage.setItem(key,JSON.stringify([...set]));}catch{}};
 function apply(root,storageKey){
  if(!root)return;
  const key=storageKey+'.open',opened=load(key);
  root.querySelectorAll('section.customer-section > h3').forEach(h3=>{
   if(h3.querySelector('.section-toggle'))return;
   const section=h3.parentElement,name=h3.textContent.trim();
   const button=document.createElement('button');
   button.type='button';button.className='section-toggle';
   button.innerHTML='<span class="config-card-chevron" aria-hidden="true"></span>';
   const label=document.createElement('span');label.textContent=name;button.appendChild(label);
   h3.replaceChildren(button);
   const set=collapsed=>{section.classList.toggle('is-collapsed',collapsed);button.setAttribute('aria-expanded',collapsed?'false':'true');};
   set(!opened.has(name));
   button.addEventListener('click',()=>{const now=load(key);if(now.has(name))now.delete(name);else now.add(name);keep(key,now);set(!now.has(name));});
  });
 }
 window.collapsibleSections={apply};
})();
