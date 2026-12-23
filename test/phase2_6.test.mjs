import test from 'node:test'
import assert from 'node:assert/strict'

import {
  SUIT_STATES,
  GROUNDED_SUMMON_FLY_DURATION,
  GROUNDED_SUMMON_UNFOLD_DURATION,
  GROUNDED_SUMMON_TOTAL_DURATION,
  SUIT_OUT_OPEN_HOLD,
  SUIT_CLOSE_DURATION,
  ENTER_WALK_DURATION,
  DEPLOY_TOTAL_DURATION,
  isGenuinelyGrounded,
  sampleCompressedArrival,
  createSuitState,
} from '../src/suitState.js'

import {
  FLOOR_HEIGHT,
  INTERIOR_TYPES,
  assignEnterableBuildings,
  collectInteriorColliders,
  sampleInteriorFloor,
  localToWorldB,
} from '../src/novaInteriors.js'

import { buildNovaLayout, NOVA_VEHICLE_SPOTS } from '../src/novaCoastLayout.js'
import { pickBestInteraction, gatherUnsuitedInteractions } from '../src/interactionSystem.js'
import { getVehicleDeckMetrics } from '../src/vehicleTraversal.js'

test('isGenuinelyGrounded accepts only genuinely grounded unsuited states', () => {
  const base = {
    state: SUIT_STATES.UNSUITED,
    grounded: true,
    vy: 0,
    heightAbove: 0.02,
    motionState: 'GROUNDED',
    inVehicle: false,
    onVehicle: false,
    climbing: false,
    physicsActive: false,
    sitting: false,
    talking: false,
  }
  assert.equal(isGenuinelyGrounded(base), true)
  assert.equal(isGenuinelyGrounded({ ...base, state: SUIT_STATES.FLYING }), false)
  assert.equal(isGenuinelyGrounded({ ...base, state: SUIT_STATES.GROUNDED }), false)
  assert.equal(isGenuinelyGrounded({ ...base, state: SUIT_STATES.DRIVING }), false)
  assert.equal(isGenuinelyGrounded({ ...base, grounded: false }), false)
  assert.equal(isGenuinelyGrounded({ ...base, vy: -3.2 }), false)
  assert.equal(isGenuinelyGrounded({ ...base, heightAbove: 1.5 }), false)
  assert.equal(isGenuinelyGrounded({ ...base, motionState: 'JUMPING' }), false)
  assert.equal(isGenuinelyGrounded({ ...base, motionState: 'FALLING' }), false)
  assert.equal(isGenuinelyGrounded({ ...base, inVehicle: true }), false)
  assert.equal(isGenuinelyGrounded({ ...base, onVehicle: true }), false)
  assert.equal(isGenuinelyGrounded({ ...base, climbing: true }), false)
  assert.equal(isGenuinelyGrounded({ ...base, physicsActive: true }), false)
  assert.equal(isGenuinelyGrounded({ ...base, sitting: true }), false)
  assert.equal(isGenuinelyGrounded({ ...base, talking: true }), false)
})

test('sampleCompressedArrival smoothly flies, lands at target, and unfolds', () => {
  const start = { x: 16, y: 10, z: 7 }
  const target = { x: 2, y: 0, z: 0 }

  const s0 = sampleCompressedArrival(0, start, target)
  assert.equal(s0.landed, false)
  assert.equal(s0.unfold, 0)
  assert.ok(s0.thrust > 0.5)
  assert.ok(Math.abs(s0.x - start.x) < 1e-6)
  assert.ok(Math.abs(s0.z - start.z) < 1e-6)

  const sMid = sampleCompressedArrival(GROUNDED_SUMMON_FLY_DURATION * 0.5, start, target)
  assert.equal(sMid.landed, false)
  assert.equal(sMid.unfold, 0)
  assert.ok(sMid.x < start.x && sMid.x > target.x)

  const sLand = sampleCompressedArrival(GROUNDED_SUMMON_FLY_DURATION, start, target)
  assert.equal(sLand.landed, true)
  assert.ok(Math.abs(sLand.x - target.x) < 1e-6)
  assert.ok(Math.abs(sLand.z - target.z) < 1e-6)
  assert.ok(Math.abs(sLand.y - (target.y + 0.55)) < 1e-6)

  const sUnfold = sampleCompressedArrival(GROUNDED_SUMMON_FLY_DURATION + GROUNDED_SUMMON_UNFOLD_DURATION, start, target)
  assert.equal(sUnfold.landed, true)
  assert.ok(Math.abs(sUnfold.unfold - 1) < 1e-6)
  assert.equal(sUnfold.thrust, 0)
})

