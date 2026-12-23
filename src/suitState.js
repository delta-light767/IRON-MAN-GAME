// Central suit/pilot/vehicle state machine and pure armor assembly track math.
// Dependency-free so both browser runtime and Node unit tests import the exact same source.

export const SUIT_STATES = Object.freeze({
  FLYING: 'FLYING',
  GROUNDED: 'GROUNDED',
  EXITING: 'EXITING',
  UNSUITED: 'UNSUITED',
  ENTERING: 'ENTERING',
  DRIVING: 'DRIVING',
  AIRBORNE_DEPLOYMENT: 'AIRBORNE_DEPLOYMENT',
  GROUNDED_SUMMON: 'GROUNDED_SUMMON',
})

// Grounded Mark VII compressed suit summoning (`*` key while firmly on ground).
// Pod visibly flies in -> lands & mechanically unfolds -> hands off automatically
// to the existing `ENTERING` (SuitUp + helmet-closes-last) sequence with NO E press.
export const GROUNDED_SUMMON_FLY_DURATION = 1.25
export const GROUNDED_SUMMON_UNFOLD_DURATION = 0.55
export const GROUNDED_SUMMON_TOTAL_DURATION = GROUNDED_SUMMON_FLY_DURATION + GROUNDED_SUMMON_UNFOLD_DURATION
export const GROUNDED_SUMMON_LAND_DIST = 1.45

export const MAX_EXIT_SPEED = 4.5
export const SUIT_INTERACT_RADIUS = 3.8
export const VEHICLE_INTERACT_RADIUS = 4.6
export const PILOT_EXIT_DISTANCE = 1.50

// Time spent walking the pilot back from their standing spot into the open suit
// before the armor panels sweep seamlessly shut from their open positions.
export const ENTER_WALK_DURATION = 0.78

// Original AEGIS SuitUp track table (from src/assembly.js).
// [start, latch, dx, dy, dz, rx, ry, rz] in each joint's local frame.
export const ASSEMBLY_TRACKS = Object.freeze({
  calf:      [.03, .48,  .07,  -.12,   .19,   .27,  .25, -.17],
  shin:      [.10, .56,  .11,  -.11,  -.23,  -.33, -.23,  .11],
  cap:       [.26, .64,  .04,  -.09,  -.22,  -.48,  .06,    0],
  thighBack: [.21, .66, .135,   .01,   .17,   .13,  .35, -.19],
  thigh:     [.28, .75,  .19,   .07,  -.21,   .04, -.26, -.21],
  waist0:    [.39, .82,  .16,  -.10,  -.18,   .19, -.32, -.05],
  waist1:    [.45, .87,  .17,  -.07,  -.20,   .18, -.34, -.03],
  waist2:    [.51, .92,  .18,  -.04,  -.22,   .16, -.36,    0],
  wrist:     [.59, .98,  .14,  -.04,  -.15,  -.17, -.48,  .17],
  wristBack: [.62, 1.03, .15,  -.03,   .16,   .17,  .48,  .17],
  rear:      [.69, 1.11, .12,   .08,   .28,  -.26,  .31, -.14],
  shoulder:  [.76, 1.22, .264,  .17,  .064,   .34,  .32, -.67],
  chest:     [.96, 1.38, .26,  .019,  -.26,   .17, -.45, -.24],
  core:      [1.23, 1.56,  0, -.015,  -.24,   .03,    0,    0],
  mask:      [1.57, 1.98,  0,     0,     0,     0,    0,    0],
  eyes:      [1.57, 1.98,  0,     0,     0,     0,    0,    0],
})

