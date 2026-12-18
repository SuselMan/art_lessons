import type { AccumulationBuffer } from '../../buffers/AccumulationBuffer'
import { createFullscreenQuad, createProgram } from '../../raster/utils'
import { createPuddleNoiseTexture } from './PortablePuddleNoise'

export const PROOF_MODELS = {
  M81: 'M81 · Две фракции',
  M80: 'M80 · Волокна',
  M79: 'M79 · Водоворот',
  M78: 'M78 · Тонкая плёнка',
  M77: 'M77 · Акварельный фронт',
  M76: 'M76 · Капилляры',
  M75: 'M75 · Отлив',
  M74: 'M74 · Прилив', M73: 'M73 · Живая кромка', M72: 'M72 · Живая заливка', M71: 'M71 · Поток', M70: 'M70 · Мини-стенд',
  M15: 'M15 · Контраст', master: 'Старая · master', front8: 'Front8 · Быстрый фронт',
  v16: 'V16 · Оседание', v17: 'V17 · Мелкая бумага', v18: 'V18 · Вихри',
}
export type ProofModel = keyof typeof PROOF_MODELS
export type ProofOptions = FlowParameters & { model: ProofModel; onTime?: (ms: number) => void }
export function flowSteps(model: ProofModel) {
  switch (model) {
    case 'M81': return [1, 4, 10, 17, 24, 26, 19, 11, 5, 2, 1, 1]
    case 'M80':
    case 'M79': return [2, 6, 11, 17, 26, 19, 13, 7, 4, 2, 1, 1]
    case 'M78': return [2, 5, 9, 14, 19, 13, 8, 5, 3, 2, 1]
    case 'M77': return [2, 5, 8, 6, 3, 1, 1]
    case 'M76': return [2, 5, 9, 10, 7, 4, 2, 1]
    case 'M75': return [1, 3, 6, 9, 10, 10, 8, 7, 5, 3, 2, 1]
    case 'M74': return [2, 5, 8, 10, 10, 10, 9, 8, 7, 5, 3, 2, 1]
    case 'v16': return [8, 4, 4, 4, 4, 4, 1, 1]
    case 'v17': return [2, 4, 8, 10, 10, 8, 6, 4, ...Array<number>(12).fill(1)]
    case 'v18': return [2, 4, 6, 8, 10, 10, 10, 8, 6, 4, 2, 1]
    case 'M72': return [1, 2, 4, 7, 10, 10, 9, 8, 6, 5, 3, 2, 1, 1]
    default: return [1, 2, 4, 7, 10, 9, 7, 5, 3, 2, 1]
  }
}

export const FLOW_DEFAULTS = {
  diffusion: .94, flow: .38, mobility: .97, absorption: .23, paper: .66, backruns: .32, rim: .28, wetThreshold: 0,
}
export type FlowParameters = typeof FLOW_DEFAULTS
export const M81_DEFAULTS: FlowParameters = {
  diffusion: 1, flow: 1, mobility: 1, absorption: .08, paper: .75, backruns: 1, rim: .82, wetThreshold: 0,
}
export const FLOW_FIELDS = (Object.keys(FLOW_DEFAULTS) as (keyof FlowParameters)[])
  .map(key => ({ key, min: 0, max: 1, scale: 100 }))

