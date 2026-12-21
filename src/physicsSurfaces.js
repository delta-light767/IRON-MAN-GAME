// Pure physical surface material definitions, Nova Coast surface classifier,
// and Coulomb contact impulse solver. Zero Three.js dependencies (Node-testable).

export const SURFACE_IDS = Object.freeze({
  CONCRETE: 'concrete',
  GRASS: 'grass',
  SAND: 'sand',
  MUD: 'mud',
  WOOD: 'wood',
  METAL: 'metal',
  SLOPE: 'slope',
  SHALLOW_WATER: 'shallowWater',
})

// Physical parameters tuned for believable human locomotion & ragdoll slide/bounce.
// friction: dynamic Coulomb friction coefficient
// staticFriction: threshold before slip starts
// restitution: low realistic human tissue/gear bounce (never rubber-ball!)
// linearDrag: extra surface roll/slide damping (1/s)
// viscousDrag: hydrodynamic drag (shallow water / thick mud)
// sink: subtle soft compression/sinking depth in meters
// moveScale: locomotion traction multiplier
// slopeSlipCos: min normal.y before gravity starts inducing stumble/slide
export const SURFACES = Object.freeze({
  concrete: Object.freeze({
    id: 'concrete', label: 'Concrete',
    friction: 0.90, staticFriction: 1.05, restitution: 0.11,
    linearDrag: 2.2, viscousDrag: 0.0, sink: 0.0,
    moveScale: 1.0, slopeSlipCos: 0.84,
    dustColor: 0xbcb8ad, soundTag: 'stone',
  }),
  grass: Object.freeze({
    id: 'grass', label: 'Grass',
    friction: 0.72, staticFriction: 0.84, restitution: 0.06,
    linearDrag: 3.1, viscousDrag: 0.15, sink: 0.015,
    moveScale: 0.94, slopeSlipCos: 0.87,
    dustColor: 0x6f8448, soundTag: 'soft',
  }),
  sand: Object.freeze({
    id: 'sand', label: 'Sand',
    friction: 0.56, staticFriction: 0.64, restitution: 0.03,
    linearDrag: 4.4, viscousDrag: 0.6, sink: 0.045,
    moveScale: 0.82, slopeSlipCos: 0.90,
    dustColor: 0xd9c296, soundTag: 'sand',
  }),
  mud: Object.freeze({
    id: 'mud', label: 'Mud',
    friction: 0.36, staticFriction: 0.42, restitution: 0.01,
    linearDrag: 5.2, viscousDrag: 1.8, sink: 0.06,
    moveScale: 0.70, slopeSlipCos: 0.93,
    dustColor: 0x5c4734, soundTag: 'mud',
  }),
  wood: Object.freeze({
    id: 'wood', label: 'Wood',
    friction: 0.76, staticFriction: 0.88, restitution: 0.14,
    linearDrag: 2.5, viscousDrag: 0.0, sink: 0.0,
    moveScale: 0.98, slopeSlipCos: 0.85,
    dustColor: 0xa07a52, soundTag: 'wood',
  }),
  metal: Object.freeze({
    id: 'metal', label: 'Metal',
    friction: 0.62, staticFriction: 0.70, restitution: 0.20,
    linearDrag: 1.6, viscousDrag: 0.0, sink: 0.0,
    moveScale: 0.95, slopeSlipCos: 0.89,
    dustColor: 0x9aa8ba, soundTag: 'metal',
  }),
  slope: Object.freeze({
    id: 'slope', label: 'Slope',
    friction: 0.48, staticFriction: 0.56, restitution: 0.08,
    linearDrag: 1.4, viscousDrag: 0.0, sink: 0.0,
    moveScale: 0.78, slopeSlipCos: 0.95,
    dustColor: 0xb4aa98, soundTag: 'stone',
  }),
  shallowWater: Object.freeze({
    id: 'shallowWater', label: 'Water',
    friction: 0.42, staticFriction: 0.48, restitution: 0.02,
    linearDrag: 3.4, viscousDrag: 3.6, sink: 0.03,
    moveScale: 0.68, slopeSlipCos: 0.92,
    dustColor: 0xcbe8fa, soundTag: 'water',
  }),
})

