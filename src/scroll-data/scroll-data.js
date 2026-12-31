import {progress,activeRow} from './geometry.js';
/** Decorates existing semantic rows. Never intercepts scrolling. */
export function mountScrollData(root,{scroller=window}={}){
 if(!root)throw new Error('A data-list root is required');
 if(root.dataset.scrollMounted==='true')throw new Error('Already mounted');
 const rows=[...root.querySelectorAll('[data-scroll-row]')];
 if(!rows.length)throw new Error('Provide data-scroll-row elements');
 const oldMount=root.getAttribute('data-scroll-mounted');
 const saved=rows.map(r=>({active:r.getAttribute('data-active'),progress:r.style.getPropertyValue('--sd-progress'),priority:r.style.getPropertyPriority('--sd-progress')}));
 root.dataset.scrollMounted='true';
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 let raf=0,disposed=false;
 function bounds(){
  if(scroller===window)return {top:0,bottom:window.innerHeight};
  const r=scroller.getBoundingClientRect();
  return {top:Math.max(0,r.top+scroller.clientTop),bottom:Math.min(window.innerHeight,r.top+scroller.clientTop+scroller.clientHeight)};
 }
 function update(){
  raf=0;if(disposed)return;
  const b=bounds(),rects=rows.map(r=>r.getBoundingClientRect());
  const focus=rows.findIndex(r=>r.contains(document.activeElement));
  const active=focus>=0?focus:activeRow(rects,b.top,b.bottom);
  rows.forEach((r,i)=>{
   r.dataset.active=String(i===active);
   const p=media.matches?1:progress(rects[i].top,rects[i].bottom,b.top,b.bottom);
   r.style.setProperty('--sd-progress',String(p));
  });
 }
 function schedule(){if(!disposed&&!raf)raf=requestAnimationFrame(update);}
 // Capture observes nested scroll containers too; all listeners are passive.
 document.addEventListener('scroll',schedule,{passive:true,capture:true});
 window.addEventListener('resize',schedule,{passive:true});
 root.addEventListener('focusin',schedule);root.addEventListener('focusout',schedule);
 const observer=new ResizeObserver(schedule);observer.observe(root);rows.forEach(r=>observer.observe(r));
 media.addEventListener('change',schedule);update();
 return {refresh:schedule,destroy(){
  if(disposed)return;disposed=true;if(raf)cancelAnimationFrame(raf);
  document.removeEventListener('scroll',schedule,true);window.removeEventListener('resize',schedule);
  root.removeEventListener('focusin',schedule);root.removeEventListener('focusout',schedule);
  observer.disconnect();media.removeEventListener('change',schedule);
  rows.forEach((r,i)=>{const s=saved[i];if(s.active===null)r.removeAttribute('data-active');else r.setAttribute('data-active',s.active);
   if(s.progress)r.style.setProperty('--sd-progress',s.progress,s.priority);else r.style.removeProperty('--sd-progress');});
  if(oldMount===null)root.removeAttribute('data-scroll-mounted');else root.setAttribute('data-scroll-mounted',oldMount);
 }};
}
