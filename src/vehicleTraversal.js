// Pure vehicle surface metrics, climb detection, and continuous traversal math.
// Zero Three.js dependencies so browser runtime and Node unit tests share exact math.
// Dimensions match buildFallbackBody() in src/novaVehicles.js (local -Z = front bonnet, +Z = rear trunk).

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

function smooth01(u) {
  const t = clamp(u, 0, 1)
  return t * t * (3 - 2 * t)
}

export function getVehicleDeckMetrics(v) {
  const kind = v?.kind ?? 1
  if (kind === 5) {
    // Motorcycles are not climbable decks
    return { kind, halfW: 0.42, halfL: 1.05, bonnetY: 0.85, trunkY: 0.72, roofY: 0.85, cabinH: 0.3, roofHalfW: 0.3, roofHalfL: 0.5, cabinZMin: -0.4, cabinZMax: 0.4, isStationary: false }
  }
  const isTruck = kind === 4
  const hBody = kind === 3 || isTruck ? 0.78 : 0.62
  const len = isTruck ? 4.85 : kind === 3 ? 4.4 : 4.25
  const halfW = Math.max(isTruck ? 0.98 : 0.94, v?.halfW || 0)
  const halfL = Math.max(len * 0.5, v?.halfL || 0)
  const bonnetY = 0.52 + hBody
  const cabinLen = isTruck ? 1.65 : kind === 3 ? 2.65 : kind === 0 ? 1.85 : 2.18
  const cabinZ = isTruck ? -0.45 : kind === 3 ? 0.25 : 0.18
  const cabinH = kind === 3 || isTruck ? 0.68 : 0.52
  const cabinCenterY = 0.52 + hBody + (kind === 3 || isTruck ? 0.3 : 0.24)
  const roofY = cabinCenterY + (kind === 3 || isTruck ? 0.36 : 0.28) + 0.04
  const roofHalfW = 0.81
  const roofHalfL = (cabinLen - 0.12) * 0.5
  const cabinZMin = cabinZ - cabinLen * 0.5
  const cabinZMax = cabinZ + cabinLen * 0.5
  const speed = Math.abs(v?.speed || 0)
  return {
    kind,
    halfW,
    halfL,
    bonnetY,
    trunkY: isTruck ? 0.92 : bonnetY,
    roofY,
    cabinH,
    roofHalfW,
    roofHalfL,
    cabinZMin,
    cabinZMax,
    isStationary: speed < 0.6 && !v?.occupied,
  }
}

// World -> vehicle local frame (rotation by -yaw around Y).
export function worldToVehicleLocal(pos, v) {
  const sin = Math.sin(v.yaw || 0)
  const cos = Math.cos(v.yaw || 0)
  const rx = pos.x - v.x
  const rz = pos.z - v.z
  return {
    lx: rx * cos - rz * sin,
    ly: (pos.y ?? 0) - (v.y ?? 0),
    lz: rx * sin + rz * cos,
  }
}

// Vehicle local -> world frame (rotation by +yaw around Y).
export function vehicleLocalToWorld(lx, ly, lz, v) {
  const sin = Math.sin(v.yaw || 0)
  const cos = Math.cos(v.yaw || 0)
  return {
    x: v.x + lx * cos + lz * sin,
    y: (v.y ?? 0) + ly,
    z: v.z - lx * sin + lz * cos,
  }
}

// Exact continuous walkable surface height on top of the vehicle (relative to v.y).
// Smoothly ramps across windshield and rear window so the pilot walks continuously
// between bonnet, roof, and trunk with zero floating or geometry clipping.
export function surfaceHeightAtLocal(lx, lz, m) {
  const base = m.bonnetY
  const slope = 0.24
  if (Math.abs(lx) > m.halfW + 0.05 || Math.abs(lz) > m.halfL + 0.05) {
    return 0
  }
  if (lz >= m.cabinZMin && lz <= m.cabinZMax && Math.abs(lx) <= m.roofHalfW + 0.14) {
    return m.roofY
  }
  if (lz < m.cabinZMin && lz >= m.cabinZMin - slope) {
    const u = smooth01((lz - (m.cabinZMin - slope)) / slope)
    return base + (m.roofY - base) * u
  }
  if (lz > m.cabinZMax && lz <= m.cabinZMax + slope) {
    const u = smooth01(((m.cabinZMax + slope) - lz) / slope)
    return base + (m.roofY - base) * u
  }
  return base
}

