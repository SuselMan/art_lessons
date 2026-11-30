# Particle populations

Krita's Particle settings allow 500 particles and 200 iterations in the
[option widget](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/particle/KisParticleOpOptionWidget.cpp).
The uniform property allows 300 iterations. The
[native solver](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/particle/particle_brush.cpp)
advances all particles for each iteration before moving to the next iteration.

Root Particle presets above 16,384 points per request use descriptor 271.
Build-up, its eraser mode, and Wash keep the Particle count and iteration
count. Timers, independent masks and unsupported solver parameters retain
their separate admission rules. Existing descriptors keep their existing
population limit.

The painter preflights the solver bounds, reserves tile staging, and streams
groups of at most 2,048 placements in iteration order. Wash replays each
request into bounded scratch regions. Staging spans all dabs in a paint call.
Publication adopts the solver state, scratch planes and pixel storage together.
Live tile objects retain their identity across publication. Nonrepresentable
coordinates and unavailable staging are failures. Widely separated dabs may
exceed the tile budget through their bounding rectangle. CPU work increases
with the number of tiles or Wash regions requiring replay.
