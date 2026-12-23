// Real-time 13-node hybrid articulated ragdoll, active-balance controller,
// aerodynamic falling simulation, multi-contact collision solver, sleep/wake
// optimization, and context-sensitive recovery state machine.
// Zero Three.js dependencies so browser runtime & Node tests run the exact code.
import { SURFACES, resolveContactImpulse } from './physicsSurfaces.js'

export const CHAR_STATES = Object.freeze({
  NORMAL: 'NORMAL',
  STUMBLE: 'STUMBLE',
  LOSS_OF_SUPPORT: 'LOSS_OF_SUPPORT',
  AIRBORNE: 'AIRBORNE',
  IMPACT: 'IMPACT',
  RAGDOLL: 'RAGDOLL',
  RECOVERY: 'RECOVERY',
})

export const GRAVITY = 14.2           // crisp realistic feel (m/s^2)
export const AIR_RHO = 1.225          // kg/m^3 sea-level air density
export const BODY_CD = 1.05           // upright/tumbling human drag coeff
export const BODY_AREA = 0.68         // m^2 effective cross-section
export const TOTAL_MASS = 82          // kg athletic adult male
export const FIXED_DT = 1 / 60
export const SOLVER_ITERS = 6

// Anatomical node definitions (local rest pose relative to feet origin y=0, facing -Z).
export const NODE_DEFS = Object.freeze([
  { id: 'pelvis',    x:  0.000, y: 0.94, z:  0.000, r: 0.14, m: 16.0 },
  { id: 'chest',     x:  0.000, y: 1.42, z: -0.010, r: 0.15, m: 21.0 },
  { id: 'head',      x:  0.000, y: 1.72, z: -0.012, r: 0.11, m:  5.4 },
  { id: 'lShoulder', x: -0.230, y: 1.46, z:  0.006, r: 0.08, m:  3.2 },
  { id: 'rShoulder', x:  0.230, y: 1.46, z:  0.006, r: 0.08, m:  3.2 },
  { id: 'lElbow',    x: -0.300, y: 1.19, z:  0.010, r: 0.06, m:  2.2 },
  { id: 'rElbow',    x:  0.300, y: 1.19, z:  0.010, r: 0.06, m:  2.2 },
  { id: 'lHand',     x: -0.355, y: 0.95, z: -0.055, r: 0.055, m: 1.1 },
  { id: 'rHand',     x:  0.355, y: 0.95, z: -0.055, r: 0.055, m: 1.1 },
  { id: 'lKnee',     x: -0.114, y: 0.46, z: -0.010, r: 0.085, m: 7.4 },
  { id: 'rKnee',     x:  0.114, y: 0.46, z: -0.010, r: 0.085, m: 7.4 },
  { id: 'lFoot',     x: -0.130, y: 0.07, z: -0.020, r: 0.075, m: 5.9 },
  { id: 'rFoot',     x:  0.130, y: 0.07, z: -0.020, r: 0.075, m: 5.9 },
])

const NODE_IDX = Object.fromEntries(NODE_DEFS.map((d, i) => [d.id, i]))

// Rigid skeleton bone constraints [a, b, stiffness].
const BONE_PAIRS = Object.freeze([
  ['pelvis', 'chest', 1.0],
  ['chest', 'head', 1.0],
  ['chest', 'lShoulder', 1.0],
  ['chest', 'rShoulder', 1.0],
  ['lShoulder', 'rShoulder', 0.85],
  ['pelvis', 'lShoulder', 0.65],
  ['pelvis', 'rShoulder', 0.65],
  ['lShoulder', 'lElbow', 1.0],
  ['rShoulder', 'rElbow', 1.0],
  ['lElbow', 'lHand', 1.0],
  ['rElbow', 'rHand', 1.0],
  ['pelvis', 'lKnee', 1.0],
  ['pelvis', 'rKnee', 1.0],
  ['lKnee', 'lFoot', 1.0],
  ['rKnee', 'rFoot', 1.0],
  // Soft posture cross-braces keep hips/torso from folding impossibly flat.
  ['pelvis', 'head', 0.45],
  ['lKnee', 'rKnee', 0.08],
])

