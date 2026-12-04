"""Closed ordinary Pixel Build-up and Wash arc_tangent profile."""
from pixel_allanon236 import pixel_allanon236_scope

def pixel_arc_tangent240_scope(d):
 if not isinstance(d,dict) or d.get('version')!=240:return False
 b=d.get('behavior')
 if not isinstance(b,dict) or not isinstance(b.get('rendering'),dict):return False
 r=b['rendering']
 if r.get('blendMode')!='arcTangent':return False
 return pixel_allanon236_scope({**d,'version':236,'behavior':{**b,'rendering':{**r,'blendMode':'allanon'}}},allow_wash=True)
