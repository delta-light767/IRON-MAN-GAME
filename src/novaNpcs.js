// Living Nova Coast sidewalk pedestrians with varied appearances, autonomous patrol/idle/startle
// behaviors, obstacle avoidance, distance-based simulation throttling, and contextual conversations.
import * as T from 'three'

export const NPC_PROFILES = Object.freeze([
  { name: 'Maya Chen',      role: 'Architect',         x: 1018, z: 280, dir: 1,  coat: 0x3b6e8c, pants: 0x262d38, skin: 0xe3b18f, hair: 0x1b1614, line: 'Bayfront House just finished renovations — the front door is unlocked if you want a look upstairs.' },
  { name: 'Devon Brooks',   role: 'Harbor Worker',     x: 1004, z: 285, dir: -1, coat: 0xd97a26, pants: 0x2d343e, skin: 0x8f5738, hair: 0x181412, line: 'Morning deliveries are lined up by Harbor Market. Watch the cones on the corner.' },
  { name: 'Elena Rostova',  role: 'Barista',           x: 1030, z: 215, dir: 1,  coat: 0x8c3a32, pants: 0x1f252e, skin: 0xedd0b9, hair: 0x4f301f, line: 'Coastline Café is open right across the street. Grab a seat by the booth whenever you like.' },
  { name: 'Marcus Hale',    role: 'Transit Inspector', x: 1126, z: 274, dir: -1, coat: 0x2d4e43, pants: 0x262b31, skin: 0x6f432b, hair: 0x1a1512, line: 'All three bay bridges are clear today. The coastal coupe near the spawn is ready for a drive.' },
  { name: 'Priya Nair',     role: 'City Planner',      x: 1344, z: 214, dir: 1,  coat: 0x5c4278, pants: 0x2a2f3a, skin: 0xc28661, hair: 0x181312, line: 'Welcome to Civic Plaza! Nova Civic Hall and Plaza Apartments are both open to explore inside.' },
  { name: 'Lucas Alvarez',  role: 'Photographer',      x: 1384, z: 196, dir: -1, coat: 0x4b5968, pants: 0x333942, skin: 0xcf946e, hair: 0x231a14, line: 'Best skyline light hits the bay around sunset. Ever climbed on top of a parked car for a shot?' },
  { name: 'Hannah Kim',     role: 'Store Clerk',       x: 1106, z: 258, dir: 1,  coat: 0x2f6880, pants: 0x232a35, skin: 0xe8c0a2, hair: 0x1b1514, line: 'Harbor Market keeps the drink cooler stocked right along the back wall.' },
  { name: 'Owen Mercer',    role: 'Courier',           x: 1280, z: 268, dir: -1, coat: 0xb58a2d, pants: 0x242830, skin: 0xdca582, hair: 0x5e412c, line: 'Running packages between Horizon Tower and the Eastside Flats all morning.' },
  { name: 'Sofia Patel',    role: 'Resident',          x: 1612, z: 245, dir: 1,  coat: 0x9c4558, pants: 0x28313d, skin: 0xb87e59, hair: 0x1e1612, line: 'Quiet street over in Oakview. Feel free to head up the stairs and check the view from the upper room.' },
  { name: 'Tariq Hassan',   role: 'Mechanic',          x: 1475, z: 280, dir: -1, coat: 0x3d4f5c, pants: 0x22262c, skin: 0xa46c49, hair: 0x161210, line: 'We just tuned up the Bay Utility SUV and pickup truck down by the avenue.' },
  { name: 'Claire Bennett', role: 'Chef',              x: 1492, z: 224, dir: 1,  coat: 0xe8edf2, pants: 0x262930, skin: 0xefc9b0, hair: 0x70492e, line: 'Pier Bistro opens early for the coastal crowd. Step inside anytime!' },
  { name: 'Noah Sterling',  role: 'Jogger',            x: 938,  z: 270, dir: -1, coat: 0x2e825a, pants: 0x1f2630, skin: 0xd6a07e, hair: 0x362418, line: 'Nothing beats jogging the waterfront boardwalk before traffic picks up.' },
])

