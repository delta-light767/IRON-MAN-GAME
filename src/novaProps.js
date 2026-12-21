// Dynamic interactive street & waterfront props for Nova Coast with pure
// Node-testable physics, two-way momentum transfer against the pilot/ragdoll,
// and pooled surface-specific contact particle bursts.
import { SURFACES, resolveContactImpulse } from './physicsSurfaces.js'

export const PROP_DEFS = Object.freeze({
  cone:   Object.freeze({ id: 'cone',   label: 'Traffic Cone',  r: 0.24, h: 0.68, mass: 3.4,  restitution: 0.22, drag: 1.8 }),
  crate:  Object.freeze({ id: 'crate',  label: 'Wooden Crate',  r: 0.42, h: 0.72, mass: 18.0, restitution: 0.14, drag: 2.6 }),
  barrel: Object.freeze({ id: 'barrel', label: 'Steel Barrel',  r: 0.34, h: 0.92, mass: 26.0, restitution: 0.24, drag: 1.5 }),
  buoy:   Object.freeze({ id: 'buoy',   label: 'Rescue Buoy',   r: 0.32, h: 0.32, mass: 5.5,  restitution: 0.35, drag: 1.9 }),
})

// Curated clusters right near NOVA_SPAWN, west boardwalk, harbor port, and north beach.
export const DEFAULT_PROP_SPOTS = Object.freeze([
  // Right along Nova Spawn plaza/street (immediately interactive on exit!)
  { kind: 'cone',   x: 1004.5, z: 292.0 },
  { kind: 'cone',   x: 1004.5, z: 294.2 },
  { kind: 'cone',   x: 1004.5, z: 298.0 },
  { kind: 'crate',  x: 1002.2, z: 290.8 },
  { kind: 'crate',  x: 1001.6, z: 291.7 },
  { kind: 'barrel', x: 1006.8, z: 289.2 },
  { kind: 'barrel', x: 1008.0, z: 289.4 },
  { kind: 'cone',   x: 1017.2, z: 300.5 },
  { kind: 'crate',  x: 1018.4, z: 291.5 },
  // West wooden boardwalk promenade
  { kind: 'buoy',   x: 924.0,  z: 290.0 },
  { kind: 'crate',  x: 928.5,  z: 285.0 },
  { kind: 'barrel', x: 922.0,  z: 118.0 },
  // Southwest harbor container port (metal deck)
  { kind: 'barrel', x: 974.0,  z: 404.0 },
  { kind: 'barrel', x: 975.2,  z: 405.0 },
  { kind: 'crate',  x: 980.0,  z: 412.0 },
  // North sandy beach & shallow water line
  { kind: 'buoy',   x: 1320.0, z: -486.0 },
  { kind: 'buoy',   x: 1324.0, z: -512.0 },
  { kind: 'crate',  x: 1316.0, z: -492.0 },
])

const GRAVITY = 14.2
const FIXED_DT = 1 / 60

