// Pure helmet targeting, object classification, contextual alerts, and wireframe geometry math.
// Dependency-free so browser runtime and Node unit tests import the exact same code.

export function raySphereDistance(origin, dir, center, radius) {
  const ocx = origin.x - center.x
  const ocy = origin.y - center.y
  const ocz = origin.z - center.z
  const b = ocx * dir.x + ocy * dir.y + ocz * dir.z
  const c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius
  const disc = b * b - c
  if (disc < 0) return -1
  const t = -b - Math.sqrt(disc)
  if (t >= 0.4) return t
  const t2 = -b + Math.sqrt(disc)
  return t2 >= 0.4 ? t2 : -1
}

export function classifyHelmetTarget({ hit, vehicleHit, suitHit, maxRange = 280 }) {
  let best = null

  if (hit && hit.distance <= maxRange) {
    if (hit.meta && hit.meta.name) {
      best = {
        id: hit.meta.id || hit.meta.name,
        name: String(hit.meta.name).toUpperCase(),
        classification: hit.meta.classification || 'STRUCTURE',
        distance: hit.distance,
        recognized: true,
        interactable: false,
        dims: hit.meta.w && hit.meta.d && hit.meta.h
          ? { w: hit.meta.w, d: hit.meta.d, h: hit.meta.h }
          : null,
        detail: hit.meta.h ? `${hit.meta.w}×${hit.meta.d}×${hit.meta.h} m` : 'STRUCTURAL',
        point: hit.point ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : null,
      }
    } else if (hit.building) {
      best = {
        id: hit.object?.uuid || 'city_structure',
        name: hit.object?.name ? String(hit.object.name).toUpperCase() : 'CITY STRUCTURE',
        classification: 'BUILDING · AEGIS',
        distance: hit.distance,
        recognized: true,
        interactable: false,
        dims: null,
        detail: 'DESTRUCTIBLE BLOCK',
        point: hit.point ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : null,
      }
    } else if (hit.ground) {
      best = {
        id: 'terrain',
        name: 'TERRAIN SURFACE',
        classification: 'TERRAIN',
        distance: hit.distance,
        recognized: true,
        interactable: false,
        dims: null,
        detail: `ELEV ${Math.round(hit.point?.y ?? 0)} m`,
        point: hit.point ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : null,
      }
    } else if (hit.vessel) {
      best = {
        id: 'vessel',
        name: 'CARRIER / VESSEL',
        classification: 'MARITIME STRUCTURE',
        distance: hit.distance,
        recognized: true,
        interactable: false,
        dims: null,
        detail: 'METAL DECK',
        point: hit.point ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : null,
      }
    } else {
      best = {
        id: 'unknown_' + Math.round(hit.distance),
        name: 'UNKNOWN OBJECT',
        classification: 'UNCLASSIFIED',
        distance: hit.distance,
        recognized: false,
        interactable: false,
        dims: null,
        detail: 'NO REGISTRY MATCH',
        point: hit.point ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : null,
      }
    }
  }

  if (vehicleHit && vehicleHit.distance <= maxRange && (!best || vehicleHit.distance < best.distance)) {
    const v = vehicleHit.vehicle
    best = {
      id: v.id,
      name: String(v.label || 'VEHICLE').toUpperCase(),
      classification: 'VEHICLE · INTERACTABLE',
      distance: vehicleHit.distance,
      recognized: true,
      interactable: true,
      dims: { w: (v.halfW ?? 1.0) * 2, d: (v.halfL ?? 2.2) * 2, h: 1.55 },
      detail: `${Math.round(Math.abs(v.speed || 0) * 3.6)} km/h · ${v.occupied ? 'OCCUPIED' : 'PARKED'}`,
      point: { x: v.x, y: (v.y ?? 0) + 0.9, z: v.z },
    }
  }

  if (suitHit && suitHit.distance <= maxRange && (!best || suitHit.distance < best.distance)) {
    const a = suitHit.anchor
    best = {
      id: 'suit_shell',
      name: 'AEGIS ARMOR SHELL',
      classification: 'SUIT · INTERACTABLE',
      distance: suitHit.distance,
      recognized: true,
      interactable: true,
      dims: { w: 0.9, d: 0.55, h: 1.9 },
      detail: a.occupied ? 'ACTIVE' : 'OPEN / STANDBY',
      point: { x: a.x, y: (a.y ?? 0) + 1.0, z: a.z },
    }
  }

  return best
}

