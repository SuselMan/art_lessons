import type { BrushDescriptor } from './brushes.js'

/** Verbatim native190 masking component lowered by the Python importer
 * (scripts/brush-import/native_sketch_spray194.py, lower_masking_child194).
 * The ordinary Pixel component keeps its own cursor, state and GrayA;
 * the parent194 Wash paints it as an independent dual mask. */
export const realMaskChild190: BrushDescriptor = {
  "behavior": {
    "rendering": {
      "accumulation": "directOver",
      "blendMode": "normal",
      "burntEdges": 0,
      "burntEdgesMode": "multiply",
      "mode": "buildUp",
      "opacityCeiling": "uniform",
      "wetEdges": 0
    },
    "spacing": {
      "coefficient": 0.1,
      "mode": "diameter"
    },
    "speedInput": {
      "estimator": "grafettoEMA30ms",
      "maximum": 30,
      "space": "view",
      "version": 1
    },
    "version": 2
  },
  "category": "paint",
  "flow": 1,
  "flowByPressure": [
    [
      0,
      1
    ],
    [
      1,
      1
    ]
  ],
  "flowPer": "stamp",
  "id": "imported-c8f4a7b71a3a0f046681af37",
  "model": "stamp",
  "opacity": 1,
  "opacityByPressure": [
    [
      0,
      0
    ],
    [
      1,
      1
    ]
  ],
  "paperInteraction": 0,
  "pressureSmoothingPx": 0,
  "sizeByPressure": [
    [
      0,
      1
    ],
    [
      1,
      1
    ]
  ],
  "spacing": 0.1,
  "tip": {
    "angle": 0.0,
    "aspect": 1.0,
    "hardness": 1,
    "kind": "procedural",
    "profile": {
      "antialias": false,
      "horizontalFade": 0,
      "kind": "standard",
      "shape": "ellipse",
      "verticalFade": 0
    },
    "rotation": "fixed"
  },
  "version": 190
}

/** Whole native194 Sketch root with that masking component, as produced
 * by the Python importer for a Krita Sketch preset painted in Wash mode. */
export const realSketch194: BrushDescriptor = {
  "behavior": {
    "dual": {
      "blendMode": "multiply",
      "brush": {
        "behavior": {
          "rendering": {
            "accumulation": "directOver",
            "blendMode": "normal",
            "burntEdges": 0,
            "burntEdgesMode": "multiply",
            "mode": "buildUp",
            "opacityCeiling": "uniform",
            "wetEdges": 0
          },
          "spacing": {
            "coefficient": 0.1,
            "mode": "diameter"
          },
          "speedInput": {
            "estimator": "grafettoEMA30ms",
            "maximum": 30,
            "space": "view",
            "version": 1
          },
          "version": 2
        },
        "category": "paint",
        "flow": 1,
        "flowByPressure": [
          [
            0,
            1
          ],
          [
            1,
            1
          ]
        ],
        "flowPer": "stamp",
        "id": "imported-c8f4a7b71a3a0f046681af37",
        "model": "stamp",
        "opacity": 1,
        "opacityByPressure": [
          [
            0,
            0
          ],
          [
            1,
            1
          ]
        ],
        "paperInteraction": 0,
        "pressureSmoothingPx": 0,
        "sizeByPressure": [
          [
            0,
            1
          ],
          [
            1,
            1
          ]
        ],
        "spacing": 0.1,
        "tip": {
          "angle": 0.0,
          "aspect": 1.0,
          "hardness": 1,
          "kind": "procedural",
          "profile": {
            "antialias": false,
            "horizontalFade": 0,
            "kind": "standard",
            "shape": "ellipse",
            "verticalFade": 0
          },
          "rotation": "fixed"
        },
        "version": 190
      },
      "sampling": "independent"
    },
    "rendering": {
      "accumulation": "alphaDarken",
      "blendMode": "normal",
      "burntEdges": 0,
      "burntEdgesMode": "multiply",
      "mode": "buildUp",
      "wetEdges": 0
    },
    "speedInput": {
      "estimator": "grafettoEMA30ms",
      "maximum": 30,
      "space": "view",
      "version": 1
    },
    "strokeInput": {
      "initialDirection": "cursorHistory",
      "version": 1
    },
    "version": 2
  },
  "category": "paint",
  "flow": 1,
  "flowByPressure": [
    [
      0,
      1
    ],
    [
      1,
      1
    ]
  ],
  "flowPer": "stamp",
  "id": "imported-a5d707c6f1558c5ef7c0d273",
  "model": "stamp",
  "opacity": 1,
  "opacityByPressure": [
    [
      0,
      0
    ],
    [
      1,
      1
    ]
  ],
  "paperInteraction": 0,
  "pressureSmoothingPx": 0,
  "sizeByPressure": [
    [
      0,
      1
    ],
    [
      1,
      1
    ]
  ],
  "sketch": {
    "antialias": false,
    "composite": "normal",
    "connect": true,
    "distanceDensity": true,
    "distanceOpacity": false,
    "magnetify": true,
    "maskSignal": "native-dab-v1",
    "mode": "mask",
    "offset": 0.3,
    "probability": 1.0,
    "randomOpacity": false,
    "randomRGB": false,
    "version": 1,
    "width": 1
  },
  "spacing": 0.1,
  "tip": {
    "angle": 0.0,
    "aspect": 1.6666666666666667,
    "autoNoise": {
      "density": 0.7,
      "randomness": 0.2,
      "version": 1
    },
    "autoShape": {
      "spikes": 5,
      "version": 1
    },
    "hardness": 0.55,
    "kind": "procedural",
    "profile": {
      "antialias": true,
      "horizontalFade": 0.4,
      "kind": "standard",
      "shape": "ellipse",
      "verticalFade": 0.7
    },
    "rotation": "fixed"
  },
  "version": 194
}

