import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ASSEMBLY_TRACKS,
  SUIT_STATES,
  SUIT_OUT_DURATION,
  SUIT_OUT_LATCHES,
  SUIT_CLOSE_DURATION,
  SUIT_CLOSE_LATCHES,
  PILOT_EXIT_DISTANCE,
  ENTER_WALK_DURATION,
  suitUpTrackK,
  suitOutTrackK,
  suitCloseTrackK,
  suitExitSpot,
  createSuitState,
} from '../src/suitState.js'
import {
  NOVA_BOUNDS,
  NOVA_BRIDGES,
  NOVA_SPAWN,
  NOVA_VEHICLE_SPOTS,
  buildNovaLayout,
  isNovaLand,
  novaGroundHeight,
} from '../src/novaCoastLayout.js'

test('SuitUp locks all panels closed by end of timeline (t >= 2.38)', () => {
  for (const id of Object.keys(ASSEMBLY_TRACKS)) {
    const kStart = suitUpTrackK(id, 0.38)
    const kEnd = suitUpTrackK(id, 2.38)
    assert.ok(kStart >= 0, `${id} starts non-negative`)
    assert.ok(Math.abs(kEnd) < 0.01, `${id} should be locked closed at t=2.38, got ${kEnd}`)
  }
})

test('SuitOut opens visor/chest before legs and STAYS OPEN (never snaps shut)', () => {
  const maskEarly = suitOutTrackK('mask', 0.25)
  const calfEarly = suitOutTrackK('calf', 0.25)
  assert.ok(maskEarly > 0.2, `mask should already be opening at t=0.25, got ${maskEarly}`)
  assert.equal(calfEarly, 0, 'calf should stay closed while visor opens')

  for (const id of Object.keys(ASSEMBLY_TRACKS)) {
    const openEnd = suitOutTrackK(id, SUIT_OUT_DURATION)
    const openLater = suitOutTrackK(id, SUIT_OUT_DURATION + 10)
    assert.ok(openEnd >= 0.9, `${id} should be open at end of SuitOut, got ${openEnd}`)
    assert.equal(openLater, openEnd, `${id} must stay open while parked`)
  }
  assert.ok(SUIT_OUT_LATCHES.length >= 6)
})

test('SuitClose starts at exact open hold values (no snap-shut flicker) and locks closed bottom-to-top', () => {
  assert.ok(PILOT_EXIT_DISTANCE >= 1.3 && PILOT_EXIT_DISTANCE <= 1.8, 'exit distance keeps pilot close along walking path')
  for (const id of Object.keys(ASSEMBLY_TRACKS)) {
    const openHold = suitOutTrackK(id, SUIT_OUT_DURATION)
    const closeStart = suitCloseTrackK(id, 0)
    const closeEnd = suitCloseTrackK(id, SUIT_CLOSE_DURATION)
    assert.equal(closeStart, openHold, `${id} must start closing from exact open pose`)
    assert.equal(closeEnd, 0, `${id} must lock fully closed by end of SuitClose`)
  }
  assert.ok(suitCloseTrackK('calf', 0.40) < 0.2, 'calf closes early')
  assert.ok(suitCloseTrackK('mask', 0.40) > 0.9, 'visor stays open while legs close')
  assert.ok(SUIT_CLOSE_LATCHES.length >= 6)
})

test('Suit state machine blocks unsafe exit during flight or high speed', () => {
  const sm = createSuitState()
  assert.equal(sm.state, SUIT_STATES.FLYING)
  assert.equal(sm.beginExit({ x: 0, y: 40, z: 0 }, 0, 0, { flying: true, landed: false, speed: 0 }), false)

  sm.syncFlight(false, true)
  assert.equal(sm.state, SUIT_STATES.GROUNDED)
  assert.equal(sm.beginExit({ x: 0, y: 0, z: 0 }, 0, 0, { flying: false, landed: true, speed: 12 }), false)
  assert.equal(sm.beginExit({ x: 0, y: 0, z: 0 }, 0, 0, { flying: false, landed: true, speed: 0, busy: true }), false)
  assert.equal(sm.beginExit({ x: 0, y: 0, z: 0 }, 0, 0, { flying: false, landed: true, speed: 0, dead: true }), false)
})