// Dedicated SuitOut timeline: opens from helmet/visor & chest outward down to legs,
// and STAYS OPEN at k = 0.92..1.0 so the parked armor never slams shut.
// (A naive reverse of SuitUp would close panels shut at t = 0.38 -> 0!)
export const SUIT_OUT_WINDOWS = Object.freeze({
  eyes:      [0.02, 0.34, 0.96],
  mask:      [0.04, 0.42, 0.98],
  core:      [0.14, 0.50, 0.94],
  chest:     [0.20, 0.68, 1.00],
  shoulder:  [0.28, 0.76, 0.98],
  rear:      [0.34, 0.80, 0.95],
  wrist:     [0.42, 0.86, 0.94],
  wristBack: [0.44, 0.88, 0.94],
  waist2:    [0.52, 0.96, 0.92],
  waist1:    [0.55, 0.99, 0.92],
  waist0:    [0.58, 1.02, 0.92],
  thigh:     [0.64, 1.08, 0.92],
  thighBack: [0.66, 1.10, 0.92],
  cap:       [0.72, 1.14, 0.92],
  shin:      [0.76, 1.18, 0.92],
  calf:      [0.78, 1.22, 0.92],
})

export const SUIT_OUT_OPEN_HOLD = 1.15
export const SUIT_OUT_DURATION = 1.98
export const SUIT_OUT_LATCHES = Object.freeze([0.04, 0.22, 0.36, 0.52, 0.68, 0.86, 1.04, 1.20])

// Dedicated SuitClose timeline for in-world re-entry: closes each panel directly
// from its exact SUIT_OUT_WINDOWS open hold value bottom-to-top (legs -> waist ->
// arms -> shoulders -> chest -> Arc core -> visor/eyes) with ZERO snap-shut pop.
export const SUIT_CLOSE_WINDOWS = Object.freeze({
  calf:      [0.02, 0.44],
  shin:      [0.06, 0.48],
  cap:       [0.14, 0.54],
  thighBack: [0.18, 0.60],
  thigh:     [0.24, 0.66],
  waist0:    [0.36, 0.76],
  waist1:    [0.40, 0.80],
  waist2:    [0.44, 0.84],
  wrist:     [0.52, 0.90],
  wristBack: [0.54, 0.92],
  rear:      [0.62, 1.02],
  shoulder:  [0.70, 1.12],
  chest:     [0.86, 1.28],
  core:      [1.06, 1.40],
  mask:      [1.24, 1.62],
  eyes:      [1.28, 1.62],
})
export const SUIT_CLOSE_DURATION = 1.72
export const SUIT_CLOSE_LATCHES = Object.freeze([0.06, 0.24, 0.42, 0.62, 0.80, 1.02, 1.24, 1.50])

// Dedicated Airborne Suit Deployment (`*` key) — 9-stage coordinated assembly:
//   prep (0..0.45s): lift & rotate into horizontal flight pose
//   back (asm 0.02..0.72): main dorsal back structure from behind (+Z)
//   shoulders (asm 0.48..1.16): pauldrons from outer lateral flanks (±X)
//   chest (asm 0.78..1.48): pectoral plates sweep front-lateral; core straight -Z (x=0)
//   arms (asm 1.10..1.76): gauntlets wrap laterally along extended forearms (±X)
//   waist (asm 1.38..1.98): abdominal/flank segments wrap front-lateral (±X)
//   legs (asm 1.62..2.38): ipsilateral thigh/knee/shin/calf plates, zero midline crossing
//   helmet (asm 2.28..2.88): faceplate & eyes close LAST via temple hinge (x=0)
//   locking (asm 2.88..3.15): final lock flash + energy ramp
//   takeoff (3.60..4.40s): thrust ignition & seamless handoff to FLYING
export const DEPLOY_POSE_DURATION = 0.65
export const DEPLOY_ASSEMBLE_START = 0.45
export const DEPLOY_ASSEMBLE_DURATION = 3.15
export const DEPLOY_TAKEOFF_DURATION = 0.80
export const DEPLOY_TOTAL_DURATION = DEPLOY_ASSEMBLE_START + DEPLOY_ASSEMBLE_DURATION + DEPLOY_TAKEOFF_DURATION
export const DEPLOY_LATCHES = Object.freeze([0.48, 0.96, 1.44, 1.88, 2.24, 2.66, 3.04, 3.34, 3.52])

export const DEPLOY_STAGES = Object.freeze([
  'prep', 'back', 'shoulders', 'chest', 'arms', 'waist', 'legs', 'helmet', 'locking', 'takeoff',
])