test('grounded summon auto-transitions to ENTERING and closes into GROUNDED without E press', () => {
  const sm = createSuitState()
  sm.syncFlight(false, true)
  assert.equal(sm.beginExit({ x: 0, y: 0, z: 0 }, 0, 3, { flying: false, landed: true, speed: 0 }), true)
  assert.equal(sm.advanceExit(3.0), true)
  assert.equal(sm.state, SUIT_STATES.UNSUITED)

  const pilot = { x: 10, y: 0, z: 10 }
  const land = { x: 10, y: 0, z: 8.5 }
  assert.equal(sm.beginGroundedSummon(pilot, 0, land, 3), true)
  assert.equal(sm.state, SUIT_STATES.GROUNDED_SUMMON)
  assert.equal(sm.isTransitioning, true)

  // Mid-flight: still GROUNDED_SUMMON, shell closed
  assert.equal(sm.advanceGroundedSummon(0.6), false)
  assert.equal(sm.state, SUIT_STATES.GROUNDED_SUMMON)
  assert.equal(sm.anchor.openTime, 0)

  // Unfolding phase: shell opening rises smoothly
  assert.equal(sm.advanceGroundedSummon(0.95), false)
  assert.equal(sm.state, SUIT_STATES.GROUNDED_SUMMON)
  assert.ok(sm.anchor.openTime > 0 && sm.anchor.openTime < SUIT_OUT_OPEN_HOLD + 0.4)

  // Completion automatically hands off directly into ENTERING
  assert.equal(sm.advanceGroundedSummon(GROUNDED_SUMMON_TOTAL_DURATION), true)
  assert.equal(sm.state, SUIT_STATES.ENTERING)
  assert.ok(sm.anchor.openTime >= SUIT_OUT_OPEN_HOLD)

  // ENTERING closes smoothly into final GROUNDED suited state
  assert.equal(sm.advanceEnter(ENTER_WALK_DURATION + SUIT_CLOSE_DURATION + 0.1, SUIT_CLOSE_DURATION, ENTER_WALK_DURATION), true)
  assert.equal(sm.state, SUIT_STATES.GROUNDED)
  assert.equal(sm.anchor.occupied, true)
})

test('recover safely exits GROUNDED_SUMMON and airborne deploy stays intact', () => {
  const sm = createSuitState()
  sm.syncFlight(false, true)
  sm.beginExit({ x: 0, y: 0, z: 0 }, 0, 1, { flying: false, landed: true, speed: 0 })
  sm.advanceExit(3.0)

  sm.beginGroundedSummon({ x: 0, y: 0, z: 0 }, 0, { x: 0, y: 0, z: -1.4 }, 1)
  assert.equal(sm.recover(), SUIT_STATES.UNSUITED)

  // Verify existing airborne deployment untouched
  assert.equal(sm.beginDeploy({ x: 0, y: 30, z: 0 }, 0, 1), true)
  assert.equal(sm.state, SUIT_STATES.AIRBORNE_DEPLOYMENT)
  assert.equal(sm.advanceDeploy(DEPLOY_TOTAL_DURATION + 0.1), true)
  assert.equal(sm.state, SUIT_STATES.FLYING)
})