export function createNovaNpcs(scene, { groundAt } = {}) {
  const root = new T.Group()
  root.name = 'Nova Coast NPCs'
  scene.add(root)

  const bodyGeo = new T.BoxGeometry(0.42, 0.56, 0.24)
  const headGeo = new T.SphereGeometry(0.145, 10, 10)
  const hairGeo = new T.SphereGeometry(0.152, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58)
  const legGeo = new T.BoxGeometry(0.15, 0.72, 0.16)
  const armGeo = new T.BoxGeometry(0.11, 0.52, 0.12)

  const npcs = NPC_PROFILES.map((p, idx) => {
    const g = new T.Group()
    g.name = p.name
    const coatMat = new T.MeshStandardMaterial({ color: p.coat, roughness: 0.78 })
    const pantsMat = new T.MeshStandardMaterial({ color: p.pants, roughness: 0.85 })
    const skinMat = new T.MeshStandardMaterial({ color: p.skin, roughness: 0.72 })
    const hairMat = new T.MeshStandardMaterial({ color: p.hair, roughness: 0.86 })

    const torso = new T.Mesh(bodyGeo, coatMat)
    torso.position.y = 1.12
    torso.castShadow = true
    const head = new T.Mesh(headGeo, skinMat)
    head.position.y = 1.56
    const hair = new T.Mesh(hairGeo, hairMat)
    hair.position.y = 1.58

    const lLeg = new T.Group(); lLeg.position.set(-0.10, 0.76, 0)
    const lLegM = new T.Mesh(legGeo, pantsMat); lLegM.position.y = -0.36; lLeg.add(lLegM)
    const rLeg = new T.Group(); rLeg.position.set(0.10, 0.76, 0)
    const rLegM = new T.Mesh(legGeo, pantsMat); rLegM.position.y = -0.36; rLeg.add(rLegM)

    const lArm = new T.Group(); lArm.position.set(-0.27, 1.34, 0)
    const lArmM = new T.Mesh(armGeo, coatMat); lArmM.position.y = -0.24; lArm.add(lArmM)
    const rArm = new T.Group(); rArm.position.set(0.27, 1.34, 0)
    const rArmM = new T.Mesh(armGeo, coatMat); rArmM.position.y = -0.24; rArm.add(rArmM)

    g.add(torso, head, hair, lLeg, rLeg, lArm, rArm)
    const y = groundAt ? groundAt(p.x, p.z) : 0.06
    g.position.set(p.x, y, p.z)
    root.add(g)

    const axis = idx % 2 === 0 ? 'x' : 'z'
    return {
      id: `npc_${idx}`,
      ...p,
      axis,
      homeX: p.x,
      homeZ: p.z,
      x: p.x,
      y,
      z: p.z,
      yaw: axis === 'x' ? (p.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) : (p.dir > 0 ? Math.PI : 0),
      patrolSpan: 11 + (idx % 4) * 5,
      offset: 0,
      speed: 1.15 + (idx % 3) * 0.25,
      phase: idx * 1.3,
      pauseTimer: 0,
      talking: false,
      startledTimer: 0,
      group: g,
      lLeg,
      rLeg,
      lArm,
      rArm,
    }
  })

  function nearest(pos, maxDist = 3.2) {
    let best = null, bestD = maxDist
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i]
      const d = Math.hypot(pos.x - n.x, pos.z - n.z)
      if (d <= bestD && Math.abs((pos.y ?? 0) - n.y) < 2.2) {
        bestD = d
        best = n
      }
    }
    return best
  }

  function startTalk(npc, playerPos) {
    if (!npc) return
    npc.talking = true
    if (playerPos) {
      npc.yaw = Math.atan2(-(playerPos.x - npc.x), -(playerPos.z - npc.z))
    }
  }

  function endTalk(npc) {
    if (npc) npc.talking = false
  }

  function startleNear(pos, radius = 14) {
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i]
      if (Math.hypot(n.x - pos.x, n.z - pos.z) <= radius) {
        n.startledTimer = 1.6
      }
    }
  }

  function update(dt, viewerPos, playerPos = null) {
    const k = Math.min(0.06, Math.max(0.001, dt || 0.016))
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i]
      const dist = viewerPos ? Math.hypot(viewerPos.x - n.x, viewerPos.z - n.z) : 0
      n.group.visible = dist < 140
      if (dist > 140) continue

      if (n.startledTimer > 0) n.startledTimer = Math.max(0, n.startledTimer - k)

      let moving = false
      if (n.talking && playerPos) {
        n.yaw = Math.atan2(-(playerPos.x - n.x), -(playerPos.z - n.z))
      } else if (n.startledTimer > 0) {
        moving = false
      } else if (n.pauseTimer > 0) {
        n.pauseTimer -= k
      } else {
        // Yield politely if the player is standing right in front
        const closeToPlayer = playerPos && Math.hypot(playerPos.x - n.x, playerPos.z - n.z) < 2.1
        if (!closeToPlayer) {
          moving = true
          n.offset += n.dir * n.speed * k
          if (Math.abs(n.offset) >= n.patrolSpan) {
            n.offset = Math.sign(n.offset) * n.patrolSpan
            n.dir = -n.dir
            n.pauseTimer = 1.4 + (i % 3) * 0.8
          }
          n.x = n.axis === 'x' ? n.homeX + n.offset : n.homeX
          n.z = n.axis === 'z' ? n.homeZ + n.offset : n.homeZ
          n.yaw = n.axis === 'x' ? (n.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) : (n.dir > 0 ? Math.PI : 0)
        }
      }

      n.y = groundAt ? groundAt(n.x, n.z) : n.y
      n.group.position.set(n.x, n.y, n.z)
      n.group.rotation.y = n.yaw

      if (moving) {
        n.phase += k * (n.speed * 4.8)
        const s = Math.sin(n.phase) * 0.48
        n.lLeg.rotation.x = s
        n.rLeg.rotation.x = -s
        n.lArm.rotation.x = -s * 0.65
        n.rArm.rotation.x = s * 0.65
      } else if (n.talking) {
        n.phase += k * 2.5
        n.lLeg.rotation.x *= 0.85
        n.rLeg.rotation.x *= 0.85
        n.lArm.rotation.x = -0.35 + Math.sin(n.phase) * 0.14
        n.rArm.rotation.x = -0.25 + Math.cos(n.phase) * 0.12
      } else if (n.startledTimer > 0) {
        n.lLeg.rotation.x *= 0.8
        n.rLeg.rotation.x *= 0.8
        n.lArm.rotation.x = -1.1
        n.rArm.rotation.x = -1.1
      } else {
        n.lLeg.rotation.x *= 0.85
        n.rLeg.rotation.x *= 0.85
        n.lArm.rotation.x *= 0.85
        n.rArm.rotation.x *= 0.85
      }
    }
  }

  return { root, npcs, nearest, startTalk, endTalk, startleNear, update }
}