// Rest lengths computed once directly from NODE_DEFS.
const CONSTRAINTS = BONE_PAIRS.map(([aId, bId, stiffness]) => {
  const a = NODE_DEFS[NODE_IDX[aId]]
  const b = NODE_DEFS[NODE_IDX[bId]]
  return {
    a: NODE_IDX[aId],
    b: NODE_IDX[bId],
    rest: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z),
    stiffness,
  }
})

// Soft max/min distance clamps protecting anatomical joints (neck, elbows, knees).
const JOINT_LIMITS = Object.freeze([
  { a: NODE_IDX.pelvis, b: NODE_IDX.head, min: 0.56, max: 0.84 },
  { a: NODE_IDX.lShoulder, b: NODE_IDX.lHand, min: 0.24, max: 0.56 },
  { a: NODE_IDX.rShoulder, b: NODE_IDX.rHand, min: 0.24, max: 0.56 },
  { a: NODE_IDX.pelvis, b: NODE_IDX.lFoot, min: 0.42, max: 0.90 },
  { a: NODE_IDX.pelvis, b: NODE_IDX.rFoot, min: 0.42, max: 0.90 },
  { a: NODE_IDX.lKnee, b: NODE_IDX.rKnee, min: 0.16, max: 0.88 },
  { a: NODE_IDX.lFoot, b: NODE_IDX.rFoot, min: 0.16, max: 1.08 },
])

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v }
function smooth01(x, a, b) {
  const u = clamp((x - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}

function makeNode(def) {
  return {
    id: def.id,
    x: def.x, y: def.y, z: def.z,
    px: def.x, py: def.y, pz: def.z,
    vx: 0, vy: 0, vz: 0,
    r: def.r,
    mass: def.m,
    invMass: 1 / def.m,
    contact: false,
    nx: 0, ny: 1, nz: 0,
    surface: SURFACES.concrete,
  }
}

// Compute live Center of Mass across all 13 body nodes.
export function computeCoM(nodes) {
  let sx = 0, sy = 0, sz = 0, sm = 0
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]
    sx += n.x * n.mass
    sy += n.y * n.mass
    sz += n.z * n.mass
    sm += n.mass
  }
  return { x: sx / sm, y: sy / sm, z: sz / sm }
}