// Exchange absorption and pigment mass together. The same edge is visited
// from both ends, with opposite flux. Never jump over a dry texel.
const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D film, settled, paint, waterMap, grain, original, deposit;
uniform vec2 pixel, origin;
uniform float span, diagonal, scale, mode, diffusion, flow, mobility, paper, backruns, rim;
uniform float wetThreshold, tick, absorption;
float wet(vec2 p) {
  float w=texture2D(waterMap,p).a*4.;
  return wetThreshold==0. ? w : w*smoothstep(wetThreshold,wetThreshold+.12,w);
}
// Shared face stream-function difference. Reversing the face normal reverses the flux.
float curl(vec2 world,vec2 dir,float size){
  vec2 side=vec2(-dir.y,dir.x)*.35;
  return texture2D(grain,(world/size+side)/256.).r-texture2D(grain,(world/size-side)/256.).r;
}
float receiver(vec2 p){
  float h=texture2D(grain,(origin+p*scale/pixel)/1024.).r;
  return mix(1.,.12+.88*(1.-smoothstep(.25,.75,h)),paper);
}
// Film stores free water in alpha and the last absorbed fraction in red.
// The initial solvent texture remains the boundary for every transport step.
float depth(vec2 p){
  return tick<.5 ? min(1.,wet(p)*.75) : texture2D(film,p).a;
}
float relief(vec2 world){
  return .72*texture2D(grain,world/8192.).r+.28*texture2D(grain,world/2048.).r;
}
float stuck(vec2 p){
  if(kind==75.){
    vec4 bed=texture2D(film,p);
    float front=1.-smoothstep(.02,.23,abs(bed.a-.32));
    return min(.88,bed.r*(.65+1.6*front)+.48*(1.-smoothstep(.03,.25,bed.a)));
  }
  if(kind==74.){
    vec2 world=origin+p*scale/pixel;
    float valley=texture2D(grain,world/1536.).r;
    float hold=mix(.5,.7*valley+.3*receiver(p),paper);
    // A receding film exposes high fibres first. Pigment trapped here
    // stays out of all later exchanges, including the final fine passes.
    float slow=1.-smoothstep(.15,.95,wet(p));
    return min(.92,absorption*(.38+hold+.8*slow+.035*tick));
  }
  return absorption*(.2+.8*receiver(p))*(1.-.15*min(1.,wet(p)));
}
// M76 stores total pigment in paint, with an immobile subset in settled.
// Film channels are paper moisture, capture, release and surface water.
float priorWet(vec2 p){
  vec4 ink=texture2D(deposit,p);
  return clamp(ink.g/max(.001,ink.a),0.,1.);
}
vec4 pool(vec2 p){
  if(kind>=78. && tick<.5){
    float water=wet(p);
    if(kind>=79.){
      // A wet pixel first fills the paper. Excess feeds the moving surface.
      float capacity=.60+paper*.18*(relief(origin+p*scale/pixel)-.5);
      if(kind==81.) capacity-=.16*priorWet(p);
      float filled=min(water,capacity);
      return vec4(filled,0.,0.,min(.95,.28*filled+max(0.,water-capacity)));
    }
    return vec4(0.,0.,0.,water/(.48+water));
  }
  if(tick<.5) return vec4(0.,0.,0.,min(.85,.72*wet(p)));
  return texture2D(film,p);
}
vec4 exchangePaint(vec2 dir, vec4 a, float w) {
  vec2 stepUV=dir*pixel;
  vec2 q=uv+stepUV*span;
  if(any(lessThan(q,vec2(0.))) || any(greaterThan(q,vec2(1.)))) return vec4(0.);
  float v=wet(q), bridge=min(w,v);
  for(int i=1;i<(kind>=79. ? 27 : (kind==78. ? 20 : 10));i++){
    if(float(i)>=span) break;
    if(kind==81. && bridge<.001) return vec4(0.);
    bridge=min(bridge,wet(uv+stepUV*float(i)));
  }
  vec4 b=texture2D(paint,q);
  vec2 world=origin+(gl_FragCoord.xy+dir*span*.5)*scale;
  if(kind==76. || kind==77. || kind>=78.){
    vec4 left=pool(uv), right=pool(q);
    float h=left.a, j=right.a;
    float gate=smoothstep(.001,.34,bridge);
    // Flow from a deep film towards exposed pores. Use one shared
    // face for both directions, including at a change of brush colour.
    float pores=texture2D(grain,world/6144.).r;
    float channel=mix(1.,.12+.88*smoothstep(.25,.68,pores),paper);
    if(kind>=78.){
      // Thin-film approximation. Conductance scales with depth cubed.
      // Shared signed discharge, with an upwind concentration for pigment.
      float layer=min(h,j);
      float depthRatio=clamp(layer/.62,0.,1.);
      float conduct=gate*channel*depthRatio*depthRatio*depthRatio;
      float head=j-h+.24*(right.r-left.r);
      float current=backruns*paper*curl(world,dir,32.);
      float speed=.14*flow*conduct*clamp(4.*head+1.6*current,-1.,1.);
      float discharge=max(speed,0.)*j+min(speed,0.)*h;
      if(mode>5.5) return vec4(discharge);
      vec4 cL=max(vec4(0.),a-texture2D(settled,uv))/max(.001,h);
      vec4 cR=max(vec4(0.),b-texture2D(settled,q))/max(.001,j);
      // Cap the sum of outgoing fractions on four faces below one.
      if(kind>=79.){
        // Capillary transfer persists below saturation. Broad jumps require
        // a continuous surface film, including the intervening wet samples.
        float reach=smoothstep(.04,.55,layer)*smoothstep(.2,.8,bridge);
        gate*=mix(.12+.26*channel,1.,reach);
      }
      float dispersion=min(.245-abs(speed),diffusion*gate*(.55+1.1*channel));
      if(kind==81.){
        // Paired faces share a warped fibre, including across tile edges.
        float ridge=abs(texture2D(grain,(world+14.*vec2(abs(current),pores))/3584.).r-.5);
        float wick=1.-smoothstep(.015,.13,ridge);
        dispersion*=mix(1.,.52+.48*wick,paper*backruns*smoothstep(3.,16.,span));
      }
      return discharge*(discharge>0.?cR:cL)+dispersion*layer*(cR-cL);
    }
    float thin=a.a/max(.18,h)-b.a/max(.18,j);
    float pressure=j-h+.42*(right.r-left.r)+backruns*.26*clamp(thin,-1.,1.);
    float drift=flow*.17*clamp(4.*pressure+paper*3.6*curl(world,dir,24.),-1.,1.);
    float velocity=gate*channel*drift;
    float enter=max(velocity,0.)*smoothstep(.0,.11,j);
    float leave=max(-velocity,0.)*smoothstep(.0,.11,h);
    if(mode>5.5) return vec4(enter*j-leave*h);
    vec4 ma=max(vec4(0.),a-texture2D(settled,uv));
    vec4 mb=max(vec4(0.),b-texture2D(settled,q));
    // Diffuse concentrations only through shared water. The outgoing
    // fraction per neighbour stays below .24 even at maximum drift.
    // M77: connected pores conduct freely, narrow throats hold sharp fronts.
    float spread=kind==77. ? mix(1.,.07+1.85*smoothstep(.24,.68,pores),paper) : .66+.48*channel;
    float rate=min(.24-abs(velocity),diffusion*spread);
    if(kind==77. && tick>=4.){
      // A converging film deposits a narrow bank. Drift down the gradient
      // of film depth towards the drying line, using paired donor fluxes.
      float bankL=1.-smoothstep(.0,.16,abs(h-.29));
      float bankR=1.-smoothstep(.0,.16,abs(j-.29));
      float bank=.18*rim*gate*(bankL-bankR);
      float take=min(max(0.,bank),.24-enter);
      float give=min(max(0.,-bank),.24-leave);
      enter+=take;
      leave+=give;
      rate=min(rate,.24-max(enter,leave));
    }
    float mixWater=rate*gate*min(h,j);
    return enter*mb-leave*ma+mixWater*(mb/max(.06,j)-ma/max(.06,h));
  }
  if(kind==75.){
    float h=depth(uv), j=depth(q);
    vec2 delta=dir*span*scale*.5;
    float slope=paper*(relief(world+delta)-relief(world-delta));
    // Both passes use the same old film. Each face can drain
    // at most 13% of its donor. Reduce diffusion on fast faces.
    float head=(j-h)+.65*slope+backruns*.32*(a.a-b.a)+.68*curl(world,dir,30.);
    float gate=smoothstep(.0,.48,bridge);
    float flux=gate*flow*.13*clamp(head*3.,-1.,1.);
    float incoming=max(flux,0.)*smoothstep(.0,.13,j);
    float outgoing=max(-flux,0.)*smoothstep(.0,.13,h);
    if(mode>5.5) return vec4(incoming*j-outgoing*h);
    float spread=diffusion*gate*(1.-3.*abs(flux))*smoothstep(.0,.26,min(h,j));
    return spread*(b-a)+incoming*b-outgoing*a;
  }
  float fiber=texture2D(grain,world/4096.).r;
  float k=smoothstep(0.,.86,bridge)*mix(1.,.12+1.15*fiber,paper);
  float pressure=flow*(v-w)+backruns*(a.a-b.a)*min(w,v);
  if(kind==74.){
    // Symmetric permeability, antisymmetric drift. Outflow per face <= .24.
    // The dilute side pushes a bloom into dense pigment. As the film thins,
    // small-scale paper relief pins the front in irregular arcs.
    float pores=mix(1.,.32+.68*smoothstep(.15,.78,fiber),paper);
    float conductance=smoothstep(.0,.68,bridge)*pores;
    float thin=a.a/max(.15,w)-b.a/max(.15,v);
    float head=flow*.65*(min(v,1.)-min(w,1.))+backruns*clamp(thin,-1.,1.);
    float eddy=curl(world,dir,38.)+.42*curl(world,dir,11.);
    float velocity=clamp(head+flow*eddy*3.4,-1.,1.);
    float transfer=.13*velocity;
    float mixRate=diffusion*(1.-.44*abs(velocity));
    return conductance*(mixRate*(b-a)+max(transfer,0.)*b-max(-transfer,0.)*a);
  }
  if(kind==16.){
    // Full-resolution finite-volume adaptation, with separate immobile mass.
    float rate=.25*diffusion*smoothstep(0.,.6,bridge);
    return rate*(b*receiver(uv)-a*receiver(q));
  }
  if(kind==17. || kind==18. || kind==72.){
    float swirl=curl(world,dir,kind==18.?32.:56.);
    if(kind==72.) swirl+=.5*curl(world,dir,12.);
    if(kind==17. && span==1.) k*=mix(1.,receiver(uv)*receiver(q),paper);
    pressure+=flow*swirl*4.;
  }
  float drift=.047*clamp(pressure,-1.,1.);
  return k*(diffusion*(b-a)+max(drift,0.)*b-max(-drift,0.)*a);
}
// Backtrace the mobile fraction through the wet film. Use document-space
// stream functions, so changing the proof bounds cannot move a vortex.
vec2 stream(vec2 x,float size){
  return vec2(curl(x,vec2(1.,0.),size),curl(x,vec2(0.,1.),size));
}
vec4 suspended(vec2 p,vec4 fallback){
  if(wet(p)<.001) return fallback;
  return max(vec4(0.),texture2D(paint,p)-texture2D(settled,p));
}
// A damp bed wicks a dilute fraction from a neighbouring reservoir.
// Integrate the supply along a wet path instead of stamping its endpoint.
float loadAt(vec2 p){
  return dot(texture2D(paint,p),vec4(.35,.35,.35,.65));
}
vec4 wickFront(vec4 a,float w){
  float damp=smoothstep(.15,.43,w)*(1.-smoothstep(.59,1.,w));
  if(damp<.001 || flow==0.) return a;
  vec2 x=origin+gl_FragCoord.xy*scale;
  vec2 h=pixel*(tick==8.?9.:12.)/scale;
  vec2 dx=vec2(h.x,0.),dy=vec2(0.,h.y);
  vec2 u=.7071*(dx+dy),v=.7071*(dx-dy);
  vec2 grad=vec2(loadAt(uv+dx)-loadAt(uv-dx),loadAt(uv+dy)-loadAt(uv-dy));
  float du=loadAt(uv+u)-loadAt(uv-u),dv=loadAt(uv+v)-loadAt(uv-v);
  grad+=.7071*vec2(du+dv,du-dv);
  float contrast=length(grad);
  if(contrast<.002) return a;
  vec2 n=grad/contrast, tangent=vec2(-n.y,n.x);
  vec2 root=uv+h*n;
  float supply=min(loadAt(root+h*.45*tangent),loadAt(root-h*.45*tangent));
  float broad=smoothstep(.025,.25,min(supply,loadAt(root+h*.52*n)));
  vec2 fibre=x+6.*stream(x,13.);
  // Correlate neighbouring paths along the gradient, with smaller tributaries.
  float trunk=texture2D(grain,(fibre+5.*n)/2048.).r;
  float twig=texture2D(grain,(fibre+2.*n)/780.).r;
  float channel=smoothstep(.30,.73,.64*trunk+.36*twig);
  float drive=paper*backruns;
  float reach=mix(.47,.13+1.12*channel,drive)*mix(.32,1.,broad);
  vec2 dir=n+tangent*drive*dot(stream(x,10.),tangent);
  vec2 stepUV=pixel*normalize(dir)*min(.94,reach/scale);
  vec4 freeMass=max(vec4(0.),a-texture2D(settled,uv));
  vec4 delta=vec4(0.);
  vec2 q=uv;
  for(int i=0;i<12;i++){
    q+=stepUV;
    if(any(lessThan(q,vec2(0.))) || any(greaterThan(q,vec2(1.))) || wet(q)<.001) break;
    delta+=max(vec4(0.),texture2D(paint,q)-texture2D(settled,q))-freeMass;
  }
  float rate=damp*flow*smoothstep(.002,.12,contrast)*mix(.18,1.,broad);
  return a+delta*(rate/12.);
}
vec4 advectFront(vec4 a){
  vec4 fixedMass=min(a,texture2D(settled,uv));
  vec4 freeMass=a-fixedMass;
  vec2 x=origin+gl_FragCoord.xy*scale;
  vec2 d=pixel*max(1.,floor(4./scale));
  vec2 slope=vec2(pool(uv+vec2(d.x,0.)).a-pool(uv-vec2(d.x,0.)).a,
                  pool(uv+vec2(0.,d.y)).a-pool(uv-vec2(0.,d.y)).a);
  float strength=flow*smoothstep(.025,.25,pool(uv).a);
  vec2 drift=paper*stream(x,38.)+backruns*slope;
  vec2 mid=x+drift*13.*strength;
  // Fast channels bend around slower, almost pinned paper fibres.
  float pore=smoothstep(.23,.69,relief(mid));
  vec2 path=strength*(drift*35.+paper*backruns*24.*stream(mid,11.))/scale;
  path*=mix(1.,.28+1.65*pore,paper);
  if(kind>=79.){
    // Trace curved streamlines in paper coordinates. Interpolate the
    // suspension only, so the deposited pigment keeps its original detail.
    float drive=flow*backruns*smoothstep(.025,.43,pool(uv).a);
    vec2 v=stream(x,29.);
    vec2 bend=x+drive*26.*v;
    path=drive*(62.*stream(bend,29.)+20.*stream(bend,12.))/scale;
  }
  if(kind>=80.){
    // On damp paper a shallow film feeds narrow channels from the wetter
    // deposit. Backtrace toward the reservoir, in document coordinates.
    float w=wet(uv);
    float damp=smoothstep(.03,.22,w)*(1.-smoothstep(.42,.85,w));
    vec2 h=pixel*max(1.,floor(14./scale));
    vec2 dx=vec2(h.x,0.), dy=vec2(0.,h.y);
    vec2 head=vec2(wet(uv+dx)-wet(uv-dx),wet(uv+dy)-wet(uv-dy));
    vec2 fibre=x+10.*stream(x,24.);
    float channel=abs(texture2D(grain,fibre/2560.).r-.5);
    float wick=1.-smoothstep(.012,.085,channel);
    path*=inversesqrt(1.+dot(path,path)/400.);
    path+=damp*flow*backruns*paper*(1.+22.*wick)*head/(scale*max(.35,length(head)));
  }
  // Limit each substep to one cell. Stop before a dry barrier.
  vec2 stepUV=pixel*path/max(16.,length(path));
  vec2 p=uv;
  for(int i=0;i<16;i++){
    vec2 q=p+stepUV;
    if(any(lessThan(q,vec2(0.))) || any(greaterThan(q,vec2(1.))) || wet(q)<.001) break;
    p=q;
  }
  // Manual bilinear sampling also works on nearest-only float buffers.
  vec2 cell=p/pixel-.5, f=fract(cell), lo=(floor(cell)+.5)*pixel;
  vec4 loRow=mix(suspended(lo,freeMass),suspended(lo+vec2(pixel.x,0.),freeMass),f.x);
  vec4 hiRow=mix(suspended(lo+vec2(0.,pixel.y),freeMass),suspended(lo+pixel,freeMass),f.x);
  vec4 traced=mix(loRow,hiRow,f.y);
  // Limit rarefaction at a stagnation line. A moving film leaves some
  // suspension behind, particularly when the incoming film is thin.
  float retained=.78*smoothstep(.0,.28,freeMass.a-traced.a);
  return fixedMass+mix(traced,freeMass,retained);
}
// Symmetric five-tap reconstruction keeps long-stride samples from
// leaving a lattice. Only the mobile pigment crosses a wet face.
vec4 filterFace(vec2 d,vec4 freeMass,float w){
  float bridge=min(w,wet(uv+d));
  float low=kind==81.?.59:.001, high=kind==81.?1.:.42;
  vec4 delta=.25*smoothstep(low,high,bridge)*(suspended(uv+d,freeMass)-freeMass);
  bridge=min(bridge,wet(uv+2.*d));
  return delta+.0625*smoothstep(low,high,bridge)*(suspended(uv+2.*d,freeMass)-freeMass);
}
void main(){
  vec4 a=texture2D(paint,uv);
  float w=wet(uv);
  if((kind==76. || kind==77. || kind>=78.) && mode>5.5){
    if(w<.001){gl_FragColor=vec4(0.);return;}
    vec2 d=vec2(1.,diagonal), e=vec2(-diagonal,1.);
    vec4 old=pool(uv);
    float net=exchangePaint(d,a,w).a+exchangePaint(-d,a,w).a
             +exchangePaint(e,a,w).a+exchangePaint(-e,a,w).a;
    float level=max(0.,old.a+net);
    float fibre=mix(.5,smoothstep(.26,.74,relief(origin+gl_FragCoord.xy*scale)),paper);
    float soak=min(level,absorption*(.15+.65*fibre)*(1.-old.r));
    float remaining=max(0.,level-soak-.026);
    if(kind>=80.) remaining=max(remaining,.12*min(w,.6));
    float front=1.-smoothstep(.02,.14,abs(remaining-.18));
    float trap=soak*(.32+fibre)+rim*front*(.32+.6*fibre);
    if(kind==77.){
      // Capture carried pigment at decelerating, draining faces.
      float bank=smoothstep(.008,.085,net)*(1.-smoothstep(.20,.62,remaining));
      trap=soak*.38+rim*(.78*bank+.16*front);
    }
    if(kind>=78.){
      // Early binding holds the core. The remainder moves until the film drains.
      float capture=absorption*(tick<1.5 ? 1.65 : .16)*(.55+.9*fibre);
      float bank=smoothstep(.005,.09,net)*(1.-smoothstep(.15,.55,remaining));
      if(kind>=79.) capture*=.55;
      trap=capture+rim*(.48*bank+.12*front);
    }
    float lift=backruns*smoothstep(.005,.10,net)*smoothstep(.04,.32,remaining);
    if(kind>=78.) lift*=.22;
    if(kind==81.){
      // Split once after short-range mixing. Pigment on pre-wetted
      // fibres stays suspended longer. No frame or wall time enters here.
      float bound=.43+.55*absorption-.27*priorWet(uv)+.32*(fibre-.5);
      bound*=1.-.6*smoothstep(.55,1.,w);
      trap=tick<.5 ? 0. : tick<1.5 ? clamp(bound,.06,.88)
          : .12*soak+rim*front*.045;
      lift=0.;
    }
    gl_FragColor=vec4(old.r+soak,min(.96,trap),lift,remaining);
    return;
  }
  if((kind==76. || kind==77. || kind>=78.) && mode==4.){
    vec4 bed=texture2D(film,uv);
    vec4 fixedMass=min(a,texture2D(settled,uv));
    gl_FragColor=fixedMass*(1.-bed.b)+(a-fixedMass)*bed.g;
    return;
  }
  if(kind==75. && mode>5.5){
    if(w<.001){gl_FragColor=vec4(0.);return;}
    vec2 d=vec2(1.,diagonal), e=vec2(-diagonal,1.);
    float level=depth(uv)+exchangePaint(d,a,w).a+exchangePaint(-d,a,w).a
                        +exchangePaint(e,a,w).a+exchangePaint(-e,a,w).a;
    float pore=mix(.5,relief(origin+gl_FragCoord.xy*scale),paper);
    float soak=absorption*(.12+.55*pore);
    gl_FragColor=vec4(soak*2.,0.,0.,max(0.,level-soak));
    return;
  }
  if(mode>4.5){ gl_FragColor=a*(1.-stuck(uv)); return; }
  if(mode>3.5){
    gl_FragColor=texture2D(settled,uv)+a*stuck(uv);
    return;
  }
  if(mode<.5){
    if(w<.001){gl_FragColor=a; return;}
    vec2 d=vec2(1.,diagonal), e=vec2(-diagonal,1.);
    if(kind==81. && tick>=8. && tick<=10.){
      gl_FragColor=wickFront(a,w);
      // A saturated film still exchanges mobile paint where wicking fades out.
      // Both sides use the least wet point along the same face.
      if(tick<10. && w>.59){
        vec2 axis=tick==8. ? vec2(pixel.x,0.) : vec2(0.,pixel.y);
        vec4 freeMass=max(vec4(0.),a-texture2D(settled,uv));
        gl_FragColor+=filterFace(axis,freeMass,w)+filterFace(-axis,freeMass,w);
      }
      return;
    }
    if(kind>=80. && (tick==8. || tick==9.)){
      vec2 axis=tick==8. ? vec2(pixel.x,0.) : vec2(0.,pixel.y);
      vec4 freeMass=max(vec4(0.),a-texture2D(settled,uv));
      gl_FragColor=a+filterFace(axis,freeMass,w)+filterFace(-axis,freeMass,w);
      return;
    }
    if(kind>=79. && tick==${flowSteps('M79').length - 2}.0){gl_FragColor=advectFront(a);return;}
    if(kind==77. && tick==${flowSteps('M77').length - 1}.0){gl_FragColor=advectFront(a);return;}
    vec4 moved=a+exchangePaint(d,a,w)+exchangePaint(-d,a,w)
                  +exchangePaint(e,a,w)+exchangePaint(-e,a,w);
    if(kind==18.){
      float d=texture2D(grain,(floor(origin+gl_FragCoord.xy)+vec2(tick*19.,tick*3.)+.5)/256.).r;
      moved=floor(max(moved,0.)*255.+min(d,.999))/255.;
    }
    gl_FragColor=moved;
    return;
  }
  vec4 base=texture2D(original,uv);
  vec2 r=pixel*max(1.,floor(3./scale));
  float edge=min(min(wet(uv+r.xy),wet(uv-r.xy)),min(wet(uv+vec2(r.x,-r.y)),wet(uv+vec2(-r.x,r.y))));
  float mobile=mobility*smoothstep(0.,.15,w);
  if(kind==16. || kind==74. || kind==75.) a+=texture2D(settled,uv);
  vec4 result=mix(base,a*(1.+rim*.32*(1.-smoothstep(0.,.35,edge))),mobile);
  if(kind==76. || kind==77.) result=mix(base,a,mobile);
  if(kind==74. || kind==75. || kind==76. || kind==77.){
    // Compress only the dense overlap. Preserve the hue and untouched paper.
    float excess=max(0.,dot(result.rgb,vec3(1.))-.62);
    result.rgb/=1.+.42*mobile*excess;
  }
  if(kind==72.){
    // Compress dense, overlapping optical loads while keeping the channel ratios.
    float load=max(0.,dot(result.rgb,vec3(1.))-.58);
    result.rgb/=1.+mobile*.46*load;
  }
  if(kind==78.) result=mix(base,a,mobility);
  if(kind>=79.){
    // Reconstruct within wet interiors only. Do not soften the dry outline.
    vec2 dx=vec2(pixel.x,0.), dy=vec2(0.,pixel.y);
    float interior=min(min(wet(uv+dx),wet(uv-dx)),min(wet(uv+dy),wet(uv-dy)));
    vec4 nearPaint=.25*(texture2D(paint,uv+dx)+texture2D(paint,uv-dx)
                       +texture2D(paint,uv+dy)+texture2D(paint,uv-dy));
    result=mix(base,mix(a,nearPaint,.55*smoothstep(.01,.3,interior)),mobile);
  }
  if(kind==81.){
    // Optical coverage at two paper scales. Leave mass and the wet mask intact.
    vec2 x=origin+gl_FragCoord.xy*scale;
    float cloud=relief(x+12.*stream(x,26.))-.5;
    float fine=texture2D(grain,x/900.).r-.5;
    float glaze=clamp(.82+paper*(.94*cloud+.31*fine),.43,1.32);
    // A pinned contact line concentrates colour on the wet side only.
    // Require a wet reservoir behind the edge so fine lines stay clean.
    // Use water coverage, never the colour gradient between two washes.
    vec2 h=pixel*max(1.,floor(3./scale+.5));
    vec4 banks=vec4(wet(uv+vec2(h.x,0.)),wet(uv-vec2(h.x,0.)),
                    wet(uv+vec2(0.,h.y)),wet(uv-vec2(0.,h.y)));
    vec4 cover=smoothstep(vec4(.005),vec4(.35),banks);
    float support=max(abs(cover.x-cover.y),abs(cover.z-cover.w));
    vec2 u=vec2(pixel.x,0.), v=vec2(0.,pixel.y);
    float nearest=min(min(wet(uv+u),wet(uv-u)),min(wet(uv+v),wet(uv-v)));
    float inner=1.-smoothstep(.005,.42,nearest);
    float outer=1.-smoothstep(.005,.32,min(edge,min(min(banks.x,banks.y),min(banks.z,banks.w))));
    float pin=mix(.55,smoothstep(-.16,.19,cloud+.32*fine),paper);
    // Dilute washes need a stronger relative increase in optical density.
    float dilute=1.-smoothstep(.05,.4,max(result.r,max(result.g,result.b)));
    float concentration=rim*support*pin*(1.55*inner+.9*outer)*smoothstep(.03,.38,w)*(1.+.8*dilute);
    result.rgb*=mix(1.,glaze*(1.+concentration),mobile);
  }
  if(mode<1.5) gl_FragColor=result;
  else if(mode<2.5) gl_FragColor=mix(texture2D(deposit,uv),vec4(result.a*min(1.,w*4.),0.,result.aa),step(.001,mobile));
  else gl_FragColor=vec4(16.*length(result-base),.18*min(1.,w),0.,1.);
}`

function createFlowResources(gl: WebGLRenderingContext, kind: number) {
  const program = createProgram(gl, 'attribute vec2 pos;varying vec2 uv;void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}', '#define kind ' + kind + '.0\n' + fragment)
  const grain = createPuddleNoiseTexture(gl)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const quad = createFullscreenQuad(gl)
  const pos = gl.getAttribLocation(program, 'pos')
  const locations = new Map<string, WebGLUniformLocation | null>()
  function loc(name: string) {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name))
    return locations.get(name) ?? null
  }
  return {
    program, grain, quad, pos, loc,
    destroy() {
      gl.deleteTexture(grain)
      gl.deleteBuffer(quad)
      gl.deleteProgram(program)
    },
  }
}

/** One slot per settle plan. Never retain stroke buffers or experimental model variants. */
export class CanvasFlowCache {
  private resources?: ReturnType<typeof createFlowResources>

  get(gl: WebGLRenderingContext) {
    return this.resources ??= createFlowResources(gl, 81)
  }

  destroy() {
    this.resources?.destroy()
    this.forget()
  }

  forget() {
    this.resources = undefined
  }
}

export function createProofFlow(gl: WebGLRenderingContext, params: FlowParameters & { model?: ProofModel }, scale: number,
  origin: [number, number], original: AccumulationBuffer, deposit: AccumulationBuffer, waterMap: AccumulationBuffer,
  clip?: [number, number, number, number], cache?: CanvasFlowCache) {
  // Compile only the selected transport law. Mobile GPUs otherwise evaluate
  // both sides of the nested texture-dependent branches on every face.
  const kind = Number(params.model?.replace(/^[Mv]/, '')) || 71
  const shared = kind === 81 ? cache : undefined
  const resources = shared ? shared.get(gl) : createFlowResources(gl, kind)
  const { program, grain, quad, pos, loc } = resources
  return {
    draw(out: AccumulationBuffer, src: AccumulationBuffer, mode: number, span = 1, iteration = 0, fixed?: AccumulationBuffer, film?: AccumulationBuffer) {
      out.beginReplaceDraw()
      if (clip) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...clip) }
      else gl.disable(gl.SCISSOR_TEST)
      gl.useProgram(program)
      gl.bindBuffer(gl.ARRAY_BUFFER, quad)
      gl.enableVertexAttribArray(pos)
      gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
      Object.entries({ settled: fixed?.texture ?? original.texture, paint: src.texture, original: original.texture, deposit: deposit.texture, waterMap: waterMap.texture, grain, film: film?.texture ?? waterMap.texture })
        .forEach(([name, texture], i) => {
          gl.activeTexture(gl.TEXTURE0 + i)
          gl.bindTexture(gl.TEXTURE_2D, texture)
          gl.uniform1i(loc(name), i)
        })
      gl.uniform2f(loc('origin'), ...origin)
      gl.uniform2f(loc('pixel'), 1 / out.width, 1 / out.height)
      const decay = Math.exp(-params.absorption * iteration * .18)
      // Maximum outgoing fraction per edge is 1.27 * (.149 + .047) < .25.
      const uniforms = { tick: iteration, mode, scale, mobility: params.mobility,
        absorption: params.absorption, paper: params.paper, rim: params.rim, wetThreshold: params.wetThreshold, span: Math.max(1, Math.round(span / scale)),
        diagonal: kind === 16 ? 0 : iteration % 2, diffusion: kind === 16 ? params.diffusion : .149 * params.diffusion * decay,
        flow: params.flow * decay, backruns: params.backruns * decay }
      for (const [name, value] of Object.entries(uniforms)) gl.uniform1f(loc(name), value)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
      if (clip) gl.disable(gl.SCISSOR_TEST)
      out.endDraw()
      gl.activeTexture(gl.TEXTURE0)
    },
    destroy() {
      if (!shared) resources.destroy()
    },
  }
}
