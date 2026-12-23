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
  const glass = new T.MeshStandardMaterial({ color: 0x1e3850, roughness: 0.12, metalness: 0.42, transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide })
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

function buildTruckBody(group, color) {
  const paint = new T.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.58 })
  const glass = new T.MeshStandardMaterial({ color: 0x1e3850, roughness: 0.12, metalness: 0.42, transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide })
  const trim = new T.MeshStandardMaterial({ color: 0x1d222b, roughness: 0.66, metalness: 0.3 })
  const chassis = new T.Mesh(new T.BoxGeometry(1.96, 0.52, 4.85), trim)
  chassis.position.set(0, 0.68, 0)
  chassis.castShadow = true; chassis.receiveShadow = true
  group.add(chassis)
  const frontCab = new T.Mesh(new T.BoxGeometry(1.94, 0.58, 2.55), paint)
  frontCab.position.set(0, 0.98, -1.12)
  frontCab.castShadow = true
  group.add(frontCab)
  const glassCab = new T.Mesh(new T.BoxGeometry(1.72, 0.62, 1.56), glass)
  glassCab.position.set(0, 1.56, -0.45)
  group.add(glassCab)
  const roof = new T.Mesh(new T.BoxGeometry(1.74, 0.08, 1.48), paint)
  roof.position.set(0, 1.90, -0.45)
  group.add(roof)
  // Open rear pickup cargo bed walls
  const bedFloor = new T.Mesh(new T.BoxGeometry(1.86, 0.12, 2.25), trim)
  bedFloor.position.set(0, 0.88, 1.25)
  group.add(bedFloor)
  for (const sx of [-0.91, 0.91]) {
    const wall = new T.Mesh(new T.BoxGeometry(0.12, 0.48, 2.25), paint)
    wall.position.set(sx, 1.12, 1.25)
    group.add(wall)
  }
  const tailgate = new T.Mesh(new T.BoxGeometry(1.94, 0.48, 0.12), paint)
  tailgate.position.set(0, 1.12, 2.34)
  group.add(tailgate)
}

