"""Closed ordinary Pixel Build-up and Wash gamma profile."""
from pixel_allanon236 import pixel_allanon236_scope

def pixel_gamma243_scope(d):
 if not isinstance(d,dict) or d.get('version')!=243:return False
 b=d.get('behavior')
 if not isinstance(b,dict) or not isinstance(b.get('rendering'),dict):return False
 r=b['rendering']
 if r.get('blendMode') not in ('gammaDark','gammaLight','gammaIllumination'):return False
 return pixel_allanon236_scope({**d,'version':236,'behavior':{**b,'rendering':{**r,'blendMode':'allanon','accumulation':'directOver' if r.get('accumulation')=='alphaDarken' else r.get('accumulation')}}})
