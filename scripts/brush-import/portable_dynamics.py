"""Shared portable dynamic-control validation."""
import math

def validate_portable_dynamics(controls):
    def finite(value,low=0,high=1):
        return type(value) in (int,float) and math.isfinite(value) and low<=value<=high
    if not isinstance(controls,list) or len(controls)>4: raise ValueError('Invalid portable dynamic count')
    def keyed(source,kind="qt5Taus88"):
        return (isinstance(source,dict) and set(source)=={'kind','key'} and source.get('kind')==kind
                and isinstance(source.get('key'),str) and '\0' not in source['key']
                and 1<=len(source['key'].encode('utf-16-le','surrogatepass'))//2<=128)
    for control in controls:
        if isinstance(control,dict) and 'combine'in control:
            c=control['combine']
            if (set(control)!={'control','minimum','jitter','combine'} or control.get('control')!='off' or not finite(control.get('minimum'),0,0) or not finite(control.get('jitter'),0,0)
                    or not isinstance(c,dict) or set(c)-{'mode','scaling','additive','constant','absolute','policy'} or c.get('mode')not in('product','sum','max','min','difference')
                    or not isinstance(c.get('scaling'),list) or not isinstance(c.get('additive'),list)):
                raise ValueError('Invalid portable combined dynamic')
            if 'policy'in c and c['policy'] not in ('native-scatter-v1','native-hue-v1','native-hsv-strength-v1','native-darken-v1'):raise ValueError('Invalid combined dynamic policy')
            if c.get('policy')=='native-darken-v1' and (c['mode']!='product' or not finite(c.get('constant')) or 'absolute'in c or len(c['scaling'])!=1 or len(c['additive'])!=1 or not isinstance(c['scaling'][0],dict) or c['scaling'][0].get('control')!='pressure' or not isinstance(c['additive'][0],dict) or c['additive'][0].get('control')!='random'):raise ValueError('Invalid native darken combination')
            from krita_tilt215 import DEGREES
            tilt_hsv=(c.get('policy') in ('native-hue-v1','native-hsv-strength-v1')
                      and any(isinstance(v,dict) and v.get('control') in DEGREES for v in c['scaling'])
                      and 'absolute' not in c and finite(c.get('constant'))
                      and all(isinstance(v,dict) and v.get('control') in DEGREES+('pressure','speed','time','distance') for v in c['scaling'])
                      and all(isinstance(v,dict) and v.get('control') in ('random','strokeRandom') for v in c['additive']))
            if c.get('policy')=='native-hue-v1' and not tilt_hsv and (c['mode']!='product' or 'constant'in c or 'absolute'in c or len(c['scaling'])>1 or not 1<=len(c['additive'])<=2 or any(not isinstance(v,dict)or v.get('control')not in ('pressure','time','distance') for v in c['scaling']) or any(not isinstance(v,dict)or v.get('control')not in ('random','strokeRandom') for v in c['additive'])):raise ValueError('Invalid native hue combination')
            if c.get('policy')=='native-hsv-strength-v1' and not tilt_hsv and (c['mode']!='product' or not finite(c.get('constant')) or 'absolute'in c or len(c['scaling'])!=1 or len(c['additive'])!=1 or not isinstance(c['scaling'][0],dict) or c['scaling'][0].get('control') not in ('pressure','speed','time','distance') or not isinstance(c['additive'][0],dict) or c['additive'][0].get('control') not in ('random','strokeRandom')):raise ValueError('Invalid native HSV strength combination')
            if 'constant'in c and not finite(c['constant'],0,5 if c.get('policy')=='native-scatter-v1'else 1):raise ValueError('Invalid combined dynamic constant')
            children=c['scaling']+c['additive']
            absolute=c.get('absolute')
            if absolute is not None:
                if (not isinstance(absolute,dict)or set(absolute)!={'locked','angleOffset','curve'}or type(absolute.get('locked'))is not bool or not finite(absolute.get('angleOffset'),-360,360)):raise ValueError('Invalid combined absolute angle')
                validate_portable_dynamics([{'control':'off','minimum':0,'jitter':0,'curve':absolute['curve']}])
            if not (1<=len(children)<=16 or len(children)==0 and absolute is not None) or any(not isinstance(child,dict)or'combine'in child for child in children):raise ValueError('Invalid portable combined dynamic leaves')
            for child in children:validate_portable_dynamics([child])
            continue
        if (not isinstance(control,dict) or set(control)-{'control','minimum','jitter','strength','fade','curve','randomStream','randomSource','period','periodic'}
                or control.get('control') not in ('pressureIn','perspective','barrelRotation','tangentialPressure','off','pressure','tilt','speed','fade','direction','initialDirection','tiltElevation','kritaTiltElevation','tiltX','tiltY','kritaTiltX','kritaTiltY','kritaXTiltDegrees','kritaYTiltDegrees','kritaDeclination','azimuth','tiltDirection','random','strokeRandom','dabProgress','time','distance')
                or (control.get('control')=='strokeRandom' and not (
                    ('randomSource' not in control and type(control.get('randomStream')) is int and 0<=control['randomStream']<=4294967295)
                    or ('randomStream' not in control and keyed(control.get('randomSource')))))
                or (control.get('control')=='random' and ('randomStream' in control or 'randomSource' in control and not keyed(control['randomSource'],'grafettoSourceTime-v1')))
                or (control.get('control')not in('strokeRandom','random') and ('randomStream' in control or 'randomSource' in control))
                or (control.get('control')in('dabProgress','time','distance') and (type(control.get('period')) is not int or not 1<=control['period']<=(2147483647 if control['control']!='dabProgress'else 1000000) or type(control.get('periodic')) is not bool))
                or (control.get('control')not in('dabProgress','time','distance') and ('period' in control or 'periodic' in control))
                or not finite(control.get('minimum')) or not finite(control.get('jitter'))
                or ('strength' in control and not finite(control['strength'],-1,1))
                or ('fade' in control and not finite(control['fade'],.001,100000))):
            raise ValueError('Invalid portable dynamic')
        if 'curve' not in control: continue
        curve=control['curve']
        if isinstance(curve,dict):
            if (set(curve)-{'kind','samples','endpointEpsilon','preserveInputSign'} or curve.get('kind')!='uniform'
                    or not isinstance(curve.get('samples'),list) or not 2<=len(curve['samples'])<=256
                    or any(not finite(v) for v in curve['samples'])
                    or ('endpointEpsilon' in curve and not finite(curve['endpointEpsilon'],0,.001))
                    or ('preserveInputSign' in curve and type(curve['preserveInputSign']) is not bool)):
                raise ValueError('Invalid portable dynamic transfer')
        elif isinstance(curve,list) and 2<=len(curve)<=256:
            previous=-1
            for point in curve:
                if not isinstance(point,list) or len(point)!=2 or not all(finite(v) for v in point) or point[0]<=previous:
                    raise ValueError('Invalid portable dynamic knots')
                previous=point[0]
        else: raise ValueError('Invalid portable dynamic curve')
