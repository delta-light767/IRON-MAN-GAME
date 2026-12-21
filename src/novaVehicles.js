// Drivable ground vehicles placed across Nova Coast and AEGIS downtown.
// Reuses AEGIS's existing vehicles21.js geometry when available, with a sculpted fallback.
import * as T from 'three'
import { geometry21 } from './vehicles21.js'
import { NOVA_VEHICLE_SPOTS } from './novaCoastLayout.js'
import { VEHICLE_INTERACT_RADIUS, distXZ } from './suitState.js'

const WHEEL_OFFSETS = [
  [-0.86, 0.34, -1.32],
  [ 0.86, 0.34, -1.32],
  [-0.86, 0.34,  1.28],
  [ 0.86, 0.34,  1.28],
]

function buildFallbackBody(group, color, kind) {
  const paint = new T.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.62 })
  const glass = new T.MeshStandardMaterial({ color: 0x162433, roughness: 0.12, metalness: 0.88 })
  const trim = new T.MeshStandardMaterial({ color: 0x1d222b, roughness: 0.62, metalness: 0.3 })
  const hBody = kind === 3 ? 0.78 : 0.62
  const len = kind === 3 ? 4.4 : 4.25
  const chassis = new T.Mesh(new T.BoxGeometry(1.88, hBody, len), paint)
  chassis.position.y = 0.52 + hBody * 0.5
  chassis.castShadow = true
  chassis.receiveShadow = true
  group.add(chassis)

  const cabinLen = kind === 3 ? 2.65 : kind === 0 ? 1.85 : 2.18
  const cabin = new T.Mesh(new T.BoxGeometry(1.64, kind === 3 ? 0.68 : 0.52, cabinLen), glass)
  cabin.position.set(0, 0.52 + hBody + (kind === 3 ? 0.3 : 0.24), kind === 3 ? 0.25 : 0.18)
  cabin.castShadow = true
  group.add(cabin)

  const roof = new T.Mesh(new T.BoxGeometry(1.62, 0.08, cabinLen - 0.12), paint)
  roof.position.set(0, cabin.position.y + (kind === 3 ? 0.36 : 0.28), cabin.position.z)
  group.add(roof)

  for (const z of [-len * 0.5, len * 0.5]) {
    const bumper = new T.Mesh(new T.BoxGeometry(1.92, 0.2, 0.16), trim)
    bumper.position.set(0, 0.44, z)
    group.add(bumper)
  }
  if (kind === 2) {
    const sign = new T.Mesh(
      new T.BoxGeometry(0.62, 0.18, 0.22),
      new T.MeshBasicMaterial({ color: 0xffe480 }),
    )
    sign.position.set(0, roof.position.y + 0.13, 0.05)
    group.add(sign)
  }
}

function buildVehicleMesh(spec) {
  const root = new T.Group()
  root.name = spec.label
  const bodyPivot = new T.Group()
  root.add(bodyPivot)

  const tireMat = new T.MeshStandardMaterial({ color: 0x17191d, roughness: 0.85 })
  const rimMat = new T.MeshStandardMaterial({ color: 0xb7c0cc, roughness: 0.35, metalness: 0.8 })
  const headMat = new T.MeshBasicMaterial({ color: 0xfff3cf })
  const tailMat = new T.MeshBasicMaterial({ color: 0xbb221e })

  let usedAuthored = false
  try {
    const parts = geometry21(spec.kind, 0)
    if (parts?.body) {
      const paint = new T.MeshStandardMaterial({ color: spec.color, roughness: 0.28, metalness: 0.62 })
      const glass = new T.MeshStandardMaterial({ color: 0x162433, roughness: 0.12, metalness: 0.88 })
      const body = new T.Mesh(parts.body, paint)
      body.castShadow = true
      body.receiveShadow = true
      bodyPivot.add(body)
      if (parts.glass) {
        const g = new T.Mesh(parts.glass, glass)
        bodyPivot.add(g)
      }
      if (parts.trim) {
        const tr = new T.Mesh(parts.trim, new T.MeshStandardMaterial({ color: 0x222730, roughness: 0.65 }))
        bodyPivot.add(tr)
      }
      usedAuthored = true
    }
  } catch {
    usedAuthored = false
  }
  if (!usedAuthored) buildFallbackBody(bodyPivot, spec.color, spec.kind)

  // Headlights & taillights.
  for (const sx of [-0.66, 0.66]) {
    const hl = new T.Mesh(new T.BoxGeometry(0.32, 0.14, 0.08), headMat)
    hl.position.set(sx, 0.72, -2.14)
    bodyPivot.add(hl)
    const tl = new T.Mesh(new T.BoxGeometry(0.36, 0.14, 0.08), tailMat)
    tl.position.set(sx, 0.76, 2.12)
    bodyPivot.add(tl)
  }

  const wheelGeo = new T.CylinderGeometry(0.34, 0.34, 0.24, 14)
  wheelGeo.rotateZ(Math.PI * 0.5)
  const rimGeo = new T.CylinderGeometry(0.19, 0.19, 0.26, 8)
  rimGeo.rotateZ(Math.PI * 0.5)

  const wheels = WHEEL_OFFSETS.map(([ox, oy, oz]) => {
    const pivot = new T.Group()
    pivot.position.set(ox, oy, oz)
    const spin = new T.Group()
    spin.add(new T.Mesh(wheelGeo, tireMat), new T.Mesh(rimGeo, rimMat))
    pivot.add(spin)
    root.add(pivot)
    return { pivot, spin, front: oz < 0 }
  })

  return { root, bodyPivot, wheels, headMat, tailMat }
}

