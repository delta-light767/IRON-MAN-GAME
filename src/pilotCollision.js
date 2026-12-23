// Pure swept capsule collision solver for walking, falling, and recovering pilots.
// Zero Three.js dependencies so both browser runtime and Node unit tests execute
// the exact same continuous collision detection (CCD) & wall-slide math.

export const PILOT_RADIUS = 0.40
export const PILOT_HEIGHT = 1.88
export const MAX_SWEEP_STEP = 0.22 // substeps prevent tunnelling through thin walls

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

// Resolve a 2D circle (x, z, r) against an axis-aligned rectangle (minX..maxX, minZ..maxZ).
// Returns contact normal (nx, nz) and penetration depth, or null if clear.
export function resolveCircleAABB(px, pz, r, box) {
  const cx = clamp(px, box.minX, box.maxX)
  const cz = clamp(pz, box.minZ, box.maxZ)
  const dx = px - cx
  const dz = pz - cz
  const d2 = dx * dx + dz * dz
  if (d2 >= r * r) return null

  if (d2 > 1e-8) {
    const d = Math.sqrt(d2)
    return { nx: dx / d, nz: dz / d, pen: r - d }
  }
  // Inside rectangle: push out via nearest face so character never gets trapped.
  const dl = px - box.minX
  const dr = box.maxX - px
  const dt = pz - box.minZ
  const db = box.maxZ - pz
  const m = Math.min(dl, dr, dt, db)
  if (m === dl) return { nx: -1, nz: 0, pen: dl + r }
  if (m === dr) return { nx: 1, nz: 0, pen: dr + r }
  if (m === dt) return { nx: 0, nz: -1, pen: dt + r }
  return { nx: 0, nz: 1, pen: db + r }
}

// Resolve a 2D circle (x, z, r) against an oriented vehicle rectangle (cx, cz, yaw, halfW, halfL).
export function resolveCircleOBB(px, pz, r, obb) {
  const sin = Math.sin(obb.yaw || 0)
  const cos = Math.cos(obb.yaw || 0)
  const rx = px - obb.x
  const rz = pz - obb.z
  // World -> vehicle local (rotation by -yaw around Y, matching Three.js -Z forward).
  const lx = rx * cos - rz * sin
  const lz = rx * sin + rz * cos

  const hw = obb.halfW ?? 1.02
  const hl = obb.halfL ?? 2.24
  const clx = clamp(lx, -hw, hw)
  const clz = clamp(lz, -hl, hl)
  const dx = lx - clx
  const dz = lz - clz
  const d2 = dx * dx + dz * dz
  if (d2 >= r * r) return null

  let lnx = 0, lnz = 0, pen = 0
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2)
    lnx = dx / d
    lnz = dz / d
    pen = r - d
  } else {
    const dl = lx + hw
    const dr = hw - lx
    const dt = lz + hl
    const db = hl - lz
    const m = Math.min(dl, dr, dt, db)
    if (m === dl) { lnx = -1; pen = dl + r }
    else if (m === dr) { lnx = 1; pen = dr + r }
    else if (m === dt) { lnz = -1; pen = dt + r }
    else { lnz = 1; pen = db + r }
  }
  // Vehicle local -> world normal.
  const nx = lnx * cos + lnz * sin
  const nz = -lnx * sin + lnz * cos
  return { nx, nz, pen }
}

