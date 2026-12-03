"""Tangent Normal uses the ordinary mask/sensors with RGB vector encoding."""
from native_timing195 import clock_enabled, TIMING195
import io,math
import xml.etree.ElementTree as ET
from PIL import Image,PngImagePlugin
from brush_contract import finalize_identity,compatibility

def tangent_options(params):
    def number(key,default,low,high,integer=False):
        value=float(params.get('Tangent/'+key,default))
        if not math.isfinite(value)or not low<=value<=high or integer and int(value)!=value:raise ValueError('Invalid Tangent '+key)
        return int(value)if integer else value
    direction=number('directionType',0,0,3,True)
    channels=[number('swizzle'+key,default,0,5,True)for key,default in [('Red',0),('Green',2),('Blue',4)]]
    elevation=number('elevationSensitivity',100,0,100)/100
    mix=number('mixValue',50,0,100)/100
    return {'version':1,'direction':{0:'tilt',1:'direction',2:'rotation',3:'mix'}[direction],
            'channels':channels,'elevationSensitivity':elevation,'mix':mix}


def tangent_normal_preset(data,root,params,name,catalog,external,*,source_clock=False):
    from krita_import import preset,enabled,_qt_guard_text
    from native_timing195 import _native_bool
    erase_node=next((p for p in reversed(root.findall('param')) if p.get('name')=='EraserMode'),None)
    erase_flag=_native_bool({'flag':_qt_guard_text(erase_node) or ''},'flag')
    textured=_native_bool(params,'Texture/Pattern/Enabled')
    native_wash=params.get('PaintOpAction','1')=='2'
    if erase_flag and (params.get('PaintOpAction','1') not in ('1','2') or any(_native_bool(params,k) for k in ('MaskingBrush/Enabled','Krita/erase'))
                       or not native_wash and any(clock_enabled(params,k) for k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))):
        raise ValueError('Tangent EraserMode requires an ordinary root or native Wash')
    if textured and not native_wash and params.get('PaintOpAction','1')!='1':
        raise ValueError('Tangent scalar texture requires Build-up or Wash')
    normal=tangent_options(params)
    direction=normal['direction']
    # Private Pixel conversion can retain timing only as a warning, so reject the
    # new closed Wash scope from original native flags before descriptor lowering.
    if native_wash and any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Tangent Wash136 timed painting unsupported')
    transformed=ET.fromstring(ET.tostring(root));transformed.set('paintopid','paintbrush')
    height=False
    if textured:
        from brush_numeric import qt_text_int
        for node in transformed.findall('param'):
            key=node.get('name')
            if key in ('Texture/Pattern/Enabled','Texture/Pattern/Invert','Texture/Pattern/UseSoftTexturing',
                       'Texture/Pattern/isRandomOffsetX','Texture/Pattern/isRandomOffsetY','Texture/Pattern/AutoInvertOnErase',
                       'PressureTexture/Strength/','Texture/Strength/UseCurve'):
                active=_native_bool({'flag':_qt_guard_text(node)},'flag')
                node.attrib.pop('type',None);node.text='true' if active else 'false'
            if key in ('Texture/Pattern/OffsetX','Texture/Pattern/OffsetY',
                       'Texture/Pattern/CutoffPolicy','Texture/Pattern/CutoffLeft',
                       'Texture/Pattern/CutoffRight','Texture/Pattern/TexturingMode'):
                value=qt_text_int(_qt_guard_text(node),bytearray=node.get('type')=='bytearray')
                if key=='Texture/Pattern/TexturingMode':
                    height=value in (12,13,14,15)
                    if value in (2,3):
                        value=1
                node.attrib.pop('type',None)
                node.text=str(value)
    if erase_flag:
        composite=next((p for p in transformed.findall('param') if p.get('name')=='CompositeOp'),None)
        if composite is None:composite=ET.SubElement(transformed,'param',name='CompositeOp')
        composite.attrib.pop('type',None);composite.text='erase'
        for node in transformed.findall('param'):
            if node.get('name')=='EraserMode':node.attrib.pop('type',None);node.text='false'
    for node in list(transformed):
        if node.get('name')in('paintop','PaintOpAction'):transformed.remove(node)
    ET.SubElement(transformed,'param',name='PaintOpAction').text='1'
    im=Image.open(io.BytesIO(data));im.load();meta=PngImagePlugin.PngInfo();meta.add_text('preset',ET.tostring(transformed,encoding='unicode'));out=io.BytesIO();im.save(out,format='PNG',pnginfo=meta,icc_profile=im.info.get('icc_profile') if isinstance(im.info.get('icc_profile'),bytes) else None)
    from texture_combinations191 import COMPONENT191
    token=COMPONENT191.set(True) if height else None
    try:
        result=preset(out.getvalue(),name,catalog,external,_allow_texture_material=False,_adapter_private=True,timed_input=TIMING195.get() or source_clock)
    finally:
        if token is not None:COMPONENT191.reset(token)
    d=result['descriptor']
    if d.get('mixer')or d.get('tip',{}).get('material')or d.get('tip',{}).get('color')or d['behavior'].get('dual'):raise ValueError('Tangent requires an alpha mask, without dual/mixer/material colour')
    if d['behavior'].get('colorAdjustment')or any(k in d['behavior'].get('dynamics',{})or k in d['behavior'].get('modulations',{})for k in ('hue','saturation','brightness')):raise ValueError('Tangent foreground colour dynamics unsupported')
    d.update(version=216 if direction=='rotation' else 148 if any(c.get('combine',{}).get('policy')=='native-scatter-v1' for c in d.get('behavior',{}).get('modulations',{}).get('scatter',[] ) ) else 56,model='stamp',category='paint',paperInteraction=0)
    d.pop('wet',None)
    d['tangentNormal']=normal
    rendering=d['behavior'].setdefault('rendering',{})
    rendering.update(mode='buildUp',accumulation='directOver')
    note=compatibility('tangentNormal','RGB normal from stylus tilt, drawing direction or their angular mixture; elevation sensitivity, six swizzles, ordinary mask/size/opacity/scatter. Viewport rotation and mirroring are captured for each dab; no normal-vector renormalization of composited layers.')
    result['compatibility']=[n for n in result['compatibility']if n['feature']!='kritaEngine']+[note]
    # An undefined TexturingMode is a native no-op; the Pixel adapter then
    # returns no texture and this stays the ordinary untextured Tangent.
    textured=textured and 'texture' in d
    if textured and not native_wash:
        d['version']=295
        if not tangent_texture295_scope(d) or any(n['status']=='unsupported' for n in result['compatibility']):
            raise ValueError('Tangent requires a supported scalar alpha texture')
    if native_wash:
        from tangent_wash136 import tangent_wash136_scope
        if textured and any(n['status']=='unsupported' for n in result['compatibility']):
            raise ValueError('Tangent Wash texture requires supported scalar alpha')
        sharpness_checked=enabled(params.get('PressureSharpness'))
        d['version']=273
        d['tangentNormal']['alphaDarken']='creamy'
        if sharpness_checked:d['tangentNormal']['sharpnessChecked']=True
        rendering['accumulation']='alphaDarken'
        if enabled(params.get('Krita/erase')) or not tangent_wash136_scope(d):
            raise ValueError('Tangent Wash requires a supported root alpha mask')
        if any(n['status']=='unsupported' and 'flow' in (n['feature']+' '+n['detail']).lower() for n in result['compatibility']):
            raise ValueError('Unsupported Tangent Wash Flow expression')
        result['compatibility'].append(compatibility('tangentNormalWash','Existing ordinary alpha-darken uses previous-pixel RGB feedback for each changing normal, pressure opacity per placed dab and captured global opacity once. No native ICC/U8/filter identity or composited-vector renormalization is claimed.'))
    from krita_tilt215 import upgrade_tangent_versioned
    if not TIMING195.get():upgrade_tangent_versioned(d)
    result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    result['descriptor']=finalize_identity(d,data)
    return result


