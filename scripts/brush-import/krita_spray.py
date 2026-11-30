"""Spray format adapter; independent math from pinned KDE option/distribution docs.

Area, population and particle footprint are separate; native RNG/colour profile
and brush-device byte rounding are not claimed to be identical.
"""
import bisect
import io
import math
import re
import xml.etree.ElementTree as ET
from PIL import Image, PngImagePlugin
from brush_contract import finalize_identity, compatibility


def inverse_cdf(pdf, upper=1):
    # Bounded import-time integration; the client only interpolates inverse CDF.
    samples=4096
    xs=[upper*i/samples for i in range(samples+1)]
    ys=[max(0,pdf(x)) for x in xs]
    cdf=[0]
    for i in range(samples):cdf.append(cdf[-1]+(ys[i]+ys[i+1])*(xs[i+1]-xs[i])/2)
    if not math.isfinite(cdf[-1]) or cdf[-1]<=0:raise ValueError('Spray distribution has no probability mass')
    total=cdf[-1];out=[]
    for j in range(257):
        value=j*total/256;i=max(1,min(samples,bisect.bisect_right(cdf,value)))
        fraction=(value-cdf[i-1])/(cdf[i]-cdf[i-1]) if cdf[i]>cdf[i-1] else 0
        out.append(xs[i-1]+fraction*(xs[i]-xs[i-1]))
    return out


def spray_source146_scope(d):
    """New root-only source policy; ordinary schema/resource validation is separate."""
    if not isinstance(d,dict)or type(d.get('version'))is not int or d['version']<146 or d.get('model')!='stamp':return False
    s,t,b=d.get('spray'),d.get('tip'),d.get('behavior')
    if not all(isinstance(x,dict)for x in(s,t,b)):return False
    c,p,r=s.get('color'),s.get('particle'),b.get('rendering')
    if not all(isinstance(x,dict)for x in(c,p,r)):return False
    if c.get('sourcePolicy')!='canonical-begin-v1'or c.get('sampleInput')is not True or 'image'in p or type(d.get('paperInteraction'))not in(int,float)or d.get('paperInteraction')!=0:return False
    if any(k in d for k in('mixer','wet','texture','scatter','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')):return False
    if b.get('version')!=2 or b.get('erase')is True or any(k in b for k in('dual','taper','edgeBleed','wetMix','grain'))or r.get('blendMode')!='normal'or r.get('accumulation')!='directOver'or type(r.get('wetEdges',0))not in(int,float)or r.get('wetEdges',0)!=0 or type(r.get('burntEdges',0))not in(int,float)or r.get('burntEdges',0)!=0:return False
    if any(k in t for k in('material','color','imageSampling','autoShape','autoNoise'))or p.get('shape')=='tip'and 'profile'in t:return False
    return True


def validate_spray_source146(d,depth=0):
    s=d.get('spray')if isinstance(d,dict)else None
    c=s.get('color')if isinstance(s,dict)else None
    if not isinstance(c,dict)or 'sourcePolicy'not in c:return
    if depth or not spray_source146_scope(d):raise ValueError('Spray146 requires its closed root canonical BEGIN source')
    from spray_wash133 import _spray133_metadata
    normalized=dict(s);normalized['color']={k:v for k,v in c.items()if k not in('sourcePolicy','sampleInput','mixBackground','fillBackground')}
    if any(k in c and c[k]is not True for k in('sampleInput','mixBackground','fillBackground'))or not _spray133_metadata(normalized):raise ValueError('Invalid Spray146 metadata')


