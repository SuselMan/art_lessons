"""Native-only194 lowering, preserving actual KPP identity and mask primitives."""
from native_timing195 import clock_enabled,SKETCH_BOOL_FIELDS
import base64,copy,io,math,re,xml.etree.ElementTree as ET
from collections import ChainMap
from PIL import Image
from native_mask190 import png_preset,text_resource
from sketch_spray194 import COMPONENT194,NATIVE_MODES,validate194

def lower_masking_child194(root,params,name,catalog,resources):
 """Lower the native Pixel masking component of a Sketch/Spray Wash pair.

 The child reuses the ordinary Pixel component parser under the190 context,
 exactly like the native190 pair; only the whole194 parent is new.  The seven
 masking UI options and the absent child clock are enforced before lowering."""
 from krita_import import enabled,xml,_preset_impl
 from independent_mask190 import COMPONENT190
 prefix='MaskingBrush/Preset/'
 child_params={k[len(prefix):]:v for k,v in params.items()if k.startswith(prefix)}
 if not child_params:raise ValueError('Missing native masking component')
 if enabled(child_params.get('MaskingBrush/Enabled')):raise ValueError('Nested native masks unsupported')
 options7={'Opacity','Flow','Size','Ratio','Rotation','Mirror','Scatter'}
 for key,value in child_params.items():
  if key.startswith('Pressure')and enabled(value)and key[8:]not in options7:raise ValueError('Active option outside native masking UI: '+key)
 if any(enabled(child_params.get(k))for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Masking UI has no independent child airbrush clock')
 node=ET.Element('Preset',{'paintopid':'paintbrush','name':(root.get('name')or name)+' masking component'})
 for key,value in child_params.items():
  original=next((p for p in root.findall('param')if p.get('name')==prefix+key),None)
  attrs=dict(original.attrib)if original is not None else{}
  attrs['name']=key
  # Outer parsing already decoded QByteArray values; the child parser reads
  # them again from its synthetic KPP, so preserve the encoded representation.
  if attrs.get('type')=='bytearray':value=base64.b64encode(value.encode('utf-8')).decode('ascii')
  ET.SubElement(node,'param',attrs).text=value
 for record in root:
  if record.tag!='param':node.append(copy.deepcopy(record))
 warning=None;definition=xml(child_params.get('brush_definition')or'<Brush/>')
 if definition.get('type')=='kis_text_brush':
  definition,warning=text_resource(definition,resources)
  brush_node=next(p for p in node.findall('param')if p.get('name')=='brush_definition')
  text=ET.tostring(definition,encoding='unicode')
  brush_node.text=base64.b64encode(text.encode('utf-8')).decode('ascii') if brush_node.get('type')=='bytearray' else text
 token=COMPONENT190.set(True)
 try:
  result=_preset_impl(png_preset(node),name,catalog,resources,0,stroke_input=False,timed_input=True,_allow_texture_material=True,_native_sampling_candidate=None,_primary_clock_read=False,_default_input_policy=None)
 finally:COMPONENT190.reset(token)
 bad=[n['feature']for n in result['compatibility']if n['status']=='unsupported']
 if bad:raise ValueError('Unlowered native194 masking component options: '+', '.join(bad))
 child=result['descriptor'];child['version']=190
 return child,result,warning

def lower194(data,root,params,name,catalog,external,resource):
 from krita_import import enabled,xml,preset_preview
 from independent_mask190 import COMPONENT190
 from texture_combinations191 import COMPONENT191
 from brush_contract import compatibility,finalize_identity
 engine=root.get('paintopid')
 if engine not in('sketchbrush','spraybrush'):raise ValueError('194 requires genuine native Sketch/Spray origin')
 if any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Expanded194 stationary timers are a separate item')
 raw=params.get('CompositeOp','normal');composite=NATIVE_MODES.get(raw)
 if composite is None:raise ValueError('Unknown native194 composite: '+raw)
 erase=composite=='erase'or any(clock_enabled(params, k)for k in('EraserMode','Krita/erase'))
 if erase:composite='normal'
 action=params.get('PaintOpAction','1')
 if action not in('1','2'):raise ValueError('Unknown native194 PaintingMode')
 # Krita freehand creates the masking renderer only for indirect Wash; BuildUp
 # never paints the child, so a canonical mask is lowered only for Wash.
 masking=enabled(params.get('MaskingBrush/Enabled'))and action=='2'
 values={**params,'CompositeOp':'normal','EraserMode':'false','Krita/erase':'false','PaintOpAction':'1','FlowValue':'1','PressureFlow':'false','SoftnessValue':'1','PressureSoftness':'false','PressureSharpness':'false','Texture/Pattern/Enabled':'false','MaskingBrush/Enabled':'false','PressureScatter':'false','PressureRatio':'false','PressureMirror':'false'}
 if engine=='sketchbrush':
  for key in SKETCH_BOOL_FIELDS.intersection(values):
   values[key]='false' if str(values[key]).lower() in ('','0','false') else 'true'
 # Native Spray reads this independent colour flag using Qt getBool.
 # The outer reader already decoded QByteArray before this bridge.
 spray_opacity_qt=(engine=='spraybrush' and params.get('PaintOpAction')=='1' and all(str(params.get(k,'')).lower() in ('','0','false') for k in ('MaskingBrush/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','EraserMode','Krita/erase')))
 if engine=='spraybrush' and 'ColorOption/colorPerParticle' in values:
  from native_timing195 import _native_bool
  values['ColorOption/colorPerParticle']='true' if _native_bool(params,'ColorOption/colorPerParticle') else 'false'
 if engine=='spraybrush' and not spray_opacity_qt:
  from native_timing195 import _native_bool
  for key in ('ColorOption/useRandomOpacity','ColorOption/sampleInputColor','ColorOption/fillBackground','ColorOption/mixBgColor','ColorOption/useRandomHSV'):
   if key in params and enabled(params[key]) != _native_bool(params,key):
    raise ValueError('Unsupported Spray Qt color boolean outside BuildUp: '+key)
 # Native getInt/getDouble return zero when these properties are absent.
 # The positive-geometry descriptor cannot represent that case yet: do not
 # silently substitute the synthetic bridge defaults 100, 1 and 1.
 if spray_opacity_qt:
  missing_geometry=[key for key in ('Spray/diameter','Spray/scale','Spray/aspect') if key not in params]
  if missing_geometry:raise ValueError('Unsupported zero native Spray geometry: missing '+', '.join(missing_geometry))
 # KisSprayOpOptionData::read uses getDouble without a fallback; a missing
 # particle count is zero, not the synthetic importer's historical default.
 if spray_opacity_qt and 'Spray/particleCount' not in params:
  values['Spray/particleCount']='0'
 # Krita's getDouble(SPRAY_COVERAGE) likewise defaults to zero.  It is
 # relevant to the resulting descriptor only when useDensity is active.
 if spray_opacity_qt and 'Spray/coverage' not in params:
  values['Spray/coverage']='0'
 # The native reader also uses getDouble without fallback for jitter amount.
 if spray_opacity_qt and 'Spray/jitterMoveAmount' not in params:
  values['Spray/jitterMoveAmount']='0'
 # Native getDouble(SPRAY_SPACING) has no fallback and returns zero when absent.
 if spray_opacity_qt and 'Spray/spacing' not in params:
  values['Spray/spacing']='0'
 # Krita stores getInt(SPRAY_DIAMETER) in a quint16.  Preserve its integer
 # conversion and narrowing for explicit values; zero remains unsupported.
 if spray_opacity_qt and 'Spray/diameter' in params:
  from brush_numeric import qt_text_int
  original=next((p for p in root.findall('param') if p.get('name')=='Spray/diameter'),None)
  values['Spray/diameter']=str(qt_text_int(params['Spray/diameter'],bytearray=original is not None and original.get('type')=='bytearray') & 0xffff)
 # Shape geometry is read with QVariant::toInt, not floating-point parsing.
 # Missing dimensions and native zero-size handling remain separate work.
 if spray_opacity_qt and str(params.get('SprayShape/enabled','true')).lower() not in ('','0','false'):
  from brush_numeric import qt_text_int
  for key in ('SprayShape/width','SprayShape/height'):
   if key in params:
    original=next((p for p in root.findall('param') if p.get('name')==key),None)
    values[key]=str(qt_text_int(params[key],bytearray=original is not None and original.get('type')=='bytearray'))
 sample_source_node=next((p for p in root.findall('param') if p.get('name')=='ColorOption/sampleInputColor'),None)
 sample_source_value=params.get('ColorOption/sampleInputColor','')
 sample_new_qt=bool(spray_opacity_qt and sample_source_node is not None and isinstance(sample_source_value,str) and (sample_source_node.get('type')=='bytearray' or sample_source_value.lower() not in ('','0','1','true','false')))
 if spray_opacity_qt:
  for key in ('ColorOption/useRandomOpacity','ColorOption/sampleInputColor','ColorOption/fillBackground','ColorOption/mixBgColor','ColorOption/useRandomHSV'):
   if key in values:
    value=values[key]
    if not isinstance(value,str):raise ValueError('Unsupported Spray color boolean type')
    values[key]='false' if value.lower() in ('','0','false') else 'true'
 # KisColorOptionData reads the active HSV channels using QVariant::toInt.
 # Values have been decoded once already; preserve the native Qt text type.
 if spray_opacity_qt and values.get('ColorOption/useRandomHSV')=='true':
  from brush_numeric import qt_text_int
  for key in ('ColorOption/hue','ColorOption/saturation','ColorOption/value'):
   if key in values:
    original=next((p for p in root.findall('param') if p.get('name')==key),None)
    values[key]=str(qt_text_int(values[key],bytearray=original is not None and original.get('type')=='bytearray'))
 # Modern native read() defaults missing ShapeDynamics/enabled to false;
 # do not inherit the unrelated SprayShape/enabled field in this scope.
 modern_shape_dynamics=params.get('ShapeDynamicsVersion','2.2')!='2.2'
 if spray_opacity_qt and modern_shape_dynamics and 'ShapeDynamics/enabled' not in params:
  values['ShapeDynamics/enabled']='false'
 # ShapeDynamics 2.3 uses getBool for enabled and its individual switches.
 # New typed/noncanonical enabled admits bounded size, rotation and follow controls.
 shape_enabled_node=next((p for p in root.findall('param') if p.get('name')=='ShapeDynamics/enabled'),None)
 shape_value=params.get('ShapeDynamics/enabled','')
 shape_enabled_new=bool(spray_opacity_qt and modern_shape_dynamics and shape_enabled_node is not None and isinstance(shape_value,str) and (shape_enabled_node.get('type')=='bytearray' or shape_value.lower() not in ('','0','1','true','false')))
 if shape_enabled_new:
  values['ShapeDynamics/enabled']='false' if shape_value.lower() in ('','0','false') else 'true'
 random_size_qt=(spray_opacity_qt and modern_shape_dynamics and values.get('ShapeDynamics/enabled','').lower() in ('true','1') and shape_enabled_node is not None and (shape_enabled_new or shape_enabled_node.get('type')!='bytearray'))
 # Native getDouble(key) has a zero default; the legacy adapter's historical
 # .5/1 defaults must not be used for missing active rotation weights. Keep
 # the newly admitted noncanonical/typed flags under their existing guard.
 if random_size_qt and not shape_enabled_new:
  for flag,weight in (('randomRotation','randomRotationWeight'),('followCursor','followCursorWeigth'),('followDrawingAngle','followDrawingAngleWeigth')):
   flag_key='ShapeDynamics/'+flag;weight_key='ShapeDynamics/'+weight
   node=next((p for p in root.findall('param') if p.get('name')==flag_key),None)
   value=params.get(flag_key,'')
   if node is not None and node.get('type')!='bytearray' and isinstance(value,str) and value.lower() in ('true','1') and weight_key not in values:
    values[weight_key]='0'
 if random_size_qt and 'ShapeDynamics/randomSize' in values:
  value=values['ShapeDynamics/randomSize']
  if not isinstance(value,str):raise ValueError('Unsupported Spray random size boolean type')
  values['ShapeDynamics/randomSize']='false' if value.lower() in ('','0','false') else 'true'
 fixed_angle_folded=False
 # ShapeDynamics fixedRotation is also Qt bool; its active angle is getInt.
 if random_size_qt and 'ShapeDynamics/fixedRotation' in values:
  value=values['ShapeDynamics/fixedRotation']
  if not isinstance(value,str):raise ValueError('Unsupported Spray fixed rotation boolean type')
  values['ShapeDynamics/fixedRotation']='false' if value.lower() in ('','0','false') else 'true'
 if random_size_qt and values.get('ShapeDynamics/fixedRotation')=='true' and 'ShapeDynamics/fixedAngle' in values:
  from brush_numeric import qt_text_int
  original=next((p for p in root.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle'),None)
  native_angle=qt_text_int(values['ShapeDynamics/fixedAngle'],bytearray=original is not None and original.get('type')=='bytearray') & 0xffff
  # Only reduce turns when Krita does not interpolate this angle with
  # another angle; otherwise modulo reduction changes the interpolation.
  if native_angle>360:
   for flag in ('randomRotation','followCursor','followDrawingAngle'):
    v=params.get('ShapeDynamics/'+flag,'')
    if not isinstance(v,str) or v.lower() not in ('','0','false'):
     raise ValueError('Spray quint16 fixed angle with interpolation is unsupported')
   native_angle%=360;fixed_angle_folded=True
  values['ShapeDynamics/fixedAngle']=str(native_angle)
 # A newly admitted randomRotation boolean must not pick our legacy .5
 # default: native getDouble returns 0 for a missing/invalid weight.
 random_rotation_changed=False
 if random_size_qt and 'ShapeDynamics/randomRotation' in values:
  key='ShapeDynamics/randomRotation';value=values[key]
  if not isinstance(value,str):raise ValueError('Unsupported Spray random rotation boolean type')
  original=next((p for p in root.findall('param') if p.get('name')==key),None)
  random_rotation_changed=shape_enabled_new or value.lower() not in ('','0','false','1','true') or original is not None and original.get('type')=='bytearray'
  if random_rotation_changed:
   values[key]='false' if value.lower() in ('','0','false') else 'true'
   if values[key]=='true':
    weight=values.get('ShapeDynamics/randomRotationWeight','0')
    if not isinstance(weight,str) or re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',weight.strip()) is None:
     raise ValueError('Noncanonical Spray random rotation requires finite weight')
    n=float(weight)
    if not math.isfinite(n) or not 0<=n<=1:raise ValueError('Noncanonical Spray random rotation weight outside0..1')
    values['ShapeDynamics/randomRotationWeight']=str(n)
 # Krita uses getBool/getDouble for cursor-follow. Require a finite
 # weight for newly admitted spellings: native absent weight is zero whereas
 # the historical adapter's missing-weight default is one.
 follow_cursor_changed=False
 if random_size_qt and 'ShapeDynamics/followCursor' in values:
  key='ShapeDynamics/followCursor';value=values[key]
  if not isinstance(value,str):raise ValueError('Unsupported Spray follow cursor boolean type')
  original=next((p for p in root.findall('param') if p.get('name')==key),None)
  follow_cursor_changed=shape_enabled_new or value.lower() not in ('','0','false','1','true') or original is not None and original.get('type')=='bytearray'
  if follow_cursor_changed:
   values[key]='false' if value.lower() in ('','0','false') else 'true'
   if values[key]=='true':
    weight=values.get('ShapeDynamics/followCursorWeigth','0')
    if not isinstance(weight,str) or re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',weight.strip()) is None:
     raise ValueError('Noncanonical Spray follow cursor requires finite weight')
    n=float(weight)
    if not math.isfinite(n) or not 0<=n<=1:raise ValueError('Noncanonical Spray follow cursor weight outside0..1')
    values['ShapeDynamics/followCursorWeigth']=str(n)
 # The native drawing-angle follower is also getBool/getDouble. As with
 # followCursor, use native zero for a missing weight in newly admitted Qt spellings.
 follow_angle_changed=False
 if random_size_qt and 'ShapeDynamics/followDrawingAngle' in values:
  key='ShapeDynamics/followDrawingAngle';value=values[key]
  if not isinstance(value,str):raise ValueError('Unsupported Spray follow drawing angle boolean type')
  original=next((p for p in root.findall('param') if p.get('name')==key),None)
  follow_angle_changed=shape_enabled_new or value.lower() not in ('','0','false','1','true') or original is not None and original.get('type')=='bytearray'
  if follow_angle_changed:
   values[key]='false' if value.lower() in ('','0','false') else 'true'
   if values[key]=='true':
    weight=values.get('ShapeDynamics/followDrawingAngleWeigth','0')
    if not isinstance(weight,str) or re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',weight.strip()) is None:
     raise ValueError('Noncanonical Spray follow drawing angle requires finite weight')
    n=float(weight)
    if not math.isfinite(n) or not 0<=n<=1:raise ValueError('Noncanonical Spray follow drawing angle weight outside0..1')
    values['ShapeDynamics/followDrawingAngleWeigth']=str(n)
 # Sketch Density uses the same checkable Qt curve option. Limit the
 # normalized path to an explicit ordinary, unmasked, untimed Build-up.
 density_qt=(engine=='sketchbrush' and params.get('PaintOpAction')=='1' and all(str(params.get(k,'')).lower() in ('','0','false') for k in ('MaskingBrush/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','EraserMode','Krita/erase')))
 if density_qt:
  density_changed=False
  for key in ('PressureDensity','DensityUseCurve'):
   if key in values:
    value=values[key]
    if not isinstance(value,str):raise ValueError('Unsupported Sketch Density boolean type')
    normalized='false' if value.lower() in ('','0','false') else 'true'
    original=next((p for p in root.findall('param') if p.get('name')==key),None)
    density_changed|=value.lower() not in ('','0','false','1','true') or original is not None and original.get('type')=='bytearray'
    values[key]=normalized
  # The earlier generic preflight did not see noncanonical checked flags.
  # Only the ordinary pressure sensor is safe without rerunning that preflight.
  if density_changed and values.get('PressureDensity')=='true' and values.get('DensityUseCurve','true')=='true':
   sensor=xml(values.get('DensitySensor') or '<params id="pressure"/>')
   if sensor.get('id')!='pressure' or list(sensor.findall('ChildSensor')):
    raise ValueError('Noncanonical Sketch Density requires ordinary pressure sensor')
 # Offset scale shares Density's native checkable curve reader. Reuse the
 # ordinary root boundary and preserve the preflight guard for typed values.
 if density_qt:
  offset_changed=False
  for key in ('PressureOffset scale','Offset scaleUseCurve'):
   if key in values:
    value=values[key]
    if not isinstance(value,str):raise ValueError('Unsupported Sketch Offset scale boolean type')
    original=next((p for p in root.findall('param') if p.get('name')==key),None)
    offset_changed|=value.lower() not in ('','0','false','1','true') or original is not None and original.get('type')=='bytearray'
    values[key]='false' if value.lower() in ('','0','false') else 'true'
  if offset_changed and values.get('PressureOffset scale')=='true' and values.get('Offset scaleUseCurve','true')=='true':
   sensor=xml(values.get('Offset scaleSensor') or '<params id="pressure"/>')
   if sensor.get('id')!='pressure' or list(sensor.findall('ChildSensor')):
    raise ValueError('Noncanonical Sketch Offset scale requires ordinary pressure sensor')
 if engine=='sketchbrush' and values.get('PressureLine width','').lower() in ('yes','no'):
  values['PressureLine width']='true'
 kept={'Size','Opacity','Rotation'}|({'Line width','Offset scale','Density'}if engine=='sketchbrush'else set())
 ignored=[]
 unused={'Flow','Softness','Sharpness','Scatter','Ratio','Mirror','Texture/Strength/','LightnessStrength','PaintThickness','Gradient','Hue','Saturation','Value','h','s','v','SmudgeRate','ColorRate','SmudgeRadius'}|({'Line width','Offset scale','Density'}if engine=='spraybrush'else set())
 for k,v in params.items():
  if k.startswith('Pressure')and k[8:]in unused:
   if enabled(v):ignored.append(k)
   values[k]='false'
 for k in('Texture/Pattern/Enabled','MaskingBrush/Enabled'):
  if clock_enabled(params, k)and not(k=='MaskingBrush/Enabled'and masking):ignored.append(k)
 node=copy.deepcopy(root);resources=ChainMap({},external);definition=xml(values.get('brush_definition')or'<Brush/>');text_warning=None
 if definition.get('type')=='kis_text_brush':
  definition,text_warning=text_resource(definition,resources);values['brush_definition']=ET.tostring(definition,encoding='unicode')
 for p in list(node):
  if p.tag=='param':node.remove(p)
 for k,v in values.items():
  original=next((p for p in root.findall('param') if p.get('name')==k),None)
  attrs=dict(original.attrib) if original is not None else {'name':k}
  # Values here have already passed the outer bytearray decoder.  These
  # Sketch options must not be decoded again by the private Pixel bridge.
  # Limit the conversion to canonical booleans; existing guards and the
  # behaviour of unrelated or noncanonical properties remain unchanged.
  if (engine=='sketchbrush' and k in ('PressureOffset scale','Offset scaleUseCurve','PressureLine width','Line widthUseCurve')
      and attrs.get('type')=='bytearray' and v in ('true','false','1','0')):
   attrs.pop('type')
  if density_qt and k in ('PressureOffset scale','Offset scaleUseCurve') and attrs.get('type')=='bytearray':
   attrs.pop('type')
  elif density_qt and (k.startswith('Offset scale') or k in ('CustomOffset scale','CurveOffset scale')) and attrs.get('type')=='bytearray':
   # Outer reader already decoded these; private preflight expects XML text.
   attrs.pop('type')
  if density_qt and k in ('PressureDensity','DensityUseCurve') and attrs.get('type')=='bytearray':
   attrs.pop('type')
  elif density_qt and (k.startswith('Density') or k in ('CustomDensity','CurveDensity')) and attrs.get('type')=='bytearray':
   # The outer reader already decoded these values. The bridge preflight
   # reads sensor XML before its own bytearray decoder, so retain decoded
   # text as QString rather than decoding it twice or parsing base64 as XML.
   attrs.pop('type')
  if engine=='spraybrush' and k=='ColorOption/colorPerParticle' and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if spray_opacity_qt and k in ('ColorOption/useRandomOpacity','ColorOption/sampleInputColor','ColorOption/fillBackground','ColorOption/mixBgColor','ColorOption/useRandomHSV') and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if spray_opacity_qt and values.get('ColorOption/useRandomHSV')=='true' and k in ('ColorOption/hue','ColorOption/saturation','ColorOption/value') and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if spray_opacity_qt and k in ('SprayShape/width','SprayShape/height') and attrs.get('type')=='bytearray' and str(params.get('SprayShape/enabled','true')).lower() not in ('','0','false'):
   attrs.pop('type')
  if spray_opacity_qt and k=='Spray/diameter' and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if shape_enabled_new and k=='ShapeDynamics/enabled' and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if random_size_qt and k=='ShapeDynamics/randomSize' and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if random_size_qt and (k=='ShapeDynamics/fixedRotation' or k=='ShapeDynamics/fixedAngle' and values.get('ShapeDynamics/fixedRotation')=='true') and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if random_rotation_changed and k in ('ShapeDynamics/randomRotation','ShapeDynamics/randomRotationWeight') and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if follow_cursor_changed and k in ('ShapeDynamics/followCursor','ShapeDynamics/followCursorWeigth') and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if follow_angle_changed and k in ('ShapeDynamics/followDrawingAngle','ShapeDynamics/followDrawingAngleWeigth') and attrs.get('type')=='bytearray':
   attrs.pop('type')
  if k=='SizeUseCurve' and attrs.get('type')=='bytearray' and v in ('true','false','1','0'):
   attrs.pop('type')
  # This value was decoded by the public reader. Preserve its QByteArray type
  # and restore its encoding for the private Pixel reader's own decode.
  if engine=='sketchbrush' and k in SKETCH_BOOL_FIELDS:attrs.pop('type',None)
  if engine=='sketchbrush' and k=='Sketch/lineWidth' and attrs.get('type')=='bytearray':v=base64.b64encode(v.encode('utf-8')).decode('ascii')
  ET.SubElement(node,'param',attrs).text=v
 private=png_preset(node)
 def resolve(key):
  if key in resources:return resources[key]
  return resource(key)
 tokens=[(COMPONENT194,COMPONENT194.set(True)),(COMPONENT190,COMPONENT190.set(True)),(COMPONENT191,COMPONENT191.set(True))]
 try:
  if engine=='sketchbrush':
   from krita_sketch import sketch_preset
   result=sketch_preset(private,node,values,name,catalog,resources,resolve)
  else:
   from krita_spray import spray_preset
   result=spray_preset(private,node,values,name,catalog,resources,resolve)
 finally:
  for variable,token in reversed(tokens):variable.reset(token)
 d=result['descriptor'];d['version']=194;b=d['behavior'];family=d['sketch'if engine=='sketchbrush'else'spray'];family['composite']=composite
 if erase:b['erase']=True
 b['rendering'].update(mode='buildUp',blendMode='normal',accumulation='alphaDarken'if action=='2'else'directOver',wetEdges=0,burntEdges=0)
 b.setdefault('strokeInput',{'version':1,'initialDirection':'cursorHistory'})
 for k in('mirror','scatter','softness','grain','wetMix','dual','taper','edgeBleed'):b.pop(k,None)
 for table in('dynamics','modulations'):
  if table in b:
   for target in('flow','softness','sharpness','roundness','grainDepth','lightnessStrength','scatter'):b[table].pop(target,None)
   if not b[table]:b.pop(table)
 d.update(flow=1,flowPer='stamp',flowByPressure=[[0,1],[1,1]],paperInteraction=0)
 for key in('texture','wet','scatter'):d.pop(key,None)
 if engine=='sketchbrush':
  if family['mode']=='mask':family['maskSignal']='native-dab-v1'
  else:family.pop('maskSignal',None);family.pop('maskSize',None)
 else:
  # A sampled image particle never reads the captured canvas. Avoid opening
  # that known snapshot issue to newly admitted typed/noncanonical Qt flags.
  # Existing canonical imports retain their historical descriptor behavior.
  tip_color=d.get('tip',{}).get('color')
  if sample_new_qt and family['color'].get('sampleInput') and (family['particle'].get('image') or isinstance(tip_color,dict) and 'planes' in tip_color):
   raise ValueError('Noncanonical Spray image sampling requires separate snapshot policy')
  # Only a genuinely consumed mask colour source needs the BEGIN snapshot.
  if family['particle'].get('image'):d['tip'].pop('sourceGeometry',None)
  if family['color'].get('sampleInput'):family['color']['sourcePolicy']='canonical-begin-v1'
 if masking:
  from curve_transfer import scaled_curve
  from independent_mask190 import MODES
  from krita_import import numeric
  child,child_result,text_warning_child=lower_masking_child194(root,params,name,catalog,resources)
  dual={'brush':child,'blendMode':MODES.get(params.get('MaskingBrush/MaskingCompositeOp','multiply')),'sampling':'independent'}
  if dual['blendMode']is None:raise ValueError('Unknown native masking composite')
  if enabled(params.get('MaskingBrush/UseMasterSize','true')):
   ratio=numeric(params.get('MaskingBrush/MasterSizeCoeff'),1)
   if not math.isfinite(ratio)or not .01<=ratio<=8:raise ValueError('Native master size coefficient outside existing.01..8 bound')
   child['sizeByPressure']=scaled_curve(child['sizeByPressure'],ratio)
   if child.get('tip',{}).get('generatorSize')=={'version':1,'authoredDiameter':0}:
    child['tip']['generatorSize'].update(masterCoefficient=ratio,maxDiameter=3000)
    child_result['compatibility'].append(compatibility('zeroGeneratorMaster','Assumes the default Krita maximum masking size of 3000; native setting and replay need verification.'))
  else:
   size=child_result.get('sourceDefaults',{}).get('sizePx')
   if size==0 and child.get('tip',{}).get('generatorSize')=={'version':1,'authoredDiameter':0}:size=.01
   if type(size)not in(int,float)or not math.isfinite(size)or not .01<=size<=10000:raise ValueError('Missing native configured child diameter')
   dual['sizePolicy']={'kind':'resource','diameter':size}
  b['dual']=dual
  finalize_identity(child,data+b'\0MaskingBrush/Preset/')
  result['compatibility'].extend({**note,'feature':'masking.'+note['feature']}for note in child_result['compatibility'])
  if text_warning_child:result['compatibility'].append(compatibility('masking.nativeText194',text_warning_child))
  result['compatibility'].append(compatibility('maskingBrush194','Native Sketch/Spray Wash masking child retained as an independent GrayA mask component with accumulated creamy composite, separate cursor/state and ten factory mask operations; no Qt/ICC/U8/native RNG or pixel identity claim.','supported'))
 validate194(d)
 from krita_tilt215 import upgrade_sketch194
 if upgrade_sketch194(d):
  validate194(d)
  result['compatibility'].append(compatibility('sketchSprayTilt194','Krita tilt normalization is retained in the native Sketch/Spray194 renderer; input-device and raster differences require comparison.'))
 bad=[n['feature']for n in result['compatibility']if n['status']=='unsupported']
 if bad:raise ValueError('Unlowered active native194 options: '+', '.join(bad))
 if ignored:result['compatibility'].append(compatibility('ignoredNative194','Native consumer does not instantiate these copied Pixel options: '+', '.join(sorted(set(ignored))), 'supported'))
 result['compatibility']=[n for n in result['compatibility']if n['feature']not in('sketchMask','sketch','spraySourceTiming','sprayCurveAA')]
 result['compatibility'].append(compatibility('sketchSpray194','Whole native masks, per-request source inputs, selected composite and PaintingMode retained. Original mask/particle geometry and native selector call boundary remain independent; Qt/ICC/U8/native RNG/line pixel identity is not claimed.'))
 if fixed_angle_folded:result['compatibility'].append(compatibility('sprayFixedAngleTurns','Krita quint16 angle reduced modulo a full turn only when random/follow interpolation is disabled. Native floating-point and rasterization identity are not claimed.'))
 if text_warning:result['compatibility'].append(compatibility('nativeText194',text_warning))
 image=Image.open(io.BytesIO(data));image.load();result.update(name=root.get('name')or name,preview=preset_preview(image));result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported'];finalize_identity(d,data);return result
