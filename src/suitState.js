// Central suit/pilot/vehicle state machine and pure armor assembly track math.
// Dependency-free so both browser runtime and Node unit tests import the exact same source.

export const SUIT_STATES = Object.freeze({
  FLYING: 'FLYING',
  GROUNDED: 'GROUNDED',
  EXITING: 'EXITING',
  UNSUITED: 'UNSUITED',
  ENTERING: 'ENTERING',
  DRIVING: 'DRIVING',
})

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
    get inSuit() { return state === SUIT_STATES.FLYING || state === SUIT_STATES.GROUNDED },
    get isTransitioning() { return state === SUIT_STATES.EXITING || state === SUIT_STATES.ENTERING },
    reset,
    syncFlight,
    canExit,
    beginExit,
    advanceExit,
    canEnter,
    beginEnter,
    advanceEnter,
    enterVehicle,
    exitVehicle,
    toggleHelmet,
    recover,
  }
}
