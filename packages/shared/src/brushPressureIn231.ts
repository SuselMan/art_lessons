/** Root Pixel pressure-in uses a per-gesture maximum, recorded requests only. */
export function hasPixelPressureIn231Scope(value:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(value)||value.version!==231||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior))return false
 const t=value.tip,b=value.behavior,r=b.rendering,m=b.modulations
 if(!['round','procedural','bitmap'].includes(String(t.kind))||['color','material','animation','autoNoise','autoShape','alphaThreshold'].some(k=>t[k]!==undefined))return false
 if(['mixer','wet','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>value[k]!==undefined))return false
 const color=b.colorAdjustment??{},modulations=m??{}
 if(Object.keys(b).some(k=>!['version','rendering','modulations','spacing','rotation','speedInput','colorAdjustment','strokeInput'].includes(k))||!obj(r)||r.blendMode!=='normal'||!['directOver','alphaDarken'].includes(String(r.accumulation))||!obj(modulations)||Object.keys(modulations).some(k=>!['size','opacity','flow','grainDepth'].includes(k)))return false
 // HSV options compose pressure-in inside their native combination.
 if(!obj(color)||!Object.entries(color).every(([k,c])=>obj(c)&&obj(c.combine)&&c.combine.policy===(k==='hue'?'native-hue-v1':'native-hsv-strength-v1')))return false
 let found=0
 for(const c of Object.values(color))for(const x of (c as {combine:{scaling:unknown[]}}).combine.scaling)if(obj(x)&&x.control==='pressureIn')found++
 for(const list of Object.values(modulations)){
  if(!Array.isArray(list))return false
  for(const control of list){
   if(!obj(control))return false
   const group=control.combine
   if(group===undefined){
    if(control.control==='pressureIn')found++
    continue
   }
   if(control.control!=='off'||!obj(group)||group.policy!==undefined||group.absolute!==undefined
      ||!Array.isArray(group.additive)||group.additive.length!==0||!Array.isArray(group.scaling)
      ||group.scaling.filter(leaf=>obj(leaf)&&leaf.control==='pressureIn').length!==1)return false
   found++
  }
 }
 const rotation=b.rotation
 const composition=obj(rotation)?rotation.composition:undefined
 if(obj(composition)&&Array.isArray(composition.scaling)){
  const pressureCount=composition.scaling.filter(leaf=>obj(leaf)&&leaf.control==='pressureIn').length
  if(pressureCount){
   if(pressureCount!==1)return false
   found+=pressureCount
  }
 }
 if(b.strokeInput!==undefined&&(!obj(composition)||!obj(composition.absolute)||!obj(b.strokeInput)||b.strokeInput.version!==1||b.strokeInput.initialDirection!=='cursorHistory'))return false
 if(value.texture!==undefined){const texture=value.texture;if(!obj(texture)||!obj(texture.application)||!['multiply','subtract','darken','overlay','colorDodge','colorBurn','linearDodge','linearBurn','hardMixPhotoshop','hardMixSofterPhotoshop'].includes(String(texture.application.mode))||texture.material!==undefined||texture.eraseId!==undefined||!Array.isArray(modulations.grainDepth)||!modulations.grainDepth.some(c=>obj(c)&&c.control==='pressureIn'))return false}
 else if(modulations.grainDepth!==undefined)return false
 const count=(x:unknown):number=>Array.isArray(x)?x.reduce((n,v)=>n+count(v),0):obj(x)?(x.control==='pressureIn'?1:0)+Object.values(x).reduce<number>((n,v)=>n+count(v),0):0
 return found>0&&found===count(b)
}