function buildMotorcycleBody(group, color) {
  const paint = new T.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.72 })
  const dark = new T.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.65, metalness: 0.45 })
  const chrome = new T.MeshStandardMaterial({ color: 0xc8d2dc, roughness: 0.22, metalness: 0.92 })
  const frame = new T.Mesh(new T.BoxGeometry(0.32, 0.34, 1.45), dark)
  frame.position.set(0, 0.56, 0)
  frame.castShadow = true
  const tank = new T.Mesh(new T.BoxGeometry(0.38, 0.26, 0.68), paint)
  tank.position.set(0, 0.84, -0.18)
  tank.castShadow = true
  const seat = new T.Mesh(new T.BoxGeometry(0.32, 0.12, 0.72), dark)
  seat.position.set(0, 0.74, 0.34)
  const fork = new T.Mesh(new T.BoxGeometry(0.18, 0.66, 0.12), chrome)
  fork.position.set(0, 0.62, -0.68)
  fork.rotation.x = 0.28
  const bar = new T.Mesh(new T.BoxGeometry(0.84, 0.06, 0.06), chrome)
  bar.position.set(0, 1.00, -0.56)
  group.add(frame, tank, seat, fork, bar)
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
  const isMoto = spec.kind === 5
  const isTruck = spec.kind === 4

  let usedAuthored = false
  if (!isMoto && !isTruck) {
    try {
      const parts = geometry21(spec.kind, 0)
      if (parts?.body) {
        const paint = new T.MeshStandardMaterial({ color: spec.color, roughness: 0.28, metalness: 0.62 })
        const glass = new T.MeshStandardMaterial({ color: 0x1e3850, roughness: 0.12, metalness: 0.42, transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide })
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
  }
  if (isMoto) buildMotorcycleBody(bodyPivot, spec.color)
  else if (isTruck) buildTruckBody(bodyPivot, spec.color)
  else if (!usedAuthored) buildFallbackBody(bodyPivot, spec.color, spec.kind)

  // Articulated driver-side hinged door pivot & interior seat/wheel on cars, SUVs & trucks.
  let doorPivot = null
  if (!isMoto) {
    const paint = new T.MeshStandardMaterial({ color: spec.color, roughness: 0.28, metalness: 0.64 })
    const glass = new T.MeshStandardMaterial({ color: 0x1e3850, roughness: 0.12, metalness: 0.42, transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide })
    const handleMat = new T.MeshStandardMaterial({ color: 0xd0d8e2, roughness: 0.3, metalness: 0.85 })
    const interiorMat = new T.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.85 })
    const dashZ = isTruck ? -0.92 : -0.58
    const wheelY = isTruck ? 1.18 : spec.kind === 3 ? 1.04 : 0.94
    const steering = new T.Mesh(new T.TorusGeometry(0.16, 0.025, 8, 16), interiorMat)
    steering.position.set(-0.36, wheelY, dashZ)
    steering.rotation.x = 0.45
    const seatBack = new T.Mesh(new T.BoxGeometry(0.46, 0.56, 0.12), interiorMat)
    seatBack.position.set(-0.36, wheelY - 0.14, isTruck ? -0.18 : 0.30)
    seatBack.rotation.x = -0.14
    bodyPivot.add(steering, seatBack)
    doorPivot = new T.Group()
    doorPivot.position.set(isTruck ? -0.98 : -0.95, 0.86, isTruck ? -0.95 : -0.45)
    const panel = new T.Mesh(new T.BoxGeometry(0.08, 0.56, 1.02), paint)
    panel.position.set(0, 0, 0.51)
    const win = new T.Mesh(new T.BoxGeometry(0.04, 0.36, 0.86), glass)
    win.position.set(0.02, 0.44, 0.51)
    const handle = new T.Mesh(new T.BoxGeometry(0.05, 0.06, 0.16), handleMat)
    handle.position.set(-0.04, 0.14, 0.82)
    doorPivot.add(panel, win, handle)
    bodyPivot.add(doorPivot)
  }

  // Headlights & taillights.
  const zFront = isMoto ? -0.82 : isTruck ? -2.44 : -2.14
  const zRear = isMoto ? 0.82 : isTruck ? 2.40 : 2.12
  const xLight = isMoto ? [0] : [-0.66, 0.66]
  for (const sx of xLight) {
    const hl = new T.Mesh(new T.BoxGeometry(isMoto ? 0.18 : 0.32, 0.14, 0.08), headMat)
    hl.position.set(sx, isMoto ? 0.84 : 0.72, zFront)
    bodyPivot.add(hl)
    const tl = new T.Mesh(new T.BoxGeometry(isMoto ? 0.16 : 0.36, 0.14, 0.08), tailMat)
    tl.position.set(sx, isMoto ? 0.74 : 0.76, zRear)
    bodyPivot.add(tl)
  }

  const wRad = isMoto ? 0.33 : 0.34
  const wThick = isMoto ? 0.14 : 0.24
  const wheelGeo = new T.CylinderGeometry(wRad, wRad, wThick, 14)
  wheelGeo.rotateZ(Math.PI * 0.5)
  const rimGeo = new T.CylinderGeometry(0.19, 0.19, wThick + 0.02, 8)
  rimGeo.rotateZ(Math.PI * 0.5)

  const offsets = isMoto
    ? [[0, wRad, -0.78], [0, wRad, 0.78]]
    : isTruck
      ? [[-0.90, 0.34, -1.52], [0.90, 0.34, -1.52], [-0.90, 0.34, 1.48], [0.90, 0.34, 1.48]]
      : WHEEL_OFFSETS

  const wheels = offsets.map(([ox, oy, oz]) => {
    const pivot = new T.Group()
    pivot.position.set(ox, oy, oz)
    const spin = new T.Group()
    spin.add(new T.Mesh(wheelGeo, tireMat), new T.Mesh(rimGeo, rimMat))
    pivot.add(spin)
    root.add(pivot)
    return { pivot, spin, front: oz < 0 }
  })

  return { root, bodyPivot, doorPivot, wheels, headMat, tailMat, isMoto }
}

