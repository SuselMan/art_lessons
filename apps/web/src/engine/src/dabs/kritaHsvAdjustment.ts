export const KRITA_HSV_ADJUSTMENT_GLSL = `
uniform vec3 u_hsvAdjust; // Saved hue, normalized saturation, normalized value.
uniform vec3 u_hsvMode;   // Model, Colorize, Compatibility Mode.
const vec3 profileLuma = vec3(.2126, .7152, .0722);
const vec3 modernLuma = vec3(.299, .587, .114);

vec3 hueRamp(float hue) {
  return clamp(abs(mod(hue / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.);
}

float changeLight(float value, float delta) {
  return mix(value, delta > 0. ? 1. : 0., abs(delta));
}

vec3 legacyHsv(vec3 rgb, float hue, float hi, float lo, float chroma, float model, vec2 adjustment) {
  float ds = adjustment.x, dv = adjustment.y;
  vec3 ramp = hueRamp(hue);
  float saturation, light, nextChroma;
  if (model == 0.) {
    saturation = (hi > 1e-6 ? chroma / hi : 0.) + ds;
    light = hi + dv;
    return saturation < 1e-6 ? vec3(light) : vec3(light) + (ramp - 1.) * (saturation * light);
  }
  if (model == 1.) {
    light = (hi + lo) * .5;
    saturation = chroma > 0. ? chroma / (1. - abs(2. * light - 1.)) : 0.;
    light = changeLight(light, dv);
    nextChroma = saturation * (1. + ds) * (1. - abs(2. * light - 1.));
    return vec3(light) + (ramp - .5) * nextChroma;
  }
  if (model == 2.) {
    light = dot(rgb, vec3(1./3.));
    nextChroma = chroma > 0. ? (1. - lo / light) * (1. + ds) : 0.;
    return vec3(max(0., light + dv)) + (ramp - dot(ramp, vec3(1./3.))) * nextChroma;
  }
  return vec3(dot(rgb, profileLuma) + dv) + (ramp - dot(ramp, profileLuma)) * (chroma * (1. + ds));
}

vec3 modernHsv(vec3 rgb, float hue, float hi, float lo, float chroma, float model, vec2 adjustment) {
  float value = model == 0. ? hi : model == 1. ? (hi + lo) * .5
    : dot(rgb, model == 2. ? vec3(1./3.) : modernLuma);
  bool hasChroma = value > 1e-9 && (model == 0. || value < 1. - 1e-9);
  float ds = adjustment.x, dv = adjustment.y;
  if (!hasChroma) return vec3(changeLight(value, dv));
  chroma = ds > 0. ? min(1., chroma * (1. + ds + 2. * ds * ds)) : chroma * (1. + ds);
  value = clamp(changeLight(value, dv), 0., 1.);
  chroma *= 1. - abs(dv);
  if (model == 0.) chroma = min(value, chroma);
  if (model == 1.) chroma = min(2. * min(value, 1. - value), chroma);
  if (model == 2.) chroma = min(min(3. * value, 1.5 * (1. - value)), chroma);
  if (value <= 1e-9) return vec3(0.);
  vec3 ramp = hueRamp(hue);
  float reference = model == 0. ? 1. : model == 1. ? .5
    : dot(ramp, model == 2. ? vec3(1./3.) : modernLuma);
  return vec3(value) + (ramp - reference) * chroma;
}

vec4 filterHsvAdjustment(vec4 original) {
  if (original.a <= 0.) return original;
  vec3 rgb = clamp(original.rgb / original.a, 0., 1.);
  float model = u_hsvMode.x;
  vec3 adjusted;
  if (u_hsvMode.y > .5) {
    float hue = u_hsvAdjust.x * (model == 4. ? 3.6 : 1.);
    float light = changeLight(dot(rgb, profileLuma), u_hsvAdjust.z);
    float chroma = u_hsvAdjust.y * (1. - abs(2. * light - 1.));
    adjusted = vec3(light) + (hueRamp(hue) - .5) * chroma;
  } else if (model == 4.) {
    float y = dot(rgb, profileLuma);
    float blue = (rgb.b - y + 1. - profileLuma.b) * (1. + u_hsvAdjust.x/100.) - (1. - profileLuma.b);
    float red = (rgb.r - y + 1. - profileLuma.r) * (1. + u_hsvAdjust.y) - (1. - profileLuma.r);
    adjusted = vec3(y + u_hsvAdjust.z) + vec3(red, -dot(vec2(red, blue), profileLuma.rb) / profileLuma.g, blue);
  } else {
    float hi = max(max(rgb.r, rgb.g), rgb.b), lo = min(min(rgb.r, rgb.g), rgb.b), chroma = hi - lo;
    bool legacy = u_hsvMode.z > .5;
    float hue = legacy && model < 2. ? -1. : 0.;
    if (chroma > 1e-9) hue = (rgb.r == hi ? (rgb.g - rgb.b) / chroma
      : rgb.g == hi ? 2. + (rgb.b - rgb.r) / chroma : 4. + (rgb.r - rgb.g) / chroma) * 60.;
    hue += u_hsvAdjust.x;
    adjusted = legacy ? legacyHsv(rgb, hue, hi, lo, chroma, model, u_hsvAdjust.yz)
      : modernHsv(rgb, hue, hi, lo, chroma, model, u_hsvAdjust.yz);
  }
  return vec4(clamp(adjusted, 0., 1.) * original.a, original.a);
}
`
