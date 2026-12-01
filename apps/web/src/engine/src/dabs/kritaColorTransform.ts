export const KRITA_COLOR_TRANSFORM_GLSL = `
uniform vec3 u_colorSlope, u_colorOffset, u_colorPower;
uniform vec3 u_alphaTarget;
uniform float u_alphaTargetVisible;

vec3 alphaFilterLab(vec3 srgb) {
  vec3 linear = mix(srgb / 12.92, pow((srgb + .055) / 1.055, vec3(2.4)), step(vec3(.04045), srgb));
  vec3 xyz = mat3(.4360747,.2225045,.0139322, .3850649,.7168786,.0971045,
                  .1430804,.0606169,.7141733) * linear / vec3(.96422,1.,.82521);
  vec3 f = mix((841. / 108.) * xyz + 4. / 29., pow(xyz, vec3(1. / 3.)), step(vec3(.00885645), xyz));
  return vec3(116. * f.y - 16., 500. * (f.x - f.y), 200. * (f.y - f.z));
}

float cdlChannel(float value, float slope, float offset, float powerValue) {
  if (powerValue == 0.) return 1.;
  return pow(value * slope + offset, powerValue);
}

vec4 kritaColorTransform(vec4 pixel, float code, float threshold) {
  float alpha = floor(clamp(pixel.a, 0., 1.) * 255. + .5) / 255.;
  if (alpha == 0.) return vec4(0.);
  vec3 rgb = floor(clamp(pixel.rgb / pixel.a, 0., 1.) * 255. + .5) / 255.;
  if (code == 15.) {
    vec3 changed = vec3(cdlChannel(rgb.r, u_colorSlope.r, u_colorOffset.r, u_colorPower.r),
                        cdlChannel(rgb.g, u_colorSlope.g, u_colorOffset.g, u_colorPower.g),
                        cdlChannel(rgb.b, u_colorSlope.b, u_colorOffset.b, u_colorPower.b));
    return vec4(floor(clamp(changed, 0., 1.) * 255. + .5) / 255. * alpha, alpha);
  }
  // Krita computes a CIE76 distance in Lab, truncated to a byte.
  float diff = u_alphaTargetVisible == 0. ? 255. :
    min(255., floor(length(alphaFilterLab(rgb) - alphaFilterLab(u_alphaTarget))));
  if (diff >= threshold) return pixel;
  if (diff == 0.) return vec4(0.);
  float opacity = diff / threshold;
  vec3 changed = clamp((rgb - u_alphaTarget) / opacity + u_alphaTarget, 0., 1.);
  alpha = floor(min(alpha, opacity) * 255. + .5) / 255.;
  return vec4(floor(changed * 255. + .00001) / 255. * alpha, alpha);
}`
