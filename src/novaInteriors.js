// Pure modular building entrance, multi-floor interior, stair, door, and furniture definitions.
// Zero Three.js dependencies so Node unit tests verify every doorway, wall gap, stair ramp,
// and interactive object directly.

export const FLOOR_HEIGHT = 3.6
export const WALL_THICK = 0.28
export const DOOR_WIDTH = 1.76
export const DOOR_HEIGHT = 2.52
export const INT_DOOR_WIDTH = 1.40
export const INT_DOOR_HEIGHT = 2.28

export const INTERIOR_TYPES = Object.freeze({
  house:      Object.freeze({ id: 'house',      label: 'Residential House',  floors: 2, wallColor: 0xebe3d5, accentColor: 0x9c6e4e, floorColor: 0xb08b63, upperFloorColor: 0xa07b54, trimColor: 0x4b3b2f, extColor: 0xd9cfc1, lightColor: 0xffe4bd }),
  apartment:  Object.freeze({ id: 'apartment',  label: 'Apartment Complex',  floors: 2, wallColor: 0xe3e7ea, accentColor: 0x526b80, floorColor: 0xc2b29b, upperFloorColor: 0xb5a38c, trimColor: 0x3b444f, extColor: 0xc5cdd5, lightColor: 0xfff0d4 }),
  office:     Object.freeze({ id: 'office',     label: 'Commercial Office',  floors: 2, wallColor: 0xdde5ec, accentColor: 0x2c608a, floorColor: 0x8f9aa6, upperFloorColor: 0x7e8a98, trimColor: 0x2c3642, extColor: 0x7c93aa, lightColor: 0xeef6ff }),
  shop:       Object.freeze({ id: 'shop',       label: 'Corner Shop',        floors: 1, wallColor: 0xf0ece2, accentColor: 0xc76d35, floorColor: 0xcfd3d6, upperFloorColor: 0xcfd3d6, trimColor: 0x3d3833, extColor: 0xb8c0c8, lightColor: 0xfff6e5 }),
  restaurant: Object.freeze({ id: 'restaurant', label: 'Coastal Café',       floors: 1, wallColor: 0xede0d1, accentColor: 0x8a3d33, floorColor: 0x7d583c, upperFloorColor: 0x7d583c, trimColor: 0x3b2a22, extColor: 0xc9b39d, lightColor: 0xffd7a3 }),
  civic:      Object.freeze({ id: 'civic',      label: 'Civic Hall',         floors: 2, wallColor: 0xe6e4dd, accentColor: 0x3d6e66, floorColor: 0xd4d6d2, upperFloorColor: 0xc4c6c0, trimColor: 0x363d42, extColor: 0xb5c0c9, lightColor: 0xfff8eb }),
})

export const CURATED_ENTERABLE_SPECS = Object.freeze([
  // Right by NOVA_SPAWN (1012, 296) -> immediately walkable on foot!
  { id: 'nc_int_house_1',  bldgIndex: -1, nearX: 1020, nearZ: 245, type: 'house',      name: 'Bayfront House' },
  { id: 'nc_int_shop_1',   bldgIndex: -1, nearX: 1095, nearZ: 245, type: 'shop',       name: 'Harbor Market' },
  { id: 'nc_int_cafe_1',   bldgIndex: -1, nearX: 1020, nearZ: 170, type: 'restaurant', name: 'Coastline Café' },
  { id: 'nc_int_office_1', bldgIndex: -1, nearX: 1185, nearZ: 245, type: 'office',     name: 'Nova Suites' },
  // Around Civic Plaza (1364, 204)
  { id: 'nc_int_civic_1',  bldgIndex: -1, nearX: 1340, nearZ: 110, type: 'civic',      name: 'Nova Civic Hall' },
  { id: 'nc_int_apt_1',    bldgIndex: -1, nearX: 1265, nearZ: 245, type: 'apartment',  name: 'Plaza Apartments' },
  { id: 'nc_int_office_2', bldgIndex: -1, nearX: 1410, nearZ: 110, type: 'office',     name: 'Horizon Tower' },
  { id: 'nc_int_cafe_2',   bldgIndex: -1, nearX: 1500, nearZ: 245, type: 'restaurant', name: 'Pier Bistro' },
  // East Residential & Midrise
  { id: 'nc_int_house_2',  bldgIndex: -1, nearX: 1650, nearZ: 245, type: 'house',      name: 'Oakview Residence' },
  { id: 'nc_int_house_3',  bldgIndex: -1, nearX: 1650, nearZ: 170, type: 'house',      name: 'Driftwood Home' },
  { id: 'nc_int_apt_2',    bldgIndex: -1, nearX: 1650, nearZ: 340, type: 'apartment',  name: 'Eastside Flats' },
  { id: 'nc_int_shop_2',   bldgIndex: -1, nearX: 1500, nearZ: 340, type: 'shop',       name: 'Metro Goods' },
])

