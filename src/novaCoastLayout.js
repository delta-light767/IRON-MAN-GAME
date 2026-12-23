// Pure Nova Coast geometry layout, elevation, bridge continuity, and vehicle spot definitions.
// Kept dependency-free (no Three.js) so unit tests verify world layout directly in Node.

export const NOVA_BOUNDS = Object.freeze({
  minX: 900,
  maxX: 1920,
  minZ: -560,
  maxZ: 560,
  seaY: -5.02,
  streetY: 0,
  deckY: 0.08,
})

// Three multi-lane bridges spanning the eastern channel (x = 824..908) well south of hydro30 dam (z ≈ -1116).
export const NOVA_BRIDGES = Object.freeze([
  { id: 'north', x0: 824, x1: 908, z: -248, halfW: 11.5, deckY: 1.4 },
  { id: 'mid',   x0: 824, x1: 908, z:  112, halfW: 12.5, deckY: 1.4 },
  { id: 'south', x0: 824, x1: 908, z:  296, halfW: 12.5, deckY: 1.4 },
])

export const NOVA_SPAWN = Object.freeze({
  x: 1012,
  y: 0.08,
  z: 296,
  yaw: -Math.PI * 0.5,
})

// 6 parked drivable vehicles in Nova Coast + 2 near AEGIS downtown street spawn.
export const NOVA_VEHICLE_SPOTS = Object.freeze([
  { id: 'nc_coupe_1',  kind: 0, label: 'Coastline Coupe', x: 1022, z: 288, yaw: -Math.PI * 0.5, color: 0xe64538 },
  { id: 'nc_sedan_1',  kind: 1, label: 'Harbor Sedan',    x: 1118, z: 118, yaw: Math.PI * 0.5,  color: 0x2d74d6 },
  { id: 'nc_taxi_1',   kind: 2, label: 'Nova Taxi',       x: 1352, z: 214, yaw: 0,              color: 0xf4c430 },
  { id: 'nc_suv_1',    kind: 3, label: 'Bay Utility',     x: 1510, z: -40, yaw: Math.PI,        color: 0x2f8564 },
  { id: 'nc_coupe_2',  kind: 0, label: 'Beacon GT',       x: 1260, z: -240, yaw: -Math.PI * 0.5, color: 0xf2f5f9 },
  { id: 'nc_suv_2',    kind: 3, label: 'Port Rover',      x: 1012, z: 432, yaw: 0,              color: 0xd97a26 },
  { id: 'nc_truck_1',  kind: 4, label: 'Coastal Pickup',  x: 1002, z: 274, yaw: -Math.PI * 0.5, color: 0x3b638c },
  { id: 'nc_moto_1',   kind: 5, label: 'Bay Cruiser',     x: 1018, z: 302, yaw: -Math.PI * 0.5, color: 0xd43b30 },
  { id: 'aegis_car_1', kind: 0, label: 'Metro Coupe',     x: 12,   z: 306, yaw: Math.PI * 0.5,  color: 0xc93b3b },
  { id: 'aegis_car_2', kind: 2, label: 'City Taxi',       x: -12,  z: 300, yaw: -Math.PI * 0.5, color: 0xf0be28 },
  { id: 'aegis_car_3', kind: 3, label: 'Downtown SUV',    x: -18,  z: 294, yaw: Math.PI * 0.5,  color: 0x2c785c },
  { id: 'aegis_car_4', kind: 4, label: 'Harbor Pickup',   x: -32,  z: 294, yaw: Math.PI * 0.5,  color: 0x3b638c },
])

export function isOnNovaBridge(x, z) {
  for (const b of NOVA_BRIDGES) {
    if (x >= b.x0 && x <= b.x1 && Math.abs(z - b.z) <= b.halfW) return b
  }
  return null
}

export function isNovaLand(x, z) {
  if (isOnNovaBridge(x, z)) return true
  if (x < NOVA_BOUNDS.minX || x > NOVA_BOUNDS.maxX) return false
  if (z < NOVA_BOUNDS.minZ || z > NOVA_BOUNDS.maxZ) return false
  // Carve harbor basin in southwest corner for container port docks.
  if (x < 1090 && z > 350 && z < 500) {
    // Keep concrete pier fingers & outer south quay solid.
    if (x < 948 || z > 466) return true
    if (Math.abs(z - 408) < 12 && x < 1058) return true
    return false
  }
  return true
}

const NOVA_ROADS_X = Object.freeze([980, 1140, 1300, 1460, 1620, 1780])
const NOVA_ROADS_Z = Object.freeze([-420, -248, -72, 112, 296, 468])
const ROAD_HALF_W = 9

