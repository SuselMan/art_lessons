"""Clone uses the ordinary mask and records its source in each gesture."""
from native_timing195 import clock_enabled,TIMING195,_native_bool
import io
import xml.etree.ElementTree as ET
from PIL import Image,PngImagePlugin
from brush_contract import finalize_identity,compatibility

from color_smudge193 import BLENDS, NATIVE_MODES
from krita_experiment import EXPERIMENT_RGB_MODES

CLONE_COMPOSITES = (frozenset(BLENDS) | frozenset(EXPERIMENT_RGB_MODES.values())) - {'normal'}


def clone_preset(data,root,params,name,catalog,external,*,allow_reset=False,source_clock=False):
    from krita_import import preset,enabled,_qt_guard_text
    # KisDuplicateOptionData reads these with QVariant::toBool, including
    # QByteArray encodings; Qt treats any nonempty string except "0" and
    # case-insensitive "false" as true (without trimming whitespace).
    original_nodes={n.get('name'):n for n in root.findall('param')}
    def source_flag(name,default=False):
        node=original_nodes.get('Duplicateop/'+name)
        if node is None:return default
        value=_qt_guard_text(node)
        return value.lower() not in ('','0','false')
    move=source_flag('MoveSourcePoint',True)
    # With a fixed source paintAt uses position minus hotspot, never offset.
    reset=source_flag('ResetSourcePoint') and move
    if reset and not allow_reset:raise ValueError('Clone ResetSourcePoint requires public root')
    healing=source_flag('Healing')
    ignored_perspective=source_flag('CorrectPerspective')
    projection=source_flag('CloneFromProjection')
    composite=params.get('CompositeOp','normal')
    erase=_native_bool(params,'EraserMode') or composite=='erase'
    merge_mode = None
    if not erase and composite != 'normal':
        merge_mode = EXPERIMENT_RGB_MODES.get(composite, NATIVE_MODES.get(composite))
        if merge_mode not in CLONE_COMPOSITES or not allow_reset or _native_bool(params,'MaskingBrush/Enabled'):
            raise ValueError('Unsupported Clone merge composite: '+str(composite))
    if erase and _native_bool(params,'MaskingBrush/Enabled'):
        raise ValueError('Clone erase requires an unmasked source')
    if any(clock_enabled(params, k)for k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Clone timers unsupported')
    transformed=ET.fromstring(ET.tostring(root));transformed.set('paintopid','paintbrush')
    # DuplicateOp::paintAt constructs and applies Size, Opacity and Rotation;
    # copied Pixel Flow settings are never consumed by the native paintop.
    from native_ignored_options import strip_unused_native_flow,strip_unused_native_scatter,strip_unused_clone_mask_options
    ignored_flow=strip_unused_native_flow(transformed)
    ignored_scatter=strip_unused_native_scatter(transformed)
    ignored_mask_options=strip_unused_clone_mask_options(transformed)
    # DuplicateOp constructs KisBrushBasedPaintOp with TextureFlags=None:
    # LIGHTNESS and GRADIENT are converted to SUBTRACT before preprocessing.
    from brush_numeric import qt_text_int
    nodes={n.get('name'):n for n in transformed.findall('param')}
    # These are the actual DuplicateOp curve consumers and the inherited
    # mirror postprocessor. Normalize the private bridge, not the KPP.
    for option in ('Size','Opacity','Rotation','Mirror','Texture/Strength/'):
        for key in ('Pressure'+option,option+'UseCurve',option+'UseSameCurve','Custom'+option):
            node=nodes.get(key)
            if node is None:continue
            value=_qt_guard_text(node)
            node.attrib.pop('type',None);node.text='true' if value.lower() not in ('','0','false') else 'false'
        node=nodes.get(option+'curveMode')
        if node is not None:
            value=qt_text_int(_qt_guard_text(node),bytearray=node.get('type')=='bytearray')
            node.attrib.pop('type',None);node.text=str(value)
    for key in ('HorizontalMirrorEnabled','VerticalMirrorEnabled'):
        node=nodes.get(key)
        if node is None:continue
        value=_qt_guard_text(node)
        node.attrib.pop('type',None);node.text='true' if value.lower() not in ('','0','false') else 'false'
    enabled_node=nodes.get('Texture/Pattern/Enabled')
    raw_enabled=_qt_guard_text(enabled_node)
    texture_enabled=isinstance(raw_enabled,str) and raw_enabled.lower() not in ('','0','false')
    fallback_mode=None;ignored_auto_invert=False;texture_height=False
    if texture_enabled:
        bool_keys=('Texture/Pattern/Enabled','Texture/Pattern/Invert','Texture/Pattern/UseSoftTexturing',
                   'Texture/Pattern/isRandomOffsetX','Texture/Pattern/isRandomOffsetY',
                   'Texture/Pattern/AutoInvertOnErase','PressureTexture/Strength/','Texture/Strength/UseCurve')
        for key in bool_keys:
            node=nodes.get(key)
            if node is None:continue
            value=_qt_guard_text(node);active=value.lower() not in ('','0','false')
            if key=='Texture/Pattern/AutoInvertOnErase' and not erase:
                ignored_auto_invert=active;active=False
            node.attrib.pop('type',None);node.text='true' if active else 'false'
        for key in ('Texture/Pattern/OffsetX','Texture/Pattern/OffsetY','Texture/Pattern/CutoffPolicy',
                    'Texture/Pattern/CutoffLeft','Texture/Pattern/CutoffRight','Texture/Pattern/TexturingMode'):
            node=nodes.get(key)
            if node is None:continue
            value=qt_text_int(_qt_guard_text(node),bytearray=node.get('type')=='bytearray')
            if key=='Texture/Pattern/TexturingMode' and value in (2,3):fallback_mode=value;value=1
            if key=='Texture/Pattern/TexturingMode':texture_height=value in (12,13,14,15)
            node.attrib.pop('type',None);node.text=str(value)
        # Keep the original mode in the bridge for its diagnostic, but the
        # default native switch branch doesn't require a usable texture.
        texture_mode_node=nodes.get('Texture/Pattern/TexturingMode')
        if texture_mode_node is not None and int(texture_mode_node.text) not in range(16):
            texture_enabled=False
            ignored_auto_invert=False
    for node in list(transformed):
        if node.get('name')in('CompositeOp','PaintOpAction','paintop','EraserMode') or erase and node.get('name')=='Krita/erase':transformed.remove(node)
    ET.SubElement(transformed,'param',name='CompositeOp').text='normal';ET.SubElement(transformed,'param',name='PaintOpAction').text='1'
    im=Image.open(io.BytesIO(data));im.load();meta=PngImagePlugin.PngInfo();meta.add_text('preset',ET.tostring(transformed,encoding='unicode'));out=io.BytesIO();im.save(out,format='PNG',pnginfo=meta,icc_profile=im.info.get('icc_profile') if isinstance(im.info.get('icc_profile'),bytes) else None)
    from independent_mask190 import CLONE_RADIAL200
    from texture_combinations191 import COMPONENT191
    height_token=COMPONENT191.set(True) if texture_height else None
    token=CLONE_RADIAL200.set(not healing)
    try:result=preset(out.getvalue(),name,catalog,external,timed_input=source_clock,_allow_texture_material=False,_adapter_private=True)
    finally:
        CLONE_RADIAL200.reset(token)
        if height_token is not None:COMPONENT191.reset(height_token)
    d=result['descriptor'];radial_aa=d.get('version')==199
    d.update(version=54,model='stamp',category='paint',paperInteraction=0)
    texture_candidate=allow_reset and bool(d.get('texture'))
    if erase and texture_enabled and not texture_candidate:raise ValueError('Clone erase requires the authored scalar pattern')
    if healing and any(k in d and not (k=='texture' and texture_candidate) for k in('mixer','scatter','texture','wet')):raise ValueError('Healing152 does not discard active source modifiers')
    for key in ('mixer','scatter','wet'):d.pop(key,None)
    if not texture_candidate:d.pop('texture',None)
    d['clone']={'version':1,'moveSourcePoint':move}
    if erase and (radial_aa or d['behavior'].get('erase') or any(k in d['tip'] for k in ('color','material','imageSampling','animation','autoNoise'))):
        raise ValueError('Clone erase requires the ordinary mask path')
    if projection:
        d['version']=149;d['clone'].update(source='projectionCanvas',sourcePolicy='canonical-begin-v1')
        if any(k in d['tip']for k in('color','material','imageSampling','animation','autoNoise')):raise ValueError('Merged Clone149 requires ordinary static mask')
    d['behavior']['rendering']={'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}
    if d['behavior'].get('taper'):raise ValueError('Clone tail taper unsupported')
    if radial_aa:d['version']=200
    # Source metadata authorizes the final erase on the native COPY path.
    if erase:d['behavior']['erase']=True
    # The native XML stores destination minus source, defaulting to (0, 0).
    from legacy_radius872 import dom_double
    offsets=[dom_double(root.get(key),0) for key in ('OffsetX','OffsetY')]
    if any(abs(value)>1e7 for value in offsets):raise ValueError('Clone preset offset exceeds recorded coordinate range')
    ordinary_reset=reset and d['version']==54 and not healing and not TIMING195.get()
    d['cloneSourceOrigin']={'offsetX':offsets[0],'offsetY':offsets[1],**({'reset':True} if reset and not ordinary_reset else {})}
    if allow_reset and not projection and not _native_bool(params,'MaskingBrush/Enabled'):
        d['cloneSourceOrigin']['sourceLayerPolicy']='picked-layer-v1'
    if merge_mode:d['cloneSourceOrigin']['composite']=merge_mode
    if healing:
        from clone_healing152 import clone_healing152_scope
        d['version']=221 if texture_candidate else 152;d['clone'].update(sourcePolicy='canonical-begin-v1',healing='lab-ratio-v1')
        if not clone_healing152_scope(d):raise ValueError('Healing152 requires ordinary static root mask')
    if ordinary_reset:
        d['version']=213;d['clone'].update(resetSourcePoint=True,localSourcePolicy='canonical-begin-v1')
    if erase and d['version']==54:d['version']=294
    if texture_candidate:
        from clone_texture218 import clone_texture218_scope
        d['version']=221 if healing else 220 if ordinary_reset else 219 if projection else 218
        if not clone_texture218_scope(d) or any(n['status']=='unsupported' for n in result['compatibility']):raise ValueError('Clone Texture218 requires supported scalar alpha texture')
    timer_note=('Canonical host timer provides nonpainting refresh only; native timing and pixel identity are not claimed.' if TIMING195.get() else 'No timer.')
    note=compatibility('clone','Ordinary mask and sensors; source is a captured world position/offset per gesture. Reads the frozen pre-stroke layer. Masked COPY accumulates the stroke; NORMAL OVER applies stroke opacity once. No merged projection, healing or perspective. '+timer_note+' Source subpixel rounding and colour-space quantization may differ.')
    if erase:note=compatibility('cloneErase','Native Clone composes the sampled alpha with masked COPY in the temporary stroke. Final ERASE uses the temporary alpha times stroke opacity against the original destination. Source rounding and ICC identity remain qualified. '+timer_note)
    if projection:note=compatibility('cloneProjection','Ordinary Clone mask/offset with immutable merged RGBA from verified canonical stroke-BEGIN layers, captured order/opacity and existing source nonce. Masked COPY retains transparent source pixels when replacing a prior dab in the temporary stroke. Final composite applies the stroke once. ICC/subpixel/native concurrent projection identity are qualified.')
    if healing:note=compatibility('cloneHealing152','Immutable local or merged canonical-BEGIN source and destination-guide; one whole integer request Lab16-ratio fixed-edge100 solve, then masked COPY into the temporary stroke before the final layer composite. Native tiny request expands both solve axes by2; original source starts at0,0 and output crops top-left original extent. Expanded solve<=512 plus highp/working-set admission explicit; no native uninitialized scratch carry is reproduced. Functional analytic sRGB/Lab, not ICC or native early-stop byte identity.')
    if texture_candidate:note=compatibility('cloneTexture218','Native scalar pattern modulates Clone coverage before temporary COPY; pattern phase and alpha strength use the existing Pixel texture path. '+timer_note+' Native U8/ICC/sampling identity is not claimed.','supported')
    if ordinary_reset:note=compatibility('cloneResetSource','The picked source anchors each new gesture; the per-gesture source offset is recorded for replay. Source pixels are captured from the active layer at canonical stroke BEGIN. Sampling rounds the source point after applying the imported offset or the brush hotspot.'+(' Scalar pattern modulates the mask before source composition.' if texture_candidate else ''))
    if merge_mode:
        note=compatibility('cloneComposite','Masked COPY accumulates the temporary stroke. '+merge_mode+' merges the temporary result against the frozen destination with stroke opacity. '+timer_note)
    if d['cloneSourceOrigin'].get('sourceLayerPolicy'):
        result['compatibility'].append(compatibility('cloneSourceLayer','The layer selected when picking the source is captured at stroke BEGIN, with the current layer as fallback when the selected layer is removed.','supported'))
    ignored=[]
    if ignored_auto_invert:ignored.append(compatibility('nativeIgnored.cloneTextureAutoInvert','Native auto-invert only applies under effective erase; this preset uses normal OVER.','supported'))
    if fallback_mode is not None:ignored.append(compatibility('nativeTextureModeFallback','Native Clone does not request Lightness or Gradient texture flags; captured mode '+str(fallback_mode)+' uses Subtract before pattern preprocessing.','supported'))
    if ignored_mask_options:ignored.append(compatibility('nativeIgnored.clonePixelMaskOptions','Native DuplicateOp does not consume Pixel Ratio, Softness, Sharpness or dynamic Spacing; original settings remain in source identity.','supported'))
    if ignored_scatter:ignored.append(compatibility('nativeIgnored.cloneScatter','Native DuplicateOp does not construct or apply a Scatter option; original setting remains in source identity.','supported'))
    if texture_enabled and not texture_candidate:ignored.append(compatibility('cloneTexture','Native Clone applies texture in its brush dab cache, but the Clone renderer currently drops it; texture was not reproduced.','unsupported'))
    if ignored_flow:ignored.append(compatibility('nativeIgnored.cloneFlow','Native DuplicateOp does not construct or apply a Flow option; original setting remains in source identity.','supported'))
    if ignored_perspective:ignored.append(compatibility('nativeIgnored.cloneCorrectPerspective','KDE/krita 41bef33e41ebf15d394096d275c49c7c52b25f9a kis_duplicateop.cpp144-179 comments out perspective correction; active180-188 always copies OLD source. Checked setting retained in original source identity; no homography or canvas perspective-grid support is claimed.','supported'))
    result['compatibility']=[n for n in result['compatibility']if n['feature']!='kritaEngine']+[note]+ignored
    if d['version']==54 and not TIMING195.get():
        from krita_tilt215 import upgrade_tilt215
        if upgrade_tilt215(d):result['compatibility'].append(compatibility('cloneTilt215','Krita tilt normalization is retained for Size, Opacity and Rotation in ordinary Clone; native input and source sampling require comparison.'))
    elif d['version'] in (149,152,200,213,218,219,220,221) and not TIMING195.get():
        from krita_tilt215 import upgrade_clone_versioned
        if upgrade_clone_versioned(d):result['compatibility'].append(compatibility('cloneTiltVersioned','Krita tilt normalization is retained with the existing Clone source/repair capability; native input and source sampling require comparison.'))
    result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported'];result['descriptor']=finalize_identity(d,data)
    return result
