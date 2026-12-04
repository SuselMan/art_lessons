import {hasImageStampErase262Scope} from '@grafetto/shared'
import type {BrushDescriptor} from '@grafetto/shared'

/** Bind a static IMAGESTAMP eraser before state, texture leases or GL. */
export function imageStampErase262Binding(brush:BrushDescriptor,effectiveErase:boolean,previous?:string):string {
 if(!hasImageStampErase262Scope(brush)||!effectiveErase)throw Error('Invalid IMAGESTAMP erase262 scope or erase state')
 const signature=JSON.stringify(brush,(_key,value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)
  ?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value)
 if(previous!==undefined&&previous!==signature)throw Error('IMAGESTAMP erase262 descriptor changed during gesture')
 return signature
}