// 6 enterable buildings right along AEGIS downtown spawn avenue (z = 268..352 around x = 0, z = 320).
// Every entrance door faces the street directly in view of Free Flight / City Patrol street start.
export const AEGIS_ENTERABLE_SPECS = Object.freeze([
  { id: 'ag_int_shop_1',   nearX: -32, nearZ: 268, forceYaw: 0,       type: 'shop',       name: 'Downtown Market' },
  { id: 'ag_int_cafe_1',   nearX:  32, nearZ: 268, placeZ: 266, forceYaw: 0,       type: 'restaurant', name: 'Apex Café' },
  { id: 'ag_int_house_1',  nearX: -32, nearZ: 332, forceYaw: Math.PI, type: 'house',      name: 'Westside Home' },
  { id: 'ag_int_office_1', nearX:  32, nearZ: 332, placeZ: 338, forceYaw: Math.PI, type: 'office',     name: 'Central Plaza' },
  { id: 'ag_int_apt_1',    nearX: -72, nearZ: 268, forceYaw: 0,       type: 'apartment',  name: 'Parkview Flats' },
  { id: 'ag_int_civic_1',  nearX:  72, nearZ: 332, placeZ: 330, forceYaw: Math.PI, type: 'civic',      name: 'Civic Annex' },
])

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

// Convert building-local coords (origin = building center on ground, +Z = front door side)
// into world coords rotated by doorFaceYaw (0: door faces +Z south, PI: -Z north, +PI/2: +X east, -PI/2: -X west).
export function localToWorldB(b, lx, ly, lz) {
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw)
  return {
    x: b.x + lx * c + lz * s,
    y: (b.baseY ?? 0) + ly,
    z: b.z - lx * s + lz * c,
  }
}

export function worldToLocalB(b, wx, wy, wz) {
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw)
  const rx = wx - b.x, rz = wz - b.z
  return {
    lx: rx * c - rz * s,
    ly: (wy ?? 0) - (b.baseY ?? 0),
    lz: rx * s + rz * c,
  }
}

// Convert a local axis-aligned box into a world axis-aligned box (valid for cardinal yaw multiples of PI/2!).
export function localBoxToWorldAABB(b, minX, maxX, minY, maxY, minZ, maxZ) {
  const p1 = localToWorldB(b, minX, minY, minZ)
  const p2 = localToWorldB(b, maxX, maxY, maxZ)
  return {
    minX: Math.min(p1.x, p2.x),
    maxX: Math.max(p1.x, p2.x),
    minY: Math.min(p1.y, p2.y),
    maxY: Math.max(p1.y, p2.y),
    minZ: Math.min(p1.z, p2.z),
    maxZ: Math.max(p1.z, p2.z),
  }
}

// Find which cardinal street is closest to a building center so its entrance ALWAYS faces a real road.
function chooseDoorYaw(bx, bz, roadsX, roadsZ) {
  let bestDist = Infinity
  let yaw = 0 // faces +Z
  for (const rz of roadsZ) {
    const d = Math.abs(bz - rz)
    if (d < bestDist) { bestDist = d; yaw = rz >= bz ? 0 : Math.PI }
  }
  for (const rx of roadsX) {
    const d = Math.abs(bx - rx)
    if (d < bestDist) { bestDist = d; yaw = rx >= bx ? Math.PI * 0.5 : -Math.PI * 0.5 }
  }
  return yaw
}