def tangent_texture295_scope(d):
    t=d.get('texture');b=d.get('behavior');normal=d.get('tangentNormal')
    if isinstance(t,dict) and (d.get('version')==273 or d.get('version')==195 and isinstance(normal,dict) and normal.get('version')==274):
        from tangent_wash136 import tangent_wash136_scope
        return tangent_wash136_scope(d)
    timed=d.get('version')==195
    if d.get('version') not in (195,295) or d.get('model')!='stamp' or d.get('paperInteraction')!=0 or not all(isinstance(v,dict) for v in (t,b,normal)):
        return False
    timing=b.get('timing')
    if timed and (not isinstance(timing,dict) or timing.get('version')!=2 or type(normal.get('sharpnessChecked')) is not bool):return False
    if not timed and 'timing' in b:return False
    fields={'version','direction','channels','elevationSensitivity','mix'}
    if timed:fields.add('sharpnessChecked')
    if (set(normal)!=fields or normal['version']!=1
        or normal['direction'] not in ('tilt','direction','mix','rotation')
        or not isinstance(normal['channels'],list) or len(normal['channels'])!=3
        or any(type(c) is not int or not 0<=c<=5 for c in normal['channels'])
        or any(type(normal[k]) not in (int,float) or not 0<=normal[k]<=1 for k in ('elevationSensitivity','mix'))):
        return False
    r=b.get('rendering')
    return (is_tangent_scalar_texture(t) and b.get('version')==2 and not any(k in b for k in ('dual','wetMix','colorAdjustment'))
            and isinstance(r,dict) and r.get('accumulation')=='directOver' and r.get('blendMode')=='normal')


def is_tangent_scalar_texture(texture):
    from texture_combinations191 import APPLICATIONS
    if not isinstance(texture,dict) or 'material' in texture:return False
    app=texture.get('application')
    return (isinstance(app,dict) and set(app)=={'mode','soft'} and app.get('mode') in APPLICATIONS
            and type(app.get('soft')) is bool)
