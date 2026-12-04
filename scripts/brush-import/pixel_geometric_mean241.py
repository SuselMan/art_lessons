"""Closed ordinary Pixel Build-up and Wash geometric_mean profile."""
from pixel_allanon236 import pixel_allanon236_scope

def pixel_geometric_mean241_scope(d):
 if not isinstance(d,dict) or d.get('version')!=241:return False
 b=d.get('behavior')
 if not isinstance(b,dict) or not isinstance(b.get('rendering'),dict):return False
 r=b['rendering']
 if r.get('blendMode')!='geometricMean':return False
 return pixel_allanon236_scope({**d,'version':236,'behavior':{**b,'rendering':{**r,'blendMode':'allanon'}}},allow_wash=True)