// Build complete room walls, doors, stairs, lights, and interactive furniture inside a single building.
export function buildInteriorPlan(spec, rawBldg, bldgIndex, roadsX, roadsZ, baseY = 0.08) {
  const tmpl = INTERIOR_TYPES[spec.type] || INTERIOR_TYPES.house
  const yaw = typeof spec.forceYaw === 'number' ? spec.forceYaw : chooseDoorYaw(rawBldg.x, rawBldg.z, roadsX, roadsZ)
  // For east/west entrances (rotated ±90 deg), swap local width/depth so outer box aligns with city grid.
  const swapped = Math.abs(Math.sin(yaw)) > 0.5
  const rawW = swapped ? rawBldg.d : rawBldg.w
  const rawD = swapped ? rawBldg.w : rawBldg.d
  // Cap playable interior footprint to crisp cozy architectural scale while keeping exterior aligned cleanly.
  const W = clamp(rawW, 13.0, 22.0)
  const D = clamp(rawD, 12.0, 20.0)
  const hw = W * 0.5
  const hd = D * 0.5
  const floors = tmpl.floors
  const totalH = floors * FLOOR_HEIGHT + 0.45

  const b = {
    id: spec.id,
    name: spec.name,
    type: tmpl.id,
    typeLabel: tmpl.label,
    bldgIndex,
    x: typeof spec.placeX === 'number' ? spec.placeX : rawBldg.x,
    z: typeof spec.placeZ === 'number' ? spec.placeZ : rawBldg.z,
    baseY,
    yaw,
    W,
    D,
    hw,
    hd,
    floors,
    totalH,
    roofY: baseY + totalH,
    extH: Math.max(totalH, tmpl.id === 'office' ? 14.0 : tmpl.id === 'apartment' ? 11.2 : totalH),
    tmpl,
    walls: [],       // local boxes: { x0, x1, y0, y1, z0, z1, kind }
    worldWalls: [],  // world AABBs for fast capsule collision
    doors: [],       // hinged doors (exterior + interior)
    stairs: null,    // continuous ramp metadata for Floor 1 <-> Floor 2
    furniture: [],   // interactive sofas, chairs, cupboards, fridges, tables, desks, beds
    lights: [],      // toggleable ceiling lights + switch interaction points
    windows: [],     // glass openings on exterior walls (decorative + daylight)
  }

  const pushWall = (x0, x1, y0, y1, z0, z1, kind = 'int') => {
    b.walls.push({ x0, x1, y0, y1, z0, z1, kind })
    b.worldWalls.push({
      ...localBoxToWorldAABB(b, x0, x1, y0, y1, z0, z1),
      bldgId: b.id,
      kind,
    })
  }

  const pushDoor = (id, label, lx, lz, ly, width, height, localYaw, isExterior = false, hingeSide = -1) => {
    const worldPos = localToWorldB(b, lx, ly, lz)
    const hingeLx = lx + Math.cos(localYaw) * (hingeSide * width * 0.5)
    const hingeLz = lz - Math.sin(localYaw) * (hingeSide * width * 0.5)
    const closedBox = localBoxToWorldAABB(
      b,
      lx - Math.abs(Math.cos(localYaw)) * (width * 0.5) - Math.abs(Math.sin(localYaw)) * 0.14,
      lx + Math.abs(Math.cos(localYaw)) * (width * 0.5) + Math.abs(Math.sin(localYaw)) * 0.14,
      ly,
      ly + height,
      lz - Math.abs(Math.sin(localYaw)) * (width * 0.5) - Math.abs(Math.cos(localYaw)) * 0.14,
      lz + Math.abs(Math.sin(localYaw)) * (width * 0.5) + Math.abs(Math.cos(localYaw)) * 0.14,
    )
    b.doors.push({
      id,
      bldgId: b.id,
      label,
      lx,
      ly,
      lz,
      hingeLx,
      hingeLz,
      width,
      height,
      localYaw,
      hingeSide,
      isExterior,
      worldPos,
      open: false,
      angle: 0,
      targetAngle: 0,
      closedBox: { ...closedBox, bldgId: b.id, isDoor: true, doorId: id },
    })
  }

  // ---- 1. EXTERIOR SHELL (solid walls with carved front doorway & window bays) ----
  const wt = WALL_THICK
  const dHalf = DOOR_WIDTH * 0.5
  // Front wall (+Z) left & right of entrance door + lintel above
  pushWall(-hw, -dHalf, 0, totalH, hd - wt, hd, 'ext')
  pushWall(dHalf, hw, 0, totalH, hd - wt, hd, 'ext')
  pushWall(-dHalf, dHalf, DOOR_HEIGHT, totalH, hd - wt, hd, 'ext')
  // Back wall (-Z)
  pushWall(-hw, hw, 0, totalH, -hd, -hd + wt, 'ext')
  // Left & Right side walls
  pushWall(-hw, -hw + wt, 0, totalH, -hd + wt, hd - wt, 'ext')
  pushWall(hw - wt, hw, 0, totalH, -hd + wt, hd - wt, 'ext')

  // Exterior entrance door (swings inward smoothly)
  pushDoor(`${b.id}_ext_door`, b.name.toUpperCase(), 0, hd - wt * 0.5, 0, DOOR_WIDTH, DOOR_HEIGHT, 0, true, -1)

  // Decorative bright exterior window frames
  for (const fx of [-hw * 0.55, hw * 0.55]) {
    if (Math.abs(fx) > dHalf + 1.2) {
      b.windows.push({ lx: fx, ly: 1.55, lz: hd + 0.04, w: 2.0, h: 1.35, rotY: 0 })
      if (floors > 1) b.windows.push({ lx: fx, ly: FLOOR_HEIGHT + 1.55, lz: hd + 0.04, w: 2.0, h: 1.35, rotY: 0 })
    }
    b.windows.push({ lx: fx, ly: 1.55, lz: -hd - 0.04, w: 2.0, h: 1.35, rotY: Math.PI })
    if (floors > 1) b.windows.push({ lx: fx, ly: FLOOR_HEIGHT + 1.55, lz: -hd - 0.04, w: 2.0, h: 1.35, rotY: Math.PI })
  }

  // ---- 2. GROUND-FLOOR INTERIOR PARTITIONS + INTERIOR DOORS ----
  const splitZ = -hd * 0.06
  // Central dividing wall splitting front hall/living/lobby from back kitchen/office/storage
  // Leaves a generous doorway gap at x = -1.6 .. -1.6+INT_DOOR_WIDTH on the left-center.
  const idHalf = INT_DOOR_WIDTH * 0.5
  const intDoorX = -1.1
  if (tmpl.id !== 'shop' && tmpl.id !== 'restaurant') {
    pushWall(-hw + wt, intDoorX - idHalf, 0, FLOOR_HEIGHT - 0.05, splitZ - 0.11, splitZ + 0.11, 'int')
    pushWall(intDoorX + idHalf, hw - wt, 0, FLOOR_HEIGHT - 0.05, splitZ - 0.11, splitZ + 0.11, 'int')
    pushWall(intDoorX - idHalf, intDoorX + idHalf, INT_DOOR_HEIGHT, FLOOR_HEIGHT - 0.05, splitZ - 0.11, splitZ + 0.11, 'int')
    pushDoor(`${b.id}_int_door_1`, 'INTERIOR DOOR', intDoorX, splitZ, 0, INT_DOOR_WIDTH, INT_DOOR_HEIGHT, 0, false, -1)
  }

  // ---- 3. MULTI-FLOOR STAIRCASE (Floor 1 -> Floor 2) ----
  // Stair runs cleanly along the right wall (+X side) going from front (+Z) toward back (-Z)
  // so the player enters, looks right, and walks smoothly right up to Floor 2!
  if (floors > 1) {
    const stW = 2.15
    const stX1 = hw - wt - 0.25
    const stX0 = stX1 - stW
    const stZStart = hd - 3.0   // bottom step at ground floor
    const stZEnd = -hd + 3.2    // top step lands onto Floor 2 hallway
    b.stairs = {
      x0: stX0,
      x1: stX1,
      zBottom: stZStart,
      zTop: stZEnd,
      y0: 0,
      y1: FLOOR_HEIGHT,
      steps: 16,
    }

    // Upper floor collision railing along inner edge of stairwell (prevents walking off drop)
    pushWall(stX0 - 0.16, stX0, FLOOR_HEIGHT, FLOOR_HEIGHT + 1.0, stZEnd + 0.2, stZStart + 0.2, 'rail')

    // Floor 2 interior room partition (with open doorway to bedroom / upper office)
    const upSplitZ = -hd * 0.12
    const upDoorX = -hw * 0.35
    pushWall(-hw + wt, upDoorX - idHalf, FLOOR_HEIGHT, totalH - 0.05, upSplitZ - 0.11, upSplitZ + 0.11, 'int')
    pushWall(upDoorX + idHalf, stX0 - 0.2, FLOOR_HEIGHT, totalH - 0.05, upSplitZ - 0.11, upSplitZ + 0.11, 'int')
    pushWall(upDoorX - idHalf, upDoorX + idHalf, FLOOR_HEIGHT + INT_DOOR_HEIGHT, totalH - 0.05, upSplitZ - 0.11, upSplitZ + 0.11, 'int')
    pushDoor(`${b.id}_int_door_2`, 'UPPER ROOM DOOR', upDoorX, upSplitZ, FLOOR_HEIGHT, INT_DOOR_WIDTH, INT_DOOR_HEIGHT, 0, false, -1)
  }

  // ---- 4. INTERACTIVE FURNITURE & LIGHT SWITCHES ----
  const addFurn = (id, kind, label, lx, ly, lz, w, h, d, rotY = 0, extra = {}) => {
    const wp = localToWorldB(b, lx, ly, lz)
    const seatFront = localToWorldB(b, lx + Math.sin(rotY) * 0.85, ly, lz + Math.cos(rotY) * 0.85)
    b.furniture.push({
      id,
      bldgId: b.id,
      kind,
      label,
      lx,
      ly,
      lz,
      w,
      h,
      d,
      rotY,
      worldPos: wp,
      standPos: seatFront,
      seatYaw: yaw + rotY,
      open: false,
      anim: 0,
      ...extra,
    })
  }

  // Ground floor light switch right inside the entrance left wall
  const sw1 = localToWorldB(b, -dHalf - 0.72, 1.25, hd - wt - 0.18)
  b.lights.push({
    id: `${b.id}_light_1`,
    bldgId: b.id,
    floor: 0,
    on: true,
    lx: 0,
    ly: FLOOR_HEIGHT - 0.18,
    lz: 0.4,
    switchLx: -dHalf - 0.72,
    switchLy: 1.25,
    switchLz: hd - wt - 0.18,
    worldSwitch: sw1,
  })
  if (floors > 1) {
    const sw2 = localToWorldB(b, -hw + wt + 0.18, FLOOR_HEIGHT + 1.25, hd - 2.6)
    b.lights.push({
      id: `${b.id}_light_2`,
      bldgId: b.id,
      floor: 1,
      on: true,
      lx: -1.4,
      ly: totalH - 0.24,
      lz: 0,
      switchLx: -hw + wt + 0.18,
      switchLy: FLOOR_HEIGHT + 1.25,
      switchLz: hd - 2.6,
      worldSwitch: sw2,
    })
  }

  // Populate distinctive furniture based on building category
  if (tmpl.id === 'house' || tmpl.id === 'apartment') {
    // Living room sofa + coffee table + lounge chair
    addFurn(`${b.id}_sofa_1`, 'sofa', 'SOFA', -hw + 2.5, 0, hd - 3.6, 2.35, 0.86, 0.92, 0)
    addFurn(`${b.id}_table_1`, 'table', 'COFFEE TABLE', -hw + 2.5, 0, hd - 1.9, 1.4, 0.44, 0.75, 0, { static: true })
    addFurn(`${b.id}_chair_1`, 'chair', 'ARMCHAIR', -hw + 4.4, 0, hd - 3.0, 0.78, 0.88, 0.78, -Math.PI * 0.4)
    // Kitchen fridge & cupboard behind partition
    addFurn(`${b.id}_fridge_1`, 'fridge', 'REFRIGERATOR', -hw + 1.4, 0, -hd + 1.2, 0.92, 1.96, 0.82, 0)
    addFurn(`${b.id}_cupboard_1`, 'cupboard', 'KITCHEN CUPBOARD', -hw + 3.4, 0, -hd + 0.95, 1.5, 1.9, 0.65, 0)
    // Dining table & chair
    addFurn(`${b.id}_dining_tbl`, 'table', 'DINING TABLE', 0.4, 0, -hd + 2.4, 1.9, 0.78, 1.05, 0, { static: true })
    addFurn(`${b.id}_chair_2`, 'chair', 'DINING CHAIR', 0.4, 0, -hd + 1.35, 0.56, 0.88, 0.56, 0)
    if (floors > 1) {
      // Upper floor bed, desk chair & wardrobe cupboard
      addFurn(`${b.id}_bed_1`, 'bed', 'BED', -hw + 2.2, FLOOR_HEIGHT, -hd + 2.2, 1.85, 0.62, 2.2, 0, { static: true })
      addFurn(`${b.id}_cupboard_2`, 'cupboard', 'WARDROBE', -hw + 0.95, FLOOR_HEIGHT, hd - 3.0, 0.72, 2.05, 1.55, Math.PI * 0.5)
      addFurn(`${b.id}_chair_up`, 'chair', 'DESK CHAIR', -2.4, FLOOR_HEIGHT, hd - 2.6, 0.58, 0.9, 0.58, Math.PI)
      addFurn(`${b.id}_desk_up`, 'desk', 'STUDY DESK', -2.4, FLOOR_HEIGHT, hd - 1.7, 1.65, 0.78, 0.76, 0, { static: true })
    }
  } else if (tmpl.id === 'office' || tmpl.id === 'civic') {
    addFurn(`${b.id}_desk_rec`, 'desk', 'RECEPTION DESK', -2.0, 0, hd - 4.0, 2.4, 0.96, 0.88, 0, { static: true })
    addFurn(`${b.id}_sofa_lob`, 'sofa', 'LOBBY SOFA', -hw + 1.9, 0, 1.2, 2.25, 0.86, 0.9, Math.PI * 0.5)
    addFurn(`${b.id}_chair_off1`, 'chair', 'OFFICE CHAIR', -2.0, 0, hd - 5.1, 0.6, 0.95, 0.6, 0)
    addFurn(`${b.id}_cupboard_file`, 'cupboard', 'FILING CABINET', -hw + 1.4, 0, -hd + 1.2, 1.2, 1.85, 0.68, 0)
    addFurn(`${b.id}_desk_back`, 'desk', 'EXECUTIVE DESK', 0.2, 0, -hd + 2.4, 2.1, 0.78, 0.95, 0, { static: true })
    addFurn(`${b.id}_chair_back`, 'chair', 'EXEC CHAIR', 0.2, 0, -hd + 1.4, 0.64, 0.98, 0.64, 0)
    if (floors > 1) {
      addFurn(`${b.id}_conf_tbl`, 'table', 'MEETING TABLE', -2.8, FLOOR_HEIGHT, -hd + 2.8, 3.0, 0.78, 1.35, 0, { static: true })
      addFurn(`${b.id}_chair_conf1`, 'chair', 'CHAIR', -3.6, FLOOR_HEIGHT, -hd + 1.7, 0.58, 0.88, 0.58, 0)
      addFurn(`${b.id}_chair_conf2`, 'chair', 'CHAIR', -2.0, FLOOR_HEIGHT, -hd + 1.7, 0.58, 0.88, 0.58, 0)
      addFurn(`${b.id}_cupboard_up`, 'cupboard', 'ARCHIVE CABINET', -hw + 1.2, FLOOR_HEIGHT, hd - 2.6, 0.7, 1.9, 1.6, Math.PI * 0.5)
    }
  } else if (tmpl.id === 'shop') {
    addFurn(`${b.id}_counter`, 'desk', 'CHECKOUT COUNTER', -2.4, 0, 1.2, 2.6, 0.98, 0.85, 0, { static: true })
    addFurn(`${b.id}_fridge_shop`, 'fridge', 'DRINK COOLER', -hw + 1.3, 0, -hd + 1.2, 1.4, 2.1, 0.78, 0)
    addFurn(`${b.id}_shelf_1`, 'cupboard', 'DISPLAY CABINET', 2.4, 0, -1.6, 1.9, 1.85, 0.68, 0)
    addFurn(`${b.id}_shelf_2`, 'cupboard', 'STORAGE LOCKER', hw - 1.5, 0, -hd + 1.6, 1.4, 1.9, 0.68, 0)
    addFurn(`${b.id}_chair_shop`, 'chair', 'BENCH SEAT', hw - 2.0, 0, hd - 2.6, 0.68, 0.82, 0.68, -Math.PI * 0.5)
  } else if (tmpl.id === 'restaurant') {
    addFurn(`${b.id}_counter_cafe`, 'desk', 'CAFÉ COUNTER', -1.8, 0, -hd + 2.2, 3.6, 1.02, 0.9, 0, { static: true })
    addFurn(`${b.id}_fridge_cafe`, 'fridge', 'BEVERAGE FRIDGE', hw - 1.6, 0, -hd + 1.3, 1.1, 2.05, 0.8, 0)
    addFurn(`${b.id}_tbl_cafe1`, 'table', 'CAFÉ TABLE', -hw + 2.6, 0, hd - 3.6, 1.15, 0.76, 1.15, 0, { static: true })
    addFurn(`${b.id}_chair_c1`, 'chair', 'CAFÉ CHAIR', -hw + 1.6, 0, hd - 3.6, 0.54, 0.86, 0.54, Math.PI * 0.5)
    addFurn(`${b.id}_chair_c2`, 'chair', 'CAFÉ CHAIR', -hw + 3.6, 0, hd - 3.6, 0.54, 0.86, 0.54, -Math.PI * 0.5)
    addFurn(`${b.id}_sofa_booth`, 'sofa', 'DINING BOOTH', hw - 2.6, 0, 1.2, 2.1, 0.88, 0.86, -Math.PI * 0.5)
  }

  return b
}