test('assignEnterableBuildings creates 12 unique buildings across all 6 interior types', () => {
  const layout = buildNovaLayout()
  const { enterable, replacedIndices } = assignEnterableBuildings(layout)
  assert.equal(enterable.length, 12)
  assert.equal(replacedIndices.size, 12)
  const typesSeen = new Set(enterable.map(b => b.type))
  for (const t of Object.keys(INTERIOR_TYPES)) {
    assert.ok(typesSeen.has(t), `Missing interior type: ${t}`)
  }
  const ids = new Set(enterable.map(b => b.id))
  assert.equal(ids.size, 12)
})

test('doors block when closed, open clear doorway, and multi-floor stairs rise monotonically', () => {
  const layout = buildNovaLayout()
  const { enterable } = assignEnterableBuildings(layout)

  for (const b of enterable) {
    const extDoor = b.doors.find(d => d.isExterior)
    assert.ok(extDoor, `Building ${b.id} missing exterior door`)

    const closedCols = collectInteriorColliders([b], b.x, b.z, 20)
    assert.ok(closedCols.some(c => c.doorId === extDoor.id), `${b.id} closed door must collide`)

    extDoor.open = true
    extDoor.angle = 1.48
    const openCols = collectInteriorColliders([b], b.x, b.z, 20)
    assert.ok(!openCols.some(c => c.doorId === extDoor.id), `${b.id} open door must clear doorway`)
    extDoor.open = false
    extDoor.angle = 0

    // Verify Floor 1 -> Floor 2 continuous staircase ramp
    if (b.floors > 1 && b.stairs) {
      const st = b.stairs
      const midX = (st.x0 + st.x1) * 0.5
      let prevY = -Infinity
      for (let i = 0; i <= 4; i++) {
        const u = i / 4
        const lz = st.zBottom + (st.zTop - st.zBottom) * u
        const w = localToWorldB(b, midX, 0, lz)
        const s = sampleInteriorFloor([b], w.x, w.z, b.baseY + FLOOR_HEIGHT * u)
        assert.ok(s && s.onStairs, `${b.id} stair sample ${i} missing`)
        assert.ok(s.y >= prevY - 1e-6, `${b.id} stair height must increase monotonically`)
        prevY = s.y
      }
      assert.ok(Math.abs(prevY - (b.baseY + FLOOR_HEIGHT)) < 1e-3, `${b.id} top step should hit Floor 2`)

      // Solid Floor 2 landing outside stairwell cutout
      const f2W = localToWorldB(b, -b.hw * 0.4, FLOOR_HEIGHT, 0)
      const f2 = sampleInteriorFloor([b], f2W.x, f2W.z, b.baseY + FLOOR_HEIGHT)
      assert.ok(f2 && f2.floor === 1 && Math.abs(f2.y - (b.baseY + FLOOR_HEIGHT)) < 1e-3)
    }
  }
})

test('interactionSystem prioritizes looked-at target and locks standUp when seated', () => {
  const origin = { x: 0, y: 0, z: 0 }
  const lookForward = { x: 0, z: -1 }
  const best = pickBestInteraction([
    { kind: 'npc', label: 'BEHIND', pos: { x: 0, y: 0, z: 1.5 }, maxDist: 3.0, priority: 1 },
    { kind: 'door', label: 'AHEAD', pos: { x: 0, y: 0, z: -1.8 }, maxDist: 3.0, priority: 1 },
    { kind: 'light', label: 'FAR', pos: { x: 0, y: 0, z: -5.0 }, maxDist: 2.5, priority: 5 },
  ], origin, lookForward)
  assert.ok(best)
  assert.equal(best.label, 'AHEAD')

  const seated = gatherUnsuitedInteractions({
    pilotPos: origin,
    suitAnchor: { exists: true, occupied: false, x: 0, y: 0, z: -1 },
    suitCanEnter: true,
    enterableBuildings: [],
    vehicles: [{ id: 'v1', label: 'Coupe', x: 1, y: 0, z: 0, occupied: false }],
    npcs: [{ name: 'Maya', x: 1, y: 0, z: 0 }],
    activeSeat: { label: 'SOFA', worldPos: { x: 0, y: 0, z: 0 } },
  })
  assert.equal(seated.length, 1)
  assert.equal(seated[0].kind, 'standUp')
})