// Classifies physical surface across Nova Coast, AEGIS downtown, bridges, piers, beach & carrier deck.
export function classifySurface({
  x = 0,
  y = 0,
  z = 0,
  normalY = 1,
  waterLevel = -1.15,
  inNovaCoast = false,
  onBridge = false,
  onPier = false,
  onDeck = false,
} = {}) {
  if (y <= waterLevel + 0.55 && y >= waterLevel - 1.35 && !onBridge && !onPier && !onDeck) {
    return SURFACES.shallowWater
  }
  if (onDeck) return normalY < 0.90 ? SURFACES.slope : SURFACES.metal
  if (onBridge) return normalY < 0.90 ? SURFACES.slope : SURFACES.metal
  if (onPier) return normalY < 0.90 ? SURFACES.slope : SURFACES.wood

  if (inNovaCoast) {
    // Muddy damp shoreline fringe right along the north coastal water edge.
    if (z < -535 && x > 1040 && x < 1760) return SURFACES.mud
    // North sandy beach zone.
    if (z < -472 && x > 1040 && x < 1760) {
      return normalY < 0.92 ? SURFACES.slope : SURFACES.sand
    }
    // West waterfront wooden boardwalk promenade.
    if (x >= 900 && x <= 944 && z >= -500 && z <= 345) return SURFACES.wood
    // Southwest harbor container port (steel/concrete industrial deck).
    if (x >= 948 && x <= 1072 && z >= 392 && z <= 476) return SURFACES.metal
    // Beach park grassy strips (north blocks between cross-streets).
    if (z >= -450 && z <= -270 && x >= 1158 && x <= 1602) return SURFACES.grass
    // Civic plaza planters/lawns around trees.
    if (x >= 1310 && x <= 1418 && z >= 158 && z <= 250) {
      const distEdge = Math.min(Math.abs(x - 1364) / 54, Math.abs(z - 204) / 46)
      if (distEdge > 0.72) return SURFACES.grass
    }
  } else {
    // AEGIS city park / shoreline checks.
    if (x < -175 && z < -900) return SURFACES.wood
    if (y > 0.4 && y < 3.0 && normalY < 0.92) return SURFACES.slope
    if (Math.abs(x) > 150 && z > 180 && z < 360) return SURFACES.grass
  }

  if (normalY < 0.91) return SURFACES.slope
  return SURFACES.concrete
}

// Physically consistent single-contact impulse solver with Coulomb static/dynamic friction
// and resting-contact bounce suppression (prevents jitter & excessive bouncing).
export function resolveContactImpulse(body, nx, ny, nz, surface, dt = 1 / 60) {
  const vn = body.vx * nx + body.vy * ny + body.vz * nz
  if (vn >= 0) return { impactSpeed: 0, normalImpulse: 0, slipped: false }

  const impactSpeed = -vn
  // Suppress micro-bounces below resting threshold for rock-solid settling.
  const e = impactSpeed < 1.35 ? 0 : (surface?.restitution ?? 0.08)
  const jn = -(1 + e) * vn * body.mass
  const invM = body.invMass

  body.vx += nx * jn * invM
  body.vy += ny * jn * invM
  body.vz += nz * jn * invM

  // Tangential Coulomb friction impulse.
  const vDotN = body.vx * nx + body.vy * ny + body.vz * nz
  const tx = body.vx - nx * vDotN
  const ty = body.vy - ny * vDotN
  const tz = body.vz - nz * vDotN
  const vt = Math.hypot(tx, ty, tz)
  let slipped = false

  if (vt > 1e-4) {
    const dirX = tx / vt, dirY = ty / vt, dirZ = tz / vt
    const jtIdeal = vt * body.mass
    const muStatic = surface?.staticFriction ?? 0.9
    const muDyn = surface?.friction ?? 0.72
    let jt
    if (jtIdeal <= jn * muStatic) {
      jt = jtIdeal
    } else {
      jt = jn * muDyn
      slipped = true
    }
    body.vx -= dirX * jt * invM
    body.vy -= dirY * jt * invM
    body.vz -= dirZ * jt * invM
  }

  // Extra viscous surface damping (mud, sand, shallow water).
  if (surface && (surface.linearDrag > 0 || surface.viscousDrag > 0)) {
    const damp = Math.exp(-(surface.linearDrag * 0.25 + surface.viscousDrag * 0.45) * dt)
    const afterN = body.vx * nx + body.vy * ny + body.vz * nz
    body.vx = (body.vx - nx * afterN) * damp + nx * afterN
    body.vz = (body.vz - nz * afterN) * damp + nz * afterN
  }

  return { impactSpeed, normalImpulse: jn, slipped }
}