/** Whole native194 Spray root with the same masking component. */
export const realSpray194: BrushDescriptor = {
  "behavior": {
    "dual": {
      "blendMode": "multiply",
      "brush": {
        "behavior": {
          "rendering": {
            "accumulation": "directOver",
            "blendMode": "normal",
            "burntEdges": 0,
            "burntEdgesMode": "multiply",
            "mode": "buildUp",
            "opacityCeiling": "uniform",
            "wetEdges": 0
          },
          "spacing": {
            "coefficient": 0.1,
            "mode": "diameter"
          },
          "speedInput": {
            "estimator": "grafettoEMA30ms",
            "maximum": 30,
            "space": "view",
            "version": 1
          },
          "version": 2
        },
        "category": "paint",
        "flow": 1,
        "flowByPressure": [
          [
            0,
            1
          ],
          [
            1,
            1
          ]
        ],
        "flowPer": "stamp",
        "id": "imported-a29a293009cb02cc57566512",
        "model": "stamp",
        "opacity": 1,
        "opacityByPressure": [
          [
            0,
            0
          ],
          [
            1,
            1
          ]
        ],
        "paperInteraction": 0,
        "pressureSmoothingPx": 0,
        "sizeByPressure": [
          [
            0,
            1
          ],
          [
            1,
            1
          ]
        ],
        "spacing": 0.1,
        "tip": {
          "angle": 0.0,
          "aspect": 1.0,
          "hardness": 1,
          "kind": "procedural",
          "profile": {
            "antialias": false,
            "horizontalFade": 0,
            "kind": "standard",
            "shape": "ellipse",
            "verticalFade": 0
          },
          "rotation": "fixed"
        },
        "version": 190
      },
      "sampling": "independent"
    },
    "rendering": {
      "accumulation": "alphaDarken",
      "blendMode": "normal",
      "burntEdges": 0,
      "burntEdgesMode": "multiply",
      "mode": "buildUp",
      "opacityCeiling": "uniform",
      "wetEdges": 0
    },
    "spacing": {
      "coefficient": 0.25,
      "isotropic": true,
      "mode": "diameter"
    },
    "speedInput": {
      "estimator": "grafettoEMA30ms",
      "maximum": 30,
      "space": "view",
      "version": 1
    },
    "strokeInput": {
      "initialDirection": "cursorHistory",
      "version": 1
    },
    "version": 2
  },
  "category": "paint",
  "flow": 1,
  "flowByPressure": [
    [
      0,
      1
    ],
    [
      1,
      1
    ]
  ],
  "flowPer": "stamp",
  "id": "imported-9761ffd49c7af4b278f45d51",
  "model": "stamp",
  "opacity": 1,
  "opacityByPressure": [
    [
      0,
      0
    ],
    [
      1,
      1
    ]
  ],
  "paperInteraction": 0,
  "pressureSmoothingPx": 0,
  "sizeByPressure": [
    [
      0,
      1
    ],
    [
      1,
      1
    ]
  ],
  "spacing": 0.25,
  "spray": {
    "angle": 0.0,
    "angular": "00000100020003000400050006000700080009000a000b000c000d000e000f0010001100120013001400150016001700180019001a001b001c001d001e001f0020002100220023002400250026002700280029002a002b002c002d002e002f0030003100320033003400350036003700380039003a003b003c003d003e003f0040004100420043004400450046004700480049004a004b004c004d004e004f0050005100520053005400550056005700580059005a005b005c005d005e005f0060006100620063006400650066006700680069006a006b006c006d006e006f0070007100720073007400750076007700780079007a007b007c007d007e007f00800080ff81ff82ff83ff84ff85ff86ff87ff88ff89ff8aff8bff8cff8dff8eff8fff90ff91ff92ff93ff94ff95ff96ff97ff98ff99ff9aff9bff9cff9dff9eff9fffa0ffa1ffa2ffa3ffa4ffa5ffa6ffa7ffa8ffa9ffaaffabffacffadffaeffafffb0ffb1ffb2ffb3ffb4ffb5ffb6ffb7ffb8ffb9ffbaffbbffbcffbdffbeffbfffc0ffc1ffc2ffc3ffc4ffc5ffc6ffc7ffc8ffc9ffcaffcbffccffcdffceffcfffd0ffd1ffd2ffd3ffd4ffd5ffd6ffd7ffd8ffd9ffdaffdbffdcffddffdeffdfffe0ffe1ffe2ffe3ffe4ffe5ffe6ffe7ffe8ffe9ffeaffebffecffedffeeffeffff0fff1fff2fff3fff4fff5fff6fff7fff8fff9fffafffbfffcfffdfffeffffff",
    "aspect": 1.0,
    "color": {
      "hue": 0,
      "perParticle": true,
      "randomOpacity": false,
      "saturation": 0,
      "value": 0
    },
    "composite": "normal",
    "count": 7,
    "diameter": 40.0,
    "dynamics": {
      "fixedAngle": 0,
      "pathAngle": 0,
      "radialAngle": 0,
      "randomAngle": 0,
      "randomSize": true
    },
    "jitter": 0,
    "particle": {
      "height": 9.6,
      "proportional": false,
      "shape": "tip",
      "width": 16.0
    },
    "radial": {
      "maximum": 1,
      "samples": "00000100020003000400050006000700080009000a000b000c000d000e000f0010001100120013001400150016001700180019001a001b001c001d001e001f0020002100220023002400250026002700280029002a002b002c002d002e002f0030003100320033003400350036003700380039003a003b003c003d003e003f0040004100420043004400450046004700480049004a004b004c004d004e004f0050005100520053005400550056005700580059005a005b005c005d005e005f0060006100620063006400650066006700680069006a006b006c006d006e006f0070007100720073007400750076007700780079007a007b007c007d007e007f00800080ff81ff82ff83ff84ff85ff86ff87ff88ff89ff8aff8bff8cff8dff8eff8fff90ff91ff92ff93ff94ff95ff96ff97ff98ff99ff9aff9bff9cff9dff9eff9fffa0ffa1ffa2ffa3ffa4ffa5ffa6ffa7ffa8ffa9ffaaffabffacffadffaeffafffb0ffb1ffb2ffb3ffb4ffb5ffb6ffb7ffb8ffb9ffbaffbbffbcffbdffbeffbfffc0ffc1ffc2ffc3ffc4ffc5ffc6ffc7ffc8ffc9ffcaffcbffccffcdffceffcfffd0ffd1ffd2ffd3ffd4ffd5ffd6ffd7ffd8ffd9ffdaffdbffdcffddffdeffdfffe0ffe1ffe2ffe3ffe4ffe5ffe6ffe7ffe8ffe9ffeaffebffecffedffeeffeffff0fff1fff2fff3fff4fff5fff6fff7fff8fff9fffafffbfffcfffdfffeffffff"
    },
    "scale": 1.0,
    "version": 1
  },
  "tip": {
    "angle": 0.0,
    "aspect": 1,
    "autoNoise": {
      "density": 0.7,
      "randomness": 0.2,
      "version": 1
    },
    "autoShape": {
      "spikes": 5,
      "version": 1
    },
    "hardness": 0.55,
    "kind": "procedural",
    "profile": {
      "antialias": true,
      "horizontalFade": 0.4,
      "kind": "standard",
      "shape": "ellipse",
      "verticalFade": 0.7
    },
    "rotation": "fixed"
  },
  "version": 194
}
