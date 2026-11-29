import type {BrushDescriptor} from '@grafetto/shared'

/** WIP: cloneable gesture signature; public generator admission remains closed. */
export function autoGeneratorBinding(brush:BrushDescriptor,previous:string|undefined,hasState:boolean):string|undefined {
 const enabled=!!brush.tip.generatorSize||!!brush.behavior?.dual?.brush.tip.generatorSize
 if(!enabled&&previous===undefined)return undefined
 if(!enabled||hasState&&previous===undefined)throw Error('Auto-generator gesture identity changed')
 let signature:string
 try {
  signature=JSON.stringify(brush,(_key,value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)
   ?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value)
 } catch {throw Error('Invalid auto-generator gesture descriptor')}
 if(signature.length>1_000_000)throw Error('Auto-generator gesture descriptor too large')
 if(previous!==undefined&&previous!==signature)throw Error('Auto-generator gesture identity changed')
 return signature
}