// Pure physics simulation factory (zero Three.js deps -> directly unit-testable in Node).
export function createPropPhysics(spots = DEFAULT_PROP_SPOTS, sampleSurface = null) {
  const sample = sampleSurface || (() => ({ y: 0, nx: 0, ny: 1, nz: 0, waterLevel: -1.15, surface: SURFACES.concrete }))
  const items = spots.map((s, i) => {
    const def = PROP_DEFS[s.kind] || PROP_DEFS.cone
    const info = sample(s.x, s.z, 0.5)
    return {
      id: i,
      kind: def.id,
      r: def.r,
      h: def.h,
      mass: def.mass,
      invMass: 1 / def.mass,
      restitution: def.restitution,
      drag: def.drag,
      x: s.x,
      y: (info.y ?? 0) + def.h * 0.5,
      z: s.z,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: (i * 1.17) % (Math.PI * 2), rz: 0,
      wx: 0, wy: 0, wz: 0,
      sleeping: true,
      sleepTimer: 1,
      surface: info.surface || SURFACES.concrete,
    }
  })

  const impacts = []
  let accum = 0

  function wake(p) {
    p.sleeping = false
    p.sleepTimer = 0
  }

  function applyImpulse(p, ix, iy, iz) {
    wake(p)
    p.vx += ix * p.invMass
    p.vy += iy * p.invMass
    p.vz += iz * p.invMass
    // Spin proportional to lateral shove for believable tip-and-tumble.
    p.wx += (iz * p.invMass) * 2.1
    p.wz -= (ix * p.invMass) * 2.1
    p.wy += ((ix - iz) * p.invMass) * 0.45
  }

  // Two-way collision between walking pilot capsule & dynamic street props.
  function interactWithWalker(pos, vel, radius = 0.42, mass = 82) {
    let hitAny = false
    const walkerInv = 1 / mass
    for (let i = 0; i < items.length; i++) {
      const p = items[i]
      if (pos.y > p.y + p.h * 0.7 || pos.y + 1.8 < p.y - p.h * 0.6) continue
      const dx = p.x - pos.x
      const dz = p.z - pos.z
      const minD = p.r + radius
      const d2 = dx * dx + dz * dz
      if (d2 >= minD * minD || d2 < 1e-8) continue
      const d = Math.sqrt(d2)
      const nx = dx / d, nz = dz / d
      const pen = minD - d

      // Weighted positional separation.
      const totalInv = walkerInv + p.invMass
      pos.x -= nx * pen * (walkerInv / totalInv)
      pos.z -= nz * pen * (walkerInv / totalInv)
      p.x += nx * pen * (p.invMass / totalInv)
      p.z += nz * pen * (p.invMass / totalInv)

      const rvx = p.vx - vel.x
      const rvz = p.vz - vel.z
      const vn = rvx * nx + rvz * nz
      if (vn < 0) {
        const j = -(1 + 0.35) * vn / totalInv
        applyImpulse(p, nx * j, Math.max(0.35, -vn * 0.25) * p.mass * 0.16, nz * j)
        vel.x -= nx * j * walkerInv
        vel.z -= nz * j * walkerInv
        if (-vn > 1.8 && impacts.length < 8) {
          impacts.push({ x: p.x, y: p.y - p.h * 0.25, z: p.z, speed: -vn, surface: p.surface })
        }
      } else {
        wake(p)
      }
      hitAny = true
    }
    return hitAny
  }

  // Two-way collision between live 13-node character ragdoll & dynamic props.
  function interactWithCharacter(charPhys) {
    const nodes = charPhys?.nodes
    if (!nodes) return false
    let hitAny = false
    for (let i = 0; i < items.length; i++) {
      const p = items[i]
      for (let j = 0; j < nodes.length; j++) {
        const n = nodes[j]
        const dx = p.x - n.x
        const dy = p.y - n.y
        const dz = p.z - n.z
        const minD = p.r + n.r
        const d2 = dx * dx + dy * dy + dz * dz
        if (d2 >= minD * minD || d2 < 1e-8) continue
        const d = Math.sqrt(d2)
        const nx = dx / d, ny = dy / d, nz = dz / d
        const pen = minD - d
        const invSum = p.invMass + n.invMass

        p.x += nx * pen * (p.invMass / invSum)
        p.y += ny * pen * (p.invMass / invSum)
        p.z += nz * pen * (p.invMass / invSum)
        n.x -= nx * pen * (n.invMass / invSum)
        n.y -= ny * pen * (n.invMass / invSum)
        n.z -= nz * pen * (n.invMass / invSum)

        const vn = (p.vx - n.vx) * nx + (p.vy - n.vy) * ny + (p.vz - n.vz) * nz
        if (vn < 0) {
          const imp = -(1 + 0.25) * vn / invSum
          applyImpulse(p, nx * imp, Math.max(0, ny * imp), nz * imp)
          n.vx -= nx * imp * n.invMass
          n.vy -= ny * imp * n.invMass
          n.vz -= nz * imp * n.invMass
          charPhys.wake?.()
          if (-vn > 1.5 && impacts.length < 8) {
            impacts.push({ x: p.x, y: p.y, z: p.z, speed: -vn, surface: p.surface })
          }
        }
        hitAny = true
      }
    }
    return hitAny
  }

  function stepOnce(dt) {
    for (let i = 0; i < items.length; i++) {
      const p = items[i]
      if (p.sleeping) continue

      const info = sample(p.x, p.z, p.y)
      const surf = info.surface || SURFACES.concrete
      p.surface = surf
      const floorY = (info.y ?? 0) - surf.sink
      const nx = info.nx ?? 0, ny = info.ny ?? 1, nz = info.nz ?? 0

      // Gravity & hydrodynamic buoyancy (buoys float nicely in shallow water!).
      p.vy -= GRAVITY * dt
      if (surf.id === 'shallowWater' && p.y < (info.waterLevel ?? -1.15) + p.r) {
        const sub = Math.max(0, Math.min(1, ((info.waterLevel ?? -1.15) + p.r - p.y) / (p.r * 2)))
        const buoyMul = p.kind === 'buoy' ? 2.15 : 1.05
        p.vy += GRAVITY * sub * buoyMul * dt
        const wd = Math.exp(-3.2 * sub * dt)
        p.vx *= wd; p.vy *= wd; p.vz *= wd
      }

      const airDamp = Math.exp(-0.28 * dt)
      p.vx *= airDamp; p.vz *= airDamp
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt

      // Angular motion with smooth damping.
      p.rx += p.wx * dt
      p.ry += p.wy * dt
      p.rz += p.wz * dt
      const spinDamp = Math.exp(-3.0 * dt)
      p.wx *= spinDamp; p.wy *= spinDamp; p.wz *= spinDamp

      // Keep prop standing gently upright if resting slow, or tip over smoothly.
      const hSpeed = Math.hypot(p.vx, p.vz)
      const halfH = Math.max(p.r, p.h * 0.5 * Math.abs(Math.cos(p.rx) * Math.cos(p.rz)) + p.r * 0.45 * Math.sin(Math.min(1.57, Math.hypot(p.rx, p.rz))))
      if (p.y - halfH < floorY) {
        p.y = floorY + halfH
        const res = resolveContactImpulse(p, nx, ny, nz, {
          friction: surf.friction,
          staticFriction: surf.staticFriction,
          restitution: Math.min(p.restitution, surf.restitution + 0.14),
          linearDrag: Math.max(p.drag, surf.linearDrag),
          viscousDrag: surf.viscousDrag,
        }, dt)
        if (res.impactSpeed > 1.8 && impacts.length < 8) {
          impacts.push({ x: p.x, y: floorY + 0.08, z: p.z, speed: res.impactSpeed, surface: surf })
        }
        if (ny < surf.slopeSlipCos) {
          p.vx += nx * (1 - ny) * GRAVITY * 1.1 * dt
          p.vz += nz * (1 - ny) * GRAVITY * 1.1 * dt
        }
        // Gently settle tilt toward either upright or lying flat on its side.
        const tilt = Math.hypot(p.rx, p.rz)
        if (hSpeed < 0.8) {
          const targetTilt = tilt > 0.72 ? Math.PI * 0.5 : 0
          const scale = tilt > 1e-4 ? (tilt + (targetTilt - tilt) * Math.min(1, dt * 6.5)) / tilt : 0
          p.rx *= scale; p.rz *= scale
        }
      }

      // Simple prop-vs-prop push separation.
      for (let j = i + 1; j < items.length; j++) {
        const q = items[j]
        const dx = q.x - p.x, dz = q.z - p.z
        const minD = p.r + q.r
        const d2 = dx * dx + dz * dz
        if (d2 >= minD * minD || d2 < 1e-8) continue
        const d = Math.sqrt(d2)
        const sx = dx / d, sz = dz / d
        const pen = (minD - d) * 0.5
        p.x -= sx * pen; p.z -= sz * pen
        q.x += sx * pen; q.z += sz * pen
        const vn = (q.vx - p.vx) * sx + (q.vz - p.vz) * sz
        if (vn < 0) {
          const imp = -1.2 * vn / (p.invMass + q.invMass)
          p.vx -= sx * imp * p.invMass; p.vz -= sz * imp * p.invMass
          q.vx += sx * imp * q.invMass; q.vz += sz * imp * q.invMass
          wake(p); wake(q)
        }
      }

      const spdSq = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz + p.wx * p.wx * 0.25 + p.wz * p.wz * 0.25
      if (p.y - halfH <= floorY + 0.03 && spdSq < 0.04) {
        p.sleepTimer += dt
        if (p.sleepTimer >= 0.55) {
          p.sleeping = true
          p.vx = p.vy = p.vz = p.wx = p.wy = p.wz = 0
        }
      } else {
        p.sleepTimer = 0
      }
    }
  }

  function step(dt) {
    impacts.length = 0
    accum += Math.min(0.06, Math.max(0.001, dt || FIXED_DT))
    while (accum >= FIXED_DT) {
      stepOnce(FIXED_DT)
      accum -= FIXED_DT
    }
    return impacts
  }

  return { items, impacts, step, interactWithWalker, interactWithCharacter, applyImpulse, wake }
}

