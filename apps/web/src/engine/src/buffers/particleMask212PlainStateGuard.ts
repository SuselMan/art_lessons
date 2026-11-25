/** WIP: fail-closed observer for a graph of plain data, not a generation lock.
 * Objects, arrays, byte arrays and Particle's Float64Array are identity-bound;
 * unsupported prototypes, accessors, symbols and other typed arrays are rejected. Mutate-and-restore
 * between observations is not detectable. */
export function particleMask212PlainStateGuard(root:unknown):()=>void {
 type Node={object:object;prototype:object|null;keys:string[];values:unknown[];bytes?:Uint8Array}
 const nodes:Node[]=[],seen=new Set<object>()
 const visit=(value:unknown):void=>{
  if(value===null||typeof value!=='object'){
   if(typeof value==='function'||typeof value==='symbol'||typeof value==='bigint')throw Error('Unsupported Particle212 state value')
   return
  }
  if(seen.has(value))return
  seen.add(value)
  const proto=Object.getPrototypeOf(value)
  if(value instanceof Uint8Array||value instanceof Float64Array){
   if(proto!==(value instanceof Uint8Array?Uint8Array.prototype:Float64Array.prototype))throw Error('Unsupported Particle212 state prototype')
   if(Object.getOwnPropertySymbols(value).length||Object.getOwnPropertyNames(value).some((key,i)=>key!==String(i)))throw Error('Unsupported Particle212 byte properties')
   nodes.push({object:value,prototype:proto,keys:[],values:[],bytes:new Uint8Array(new Uint8Array(value.buffer,value.byteOffset,value.byteLength))})
   return
  }
  if(proto!==Object.prototype&&proto!==null&&proto!==Array.prototype)throw Error('Unsupported Particle212 state prototype')
  if(Object.getOwnPropertySymbols(value).length)throw Error('Unsupported Particle212 state symbol')
  const keys=Object.getOwnPropertyNames(value),values:unknown[]=[]
  for(const key of keys){const descriptor=Object.getOwnPropertyDescriptor(value,key)!
   if(!('value'in descriptor))throw Error('Unsupported Particle212 state accessor')
   values.push(descriptor.value);visit(descriptor.value)
  }
  nodes.push({object:value,prototype:proto,keys,values})
 }
 visit(root)
 return ()=>{
  for(const node of nodes){
   if(Object.getPrototypeOf(node.object)!==node.prototype)throw Error('Particle212 state changed')
   if(node.bytes){const view=node.object as Uint8Array|Float64Array,bytes=new Uint8Array(view.buffer,view.byteOffset,view.byteLength);if(Object.getOwnPropertySymbols(view).length||Object.getOwnPropertyNames(view).some((key,i)=>key!==String(i))||bytes.length!==node.bytes.length||bytes.some((v,i)=>v!==node.bytes![i]))throw Error('Particle212 state changed');continue}
   if(Object.getOwnPropertySymbols(node.object).length)throw Error('Particle212 state changed')
   const keys=Object.getOwnPropertyNames(node.object)
   if(keys.length!==node.keys.length||keys.some((key,i)=>key!==node.keys[i]))throw Error('Particle212 state changed')
   for(let i=0;i<keys.length;i++){const descriptor=Object.getOwnPropertyDescriptor(node.object,keys[i])
    if(!descriptor||!('value'in descriptor)||!Object.is(descriptor.value,node.values[i]))throw Error('Particle212 state changed')
   }
  }
 }
}
