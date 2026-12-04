"""Scoped native Deform spacing above the historical sampler bound."""
import math

def deform_wide214_scope(d):
 if not isinstance(d,dict) or d.get('version')!=214 or d.get('model')!='mixer' or d.get('paperInteraction')!=0:return False
 deform=d.get('deform');tip=d.get('tip');mixer=d.get('mixer');behavior=d.get('behavior')
 if not all(isinstance(x,dict) for x in (deform,tip,mixer,behavior)):return False
 if ('sourcePolicy' in deform and deform['sourcePolicy']!='canonical-begin-v1') or tip.get('kind')!='round' or mixer.get('source')!='previousCanvas':return False
 if set(deform)-{'version','sourcePolicy','mode','amount','counter','bilinear','density','jitter','baseScale','nativeAspect','rotationBase','rotationConstant','composite'} or deform.get('version')!=1:return False
 if 'nativeAspect' in deform and (type(deform['nativeAspect']) not in (int,float) or not math.isfinite(deform['nativeAspect']) or not .01<=deform['nativeAspect']<=2):return False
 if 'rotationBase' in deform and (type(deform['rotationBase']) not in (int,float) or not math.isfinite(deform['rotationBase']) or not -2*math.pi<=deform['rotationBase']<=2*math.pi):return False
 if 'rotationConstant' in deform and (deform['rotationConstant'] is not True or 'rotationBase' not in deform):return False
 if type(deform.get('mode')) is not int or not 1<=deform['mode']<=8:return False
 for key,lo,hi in (('amount',0,1),('density',0,1),('jitter',0,10),('baseScale',.01,10)):
  v=deform.get(key)
  if type(v) not in (int,float) or not math.isfinite(v) or not lo<=v<=hi:return False
 if type(deform.get('counter')) is not bool or type(deform.get('bilinear')) is not bool:return False
 if any(k in mixer for k in ('algorithm','sampling','foreground','paintThickness')):return False
 if any(k in d for k in ('experiment','particle','grid','hatching','sketch','spray','bristle','curveTrace','scatter','texture','wet','clone','filter','mypaint','tangentNormal')):return False
 if 'erase' in behavior and (behavior['erase'] is not True or mixer.get('smearAlpha') is not False):return False
 if behavior.get('version')!=2 or any(k in behavior for k in ('dual','timing','wetMix','taper')):return False
 render=behavior.get('rendering');spacing=behavior.get('spacing')
 if not isinstance(render,dict) or render.get('accumulation')!='directOver' or render.get('blendMode')!='normal' or render.get('wetEdges')!=0 or render.get('burntEdges')!=0:return False
 if not isinstance(spacing,dict) or set(spacing)!={'mode','coefficient','isotropic'} or spacing.get('mode')!='diameter' or spacing.get('isotropic') is not True:return False
 value=spacing.get('coefficient')
 return type(value) in (int,float) and math.isfinite(value) and 100<value<=500