def spray_preset(data,root,params,name,catalog,external,resolve_resource=None):
    from krita_import import preset, enabled, numeric, xml, native_transfer, _embedded_kpp_resources
    from sketch_spray194 import COMPONENT194
    from native_timing195 import _native_bool
    whole194=COMPONENT194.get()
    # KisSprayOpOptionData reads these flags via QVariant::toBool. Limit
    # normalization to ordinary root Build-up Spray without clock or mask;
    # the original preset bytes still own the descriptor identity.
    ordinary=(params.get('PaintOpAction')=='1' and
              all(str(params.get(k,'')).lower() in ('','0','false') for k in
                  ('MaskingBrush/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','EraserMode','Krita/erase')))
    if (not whole194 or not ordinary) and params.get('ShapeDynamicsVersion','2.2')!='2.2':
        from native_timing195 import _native_bool, TIMING195
        native_enabled=_native_bool(params,'ShapeDynamics/enabled')
        native_rotation=_native_bool(params,'ShapeDynamics/randomRotation')
        native_cursor=_native_bool(params,'ShapeDynamics/followCursor')
        native_drawing=_native_bool(params,'ShapeDynamics/followDrawingAngle')
        native_fixed=_native_bool(params,'ShapeDynamics/fixedRotation')
        raw_fixed=params.get('ShapeDynamics/fixedAngle')
        fixed_needs_check=bool(native_enabled and native_fixed and raw_fixed is not None and (not isinstance(raw_fixed,str) or re.fullmatch(r'[0-9]{1,3}',raw_fixed) is None or int(raw_fixed)>360))
        if enabled(params.get('ShapeDynamics/enabled')) != native_enabled or native_enabled and (enabled(params.get('ShapeDynamics/randomRotation')) != native_rotation or enabled(params.get('ShapeDynamics/followCursor')) != native_cursor or enabled(params.get('ShapeDynamics/followDrawingAngle')) != native_drawing or enabled(params.get('ShapeDynamics/fixedRotation')) != native_fixed or fixed_needs_check):
            from krita_import import _SOURCE_SCOPE
            # Admit only timed root procedural size, random rotation and
            # fixed/cursor/drawing-follow controls with bounded parameters.
            # Other options retain their independent Qt parsing boundaries.
            inactive=('MaskingBrush/Enabled','EraserMode','Krita/erase','Texture/Pattern/Enabled','ColorOption/sampleInputColor','ColorOption/fillBackground','ColorOption/mixBgColor','ColorOption/useRandomHSV','ColorOption/useRandomOpacity','ColorOption/colorPerParticle','Spray/jitterMovement','Spray/useDensity','Spray/gaussianDistribution','SprayShape/proportional')
            size_flag=params.get('ShapeDynamics/randomSize','false')
            integer_keys=('Spray/diameter','Spray/particleCount','SprayShape/width','SprayShape/height')
            real_keys=('Spray/scale','Spray/aspect','Spray/spacing')
            integer_ok=all(k in params and isinstance(params[k],str) and re.fullmatch(r'[0-9]+',params[k]) and 1<=int(params[k])<=10000 for k in integer_keys)
            real_ok=all(k in params and isinstance(params[k],str) and re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',params[k]) and math.isfinite(float(params[k])) for k in real_keys)
            biased=params.get('Spray/radialDistributionCenterBiased','true')
            rate=params.get('PaintOpSettings/rate','1')
            rate_ok=isinstance(rate,str) and re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',rate) and math.isfinite(float(rate)) and 0<=float(rate)<=1000
            weight=params.get('ShapeDynamics/randomRotationWeight')
            weight_ok=not native_rotation or isinstance(weight,str) and re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',weight) and math.isfinite(float(weight)) and 0<=float(weight)<=1
            cursor_weight=params.get('ShapeDynamics/followCursorWeigth')
            cursor_ok=not native_cursor or isinstance(cursor_weight,str) and re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',cursor_weight) and math.isfinite(float(cursor_weight)) and 0<=float(cursor_weight)<=1
            drawing_weight=params.get('ShapeDynamics/followDrawingAngleWeigth')
            drawing_ok=not native_drawing or isinstance(drawing_weight,str) and re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',drawing_weight) and math.isfinite(float(drawing_weight)) and 0<=float(drawing_weight)<=1
            fixed_angle=params.get('ShapeDynamics/fixedAngle')
            # QVariant::toInt returns zero for missing or invalid ASCII text.
            fixed_zero=native_fixed and (fixed_angle is None or isinstance(fixed_angle,str) and fixed_angle.isascii() and len(fixed_angle)<=128 and all(32<=ord(c)<=126 or c in '\t\n\v\f\r' for c in fixed_angle) and re.fullmatch(r'[\t\n\v\f\r ]*[+-]?[0-9]+[\t\n\v\f\r ]*',fixed_angle) is None)
            fixed_node=next((p for p in root.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle'),None)
            # UTF-8 non-ASCII spaces are not whitespace for QByteArray::toInt.
            # Bound the rest to ASCII digits/sign; embedded NUL cannot match.
            if (native_fixed and fixed_node is not None and fixed_node.get('type')=='bytearray'
                    and isinstance(fixed_angle,str) and not fixed_angle.isascii() and len(fixed_angle)<=128
                    and re.fullmatch(r'[+-]?[0-9]{1,10}',fixed_angle.strip())):
                fixed_zero=True
            # QString trims Qt Unicode spaces; QByteArray's integer parser
            # trims only ASCII whitespace, even after our outer UTF-8 decode.
            fixed_text=(fixed_angle.strip(' \t\n\v\f\r') if fixed_node is not None and fixed_node.get('type')=='bytearray' and fixed_angle.isascii() else fixed_angle.strip() if fixed_node is None or fixed_node.get('type')!='bytearray' else '') if isinstance(fixed_angle,str) else ''
            fixed_ok=not native_fixed or fixed_zero or bool(re.fullmatch(r'[+-]?[0-9]{1,10}',fixed_text)) and -(2**31)<=int(fixed_text)<2**31
            fixed_native=(int(fixed_text)&0xffff) if native_fixed and fixed_ok and not fixed_zero else 0
            fixed_folded=fixed_native>360
            switches_ok=all(not (k.startswith('Pressure') or k.endswith('UseCurve') or k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')) or isinstance(v,str) and v.lower() in ('','0','1','false','true') for k,v in params.items())
            if (not TIMING195.get() or _SOURCE_SCOPE.get() is None or _SOURCE_SCOPE.get()[0]!='spraybrush'
                    or params.get('PaintOpAction')!='1' or params.get('CompositeOp','normal')!='normal'
                    or any(_native_bool(params,k) for k in inactive)
                    or str(params.get('SprayShape/enabled','true')).lower() not in ('true','1')
                    or params.get('SprayShape/shape','0') not in ('0','1')
                    or not integer_ok or not real_ok or not rate_ok or not weight_ok or not cursor_ok or not drawing_ok or not fixed_ok or not switches_ok or biased not in ('true','1')
                    or (native_drawing or native_fixed) and (not whole194 or float(params['Spray/aspect'])!=1)
                    or fixed_folded and (native_rotation or native_cursor or native_drawing)
                    or params.get('Spray/radialDistributionType','') not in ('','uniform') or params.get('Spray/angularDistributionType','uniform')!='uniform'
                    or 'Spray/rotation' in params and params['Spray/rotation'] not in ('0','0.0')
                    or not isinstance(size_flag,str) or size_flag.lower() not in ('','false','0','true','1')):
                raise ValueError('Unsupported Spray Qt dynamics enabled outside ordinary BuildUp')
            params=dict(params);params['ShapeDynamics/enabled']='true';params['ShapeDynamics/randomRotation']='true' if native_rotation else 'false';params['ShapeDynamics/followCursor']='true' if native_cursor else 'false';params['ShapeDynamics/followDrawingAngle']='true' if native_drawing else 'false';params['ShapeDynamics/fixedRotation']='true' if native_fixed else 'false'
            if native_fixed:params['ShapeDynamics/fixedAngle']=str(fixed_native%360 if fixed_folded else fixed_native)
    if not ordinary:
        from native_timing195 import _native_bool
        for key in ('ColorOption/useRandomOpacity','ColorOption/sampleInputColor','ColorOption/fillBackground','ColorOption/mixBgColor','ColorOption/useRandomHSV'):
            if key in params and enabled(params[key]) != _native_bool(params,key):
                raise ValueError('Unsupported Spray Qt color boolean outside BuildUp: '+key)
    if ordinary:
        params=dict(params)
        for field in ('Spray/jitterMovement','Spray/useDensity','Spray/gaussianDistribution','Spray/radialDistributionCenterBiased','SprayShape/enabled','SprayShape/proportional'):
            value=params.get(field)
            if isinstance(value,str) and value.lower() not in ('','0','false'):
                params[field]='true'
    def number(key,default,lo,hi):
        n=numeric(params.get(key),default)
        if not lo<=n<=hi:raise ValueError('Spray setting outside supported range: '+key)
        return n
    source_flags={key:True for source,key in (('sampleInputColor','sampleInput'),('mixBgColor','mixBackground'),('fillBackground','fillBackground'))if enabled(params.get('ColorOption/'+source))}
    diameter=number('Spray/diameter',100,.01,10000)
    scale=number('Spray/scale',1,.01,10)
    shape=enabled(params.get('SprayShape/enabled','true'))
    # Krita reads the saved ID but only switches on it when shape is enabled;
    # otherwise it paints the brush tip independently of this value.
    shape_id=int(number('SprayShape/shape',0,0,4)) if shape else 0
    image_shape=shape and shape_id==4
    image_size=None
    if not whole194 and image_shape and (params.get('CompositeOp','normal')!='normal' or enabled(params.get('Krita/erase'))):
        raise ValueError('Spray image shape combination is not supported')
    transformed=ET.fromstring(ET.tostring(root));transformed.set('paintopid','paintbrush')
    base_params=dict(params)
    if shape:
        width=number('SprayShape/width',6,1,10000);height=number('SprayShape/height',6,1,10000)
        if shape_id in (2,3):width=height=1
        if image_shape:
            from krita_spray_image import capture_spray_image
            base_params['brush_definition'],image_size,(captured_name,captured_png)=capture_spray_image(params.get('SprayShape/imageUrl',''),resolve_resource)
            # Trusted bytes are created locally after the original reference
            # has been resolved. Pass them as an external overlay, never as an
            # embedded XML resource subject to the root KPP version policy.
            from pathlib import PurePosixPath
            from collections import ChainMap
            occupied = {PurePosixPath(key).name for key in external}
            for item in _embedded_kpp_resources(root):
                original = PurePosixPath(item.get('filename') or item.get('name', ''))
                occupied.add(original.name)
                if item.get('type') == 'brushes' and not original.suffix:
                    occupied.add(original.name + '.png')
            private_name = captured_name
            suffix = 0
            while private_name in occupied:
                suffix += 1
                private_name = f'{captured_name[:-4]}-{suffix}.png'
            if private_name != captured_name:
                definition = ET.fromstring(base_params['brush_definition'])
                definition.set('filename', private_name)
                base_params['brush_definition'] = ET.tostring(definition, encoding='unicode')
            external = ChainMap({private_name: captured_png}, external)
        else:
            definition=ET.Element('Brush',{'type':'auto_brush','spacing':'0.1','useAutoSpacing':'0','angle':'0'})
            ET.SubElement(definition,'MaskGenerator',{'diameter':str(max(width,height)),'type':'rect' if shape_id in (1,3) else 'circle','ratio':str(min(width,height)/max(width,height)),'id':'default','hfade':'1','vfade':'1','spikes':'2','antialiasEdges':'1'})
            base_params['brush_definition']=ET.tostring(definition,encoding='unicode')
    source_randomness=False
    source_curve_aa=False
    if not shape:
        definition=xml(base_params.get('brush_definition',''))
        source_randomness=numeric(definition.get('randomness'),0)!=0 or numeric(definition.get('density'),1)!=1
        # The common Auto-mask importer retains the existing functional74 law.
        # Each Spray particle receives its own captured placement identity.
        generator=definition.find('MaskGenerator')
        if not whole194 and generator is not None and generator.get('id')=='soft' and enabled(generator.get('antialiasEdges')):
            source_curve_aa=True;generator.set('antialiasEdges','0')
        base_params['brush_definition']=ET.tostring(definition,encoding='unicode')
    # Common bridge remains BuildUp; native Wash is admitted only after the
    # complete independent Spray descriptor exists, never via Pixel aliases.
    base_params['PaintOpAction']='1'
    # Spray computes its own fixed diameter/spacing and does not instantiate
    # the generic SpacingOption; do not let the private Pixel bridge parse it.
    base_params['PressureSpacing']='false'
    base_params['Spacing/Isotropic']='false'
    for node in transformed.findall('param'):transformed.remove(node)
    for key,value in base_params.items():ET.SubElement(transformed,'param',{'name':key}).text=value or ''
    im=Image.open(io.BytesIO(data));im.load();info=PngImagePlugin.PngInfo();info.add_text('preset',ET.tostring(transformed,encoding='unicode'));output=io.BytesIO();im.save(output,format='PNG',pnginfo=info)
    result=preset(output.getvalue(),name,catalog,external,timed_input=True,_allow_texture_material=False,_adapter_private=True)
    common_profile_revision=result['descriptor']['version']
    d=result['descriptor'];particle_size=result['sourceDefaults']['sizePx']
    # Spray's QImage and IMAGESTAMP branches paint the resource pixels.
    # sampleOldColor only sets m_inkColor, which these two branches never use.
    if image_shape or whole194 and not shape and 'planes' in d['tip'].get('color',{}):
        source_flags.pop('sampleInput',None)
    if not shape:width=particle_size;height=particle_size/d['tip']['aspect']
    if image_shape:
        if 'color' not in d['tip'] or 'planes' not in d['tip']['color']:
            raise ValueError('Spray image shape requires canonical RGBA planes')
        from krita_spray_image import spray_image_bounds
        side=catalog.assets[d['tip']['mask']]['size']
        if any(catalog.assets[aid]['size']!=side for aid in d['tip']['color']['planes']):
            raise ValueError('Spray image colour/alpha storage mismatch')
        d['tip']['maskBounds']=spray_image_bounds(image_size,side)
    # The common painter normalises its long axis. Spray's independent physical
    # particle metrics below already include that conversion.
    d['tip']['aspect']=1
    behavior=d['behavior'];behavior.pop('scatter',None);d.pop('scatter',None)
    if not whole194 and image_shape and (d.get('texture') or d.get('paperInteraction') or behavior.get('erase') or behavior.get('dual') or behavior.get('taper') or behavior.get('edgeBleed') or behavior.get('wetMix') or behavior.get('rendering',{}).get('blendMode')!='normal'):
        raise ValueError('Spray image shape combination is not supported')
    spacing=number('Spray/spacing',.5,0,10)*.5
    d['spacing']=max(.000001,min(2,spacing));behavior['spacing']={'mode':'diameter','coefficient':spacing,'isotropic':True}
    behavior['rendering']['accumulation']='directOver'
    biased=enabled(params.get('Spray/radialDistributionCenterBiased','true'))
    radial=params.get('Spray/radialDistributionType','')
    radial_fallback=radial not in ('uniform','gaussian','clusterBased','curveBased')
    if radial_fallback:
        legacy=params.get('Spray/gaussianDistribution','false')
        if not ordinary and str(legacy).lower() not in ('','false','0','true','1'):
            raise ValueError('Unsupported Spray legacy gaussian boolean')
        radial='gaussian' if enabled(legacy) else 'uniform'
    def curve_pdf(prefix,polar):
        repeat=int(number(prefix+'CurveRepeat',1,1,32));transfer=native_transfer(params.get(prefix+'Curve','0,0;1,1;'),4097)
        vals=[i/4096 for i in range(4097)] if isinstance(transfer,list) else transfer['samples']
        def f(x):
            u=(x*repeat)%1;at=min(len(vals)-2,int(u*(len(vals)-1)));v=vals[at]+(vals[at+1]-vals[at])*(u*(len(vals)-1)-at)
            return v*(2*x if polar else 1)
        return f
    upper=1
    if radial=='uniform':pdf=lambda x:1 if biased else 2*x
    elif radial=='gaussian':
        sigma=number('Spray/radialDistributionStdDeviation',.5,.001,2);upper=5*sigma
        pdf=lambda x:math.exp(-x*x/(2*sigma*sigma))*(1 if biased else 2*x)
    elif radial=='clusterBased':
        amount=number('Spray/radialDistributionClusteringAmount',0,-100,100)
        pdf=lambda x:2*x if amount==0 else 2*x*math.exp(-((x if amount>0 else 1-x)*abs(amount))**2/2)
    elif radial=='curveBased':pdf=curve_pdf('Spray/radialDistribution',True)
    angular=params.get('Spray/angularDistributionType','uniform')
    angular_fallback=angular not in ('uniform','curveBased')
    if angular_fallback:angular='uniform'
    # Pinned Krita chooses the property namespace by the version value for
    # both timed and untimed imports, defaulting a missing version to 2.2.
    legacy=params.get('ShapeDynamicsVersion','2.2')=='2.2'
    prefix='SprayShape/' if legacy else 'ShapeDynamics/'
    # The legacy reader leaves enabled uninitialized. All five pinned Spray
    # KPPs (default + benchmarks) specify individual switches and omit both
    # enable keys. Honor their switches independently of the particle shape.
    def flag(key):
        if legacy:return _native_bool(params,prefix+key)
        return enabled(params.get('ShapeDynamics/enabled')) and enabled(params.get(prefix+key))
    fixed_angle=0
    if flag('fixedRotation'):
        if legacy:
            from brush_numeric import qt_text_int
            key=prefix+'fixedAngle'
            node=root.find(f"param[@name='{key}']")
            fixed_angle=qt_text_int(params.get(key,''),bytearray=node is not None and node.get('type')=='bytearray') & 0xffff
            if fixed_angle>360:
                if any(flag(k) for k in ('randomRotation','followCursor','followDrawingAngle')):
                    raise ValueError('Spray quint16 fixed angle with interpolation is unsupported')
                fixed_angle%=360
        else:fixed_angle=number(prefix+'fixedAngle',0,-360,360)
    color=enabled(params.get('ColorOption/useRandomHSV'))
    spray={'version':2,'diameter':diameter,'scale':scale,'aspect':number('Spray/aspect',1,0,4),'angle':math.radians(number('Spray/rotation',0,-360,360)),
           'count':int(number('Spray/particleCount',12,0,1024)),'jitter':number('Spray/jitterMoveAmount',1,0,5) if enabled(params.get('Spray/jitterMovement')) else 0,
           'radial':{'maximum':upper,'samples':''.join(format(round(v/upper*65535),'04x') for v in inverse_cdf(pdf,upper))},'angular':''.join(format(round(v*65535),'04x') for v in inverse_cdf(curve_pdf('Spray/angularDistribution',False) if angular=='curveBased' else lambda x:1)),
           'particle':{'shape':('tip' if image_shape or not shape else ['ellipse','rectangle','bilinear','pixel'][shape_id]),'width':width,'height':height,'proportional':shape and enabled(params.get('SprayShape/proportional'))},
           'dynamics':{'randomSize':flag('randomSize'),'fixedAngle':math.radians(fixed_angle),'randomAngle':number(prefix+'randomRotationWeight',0 if legacy else .5,0,1) if flag('randomRotation') else 0,'radialAngle':number(prefix+'followCursorWeigth',0 if legacy else 1,0,1) if flag('followCursor') else 0,'pathAngle':number(prefix+'followDrawingAngleWeigth',0 if legacy else 1,0,1) if flag('followDrawingAngle') else 0},
           'color':{'perParticle':_native_bool(params,'ColorOption/colorPerParticle'),'hue':number('ColorOption/hue',0,-180,180)/180 if color else 0,'saturation':number('ColorOption/saturation',0,-100,100)/100 if color else 0,'value':number('ColorOption/value',0,-100,100)/100 if color else 0,'randomOpacity':enabled(params.get('ColorOption/useRandomOpacity'))}}
    if image_shape:spray['particle']['image']=True
    if not shape and params.get('SprayShape/shape','0')!='0':
        result['compatibility'].append(compatibility('nativeIgnored.sprayShapeId','Krita paints the brush tip when Spray Shape is disabled; the saved shape ID is retained only in source identity.','supported'))
    if enabled(params.get('Spray/useDensity')):spray['density']=number('Spray/coverage',.3,0,100)/100
    spray['color'].update(source_flags)
    if source_flags:
        if not whole194 and spray['particle']['shape']=='tip'and any(k in d['tip']for k in('profile','imageSampling','autoShape','autoNoise')):raise ValueError('Spray sampled source requires a round or bitmap particle tip')
        if not whole194 and (d.get('texture')or d.get('paperInteraction')or behavior.get('erase')):raise ValueError('Spray sampled source combination is not supported')
    if not whole194 and d['tip'].get('autoNoise') and (image_shape or source_flags or behavior.get('dual')):raise ValueError('Spray Auto-mask noise requires an independent procedural particle')
    d['spray']=spray;d['version']=max(76 if source_flags or image_shape else 43,96 if d['tip'].get('autoNoise') else 0)
    if params.get('PaintOpAction','1')=='2':
        from spray_wash133 import spray_wash133_scope
        d['version']=max(d['version'],133);behavior['rendering']['accumulation']='alphaDarken'
        if not spray_wash133_scope(d):raise ValueError('Spray Wash133 combination is outside the closed root scope')
    if source_flags.get('sampleInput') and not image_shape:
        # New imports opt in only after the complete closed root exists.
        # Other formerly supported combinations retain their historical policy.
        previous_version=d['version'];spray['color']['sourcePolicy']='canonical-begin-v1';d['version']=max(146,previous_version)
        if not spray_source146_scope(d):
            spray['color'].pop('sourcePolicy');d['version']=previous_version
    if not whole194 and d['tip'].get('profile',{}).get('kind')in('gaussian2D','curveRectangle','curveRectangleSoftness')and d['tip'].get('autoNoise'):
        # Do not lose common98 source-profile semantics through the legacy96 bridge.
        # Only this complete new consumer combination opts in; old96 remains literal.
        import copy
        from spray_rectangle_noise155 import spray_rectangle_noise155_scope
        candidate=copy.deepcopy(d);candidate['version']=max(155,common_profile_revision)
        if not spray_rectangle_noise155_scope(candidate):raise ValueError('Spray rectangle noise155 is outside the closed static root scope')
        d=candidate
    result['descriptor']=finalize_identity(d,data);result['sourceDefaults']['sizePx']=diameter
    note=compatibility('spray','Independent area/particle geometry, count/density (bounded4096 particles per dab), inverse-CDF distributions, particle dynamics and colour retained. Grafetto RNG, raster AA, image-pipe selection and colour rounding differ from native Krita.')
    result['compatibility']=[n for n in result['compatibility'] if n['feature']!='kritaEngine']+[note]
    if legacy and any(flag(key) for key in ('randomSize','fixedRotation','randomRotation','followCursor','followDrawingAngle')):
        result['compatibility'].append(compatibility('sprayLegacyDynamics','Krita 2.2 dynamics leave the master switch unspecified. Grafetto honors each saved SprayShape dynamics switch.','approximate'))
    if (radial_fallback and params.get('Spray/radialDistributionType')) or angular_fallback:
        result['compatibility'].append(compatibility('sprayDistributionFallback','Unknown radial distribution uses the legacy Gaussian flag; unknown angular distribution uses uniform, as in Krita.','supported'))
    if enabled(params.get('PressureSpacing')) or enabled(params.get('Spacing/Isotropic')):
        result['compatibility'].append(compatibility('nativeIgnored.spraySpacingOption','Spray uses its own fixed Spray/spacing; the copied generic Spacing option is not consumed.','supported'))
    if behavior['rendering']['accumulation']=='alphaDarken':result['compatibility'].append(compatibility('sprayWash','Particles OVER into one logical request image, then creamy alpha-darken into stroke-owned coverage; captured stroke opacity composites once. Bounded tile-region scratch preserves large clouds and image-pipe colours. Native ICC/RNG/U8 identity is not claimed.','approximate'))
    if image_shape:result['compatibility'].append(compatibility('sprayImageParticle','Captured resource RGB/alpha, independent particle dimensions, centred rotation and per-particle HSV/opacity retained. Native Qt initial resize and smooth transformed-image filtering differ from canonical GPU filtering.','approximate'))
    if image_shape and params.get('SprayShape/imageUrl','').lower().endswith('.svg'):result['compatibility'].append(compatibility('capturedSvgImage','Captured bounded SVG subset rasterized to explicit RGBA pixel dimensions with librsvg. Fonts/external images/filters/use are rejected; Qt SVG plugin/ICC/filtering byte identity is not claimed.'))
    if source_flags.get('sampleInput') and not image_shape and spray['color'].get('sourcePolicy') is None:result['compatibility'].append(compatibility('spraySourceTiming','Canvas colour is captured before each Spray request; native Krita reads the original layer at stroke start. Overlapping requests can differ.','approximate'))
    if spray['color'].get('sourcePolicy'):result['compatibility'].append(compatibility('spraySourceTiming','Canvas colour uses the verified canonical stroke-BEGIN layer with fixed source membership; request RNG, particle order and recorded background remain unchanged. Native ICC/concurrent-layer byte identity is not claimed.','approximate'))
    if d['version']==155:result['compatibility'].append(compatibility('sprayRectangleNoise','Static Gaussian2D or rectangular curve is evaluated per particle with the existing captured-seed full-grid D16/R8 attenuation/density law; native mutable RNG, scalar/SIMD and raster byte identity are qualified.','supported'))
    if source_curve_aa:result['compatibility'].append(compatibility('sprayCurveAA','Authored radial curve retained; native supersampled edge AA remains approximate.'))
    if source_randomness and not d['tip'].get('autoNoise'):result['compatibility'].append(compatibility('sprayTipRandomness','Authored tip profile retained; internal source-mask density/randomness is not reproduced.','unsupported'))
    result['warnings']=[n['feature']+': '+n['detail'] for n in result['compatibility'] if n['status']!='supported']
    return result