// Detect whether the unsuited pilot is near an accessible edge of a stationary vehicle
// and return a safe climb plan without overlapping vehicle geometry.
export function detectVehicleClimb(pilotPos, v, maxEdgeDist = 1.85) {
  if (!v || v.occupied) return null
  const m = getVehicleDeckMetrics(v)
  if (!m.isStationary) return null
  const { lx, lz } = worldToVehicleLocal(pilotPos, v)
  const absX = Math.abs(lx)
  const absZ = Math.abs(lz)

  // Already outside max reach?
  if (absX > m.halfW + maxEdgeDist || absZ > m.halfL + maxEdgeDist) return null

  const dFront = Math.max(0, -m.halfL - lz)
  const dRear = Math.max(0, lz - m.halfL)
  const dLeft = Math.max(0, -m.halfW - lx)
  const dRight = Math.max(0, lx - m.halfW)
  const edgeDist = Math.hypot(Math.max(dFront, dRear), Math.max(dLeft, dRight))
  if (edgeDist > maxEdgeDist) return null

  // Choose the most accessible surface based on which side of the vehicle the pilot faces.
  const frontGap = Math.abs(lz + m.halfL)
  const rearGap = Math.abs(lz - m.halfL)
  const sideGap = Math.min(Math.abs(lx + m.halfW), Math.abs(lx - m.halfW))

  let label = 'CLIMB BONNET'
  let targetLx = clamp(lx, -m.roofHalfW * 0.72, m.roofHalfW * 0.72)
  let targetLz = -(m.halfL - 0.56)
  let startLx = targetLx
  let startLz = -(m.halfL + 0.52)
  let faceLocalYaw = 0 // facing +Z toward car? In Three.js -Z is forward, so facing +Z is PI
  let duration = 0.92

  if (frontGap <= rearGap && frontGap <= sideGap && absX <= m.halfW + 0.65) {
    label = 'CLIMB BONNET'
    targetLx = clamp(lx, -0.58, 0.58)
    targetLz = -(m.halfL - 0.58)
    startLx = targetLx
    startLz = -(m.halfL + 0.52)
    faceLocalYaw = Math.PI
    duration = 0.88
  } else if (rearGap <= sideGap && absX <= m.halfW + 0.65) {
    label = 'CLIMB TRUNK'
    targetLx = clamp(lx, -0.58, 0.58)
    targetLz = m.halfL - 0.44
    startLx = targetLx
    startLz = m.halfL + 0.52
    faceLocalYaw = 0
    duration = 0.90
  } else {
    // Side approach: climb cleanly onto the roof (or bonnet/trunk if standing past cabin).
    const sideSign = lx >= 0 ? 1 : -1
    const onCabin = lz >= m.cabinZMin - 0.15 && lz <= m.cabinZMax + 0.15
    label = onCabin ? 'CLIMB ROOF' : (lz < 0 ? 'CLIMB BONNET' : 'CLIMB TRUNK')
    targetLz = clamp(lz, -m.halfL + 0.52, m.halfL - 0.48)
    targetLx = onCabin ? sideSign * 0.36 : sideSign * 0.45
    startLx = sideSign * (m.halfW + 0.56)
    startLz = targetLz
    faceLocalYaw = sideSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5
    duration = onCabin ? 1.12 : 0.88
  }

  const targetLy = surfaceHeightAtLocal(targetLx, targetLz, m)
  return {
    vehicleId: v.id,
    label,
    kind: 'climbUp',
    duration,
    startLocal: { lx: clamp(lx, -(m.halfW + 1.1), m.halfW + 1.1), ly: 0, lz: clamp(lz, -(m.halfL + 1.1), m.halfL + 1.1) },
    standoffLocal: { lx: startLx, ly: 0, lz: startLz },
    targetLocal: { lx: targetLx, ly: targetLy, lz: targetLz },
    faceYaw: (v.yaw || 0) + faceLocalYaw,
    metrics: m,
  }
}

