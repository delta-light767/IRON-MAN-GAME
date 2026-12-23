// Pure entrance generator & nearest-door lookup for ALL existing AEGIS city buildings (city.lots).
// Zero Three.js dependencies so Node unit tests verify every single lot's facade doorway,
// road orientation, interior type mapping, and dynamic room generation directly.
import { buildInteriorPlan, INTERIOR_TYPES } from './novaInteriors.js'

const NAME_PREFIXES = [
  'Harbor', 'Apex', 'Mercer', 'Central', 'Westgate', 'Northside', 'Beacon', 'Oakridge',
  'Summit', 'Vanguard', 'Atlas', 'Midtown', 'Parkview', 'Riverside', 'Sterling', 'Crest',
]

const NAME_SUFFIXES = {
  house:      ['Residence', 'House', 'Villa', 'Cottage', 'Home'],
  apartment:  ['Apartments', 'Lofts', 'Residences', 'Flats', 'Suites'],
  office:     ['Tower', 'Plaza', 'Offices', 'Center', 'Building'],
  shop:       ['Market', 'Goods', 'Mart', 'Emporium', 'Corner'],
  restaurant: ['Café', 'Bistro', 'Kitchen', 'Diner', 'Grill'],
  civic:      ['Hall', 'Annex', 'Exchange', 'Chambers', 'Gallery'],
}

// Compute the nearest cardinal avenue/street facing direction for any AEGIS lot.
export function chooseAegisDoorYaw(bx, bz) {
  let bestDist = Infinity
  let yaw = 0
  // Horizontal avenues lie on z = ±(92 + 104*j)
  for (let side = -1; side <= 1; side += 2) {
    for (let j = 0; j < 8; j++) {
      const rz = side * (92 + 104 * j)
      const d = Math.abs(bz - rz)
      if (d < bestDist) {
        bestDist = d
        yaw = rz >= bz ? 0 : Math.PI
      }
    }
  }
  // Vertical avenues lie on x = i * 104
  for (let i = -8; i <= 8; i++) {
    const rx = i * 104
    const d = Math.abs(bx - rx)
    if (d < bestDist) {
      bestDist = d
      yaw = rx >= bx ? Math.PI * 0.5 : -Math.PI * 0.5
    }
  }
  return yaw
}

function pickTypeForLot(lot) {
  const f = lot.floors ?? 10
  const s = (lot.seed ?? lot.id ?? 1) >>> 0
  if (f >= 24) return (s % 4 === 0) ? 'apartment' : 'office'
  if (f >= 15) return ['office', 'apartment', 'civic'][s % 3]
  if (f >= 10) return ['shop', 'restaurant', 'apartment', 'office'][s % 4]
  return ['house', 'shop', 'restaurant', 'civic'][s % 4]
}

function pickNameForLot(lot, type) {
  const s = (lot.seed ?? lot.id ?? 1) >>> 0
  const p = NAME_PREFIXES[s % NAME_PREFIXES.length]
  const pool = NAME_SUFFIXES[type] || NAME_SUFFIXES.office
  const sf = pool[(s >>> 4) % pool.length]
  return `${p} ${sf}`
}

export function buildAegisEntrances(cityLots, skipLotIds = null) {
  const out = []
  const lots = Array.isArray(cityLots) ? cityLots : []
  for (let i = 0; i < lots.length; i++) {
    const l = lots[i]
    if (!l || typeof l.x !== 'number' || typeof l.z !== 'number') continue
    if (skipLotIds && skipLotIds.has(l.id)) continue
    // Protect the Launch Deck / Runway tower pad geometry at (-156, 144)
    if (l.x === -156 && l.z === 144) continue
    const w = Math.max(8, l.w ?? 28)
    const d = Math.max(8, l.d ?? 28)
    const yaw = chooseAegisDoorYaw(l.x, l.z)
    const outX = Math.sin(yaw)
    const outZ = Math.cos(yaw)
    const halfSpan = Math.abs(outX) > 0.5 ? w * 0.5 : d * 0.5
    const doorX = l.x + outX * (halfSpan + 0.08)
    const doorZ = l.z + outZ * (halfSpan + 0.08)
    const type = pickTypeForLot(l)
    const tmpl = INTERIOR_TYPES[type] || INTERIOR_TYPES.office
    out.push({
      id: `aegis_lot_${l.id}`,
      lotId: l.id,
      name: pickNameForLot(l, type),
      type,
      typeLabel: tmpl.label,
      accentColor: tmpl.accentColor,
      lightColor: tmpl.lightColor,
      x: l.x,
      z: l.z,
      w,
      d,
      floors: l.floors ?? 10,
      seed: l.seed ?? l.id,
      yaw,
      outX,
      outZ,
      doorX,
      doorZ,
      doorY: 0.04,
      exitX: doorX + outX * 1.9,
      exitZ: doorZ + outZ * 1.9,
      exitYaw: yaw + Math.PI,
    })
  }
  return out
}

export function findNearestEntrance(entrances, pos, maxDist = 4.2) {
  if (!Array.isArray(entrances) || !pos) return null
  let best = null
  let bestD = maxDist
  for (let i = 0; i < entrances.length; i++) {
    const e = entrances[i]
    const dist = Math.hypot(e.doorX - pos.x, e.doorZ - pos.z)
    if (dist <= bestD && Math.abs((e.doorY ?? 0) - (pos.y ?? 0)) <= 2.4) {
      bestD = dist
      best = e
    }
  }
  return best
}

// Isolated flat world coordinate for the currently-entered dynamic building interior room.
export const DYNAMIC_ROOM_ORIGIN = Object.freeze({ x: 0, z: -2400 })

export function buildDynamicRoomPlan(entrance) {
  const spec = {
    id: `dyn_${entrance.lotId}`,
    name: entrance.name,
    type: entrance.type,
    forceYaw: 0,
    placeX: DYNAMIC_ROOM_ORIGIN.x,
    placeZ: DYNAMIC_ROOM_ORIGIN.z,
  }
  const rawBldg = {
    x: DYNAMIC_ROOM_ORIGIN.x,
    z: DYNAMIC_ROOM_ORIGIN.z,
    w: Math.max(16, Math.min(22, entrance.w)),
    d: Math.max(14, Math.min(20, entrance.d)),
  }
  const plan = buildInteriorPlan(spec, rawBldg, entrance.lotId, [], [], 0.04)
  // Mark the main front door as the exit portal returning straight to the street
  const frontDoor = plan.doors.find(d => d.isExterior)
  if (frontDoor) {
    frontDoor.isExitDoor = true
    frontDoor.label = 'EXIT TO STREET'
  }
  return plan
}
