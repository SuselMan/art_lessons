"""Closed, ordinary constant-pigment Hatching Wash contract."""
import math,re
def hatching_wash223_scope(d):
 if not isinstance(d,dict) or d.get('version')!=223 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
 h=d.get('hatching');tip=d.get('tip');b=d.get('behavior')
 if not isinstance(h,dict) or 'opaqueBackground'in h or not isinstance(tip,dict) or not isinstance(b,dict):return False
 if any(k in d for k in ('texture','mixer','wet','scatter','spray','sketch','bristle','curveTrace','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')) or any(k in tip for k in ('animation','color','material','imageSampling','autoNoise','autoShape')):return False
 if any(k in b for k in ('dual','timing','wetMix','taper','grain','mirror','colorAdjustment','colorMix')) or b.get('erase')is True:return False
 r=b.get('rendering')
 return isinstance(r,dict) and r.get('mode')=='buildUp' and r.get('accumulation')=='alphaDarken' and r.get('blendMode')=='normal' and r.get('wetEdges',0)==0 and r.get('burntEdges',0)==0

def hatching_opaque_wash263_scope(d):
 if not isinstance(d,dict) or type(d.get('version')) is not int or d['version']!=263 or set(d)-{'id','version','model','category','tip','paperInteraction','spacing','flow','flowPer','flowSpan','sizeByPressure','flowByPressure','opacityByPressure','pressureSmoothingPx','opacity','behavior','hatching'}:return False
 h=d.get('hatching')
 if not isinstance(h,dict) or h.get('opaqueBackground',True) is not True:return False
 from krita_hatching import valid_hatching_composite
 if 'composite'in h and not valid_hatching_composite(h['composite'],wash=True):return False
 if set(h)-{'composite','version','angle','separation','thickness','origin','style','intervals','antialias','subpixel','dynamics','opaqueBackground','nativeGeometry'} or type(h.get('version')) is not int or h['version']!=1:return False
 if 'nativeGeometry' in h:
  g=h['nativeGeometry']
  if not isinstance(g,dict) or not (type(g.get('version')) is int and (g['version']==1 and set(g)=={'version','width','height','brushScale'} and type(g['brushScale']) is int and g['brushScale'] in (1,2) or g['version']==2 and set(g)=={'version','width','height'})) or any(type(g[k]) is not int or not 1<=g[k]<=10000 for k in ('width','height')):return False
 def n(v,lo,hi):return type(v) in (int,float) and math.isfinite(v) and lo<=v<=hi
 if not isinstance(d.get('id'),str) or re.fullmatch(r'imported-[a-f0-9]{16,64}',d['id']) is None or d.get('category') not in ('line','paint','wet','soft','texture','scatter') or not n(d.get('paperInteraction'),0,0) or not n(d.get('spacing'),.000001,2) or not n(d.get('flow'),0,1) or d.get('flowPer') not in ('pass','stamp') or not n(d.get('opacity'),0,1) or not n(d.get('pressureSmoothingPx'),0,100) or 'flowSpan' in d and not n(d['flowSpan'],.01,1):return False
 def curve(v,maximum):
  if isinstance(v,list):
   if not 2<=len(v)<=32:return False
   previous=-1
   for point in v:
    if not isinstance(point,list) or len(point)!=2 or not n(point[0],0,1) or not n(point[1],0,maximum) or point[0]<previous:return False
    previous=point[0]
   return True
  if not isinstance(v,dict) or set(v)-{'kind','samples','endpointEpsilon','preserveInputSign'} or v.get('kind')!='uniform' or not isinstance(v.get('samples'),list) or not 2<=len(v['samples'])<=256 or any(not n(x,0,maximum) for x in v['samples']):return False
  return ('endpointEpsilon' not in v or n(v['endpointEpsilon'],0,.001)) and ('preserveInputSign' not in v or type(v['preserveInputSign']) is bool)
 if not curve(d.get('sizeByPressure'),8) or not curve(d.get('flowByPressure'),2) or not curve(d.get('opacityByPressure'),2):return False
 origin=h.get('origin')
 if not n(h.get('angle'),-360,360) or not (n(h.get('separation'),0,0) or n(h.get('separation'),.1,10000)) or not n(h.get('thickness'),0,1000) or not isinstance(origin,list) or len(origin)!=2 or any(not n(v,-1e9,1e9) for v in origin) or h.get('style') not in ('none','perpendicular','minusPlus','plusMinus','moire') or type(h.get('intervals')) is not int or not 1<=h['intervals']<=7 or type(h.get('antialias')) is not bool or type(h.get('subpixel')) is not bool:return False
 dynamics=h.get('dynamics',{})
 if not isinstance(dynamics,dict) or set(dynamics)-{'angle','cross','separation','thickness'} or any(not isinstance(v,list) or len(v)>4 for v in dynamics.values()):return False
 behavior=d.get('behavior')
 if not isinstance(behavior,dict) or set(behavior)-{'version','speedInput','strokeInput','rendering','spacing','dynamics','modulations','erase','precision'} or 'erase' in behavior and behavior['erase'] is not True or type(behavior.get('version')) is not int or behavior['version']!=2:return False
 if 'strokeInput' in behavior and (behavior['strokeInput']!={'version':1,'initialDirection':'cursorHistory'} or type(behavior['strokeInput'].get('version')) is not int):return False
 render=behavior.get('rendering')
 if not isinstance(render,dict) or set(render)!={'mode','blendMode','accumulation','wetEdges','burntEdges','burntEdgesMode'} or render.get('burntEdgesMode')!='multiply':return False
 if any(k in behavior and not isinstance(behavior[k],dict) for k in ('dynamics','modulations')):return False
 targets={'size','angle','roundness','scatter','count','flow','opacity','hue','saturation','brightness','grainDepth','sharpness','softness','lightnessStrength'}
 for section in ('dynamics','modulations'):
  controls=behavior.get(section,{})
  if set(controls)-targets or section=='modulations' and any(not isinstance(v,list) or len(v)>4 for v in controls.values()):return False
 speed=behavior.get('speedInput')
 if 'speedInput' in behavior and (not isinstance(speed,dict) or set(speed)!={'version','space','maximum','estimator'} or type(speed.get('version')) is not int or speed['version']!=1 or speed.get('space')!='view' or speed.get('estimator')!='grafettoEMA30ms' or not n(speed.get('maximum'),.001,1000)):return False
 spacing=behavior.get('spacing')
 if 'spacing' in behavior:
  if not isinstance(spacing,dict) or set(spacing)-{'mode','coefficient','dynamics','isotropic','axisScale','angleOffset'} or spacing.get('mode') not in ('kritaAuto','diameter') or not n(spacing.get('coefficient'),0 if spacing.get('mode')=='diameter' else .001,100):return False
  if 'isotropic' in spacing and type(spacing['isotropic']) is not bool:return False
  if 'angleOffset' in spacing and not n(spacing['angleOffset'],-math.pi,math.pi):return False
  if 'axisScale' in spacing:
   axis=spacing['axisScale']
   if not isinstance(axis,dict) or set(axis)!={'x','y'} or any(not n(axis[k],5e-324,2) for k in axis):return False
  if 'dynamics' in spacing and (not isinstance(spacing['dynamics'],list) or len(spacing['dynamics'])>4):return False
 from portable_dynamics import validate_portable_dynamics
 try:
  for controls in dynamics.values():validate_portable_dynamics(controls)
  if spacing is not None and 'dynamics' in spacing:validate_portable_dynamics(spacing['dynamics'])
  for section in ('dynamics','modulations'):
   for controls in behavior.get(section,{}).values():validate_portable_dynamics([controls] if section=='dynamics' else controls)
 except (ValueError,TypeError,KeyError):return False
 tip=d.get('tip')
 if not isinstance(tip,dict) or set(tip)-{'kind','mask','maskBounds','profile','hardness','aspect','angle','rotation','imageSampling','animation'} or tip.get('kind') not in ('round','bitmap','procedural'):return False
 if 'animation' in tip:
  a=tip['animation']
  from gih_dimensions import valid_pipe_cells
  if tip['kind']!='bitmap' or not isinstance(a,dict) or not valid_pipe_cells(a) or set(a)-{'nativePipeCells','mode','frames','rank','geometry','cursorPolicy','roundingPolicy','dimensions','randomPolicy'} or a.get('mode') not in ('random','incremental','constant','pressure','velocity','angular','xtilt','ytilt','dimensions') or not isinstance(a.get('frames'),list) or not (1 if a.get('mode') in ('angular','dimensions') else 2)<=len(a['frames'])<=(1024 if a.get('mode') in ('dimensions','random') else 256) or a['frames'][0]!=tip.get('mask') or any(not isinstance(x,str) or re.fullmatch(r'asset:[a-f0-9]{64}',x) is None for x in a['frames']):return False
  mode=a['mode']
  if mode=='dimensions':
   from gih_dimensions import validate_dimensions,uses_mode
   try:validate_dimensions(d,structural_only=True)
   except (ValueError,TypeError,KeyError):return False
   angular=uses_mode(a,'angular')
  else:
   if 'dimensions' in a or 'randomPolicy' in a:return False
   angular=mode=='angular'
   if (mode=='angular' and (a.get('cursorPolicy') not in ('first-request-v1','stroke-origin-v1') or type(a.get('rank')) is not int or not 2<=a['rank']<=256)) or (mode!='angular' and 'cursorPolicy' in a):return False
   if (mode in ('xtilt','ytilt') and (a.get('roundingPolicy')!='qt5-half-up-v1' or type(a.get('rank')) is not int or not 2<=a['rank']<=256)) or (mode not in ('xtilt','ytilt') and 'roundingPolicy' in a):return False
  if angular and behavior.get('strokeInput')!={'version':1,'initialDirection':'cursorHistory'}:return False
  if 'geometry' in a:
   g=a['geometry']
   if not isinstance(g,dict) or set(g)!={'version','frames'} or type(g['version']) is not int or g['version']!=1 or not isinstance(g['frames'],list) or len(g['frames'])!=len(a['frames']):return False
   for row in g['frames']:
    if not isinstance(row,dict) or set(row)!={'sourceWidth','sourceHeight','maskBounds'} or any(type(row[k]) is not int or not 1<=row[k]<=2048 for k in ('sourceWidth','sourceHeight')):return False
    m=row['maskBounds']
    if not isinstance(m,dict) or set(m)!={'x','y','width','height'} or not all(n(m[k],0,1) for k in m) or m['width']<1/2048 or m['height']<1/2048 or m['x']+m['width']>1 or m['y']+m['height']>1:return False
   native=h.get('nativeGeometry')
   if native is not None and (native['version']!=2 or native['width']!=g['frames'][0]['sourceWidth'] or native['height']!=g['frames'][0]['sourceHeight']):return False
  if a['mode'] in ('pressure','velocity'):
   if type(a.get('rank')) is not int or not 1<=a['rank']<=(256 if a['mode']=='velocity' else 2147483647):return False
  elif mode not in ('angular','xtilt','ytilt') and 'rank' in a:return False
 if not n(tip.get('hardness'),0,1) or not n(tip.get('aspect'),1,100 if tip.get('profile') else 16) or not n(tip.get('angle'),-2*math.pi,2*math.pi) or tip.get('rotation') not in ('fixed','path','travel'):return False
 if (tip['kind']=='bitmap' or 'mask' in tip) and (not isinstance(tip.get('mask'),str) or re.fullmatch(r'asset:[a-f0-9]{64}',tip['mask']) is None):return False
 if 'maskBounds' in tip:
  bounds=tip['maskBounds']
  if tip['kind']!='bitmap' or not isinstance(bounds,dict) or set(bounds)!={'x','y','width','height'} or not n(bounds['x'],0,1) or not n(bounds['y'],0,1) or not n(bounds['width'],1/2048,1) or not n(bounds['height'],1/2048,1) or bounds['x']+bounds['width']>1 or bounds['y']+bounds['height']>1:return False
 if 'imageSampling' in tip:
  if isinstance(tip.get('animation'),dict) and 'geometry' in tip['animation']:return False
  sampling=tip['imageSampling']
  if tip['kind']!='bitmap' or not isinstance(sampling,dict) or set(sampling)!={'kind','signal','sourceRect'} or sampling['kind']!='integer-pyramid' or sampling['signal'] not in ('inverse-gray','inverse-gray-qt'):return False
  rect=sampling['sourceRect']
  if not isinstance(rect,dict) or set(rect)!={'x','y','width','height'} or any(type(rect[k]) is not int or not (0<=rect[k]<=2047 if k in ('x','y') else 1<=rect[k]<=2048) for k in rect):return False
 if 'profile' in tip:
  p=tip['profile']
  if tip['kind']!='procedural' or 'mask' in tip or not isinstance(p,dict) or set(p)!={'kind','shape','horizontalFade','verticalFade','antialias'} or p['kind']!='standard' or p['shape'] not in ('ellipse','rectangle') or not n(p['horizontalFade'],0,1) or not n(p['verticalFade'],0,1) or type(p['antialias']) is not bool:return False
 elif tip['kind']=='procedural':return False
 without_background={k:v for k,v in h.items() if k!='opaqueBackground'}
 return hatching_wash223_scope({**d,'version':223,'hatching':without_background,'behavior':{k:v for k,v in behavior.items() if k!='erase'},'tip':{k:v for k,v in tip.items() if k not in ('imageSampling','animation')}})