// Three.js visual prop manager + pooled surface contact particle bursts.
export async function createNovaProps(scene, sampleSurface) {
  const T = await import('three')
  return buildNovaPropsWithThree(T, scene, sampleSurface)
}

export function createNovaPropsSync(T, scene, sampleSurface, spots = DEFAULT_PROP_SPOTS) {
  return buildNovaPropsWithThree(T, scene, sampleSurface, spots)
}

function buildNovaPropsWithThree(T, scene, sampleSurface, spots = DEFAULT_PROP_SPOTS) {
  const physics = createPropPhysics(spots, sampleSurface)
  const group = new T.Group()
  group.name = 'Nova Dynamic Props'
  scene.add(group)

  const matOrange = new T.MeshStandardMaterial({ color: 0xec5b1f, roughness: 0.62, metalness: 0.06 })
  const matWhite = new T.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.45, metalness: 0.08 })
  const matDark = new T.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.88, metalness: 0.12 })
  const matWood = new T.MeshStandardMaterial({ color: 0xa2774b, roughness: 0.84, metalness: 0.04 })
  const matWoodTrim = new T.MeshStandardMaterial({ color: 0x6f4e2e, roughness: 0.88, metalness: 0.05 })
  const matSteel = new T.MeshStandardMaterial({ color: 0x3b6588, roughness: 0.42, metalness: 0.66 })
  const matSteelBand = new T.MeshStandardMaterial({ color: 0xbac7d4, roughness: 0.34, metalness: 0.78 })
  const matBuoy = new T.MeshStandardMaterial({ color: 0xe63c32, roughness: 0.48, metalness: 0.08 })

  const meshes = physics.items.map(p => {
    const g = new T.Group()
    if (p.kind === 'cone') {
      const base = new T.Mesh(new T.BoxGeometry(0.46, 0.06, 0.46), matDark)
      base.position.y = -0.31
      base.castShadow = true; base.receiveShadow = true
      const body = new T.Mesh(new T.CylinderGeometry(0.055, 0.19, 0.62, 14), matOrange)
      body.position.y = 0.02
      body.castShadow = true; body.receiveShadow = true
      const band = new T.Mesh(new T.CylinderGeometry(0.092, 0.125, 0.12, 14), matWhite)
      band.position.y = 0.08
      g.add(base, body, band)
    } else if (p.kind === 'crate') {
      const box = new T.Mesh(new T.BoxGeometry(0.76, 0.72, 0.76), matWood)
      box.castShadow = true; box.receiveShadow = true
      const trimT = new T.Mesh(new T.BoxGeometry(0.80, 0.08, 0.80), matWoodTrim)
      trimT.position.y = 0.32
      const trimB = new T.Mesh(new T.BoxGeometry(0.80, 0.08, 0.80), matWoodTrim)
      trimB.position.y = -0.32
      g.add(box, trimT, trimB)
    } else if (p.kind === 'barrel') {
      const drum = new T.Mesh(new T.CylinderGeometry(0.32, 0.32, 0.92, 16), matSteel)
      drum.castShadow = true; drum.receiveShadow = true
      const b1 = new T.Mesh(new T.CylinderGeometry(0.335, 0.335, 0.05, 16), matSteelBand)
      b1.position.y = 0.16
      const b2 = b1.clone(); b2.position.y = -0.16
      g.add(drum, b1, b2)
    } else {
      const ring = new T.Mesh(new T.TorusGeometry(0.24, 0.085, 10, 18), matBuoy)
      ring.rotation.x = Math.PI * 0.5
      ring.castShadow = true; ring.receiveShadow = true
      const stripe = new T.Mesh(new T.TorusGeometry(0.24, 0.088, 8, 6, 0.8), matWhite)
      stripe.rotation.x = Math.PI * 0.5
      g.add(ring, stripe)
    }
    g.position.set(p.x, p.y, p.z)
    g.rotation.set(p.rx, p.ry, p.rz)
    group.add(g)
    return g
  })

  // Pooled surface contact particle system (dust, sand, mud, splash, metal sparks).
  const MAX_PARTICLES = 64
  const pGeo = new T.SphereGeometry(0.065, 6, 6)
  const particles = Array.from({ length: MAX_PARTICLES }, () => {
    const mat = new T.MeshBasicMaterial({ color: 0xd9c296, transparent: true, opacity: 0, depthWrite: false })
    const mesh = new T.Mesh(pGeo, mat)
    mesh.visible = false
    group.add(mesh)
    return { mesh, mat, life: 0, maxLife: 0.45, vx: 0, vy: 0, vz: 0, water: false }
  })
  let pCursor = 0

  function emitBurst(x, y, z, surface, intensity = 1) {
    const surf = surface || SURFACES.concrete
    const count = Math.min(8, Math.max(2, Math.round(intensity * 3)))
    const isWater = surf.id === 'shallowWater'
    const isMetal = surf.id === 'metal'
    const color = isMetal ? 0xffd27a : (surf.dustColor ?? 0xbcb8ad)
    for (let i = 0; i < count; i++) {
      const pt = particles[pCursor]
      pCursor = (pCursor + 1) % MAX_PARTICLES
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.65
      const spd = (isWater ? 1.8 : 1.1) + Math.random() * 1.9 * Math.min(2, intensity)
      pt.mesh.position.set(x + Math.cos(ang) * 0.08, y + 0.05, z + Math.sin(ang) * 0.08)
      pt.mesh.scale.setScalar(isWater ? 0.9 + Math.random() * 0.8 : isMetal ? 0.45 : 0.75 + Math.random() * 0.95)
      pt.mat.color.setHex(color)
      pt.mat.opacity = isMetal ? 0.95 : 0.68
      pt.vx = Math.cos(ang) * spd
      pt.vy = (isWater ? 2.6 : isMetal ? 2.2 : 1.1) + Math.random() * 1.6 * Math.min(1.6, intensity)
      pt.vz = Math.sin(ang) * spd
      pt.life = 0
      pt.maxLife = isWater ? 0.55 : isMetal ? 0.28 : 0.48
      pt.water = isWater
      pt.mesh.visible = true
    }
  }

  function update(dt, { walkerPos = null, walkerVel = null, charPhys = null } = {}) {
    if (charPhys?.isPhysicsActive) {
      physics.interactWithCharacter(charPhys)
    } else if (walkerPos && walkerVel) {
      physics.interactWithWalker(walkerPos, walkerVel)
    }

    const propHits = physics.step(dt)
    for (let i = 0; i < propHits.length; i++) {
      const h = propHits[i]
      emitBurst(h.x, h.y, h.z, h.surface, Math.min(2.2, h.speed * 0.35))
    }
    if (charPhys?.impactEvents?.length) {
      for (let i = 0; i < charPhys.impactEvents.length; i++) {
        const ev = charPhys.impactEvents[i]
        emitBurst(ev.x, ev.y, ev.z, ev.surface, Math.min(2.6, ev.speed * 0.38))
      }
    }

    for (let i = 0; i < physics.items.length; i++) {
      const p = physics.items[i]
      const m = meshes[i]
      m.position.set(p.x, p.y, p.z)
      m.rotation.set(p.rx, p.ry, p.rz)
    }

    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i]
      if (!pt.mesh.visible) continue
      pt.life += dt
      if (pt.life >= pt.maxLife) {
        pt.mesh.visible = false
        pt.mat.opacity = 0
        continue
      }
      const t = pt.life / pt.maxLife
      pt.vy -= (pt.water ? 9.5 : 4.2) * dt
      pt.mesh.position.x += pt.vx * dt
      pt.mesh.position.y += pt.vy * dt
      pt.mesh.position.z += pt.vz * dt
      pt.mat.opacity = (1 - t) * (pt.water ? 0.72 : 0.62)
      pt.mesh.scale.multiplyScalar(1 + dt * (pt.water ? 0.45 : 1.15))
    }
  }

  return { group, physics, emitBurst, update }
}
