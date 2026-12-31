export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function progress(top,bottom,viewportTop,viewportBottom){
 const h=viewportBottom-viewportTop;if(!(h>0)||bottom<=top)return 0;
 return clamp((viewportBottom-top)/(h+(bottom-top)),0,1);
}
export function activeRow(rects,top,bottom){
 if(!(bottom>top))return -1;
 const aim=top+(bottom-top)*.45;
 let winner=-1,score=Infinity;
 rects.forEach((r,i)=>{if(r.bottom<=top||r.top>=bottom||r.bottom<=r.top)return;
 const d=Math.abs((r.top+r.bottom)/2-aim);if(d<score){score=d;winner=i;}});
 return winner;
}