def hatching_noisy_wash266_candidate(d):
 """Closed procedural noisy opaque Wash scope for revision 266."""
 if not isinstance(d,dict) or type(d.get('version')) is not int or d['version']!=266 or not isinstance(d.get('hatching'),dict) or d['hatching'].get('opaqueBackground',True) is not True:return False
 tip=d.get('tip')
 if not isinstance(tip,dict) or tip.get('kind')!='procedural':return False
 noise=tip.get('autoNoise')
 if not isinstance(noise,dict) or set(noise)!={'version','density','randomness'} or type(noise['version']) is not int or noise['version']!=1:return False
 if any(type(noise[k]) not in (int,float) or not math.isfinite(noise[k]) or not 0<=noise[k]<=1 for k in ('density','randomness')):return False
 return hatching_opaque_wash263_scope({**d,'version':263,'hatching':{**d.get('hatching',{}),'opaqueBackground':True},'tip':{k:v for k,v in tip.items() if k!='autoNoise'}})

def hatching_texture_wash267_candidate(d):
 """Structural candidate; asset ownership and runtime admission are separate."""
 if not isinstance(d,dict) or type(d.get('version')) is not int or d['version']!=267 or not isinstance(d.get('hatching'),dict) or d['hatching'].get('opaqueBackground',True) is not True:return False
 t=d.get('texture')
 if not isinstance(t,dict) or set(t)-{'id','eraseId','periodPx','strength','application','patternSize','offset'}:return False
 n=lambda v,a,b:type(v) in (int,float) and math.isfinite(v) and a<=v<=b
 if not isinstance(t.get('id'),str) or re.fullmatch(r'asset:[a-f0-9]{64}',t['id']) is None or not n(t.get('periodPx'),1,8192) or not n(t.get('strength'),0,1):return False
 if 'eraseId' in t and (not isinstance(t['eraseId'],str) or re.fullmatch(r'asset:[a-f0-9]{64}',t['eraseId']) is None):return False
 a=t.get('application')
 if not isinstance(a,dict) or set(a)!={'mode','soft'} or a['mode'] not in ('multiply','subtract','darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop') or type(a['soft']) is not bool:return False
 if 'patternSize' in t:
  p=t['patternSize']
  if not isinstance(p,dict) or set(p)!={'width','height'} or any(type(p[k]) is not int or not 1<=p[k]<=8192 for k in p):return False
 if 'offset' in t:
  o=t['offset']
  if not isinstance(o,dict) or set(o)!={'x','y','randomX','randomY'} or any(not n(o[k],-8192,8192) for k in ('x','y')) or any(type(o[k]) is not bool for k in ('randomX','randomY')):return False
 plain={k:v for k,v in d.items() if k!='texture'}
 b=plain.get('behavior')
 if not isinstance(b,dict) or ('erase' in b and b['erase'] is not True):return False
 plain['behavior']={k:v for k,v in b.items() if k!='erase'}
 return hatching_opaque_wash263_scope({**plain,'version':263,'hatching':{**plain.get('hatching',{}),'opaqueBackground':True}}) or hatching_noisy_wash266_candidate({**plain,'version':266})