// Multi-iteration capsule overlap solver against static AABBs, vehicles, and optional ray probe.
// Strips only the inward velocity component so diagonal walking glides smoothly along walls
// with zero jitter or snap-back.
export function resolveCapsuleAt(pos, vel, {
  radius = PILOT_RADIUS,
  height = PILOT_HEIGHT,
  aabbs = null,
  vehicles = null,
  ignoreVehicleId = null,
  rayWall = null,
  iters = 4,
} = {}) {
  let hitAny = false
  let lastNormal = null

  for (let iter = 0; iter < iters; iter++) {
    let iterHit = false

    // 1. Static building AABBs (Nova Coast + any registered solid boxes).
    if (aabbs) {
      for (let i = 0; i < aabbs.length; i++) {
        const b = aabbs[i]
        if (pos.y >= b.maxY + 0.05 || pos.y + height <= b.minY) continue
        const c = resolveCircleAABB(pos.x, pos.z, radius, b)
        if (!c) continue
        pos.x += c.nx * c.pen
        pos.z += c.nz * c.pen
        lastNormal = c
        hitAny = iterHit = true
        if (vel) {
          const vn = vel.x * c.nx + vel.z * c.nz
          if (vn < 0) {
            vel.x -= c.nx * vn
            vel.z -= c.nz * vn
          }
        }
      }
    }

    // 2. Parked & driven vehicles (oriented bounding boxes).
    if (vehicles) {
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i]
        if (v.occupied || (ignoreVehicleId && v.id === ignoreVehicleId)) continue
        if (pos.y > (v.y ?? 0) + 1.95 || pos.y + height < (v.y ?? 0)) continue
        const c = resolveCircleOBB(pos.x, pos.z, radius, {
          x: v.x,
          z: v.z,
          yaw: v.yaw,
          halfW: v.halfW ?? 1.02,
          halfL: v.halfL ?? 2.24,
        })
        if (!c) continue
        pos.x += c.nx * c.pen
        pos.z += c.nz * c.pen
        lastNormal = c
        hitAny = iterHit = true
        if (vel) {
          const vn = vel.x * c.nx + vel.z * c.nz
          if (vn < 0) {
            vel.x -= c.nx * vn
            vel.z -= c.nz * vn
          }
        }
      }
    }

    // 3. Optional scene ray sweep (AEGIS city destructible blocks & vertical walls).
    // Sample multiple body heights (shin, waist, chest) so thin ledges never slip through.
    if (rayWall && vel) {
      const hSpd = Math.hypot(vel.x, vel.z)
      if (hSpd > 0.02) {
        const dx = vel.x / hSpd
        const dz = vel.z / hSpd
        const probe = rayWall(pos.x, pos.y, pos.z, dx, dz, radius + 0.08, height)
        if (probe && probe.normalY < 0.6) {
          const push = Math.max(0, radius + 0.08 - probe.distance)
          if (push > 1e-4) {
            pos.x += probe.nx * push
            pos.z += probe.nz * push
            const vn = vel.x * probe.nx + vel.z * probe.nz
            if (vn < 0) {
              vel.x -= probe.nx * vn
              vel.z -= probe.nz * vn
            }
            lastNormal = { nx: probe.nx, nz: probe.nz, pen: push }
            hitAny = iterHit = true
          }
        }
      }
    }

    if (!iterHit) break
  }

  return hitAny ? lastNormal : null
}

// Continuous swept movement: substeps movement so fast sprints, jumps, or falls
// never tunnel through walls, thin structures, or corners.
export function moveCapsuleSwept(pos, vel, dt, opts = {}) {
  const safeDt = Math.max(0, Math.min(0.08, dt || 0))
  const totalDist = Math.hypot(vel.x * safeDt, vel.z * safeDt)
  const steps = Math.max(1, Math.min(8, Math.ceil(totalDist / MAX_SWEEP_STEP)))
  const subDt = safeDt / steps
  let contact = null

  for (let s = 0; s < steps; s++) {
    pos.x += vel.x * subDt
    pos.z += vel.z * subDt
    const c = resolveCapsuleAt(pos, vel, opts)
    if (c) contact = c
  }

  // Stationary push-out check (e.g., if a car stops against a standing pilot).
  if (steps === 1 && totalDist < 1e-4) {
    const c = resolveCapsuleAt(pos, vel, opts)
    if (c) contact = c
  }

  return contact
}

// Compute the world centers of a vehicle's front, center, and rear collision circles
// so bumper & corner collisions match its real rotated rectangle accurately.
export function vehicleFootprintCircles(x, z, yaw, halfW = 1.02, halfL = 2.24) {
  const sin = Math.sin(yaw || 0)
  const cos = Math.cos(yaw || 0)
  const r = Math.max(0.35, halfW)
  const span = Math.max(0, halfL - r)
  if (span < 0.08) {
    return [{ x, z, r }]
  }
  return [
    { x: x - sin * span, z: z - cos * span, r }, // front bumper
    { x, z, r },                                 // center
    { x: x + sin * span, z: z + cos * span, r }, // rear bumper
  ]
}

