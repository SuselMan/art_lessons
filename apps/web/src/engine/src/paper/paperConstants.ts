// The two numbers that fix how paper is sampled. Everything else about the
// grain — its shape, its contrast, how hard the pencil bites it — is decided
// offline now and arrives as bytes (see ../../../scripts/bakePaperTextures.ts
// and paperLoader.ts). This file is what remains of paperNoise.ts, whose
// procedural fBm generator produced every shipped paper until #333 replaced
// it with bakes of a photographed sheet; nothing at runtime ever needed the
// generator itself, only these two constants.

// The baked texture's own pixel resolution — deliberately unrelated to
// PAPER_WORLD_SIZE below (see that constant's comment); this one only
// needs to be a WebGL1-legal power-of-two (REPEAT requires POT) and high
// enough that a texel stays sub-pixel at realistic zoom levels.
export const PAPER_BAKE_RESOLUTION = 2048

// A square repeat near the default A3 sheet's geometric mean (1754 × 2480).
// The photographed 2048px texture then has about one texel per world unit.
// The former 157-unit repeat averaged away the grain at normal zoom. Keep
// the period odd so adjacent 1024-unit drawing tiles have distinct UVs.
// Display, export and graphite deposit all use the same world coordinates.
export const PAPER_WORLD_SIZE = 2001