def hatching_timed_wash195_scope(d):
 if not isinstance(d,dict) or d.get('version')!=195:return False
 h=d.get('hatching');b=d.get('behavior')
 if not isinstance(h,dict) or ('opaqueBackground' in h and h['opaqueBackground'] is not True) or not isinstance(b,dict):return False
 timing=b.get('timing')
 if not isinstance(timing,dict) or timing.get('version')!=2:return False
 return hatching_opaque_wash263_scope({**d,'version':263,'hatching':{**h,'opaqueBackground':True},'behavior':{k:v for k,v in b.items() if k!='timing'}})

def hatching_mask_wash265_candidate(d):
 """WIP structural candidate only: not authority to import or paint."""
 from independent_mask190 import component190, MODES
 if not isinstance(d,dict) or type(d.get('version')) is not int or d['version']!=265:return False
 b=d.get('behavior'); h=d.get('hatching')
 if not isinstance(b,dict) or not isinstance(h,dict):return False
 dual=b.get('dual')
 if not isinstance(dual,dict) or set(dual)-{'brush','blendMode','sampling','sizePolicy'} or dual.get('sampling')!='independent' or dual.get('blendMode') not in MODES.values() or not component190(dual.get('brush'),False,190):return False
 child_tip=dual['brush'].get('tip',{})
 if 'imageSampling' in child_tip and isinstance(child_tip.get('animation'),dict) and 'geometry' in child_tip['animation']:return False
 size=dual.get('sizePolicy')
 if 'sizePolicy' in dual and (not isinstance(size,dict) or set(size)!={'kind','diameter'} or size.get('kind')!='resource' or type(size.get('diameter')) not in (int,float) or not math.isfinite(size['diameter']) or not .01<=size['diameter']<=10000):return False
 if 'opaqueBackground' in h and h['opaqueBackground'] is not True:return False
 if 'erase' in b and b['erase'] is not True:return False
 behavior={k:v for k,v in b.items() if k not in ('dual','timing','erase')}
 root={**d,'hatching':{**h,'opaqueBackground':True},'behavior':{**behavior,**({'erase':True} if b.get('erase') is True else {})}}
 if 'timing' in b:
  tip=root.get('tip')
  if not isinstance(tip,dict):return False
  plain={k:v for k,v in root.items() if k!='texture'}
  if not hatching_timed_wash195_scope({**plain,'version':195,'tip':{k:v for k,v in tip.items() if k!='autoNoise'},'behavior':{**behavior,'timing':b['timing']}}):return False
 if 'texture' in d:return hatching_texture_wash267_candidate({**root,'version':267})
 untextured={**root,'behavior':behavior}
 return hatching_opaque_wash263_scope({**untextured,'version':263}) or hatching_noisy_wash266_candidate({**untextured,'version':266})