// Push a driven vehicle out of static building AABBs and all other vehicles so it stops
// solidly right in front of buildings and cars instead of clipping bumpers through them.
export function resolveVehicleFootprint(pos, yaw, halfW, halfL, {
  aabbs = null,
  vehicles = null,
  ignoreId = null,
  height = 1.85,
  iters = 4,
} = {}) {
  let hitAny = false
  let lastNormal = null
  const r = Math.max(0.35, halfW)

  for (let iter = 0; iter < iters; iter++) {
    let iterHit = false
    const circles = vehicleFootprintCircles(pos.x, pos.z, yaw, halfW, halfL)

    if (aabbs) {
      for (let ci = 0; ci < circles.length; ci++) {
        const cc = circles[ci]
        const ox = cc.x - pos.x
        const oz = cc.z - pos.z
        for (let i = 0; i < aabbs.length; i++) {
          const b = aabbs[i]
          if (pos.y >= b.maxY + 0.05 || pos.y + height <= b.minY) continue
          const hit = resolveCircleAABB(pos.x + ox, pos.z + oz, cc.r, b)
          if (!hit) continue
          pos.x += hit.nx * hit.pen
          pos.z += hit.nz * hit.pen
          lastNormal = hit
          hitAny = iterHit = true
        }
      }
    }

    if (vehicles) {
      for (let i = 0; i < vehicles.length; i++) {
        const other = vehicles[i]
        if (!other || (ignoreId && other.id === ignoreId)) continue
        if (Math.abs((pos.y ?? 0) - (other.y ?? 0)) > 2.0) continue
        const otherCircles = vehicleFootprintCircles(
          other.x,
          other.z,
          other.yaw,
          other.halfW ?? 1.02,
          other.halfL ?? 2.24,
        )
        const curCircles = vehicleFootprintCircles(pos.x, pos.z, yaw, halfW, halfL)
        for (let a = 0; a < curCircles.length; a++) {
          const ca = curCircles[a]
          const ox = ca.x - pos.x
          const oz = ca.z - pos.z
          for (let b = 0; b < otherCircles.length; b++) {
            const cb = otherCircles[b]
            const dx = (pos.x + ox) - cb.x
            const dz = (pos.z + oz) - cb.z
            const minD = ca.r + cb.r
            const d2 = dx * dx + dz * dz
            if (d2 >= minD * minD) continue
            const d = Math.sqrt(Math.max(1e-8, d2))
            const nx = d > 1e-4 ? dx / d : 1
            const nz = d > 1e-4 ? dz / d : 0
            const pen = minD - d
            pos.x += nx * pen
            pos.z += nz * pen
            lastNormal = { nx, nz, pen }
            hitAny = iterHit = true
          }
        }
      }
    }

    if (!iterHit) break
  }

  return hitAny ? { nx: lastNormal.nx, nz: lastNormal.nz, pen: lastNormal.pen, radius: r } : null
}

// Fast slab ray-vs-AABB array intersection for exterior/interior wall & door collision.
export function rayAABBs(aabbs, ox, oy, oz, dx, dy, dz, maxDist = 100, radius = 0) {
  let best = null
  let bestDist = maxDist
  for (let i = 0; i < aabbs.length; i++) {
    const c = aabbs[i]
    const minX = c.minX - radius, maxX = c.maxX + radius
    const minY = c.minY, maxY = c.maxY + radius
    const minZ = c.minZ - radius, maxZ = c.maxZ + radius
    let tmin = 0, tmax = bestDist
    let nx = 0, ny = 0, nz = 0
    let ok = true
    for (let ax = 0; ax < 3; ax++) {
      const o = ax === 0 ? ox : ax === 1 ? oy : oz
      const d = ax === 0 ? dx : ax === 1 ? dy : dz
      const lo = ax === 0 ? minX : ax === 1 ? minY : minZ
      const hi = ax === 0 ? maxX : ax === 1 ? maxY : maxZ
      if (Math.abs(d) < 1e-8) {
        if (o < lo || o > hi) { ok = false; break }
        continue
      }
      let t1 = (lo - o) / d
      let t2 = (hi - o) / d
      let sign = -1
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1 }
      if (t1 > tmin) { tmin = t1; nx = ax === 0 ? sign : 0; ny = ax === 1 ? sign : 0; nz = ax === 2 ? sign : 0 }
      tmax = Math.min(tmax, t2)
      if (tmin > tmax) { ok = false; break }
    }
    if (ok && tmin >= 0 && tmin < bestDist) {
      bestDist = tmin
      best = { distance: tmin, nx, ny, nz, box: c }
    }
  }
  return best
}