export const DEPLOY_STAGE_TIMING = Object.freeze({
  prep:      Object.freeze([0.00, 0.45]),
  back:      Object.freeze([0.02, 0.72]),
  shoulders: Object.freeze([0.42, 1.12]),
  chest:     Object.freeze([0.74, 1.44]),
  arms:      Object.freeze([1.06, 1.72]),
  waist:     Object.freeze([1.34, 1.94]),
  legs:      Object.freeze([1.58, 2.30]),
  helmet:    Object.freeze([2.06, 2.74]),
  locking:   Object.freeze([2.74, 3.15]),
  takeoff:   Object.freeze([DEPLOY_ASSEMBLE_START + DEPLOY_ASSEMBLE_DURATION, DEPLOY_TOTAL_DURATION]),
})

// Authoritative mapping of real AEGIS stage() IDs (verified in src/hero.js).
export const DEPLOY_COMPONENT_MAP = Object.freeze({
  rear:      Object.freeze({ joint: 'spine', stage: 'back',      center: true,  approach: 'rear' }),
  shoulder:  Object.freeze({ joint: 'guard', stage: 'shoulders', center: false, approach: 'lateral' }),
  chest:     Object.freeze({ joint: 'spine', stage: 'chest',     center: false, approach: 'front-lateral' }),
  core:      Object.freeze({ joint: 'spine', stage: 'chest',     center: true,  approach: 'front' }),
  wrist:     Object.freeze({ joint: 'elbow', stage: 'arms',      center: false, approach: 'lateral-front' }),
  wristBack: Object.freeze({ joint: 'elbow', stage: 'arms',      center: false, approach: 'lateral-rear' }),
  waist0:    Object.freeze({ joint: 'spine', stage: 'waist',     center: false, approach: 'front-lateral' }),
  waist1:    Object.freeze({ joint: 'spine', stage: 'waist',     center: false, approach: 'front-lateral' }),
  waist2:    Object.freeze({ joint: 'spine', stage: 'waist',     center: false, approach: 'front-lateral' }),
  thigh:     Object.freeze({ joint: 'thigh', stage: 'legs',      center: false, approach: 'front-lateral' }),
  thighBack: Object.freeze({ joint: 'thigh', stage: 'legs',      center: false, approach: 'rear-lateral' }),
  cap:       Object.freeze({ joint: 'knee',  stage: 'legs',      center: false, approach: 'front-lateral' }),
  shin:      Object.freeze({ joint: 'knee',  stage: 'legs',      center: false, approach: 'front-lateral' }),
  calf:      Object.freeze({ joint: 'knee',  stage: 'legs',      center: false, approach: 'rear-lateral' }),
  mask:      Object.freeze({ joint: 'head',  stage: 'helmet',    center: true,  approach: 'above-front' }),
  eyes:      Object.freeze({ joint: 'head',  stage: 'helmet',    center: true,  approach: 'above-front' }),
})

