// Lookup data from Krita bd6e8d061d2f0388c5b10278786cf0fe62e3135f,
// libs/image/rand_salt.h (SPDX-License-Identifier: GPL-3.0-or-later).
import encodedSalt from './kritaNoiseSalt.b64?raw'
import type {BrushRandomSeeds} from '@grafetto/shared'

let salt:Uint8Array|undefined
const uint64=(word:bigint)=>BigInt.asUintN(64,word)
const swapHalves=(word:bigint)=>uint64((word<<32n)|(uint64(word)>>32n))

// A counter-based stream permits replay and retry of one request without
// consuming entropy for each destination tile. Slots match native rand order.
export function noiseRequestSeeds(config:readonly(number|null)[],random:BrushRandomSeeds|undefined,request:number):number[]{
 return config.map((seed,channel)=>{
  if(seed!==null)return seed
  if(!random)throw Error('Missing captured Filter Noise random stream')
  let word=random.sequentialSeed^Math.imul(request+1,0x9e3779b9)^Math.imul(channel+1,0x85ebca6b)
  word=Math.imul(word^(word>>>16),0x7feb352d)^random.strokeSeed
  word=Math.imul(word^(word>>>15),0x846ca68b)
  return (word^(word>>>16))&0x7fffffff
 })
}

// Precompute the separable terms of KisRandomGenerator2D::randomAt for
// each row and column. The inner pixel loop then uses only 32-bit words.
function coordinates(length:number,start:number,seed:bigint,axis:'x'|'y'){
 const words=new Uint32Array(length*4)
 for(let i=0;i<length;i++){
  const n=BigInt(start+i)
  const first=axis==='x'?swapHalves((n+5n)*427140578808118991n*seed*8759824322359n+13n)^n
                       :(n^seed)*9206429469018994469n
  const second=axis==='x'?(n+13n)*48058817213113801n
                        :swapHalves(( (n+7n)*166552399647317237n+seed*1040097393733n)*200560490131n+2707n)^n
  words.set([Number(BigInt.asUintN(32,first)),Number(BigInt.asUintN(32,first>>32n)),Number(BigInt.asUintN(32,second)),Number(BigInt.asUintN(32,second>>32n))],4*i)
 }
 return words
}
function generator(seed:number,x:number,y:number,width:number,height:number,table:Uint8Array){
 const columns=coordinates(width,x,BigInt(seed),'x'),rows=coordinates(height,y,BigInt(seed),'y')
 return (column:number,row:number)=>{
  let value=0
  for(let half=1;half>=0;half--){
   const a=columns[column*4+half]^rows[row*4+half],b=columns[column*4+half+2]^rows[row*4+half+2]
   let word=0
   for(let shift=24;shift>=0;shift-=8)word=word*256+table[(((a>>>shift)&255)<<8)|((b>>>shift)&255)]
   value=value*4294967296+word
  }
  return value/18446744073709551616
 }
}
export function coordinateGenerators(seeds:readonly number[],x:number,y:number,width:number,height:number){
 salt??=Uint8Array.from(atob(encodedSalt),c=>c.charCodeAt(0))
 return seeds.map(seed=>generator(seed,x,y,width,height,salt!))
}
export function noiseRectangle(seeds:readonly number[],level:number,gray:boolean,x:number,y:number,width:number,height:number):Uint8Array<ArrayBuffer>{
 const [threshold,red,green,blue]=coordinateGenerators(seeds.slice(0,gray?2:4),x,y,width,height)
 const result=new Uint8Array(width*height*4),cutoff=(100-level)*0.01
 for(let row=0;row<height;row++)for(let column=0;column<width;column++){
  if(threshold(column,row)<=cutoff)continue
  const index=(row*width+column)*4
  result[index]=Math.trunc(red(column,row)*255)
  result[index+1]=gray?result[index]:Math.trunc(green(column,row)*255)
  result[index+2]=gray?result[index]:Math.trunc(blue(column,row)*255)
  result[index+3]=255
 }
 return result
}

export function dissolveRectangle(seeds:readonly number[],x:number,y:number,width:number,height:number):Uint8Array<ArrayBuffer>{
 const [random]=coordinateGenerators(seeds,x,y,width,height)
 const pixels=new Uint8Array(width*height*4)
 for(let row=0;row<height;row++){
  for(let column=0;column<width;column++){
   pixels[(row*width+column)*4]=Math.min(255,Math.floor(random(column,row)*256))
  }
 }
 return pixels
}