// Match curated enterable building specs to the nearest unique Nova Coast building lots.
export function assignEnterableBuildings(layout) {
  const used = new Set()
  const enterable = []
  const buildings = layout.buildings || []
  for (const spec of CURATED_ENTERABLE_SPECS) {
    let bestIdx = -1
    let bestDist = Infinity
    for (let i = 0; i < buildings.length; i++) {
      if (used.has(i)) continue
      const b = buildings[i]
      const d = Math.hypot(b.x - spec.nearX, b.z - spec.nearZ)
      if (d < bestDist) {
        bestDist = d
        bestIdx = i
      }
    }
    if (bestIdx >= 0) {
      used.add(bestIdx)
      enterable.push(buildInteriorPlan(spec, buildings[bestIdx], bestIdx, layout.roadsX, layout.roadsZ))
    }
  }
  return { enterable, replacedIndices: used }
}

// Match curated AEGIS downtown enterable buildings to real city.lots right beside spawn (0, 320).
// Explicitly excludes the Launch Deck / Runway tower and tall iconic skyscrapers.
export function assignAegisEnterableBuildings(cityLots) {
  const skippedLotIds = new Set()
  const enterable = []
  const lots = Array.isArray(cityLots) ? cityLots : []
  const roadsX = [-208, -104, 0, 104, 208]
  const roadsZ = [92, 196, 300, 404]

  for (const spec of AEGIS_ENTERABLE_SPECS) {
    let bestLot = null
    let bestIdx = -1
    let bestDist = Infinity
    for (let i = 0; i < lots.length; i++) {
      const l = lots[i]
      if (!l || skippedLotIds.has(l.id)) continue
      // Protect launch deck / runway tower and tall skyline landmarks
      if (l.x === -156 && l.z === 144) continue
      if ((l.floors ?? 0) >= 36) continue
      const d = Math.hypot(l.x - spec.nearX, l.z - spec.nearZ)
      if (d < bestDist) {
        bestDist = d
        bestLot = l
        bestIdx = i
      }
    }
    if (bestLot) {
      skippedLotIds.add(bestLot.id)
      enterable.push(buildInteriorPlan(spec, bestLot, bestIdx, roadsX, roadsZ, 0.04))
    }
  }
  return { enterable, skippedLotIds }
}

