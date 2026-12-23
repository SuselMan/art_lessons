import { afterEach, expect, it } from 'vitest'
import type { PencilEngine } from './index'
import { createTestEngine } from './testing/engineTestUtils'
const engines: PencilEngine[]=[]
afterEach(()=>{for(const e of engines.splice(0)) if(!e['_destroyed'])e.destroy()})
it('typed constructor option defaults OFF and cannot enable joined admission or async work by itself',()=>{
 for(const enabled of [undefined,true]){const {engine:e}=createTestEngine({joinedFinishDeferred:enabled},{width:64,height:64});engines.push(e)
 expect(e['_wcJoinedFinishDeferred']).toBe(enabled??false);expect(e['_wcJoinedTouch']).toBe(false);expect(e['_wcAsyncFinish']).toBe(false)}
})
