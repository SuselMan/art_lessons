# Tangent Wash Flow (#872)

The source reference is Krita bd6e8d061d2f0388c5b10278786cf0fe62e3135f.
In plugins/paintops/tangentnormal/kis_tangent_normal_paintop.cpp, ordinary
paintAt requests apply KisFlowOpacityOption2 before blitting the normal-map
pigment. Flow changes the intermediate Alpha Darken accumulation on every dab.
The requested opacity also updates the painter's running opacity average.
After the dab, the paintop restores the previous opacity and composite operation.
The sharp single-pixel paintLine shortcut blits its DDA coverage with the
parent painter's retained settings. libs/pigment/KoCompositeOp.cpp defines the
initial state and the lifetime of the running opacity reference.

Static root descriptors use version 273. Airbrush roots retain the recorded
clock contract 195 and carry tangentNormal.version 274. Both record the Alpha
Darken policy. The importer chooses Creamy, the application default in
KoAlphaDarkenParamsWrapper.cpp. A KPP cannot communicate a machine-specific
Hard preference. Portable descriptors can explicitly select Hard. The GPU
retains straight U8 temporary pigment and reads the preceding accumulation
for each deposit, including a change in normal direction. The final layer
composite applies the stroke opacity. Historical descriptors retain their
original accumulation path and existing stroke recordings keep their encoding.

The supported tips are the existing standard ellipse, single-pixel sharp tip
and integer-pyramid inverse-gray bitmap. The scope is a root Tangent Wash
stroke with the existing supported input curves and normal channel mappings.
The implementation was traced against the pinned source. A native/GPU image
comparison and replay execution are pending.
