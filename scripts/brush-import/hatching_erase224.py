"""Ordinary untextured Hatching eraser contract."""
from hatching_wash223 import hatching_wash223_scope

def hatching_erase224_scope(d):
 if not isinstance(d,dict) or d.get('version')!=224 or not isinstance(d.get('behavior'),dict):return False
 b=d['behavior'];r=b.get('rendering')
 if b.get('erase')is not True or not isinstance(r,dict) or r.get('accumulation')!='directOver':return False
 return hatching_wash223_scope({**d,'version':223,'behavior':{**b,'erase':False,'rendering':{**r,'accumulation':'alphaDarken'}}})