test('vehicle variety includes all 6 categories; pickup climbable & motorcycle guarded', () => {
  const kinds = new Set(NOVA_VEHICLE_SPOTS.map(v => v.kind))
  for (let k = 0; k <= 5; k++) {
    assert.ok(kinds.has(k), `Missing vehicle kind ${k} in NOVA_VEHICLE_SPOTS`)
  }
  const truck = getVehicleDeckMetrics({ kind: 4, speed: 0, occupied: false })
  assert.equal(truck.isStationary, true)
  assert.ok(truck.trunkY < truck.bonnetY, 'Pickup bed should be lower than hood/cab')

  const moto = getVehicleDeckMetrics({ kind: 5, speed: 0, occupied: false })
  assert.equal(moto.isStationary, false, 'Motorcycle must not be climbable')
})

test('resolveVehicleFootprint stops driven cars solidly in front of buildings and other cars', async () => {
  const { resolveVehicleFootprint, rayAABBs, moveCapsuleSwept, PILOT_RADIUS } = await import('../src/pilotCollision.js')
  const { detectVehicleClimb } = await import('../src/vehicleTraversal.js')

  const wall = { minX: -5, maxX: 5, minY: 0, maxY: 12, minZ: -10, maxZ: -6 }
  // Car (halfW=1.02, halfL=2.24) driving north (-Z) toward wall face at z=-6
  const carPos = { x: 0, y: 0, z: -7.5 }
  const hitWall = resolveVehicleFootprint(carPos, 0, 1.02, 2.24, { aabbs: [wall], vehicles: [], ignoreId: 'c1' })
  assert.ok(hitWall, 'Car bumper penetrating wall must register collision')
  assert.ok(carPos.z - 2.24 >= -6 - 1e-3, `Front bumper must stop in front of z=-6, got ${carPos.z - 2.24}`)

  // Rotated car facing west (-X) toward a vertical wall at x=-6
  const westWall = { minX: -10, maxX: -6, minY: 0, maxY: 12, minZ: -5, maxZ: 5 }
  const rotCar = { x: -7.5, y: 0, z: 0 }
  const hitWest = resolveVehicleFootprint(rotCar, Math.PI * 0.5, 1.02, 2.24, { aabbs: [westWall], vehicles: [], ignoreId: 'c1' })
  assert.ok(hitWest, 'Rotated car bumper must collide with wall')
  assert.ok(rotCar.x - 2.24 >= -6 - 1e-3, `Rotated front bumper must stop in front of x=-6, got ${rotCar.x - 2.24}`)

  // Car bumper-to-bumper against another parked car
  const parked = { id: 'c2', x: 0, y: 0, z: 0, yaw: 0, halfW: 1.02, halfL: 2.24 }
  const moving = { x: 0, y: 0, z: 3.4 }
  const hitCar = resolveVehicleFootprint(moving, 0, 1.02, 2.24, { aabbs: [], vehicles: [parked], ignoreId: 'c1' })
  assert.ok(hitCar, 'Car must collide with another parked vehicle')
  assert.ok(moving.z - 2.24 >= parked.z + parked.halfL - 1e-3, 'Cars must not overlap bumper-to-bumper')

  // Sprint capsule stops solidly in front of car and building
  const p = { x: 0, y: 0, z: 3.2 }
  const v = { x: 0, z: -9 }
  moveCapsuleSwept(p, v, 0.08, { radius: PILOT_RADIUS, vehicles: [parked], aabbs: [wall] })
  assert.ok(p.z - PILOT_RADIUS >= parked.z + parked.halfL - 1e-2, 'Sprinting player must stop in front of car')

  // rayAABBs hits wall cleanly
  const rHit = rayAABBs([wall], 0, 1.0, 0, 0, 0, -1, 20, 0.35)
  assert.ok(rHit && Math.abs(rHit.distance - 5.65) < 0.05)

  // Pressing F right in front of, behind, beside, or at corner of pickup truck reliably yields climb plan
  const truck = { id: 't1', kind: 4, x: 0, y: 0, z: 0, yaw: 0, halfW: 1.04, halfL: 2.48, speed: 0, occupied: false }
  const frontSpot = { x: 0, y: 0, z: -(truck.halfL + PILOT_RADIUS) }
  const rearSpot = { x: 0, y: 0, z: truck.halfL + PILOT_RADIUS }
  const cornerSpot = { x: truck.halfW + PILOT_RADIUS, y: 0, z: -(truck.halfL + 0.15) }
  const sideSpot = { x: truck.halfW + PILOT_RADIUS, y: 0, z: 0 }
  assert.equal(detectVehicleClimb(frontSpot, truck)?.label, 'CLIMB BONNET')
  assert.equal(detectVehicleClimb(rearSpot, truck)?.label, 'CLIMB TRUNK')
  assert.ok(detectVehicleClimb(cornerSpot, truck), 'Corner approach must yield a climb plan on F')
  assert.equal(detectVehicleClimb(sideSpot, truck)?.label, 'CLIMB ROOF')
})

