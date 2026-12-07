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


def inverse_cdf(pdf, upper=1, lower=0, sample_count=1000):
    """Compile the native function sampler into portable uint16 quantiles."""
    if sample_count==0:return None
    if sample_count<3:
        return [lower+(upper-lower)*i/256 for i in range(257)]
    step=(upper-lower)/(sample_count-1)
    first=next((i for i in range(sample_count) if pdf(lower+i*step)>0),None)
    if first is None:return None
    tail=next(i for i in range(sample_count) if pdf(upper-i*step)>0)
    start=max(0,first-1)
    origin=lower+start*step
    last_x=origin;last_y=pdf(origin);last_sum=total=0
    xs=[origin];cdf=[0];angle=None;skipped=False
    for i in range(1,sample_count-start-max(0,tail-1)):
        x=origin+i*step;y=pdf(x)
        total+=(x-last_x)*(last_y+y)/2
        if y==0 and last_y==0:
            skipped=True;last_x=x;last_y=y;last_sum=total
            continue
        if last_y==0 or y==0:
            if last_y==0 and skipped:
                xs.append(last_x);cdf.append(last_sum)
            angle=None
        if angle is not None and abs(math.atan2(total-cdf[-2],x-xs[-2])-angle)<=math.pi/1000:
            # The pinned reducer retains its last integration anchor on this branch.
            xs[-1]=x;cdf[-1]=total
            continue
        xs.append(x);cdf.append(total)
        angle=math.atan2(total-last_sum,x-last_x)
        skipped=False;last_x=x;last_y=y;last_sum=total
    if total<=0:return None
    out=[]
    for j in range(256):
        target=j*total/256
        i=min(len(xs)-1,bisect.bisect_right(cdf,target))
        fraction=(target-cdf[i-1])/(cdf[i]-cdf[i-1])
        out.append(xs[i-1]+fraction*(xs[i]-xs[i-1]))
    return out+[xs[-1]]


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
    # The independent colour adapter retains its existing scoped Qt policy.
    ordinary=(params.get('PaintOpAction')=='1' and
              all(str(params.get(k,'')).lower() in ('','0','false') for k in
                  ('MaskingBrush/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','EraserMode','Krita/erase')))
    from brush_numeric import qt_text_int
    nodes={p.get('name'):p for p in root.findall('param')}
    def integer(key, default=0):
        node=nodes.get(key)
        return qt_text_int(params.get(key,str(default)), bytearray=node is not None and node.get('type')=='bytearray')
    if not ordinary:
        from native_timing195 import _native_bool
        for key in ('ColorOption/useRandomOpacity','ColorOption/sampleInputColor','ColorOption/fillBackground','ColorOption/mixBgColor','ColorOption/useRandomHSV'):
            if key in params and enabled(params[key]) != _native_bool(params,key):
                raise ValueError('Unsupported Spray Qt color boolean outside BuildUp: '+key)
    params=dict(params)
    for field in ('Spray/jitterMovement','Spray/useDensity','Spray/gaussianDistribution','Spray/radialDistributionCenterBiased','SprayShape/enabled','SprayShape/proportional'):
        if field in params:params[field]='true' if _native_bool(params,field) else 'false'
    def number(key,default,lo,hi):
        n=numeric(params.get(key),default)
        if not lo<=n<=hi:raise ValueError('Spray setting outside supported range: '+key)
        return n
    def weight(key, *, legacy):
        if key not in params:return 0
        node=nodes.get(key)
        raw=params[key]
        text=raw.split('\0',1)[0].strip(' \t\r\n\v\f') if legacy and node is not None and node.get('type')=='bytearray' else raw.strip()
        if re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',text) is None:
            # QVariant::toDouble returns zero when a legacy text value cannot be read.
            if legacy:return 0
            raise ValueError('Invalid active Spray interpolation weight: '+key)
        value=float(text)
        if not 0<=value<=1:
            raise ValueError('Invalid active Spray interpolation weight: '+key)
        return value
    source_flags={key:True for source,key in (('sampleInputColor','sampleInput'),('mixBgColor','mixBackground'),('fillBackground','fillBackground'))if enabled(params.get('ColorOption/'+source))}
    diameter=integer('Spray/diameter') & 0xffff
    if diameter>10000:raise ValueError('Spray diameter exceeds portable limit')
    scale=number('Spray/scale',0,0,10)
    shape=enabled(params.get('SprayShape/enabled','true'))
    # Krita reads the saved ID but only switches on it when shape is enabled;
    # otherwise it paints the brush tip independently of this value.
    shape_id=integer('SprayShape/shape') if shape else 0
    if not 0<=shape_id<=4:raise ValueError('Unsupported Spray shape ID')
    image_shape=shape and shape_id==4
    image_size=None
    if not whole194 and image_shape and (params.get('CompositeOp','normal')!='normal' or enabled(params.get('Krita/erase'))):
        raise ValueError('Spray image shape combination is not supported')
    transformed=ET.fromstring(ET.tostring(root));transformed.set('paintopid','paintbrush')
    base_params=dict(params)
    if shape:
        width=integer('SprayShape/width');height=integer('SprayShape/height')
        if not (0<=width<=10000 and 0<=height<=10000):raise ValueError('Spray shape dimensions outside portable limits')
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
            ET.SubElement(definition,'MaskGenerator',{'diameter':str(max(1,width,height)),'type':'rect' if shape_id in (1,3) else 'circle','ratio':str(max(1,min(width,height))/max(1,width,height)),'id':'default','hfade':'1','vfade':'1','spikes':'2','antialiasEdges':'1'})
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
    spacing=number('Spray/spacing',0,0,10)
    d['spacing']=max(.000001,min(2,spacing*.5));behavior['spacing']={'mode':'diameter','coefficient':spacing,'isotropic':True}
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
        repeat=integer(prefix+'CurveRepeat',1)
        if not 0<=repeat<=32:raise ValueError('Spray curve repeat exceeds portable limit')
        curve=params.get(prefix+'Curve','0,0;1,1;')
        transfer=native_transfer(curve,4097)
        vals=[i/4096 for i in range(4097)] if isinstance(transfer,list) else transfer['samples']
        def f(x):
            u=(x*repeat)%1;at=min(len(vals)-2,int(u*(len(vals)-1)));v=vals[at]+(vals[at+1]-vals[at])*(u*(len(vals)-1)-at)
            return v*(2*x if polar else 1)
        return f,(sum(bool(record) for record in curve.split(';'))%4+1)*1000*repeat
    upper=1;lower=0;sample_count=1000
    if radial=='uniform':radial_values=[i/256 if biased else math.sqrt(i/256) for i in range(257)]
    elif radial=='gaussian':
        sigma=number('Spray/radialDistributionStdDeviation',.5,0,2);upper=5*sigma if sigma>0 else 1
        pdf=lambda x:math.exp(-x*x/(2*sigma*sigma))*(1 if biased else 2*x)/(sigma*math.sqrt(2*math.pi)) if sigma else 0
    elif radial=='clusterBased':
        amount=number('Spray/radialDistributionClusteringAmount',0,-100,100)
        if amount>0:upper=min(1,4/amount)
        if amount<0:lower=1-min(1,4/abs(amount))
        pdf=lambda x:2*x if amount==0 else 2*x*math.exp(-((x if amount>0 else 1-x)*abs(amount))**2/2)
    elif radial=='curveBased':pdf,sample_count=curve_pdf('Spray/radialDistribution',True)
    if radial!='uniform':radial_values=inverse_cdf(pdf,upper,lower,sample_count)
    angular=params.get('Spray/angularDistributionType','uniform')
    angular_fallback=angular not in ('uniform','curveBased')
    if angular_fallback:angular='uniform'
    angular_values=[i/256 for i in range(257)]
    if angular=='curveBased':
        pdf,sample_count=curve_pdf('Spray/angularDistribution',False)
        angular_values=inverse_cdf(pdf,sample_count=sample_count)
    invalid_distribution=radial_values is None or angular_values is None
    if invalid_distribution:
        radial_values=angular_values=[0.0]*257
        source_flags.clear()
    # Pinned Krita chooses the property namespace by the version value for
    # both timed and untimed imports, defaulting a missing version to 2.2.
    legacy=params.get('ShapeDynamicsVersion','2.2')=='2.2'
    prefix='SprayShape/' if legacy else 'ShapeDynamics/'
    # The legacy reader leaves enabled uninitialized. All five pinned Spray
    # KPPs (default + benchmarks) specify individual switches and omit both
    # enable keys. Honor their switches independently of the particle shape.
    def flag(key):
        if legacy:return _native_bool(params,prefix+key)
        return _native_bool(params,'ShapeDynamics/enabled') and _native_bool(params,prefix+key)
    fixed_angle=integer(prefix+'fixedAngle') & 0xffff if flag('fixedRotation') else 0
    # Krita interpolates raw radians before rendering the rotated particle.
    # Complete turns are interchangeable only when no interpolation follows.
    reduced_angle=fixed_angle>360 and not any(flag(k) for k in ('randomRotation','followCursor','followDrawingAngle'))
    if reduced_angle:fixed_angle%=360
    color=enabled(params.get('ColorOption/useRandomHSV'))
    spray={'version':3,'diameter':diameter,'scale':scale,'aspect':number('Spray/aspect',0,0,4),'angle':math.radians(number('Spray/rotation',0,-360,360)),
           'count':int(number('Spray/particleCount',0,0,1024)),'jitter':number('Spray/jitterMoveAmount',0,0,5) if enabled(params.get('Spray/jitterMovement')) else 0,
           'radial':{'maximum':upper,'samples':''.join(format(round(v/upper*65535),'04x') for v in radial_values)},'angular':''.join(format(round(v*65535),'04x') for v in angular_values),
           'particle':{'shape':('tip' if image_shape or not shape else ['ellipse','rectangle','bilinear','pixel'][shape_id]),'width':width,'height':height,'proportional':shape and enabled(params.get('SprayShape/proportional'))},
           'dynamics':{'randomSize':flag('randomSize'),'fixedAngle':math.radians(fixed_angle),'randomAngle':weight(prefix+'randomRotationWeight',legacy=legacy) if flag('randomRotation') else 0,'radialAngle':weight(prefix+'followCursorWeigth',legacy=legacy) if flag('followCursor') else 0,'pathAngle':weight(prefix+'followDrawingAngleWeigth',legacy=legacy) if flag('followDrawingAngle') else 0},
           'color':{'perParticle':_native_bool(params,'ColorOption/colorPerParticle'),'hue':number('ColorOption/hue',0,-180,180)/180 if color else 0,'saturation':number('ColorOption/saturation',0,-100,100)/100 if color else 0,'value':number('ColorOption/value',0,-100,100)/100 if color else 0,'randomOpacity':enabled(params.get('ColorOption/useRandomOpacity'))}}
    if image_shape:spray['particle']['image']=True
    if whole194 and spray['particle']['shape']=='pixel':spray['particle']['pixelPlacement']='nearest-v1'
    if not shape and params.get('SprayShape/shape','0')!='0':
        result['compatibility'].append(compatibility('nativeIgnored.sprayShapeId','Krita paints the brush tip when Spray Shape is disabled; the saved shape ID is retained only in source identity.','supported'))
    if enabled(params.get('Spray/useDensity')):spray['density']=number('Spray/coverage',0,0,100)/100
    if invalid_distribution:
        spray['count']=0; spray.pop('density',None)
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
    if image_shape and params.get('SprayShape/imageUrl','').lower().endswith('.svg'):result['compatibility'].append(compatibility('capturedSvgImage','Captured bounded SVG subset rasterized to explicit RGBA pixel dimensions with librsvg. Local use and simple text are supported. Text uses installed fonts. External images and filters are rejected. Qt and librsvg rasterization may differ.'))
    if source_flags.get('sampleInput') and not image_shape and spray['color'].get('sourcePolicy') is None:result['compatibility'].append(compatibility('spraySourceTiming','Canvas colour is captured before each Spray request; native Krita reads the original layer at stroke start. Overlapping requests can differ.','approximate'))
    if spray['color'].get('sourcePolicy'):result['compatibility'].append(compatibility('spraySourceTiming','Canvas colour uses the verified canonical stroke-BEGIN layer with fixed source membership; request RNG, particle order and recorded background remain unchanged. Native ICC/concurrent-layer byte identity is not claimed.','approximate'))
    if d['version']==155:result['compatibility'].append(compatibility('sprayRectangleNoise','Static Gaussian2D or rectangular curve is evaluated per particle with the existing captured-seed full-grid D16/R8 attenuation/density law; native mutable RNG, scalar/SIMD and raster byte identity are qualified.','supported'))
    if reduced_angle:result['compatibility'].append(compatibility('sprayFixedAngleTurns','Complete fixed-angle turns are normalized when no angle interpolation follows.','approximate'))
    if source_curve_aa:result['compatibility'].append(compatibility('sprayCurveAA','Authored radial curve retained; native supersampled edge AA remains approximate.'))
    if source_randomness and not d['tip'].get('autoNoise'):result['compatibility'].append(compatibility('sprayTipRandomness','Authored tip profile retained; internal source-mask density/randomness is not reproduced.','unsupported'))
    result['warnings']=[n['feature']+': '+n['detail'] for n in result['compatibility'] if n['status']!='supported']
    return result
