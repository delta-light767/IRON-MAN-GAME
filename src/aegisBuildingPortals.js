// Pooled visible street-level entrance doors for ALL ~700 existing AEGIS city buildings
// plus a single seamless on-demand 3D furnished interior room at DYNAMIC_ROOM_ORIGIN.
import * as T from 'three'
import { DOOR_WIDTH, DOOR_HEIGHT } from './novaInteriors.js'
import { createNovaInteriorsWorld } from './novaInteriorsWorld.js'
import { buildDynamicRoomPlan, findNearestEntrance, DYNAMIC_ROOM_ORIGIN } from './buildingEntrances.js'

const POOL_SIZE = 28

function makePortalSignTexture(label) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#0d1a26'
  ctx.fillRect(0, 0, 256, 64)
  ctx.fillStyle = '#38d2ff'
  ctx.fillRect(0, 0, 256, 6)
  ctx.fillRect(0, 58, 256, 6)
  ctx.fillStyle = '#eef8ff'
  ctx.font = 'bold 26px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(label, 128, 41)
  const tex = new T.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

export function createAegisBuildingPortals(scene, entrances) {
  const portalGroup = new T.Group()
  portalGroup.name = 'AEGIS Building Entrance Doors'
  scene.add(portalGroup)

  const frameMat = new T.MeshStandardMaterial({ color: 0x202832, roughness: 0.56, metalness: 0.35 })
  const doorMat = new T.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.65, metalness: 0.14 })
  const brassMat = new T.MeshStandardMaterial({ color: 0xd4a957, roughness: 0.30, metalness: 0.85 })
  const glassMat = new T.MeshStandardMaterial({ color: 0x7cb0d4, transparent: true, opacity: 0.42, roughness: 0.12, metalness: 0.62 })
  const awningMat = new T.MeshStandardMaterial({ color: 0x285678, roughness: 0.62, metalness: 0.22 })
  const matDark = new T.MeshStandardMaterial({ color: 0x1d242c, roughness: 0.92, metalness: 0.0 })
  const transomMat = new T.MeshBasicMaterial({ color: 0xffe4bd })
  const signTex = makePortalSignTexture('ENTER · E')
  const signMat = new T.MeshBasicMaterial({ map: signTex })

  const slots = []
  for (let i = 0; i < POOL_SIZE; i++) {
    const g = new T.Group()
    g.visible = false
    // Jambs & lintel proud of facade by ~0.18m so doors never Z-fight against tower walls
    for (const s of [-1, 1]) {
      const jamb = new T.Mesh(new T.BoxGeometry(0.18, DOOR_HEIGHT + 0.14, 0.32), frameMat)
      jamb.position.set(s * (DOOR_WIDTH * 0.5 + 0.08), DOOR_HEIGHT * 0.5, 0.10)
      g.add(jamb)
    }
    const lintel = new T.Mesh(new T.BoxGeometry(DOOR_WIDTH + 0.36, 0.20, 0.34), frameMat)
    lintel.position.set(0, DOOR_HEIGHT + 0.08, 0.10)
    g.add(lintel)

    // Hinged visible entrance door leaf with glass window & brass handle
    const pivot = new T.Group()
    pivot.position.set(-DOOR_WIDTH * 0.5, 0, 0.14)
    const leaf = new T.Mesh(new T.BoxGeometry(DOOR_WIDTH - 0.06, DOOR_HEIGHT - 0.04, 0.09), doorMat)
    leaf.position.set(DOOR_WIDTH * 0.5, DOOR_HEIGHT * 0.5, 0)
    const pane = new T.Mesh(new T.PlaneGeometry(0.56, 0.88), glassMat)
    pane.position.set(DOOR_WIDTH * 0.5, 1.62, 0.055)
    const handle = new T.Mesh(new T.BoxGeometry(0.08, 0.20, 0.16), brassMat)
    handle.position.set(DOOR_WIDTH - 0.24, 1.06, 0.05)
    pivot.add(leaf, pane, handle)
    g.add(pivot)

    const awning = new T.Mesh(new T.BoxGeometry(DOOR_WIDTH + 1.5, 0.18, 1.25), awningMat)
    awning.position.set(0, DOOR_HEIGHT + 0.44, 0.58)
    g.add(awning)

    const transom = new T.Mesh(new T.BoxGeometry(DOOR_WIDTH + 0.24, 0.14, 0.12), transomMat)
    transom.position.set(0, DOOR_HEIGHT + 0.24, 0.18)
    g.add(transom)

    const sign = new T.Mesh(new T.PlaneGeometry(1.75, 0.44), signMat)
    sign.position.set(0, DOOR_HEIGHT + 0.84, 0.20)
    g.add(sign)

    const doormat = new T.Mesh(new T.BoxGeometry(DOOR_WIDTH + 0.1, 0.04, 0.88), matDark)
    doormat.position.set(0, 0.03, 0.52)
    g.add(doormat)

    portalGroup.add(g)
    slots.push({ group: g, pivot, entrance: null, openAngle: 0 })
  }

  // Active on-demand dynamic building interior room container
  let activeEntrance = null
  let activeWorld = null
  let activePlan = null
  let lastAssignX = Infinity
  let lastAssignZ = Infinity

  function clearActiveRoom() {
    if (activeWorld) {
      scene.remove(activeWorld.root)
      activeWorld = null
    }
    activePlan = null
    activeEntrance = null
  }

  function enter(entrance) {
    if (!entrance) return null
    clearActiveRoom()
    activeEntrance = entrance
    activePlan = buildDynamicRoomPlan(entrance)
    activeWorld = createNovaInteriorsWorld(scene, [activePlan])
    // Guarantee well-lit cozy interior atmosphere independent of city time of day
    const fill = new T.HemisphereLight(0xfff4e0, 0x3b3530, 0.95)
    fill.position.set(DYNAMIC_ROOM_ORIGIN.x, activePlan.totalH - 0.5, DYNAMIC_ROOM_ORIGIN.z)
    activeWorld.root.add(fill)
    // Open the street door visually behind us
    for (const s of slots) {
      if (s.entrance?.id === entrance.id) s.openAngle = 1.4
    }
    const spawn = {
      x: DYNAMIC_ROOM_ORIGIN.x,
      y: 0.04,
      z: DYNAMIC_ROOM_ORIGIN.z + activePlan.hd - 1.9,
      yaw: 0, // looking inward toward -Z
    }
    return { entrance, room: activePlan, spawn }
  }

  function exit() {
    if (!activeEntrance) return null
    const e = activeEntrance
    clearActiveRoom()
    return {
      entrance: e,
      x: e.exitX,
      y: 0.04,
      z: e.exitZ,
      yaw: e.yaw, // face outward onto the street!
    }
  }

  function assignNearest(viewerPos) {
    if (!viewerPos || !Array.isArray(entrances) || entrances.length === 0) return
    lastAssignX = viewerPos.x
    lastAssignZ = viewerPos.z
    const scored = []
    for (let i = 0; i < entrances.length; i++) {
      const e = entrances[i]
      const d2 = (e.doorX - viewerPos.x) ** 2 + (e.doorZ - viewerPos.z) ** 2
      if (d2 <= 185 * 185) scored.push({ e, d2 })
    }
    scored.sort((a, b) => a.d2 - b.d2)
    for (let i = 0; i < POOL_SIZE; i++) {
      const slot = slots[i]
      if (i < scored.length) {
        const e = scored[i].e
        slot.entrance = e
        slot.group.visible = true
        slot.group.position.set(e.doorX, 0.02, e.doorZ)
        slot.group.rotation.y = e.yaw
        slot.openAngle = 0
        slot.pivot.rotation.y = 0
      } else {
        slot.entrance = null
        slot.group.visible = false
      }
    }
  }

  function update(dt, viewerPos) {
    if (activeWorld) {
      activeWorld.update(dt, viewerPos)
    } else if (viewerPos) {
      const moved = Math.hypot(viewerPos.x - lastAssignX, viewerPos.z - lastAssignZ)
      if (moved > 10) assignNearest(viewerPos)
    }
    const k = Math.min(0.06, Math.max(0.001, dt || 0.016))
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]
      if (!s.group.visible) continue
      const target = s.openAngle
      s.pivot.rotation.y += (target - s.pivot.rotation.y) * (1 - Math.exp(-k * 10))
    }
  }

  return {
    entrances,
    portalGroup,
    get activeEntrance() { return activeEntrance },
    get activePlan() { return activePlan },
    get isInside() { return !!activeWorld },
    get buildings() { return activePlan ? [activePlan] : [] },
    nearest: (pos, maxDist = 4.2) => (activeWorld ? null : findNearestEntrance(entrances, pos, maxDist)),
    enter,
    exit,
    collidersAt: (px, pz, range = 46) => (activeWorld ? activeWorld.collidersAt(px, pz, range) : []),
    sampleFloor: (wx, wz, curY) => (activeWorld ? activeWorld.sampleFloor(wx, wz, curY) : null),
    ray: (o, d, maxDist, r) => (activeWorld ? activeWorld.ray(o, d, maxDist, r) : null),
    toggleDoor: (doorData) => (activeWorld ? activeWorld.toggleDoor(doorData) : false),
    toggleLight: (lightData) => (activeWorld ? activeWorld.toggleLight(lightData) : false),
    toggleStorage: (furnData) => (activeWorld ? activeWorld.toggleStorage(furnData) : false),
    update,
    reset() {
      clearActiveRoom()
      lastAssignX = Infinity
      lastAssignZ = Infinity
    },
  }
}
