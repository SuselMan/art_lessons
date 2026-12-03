/** Sharpness outline alignment for root Pixel bitmap (static or equal random GIH) and procedural tips. */
export function hasPixelAlignment211Scope(value:unknown):boolean{
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v),n=(v:unknown,a:number,b:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b
 if(!obj(value)||value.version!==211||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior))return false
 const t=value.tip,b=value.behavior,q=t.alphaThreshold,r=b.rendering
 if(t.rotation!=='fixed'||!obj(q)||!obj(q.alignment)||!obj(r))return false
 const a=q.alignment,anim=t.animation
 // Procedural extents come from the stamp aspect at paint time; bitmap extents from the source ratio.
 const shape=t.kind==='bitmap'?t.aspect===1&&t.profile===undefined&&(anim===undefined||obj(anim)&&anim.mode==='random'&&Array.isArray(anim.frames)&&anim.frames.length>=2&&!('geometry'in anim))
  :t.kind==='procedural'&&n(t.aspect,1,20)&&anim===undefined&&a.width===1&&a.height===1
 return shape&&Object.keys(q).every(k=>['value','softness','alignment'].includes(k))&&n(q.value,0,1)&&n(q.softness,0,1)&&Object.keys(a).length===2&&n(a.width,1/2048,1)&&n(a.height,1/2048,1)&&Math.max(Number(a.width),Number(a.height))===1
 &&['color','material','imageSampling','autoNoise','autoShape'].every(k=>t[k]===undefined)
 &&['mixer','wet','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','dyna','deform','filter','clone','mypaint','tangentNormal'].every(k=>value[k]===undefined)
 &&b.version===2&&Object.keys(b).every(k=>['version','speedInput','rendering','spacing','dynamics','modulations','mirror','precision'].includes(k))&&(b.dynamics===undefined||obj(b.dynamics)&&Object.keys(b.dynamics).every(k=>k==='angle'||k==='sharpness'))
 &&(b.modulations===undefined||obj(b.modulations)&&Object.keys(b.modulations).every(k=>k==='sharpness'))
 &&r.mode==='buildUp'&&r.blendMode==='normal'&&(r.accumulation==='alphaDarken'||r.accumulation==='directOver')&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0
}
