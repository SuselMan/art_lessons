const linearSrgb = Float64Array.from({length: 256}, (_, byte) => {
  const value = byte / 255
  return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
})

function labAxis(value: number) {
  return value > 216 / 24389 ? Math.cbrt(value) : (841 / 108) * value + 4 / 29
}

export function rgbToLab(red: number, green: number, blue: number, lab: Float64Array) {
  const r = linearSrgb[red], g = linearSrgb[green], b = linearSrgb[blue]
  const x = labAxis((.4360747*r + .3850649*g + .1430804*b) / .96422)
  const y = labAxis(.2225045*r + .7168786*g + .0606169*b)
  const z = labAxis((.0139322*r + .0971045*g + .7141733*b) / .82521)
  lab[0] = 116*y - 16
  lab[1] = 500*(x-y)
  lab[2] = 200*(y-z)
}

function labToXyz(axis: number) {
  return axis > 6/29 ? axis**3 : (108/841)*(axis-4/29)
}

function linearToByte(value: number) {
  const clipped = Math.max(0, Math.min(1, value))
  const srgb = clipped <= .0031308 ? 12.92*clipped : 1.055*clipped**(1/2.4)-.055
  return Math.round(255*srgb)
}

export function labToPremultipliedRgb(lightness: number, a: number, b: number, alpha: number, output: Uint8Array, offset: number) {
  const fy = (lightness + 16)/116
  const x = .96422*labToXyz(fy+a/500), y = labToXyz(fy), z = .82521*labToXyz(fy-b/200)
  output[offset] = Math.round(alpha*linearToByte(3.1338561*x-1.6168667*y-.4906146*z)/255)
  output[offset+1] = Math.round(alpha*linearToByte(-.9787684*x+1.9161415*y+.0334540*z)/255)
  output[offset+2] = Math.round(alpha*linearToByte(.0719453*x-.2289914*y+1.4052427*z)/255)
}
