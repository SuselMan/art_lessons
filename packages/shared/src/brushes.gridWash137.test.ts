import{it,expect}from'vitest'
import{isBrushLibrary,hasGridWash137Scope,hasGridBeginIdentity137,brushRequiresSourceInputs,brushRequiresRandomContext,brushRequiresSourceTime}from'./brushes.js'
import{grid137,library137}from'./gridWash137.testFixture.js'
it('Wash admits all shapes and color options with matching mixer source',()=>{
 const library=library137(),brush=library.brushes[0].descriptor,grid=brush.grid!
 grid.shape=4;grid.hsv={hue:.1,saturation:0,value:0};grid.fillBackground=true;grid.mixBackground=true
 grid.composite='pixelDestinationIn'
 expect(isBrushLibrary(library)).toBe(true)
 brush.behavior!.rendering!.blendMode='multiply'
 expect(isBrushLibrary(library)).toBe(false)
 delete grid.composite
 expect(isBrushLibrary(library)).toBe(true)
 grid.sampleInput=false
 expect(isBrushLibrary(library)).toBe(false)
 brush.mixer!.load=1;brush.mixer!.pickup=0;delete brush.mixer!.source
 expect(isBrushLibrary(library)).toBe(true)
 brush.version=208
 expect(isBrushLibrary(library)).toBe(false)
 grid.shape=0
 expect(isBrushLibrary(library)).toBe(true)
})
it('whole library137 and old48/70 remain distinct, finite general cell dimensions/borders are not stock-name hardcodes',()=>{const l=library137(),b=l.brushes[0].descriptor;expect(isBrushLibrary(l)).toBe(true);expect(hasGridWash137Scope(b)).toBe(true);b.grid!.width=37;b.grid!.height=12;b.grid!.border=[2,3];b.grid!.division=16;b.grid!.offset=[-100,.5];expect(isBrushLibrary(l)).toBe(true);expect(brushRequiresSourceInputs(b)).toBe(false);expect(brushRequiresSourceTime(b)).toBe(false);expect(brushRequiresRandomContext(b)).toBe(false);for(const version of[48,70]){const old=library137(),d=old.brushes[0].descriptor;d.version=version;delete d.grid!.sourcePolicy;d.behavior!.rendering!.accumulation='directOver';if(version===70)d.grid!.hsv={hue:0,saturation:.1,value:0};expect(isBrushLibrary(old)).toBe(true);expect(hasGridWash137Scope(d)).toBe(false);d.behavior!.rendering!.accumulation='alphaDarken';expect(isBrushLibrary(old)).toBe(true);expect(hasGridWash137Scope(d)).toBe(false)}})
it('new whole policy closes revision/foreign family/child/active modulation and source variants',()=>{for(const c of['revision','missingPolicy','badPolicy','sample','color','randomBorder','randomOpacity','pressureDivision','timer','erase','dual','child','material','foreign','source','algorithm','opacity','flow','flowCurve','opacityCurve','sizeCurve','dynamics','width','division','border']){const l=library137(),b=l.brushes[0].descriptor,g=b.grid!,h=b.behavior!;if(c==='revision')b.version=136;else if(c==='missingPolicy')delete g.sourcePolicy;else if(c==='badPolicy')Reflect.set(g,'sourcePolicy',['canonical-begin-v1']);else if(c==='sample')g.sampleInput=false;else if(c==='color')Reflect.set(g,'colorPerCell',1);else if(c==='randomBorder')Reflect.set(g,'randomBorder',1);else if(c==='randomOpacity')Reflect.set(g,'randomOpacity',1);else if(c==='pressureDivision')Reflect.set(g,'pressureDivision',1);else if(c==='timer')h.timing={version:1,rate:20,ignoreDistanceSpacing:false};else if(c==='erase')h.erase=true;else if(c==='dual')Reflect.set(h,'dual',{});else if(c==='child'){const child=structuredClone(b);delete b.grid;delete b.mixer;b.model='stamp';b.version=27;h.rendering!.accumulation='directOver';h.dual={brush:child,sampling:'independent',blendMode:'subtract'}}else if(c==='material')Reflect.set(b.tip,'material',{});else if(c==='foreign')Reflect.set(b,'particle',{});else if(c==='source')b.mixer!.source='projectionCanvas';else if(c==='algorithm')b.mixer!.algorithm='krita-mask';else if(c==='opacity')b.opacity=.5;else if(c==='flow')b.flow=.5;else if(c==='flowCurve')b.flowByPressure=[[0,0],[1,1]];else if(c==='opacityCurve')b.opacityByPressure=[[0,0],[1,1]];else if(c==='sizeCurve')b.sizeByPressure=[[0,0],[1,1]];else if(c==='dynamics')Reflect.set(h,'dynamics',{opacity:{}});else if(c==='width')g.width=1025;else if(c==='division')g.division=26;else g.border=[-1,0];expect(isBrushLibrary(l),c).toBe(false);expect(hasGridWash137Scope(b),c==='child'?'root no longer has Grid':c).toBe(false)}})
it('existing stroke identity only: no time/random/wire extension; empty and overlong IDs rejected',()=>{for(const strokeId of['begin','a'.repeat(200)])expect(hasGridBeginIdentity137({type:'stroke',strokeId})).toBe(true);for(const strokeId of[undefined,null,'','a'.repeat(201),137,[],{}])expect(hasGridBeginIdentity137({type:'stroke',strokeId})).toBe(false);expect(hasGridBeginIdentity137({type:'layer_clear',strokeId:'x'})).toBe(false);expect(hasGridBeginIdentity137(null)).toBe(false);expect(hasGridWash137Scope(grid137())).toBe(true)})
