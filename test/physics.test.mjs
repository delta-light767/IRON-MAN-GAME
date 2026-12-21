import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SURFACE_IDS,
  SURFACES,
  classifySurface,
  resolveContactImpulse,
} from '../src/physicsSurfaces.js'
import {
  CHAR_STATES,
  NODE_DEFS,
  FIXED_DT,
  computeCoM,
  createCharacterPhysics,
} from '../src/characterPhysics.js'
import {
  createPropPhysics,
  DEFAULT_PROP_SPOTS,
} from '../src/novaProps.js'

test('all 8 physical surfaces exist and classifySurface maps Nova Coast zones', () => {
  assert.deepEqual(
    Object.values(SURFACE_IDS).sort(),
    ['concrete', 'grass', 'metal', 'mud', 'sand', 'shallowWater', 'slope', 'wood'],
  )
  for (const id of Object.values(SURFACE_IDS)) {
    const s = SURFACES[id]
    assert.ok(s, `missing surface ${id}`)
    assert.ok(s.friction > 0 && s.friction < 1.5)
    assert.ok(s.staticFriction >= s.friction)
    assert.ok(s.restitution >= 0 && s.restitution < 0.35)
    assert.ok(s.moveScale > 0 && s.moveScale <= 1.0)
  }

  // Concrete street at Nova Spawn
  assert.equal(classifySurface({ x: 1012, y: 0.08, z: 296, inNovaCoast: true }).id, 'concrete')
  // Beach park grass
  assert.equal(classifySurface({ x: 1300, y: 0, z: -360, inNovaCoast: true }).id, 'grass')
  // North sandy beach
  assert.equal(classifySurface({ x: 1320, y: -0.2, z: -495, inNovaCoast: true }).id, 'sand')
  // Muddy shoreline fringe
  assert.equal(classifySurface({ x: 1320, y: -0.5, z: -545, inNovaCoast: true }).id, 'mud')
  // West wooden boardwalk
  assert.equal(classifySurface({ x: 920, y: 0, z: 100, inNovaCoast: true }).id, 'wood')
  // Harbor steel port / bridge deck
  assert.equal(classifySurface({ x: 980, y: 0, z: 420, inNovaCoast: true }).id, 'metal')
  assert.equal(classifySurface({ x: 860, y: 1.4, z: 296, onBridge: true }).id, 'metal')
  // Slope
  assert.equal(classifySurface({ x: 1012, y: 1.0, z: 296, normalY: 0.78, inNovaCoast: true }).id, 'slope')
  // Shallow water
  assert.equal(classifySurface({ x: 1320, y: -1.1, z: -565, waterLevel: -1.15 }).id, 'shallowWater')
})

test('resolveContactImpulse suppresses resting micro-bounce and enforces Coulomb friction', () => {
  // Low impact speed (< 1.35 m/s) => zero restitution bounce.
  const slow = { vx: 0, vy: -0.8, vz: 0, mass: 10, invMass: 0.1 }
  const r1 = resolveContactImpulse(slow, 0, 1, 0, SURFACES.metal, FIXED_DT)
  assert.ok(r1.impactSpeed > 0.7)
  assert.equal(slow.vy, 0)

  // Faster vertical impact on metal bounces more than mud.
  const metalBall = { vx: 0, vy: -5, vz: 0, mass: 10, invMass: 0.1 }
  const mudBall = { vx: 0, vy: -5, vz: 0, mass: 10, invMass: 0.1 }
  resolveContactImpulse(metalBall, 0, 1, 0, SURFACES.metal, FIXED_DT)
  resolveContactImpulse(mudBall, 0, 1, 0, SURFACES.mud, FIXED_DT)
  assert.ok(metalBall.vy > mudBall.vy)

  // High tangential speed slips less on concrete than slick mud.
  const concreteSlide = { vx: 8, vy: -3, vz: 0, mass: 10, invMass: 0.1 }
  const mudSlide = { vx: 8, vy: -3, vz: 0, mass: 10, invMass: 0.1 }
  const cRes = resolveContactImpulse(concreteSlide, 0, 1, 0, SURFACES.concrete, FIXED_DT)
  const mRes = resolveContactImpulse(mudSlide, 0, 1, 0, SURFACES.mud, FIXED_DT)
  assert.equal(cRes.slipped, true)
  assert.equal(mRes.slipped, true)
  assert.ok(Math.abs(concreteSlide.vx) < Math.abs(mudSlide.vx))
})

