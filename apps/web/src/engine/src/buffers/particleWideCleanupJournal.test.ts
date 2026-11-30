import {expect,it,vi} from 'vitest'
import {ParticleWideCleanupJournal} from './particleWideCleanupJournal'

it('tracks partial cleanup without retrying a throwing resource',()=>{
 const journal=new ParticleWideCleanupJournal(),release=vi.fn(),a=vi.fn(),b=vi.fn(()=>{throw Error('partial')}),c=vi.fn()
 let confirmed=false
 journal.add('a',a,()=>true);journal.add('b',b,()=>confirmed);journal.add('c',c,()=>true)
 journal.cleanup();expect(a).toHaveBeenCalledOnce();expect(b).toHaveBeenCalledOnce();expect(c).toHaveBeenCalledOnce()
 expect(()=>journal.releaseReservation(release)).toThrow('unresolved');journal.cleanup();expect(b).toHaveBeenCalledOnce();expect(release).not.toHaveBeenCalled()
 confirmed=true;journal.releaseReservation(release);expect(release).toHaveBeenCalledOnce();expect(()=>journal.releaseReservation(release)).toThrow('unavailable')
})
it('rejects reentry and does not retry an ambiguous reservation release',()=>{
 const journal=new ParticleWideCleanupJournal(),release=vi.fn(()=>{throw Error('release failed')})
 journal.add('a',()=>expect(()=>journal.cleanup()).toThrow('unavailable'),()=>true)
 journal.cleanup();expect(()=>journal.releaseReservation(release)).toThrow('release failed')
 expect(()=>journal.releaseReservation(release)).toThrow('unavailable');expect(release).toHaveBeenCalledOnce()
})