test('assignAegisEnterableBuildings places 6 enterable buildings in AEGIS downtown protecting Launch Deck', async () => {
  const { assignAegisEnterableBuildings, collectInteriorColliders } = await import('../src/novaInteriors.js')
  const { NOVA_VEHICLE_SPOTS } = await import('../src/novaCoastLayout.js')

  const mockLots = [
    { id: 1, x: -156, z: 144, w: 48, d: 52, floors: 44 }, // Launch Deck tower (must be protected!)
    { id: 2, x: -32,  z: 268, w: 32, d: 32, floors: 14 },
    { id: 3, x:  32,  z: 268, w: 32, d: 32, floors: 18 },
    { id: 4, x: -32,  z: 332, w: 32, d: 32, floors: 10 },
    { id: 5, x:  32,  z: 332, w: 32, d: 32, floors: 20 },
    { id: 6, x: -72,  z: 268, w: 32, d: 32, floors: 12 },
    { id: 7, x:  72,  z: 332, w: 32, d: 32, floors: 16 },
    { id: 8, x:  32,  z: 260, w: 32, d: 32, floors: 52 }, // Giant skyscraper (must be protected!)
  ]
  const { enterable, skippedLotIds } = assignAegisEnterableBuildings(mockLots)
  assert.equal(enterable.length, 6)
  assert.equal(skippedLotIds.size, 6)
  assert.equal(skippedLotIds.has(1), false, 'Launch Deck lot must never be replaced')
  assert.equal(skippedLotIds.has(8), false, 'Giant skyscrapers must not be replaced')

  for (const b of enterable) {
    const extDoor = b.doors.find(d => d.isExterior)
    assert.ok(extDoor, `AEGIS building ${b.id} must have a visible exterior door`)
    assert.ok(collectInteriorColliders([b], b.x, b.z, 20).some(c => c.doorId === extDoor.id))
    const outZ = Math.cos(b.yaw)
    assert.ok((b.z < 300 && outZ > 0.9) || (b.z > 300 && outZ < -0.9), `${b.id} exterior door must face main avenue z=300`)
  }

  const aegisCars = NOVA_VEHICLE_SPOTS.filter(v => v.id.startsWith('aegis_car_'))
  assert.equal(aegisCars.length, 4, 'AEGIS downtown spawn street should have 4 drivable vehicles')

  // Seamless suit parking enables pressing F at a car directly from GROUNDED suit state
  const { createSuitState, SUIT_STATES } = await import('../src/suitState.js')
  const sm = createSuitState()
  sm.syncFlight(false, true)
  assert.equal(sm.parkAt({ x: 10, y: 0, z: 306 }, 0, 0), true)
  assert.equal(sm.state, SUIT_STATES.UNSUITED)
  assert.equal(sm.anchor.exists, true)
  assert.equal(sm.anchor.occupied, false)
  assert.equal(sm.enterVehicle('aegis_car_1'), true)
  assert.equal(sm.state, SUIT_STATES.DRIVING)

  // Standing in front of an exterior door right next to the parked suit must target the door, not re-enter the suit
  const dm = enterable[0]
  const dmDoor = dm.doors.find(d => d.isExterior)
  const outZ = Math.cos(dm.yaw)
  const doorCands = gatherUnsuitedInteractions({
    pilotPos: { x: dmDoor.worldPos.x, y: 0, z: dmDoor.worldPos.z + outZ * 1.4 },
    suitAnchor: { exists: true, occupied: false, x: dmDoor.worldPos.x + 1.0, y: 0, z: dmDoor.worldPos.z + outZ * 2.1 },
    suitCanEnter: true,
    enterableBuildings: enterable,
    vehicles: [],
    npcs: [],
    activeSeat: null,
  })
  const pickedDoor = pickBestInteraction(doorCands, { x: dmDoor.worldPos.x, y: 0, z: dmDoor.worldPos.z + outZ * 1.4 }, { x: 0, z: -outZ })
  assert.equal(pickedDoor?.kind, 'door', 'Door right in front of player must take priority over nearby suit shell')
})

