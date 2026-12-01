export const KRITA_COLOR_TRANSFORM_GLSL = `
uniform vec3 u_colorSlope, u_colorOffset, u_colorPower;
uniform vec3 u_alphaTarget;
uniform float u_alphaTargetVisible;
uniform vec3 u_dodgeBurn;
uniform vec4 u_levelsPoints[8];
uniform vec4 u_levelsGamma[2];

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

vec3 dodgeBurnColor(vec3 rgb) {
  float exposure = u_dodgeBurn.x;
  float tone = u_dodgeBurn.y;
  bool burn = u_dodgeBurn.z == 1.;
  float factor = exposure * .333333;
  if (tone == 0.) return burn ? max(rgb - factor, 0.) / (1. - factor) : factor + rgb * (1. - factor);
  if (tone == 2.) return rgb * (1. + (burn ? -exposure : exposure) * .33333);
  float gamma = burn ? 1. + factor : 1. / (1. + exposure);
  return pow(rgb, vec3(gamma));
}

float levelValue(float value, vec4 points, float gamma) {
  if (value <= points.x) return points.z;
  if (value >= points.y) return points.w;
  float fraction = (value - points.x) / (points.y - points.x);
  return mix(points.z, points.w, gamma == 0. ? 0. : pow(fraction, 1. / gamma));
}

bool identityLevel(vec4 points, float gamma) {
  return all(equal(points, vec4(0.,1.,0.,1.))) && gamma == 1.;
}

vec3 roundColorByte(vec3 color) {
  return floor(clamp(color, 0., 1.) * 255. + .5) / 255.;
}

vec3 labToSrgb(vec3 lab) {
  float y = (lab.x + 16.) / 116.;
  vec3 f = vec3(y + lab.y / 500., y, y - lab.z / 200.);
  vec3 xyz = mix((108. / 841.) * (f - 4. / 29.), f * f * f, step(vec3(6. / 29.), f))
    * vec3(.96422,1.,.82521);
  vec3 rgb = mat3(3.1338561,-.9787684,.0719453, -1.6168667,1.9161415,-.2289914,
                  -.4906146,.0334540,1.4052427) * xyz;
  return mix(12.92 * rgb, 1.055 * pow(max(rgb, 0.), vec3(1. / 2.4)) - .055, step(vec3(.0031308), rgb));
}

vec3 levelHueSaturation(vec3 rgb, vec4 points, float gamma, bool hueChannel) {
  if (identityLevel(points, gamma)) return rgb;
  float v = max(max(rgb.r, rgb.g), rgb.b);
  float chroma = v - min(min(rgb.r, rgb.g), rgb.b);
  float saturation = v == 0. ? 0. : chroma / v;
  float hue = 0.;
  if (chroma > 0.) {
    if (v == rgb.r) hue = (rgb.g - rgb.b) / chroma;
    else if (v == rgb.g) hue = 2. + (rgb.b - rgb.r) / chroma;
    else hue = 4. + (rgb.r - rgb.g) / chroma;
    hue = fract(hue / 6.);
  }
  if (hueChannel) hue = levelValue(hue, points, gamma);
  else saturation = levelValue(saturation, points, gamma);
  return roundColorByte(v * mix(vec3(1.), hueRamp(360. * fract(hue)), saturation));
}

vec4 applyLevels(vec4 pixel, vec3 rgb, float alpha) {
  vec4 first = u_levelsGamma[0];
  vec4 last = u_levelsGamma[1];
  if (all(equal(first, vec4(1.))) && all(equal(last, vec4(1.)))
      && identityLevel(u_levelsPoints[0], first.x) && identityLevel(u_levelsPoints[1], first.y)
      && identityLevel(u_levelsPoints[2], first.z) && identityLevel(u_levelsPoints[3], first.w)
      && identityLevel(u_levelsPoints[4], last.x) && identityLevel(u_levelsPoints[5], last.y)
      && identityLevel(u_levelsPoints[6], last.z) && identityLevel(u_levelsPoints[7], last.w)) return pixel;
  rgb = roundColorByte(vec3(levelValue(rgb.r, u_levelsPoints[1], first.y),
                             levelValue(rgb.g, u_levelsPoints[2], first.z),
                             levelValue(rgb.b, u_levelsPoints[3], first.w)));
  alpha = floor(levelValue(alpha, u_levelsPoints[4], last.x) * 255. + .5) / 255.;
  vec4 allColors = u_levelsPoints[0];
  rgb = roundColorByte(vec3(levelValue(rgb.r, allColors, first.x),
                             levelValue(rgb.g, allColors, first.x),
                             levelValue(rgb.b, allColors, first.x)));
  rgb = levelHueSaturation(rgb, u_levelsPoints[5], last.y, true);
  rgb = levelHueSaturation(rgb, u_levelsPoints[6], last.z, false);
  if (!identityLevel(u_levelsPoints[7], last.w)) {
    vec3 lab = alphaFilterLab(rgb);
    lab.x = 100. * levelValue(lab.x / 100., u_levelsPoints[7], last.w);
    rgb = roundColorByte(labToSrgb(lab));
  }
  return vec4(rgb * alpha, alpha);
}

vec4 kritaColorTransform(vec4 pixel, float code, float threshold) {
  float alpha = floor(clamp(pixel.a, 0., 1.) * 255. + .5) / 255.;
  if (alpha == 0.) return code == 18. ? applyLevels(pixel, vec3(0.), 0.) : vec4(0.);
  vec3 rgb = floor(clamp(pixel.rgb / pixel.a, 0., 1.) * 255. + .5) / 255.;
  if (code == 18.) return applyLevels(pixel, rgb, alpha);
  if (code == 17.) {
    vec3 changed = floor(clamp(dodgeBurnColor(rgb), 0., 1.) * 255. + .5) / 255.;
    return vec4(changed * alpha, alpha);
  }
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