// Each track: [start, arrive, lock, dx, dy, dz, rx, ry, rz, bowX, bowY, bowZ]
// Expressed in the owning joint's local frame (facing -Z, +Y headward, +X right).
// Paired pieces multiply dx/bowX/ry/rz by actual panel `side` (-1 left, +1 right).
// Center pieces (`side === 0`: core, mask, eyes, center rear) stay strictly at x = 0.
export const DEPLOY_TRACKS = Object.freeze({
  // Stage 2: Main back structure & dorsal rig from behind (+Z)
  rear:      [0.02, 0.56, 0.72,  0.42,  0.18,  2.65, -0.34,  0.18, -0.10,  0.22,  0.28,  0.42],
  // Stage 3: Shoulder pauldrons from outer high lateral flanks (±X, +Y)
  shoulder:  [0.42, 0.94, 1.12,  2.05,  0.58,  0.95,  0.30,  0.32, -0.68,  0.52,  0.42,  0.20],
  // Stage 4: Chest pectoral plates wrap front-lateral; Arc core straight from front (-Z)
  chest:     [0.74, 1.22, 1.42,  1.45,  0.12, -1.65,  0.18, -0.44, -0.22,  0.58,  0.12, -0.38],
  core:      [0.92, 1.28, 1.44,  0.00,  0.06, -2.15,  0.08,  0.00,  0.00,  0.00,  0.18, -0.30],
  // Stage 5: Forearm gauntlets & bracers slide laterally along outer arms (±X)
  wrist:     [1.06, 1.50, 1.68,  1.85, -0.12, -0.78, -0.22, -0.42,  0.26,  0.48,  0.06, -0.28],
  wristBack: [1.10, 1.54, 1.72,  1.90, -0.10,  0.86,  0.22,  0.42,  0.22,  0.48,  0.06,  0.28],
  // Stage 6: Abdominal & waist flanks wrap around from front-lateral
  waist0:    [1.34, 1.70, 1.86,  1.18, -0.18, -1.25,  0.20, -0.36, -0.16,  0.44, -0.05, -0.26],
  waist1:    [1.38, 1.74, 1.90,  1.24, -0.10, -1.32,  0.18, -0.38, -0.14,  0.46,  0.00, -0.28],
  waist2:    [1.42, 1.78, 1.94,  1.30, -0.04, -1.38,  0.16, -0.40, -0.12,  0.48,  0.04, -0.30],
  // Stage 7: Ipsilateral legs (front plates stay -Z, rear plates stay +Z, zero midline crossing)
  thigh:     [1.58, 1.96, 2.12,  1.35, -0.25, -1.35,  0.14, -0.32, -0.20,  0.50,  0.00, -0.34],
  thighBack: [1.62, 2.00, 2.16,  1.35, -0.20,  1.45,  0.20,  0.34, -0.18,  0.50,  0.00,  0.34],
  cap:       [1.70, 2.06, 2.22,  0.98, -0.35, -1.52, -0.42,  0.12,  0.16,  0.38, -0.06, -0.32],
  shin:      [1.74, 2.10, 2.26,  1.10, -0.58, -1.58, -0.34, -0.26,  0.26,  0.44, -0.08, -0.34],
  calf:      [1.78, 2.14, 2.30,  1.05, -0.62,  1.62,  0.32,  0.26, -0.28,  0.44, -0.08,  0.34],
  // Stage 8: Helmet faceplate visor & eyes strictly centered (x=0), closing LAST via temple hinge
  mask:      [2.06, 2.52, 2.74,  0.00,  0.95, -1.48, -0.18,  0.00,  0.00,  0.00,  0.34, -0.28],
  eyes:      [2.06, 2.52, 2.74,  0.00,  0.95, -1.48, -0.18,  0.00,  0.00,  0.00,  0.34, -0.28],
})

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth01 = (x, a, b) => {
  const u = clamp01((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}

// Exact original AEGIS SuitUp opening factor `k` (matches src/assembly.js).
export function suitUpTrackK(id, t) {
  const tr = ASSEMBLY_TRACKS[id]
  if (!tr) return 0
  const [start, end] = tr
  const a = smooth01(t, 0, 0.38)
  const u = clamp01((t - start) / (end - start))
  return a * (1 - u * u * (2.25 - 1.25 * u)) + 0.024 * Math.sin(clamp01((t - end) / 0.085) * Math.PI)
}

// Dedicated SuitOut opening factor `k`: monotonically rises to `hold` and remains open.
export function suitOutTrackK(id, t) {
  const win = SUIT_OUT_WINDOWS[id]
  if (!win) return 0
  if (t <= 0) return 0
  const [start, end, hold] = win
  if (t >= end) return hold
  const u = smooth01(t, start, end)
  return hold * (u + 0.03 * Math.sin(u * Math.PI))
}

// Smoothly closes panels directly from their exact SUIT_OUT_WINDOWS open position
// down to 0 with a crisp subtle mechanical latch beat as each socket locks home.
export function suitCloseTrackK(id, t) {
  const openWin = SUIT_OUT_WINDOWS[id]
  const closeWin = SUIT_CLOSE_WINDOWS[id]
  if (!openWin || !closeWin) return 0
  const hold = openWin[2]
  if (t <= 0) return hold
  const [start, end] = closeWin
  if (t >= end + 0.085) return 0
  if (t <= start) return hold
  const u = smooth01(t, start, end)
  const beat = t > end ? 0.024 * Math.sin(clamp01((t - end) / 0.085) * Math.PI) : 0
  return hold * (1 - u) + beat
}

// Pure incoming trajectory for Airborne Suit Deployment.
// Applies smooth ease-out swoop PLUS an outward radial bow (sin(u*PI)) so panels
// sweep cleanly around the pilot's body envelope instead of cutting straight through.
export function suitDeployTrack(id, t) {
  const tr = DEPLOY_TRACKS[id]
  const stage = DEPLOY_COMPONENT_MAP[id]?.stage ?? 'back'
  if (!tr) return { visible: t >= 1.5, k: 0, dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0, arc: 0, stage, locked: t >= 1.5 }
  const [start, arrive, lock, fx, fy, fz, frx, fry, frz, bowX = 0, bowY = 0, bowZ = 0] = tr
  if (t < start) return { visible: false, k: 1, dx: fx, dy: fy, dz: fz, rx: frx, ry: fry, rz: frz, arc: 0, stage, locked: false }
  if (t >= lock + 0.08) return { visible: true, k: 0, dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0, arc: 0, stage, locked: true }

  // Continuous overlapping translation/rotation swoop with zero mid-travel pause:
  // panel glides straight into its hinge socket while hinge k begins closing smoothly
  // during the final 35% of the approach so movement never freezes between arrive and lock.
  const uAll = clamp01((t - start) / Math.max(0.001, lock - start))
  const uFly = clamp01((t - start) / Math.max(0.001, arrive - start))
  const eFly = smooth01(uFly, 0, 1)
  const rem = 1 - eFly
  const sBow = Math.sin(uFly * Math.PI)
  const uClose = smooth01(uAll, 0.42, 1.0)
  const beat = t > lock ? 0.018 * Math.sin(clamp01((t - lock) / 0.08) * Math.PI) : 0
  return {
    visible: true,
    k: (1 - uClose) + beat,
    dx: fx * rem + bowX * sBow,
    dy: fy * rem + bowY * sBow,
    dz: fz * rem + bowZ * sBow,
    rx: frx * rem,
    ry: fry * rem,
    rz: frz * rem,
    arc: sBow * Math.hypot(bowX, bowY, bowZ),
    stage,
    locked: t >= lock,
  }
}

export function getDeployStage(transitionTime) {
  if (transitionTime < 0) return 'none'
  if (transitionTime < DEPLOY_ASSEMBLE_START) return 'prep'
  const asmT = transitionTime - DEPLOY_ASSEMBLE_START
  if (asmT >= DEPLOY_ASSEMBLE_DURATION) return 'takeoff'
  if (asmT >= DEPLOY_STAGE_TIMING.locking[0]) return 'locking'
  if (asmT >= DEPLOY_STAGE_TIMING.helmet[0]) return 'helmet'
  if (asmT >= DEPLOY_STAGE_TIMING.legs[0]) return 'legs'
  if (asmT >= DEPLOY_STAGE_TIMING.waist[0]) return 'waist'
  if (asmT >= DEPLOY_STAGE_TIMING.arms[0]) return 'arms'
  if (asmT >= DEPLOY_STAGE_TIMING.chest[0]) return 'chest'
  if (asmT >= DEPLOY_STAGE_TIMING.shoulders[0]) return 'shoulders'
  return 'back'
}

export function distXZ(a, b) {
  return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0))
}

