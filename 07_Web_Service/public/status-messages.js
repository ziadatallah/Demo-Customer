// Status messages on every tab (owner, 11 December 2026: a status message must stand out from the tab's text).
// An element with class "status-box" shows as a tinted box with a colored bar when it has text, and nothing when empty:
// blue for information, amber for something to do (unsaved changes, a step needed first), red for a problem.
// Code that knows the kind sets data-status-explicit and the "error" class itself (Create Demo, Customers, Prospects,
// Program Documents); for the others the kind is read from the message's wording.
(()=>{
 const PROBLEM=/\b(could ?n[o']t|cannot|can't|failed|failure|error|invalid|not found|not saved|not allowed|refused|denied|missing|rejected|too large|unreadable|is not|are not|was not|were not)\b/i;
 const TODO=/\b(unsaved|first\b|before (building|you)|choose .* again|load a |enter |select )/i;
 function classify(el){
  if(!el||!el.classList||!el.classList.contains('status-box')||el.hasAttribute('data-status-explicit'))return;
  const text=(el.textContent||'').trim();
  const problem=!!text&&PROBLEM.test(text),todo=!!text&&!problem&&TODO.test(text);
  el.classList.toggle('error',problem);el.classList.toggle('warn',todo);
 }
 const scan=root=>{if(root.nodeType!==1)return;if(root.classList.contains('status-box'))classify(root);root.querySelectorAll?.('.status-box').forEach(classify);};
 const observer=new MutationObserver(list=>{for(const m of list){const el=m.target.nodeType===1?m.target:m.target.parentElement;const box=el?.closest?.('.status-box');if(box)classify(box);m.addedNodes?.forEach(scan);}});
 const start=()=>{scan(document.body);observer.observe(document.body,{subtree:true,childList:true,characterData:true});};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
 window.statusMessages={classify};
})();
