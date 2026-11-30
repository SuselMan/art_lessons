"""Closed ordinary Pixel Build-up HSL profile."""
from pixel_allanon236 import pixel_allanon236_scope

def pixel_hsl253_scope(d):
 if not isinstance(d,dict) or d.get('version')!=253:return False
 b=d.get('behavior')
 if not isinstance(b,dict) or not isinstance(b.get('rendering'),dict):return False
 r=b['rendering']
 if r.get('blendMode') not in ('hslColor','hslHue','hslSaturation','hslIncreaseSaturation','hslDecreaseSaturation','hslLightness','hslIncreaseLightness','hslDecreaseLightness'):return False
 return pixel_allanon236_scope({**d,'version':236,'behavior':{**b,'rendering':{**r,'blendMode':'allanon'}}})
