"""Closed ordinary Pixel Build-up quadratic profile."""
from pixel_allanon236 import pixel_allanon236_scope

def pixel_quadratic245_scope(d):
 if not isinstance(d,dict) or d.get('version')!=245:return False
 b=d.get('behavior')
 if not isinstance(b,dict) or not isinstance(b.get('rendering'),dict):return False
 r=b['rendering']
 if r.get('blendMode') not in ('glow','reflect','heat','freeze','glowHeat','heatGlow','reflectFreeze','freezeReflect','heatGlowFreezeReflectHybrid'):return False
 return pixel_allanon236_scope({**d,'version':236,'behavior':{**b,'rendering':{**r,'blendMode':'allanon'}}})