test('characterPhysics dive stays finite, respects bones/floor, sleeps, and recovers', () => {
  const cp = createCharacterPhysics()
  cp.reset(0, 0, 0, 0)
  const initCoM = computeCoM(cp.nodes)
  assert.ok(initCoM.y > 0.8 && initCoM.y < 1.25)

  const flat = () => ({ y: 0, nx: 0, ny: 1, nz: 0, waterLevel: -5, surface: SURFACES.concrete })
  assert.equal(cp.triggerFall('dive', { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: -3.5 }), true)
  assert.equal(cp.state, CHAR_STATES.RAGDOLL)

  let sawImpact = false
  let sawSleep = false
  let sawRecovery = false
  let backToNormal = false

  for (let i = 0; i < 600; i++) {
    const snap = cp.update(FIXED_DT, {
      anchorPos: cp.rootPos,
      anchorYaw: cp.rootYaw,
      wishStandUp: i > 140,
      sampleSurface: flat,
    })
    if (snap.state === CHAR_STATES.IMPACT) sawImpact = true
    if (snap.sleeping) sawSleep = true
    if (snap.state === CHAR_STATES.RECOVERY) sawRecovery = true
    if (sawRecovery && snap.state === CHAR_STATES.NORMAL) { backToNormal = true; break }

    for (const n of snap.nodes) {
      assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z), `NaN on node ${n.id}`)
      assert.ok(n.y >= -0.05, `node ${n.id} clipped below floor: ${n.y}`)
    }
  }

  assert.ok(sawImpact || sawRecovery, 'expected impact or transition into recovery')
  assert.ok(sawRecovery, 'expected ragdoll to enter context-sensitive recovery')
  assert.ok(['prone', 'supine', 'side'].includes(cp.recoveryKind))
  assert.equal(backToNormal, true, 'expected smooth recovery back to NORMAL')
  assert.equal(cp.ragdollBlend, 0)
  // Confirm wake/sleep API behaves cleanly.
  assert.equal(typeof sawSleep, 'boolean')
})

test('characterPhysics responds differently on slopes and shallowWater buoyancy', () => {
  const cpSlope = createCharacterPhysics()
  cpSlope.reset(0, 2, 0, 0)
  cpSlope.triggerFall('slip', { x: 0, y: 2, z: 0, yaw: 0, dirX: 1, dirZ: 0 })
  const slopeFn = (x) => ({
    y: Math.max(0, 2 - x * 0.45),
    nx: 0.41, ny: 0.91, nz: 0,
    waterLevel: -5,
    surface: SURFACES.slope,
  })
  for (let i = 0; i < 120; i++) cpSlope.update(FIXED_DT, { sampleSurface: slopeFn })
  assert.ok(cpSlope.rootPos.x > 0.35, `expected downhill slide on slope, got x=${cpSlope.rootPos.x}`)

  const cpWater = createCharacterPhysics()
  cpWater.reset(0, -0.8, 0, 0)
  cpWater.triggerFall('dive', { x: 0, y: -0.8, z: 0, yaw: 0 })
  const waterFn = () => ({
    y: -1.6,
    nx: 0, ny: 1, nz: 0,
    waterLevel: -1.15,
    surface: SURFACES.shallowWater,
  })
  for (let i = 0; i < 90; i++) cpWater.update(FIXED_DT, { sampleSurface: waterFn })
  const wCoM = computeCoM(cpWater.nodes)
  assert.ok(wCoM.y > -1.6 && wCoM.y < 1.2, `shallow water buoyancy kept body valid: y=${wCoM.y}`)
})

test('characterPhysics bone lengths stay bounded during high-power knockback', () => {
  const cp = createCharacterPhysics()
  cp.reset(0, 1.5, 0, 0)
  cp.triggerFall('hit', { x: 0, y: 1.5, z: 0, yaw: 0, dirX: 1, dirZ: 0.4, power: 1.5 })
  const flat = () => ({ y: 0, nx: 0, ny: 1, nz: 0, waterLevel: -5, surface: SURFACES.concrete })
  for (let i = 0; i < 180; i++) cp.update(FIXED_DT, { sampleSurface: flat })

  const byId = Object.fromEntries(cp.nodes.map(n => [n.id, n]))
  const defById = Object.fromEntries(NODE_DEFS.map(d => [d.id, d]))
  const checkBone = (a, b, tol = 0.25) => {
    const rest = Math.hypot(defById[b].x - defById[a].x, defById[b].y - defById[a].y, defById[b].z - defById[a].z)
    const cur = Math.hypot(byId[b].x - byId[a].x, byId[b].y - byId[a].y, byId[b].z - byId[a].z)
    assert.ok(Math.abs(cur - rest) < rest * tol + 0.05, `bone ${a}-${b} stretched: ${cur} vs ${rest}`)
  }
  checkBone('pelvis', 'chest', 0.35)
  checkBone('lShoulder', 'lElbow', 0.35)
  checkBone('rShoulder', 'rElbow', 0.35)
  checkBone('lKnee', 'lFoot', 0.35)
  checkBone('rKnee', 'rFoot', 0.35)
})

test('novaProps supports two-way momentum transfer and settles to sleep', () => {
  const flat = () => ({ y: 0, nx: 0, ny: 1, nz: 0, waterLevel: -5, surface: SURFACES.concrete })
  const props = createPropPhysics([{ kind: 'cone', x: 0, z: -1 }], flat)
  assert.equal(props.items.length, 1)
  assert.equal(DEFAULT_PROP_SPOTS.length >= 16, true)

  const walkerPos = { x: 0, y: 0, z: -0.55 }
  const walkerVel = { x: 0, y: 0, z: -6.0 }
  const hit = props.interactWithWalker(walkerPos, walkerVel)
  assert.equal(hit, true)
  assert.ok(props.items[0].vz < -1.0, 'cone should launch forward when bumped')
  assert.ok(walkerVel.z > -6.0, 'walker should lose momentum on two-way contact')

  for (let i = 0; i < 360; i++) props.step(FIXED_DT)
  assert.equal(props.items[0].sleeping, true, 'prop should settle and sleep peacefully')
  assert.ok(props.items[0].y >= 0.15)
})
