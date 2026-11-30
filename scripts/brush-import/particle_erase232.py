"""Closed untimed direct Particle erase; request rasterization stays additive."""
from particle_wash134 import particle_wash134_scope

def particle_erase232_scope(d):
 if not isinstance(d,dict) or d.get('version')!=232 or not isinstance(d.get('behavior'),dict):return False
 b=d['behavior'];r=b.get('rendering')
 if b.get('erase') is not True or not isinstance(r,dict) or r.get('accumulation')!='directOver':return False
 probe={**d,'version':134,'behavior':{**{k:v for k,v in b.items() if k!='erase'},'rendering':{**r,'accumulation':'alphaDarken'}}}
 return particle_wash134_scope(probe)