// Plan a smooth, foot-and-hand climb-down off the closest edge of the vehicle.
export function buildClimbDownPlan(pilotPos, v, groundAt) {
  const m = getVehicleDeckMetrics(v)
  const { lx, lz } = worldToVehicleLocal(pilotPos, v)
  const curLy = surfaceHeightAtLocal(lx, lz, m)

  const distFront = Math.abs(lz + m.halfL)
  const distRear = Math.abs(lz - m.halfL)
  const distLeft = Math.abs(lx + m.halfW)
  const distRight = Math.abs(lx - m.halfW)
  const minD = Math.min(distFront, distRear, distLeft, distRight)

  let endLx = lx, endLz = lz, faceLocalYaw = 0
  if (minD === distFront) {
    endLx = clamp(lx, -0.58, 0.58)
    endLz = -(m.halfL + 0.62)
    faceLocalYaw = 0
  } else if (minD === distRear) {
    endLx = clamp(lx, -0.58, 0.58)
    endLz = m.halfL + 0.62
    faceLocalYaw = Math.PI
  } else if (minD === distLeft) {
    endLx = -(m.halfW + 0.62)
    endLz = clamp(lz, -m.halfL + 0.45, m.halfL - 0.45)
    faceLocalYaw = Math.PI * 0.5
  } else {
    endLx = m.halfW + 0.62
    endLz = clamp(lz, -m.halfL + 0.45, m.halfL - 0.45)
    faceLocalYaw = -Math.PI * 0.5
  }

  const endWorld = vehicleLocalToWorld(endLx, 0, endLz, v)
  const groundY = groundAt ? groundAt(endWorld.x, endWorld.z) : (v.y ?? 0)
  return {
    vehicleId: v.id,
    label: 'CLIMB DOWN',
    kind: 'climbDown',
    duration: curLy > 1.5 ? 0.92 : 0.72,
    startLocal: { lx: clamp(lx, -m.halfW + 0.1, m.halfW - 0.1), ly: curLy, lz: clamp(lz, -m.halfL + 0.1, m.halfL - 0.1) },
    targetLocal: { lx: endLx, ly: groundY - (v.y ?? 0), lz: endLz },
    faceYaw: (v.yaw || 0) + faceLocalYaw,
    metrics: m,
  }
}

// Evaluate a continuous, arc-lifted climb trajectory (zero teleporting, hands clear edge before feet).
export function sampleClimbPose(plan, t, v) {
  const u = clamp(t / Math.max(0.01, plan.duration), 0, 1)
  const eHoriz = smooth01(clamp((u - 0.14) / 0.86, 0, 1))
  const eVert = plan.kind === 'climbUp'
    ? smooth01(clamp((u - 0.20) / 0.72, 0, 1))
    : smooth01(clamp((u - 0.18) / 0.76, 0, 1))

  const lx = plan.startLocal.lx + (plan.targetLocal.lx - plan.startLocal.lx) * eHoriz
  const lz = plan.startLocal.lz + (plan.targetLocal.lz - plan.startLocal.lz) * eHoriz
  const hopArc = Math.sin(u * Math.PI) * (plan.kind === 'climbUp' ? 0.18 : 0.14)
  const ly = plan.startLocal.ly + (plan.targetLocal.ly - plan.startLocal.ly) * eVert + hopArc
  const world = vehicleLocalToWorld(lx, ly, lz, v)
  return {
    x: world.x,
    y: world.y,
    z: world.z,
    yaw: plan.faceYaw,
    phase: u,
    mode: plan.kind,
    done: u >= 1,
  }
}
