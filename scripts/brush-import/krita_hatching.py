"""World-anchored hatching mask; common tip/dynamics remain in the stamp path."""
from native_timing195 import clock_enabled,TIMING195
import io,math,re
import xml.etree.ElementTree as ET
from PIL import Image,PngImagePlugin
from brush_contract import finalize_identity,compatibility


def hatching_preset(data,root,params,name,catalog,external):
    from krita_import import preset,enabled,numeric,size_like_controls,_qt_guard_text
    # fromXML stores bytearray separately; all other types are QString.
    # QVariant::toInt first reads a signed 64-bit decimal, then narrows to
    # signed 32-bit; failed conversions produce 0, which selects Wash.
    action_node=next((p for p in root.findall('param') if p.get('name')=='PaintOpAction'),None)
    if action_node is not None:
        whitespace=' \t\r\n\v\f' if action_node.get('type')=='bytearray' else ' \t\r\n\v\f\u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000'
        action=_qt_guard_text(action_node)
        if action_node.get('type')=='bytearray': action=action.split('\x00',1)[0]
        action=action.strip(whitespace)
        native_int=0
        if re.fullmatch(r'[+-]?[0-9]+',action):
            digits=action.lstrip('+-').lstrip('0') or '0'
            parsed=int(digits) if len(digits)<=19 else 2**63
            if action.startswith('-'): parsed=-parsed
            native_int=((parsed+2**31)%2**32)-2**31 if len(digits)<=19 and -(2**63)<=parsed<2**63 else 0
        params=dict(params)
        params['PaintOpAction']='1' if native_int==1 else '2'
    # Qt5 converts QString and QByteArray to bool without trimming. Limit this to
    # Hatching's ordinary untimed, unmasked family controls.
    inactive=('','false','0')
    family_qt_scope=(params.get('PaintOpAction')=='1' and all(str(params.get(k,'')).lower() in inactive for k in ('MaskingBrush/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')))
    if family_qt_scope:
        params=dict(params)
        for option in ('Angle','Crosshatching','Separation','Thickness'):
            for key in ('Pressure'+option,option+'UseCurve'):
                if key in params:
                    value=params[key]
                    if not isinstance(value,str):raise ValueError('Unsupported Hatching boolean type: '+key)
                    params[key]='false' if value.lower() in ('','0','false') else 'true'
        # Unchecked thickness has a different native factor, so a Qt-true
        # spelling must never fall through as an unchecked option.
        value=params.get('PressureThickness')
        if isinstance(value,str) and value.lower() not in ('','0','false'):
            params['PressureThickness']='true'
    value=params.get('PressureThickness')
    if isinstance(value,str) and value.lower() not in ('','0','false') and not enabled(value):
        raise ValueError('Hatching noncanonical thickness flag requires ordinary scope')
    # Reject unknown Qt boolean spellings for newly admitted modes, including
    # whitespace/case variants, rather than silently misreading a true flag.
    # Pressure* and *UseCurve are the generic sensor switches consumed by the
    # temporary Pixel adapter as well as Hatching's own family controls.
    fallback_mode=numeric(params.get('Texture/Pattern/TexturingMode'),0) in (2,3)
    if fallback_mode:
        boolean_keys={'Texture/Pattern/Enabled','Texture/Pattern/Invert','Texture/Pattern/UseSoftTexturing','Texture/Pattern/isRandomOffsetX','Texture/Pattern/isRandomOffsetY','Texture/Pattern/AutoInvertOnErase','MaskingBrush/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','EraserMode'}
        for key,value in params.items():
            if (key in boolean_keys or key.startswith('Pressure') or key.endswith('UseCurve') or key.startswith('Hatching/bool_')) and value not in ('','true','false','0','1','yes','no'):
                raise ValueError('Hatching texture fallback has unsupported boolean: '+key)
            if (key.startswith('Pressure') or key.endswith('UseCurve')) and value in ('yes','no') and key not in ('PressureTexture/Strength/','Texture/Strength/UseCurve'):
                raise ValueError('Hatching texture fallback has unsupported sensor boolean: '+key)
    # Hatching option and preference booleans are read with getBool in
    # Krita, independently of texture mode and painting action.  Normalize
    # the local copy only; the original bytes still determine brush identity.
    params=dict(params)
    # initializeTwin reads this property with getDouble's zero default, even
    # though the UI-facing options reader uses six. Zero is not represented.
    if 'Hatching/separation' not in params:
        raise ValueError('Hatching missing separation (native zero is unsupported)')
    for flag in ('antialias','opaquebackground','subpixelprecision','nocrosshatching','perpendicular','minusthenplus','plusthenminus','moirepattern'):
        key='Hatching/bool_'+flag
        value=params.get(key)
        if isinstance(value,str) and value.lower() not in ('','false','0'):
            params[key]='true'
    checked=params.get('PressureSeparation')
    if checked is not None and (not isinstance(checked,str) or checked.lower() not in ('true','false','1','0')):
        raise ValueError('Hatching noncanonical separation flag is unsupported')
    interval_node=next((p for p in root.findall('param') if p.get('name')=='Hatching/separationintervals'),None)
    if interval_node is not None and interval_node.get('type')=='bytearray':
        interval_text=_qt_guard_text(interval_node).strip(' \t\r\n\v\f')
        if enabled(checked) and not re.fullmatch(r'[+-]?[0-9]+',interval_text):
            raise ValueError('Hatching checked separation without valid integer intervals is unsupported')
        params['Hatching/separationintervals']=interval_text
    separation_fallback=False
    if enabled(checked):
        raw_intervals=params.get('Hatching/separationintervals')
        if raw_intervals is None:
            separation_fallback=True
        elif not isinstance(raw_intervals,str) or not re.fullmatch(r'[+-]?[0-9]+',raw_intervals.strip()):
            raise ValueError('Hatching checked separation without valid integer intervals is unsupported')
        else:
            interval_value=int(raw_intervals.strip())
            if not -(2**31)<=interval_value<2**31:raise ValueError('Hatching separation intervals outside Qt int')
            separation_fallback=interval_value<2 or interval_value>7
        if separation_fallback and not params.get('Hatching/separation'):
            raise ValueError('Hatching invalid intervals require explicit separation')
    wash=params.get('PaintOpAction','1')=='2'
    if wash and any(clock_enabled(params,k) for k in ('MaskingBrush/Enabled','Krita/erase','AirbrushOption/isAirbrushing')):
        raise ValueError('Hatching Wash223 requires an unmasked, non-erase, untimed root')
    if 'PaintOpAction' in params and params['PaintOpAction'] not in ('1','2'):
        raise ValueError('Hatching Wash or unrecognized painting mode is unsupported')
    if clock_enabled(params, 'PaintOpSettings/isAirbrushing'):raise ValueError('Hatching timed input is not implemented')
    erase_nodes=[p for p in root.findall('param') if p.get('name')=='EraserMode']
    if len(erase_nodes)>1:raise ValueError('Duplicate Hatching EraserMode is unsupported')
    erase_node=erase_nodes[0] if erase_nodes else None
    erase_text=_qt_guard_text(erase_node)
    if erase_text is not None and erase_text.lower() not in ('','0','false','1','true'):
        raise ValueError('Unsupported Hatching EraserMode encoding')
    erase_flag=enabled(erase_text)
    erase=erase_flag or params.get('CompositeOp','normal')=='erase'
    if not erase_flag and params.get('CompositeOp','normal') not in ('normal','erase'):raise ValueError('Hatching supports normal or erase compositing only')
    if erase and any(clock_enabled(params,k) for k in ('MaskingBrush/Enabled','Krita/erase','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Hatching erase requires ordinary root')
    # Krita hands the generic texture to the dab cache and the Hatching paintop
    # fetches its mask dab from that same cache, so the texture multiplies the
    # hatch coverage (a clip, not a pigment effect). Only the native alpha
    # operations Multiply/Subtract are implemented for this family. Krita
    # falls back from Lightness/Gradient to Subtract before preprocessing.
    # Erase inversion is refused explicitly.
    # Texture options use the same Qt conversions for Wash and Build-up.
    # Keep family sensor normalization independently scoped above.
    texture_qt_scope=family_qt_scope or (wash and all(str(params.get(k,'')).lower() in inactive for k in ('MaskingBrush/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')))
    raw_texture_enabled=params.get('Texture/Pattern/Enabled')
    texture_enabled=(isinstance(raw_texture_enabled,str) and raw_texture_enabled.lower() not in ('','false','0')) if texture_qt_scope else enabled(raw_texture_enabled) or raw_texture_enabled in ('yes','no')
    texture_mode=numeric(params.get('Texture/Pattern/TexturingMode'),0) if texture_enabled else None
    texture_qt_keys=('Texture/Pattern/Invert','Texture/Pattern/UseSoftTexturing','Texture/Pattern/isRandomOffsetX','Texture/Pattern/isRandomOffsetY','Texture/Pattern/AutoInvertOnErase')
    texture_qt_normalized=set()
    texture_qt_ints={}
    # Ordinary Build-up Hatching reads these same texture flags with Qt
    # getBool before forwarding them to its dab cache. Canonicalize only the
    # private Pixel bridge; the original KPP remains the identity source.
    if texture_qt_scope and texture_enabled and texture_mode in (0,1,4,5,6,7,8,9,10,11):
        params=dict(params)
        for key in (*texture_qt_keys,'Texture/Pattern/Enabled','PressureTexture/Strength/','Texture/Strength/UseCurve'):
            value=params.get(key)
            if isinstance(value,str) and value.lower() not in ('','false','0'):
                params[key]='true';texture_qt_normalized.add(key)
        from brush_numeric import qt_text_int
        original_nodes={node.get('name'):node for node in root.findall('param')}
        for option in ('OffsetX','OffsetY','CutoffPolicy','CutoffLeft','CutoffRight'):
            key='Texture/Pattern/'+option
            if key in params:
                texture_qt_ints[key]=str(qt_text_int(params[key],bytearray=original_nodes[key].get('type')=='bytearray'))
    if texture_mode in (2,3):
        params=dict(params)
        for key in texture_qt_keys:
            if params.get(key) in ('yes','no'):
                params[key]='true';texture_qt_normalized.add(key)
        for key in ('antialias','opaquebackground','subpixelprecision','nocrosshatching','perpendicular','minusthenplus','plusthenminus','moirepattern'):
            keyname='Hatching/bool_'+key
            if params.get(keyname) in ('yes','no'):params[keyname]='true'
    if texture_mode in (2,3) and not family_qt_scope and any(params.get(key) in ('yes','no') for option in ('Angle','Crosshatching','Thickness') for key in ('Pressure'+option,option+'UseCurve')):
        raise ValueError('Hatching texture fallback with noncanonical family boolean requires ordinary scope')
    if texture_mode is not None and texture_mode not in (0,1,2,3,4,5,6,7,8,9,10,11):
        raise ValueError('Hatching texture mode '+str(int(texture_mode))+' is not implemented; only available native scalar alpha operations are supported')
    if texture_enabled and enabled(params.get('Texture/Pattern/AutoInvertOnErase')) and not (wash and enabled(params.get('Hatching/bool_opaquebackground'))):
        raise ValueError('Hatching texture erase inversion is not implemented')
    transformed=ET.fromstring(ET.tostring(root));transformed.set('paintopid','paintbrush')
    from native_ignored_options import strip_unused_native_flow,strip_unused_native_rotation
    ignored_flow=strip_unused_native_flow(transformed)
    ignored_rotation=strip_unused_native_rotation(transformed)
    for node in transformed.findall('param'):
        if node.get('name')=='PaintOpAction':
            if node.get('type')=='bytearray':node.attrib.pop('type')
            node.text='1'
        if erase and node.get('name')=='CompositeOp':node.attrib.pop('type',None);node.text='normal'
        if erase and node.get('name')=='EraserMode':node.attrib.pop('type',None);node.text='false'
        if texture_mode in (2,3) and node.get('name')=='Texture/Pattern/TexturingMode':
            node.attrib.pop('type',None);node.text='1'
        if node.get('name') in texture_qt_normalized:
            node.attrib.pop('type',None);node.text='true'
        if node.get('name') in texture_qt_ints:
            node.attrib.pop('type',None);node.text=texture_qt_ints[node.get('name')]
        if texture_enabled and node.get('name') in ('Texture/Pattern/Enabled','PressureTexture/Strength/','Texture/Strength/UseCurve') and params.get(node.get('name')) in ('yes','no'):
            node.attrib.pop('type',None);node.text='true'
        # Family-specific dynamics are decoded below, outside the temporary Pixel adapter.
        if node.get('name') in ('PressureAngle','PressureCrosshatching','PressureSeparation','PressureThickness'):
            transformed.remove(node)
    im=Image.open(io.BytesIO(data));im.load();meta=PngImagePlugin.PngInfo();meta.add_text('preset',ET.tostring(transformed,encoding='unicode'));out=io.BytesIO();im.save(out,format='PNG',pnginfo=meta,icc_profile=im.info.get('icc_profile') if isinstance(im.info.get('icc_profile'),bytes) else None)
    native_image_geometry={}
    result=preset(out.getvalue(),name,catalog,external,_allow_texture_material=False,_adapter_private=True,_hatching_source_capture=native_image_geometry);d=result['descriptor'];d['version']=47
    if d['tip'].get('autoNoise'):
        if d['tip'].get('profile',{}).get('kind')!='standard' or d['tip'].get('autoShape') or d['tip'].get('alphaThreshold'):
            raise ValueError('Hatching noise requires an ordinary standard procedural mask')
        if 'texture' in d and not (wash and enabled(params.get('Hatching/bool_opaquebackground'))):raise ValueError('Hatching mask noise and texture require opaque Wash')
        d['version']=204
    if d.get('behavior',{}).get('mirror'):d['version']=max(d['version'],94)
    for key in ('scatter','wet'):d.pop(key,None)
    for key in ('scatter','rotation'):d['behavior'].pop(key,None)
    d['behavior']['rendering']={'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}
    def number(key,default,lo,hi):
        node=next((p for p in root.findall('param') if p.get('name')=='Hatching/'+key),None)
        # Qt converts these plain, invalid ASCII words to zero. Keep special
        # nonfinite spellings and more complex invalid input fail-closed.
        native_zero=False
        if key in ('angle','origin_x','origin_y','separation','thickness') and node is not None:
            raw=_qt_guard_text(node)
            text=raw.strip(' \t\r\n\v\f') if node.get('type')=='bytearray' else raw.strip()
            canonical=re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',text)
            native_zero=bool(text and not canonical and re.fullmatch(r'[+-]?[A-Za-z0-9_]+',text) and text.lstrip('+-').lower() not in ('inf','nan'))
            # Qt's C-locale double parser accepts ASCII digits only. Python
            # accepts other decimal scripts, so recognize the bounded all-
            # decimal case explicitly for QString and UTF-8 QByteArray.
            try:
                decimal_text=text.encode('latin-1').decode('utf-8') if node.get('type')=='bytearray' else text
            except UnicodeError:
                decimal_text=''
            if decimal_text.isdecimal() and not decimal_text.isascii():native_zero=True
        if native_zero:
            value=0
        elif key in ('angle','origin_x','origin_y','separation','thickness') and node is not None and node.get('type')!='bytearray':
            # QString::toDouble uses Qt's C-locale number syntax. Python's
            # float accepts some noncanonical spellings that Qt reads as zero;
            # keep cases outside the proven subset fail-closed.
            text=_qt_guard_text(node).strip()
            if text and not re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',text):
                raise ValueError('Unsupported Hatching Qt numeric encoding: '+key)
            if text and not math.isfinite(float(text)):
                raise ValueError('Unsupported Hatching nonfinite numeric: '+key)
        if native_zero:
            pass
        elif key in ('angle','origin_x','origin_y','separation','thickness') and node is not None and node.get('type')=='bytearray':
            text=_qt_guard_text(node).strip(' \t\r\n\v\f')
            if text and not re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',text):
                raise ValueError('Unsupported typed Hatching numeric encoding: '+key)
            if text and not math.isfinite(float(text)):
                raise ValueError('Unsupported Hatching nonfinite numeric: '+key)
            value=float(text) if text else 0
        elif key in ('angle','origin_x','origin_y','separation','thickness') and node is not None and not _qt_guard_text(node).strip():
            # Present empty QString converts to zero; only missing properties
            # use the read function's explicit default.
            value=0
        else:value=numeric(params.get('Hatching/'+key),default)
        if not math.isfinite(value)or not lo<=value<=hi:raise ValueError('Hatching setting outside bounded range: '+key)
        return value
    style='none'
    if not enabled(params.get('Hatching/bool_nocrosshatching','true')):
        for key,value in [('perpendicular','perpendicular'),('minusthenplus','minusPlus'),('plusthenminus','plusMinus'),('moirepattern','moire')]:
            if enabled(params.get('Hatching/bool_'+key)):style=value;break
    # initializeTwin reads intervals even while the option is unchecked, but
    # HatchingBrush uses them only in the checked separation branch. Preserve
    # valid values and canonicalize inert invalid ones for the descriptor.
    if not enabled(checked):
        try: inactive_intervals=float(params.get('Hatching/separationintervals') or 2)
        except (ValueError,TypeError): inactive_intervals=2
        intervals=inactive_intervals if math.isfinite(inactive_intervals) and 2<=inactive_intervals<=7 and inactive_intervals.is_integer() else 2
    else:
        intervals=2 if separation_fallback else number('separationintervals',2,2,7)
    if int(intervals)!=intervals:raise ValueError('Hatching separation intervals must be integer')
    # initializeTwin reads each origin with getDouble's zero default.
    # initializeTwin reads a missing thickness as zero. The native renderer
    # rounds the scaled result and clamps its painted width to at least one.
    # Paintop angle comes from KisHatchingOptionsData, whose default is -60;
    # initializeTwin reads a separate angle with a different default.
    h={'version':1,'angle':number('angle',-60,-360,360),'separation':number('separation',6,.1,10000),'thickness':number('thickness',0,0,1000),'origin':[number('origin_x',0,-1e9,1e9),number('origin_y',0,-1e9,1e9)],'style':style,'intervals':int(intervals),'antialias':enabled(params.get('Hatching/bool_antialias')),'subpixel':enabled(params.get('Hatching/bool_subpixelprecision'))}
    notes=[];dynamics={}
    for option,key in [('Angle','angle'),('Crosshatching','cross'),('Separation','separation'),('Thickness','thickness')]:
        if not enabled(params.get('Pressure'+option)):continue
        local=[];controls=size_like_controls(params,option,local,allow_time=True)
        if any(n['status']=='unsupported'for n in local):raise ValueError('Unsupported Hatching '+option+' sensors')
        if option=='Separation' and separation_fallback:
            # Native still evaluates the sensor before returning the unchanged
            # spacing. Restrict this lowering to pressure/constant sensors so
            # skipping it cannot change random sensor state for other options.
            if any(c.get('control') not in ('pressure','off') or c.get('combine') or c.get('randomSource') or c.get('jitter',0)!=0 for c in controls):
                raise ValueError('Hatching invalid separation intervals require pressure or constant sensor')
            notes.append(compatibility('hatchingSeparationFallback','Native intervals outside 2..7 leave the separation unchanged; deterministic sensor output is unused.','supported'))
            continue
        v=numeric(params.get(option+'Value'),1)
        if not math.isfinite(v)or not 0<=v<=1:raise ValueError('Hatching option value outside0..1')
        if v!=1:controls.append({'control':'off','minimum':0,'jitter':0,'curve':[[0,v],[1,v]]})
        if len(controls)>4:raise ValueError('Hatching sensor count limit')
        # Presence carries native checked state even when its result is1.
        dynamics[key]=controls;notes+=local
    # KisThicknessOption::apply returns 0.5 when unchecked. Encode it as a
    # constant existing control so historical serialized brushes stay intact
    # and the native nominal thickness is not rounded before multiplication.
    if not enabled(params.get('PressureThickness')):
        dynamics['thickness']=[{'control':'off','minimum':0,'jitter':0,'curve':[[0,.5],[1,.5]]}]
    if enabled(params.get('Hatching/bool_opaquebackground')):
        h['opaqueBackground']=True;d['version']=max(d['version'],67)
        if wash:
            # WIP: retain the original auto-brush allocation geometry, not
            # the user-resized dab size. The renderer does not consume this yet.
            from krita_import import xml,auto_generator_diameter
            from hatching_native_geometry import auto_geometry
            definition=xml(params.get('brush_definition',''))
            if definition.get('type')=='auto_brush':
                generator=definition.find('MaskGenerator')
                if generator is not None:
                    h['nativeGeometry']=auto_geometry(auto_generator_diameter(generator,1),numeric(generator.get('ratio'),1),numeric(generator.get('spikes'),2),2 if definition.get('BrushVersion','1')=='1' else 1)
            elif native_image_geometry:
                h['nativeGeometry']={'version':2,'width':native_image_geometry['width'],'height':native_image_geometry['height']}
    if dynamics:h['dynamics']=dynamics
    d['hatching']=h
    if erase and not wash:
        from hatching_erase224 import hatching_erase224_scope
        d['version']=224
        d['behavior']['erase']=True
        if not hatching_erase224_scope(d):raise ValueError('Hatching Erase224 requires ordinary untextured root')
    if wash:
        from hatching_wash223 import hatching_wash223_scope,hatching_opaque_wash263_scope,hatching_noisy_wash266_candidate,hatching_texture_wash267_candidate
        opaque=h.get('opaqueBackground') is True
        from independent_mask190 import COMPONENT190
        if erase and not COMPONENT190.get() and (not opaque or not d.get('texture')):raise ValueError('Hatching Wash erase requires opaque textured or masked root')
        if erase:d['behavior']['erase']=True
        d['version']=(267 if d.get('texture') else 266 if d['tip'].get('autoNoise') else 263) if opaque or COMPONENT190.get() else 223
        d['behavior']['rendering']['accumulation']='alphaDarken'
        scope_d={**d,'behavior':{k:v for k,v in d['behavior'].items() if k!='erase'}} if erase and not d.get('texture') and COMPONENT190.get() else d
        if not opaque and COMPONENT190.get():scope_d={**scope_d,'hatching':{**scope_d['hatching'],'opaqueBackground':True}}
        if not (hatching_texture_wash267_candidate(scope_d) if d['version']==267 else hatching_noisy_wash266_candidate(scope_d) if d['version']==266 else hatching_opaque_wash263_scope(scope_d) if d['version']==263 else hatching_wash223_scope(scope_d)):raise ValueError('Hatching Wash requires a supported root profile')
        if d['version']==267 and any(n['status']=='unsupported' for n in result['compatibility']):raise ValueError('Hatching texture Wash267 requires supported root alpha texture')
    if not wash and texture_mode in (4,5,6,7,8,9,10,11):
        from hatching_texture222 import hatching_texture222_scope
        d['version']=222
        if not hatching_texture222_scope(d) or any(n['status']=='unsupported' for n in result['compatibility']):raise ValueError('Hatching Texture222 requires supported root alpha texture')
    result['compatibility']=[n for n in result['compatibility']if n['feature']!='kritaEngine']+notes
    result['compatibility'].append(compatibility('hatching','World origin, separation bins, integer thickness, crosshatch order/thresholds, moire and checked angle sensors retained. Procedural infinite lines clipped by the common tip replace native clipped DDA strokes. Pixel rounding/joins and non-subpixel endpoint rounding differ; opaque background uses gesture-captured Grafetto brush background (white default, custom through API).'))
    if 'texture' in d:
        # 'approximate', not 'supported': the clip semantics are implemented, but no
        # native Krita dab and no GPU-side comparison was run, so the native phase,
        # offset and filtering rules are not claimed.
        result['compatibility'].append(compatibility('hatchingTexture','The texture clips the hatching. Its appearance may differ from Krita in pattern placement and filtering.'))
    if texture_mode in (2,3):result['compatibility'].append(compatibility('nativeTextureModeFallback','Hatching does not enable native Lightness/Gradient texture flags; captured mode '+str(int(texture_mode))+' falls back to SUBTRACT before scalar pattern preprocessing.','supported'))
    if ignored_flow:result['compatibility'].append(compatibility('ignoredNativeFlow','This native paintop evaluates Opacity, not Flow. Unused captured Flow settings do not affect rendering.','supported'))
    if ignored_rotation:result['compatibility'].append(compatibility('ignoredNativeRotation','This native paintop mode does not consume the generic brush Rotation option. Active family-specific angle controls remain independent.','supported'))
    if d['version'] in (47,67,94) and not TIMING195.get():
        from krita_tilt215 import upgrade_tilt215
        if upgrade_tilt215(d):result['compatibility'].append(compatibility('hatchingTilt215','Krita axis tilt normalization is retained for hatch angle, crossing, separation, thickness, size and opacity; native input and rasterization require comparison.'))
    result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    result['descriptor']=finalize_identity(d,data)
    return result
