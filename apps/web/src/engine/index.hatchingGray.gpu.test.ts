import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import { expect, it } from 'vitest'
import { resolve } from 'node:path'

it.skipIf(process.env.GRAFETTO_GPU_TEST!=='1')('renders grayscale Hatching and replays identical pixels on real WebGL',async()=>{
 const bundle=await build({entryPoints:[resolve('src/engine/testing/hatchingGrayGpu.entry.ts')],bundle:true,write:false,format:'iife',platform:'browser',define:{'import.meta.env.DEV':'false'}})
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage()
  await page.route('https://grafetto.test/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}))
  await page.goto('https://grafetto.test/')
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const result=await page.evaluate(async()=>await (window as any).result)
  expect(result.error,result.stack).toBeUndefined()
  expect(result.changed).toBeGreaterThan(0)
  expect(result.different).toBe(0)
  expect(result.invertedReplay).toBe(0)
  expect(result.grayEffect).toBeGreaterThan(0)
  expect(result.ordinaryChanged).toBeGreaterThan(0)
  expect(result.ordinaryReplay).toBe(0)
  expect(result.ordinaryInvertedReplay).toBe(0)
  expect(result.ordinaryGrayEffect).toBeGreaterThan(0)
 }finally{await browser.close()}
},60000)