export function createNovaVehicles(scene, { groundAt, collide, getSuitAnchor } = {}) {
  const group = new T.Group()
  group.name = 'Nova Vehicles'
  scene.add(group)

  const _fitBox = new T.Box3()
  const _fitSize = new T.Vector3()
  function buildVehicleRecord(spec, dynamic = false) {
    const mesh = buildVehicleMesh(spec)
    const y = groundAt ? groundAt(spec.x, spec.z) : (spec.y ?? 0)
    mesh.root.position.set(0, 0, 0)
    mesh.root.rotation.y = 0
    mesh.bodyPivot.updateMatrixWorld(true)
    _fitBox.setFromObject(mesh.bodyPivot)
    _fitBox.getSize(_fitSize)
    const baseHalfW = spec.kind === 5 ? 0.42 : spec.kind === 4 ? 1.04 : 1.02
    const baseHalfL = spec.kind === 5 ? 1.05 : spec.kind === 4 ? 2.48 : 2.24
    const halfW = Number.isFinite(_fitSize.x) && _fitSize.x > 0.2 ? Math.max(baseHalfW, Math.min(1.35, _fitSize.x * 0.5)) : baseHalfW
    const halfL = Number.isFinite(_fitSize.z) && _fitSize.z > 0.5 ? Math.max(baseHalfL, Math.min(3.0, _fitSize.z * 0.5)) : baseHalfL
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
      doorAngle: 0,
      targetDoorAngle: 0,
      halfW,
      halfL,
      occupied: false,
      dynamic,
      mesh,
    }
  }
  const vehicles = NOVA_VEHICLE_SPOTS.map(spec => buildVehicleRecord(spec, false))

  function spawnDynamic(spec) {
    if (!spec) return null
    const id = spec.id || `city_car_${spec.cityCarId ?? vehicles.length}`
    const existing = vehicles.find(v => v.id === id)
    if (existing) return existing
    const rec = buildVehicleRecord({ ...spec, id }, true)
    vehicles.push(rec)
    return rec
  }

  function clearDynamic() {
    for (let i = vehicles.length - 1; i >= 0; i--) {
      if (vehicles[i].dynamic) {
        group.remove(vehicles[i].mesh.root)
        vehicles.splice(i, 1)
      }
    }
  }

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
    if (v.kind === 5) {
      out.set(v.x + s * 0.28, v.y + 0.48, v.z + c * 0.28)
      return out
    }
    const seatY = v.kind === 4 ? 0.42 : v.kind === 3 ? 0.24 : 0.16
    out.set(v.x - c * 0.36 + s * 0.08, v.y + seatY, v.z + s * 0.36 + c * 0.08)
    return out
  }

  function doorSpot(v) {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw)
    const dOff = v.kind === 5 ? 0.95 : 1.65
    const x = v.x - c * dOff
    const z = v.z + s * dOff
    return { x, y: groundAt ? groundAt(x, z) : v.y, z, yaw: v.yaw }
  }

  function exitSpot(v) {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw)
    const dOff = v.kind === 5 ? 1.05 : 1.95
    const x = v.x - c * dOff
    const z = v.z + s * dOff
    return { x, y: groundAt ? groundAt(x, z) : v.y, z, yaw: v.yaw }
  }

  function setDoorOpen(id, open) {
    const v = vehicles.find(c => c.id === id)
    if (!v) return
    v.targetDoorAngle = open && !v.mesh.isMoto ? -1.08 : 0
  }

  function updateDoors(dt) {
    const k = Math.min(0.06, Math.max(0.001, dt || 0.016))
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i]
      if (!v.mesh.doorPivot) continue
      v.doorAngle += (v.targetDoorAngle - v.doorAngle) * (1 - Math.exp(-k * 10))
      v.mesh.doorPivot.rotation.y = v.doorAngle
    }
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
      v.speed = 0
    } else {
      const prevX = v.x, prevZ = v.z
      tmpPos.x = nx; tmpPos.y = nextY; tmpPos.z = nz
      if (collide) {
        const hit = collide(tmpPos, v, vehicles)
        if (hit) {
          // Stop cleanly right at contact instead of grinding the bumper through the wall/car.
          const movedDx = nx - prevX
          const movedDz = nz - prevZ
          const nDot = typeof hit === 'object' ? (movedDx * hit.nx + movedDz * hit.nz) : -1
          if (nDot <= 0) v.speed = 0
        }
      }

      // Avoid clipping through the parked unoccupied suit shell.
      const anchor = getSuitAnchor?.()
      if (anchor?.exists && !anchor.occupied) {
        const dx = tmpPos.x - anchor.x, dz = tmpPos.z - anchor.z
        const d = Math.hypot(dx, dz)
        const minSuitD = v.halfL * 0.85 + 0.55
        if (d < minSuitD && d > 1e-4) {
          tmpPos.x = anchor.x + (dx / d) * minSuitD
          tmpPos.z = anchor.z + (dz / d) * minSuitD
          v.speed = 0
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
    clearDynamic()
    for (const v of vehicles) {
      v.x = v.spawnX
      v.z = v.spawnZ
      v.y = groundAt ? groundAt(v.x, v.z) : 0
      v.yaw = v.spawnYaw
      v.speed = 0
      v.steer = 0
      v.doorAngle = 0
      v.targetDoorAngle = 0
      if (v.mesh.doorPivot) v.mesh.doorPivot.rotation.y = 0
      v.occupied = false
      v.mesh.root.position.set(v.x, v.y, v.z)
      v.mesh.root.rotation.y = v.yaw
      v.mesh.bodyPivot.rotation.set(0, 0, 0)
    }
  }

  return { group, vehicles, nearest, occupy, seatWorld, doorSpot, exitSpot, setDoorOpen, updateDoors, drive, updateLights, spawnDynamic, clearDynamic, reset }
}
