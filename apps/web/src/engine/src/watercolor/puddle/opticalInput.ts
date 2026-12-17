/** Apply a premultiplied brush delta to the currently visible wash. */
export const OPTICAL_WASH_INPUT_GLSL = `
  vec4 applyOpticalWashInput(vec4 shown, vec4 before, vec4 after) {
    if(max(max(abs(after.r-before.r),abs(after.g-before.g)),max(abs(after.b-before.b),abs(after.a-before.a)))<0.001)return shown;
    // Inferred change in optical transmittance over white. Apply the new
    // brush to SHOWN material, not a replacement with the accumulated source.
    vec3 oldT=vec3(1.0-before.a)+before.rgb;
    vec3 newT=vec3(1.0-after.a)+after.rgb;
    vec3 shownT=vec3(1.0-shown.a)+shown.rgb;
    vec3 ratio=clamp(newT/max(oldT,vec3(1.0/255.0)),vec3(0.0),vec3(8.0));
    vec3 trans=clamp(shownT*ratio,vec3(0.0),vec3(1.0));
    // A fully opaque black channel has no invertible optical ratio; retain
    // its signed source delta rather than trapping it at zero forever.
    vec3 fallback=vec3(1.0)-step(vec3(1.0/255.0),oldT);
    fallback=max(fallback,step(oldT*8.0,newT));
    trans=mix(trans,clamp(shownT+newT-oldT,vec3(0.0),vec3(1.0)),fallback);
    float alpha;
    if(before.a<0.995)alpha=1.0-(1.0-shown.a)*(1.0-after.a)/max(1.0-before.a,1.0/255.0);
    else alpha=shown.a+after.a-before.a;
    alpha=clamp(max(alpha,1.0-min(min(trans.r,trans.g),trans.b)),0.0,1.0);
    return vec4(clamp(trans-vec3(1.0-alpha),vec3(0.0),vec3(alpha)),alpha);
  }
`
