"""Closed ordinary Pixel Build-up p-norm profile."""
from pixel_allanon236 import pixel_allanon236_scope

def pixel_pnorm247_scope(d):
 if not isinstance(d,dict) or d.get('version')!=247:return False
 b=d.get('behavior')
 if not isinstance(b,dict) or not isinstance(b.get('rendering'),dict):return False
 r=b['rendering']
 if r.get('blendMode') not in ('pNormA','pNormB'):return False
 return pixel_allanon236_scope({**d,'version':236,'behavior':{**b,'rendering':{**r,'blendMode':'allanon'}}})
