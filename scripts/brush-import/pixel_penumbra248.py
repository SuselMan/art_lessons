"""Closed ordinary Pixel Build-up penumbra profile."""
from pixel_allanon236 import pixel_allanon236_scope

def pixel_penumbra248_scope(d):
 if not isinstance(d,dict) or d.get('version')!=248:return False
 b=d.get('behavior')
 if not isinstance(b,dict) or not isinstance(b.get('rendering'),dict):return False
 r=b['rendering']
 if r.get('blendMode') not in ('kritaHardMixSofter','lambertLighting','lambertLightingGamma22','pixelGreater','pixelDestinationIn','pixelDestinationAtop','pixelAlphaDarken','pixelMarker','pixelBehind','hardOverlay','penumbraA','penumbraB','penumbraC','penumbraD'):return False
 wash=r.get('accumulation')=='alphaDarken'
 if wash and r.get('blendMode') not in ('pixelBehind','pixelDestinationIn','pixelDestinationAtop','pixelAlphaDarken','pixelMarker'):return False
 return pixel_allanon236_scope({**d,'version':236,'behavior':{**b,'rendering':{**r,'accumulation':'directOver' if wash else r.get('accumulation'),'blendMode':'allanon'}}})
