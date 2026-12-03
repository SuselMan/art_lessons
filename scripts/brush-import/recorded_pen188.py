"""Exact188 recorded native pen controls; no replay pointer/device inference."""
def uses_recorded_pen188_controls(v):
 if isinstance(v,dict):return v.get('control')in('barrelRotation','tangentialPressure')or any(uses_recorded_pen188_controls(x)for key,x in v.items()if key!='dual')
 return isinstance(v,list)and any(uses_recorded_pen188_controls(x)for x in v)
def recorded_pen188_scope(d):
 if not isinstance(d,dict)or type(d.get('version'))is not int or d['version']!=188 or d.get('model')!='stamp'or type(d.get('paperInteraction'))not in(int,float)or d['paperInteraction']!=0 or not isinstance(d.get('tip'),dict)or not isinstance(d.get('behavior'),dict)or not uses_recorded_pen188_controls(d['behavior']):return False
 if any(k in d for k in('mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')):return False
 tip=d['tip'];b=d['behavior'];r=b.get('rendering')
 if tip.get('kind')not in('round','procedural','bitmap')or any(k in tip for k in('animation','color','material','autoNoise','autoShape','alphaThreshold')):return False
 if 'profile'in tip and(not isinstance(tip['profile'],dict)or tip['profile'].get('kind')!='standard'or tip['profile'].get('shape')!='ellipse'):return False
 if set(b)-{'version','rendering','spacing','rotation','modulations','speedInput','colorAdjustment','precision','strokeInput','sequentialRandom'}or not isinstance(r,dict)or set(r)-{'mode','accumulation','blendMode','wetEdges','burntEdges','burntEdgesMode','opacityCeiling'}or r.get('mode')!='buildUp'or r.get('accumulation')!='directOver'or r.get('blendMode')!='normal'or r.get('wetEdges',0)!=0 or r.get('burntEdges',0)!=0 or r.get('burntEdgesMode','multiply')!='multiply'or'opacityCeiling'in r and r['opacityCeiling']!='uniform':return False
 if 'speedInput'in b and b['speedInput']!={'version':1,'space':'view','maximum':30,'estimator':'grafettoEMA30ms'}:return False
 ordered = 'sequentialRandom' in b
 if ordered:
  from sequential_xy import validate_policy
  if not isinstance(b['sequentialRandom'], dict) or b['sequentialRandom'].get('policy') != 'opacityFlow':
   return False
  try:
   validate_policy(d)
  except ValueError:
   return False
 def leaf(v,additive,pressure_history=False):
  if not isinstance(v,dict) or set(v)-{'control','minimum','jitter','curve','randomSource','period','periodic'}:
   return False
  if type(v.get('minimum')) not in (int,float) or v['minimum']!=0 or type(v.get('jitter')) not in (int,float) or v['jitter']!=0:
   return False
  control=v.get('control')
  if not additive and control in ('dabProgress', 'distance', 'time'):
   return ('randomSource' not in v and type(v.get('period')) is int
           and 1 <= v['period'] <= 2147483647 and type(v.get('periodic')) is bool)
  if 'period' in v or 'periodic' in v:
   return False
  if additive and control=='strokeRandom':
   from portable_dynamics import validate_portable_dynamics
   if 'randomSource' not in v:
    return False
   try:
    validate_portable_dynamics([v])
   except ValueError:
    return False
   return True
  if 'randomSource' in v:
   return False
  if control == 'random':
   return (additive or pressure_history) and ordered
  if control == 'speed':
   return not additive and 'speedInput' in b
  return control in (('barrelRotation','tiltDirection') if additive else
                     ('pressure','off','tangentialPressure','perspective','kritaXTiltDegrees',
                      'kritaYTiltDegrees','kritaDeclination')+(('pressureIn',) if pressure_history else ()))
 def valid_absolute(absolute):
  from portable_dynamics import validate_portable_dynamics
  if not isinstance(absolute, dict):
   return False
  try:
   validate_portable_dynamics([{'control':'off','minimum':0,'jitter':0,'combine':{
       'mode':'product','scaling':[],'additive':[],'absolute':absolute}}])
  except (ValueError, KeyError):
   return False
  return True
 def response(v):
  if not isinstance(v,dict):return False
  if 'combine'not in v:return leaf(v,False,pressure_history=True)
  c=v['combine']
  return (set(v)=={'control','minimum','jitter','combine'} and v['control']=='off'
          and v['minimum']==0 and v['jitter']==0 and isinstance(c,dict)
          and not set(c)-{'mode','scaling','additive','constant','absolute'}
          and c.get('mode') in ('product','sum','max','min','difference')
          and isinstance(c.get('scaling'),list) and isinstance(c.get('additive'),list)
          and len(c['scaling'])+len(c['additive'])+int('absolute' in c)<=16
          and (bool(c['scaling'] or c['additive']) or 'absolute' in c)
          and ('absolute' not in c or valid_absolute(c['absolute']))
          and all(leaf(x,False,pressure_history=True) for x in c['scaling'])
          and sum(x.get('control')=='pressureIn' for x in c['scaling'])<=1
          and all(leaf(x,True) for x in c['additive'])
          and ('constant' not in c or type(c['constant']) in (int,float) and 0<=c['constant']<=1))
 def hsv(k,v):
  c=v.get('combine')if isinstance(v,dict)else None
  return isinstance(c,dict)and set(v)=={'control','minimum','jitter','combine'}and v['control']=='off'and v['minimum']==0 and v['jitter']==0 and not set(c)-{'mode','scaling','additive','constant','policy'}and c.get('policy')==('native-hue-v1'if k=='hue'else'native-hsv-strength-v1')and c.get('mode')in('product','sum','max','min','difference')and isinstance(c.get('scaling'),list)and isinstance(c.get('additive'),list)and 1<=len(c['scaling'])+len(c['additive'])<=10 and all(leaf(x,False)for x in c['scaling'])and all(leaf(x,True)for x in c['additive'])and type(c.get('constant'))in(int,float)and 0<=c['constant']<=1
 if 'colorAdjustment'in b and(not isinstance(b['colorAdjustment'],dict)or not all(hsv(k,v)for k,v in b['colorAdjustment'].items())):return False
 if 'spacing'in b and(not isinstance(b['spacing'],dict)or'dynamics'in b['spacing']):return False
 if 'modulations'in b and(not isinstance(b['modulations'],dict)or set(b['modulations'])-{'size','opacity','flow'}or not all(isinstance(v,list)and 1<=len(v)<=3 and all(response(x)for x in v)for v in b['modulations'].values())):return False
 if 'rotation'in b:
  rot=b['rotation']
  if not isinstance(rot,dict)or set(rot)-{'follow','random','composition'}or rot.get('follow')!=0 or rot.get('random')!='none':return False
  if 'composition'in rot:
   c=rot['composition']
   if not isinstance(c,dict)or set(c)-{'strength','additive','scaling','scalingMode','absolute'}or not isinstance(c.get('additive'),list)or not all(leaf(x,True)for x in c['additive'])or'scaling'in c and(not isinstance(c['scaling'],list)or not all(leaf(x,False,pressure_history=True)for x in c['scaling'])or sum(x.get('control')=='pressureIn' for x in c['scaling'])>1):return False
 composition = b.get('rotation', {}).get('composition', {})
 rotation_absolute = 'absolute' in composition
 size_like_absolute = any('absolute' in control.get('combine', {})
                          for controls in b.get('modulations', {}).values() for control in controls)
 if rotation_absolute and not valid_absolute(composition['absolute']):
  return False
 input_policy = b.get('strokeInput')
 if 'strokeInput' in b or rotation_absolute or size_like_absolute:
  if (not isinstance(input_policy, dict) or set(input_policy) - {'version','initialDirection','fanCorners'}
      or type(input_policy.get('version')) is not int or input_policy['version'] != 1
      or input_policy.get('initialDirection') != 'cursorHistory' or not (rotation_absolute or size_like_absolute)):
   return False
  fan = input_policy.get('fanCorners')
  if 'fanCorners' in input_policy and (not rotation_absolute or not isinstance(fan, dict) or set(fan) != {'stepDegrees'}
      or type(fan['stepDegrees']) is not int or not 5 <= fan['stepDegrees'] <= 90):
   return False
 return True
def validate_recorded_pen188(d,depth=0):
 from adapter_sensors872 import adapter_sensor872_scope
 if (d.get('version')==188 or uses_recorded_pen188_controls(d.get('behavior'))and(depth or not adapter_sensor872_scope(d)))and(depth or not recorded_pen188_scope(d)):raise ValueError('Recorded pen controls require closed root Pixel188')