// Pilot steps cleanly forward (-Z in AEGIS suit-local frame) out of the opened armor.
export function suitExitSpot(anchor, dist = PILOT_EXIT_DISTANCE) {
  const yaw = anchor.yaw || 0
  return {
    x: anchor.x - Math.sin(yaw) * dist,
    y: anchor.y,
    z: anchor.z - Math.cos(yaw) * dist,
    yaw,
  }
}

// Strict ground check for grounded `*` compressed suit summoning.
// Returns true ONLY when the unsuited pilot is genuinely standing still/walking on solid ground.
export function isGenuinelyGrounded({
  state,
  grounded = false,
  vy = 0,
  heightAbove = 0,
  motionState = 'GROUNDED',
  inVehicle = false,
  onVehicle = false,
  climbing = false,
  physicsActive = false,
  sitting = false,
  talking = false,
} = {}) {
  if (state !== SUIT_STATES.UNSUITED) return false
  if (!grounded || inVehicle || onVehicle || climbing || physicsActive || sitting || talking) return false
  if (motionState !== 'GROUNDED') return false
  if (Math.abs(vy) > 0.85) return false
  if (heightAbove > 0.48) return false
  return true
}

// Pure flight-path evaluation for the incoming compressed Mark VII suit pod.
// Smooth curved arc descending with visible banking/pitching & braking thrust flare.
export function sampleCompressedArrival(t, start, target) {
  const u = clamp01(t / Math.max(0.001, GROUNDED_SUMMON_FLY_DURATION))
  // Smooth ease-in-out approach that remains visibly readable throughout flight.
  const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
  const arcY = Math.sin(u * Math.PI) * 3.2
  const x = start.x + (target.x - start.x) * e
  const z = start.z + (target.z - start.z) * e
  const y = start.y + (target.y + 0.55 - start.y) * Math.pow(u, 0.82) + arcY * (1 - u)
  const pitch = (1 - smooth01(u, 0.58, 1.0)) * 0.62
  const roll = Math.sin(u * Math.PI) * 0.14
  const thrust = u < 0.72 ? 0.92 : Math.max(0, 1 - (u - 0.72) / 0.28) * 1.15
  const unfold = t <= GROUNDED_SUMMON_FLY_DURATION
    ? 0
    : smooth01(t - GROUNDED_SUMMON_FLY_DURATION, 0, GROUNDED_SUMMON_UNFOLD_DURATION)
  const landed = t >= GROUNDED_SUMMON_FLY_DURATION
  return {
    x,
    y: landed ? target.y + 0.55 : y,
    z,
    pitch: landed ? 0 : pitch,
    roll: landed ? 0 : roll,
    thrust: landed ? Math.max(0, 1 - unfold * 2.2) : thrust,
    unfold,
    landed,
    u,
  }
}