export function createNovaVehicles(scene, { groundAt, collide, getSuitAnchor } = {}) {
  const group = new T.Group()
  group.name = 'Nova Vehicles'
  scene.add(group)

  const vehicles = NOVA_VEHICLE_SPOTS.map(spec => {
    const mesh = buildVehicleMesh(spec)
    const y = groundAt ? groundAt(spec.x, spec.z) : 0
    mesh.root.position.set(spec.x, y, spec.z)
    mesh.root.rotation.y = spec.yaw
    group.add(mesh.root)
    return {
      ...spec,
      spawnX: spec.x,
      spawnZ: spec.z,
      spawnYaw: spec.yaw,
      y,
      speed: 0,
      steer: 0,
      occupied: false,
      mesh,
    }
  })

  const tmpPos = { x: 0, y: 0, z: 0 }

  function nearest(pos, maxDist = VEHICLE_INTERACT_RADIUS) {
    let best = null, bestD = maxDist
    for (const v of vehicles) {
      if (v.occupied) continue
      const d = distXZ(pos, v)
      if (d <= bestD) { bestD = d; best = v }
    }
    return best
  }

  function occupy(id, on) {
    const v = vehicles.find(c => c.id === id)
    if (!v) return null
    v.occupied = !!on
    if (!on) v.steer = 0
    return v
  }

  function seatWorld(v, out) {
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw)
    out.set(v.x - c * 0.36 + s * 0.08, v.y + 0.34, v.z + s * 0.36 + c * 0.08)
    return out
  }

  function exitSpot(v) {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw)
    const x = v.x - c * 1.95
    const z = v.z + s * 1.95
    return { x, y: groundAt ? groundAt(x, z) : v.y, z, yaw: v.yaw }
  }

  function drive(id, dt, { forward = 0, side = 0, brake = false } = {}) {
    const v = vehicles.find(c => c.id === id)
    if (!v) return null
    const maxSpeed = 30
    const maxReverse = -11
    const accel = forward > 0 ? 15.5 : forward < 0 ? 13.5 : 0

    if (brake) {
      const decel = 26 * dt
      if (Math.abs(v.speed) <= decel) v.speed = 0
      else v.speed -= Math.sign(v.speed) * decel
    } else if (forward !== 0) {
      v.speed += forward * accel * dt
      v.speed = Math.max(maxReverse, Math.min(maxSpeed, v.speed))
    } else {
      v.speed *= Math.exp(-dt * 2.8)
      if (Math.abs(v.speed) < 0.08) v.speed = 0
    }

    const wantSteer = -side * 0.56
    v.steer += (wantSteer - v.steer) * (1 - Math.exp(-dt * 11))
    const turnFactor = Math.min(1, Math.abs(v.speed) / 4.5) * (v.speed >= 0 ? 1 : -1)
    v.yaw += v.steer * turnFactor * 2.4 * dt

    const nx = v.x - Math.sin(v.yaw) * v.speed * dt
    const nz = v.z - Math.cos(v.yaw) * v.speed * dt
    const nextY = groundAt ? groundAt(nx, nz) : 0

    // Prevent driving into open ocean/water.
    if (nextY < -1.5) {
      v.speed *= -0.25
    } else {
      tmpPos.x = nx; tmpPos.y = nextY; tmpPos.z = nz
      if (collide && collide(tmpPos, 1.55)) v.speed *= 0.45

      // Avoid clipping through the parked unoccupied AEGIS suit.
      const anchor = getSuitAnchor?.()
      if (anchor?.exists && !anchor.occupied) {
        const dx = tmpPos.x - anchor.x, dz = tmpPos.z - anchor.z
        const d = Math.hypot(dx, dz)
        if (d < 2.2 && d > 1e-4) {
          tmpPos.x = anchor.x + (dx / d) * 2.2
          tmpPos.z = anchor.z + (dz / d) * 2.2
          v.speed *= 0.35
        }
      }

      v.x = tmpPos.x
      v.z = tmpPos.z
      v.y = groundAt ? groundAt(v.x, v.z) : 0
    }

    v.mesh.root.position.set(v.x, v.y, v.z)
    v.mesh.root.rotation.y = v.yaw
    v.mesh.bodyPivot.rotation.z = -v.steer * Math.min(1, Math.abs(v.speed) / 22) * 0.055
    v.mesh.bodyPivot.rotation.x = brake && Math.abs(v.speed) > 1 ? 0.03 : -forward * 0.015
    for (const w of v.mesh.wheels) {
      if (w.front) w.pivot.rotation.y = v.steer * 0.72
      w.spin.rotation.x -= (v.speed * dt) / 0.34
    }
    return v
  }

  function updateLights(dusk = 0) {
    for (const v of vehicles) {
      v.mesh.headMat.color.setHex(dusk > 0.2 || v.occupied ? 0xfff8dc : 0xc8ccd2)
      v.mesh.tailMat.color.setHex(v.occupied ? 0xff3b2f : 0x8f221d)
    }
  }

  function reset() {
    for (const v of vehicles) {
      v.x = v.spawnX
      v.z = v.spawnZ
      v.y = groundAt ? groundAt(v.x, v.z) : 0
      v.yaw = v.spawnYaw
      v.speed = 0
      v.steer = 0
      v.occupied = false
      v.mesh.root.position.set(v.x, v.y, v.z)
      v.mesh.root.rotation.y = v.yaw
      v.mesh.bodyPivot.rotation.set(0, 0, 0)
    }
  }

  return { group, vehicles, nearest, occupy, seatWorld, exitSpot, drive, updateLights, reset }
}
