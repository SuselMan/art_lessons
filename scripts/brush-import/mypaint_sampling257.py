"""Bounded root MyPaint sampling policy; historical records are unchanged."""
from mypaint_import import SETTINGS

_FIXED_ZERO=(9,14,15,17,18,19,31,50,51,52,53,54,55,56,57,58,59,60)

def active_smudge(d):
 m=d.get('mypaint',{}) if isinstance(d,dict) else {}
 return any(s.get('id')==SETTINGS['smudge']['id'] and (s.get('base',0)!=0 or s.get('inputs')) for s in m.get('settings',[]) if isinstance(s,dict))

def sampling257_candidate(d):
 if not isinstance(d,dict) or d.get('version')!=244:return False
 m=d.get('mypaint');b=d.get('behavior')
 if not isinstance(m,dict) or m.get('erase') is not False or m.get('baseRadius',float('inf'))>64 or 'surfacePolicy' in m or not isinstance(b,dict) or 'timing' in b:return False
 for s in m.get('settings',[]):
  if s['id']==3 and s['inputs']:return False
  if s['id'] in _FIXED_ZERO and (s['base']!=0 or s['inputs']):return False
 return active_smudge(d)

def validate_sampling257(d,parent=None):
 if not isinstance(d,dict):return
 m=d.get('mypaint');marker=isinstance(m,dict) and 'kritaSampling' in m
 if d.get('version')!=257 and not marker:return
 raise ValueError('MyPaint sampling257 is WIP and not enabled')

def validate_sampling257_draft(d,parent=None):
 m=d.get('mypaint')
 def fail():raise ValueError('Invalid MyPaint sampling257 scope')
 if type(d.get('version')) is not int or d['version']!=257 or parent is not None or not isinstance(m,dict) or m.get('kritaSampling')!='rectangle-v1' or m.get('erase') is not False or 'surfacePolicy' in m:fail()
 b=d.get('behavior');t=d.get('tip')
 if (not isinstance(b,dict) or set(b)!={'version','rendering'} or type(b.get('version')) is not int or b['version']!=2 or
     b.get('rendering')!={'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'} or
     t!={'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0}):fail()
 if any(type(b['rendering'][k]) not in(int,float) for k in ('wetEdges','burntEdges')) or any(type(t[k]) not in(int,float) for k in ('hardness','aspect','angle')):fail()
 proxy_m=dict(m);del proxy_m['kritaSampling'];proxy_m['surfacePolicy']='krita-legacy-v1'
 from mypaint_legacy156 import validate_mypaint_legacy156
 validate_mypaint_legacy156({**d,'version':156,'mypaint':proxy_m},parent)
 if m['baseRadius']>64:fail()
 for s in m['settings']:
  if s['id']==3 and s['inputs']:fail()
  if s['id'] in _FIXED_ZERO and (s['base']!=0 or s['inputs']):fail()
  if s['id']==SETTINGS['paint_mode']['id'] and (s['base']!=0 or s['inputs']):fail()