export function novaGroundHeight(x, z) {
  const bridge = isOnNovaBridge(x, z)
  if (bridge) {
    // Gentle linear approach ramps at both ends connecting street y=0 to deckY=1.4.
    const t = Math.min((x - bridge.x0) / 14, (bridge.x1 - x) / 14, 1)
    return bridge.deckY * Math.max(0, t)
  }
  if (!isNovaLand(x, z)) return NOVA_BOUNDS.seaY
  // North sandy beach slopes gently down along northern edge.
  if (z < -472 && x > 1040 && x < 1760) {
    const t = Math.max(0, Math.min(1, (-472 - z) / 88))
    return NOVA_BOUNDS.streetY - t * 2.2
  }
  // Civic Plaza subtle raised promenade (BoxGeometry h=0.14 centered y=0.07 -> top 0.14).
  if (x > 1304 && x < 1424 && z > 152 && z < 256) return 0.14
  // Exact rendered road tops in src/novaCoast.js:
  // roadsZ: h=0.06 centered y=0.035 -> top 0.065; roadsX: h=0.06 centered y=0.03 -> top 0.06.
  if (x >= NOVA_BOUNDS.minX + 30 && x <= NOVA_BOUNDS.maxX - 30) {
    for (let i = 0; i < NOVA_ROADS_Z.length; i++) {
      if (Math.abs(z - NOVA_ROADS_Z[i]) <= ROAD_HALF_W) return 0.065
    }
  }
  if (z >= NOVA_BOUNDS.minZ + 40 && z <= NOVA_BOUNDS.maxZ - 40) {
    for (let i = 0; i < NOVA_ROADS_X.length; i++) {
      if (Math.abs(x - NOVA_ROADS_X[i]) <= ROAD_HALF_W) return 0.06
    }
  }
  return NOVA_BOUNDS.streetY
}

function seeded(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function buildNovaLayout() {
  const rand = seeded(202612)
  const buildings = []
  const helipads = []
  const trees = []
  const lamps = []
  const roadsX = [980, 1140, 1300, 1460, 1620, 1780]
  const roadsZ = [-420, -248, -72, 112, 296, 468]

  // West waterfront boardwalk edge + promenade lamps/trees.
  for (let z = -490; z <= 330; z += 44) {
    const onBridge = NOVA_BRIDGES.some(b => Math.abs(z - b.z) < 22)
    if (!onBridge) {
      lamps.push({ x: 916, z })
      if ((Math.round(z) & 1) === 0) trees.push({ x: 928, z: z + 14, s: 0.9 + rand() * 0.35 })
    }
  }

  // City blocks between avenues & cross-streets.
  for (let xi = 0; xi < roadsX.length - 1; xi++) {
    for (let zi = 0; zi < roadsZ.length - 1; zi++) {
      const x0 = roadsX[xi] + 18
      const x1 = roadsX[xi + 1] - 18
      const z0 = roadsZ[zi] + 18
      const z1 = roadsZ[zi + 1] - 18
      const cx = (x0 + x1) * 0.5
      const cz = (z0 + z1) * 0.5
      const bw = x1 - x0
      const bd = z1 - z0

      // Keep Civic Plaza open at (1364, 204).
      if (xi === 2 && zi === 3) {
        for (const ox of [-44, 44]) {
          for (const oz of [-34, 34]) trees.push({ x: cx + ox, z: cz + oz, s: 1.15 })
        }
        lamps.push({ x: cx - 34, z: cz }, { x: cx + 34, z: cz })
        continue
      }
      // Harbor / container yard in southwest corner.
      if (xi === 0 && zi === 4) continue
      // Beach park along north edge.
      if (zi === 0 && xi >= 1 && xi <= 3) {
        for (let k = 0; k < 4; k++) {
          trees.push({ x: x0 + 20 + rand() * (bw - 40), z: z0 + 18 + rand() * (bd - 36), s: 0.95 + rand() * 0.45 })
        }
        continue
      }

      const downtown = xi >= 1 && xi <= 3 && zi >= 1 && zi <= 2
      const residential = xi >= 4 || zi === 4
      const cols = downtown ? 2 : 2
      const rows = downtown ? 2 : 2
      const cw = bw / cols
      const cd = bd / rows

      for (let gx = 0; gx < cols; gx++) {
        for (let gz = 0; gz < rows; gz++) {
          const bx = x0 + (gx + 0.5) * cw
          const bz = z0 + (gz + 0.5) * cd
          const w = cw * (0.64 + rand() * 0.16)
          const d = cd * (0.64 + rand() * 0.16)
          const distCore = Math.hypot((cx - 1380) / 360, (cz - 20) / 260)
          let h
          let district
          if (downtown) {
            district = 'highrise'
            h = Math.max(42, 138 - distCore * 52 + rand() * 58)
          } else if (residential) {
            district = 'residential'
            h = 16 + rand() * 24
          } else {
            district = 'midrise'
            h = 26 + rand() * 34
          }
          buildings.push({ x: bx, z: bz, w, d, h, district, seed: rand() })
          if (h > 88 && rand() > 0.45) {
            helipads.push({ x: bx, y: h, z: bz, r: Math.min(w, d) * 0.34 })
          }
        }
      }
      lamps.push({ x: x0 - 4, z: cz }, { x: x1 + 4, z: cz })
      trees.push({ x: x0 - 6, z: z0 + 6, s: 0.9 + rand() * 0.25 })
    }
  }

  return {
    bounds: NOVA_BOUNDS,
    bridges: NOVA_BRIDGES,
    spawn: NOVA_SPAWN,
    vehicleSpots: NOVA_VEHICLE_SPOTS,
    roadsX,
    roadsZ,
    buildings,
    helipads,
    trees,
    lamps,
  }
}