// Collect active world AABBs for capsule collision (walls + closed doors only!).
export function collectInteriorColliders(enterable, px, pz, range = 46) {
  const out = []
  for (let i = 0; i < enterable.length; i++) {
    const b = enterable[i]
    if (Math.hypot(px - b.x, pz - b.z) > range + Math.max(b.hw, b.hd)) continue
    for (let j = 0; j < b.worldWalls.length; j++) out.push(b.worldWalls[j])
    for (let j = 0; j < b.doors.length; j++) {
      const d = b.doors[j]
      // Opened doors swing out of the doorway so the player walks right through!
      if (!d.open && Math.abs(d.angle) < 0.72) out.push(d.closedBox)
    }
  }
  return out
}

// Exact continuous floor & stair-ramp height inside any enterable building.
// Returns `null` if outside every building footprint.
export function sampleInteriorFloor(enterable, wx, wz, curY = 0) {
  for (let i = 0; i < enterable.length; i++) {
    const b = enterable[i]
    if (Math.abs(wx - b.x) > b.hw + 2.0 && Math.abs(wz - b.z) > b.hd + 2.0) continue
    const loc = worldToLocalB(b, wx, curY, wz)
    if (Math.abs(loc.lx) > b.hw + 0.15 || Math.abs(loc.lz) > b.hd + 0.15) continue
    const localY = loc.ly

    // Multi-floor staircase smooth ramp interpolation
    if (b.stairs) {
      const st = b.stairs
      if (loc.lx >= st.x0 - 0.15 && loc.lx <= st.x1 + 0.15 && loc.lz >= st.zTop - 0.45 && loc.lz <= st.zBottom + 0.45) {
        const u = clamp((st.zBottom - loc.lz) / Math.max(0.01, st.zBottom - st.zTop), 0, 1)
        const rampY = st.y0 + (st.y1 - st.y0) * u
        return { y: b.baseY + rampY, onStairs: true, bldg: b, floor: u > 0.5 ? 1 : 0 }
      }
      // On Floor 2 slab (outside stairwell cutout)
      const inWell = loc.lx >= st.x0 && loc.lx <= st.x1 && loc.lz > st.zTop && loc.lz <= st.zBottom
      if (!inWell && localY >= FLOOR_HEIGHT - 0.95) {
        return { y: b.baseY + FLOOR_HEIGHT, onStairs: false, bldg: b, floor: 1 }
      }
    }
    return { y: b.baseY, onStairs: false, bldg: b, floor: 0 }
  }
  return null
}

// Find which building (if any) currently encloses world point (x, y, z).
export function findBuildingAt(enterable, wx, wy, wz) {
  for (let i = 0; i < enterable.length; i++) {
    const b = enterable[i]
    const loc = worldToLocalB(b, wx, wy, wz)
    if (Math.abs(loc.lx) <= b.hw && Math.abs(loc.lz) <= b.hd && loc.ly >= -0.3 && loc.ly <= b.totalH + 0.2) {
      return b
    }
  }
  return null
}