test('Same pilot walks out and walks back into the exact same suit anchor (no teleport)', () => {
  const sm = createSuitState()
  sm.syncFlight(false, true)
  const origin = { x: NOVA_SPAWN.x, y: NOVA_SPAWN.y, z: NOVA_SPAWN.z }

  assert.equal(sm.beginExit(origin, NOVA_SPAWN.yaw, 7, { flying: false, landed: true, speed: 0 }), true)
  assert.equal(sm.state, SUIT_STATES.EXITING)
  assert.equal(sm.advanceExit(SUIT_OUT_DURATION + 0.1), true)
  assert.equal(sm.state, SUIT_STATES.UNSUITED)
  assert.equal(sm.anchor.occupied, false)
  assert.equal(sm.anchor.suitIndex, 7)

  const stepOut = suitExitSpot(sm.anchor)
  assert.ok(Math.hypot(stepOut.x - origin.x, stepOut.z - origin.z) > 1.2)
  assert.equal(sm.beginEnter(stepOut, 0.4), true)
  assert.equal(sm.enterStart.x, stepOut.x)
  assert.equal(sm.enterStart.z, stepOut.z)
  assert.equal(sm.enterStart.yaw, 0.4)
  assert.ok(sm.enterSuitTime < 0, 'SuitUp must wait until pilot walks back into open suit')

  sm.advanceEnter(ENTER_WALK_DURATION * 0.5, 2.38)
  assert.ok(sm.enterWalkProgress > 0 && sm.enterWalkProgress < 1)
  assert.ok(sm.enterSuitTime < 0)

  sm.advanceEnter(ENTER_WALK_DURATION * 0.5 + 0.1, 2.38)
  assert.ok(sm.enterSuitTime >= 0, 'SuitUp begins right after walk-in completes')
  assert.equal(sm.state, SUIT_STATES.ENTERING)

  assert.equal(sm.advanceEnter(2.5, 2.38), true)
  assert.equal(sm.state, SUIT_STATES.GROUNDED)
  assert.equal(sm.anchor.occupied, true)
  assert.equal(sm.anchor.x, origin.x)
  assert.equal(sm.anchor.z, origin.z)
})

test('Suit state recovery restores valid state after interruption', () => {
  const sm = createSuitState()
  sm.syncFlight(false, true)
  sm.beginExit({ x: 1000, y: 0, z: 200 }, 0, 2, { flying: false, landed: true, speed: 0 })
  assert.equal(sm.recover(), SUIT_STATES.UNSUITED)
  assert.equal(sm.anchor.occupied, false)

  sm.beginEnter({ x: 1000, y: 0, z: 200 })
  assert.equal(sm.recover(), SUIT_STATES.GROUNDED)
  assert.equal(sm.anchor.occupied, true)
})

test('Nova Coast connects seamlessly via bridges without overlapping hydro30 dam', () => {
  const layout = buildNovaLayout()
  assert.ok(layout.buildings.length > 30)
  assert.ok(layout.helipads.length > 0)
  assert.equal(NOVA_VEHICLE_SPOTS.length, 8)
  assert.equal(NOVA_BRIDGES.length, 3)

  for (const b of NOVA_BRIDGES) {
    assert.ok(b.z > -600, `bridge ${b.id} stays well south of hydro30 dam (z ≈ -1116)`)
    assert.equal(isNovaLand((b.x0 + b.x1) * 0.5, b.z), true)
    assert.ok(novaGroundHeight((b.x0 + b.x1) * 0.5, b.z) > 1.0)
  }
  assert.equal(isNovaLand(NOVA_SPAWN.x, NOVA_SPAWN.z), true)
  assert.equal(isNovaLand(NOVA_BOUNDS.minX - 25, 0), false)
  assert.equal(novaGroundHeight(NOVA_BOUNDS.minX - 25, 0), NOVA_BOUNDS.seaY)
})
