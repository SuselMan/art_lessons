import {expect,it} from 'vitest'
import {ParticleWideBudgetLedger} from './particleWideBudgetLedger'
it('moves an owned charge to the pool without reducing the total',()=>{
 const ledger=new ParticleWideBudgetLedger(100),owner={},buffer={}
 ledger.reserve(owner,100);ledger.transfer(owner,buffer,30)
 expect(ledger.snapshot()).toEqual({used:100,ownerBytes:70,poolBytes:30})
 ledger.reclaim(owner,buffer);expect(ledger.snapshot()).toEqual({used:100,ownerBytes:100,poolBytes:0})
 expect(()=>ledger.reclaim(owner,buffer)).toThrow('reclaim rejected')
 ledger.transfer(owner,buffer,30)
 expect(()=>ledger.transfer(owner,buffer,1)).toThrow('transfer rejected')
 expect(()=>ledger.transfer(owner,{},71)).toThrow('transfer rejected')
 expect(ledger.snapshot()).toEqual({used:100,ownerBytes:70,poolBytes:30})
 ledger.releaseOwner(owner);expect(ledger.snapshot().used).toBe(30)
 ledger.releasePool(buffer);expect(ledger.snapshot().used).toBe(0)
 expect(()=>ledger.releasePool(buffer)).toThrow('Unknown')
})