// Compute live contextual warnings strictly from real measurable game conditions.
export function computeHelmetAlerts({
  flying = false,
  landed = false,
  altM = 0,
  verticalSpeed = 0,
  speedMs = 0,
  forwardClearance = Infinity,
  powerLockedOut = false,
  lockedTarget = null,
  detectedTarget = null,
  helmetJustEnabled = false,
  landingDetected = false,
}) {
  const alerts = []
  if (powerLockedOut) {
    alerts.push({ level: 'warn', text: 'FLIGHT SYSTEM UNAVAILABLE' })
  }
  if (flying && forwardClearance < 22 && speedMs > 12) {
    alerts.push({ level: 'crit', text: 'COLLISION WARNING' })
  }
  if (flying && altM < 9 && verticalSpeed < -3.5) {
    alerts.push({ level: 'warn', text: 'LOW ALTITUDE' })
  }
  if (landingDetected || (landed && !flying && Math.abs(verticalSpeed) < 0.5 && altM < 2.5)) {
    if (landingDetected) alerts.push({ level: 'info', text: 'LANDING DETECTED' })
  }
  if (lockedTarget) {
    alerts.push({ level: 'lock', text: `TARGET LOCKED · ${lockedTarget.name}` })
  } else if (detectedTarget && detectedTarget.recognized) {
    alerts.push({ level: 'info', text: 'OBJECT DETECTED' })
  }
  if (helmetJustEnabled) {
    alerts.push({ level: 'info', text: 'HELMET SYSTEM ACTIVE' })
  } else if (flying && !powerLockedOut && alerts.length === 0) {
    alerts.push({ level: 'info', text: 'FLIGHT SYSTEM ACTIVE' })
  }
  return alerts.slice(0, 3)
}

// Generate compact SVG path string for a real target's bounding-box isometric silhouette.
export function buildTargetSilhouettePath(target) {
  if (!target || !target.dims) {
    // Simple technical crosshair diamond when no dimensional metadata exists.
    return 'M50 18 L82 40 L50 62 L18 40 Z M50 18 L50 62 M18 40 L82 40'
  }
  const { w, d, h } = target.dims
  const maxDim = Math.max(w, d, h, 1)
  const sw = Math.max(8, (w / maxDim) * 34)
  const sd = Math.max(6, (d / maxDim) * 20)
  const sh = Math.max(10, (h / maxDim) * 44)
  const cx = 50
  const cy = 62
  const bl = [cx - sw, cy]
  const br = [cx + sw * 0.4, cy + sd * 0.35]
  const rr = [cx + sw * 0.9, cy - sd * 0.45]
  const rl = [cx - sw * 0.5, cy - sd * 0.8]
  const tbl = [bl[0], bl[1] - sh]
  const tbr = [br[0], br[1] - sh]
  const trr = [rr[0], rr[1] - sh]
  const trl = [rl[0], rl[1] - sh]
  const pt = p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`
  return [
    `M${pt(bl)} L${pt(br)} L${pt(rr)} L${pt(rl)} Z`,
    `M${pt(tbl)} L${pt(tbr)} L${pt(trr)} L${pt(trl)} Z`,
    `M${pt(bl)} L${pt(tbl)} M${pt(br)} L${pt(tbr)} M${pt(rr)} L${pt(trr)} M${pt(rl)} L${pt(trl)}`,
  ].join(' ')
}