export function createSuitState() {
  let state = SUIT_STATES.FLYING
  let transitionTime = 0
  let helmetView = false
  let vehicleId = null
  const enterStart = { x: 0, y: 0, z: 0, yaw: 0 }
  const anchor = {
    exists: false,
    occupied: true,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    suitIndex: 0,
    openTime: 0,
  }

  function reset() {
    state = SUIT_STATES.FLYING
    transitionTime = 0
    helmetView = false
    vehicleId = null
    anchor.exists = false
    anchor.occupied = true
    anchor.openTime = 0
  }

  function syncFlight(flying, landed) {
    if (state !== SUIT_STATES.FLYING && state !== SUIT_STATES.GROUNDED) return state
    state = flying || !landed ? SUIT_STATES.FLYING : SUIT_STATES.GROUNDED
    return state
  }

  function canExit({ flying, landed, speed = 0, busy = false, holding = false, diving = false, riding = false, dead = false } = {}) {
    if (state !== SUIT_STATES.GROUNDED) return false
    if (flying || !landed || diving || riding || dead || busy || holding) return false
    return speed <= MAX_EXIT_SPEED
  }

  function beginExit(pos, yaw, suitIndex, guards) {
    if (!canExit(guards)) return false
    anchor.exists = true
    anchor.occupied = false
    anchor.x = pos.x
    anchor.y = pos.y
    anchor.z = pos.z
    anchor.yaw = yaw
    anchor.suitIndex = suitIndex
    anchor.openTime = 0
    helmetView = false
    transitionTime = 0
    state = SUIT_STATES.EXITING
    return true
  }

  function advanceExit(dt) {
    if (state !== SUIT_STATES.EXITING) return false
    transitionTime = Math.min(SUIT_OUT_DURATION, transitionTime + Math.max(0, dt))
    anchor.openTime = transitionTime
    if (transitionTime >= SUIT_OUT_DURATION) {
      anchor.openTime = SUIT_OUT_OPEN_HOLD + 0.4
      state = SUIT_STATES.UNSUITED
      return true
    }
    return false
  }

  function canEnter(pilotPos, radius = SUIT_INTERACT_RADIUS) {
    if (state !== SUIT_STATES.UNSUITED || !anchor.exists || anchor.occupied) return false
    return distXZ(pilotPos, anchor) <= radius
  }

  function beginEnter(pilotPos, pilotYaw = anchor.yaw, radius = SUIT_INTERACT_RADIUS) {
    if (!canEnter(pilotPos, radius)) return false
    enterStart.x = pilotPos.x
    enterStart.y = pilotPos.y
    enterStart.z = pilotPos.z
    enterStart.yaw = pilotYaw
    transitionTime = 0
    state = SUIT_STATES.ENTERING
    return true
  }

  function advanceEnter(dt, assemblyDuration = SUIT_CLOSE_DURATION, walkDuration = ENTER_WALK_DURATION) {
    if (state !== SUIT_STATES.ENTERING) return false
    const total = walkDuration + assemblyDuration
    transitionTime = Math.min(total, transitionTime + Math.max(0, dt))
    if (transitionTime >= total) {
      anchor.occupied = true
      anchor.openTime = 0
      transitionTime = 0
      state = SUIT_STATES.GROUNDED
      return true
    }
    return false
  }

  function enterVehicle(id) {
    if (state !== SUIT_STATES.UNSUITED || !id) return false
    vehicleId = id
    state = SUIT_STATES.DRIVING
    return true
  }

  function exitVehicle() {
    if (state !== SUIT_STATES.DRIVING) return null
    const id = vehicleId
    vehicleId = null
    state = SUIT_STATES.UNSUITED
    return id
  }

  function parkAt(pilotPos, pilotYaw = anchor.yaw, suitIndex = anchor.suitIndex) {
    if (state !== SUIT_STATES.GROUNDED) return false
    anchor.exists = true
    anchor.occupied = false
    anchor.x = pilotPos.x
    anchor.y = pilotPos.y
    anchor.z = pilotPos.z
    anchor.yaw = pilotYaw
    anchor.suitIndex = suitIndex
    anchor.openTime = 1.0
    helmetView = false
    transitionTime = 0
    state = SUIT_STATES.UNSUITED
    return true
  }

  function canDeploy() {
    return state === SUIT_STATES.UNSUITED && !vehicleId
  }

  function beginDeploy(pilotPos, pilotYaw, suitIndex = anchor.suitIndex) {
    if (!canDeploy()) return false
    anchor.exists = true
    anchor.occupied = false
    anchor.x = pilotPos.x
    anchor.y = pilotPos.y
    anchor.z = pilotPos.z
    anchor.yaw = pilotYaw
    anchor.suitIndex = suitIndex
    anchor.openTime = 0
    enterStart.x = pilotPos.x
    enterStart.y = pilotPos.y
    enterStart.z = pilotPos.z
    enterStart.yaw = pilotYaw
    helmetView = false
    transitionTime = 0
    state = SUIT_STATES.AIRBORNE_DEPLOYMENT
    return true
  }

  function beginGroundedSummon(pilotPos, pilotYaw, landPos, suitIndex = anchor.suitIndex) {
    if (!canDeploy()) return false
    anchor.exists = true
    anchor.occupied = false
    anchor.x = landPos.x
    anchor.y = landPos.y
    anchor.z = landPos.z
    anchor.yaw = pilotYaw
    anchor.suitIndex = suitIndex
    anchor.openTime = 0
    enterStart.x = pilotPos.x
    enterStart.y = pilotPos.y
    enterStart.z = pilotPos.z
    enterStart.yaw = pilotYaw
    helmetView = false
    transitionTime = 0
    state = SUIT_STATES.GROUNDED_SUMMON
    return true
  }

  function advanceGroundedSummon(dt) {
    if (state !== SUIT_STATES.GROUNDED_SUMMON) return false
    transitionTime = Math.min(GROUNDED_SUMMON_TOTAL_DURATION, transitionTime + Math.max(0, dt))
    if (transitionTime >= GROUNDED_SUMMON_FLY_DURATION) {
      const unfoldU = smooth01(transitionTime - GROUNDED_SUMMON_FLY_DURATION, 0, GROUNDED_SUMMON_UNFOLD_DURATION)
      anchor.openTime = unfoldU * (SUIT_OUT_OPEN_HOLD + 0.4)
    }
    if (transitionTime >= GROUNDED_SUMMON_TOTAL_DURATION) {
      // Automatically hand off to the existing open-suit ENTERING/SuitUp sequence!
      anchor.openTime = SUIT_OUT_OPEN_HOLD + 0.4
      transitionTime = 0
      state = SUIT_STATES.ENTERING
      return true
    }
    return false
  }

  function advanceDeploy(dt) {
    if (state !== SUIT_STATES.AIRBORNE_DEPLOYMENT) return false
    transitionTime = Math.min(DEPLOY_TOTAL_DURATION, transitionTime + Math.max(0, dt))
    if (transitionTime >= DEPLOY_TOTAL_DURATION) {
      anchor.occupied = true
      anchor.openTime = 0
      transitionTime = 0
      state = SUIT_STATES.FLYING
      return true
    }
    return false
  }

  function toggleHelmet() {
    if (state !== SUIT_STATES.FLYING && state !== SUIT_STATES.GROUNDED) {
      helmetView = false
      return false
    }
    helmetView = !helmetView
    return helmetView
  }

  function recover() {
    if (state === SUIT_STATES.EXITING) {
      anchor.occupied = false
      anchor.openTime = SUIT_OUT_OPEN_HOLD + 0.4
      state = SUIT_STATES.UNSUITED
      transitionTime = 0
    } else if (state === SUIT_STATES.ENTERING) {
      anchor.occupied = true
      anchor.openTime = 0
      state = SUIT_STATES.GROUNDED
      transitionTime = 0
    } else if (state === SUIT_STATES.AIRBORNE_DEPLOYMENT || state === SUIT_STATES.GROUNDED_SUMMON) {
      anchor.occupied = false
      anchor.openTime = SUIT_OUT_OPEN_HOLD + 0.4
      state = SUIT_STATES.UNSUITED
      transitionTime = 0
    } else if (state === SUIT_STATES.DRIVING && !vehicleId) {
      state = SUIT_STATES.UNSUITED
    }
    return state
  }

  return {
    get state() { return state },
    get transitionTime() { return transitionTime },
    get enterSuitTime() {
      return state === SUIT_STATES.ENTERING ? transitionTime - ENTER_WALK_DURATION : -1
    },
    get enterWalkProgress() {
      if (state !== SUIT_STATES.ENTERING) return 0
      return smooth01(transitionTime, 0, ENTER_WALK_DURATION)
    },
    get enterStart() { return enterStart },
    get helmetView() { return helmetView },
    get vehicleId() { return vehicleId },
    get anchor() { return anchor },
    get deployPoseProgress() {
      if (state !== SUIT_STATES.AIRBORNE_DEPLOYMENT) return 0
      return smooth01(transitionTime, 0, DEPLOY_POSE_DURATION)
    },
    get deployAssembleTime() {
      if (state !== SUIT_STATES.AIRBORNE_DEPLOYMENT) return -1
      return transitionTime - DEPLOY_ASSEMBLE_START
    },
    get deployTakeoffProgress() {
      if (state !== SUIT_STATES.AIRBORNE_DEPLOYMENT) return 0
      const start = DEPLOY_ASSEMBLE_START + DEPLOY_ASSEMBLE_DURATION
      return smooth01(transitionTime, start, DEPLOY_TOTAL_DURATION)
    },
    get deployStage() {
      return state === SUIT_STATES.AIRBORNE_DEPLOYMENT ? getDeployStage(transitionTime) : 'none'
    },
    get inSuit() { return state === SUIT_STATES.FLYING || state === SUIT_STATES.GROUNDED },
    get isTransitioning() {
      return state === SUIT_STATES.EXITING || state === SUIT_STATES.ENTERING || state === SUIT_STATES.AIRBORNE_DEPLOYMENT || state === SUIT_STATES.GROUNDED_SUMMON
    },
    reset,
    syncFlight,
    canExit,
    beginExit,
    advanceExit,
    canEnter,
    beginEnter,
    advanceEnter,
    canDeploy,
    beginDeploy,
    advanceDeploy,
    beginGroundedSummon,
    advanceGroundedSummon,
    enterVehicle,
    exitVehicle,
    parkAt,
    toggleHelmet,
    recover,
  }
}
