"""Run with PYTHONPATH pointing to the *complete* pre-178 importer snapshot.

Example: git archive 60e7dd2f08ce58345b5e467249787d5f508f3a22 scripts/brush-import
into an isolated directory, then invoke this script with that directory's
scripts/brush-import on PYTHONPATH. Do not generate the baseline with HEAD.
"""
import hashlib,json,sys,tempfile
from pathlib import Path
from test_krita import kpp
from krita_import import convert_krita
from convert import Catalog

modes=('overlay','darken','lighten','add','subtract','dodge','burn','multiply','screen')
result={}
for mode in modes:
 for flag in ('absent','false')+(('true',) if mode in ('multiply','screen') else ()):
  extra='' if flag=='absent' else '<param name="MergedPaint">'+flag+'</param>'
  raw=kpp(engine='colorsmudge',mode=mode,resources='<param name="SmudgeRateUseNewEngine">false</param><param name="PressureSmudgeRate">true</param><param name="SmudgeRateValue">.5</param><param name="PressureColorRate">true</param><param name="ColorRateValue">1</param><param name="PressureSize">true</param>'+extra)
  with tempfile.TemporaryDirectory() as tmp:
   path=Path(tmp)/'Own.kpp';path.write_bytes(raw);out=Catalog(Path(tmp)/'out');convert_krita(path,out,{})
   if out.skipped:raise RuntimeError((mode,flag,out.skipped))
   result[mode+'/'+flag]={'brushes':out.brushes,'assets':out.assets,'rawCAS':{a:hashlib.sha256((out.output/v['file']).read_bytes()).hexdigest()for a,v in out.assets.items()}}
Path(sys.argv[1]).write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False)+'\n')
