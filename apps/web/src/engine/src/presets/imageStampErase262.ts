import {hasImageStampErase262Scope} from '../../../../../../packages/shared/src/brushImageStampErase262'
import type {BrushDescriptor} from '@grafetto/shared'

/** Inactive preflight prototype. Call before state, texture lease or GL. */
export function imageStampErase262Binding(brush:BrushDescriptor,effectiveErase:boolean,previous?:string):string {
 if(!hasImageStampErase262Scope(brush)||!effectiveErase)throw Error('Invalid IMAGESTAMP erase262 scope or erase state')
 const signature=JSON.stringify(brush,(_key,value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)
  ?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value)
 if(previous!==undefined&&previous!==signature)throw Error('IMAGESTAMP erase262 descriptor changed during gesture')
 return signature
}