export function createCharacterPhysics() {
  const nodes = NODE_DEFS.map(makeNode)
  const contacts = []

  let state = CHAR_STATES.NORMAL
  let stateTime = 0
  let ragdollBlend = 0       // 0 = pure animation, 1 = pure physics ragdoll
  let stumbleStrength = 0    // 0..1 active balance disruption
  let airSpinX = 0, airSpinZ = 0
  let sleeping = false
  let sleepTimer = 0
  let recoveryKind = 'prone' // 'prone' | 'supine' | 'side'
  let fallStage = 'none'     // 'none' | 'balance' | 'falling' | 'impact' | 'settled' | 'recovery'
  let lastImpactStrength = 0
  let lastSurface = SURFACES.concrete
  let impactEvents = []
  let rootYaw = 0
  let rootPos = { x: 0, y: 0, z: 0 }
  let fallPeakHeight = 0
  let windX = 0.25, windZ = -0.15
  let accum = 0
  let seed = 1337

  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  function syncPoseFromAnchor(x, y, z, yaw, vx = 0, vy = 0, vz = 0) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw)
    rootPos.x = x; rootPos.y = y; rootPos.z = z
    rootYaw = yaw
    for (let i = 0; i < nodes.length; i++) {
      const d = NODE_DEFS[i]
      // Local (x, y, z) rotated around Y by yaw (facing -Z).
      const wx = x + d.x * cy + d.z * sy
      const wy = y + d.y
      const wz = z - d.x * sy + d.z * cy
      const n = nodes[i]
      n.x = wx; n.y = wy; n.z = wz
      n.px = wx; n.py = wy; n.pz = wz
      n.vx = vx; n.vy = vy; n.vz = vz
      n.contact = false
    }
  }

  function wake() {
    sleeping = false
    sleepTimer = 0
  }

  function reset(x = 0, y = 0, z = 0, yaw = 0) {
    state = CHAR_STATES.NORMAL
    stateTime = 0
    ragdollBlend = 0
    stumbleStrength = 0
    airSpinX = 0; airSpinZ = 0
    sleeping = false; sleepTimer = 0
    fallStage = 'none'
    lastImpactStrength = 0
    accum = 0
    fallPeakHeight = y
    impactEvents.length = 0
    syncPoseFromAnchor(x, y, z, yaw)
  }

  function applyImpulse(ix, iy, iz, targetNodeId = null, spread = 0.35) {
    wake()
    if (targetNodeId && NODE_IDX[targetNodeId] != null) {
      const idx = NODE_IDX[targetNodeId]
      const target = nodes[idx]
      target.vx += ix * target.invMass
      target.vy += iy * target.invMass
      target.vz += iz * target.invMass
      for (let i = 0; i < nodes.length; i++) {
        if (i === idx) continue
        const n = nodes[i]
        const dist = Math.hypot(n.x - target.x, n.y - target.y, n.z - target.z)
        const falloff = spread * Math.exp(-dist * 1.4)
        n.vx += ix * falloff * n.invMass
        n.vy += iy * falloff * n.invMass
        n.vz += iz * falloff * n.invMass
      }
      return
    }
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      // Slightly stronger impulse on upper body for authentic toppling momentum.
      const heightBias = n.id === 'head' || n.id === 'chest' ? 1.25 : 0.85
      n.vx += (ix / TOTAL_MASS) * heightBias
      n.vy += (iy / TOTAL_MASS) * heightBias
      n.vz += (iz / TOTAL_MASS) * heightBias
    }
  }

  function enterState(next) {
    if (state === next) return
    state = next
    stateTime = 0
    wake()
  }

  function triggerStumble(dirX = 0, dirZ = 0, strength = 0.65) {
    if (state === CHAR_STATES.RAGDOLL || state === CHAR_STATES.IMPACT) return false
    enterState(CHAR_STATES.STUMBLE)
    stumbleStrength = clamp(strength, 0.25, 1.0)
    const kick = 140 * stumbleStrength
    applyImpulse(dirX * kick, 22 * stumbleStrength, dirZ * kick, 'chest', 0.4)
    return true
  }

  function triggerFall(reason = 'dive', {
    x = rootPos.x, y = rootPos.y, z = rootPos.z, yaw = rootYaw,
    vx = 0, vy = 0, vz = 0, dirX = null, dirZ = null, power = 1.0,
  } = {}) {
    if (state === CHAR_STATES.NORMAL || state === CHAR_STATES.STUMBLE || state === CHAR_STATES.RECOVERY) {
      syncPoseFromAnchor(x, y, z, yaw, vx, vy, vz)
    }
    wake()
    fallPeakHeight = Math.max(fallPeakHeight, nodes[NODE_IDX.pelvis].y)

    const fx = dirX ?? -Math.sin(yaw)
    const fz = dirZ ?? -Math.cos(yaw)
    const jitter = (rand() - 0.5) * 0.42
    const rx = fx * Math.cos(jitter) - fz * Math.sin(jitter)
    const rz = fx * Math.sin(jitter) + fz * Math.cos(jitter)

    const rightX = Math.cos(yaw)
    const rightZ = -Math.sin(yaw)

    if (reason === 'backward') {
      // Backward loss-of-balance: feet slip forward while torso rotates backward onto spine.
      applyImpulse(-rx * 115 * power, 36 * power, -rz * 115 * power, 'chest', 0.42)
      applyImpulse(rx * 88 * power, 22 * power, rz * 88 * power, 'lFoot', 0.30)
      applyImpulse(rx * 88 * power, 22 * power, rz * 88 * power, 'rFoot', 0.30)
      airSpinX = -2.5 * power
      airSpinZ = (rand() - 0.5) * 1.1
    } else if (reason === 'left' || reason === 'right') {
      // Lateral knock/collapse to pilot's left or right shoulder & hip.
      const sign = reason === 'left' ? -1 : 1
      applyImpulse(rightX * sign * 135 * power, 34 * power, rightZ * sign * 135 * power, 'chest', 0.40)
      applyImpulse(rightX * sign * 75 * power, 18 * power, rightZ * sign * 75 * power, 'pelvis', 0.32)
      airSpinX = (rand() - 0.5) * 0.8
      airSpinZ = -sign * 2.4 * power
    } else if (reason === 'forward' || reason === 'trip') {
      // Forward chest-heavy trip: legs catch behind while torso pitches forward!
      applyImpulse(rx * 115 * power, 28 * power, rz * 115 * power, 'chest', 0.42)
      applyImpulse(-rx * 65 * power, 16 * power, -rz * 65 * power, 'lFoot', 0.25)
      airSpinX = 2.4 * power
      airSpinZ = (rand() - 0.5) * 1.2
    } else if (reason === 'hit') {
      // Directional knockback with natural rotational whip.
      applyImpulse(rx * 185 * power, 58 * power, rz * 185 * power, 'chest', 0.38)
      airSpinX = -1.6 * power
      airSpinZ = (rand() - 0.5) * 2.2
    } else if (reason === 'slip') {
      // Feet shoot out forward on mud/slope/metal while shoulders fall back!
      applyImpulse(rx * 110 * power, 24 * power, rz * 110 * power, 'lFoot', 0.35)
      applyImpulse(rx * 110 * power, 24 * power, rz * 110 * power, 'rFoot', 0.35)
      applyImpulse(-rx * 55 * power, 18 * power, -rz * 55 * power, 'head', 0.22)
      airSpinX = -2.6 * power
      airSpinZ = (rand() - 0.5) * 1.3
    } else {
      // Athletic forward dive (~3.4 m/s lift, ~4.6 m/s forward) with randomized asymmetry.
      applyImpulse(rx * 125 * power, 68 * power, rz * 125 * power, 'chest', 0.38)
      applyImpulse(rx * 80 * power, 48 * power, rz * 80 * power, 'pelvis', 0.32)
      airSpinX = 1.8 * power
      airSpinZ = (rand() - 0.5) * 1.4
    }
    fallStage = 'balance'
    ragdollBlend = Math.max(ragdollBlend, 0.22)
    enterState(CHAR_STATES.RAGDOLL)
    return true
  }

  function startRecovery() {
    const chest = nodes[NODE_IDX.chest]
    const pelvis = nodes[NODE_IDX.pelvis]
    const head = nodes[NODE_IDX.head]
    // Determine body orientation from shoulder-to-shoulder & pelvis-chest vectors.
    const ls = nodes[NODE_IDX.lShoulder]
    const rs = nodes[NODE_IDX.rShoulder]
    const sideX = rs.x - ls.x, sideY = rs.y - ls.y, sideZ = rs.z - ls.z
    const upX = chest.x - pelvis.x, upY = chest.y - pelvis.y, upZ = chest.z - pelvis.z
    // Local front (-Z) cross product: side x up => approximate chest normal (-Z when standing).
    const fx = sideY * upZ - sideZ * upY
    const fy = sideZ * upX - sideX * upZ
    const fz = sideX * upY - sideY * upX
    const fLen = Math.hypot(fx, fy, fz) || 1
    const frontY = fy / fLen
    if (frontY < -0.35) recoveryKind = 'prone'
    else if (frontY > 0.35) recoveryKind = 'supine'
    else recoveryKind = 'side'

    // Keep recovery facing natural body axis (never teleport!).
    const bodyYaw = Math.atan2(-(head.x - pelvis.x), -(head.z - pelvis.z))
    if (Number.isFinite(bodyYaw) && Math.hypot(head.x - pelvis.x, head.z - pelvis.z) > 0.15) {
      rootYaw = bodyYaw
    }
    fallStage = 'recovery'
    enterState(CHAR_STATES.RECOVERY)
  }

  function solveConstraints() {
    for (let iter = 0; iter < SOLVER_ITERS; iter++) {
      // Rigid bone length constraints.
      for (let i = 0; i < CONSTRAINTS.length; i++) {
        const c = CONSTRAINTS[i]
        const a = nodes[c.a], b = nodes[c.b]
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
        const dist = Math.hypot(dx, dy, dz) || 1e-5
        const diff = (dist - c.rest) / dist
        const wSum = a.invMass + b.invMass
        const scale = (diff * c.stiffness) / wSum
        a.x += dx * scale * a.invMass
        a.y += dy * scale * a.invMass
        a.z += dz * scale * a.invMass
        b.x -= dx * scale * b.invMass
        b.y -= dy * scale * b.invMass
        b.z -= dz * scale * b.invMass
      }
      // Anatomical min/max joint range guards.
      for (let i = 0; i < JOINT_LIMITS.length; i++) {
        const jl = JOINT_LIMITS[i]
        const a = nodes[jl.a], b = nodes[jl.b]
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
        const dist = Math.hypot(dx, dy, dz) || 1e-5
        let target = dist
        if (dist < jl.min) target = jl.min
        else if (dist > jl.max) target = jl.max
        else continue
        const diff = (dist - target) / dist
        const wSum = a.invMass + b.invMass
        const scale = (diff * 0.72) / wSum
        a.x += dx * scale * a.invMass
        a.y += dy * scale * a.invMass
        a.z += dz * scale * a.invMass
        b.x -= dx * scale * b.invMass
        b.y -= dy * scale * b.invMass
        b.z -= dz * scale * b.invMass
      }
    }
  }

  // Active Euphoria-like instinct forces: arms reach to brace ground, head tucks,
  // torso lightly fights chaotic spinning so every fall looks human & intelligent.
  function applyInstinctForces(dt, sampleSurface) {
    const pelvis = nodes[NODE_IDX.pelvis]
    const chest = nodes[NODE_IDX.chest]
    const head = nodes[NODE_IDX.head]
    const lHand = nodes[NODE_IDX.lHand]
    const rHand = nodes[NODE_IDX.rHand]

    // Ground height ahead/below chest.
    const ground = sampleSurface(chest.x, chest.z, chest.y)
    const clearance = chest.y - ground.y

    if (clearance > 0.15 && clearance < 1.6) {
      // Instinctive hands-forward brace toward approaching floor!
      const brace = clamp(1.3 - clearance * 0.75, 0, 1) * 18
      const toFloorX = ground.nx * -0.4 + clamp(chest.vx * 0.12, -0.5, 0.5)
      const toFloorZ = ground.nz * -0.4 + clamp(chest.vz * 0.12, -0.5, 0.5)
      lHand.vx += toFloorX * brace * dt
      lHand.vy -= brace * 0.55 * dt
      lHand.vz += toFloorZ * brace * dt
      rHand.vx += toFloorX * brace * dt
      rHand.vy -= brace * 0.55 * dt
      rHand.vz += toFloorZ * brace * dt

      // Protect head slightly away from hard impact!
      head.vy += brace * 0.42 * dt
    }

    // Subtle mid-air balance spin decay so character never whips endlessly.
    const spinDamp = Math.exp(-2.8 * dt)
    airSpinX *= spinDamp
    airSpinZ *= spinDamp

    // Gentle upright recovery torque while airborne after jumping off ledges (not in water).
    if (ground.surface?.id !== 'shallowWater' && pelvis.y - ground.y > 0.8 && Math.abs(airSpinX) < 0.8) {
      const pull = 2.6 * dt
      chest.vy += pull
      pelvis.vy -= pull * 0.5
    }
  }

  function stepRagdoll(dt, sampleSurface, collideWall, wind) {
    if (sleeping) return
    contacts.length = 0

    // Wind gust + quadratic aerodynamic drag.
    const wx = wind?.x ?? windX
    const wz = wind?.z ?? windZ
    const dragFactor = 0.5 * AIR_RHO * BODY_CD * BODY_AREA

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      n.px = n.x; n.py = n.y; n.pz = n.z
      n.contact = false

      const rvx = n.vx - wx
      const rvz = n.vz - wz
      const spd = Math.hypot(rvx, n.vy, rvz)
      const drag = Math.min(3.5, (dragFactor * spd * (n.mass / TOTAL_MASS)) * n.invMass)

      n.vx -= rvx * drag * dt
      n.vy -= n.vy * drag * dt + GRAVITY * dt
      n.vz -= rvz * drag * dt
    }

    applyInstinctForces(dt, sampleSurface)

    // Integrate positions.
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      n.x += n.vx * dt
      n.y += n.vy * dt
      n.z += n.vz * dt
    }

    // Enforce bone & anatomical joint limits.
    solveConstraints()

    // Resolve multi-contact ground, slope, water, and wall collisions.
    let maxImpact = 0
    let anyContact = false
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      const sInfo = sampleSurface(n.x, n.z, n.y)
      const surf = sInfo.surface || SURFACES.concrete
      const floorY = sInfo.y - surf.sink
      const nx = sInfo.nx ?? 0, ny = sInfo.ny ?? 1, nz = sInfo.nz ?? 0

      // Shallow water buoyancy + hydrodynamic drag.
      if (surf.id === 'shallowWater' && n.y < sInfo.waterLevel + 0.22) {
        const submerge = clamp((sInfo.waterLevel + 0.22 - n.y) / 0.55, 0, 1)
        n.vy += GRAVITY * submerge * 1.04 * dt
        const wDamp = Math.exp(-surf.viscousDrag * submerge * dt)
        n.vx *= wDamp; n.vy *= wDamp; n.vz *= wDamp
        if (Math.hypot(n.vx, n.vy, n.vz) > 1.8 && impactEvents.length < 4) {
          impactEvents.push({ x: n.x, y: sInfo.waterLevel, z: n.z, speed: Math.hypot(n.vx, n.vy, n.vz), surface: surf })
        }
      }

      if (n.y - n.r < floorY) {
        const pen = floorY - (n.y - n.r)
        n.y += pen
        n.contact = true
        n.nx = nx; n.ny = ny; n.nz = nz
        n.surface = surf
        anyContact = true
        lastSurface = surf

        const res = resolveContactImpulse(n, nx, ny, nz, surf, dt)
        if (res.impactSpeed > maxImpact) maxImpact = res.impactSpeed
        contacts.push({ id: n.id, x: n.x, y: floorY, z: n.z, nx, ny, nz, surface: surf, speed: res.impactSpeed })

        // Surface-slope downhill tangential gravity slide.
        if (ny < surf.slopeSlipCos) {
          const slopeSlide = (1 - ny) * GRAVITY * 1.35 * dt
          n.vx += nx * slopeSlide
          n.vz += nz * slopeSlide
        }
        if (res.impactSpeed > 2.2 && impactEvents.length < 6) {
          impactEvents.push({ x: n.x, y: floorY, z: n.z, speed: res.impactSpeed, surface: surf })
        }
      }

      // Optional wall/building pushback.
      if (collideWall) {
        const hit = collideWall(n.x, n.y, n.z, n.r)
        if (hit) {
          n.x = hit.x; n.y = hit.y; n.z = hit.z
          const res = resolveContactImpulse(n, hit.nx, hit.ny, hit.nz, SURFACES.concrete, dt)
          if (res.impactSpeed > 2.0 && impactEvents.length < 6) {
            impactEvents.push({ x: n.x, y: n.y, z: n.z, speed: res.impactSpeed, surface: SURFACES.concrete })
          }
        }
      }
    }

    // Re-sync gentle velocity correction after constraint projection (prevents exploding energy!).
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      const cx = (n.x - n.px) / dt
      const cy = (n.y - n.py) / dt
      const cz = (n.z - n.pz) / dt
      // Blend toward projected velocity with mild damping for rock-solid stability.
      n.vx = n.vx * 0.45 + cx * 0.55
      n.vy = n.vy * 0.45 + cy * 0.55
      n.vz = n.vz * 0.45 + cz * 0.55
      // Clamp runaway extreme speeds cleanly.
      const s = Math.hypot(n.vx, n.vy, n.vz)
      if (s > 36) { const k = 36 / s; n.vx *= k; n.vy *= k; n.vz *= k }
    }

    // Sleep optimization when resting peacefully.
    let energy = 0
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      energy += n.vx * n.vx + n.vy * n.vy + n.vz * n.vz
    }
    const avgSpeedSq = energy / nodes.length
    if (anyContact && avgSpeedSq < 0.08) {
      sleepTimer += dt
      if (sleepTimer >= 0.45) {
        sleeping = true
        for (let i = 0; i < nodes.length; i++) { nodes[i].vx = nodes[i].vy = nodes[i].vz = 0 }
      }
    } else {
      sleepTimer = 0
    }

    const pelvis = nodes[NODE_IDX.pelvis]
    const surfHere = sampleSurface(pelvis.x, pelvis.z, pelvis.y)
    rootPos.x = pelvis.x
    rootPos.y = Math.max(surfHere.y - (surfHere.surface?.sink ?? 0), pelvis.y - 0.14)
    rootPos.z = pelvis.z

    if (maxImpact > 3.0) {
      lastImpactStrength = Math.max(lastImpactStrength, clamp((maxImpact - 2.2) / 9.0, 0, 1))
    }
    if (maxImpact > 4.2 && state === CHAR_STATES.RAGDOLL) {
      state = CHAR_STATES.IMPACT
      fallStage = 'impact'
      stateTime = 0
    } else if (sleeping) {
      fallStage = 'settled'
    }
  }

  // Main fixed-timestep update called every frame from main.js.
  function update(dt, {
    anchorPos = rootPos,
    anchorYaw = rootYaw,
    vel = { x: 0, y: 0, z: 0 },
    grounded = true,
    wishStandUp = false,
    sampleSurface = (x, z) => ({ y: 0, nx: 0, ny: 1, nz: 0, waterLevel: -10, surface: SURFACES.concrete }),
    collideWall = null,
    wind = null,
  } = {}) {
    impactEvents.length = 0
    const clampedDt = Math.min(0.06, Math.max(0.001, dt || FIXED_DT))
    stateTime += clampedDt
    lastImpactStrength = Math.max(0, lastImpactStrength - clampedDt * 2.2)

    // Query surface right beneath pilot.
    const surfInfo = sampleSurface(anchorPos.x, anchorPos.z, anchorPos.y)
    lastSurface = surfInfo.surface || SURFACES.concrete

    // 1. NORMAL / STUMBLE / AIRBORNE (animation-led hybrid phase)
    if (state === CHAR_STATES.NORMAL || state === CHAR_STATES.STUMBLE || state === CHAR_STATES.LOSS_OF_SUPPORT || state === CHAR_STATES.AIRBORNE) {
      fallStage = state === CHAR_STATES.STUMBLE ? 'balance' : (state === CHAR_STATES.AIRBORNE || state === CHAR_STATES.LOSS_OF_SUPPORT ? 'falling' : 'none')
      ragdollBlend = Math.max(0, ragdollBlend - clampedDt * 4.5)
      rootPos.x = anchorPos.x; rootPos.y = anchorPos.y; rootPos.z = anchorPos.z
      rootYaw = anchorYaw

      if (!grounded) {
        if (state === CHAR_STATES.NORMAL || state === CHAR_STATES.STUMBLE) {
          fallPeakHeight = anchorPos.y
          enterState(CHAR_STATES.LOSS_OF_SUPPORT)
        } else if (state === CHAR_STATES.LOSS_OF_SUPPORT && stateTime > 0.10) {
          enterState(CHAR_STATES.AIRBORNE)
        }
        fallPeakHeight = Math.max(fallPeakHeight, anchorPos.y)
        syncPoseFromAnchor(anchorPos.x, anchorPos.y, anchorPos.z, anchorYaw, vel.x, vel.y, vel.z)
      } else {
        // Just touched ground from airborne drop!
        if (state === CHAR_STATES.AIRBORNE || state === CHAR_STATES.LOSS_OF_SUPPORT) {
          const dropH = Math.max(0, fallPeakHeight - anchorPos.y)
          const hSpd = Math.hypot(vel.x, vel.z)
          const impactSpd = Math.max(Math.abs(vel.y), dropH * 2.2)
          if (dropH > 3.1 || impactSpd > 10.2) {
            triggerFall(hSpd > 3.6 ? 'trip' : 'dive', {
              x: anchorPos.x, y: anchorPos.y, z: anchorPos.z, yaw: anchorYaw,
              vx: vel.x * 0.85, vy: Math.max(1.2, -vel.y * 0.12), vz: vel.z * 0.85,
              power: clamp(dropH / 4.2, 0.7, 1.45),
            })
            return getSnapshot()
          } else if (dropH > 1.2 || impactSpd > 5.4 || surfInfo.ny < lastSurface.slopeSlipCos) {
            enterState(CHAR_STATES.STUMBLE)
            stumbleStrength = clamp(dropH / 3.0 + (lastSurface.id === 'mud' ? 0.25 : 0), 0.35, 0.95)
          } else {
            enterState(CHAR_STATES.NORMAL)
            stumbleStrength = 0
          }
          fallPeakHeight = anchorPos.y
        }

        // Steep slope or slippery mud/sand triggers authentic dynamic stumble/slip!
        const slopeSteep = surfInfo.ny < lastSurface.slopeSlipCos
        const hSpd = Math.hypot(vel.x, vel.z)
        if (state === CHAR_STATES.NORMAL && slopeSteep && hSpd > 2.2 && surfInfo.ny < 0.82) {
          triggerFall('slip', {
            x: anchorPos.x, y: anchorPos.y, z: anchorPos.z, yaw: anchorYaw,
            vx: vel.x, vy: 0.6, vz: vel.z, dirX: surfInfo.nx, dirZ: surfInfo.nz, power: 0.85,
          })
          return getSnapshot()
        }
        if (state === CHAR_STATES.STUMBLE) {
          stumbleStrength = Math.max(0, stumbleStrength - clampedDt * 1.45)
          if (stumbleStrength <= 0.02 || stateTime > 0.72) {
            stumbleStrength = 0
            enterState(CHAR_STATES.NORMAL)
          }
        }
        syncPoseFromAnchor(anchorPos.x, anchorPos.y, anchorPos.z, anchorYaw, vel.x, vel.y, vel.z)
      }
      return getSnapshot()
    }

    // 2. RAGDOLL / IMPACT (physics-driven fixed-timestep simulation)
    if (state === CHAR_STATES.RAGDOLL || state === CHAR_STATES.IMPACT) {
      if (state === CHAR_STATES.RAGDOLL && fallStage === 'balance' && stateTime > 0.18) fallStage = 'falling'
      ragdollBlend = Math.min(1, ragdollBlend + clampedDt * 6.5)
      accum += clampedDt
      while (accum >= FIXED_DT) {
        stepRagdoll(FIXED_DT, sampleSurface, collideWall, wind)
        accum -= FIXED_DT
      }
      const pelvis = nodes[NODE_IDX.pelvis]
      const speed = Math.hypot(pelvis.vx, pelvis.vy, pelvis.vz)
      if (state === CHAR_STATES.IMPACT && stateTime > 0.25) {
        state = CHAR_STATES.RAGDOLL
        fallStage = sleeping ? 'settled' : 'falling'
        stateTime = 0
      }
      const minRest = wishStandUp ? 0.55 : 1.15
      if ((sleeping || speed < 0.45) && stateTime > minRest) {
        startRecovery()
      }
      return getSnapshot()
    }

    // 3. RECOVERY (context-sensitive stand-up blending smoothly back into NORMAL)
    if (state === CHAR_STATES.RECOVERY) {
      const recDur = recoveryKind === 'side' ? 0.92 : 1.08
      const u = smooth01(stateTime, 0, recDur)
      ragdollBlend = 1 - u
      const pelvis = nodes[NODE_IDX.pelvis]
      const sInfo = sampleSurface(pelvis.x, pelvis.z, pelvis.y)
      rootPos.x = pelvis.x
      rootPos.y = sInfo.y - (sInfo.surface?.sink ?? 0)
      rootPos.z = pelvis.z
      if (stateTime >= recDur) {
        ragdollBlend = 0
        stumbleStrength = 0
        syncPoseFromAnchor(rootPos.x, rootPos.y, rootPos.z, rootYaw)
        enterState(CHAR_STATES.NORMAL)
      }
      return getSnapshot()
    }

    return getSnapshot()
  }

  function getSnapshot() {
    return {
      state,
      stateTime,
      ragdollBlend,
      stumbleStrength,
      sleeping,
      recoveryKind,
      fallStage,
      lastImpactStrength,
      surface: lastSurface,
      rootPos: { x: rootPos.x, y: rootPos.y, z: rootPos.z },
      rootYaw,
      com: computeCoM(nodes),
      nodes,
      contacts,
      impactEvents,
      get isPhysicsActive() {
        return state === CHAR_STATES.RAGDOLL || state === CHAR_STATES.IMPACT || state === CHAR_STATES.RECOVERY
      },
    }
  }

  return {
    get state() { return state },
    get stateTime() { return stateTime },
    get ragdollBlend() { return ragdollBlend },
    get stumbleStrength() { return stumbleStrength },
    get sleeping() { return sleeping },
    get recoveryKind() { return recoveryKind },
    get fallStage() { return fallStage },
    get lastImpactStrength() { return lastImpactStrength },
    get surface() { return lastSurface },
    get rootPos() { return rootPos },
    get rootYaw() { return rootYaw },
    get nodes() { return nodes },
    get contacts() { return contacts },
    get impactEvents() { return impactEvents },
    get isPhysicsActive() {
      return state === CHAR_STATES.RAGDOLL || state === CHAR_STATES.IMPACT || state === CHAR_STATES.RECOVERY
    },
    reset,
    wake,
    applyImpulse,
    triggerStumble,
    triggerFall,
    update,
    getSnapshot,
    syncPoseFromAnchor,
  }
}