test('buildAegisEntrances covers every remaining AEGIS building with furnished dynamic interiors & exit door', async () => {
  const { buildAegisEntrances, findNearestEntrance, buildDynamicRoomPlan, DYNAMIC_ROOM_ORIGIN } = await import('../src/buildingEntrances.js')
  const lots = [
    { id: 10, x: -156, z: 144, w: 48, d: 52, floors: 44, seed: 11 }, // Launch Deck (must skip!)
    { id: 11, x: 136,  z: 248, w: 32, d: 32, floors: 8,  seed: 22 },
    { id: 12, x: 240,  z: 144, w: 48, d: 56, floors: 28, seed: 33 },
    { id: 13, x: -240, z: -144, w: 36, d: 36, floors: 16, seed: 44 },
  ]
  const skip = new Set([11])
  const entrances = buildAegisEntrances(lots, skip)
  assert.equal(entrances.length, 2, 'Launch Deck and already-replaced lots must be skipped')
  for (const e of entrances) {
    assert.ok(Math.hypot(e.doorX - e.x, e.doorZ - e.z) >= Math.min(e.w, e.d) * 0.5, 'Door must sit on outer facade')
    const room = buildDynamicRoomPlan(e)
    assert.equal(room.x, DYNAMIC_ROOM_ORIGIN.x)
    assert.equal(room.z, DYNAMIC_ROOM_ORIGIN.z)
    assert.ok(room.furniture.length >= 4, 'Dynamic interior must include interactive furniture')
    assert.ok(room.lights.length >= 1, 'Dynamic interior must include ceiling lights')
    const exitDoor = room.doors.find(d => d.isExitDoor)
    assert.ok(exitDoor, 'Dynamic interior must have an exit door returning to the street')
  }
  const near = findNearestEntrance(entrances, { x: entrances[0].doorX + entrances[0].outX * 1.5, y: 0, z: entrances[0].doorZ + entrances[0].outZ * 1.5 }, 4.2)
  assert.equal(near?.lotId, entrances[0].lotId)
})


