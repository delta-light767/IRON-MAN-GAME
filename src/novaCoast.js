// Seamless eastern coastal metropolis connected directly to AEGIS via three bay bridges.
// Re-exports pure layout helpers so both browser and Node callers stay in sync.
import * as T from 'three'
import {
  NOVA_BOUNDS,
  NOVA_BRIDGES,
  NOVA_SPAWN,
  NOVA_VEHICLE_SPOTS,
  buildNovaLayout,
  isNovaLand,
  novaGroundHeight,
} from './novaCoastLayout.js'

export { NOVA_BOUNDS, NOVA_BRIDGES, NOVA_SPAWN, NOVA_VEHICLE_SPOTS, buildNovaLayout, isNovaLand, novaGroundHeight }

export function createNovaCoast(scene, { skipBuildingIndices = null } = {}) {
  const layout = buildNovaLayout()
  const root = new T.Group()
  root.name = 'Nova Coast'
  scene.add(root)

  const matConcrete = new T.MeshStandardMaterial({ color: 0xbac2cb, roughness: 0.88, metalness: 0.04 })
  const matAsphalt = new T.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.92, metalness: 0.05 })
  const matSand = new T.MeshStandardMaterial({ color: 0xdcc9a3, roughness: 0.96, metalness: 0.0 })
  const matPlaza = new T.MeshStandardMaterial({ color: 0xcbd3dc, roughness: 0.72, metalness: 0.06 })
  const matWaterTrim = new T.MeshStandardMaterial({ color: 0x5c6878, roughness: 0.65, metalness: 0.2 })
  const matSteel = new T.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.48, metalness: 0.65 })
  const matCrane = new T.MeshStandardMaterial({ color: 0xd45b2b, roughness: 0.55, metalness: 0.35 })
  const matHighrise = new T.MeshStandardMaterial({ color: 0x7a90a8, roughness: 0.32, metalness: 0.68 })
  const matMidrise = new T.MeshStandardMaterial({ color: 0xa4b1be, roughness: 0.58, metalness: 0.25 })
  const matResidential = new T.MeshStandardMaterial({ color: 0xd2c8ba, roughness: 0.78, metalness: 0.08 })
  const matGlassBand = new T.MeshStandardMaterial({
    color: 0x1e3852,
    emissive: 0xffd28a,
    emissiveIntensity: 0.14,
    roughness: 0.18,
    metalness: 0.82,
  })
  const matStripe = new T.MeshBasicMaterial({ color: 0xf0f4f8 })
  const matPad = new T.MeshBasicMaterial({ color: 0xffc045 })
  const matBark = new T.MeshStandardMaterial({ color: 0x5b4432, roughness: 0.94 })
  const matLeaf = new T.MeshStandardMaterial({ color: 0x3d7244, roughness: 0.84 })
  const matBulb = new T.MeshBasicMaterial({ color: 0xffe4ad })

  // Main coastal landmass (sits down into existing y=-5.02 ocean).
  const landW = NOVA_BOUNDS.maxX - NOVA_BOUNDS.minX
  const landD = NOVA_BOUNDS.maxZ - NOVA_BOUNDS.minZ
  const landMesh = new T.Mesh(new T.BoxGeometry(landW, 6.2, landD), matConcrete)
  landMesh.position.set((NOVA_BOUNDS.minX + NOVA_BOUNDS.maxX) * 0.5, -3.1, 0)
  landMesh.receiveShadow = true
  root.add(landMesh)

  // West seawall & waterfront boardwalk promenade.
  const seawall = new T.Mesh(new T.BoxGeometry(28, 6.6, landD - 20), matWaterTrim)
  seawall.position.set(NOVA_BOUNDS.minX + 14, -3.12, 0)
  seawall.receiveShadow = true
  root.add(seawall)

  // North sandy beach strip.
  const beach = new T.Mesh(new T.BoxGeometry(740, 2.2, 92), matSand)
  beach.position.set(1400, -1.08, -514)
  beach.receiveShadow = true
  root.add(beach)

  // Civic Plaza open public space with central reflecting pool.
  const plaza = new T.Mesh(new T.BoxGeometry(120, 0.14, 104), matPlaza)
  plaza.position.set(1364, 0.07, 204)
  plaza.receiveShadow = true
  root.add(plaza)

  const pool = new T.Mesh(
    new T.BoxGeometry(36, 0.12, 22),
    new T.MeshStandardMaterial({ color: 0x2f7d9c, roughness: 0.12, metalness: 0.72 }),
  )
  pool.position.set(1364, 0.15, 204)
  root.add(pool)

  // Three multi-lane bay bridges spanning x=824..908.
  const bridgeMeshes = []
  for (const b of layout.bridges) {
    const len = b.x1 - b.x0
    const cx = (b.x0 + b.x1) * 0.5
    const deck = new T.Mesh(new T.BoxGeometry(len, 1.1, b.halfW * 2), matAsphalt)
    deck.position.set(cx, b.deckY - 0.55, b.z)
    deck.receiveShadow = true
    deck.castShadow = true
    root.add(deck)
    bridgeMeshes.push(deck)

    for (const side of [-1, 1]) {
      const rail = new T.Mesh(new T.BoxGeometry(len, 1.05, 0.7), matWaterTrim)
      rail.position.set(cx, b.deckY + 0.5, b.z + side * (b.halfW - 0.35))
      root.add(rail)
      const cable = new T.Mesh(new T.BoxGeometry(len, 0.25, 0.25), matSteel)
      cable.position.set(cx, b.deckY + 7.2, b.z + side * (b.halfW - 0.6))
      root.add(cable)
    }
    for (const px of [b.x0 + 22, b.x1 - 22]) {
      for (const side of [-1, 1]) {
        const pylon = new T.Mesh(new T.BoxGeometry(2.6, 17, 1.8), matSteel)
        pylon.position.set(px, b.deckY + 3.2, b.z + side * (b.halfW - 0.6))
        pylon.castShadow = true
        root.add(pylon)
      }
      const beam = new T.Mesh(new T.BoxGeometry(1.8, 1.4, b.halfW * 2), matSteel)
      beam.position.set(px, b.deckY + 10.5, b.z)
      root.add(beam)
    }
    // Center dashed lane markings.
    for (let dx = -len * 0.44; dx <= len * 0.44; dx += 8) {
      const dash = new T.Mesh(new T.BoxGeometry(4, 0.04, 0.35), matStripe)
      dash.position.set(cx + dx, b.deckY + 0.02, b.z)
      root.add(dash)
    }
  }

  // Grid road network & crosswalks.
  for (const rx of layout.roadsX) {
    const road = new T.Mesh(new T.BoxGeometry(18, 0.06, landD - 80), matAsphalt)
    road.position.set(rx, 0.03, 0)
    road.receiveShadow = true
    root.add(road)
  }
  for (const rz of layout.roadsZ) {
    const road = new T.Mesh(new T.BoxGeometry(landW - 60, 0.06, 18), matAsphalt)
    road.position.set((NOVA_BOUNDS.minX + NOVA_BOUNDS.maxX) * 0.5, 0.035, rz)
    road.receiveShadow = true
    root.add(road)
  }
  // Crosswalks around main downtown intersections.
  const crossGeo = new T.BoxGeometry(1.4, 0.03, 5.5)
  const crossCount = layout.roadsX.length * layout.roadsZ.length * 2
  const crosswalks = new T.InstancedMesh(crossGeo, matStripe, crossCount)
  const dummy = new T.Object3D()
  let cwIdx = 0
  for (const rx of layout.roadsX) {
    for (const rz of layout.roadsZ) {
      for (const s of [-1, 1]) {
        dummy.position.set(rx + s * 10.5, 0.06, rz)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        crosswalks.setMatrixAt(cwIdx++, dummy.matrix)
      }
    }
  }
  crosswalks.instanceMatrix.needsUpdate = true
  root.add(crosswalks)

  // Harbor container port & dual gantry cranes (southwest).
  const pierMesh = new T.Mesh(new T.BoxGeometry(132, 6.2, 24), matWaterTrim)
  pierMesh.position.set(996, -3.05, 408)
  pierMesh.receiveShadow = true
  root.add(pierMesh)

  for (const cx of [968, 1026]) {
    const gantry = new T.Group()
    gantry.position.set(cx, 0, 408)
    for (const sx of [-6, 6]) {
      for (const sz of [-6, 6]) {
        const leg = new T.Mesh(new T.BoxGeometry(1.1, 24, 1.1), matCrane)
        leg.position.set(sx, 12, sz)
        gantry.add(leg)
      }
    }
    const boom = new T.Mesh(new T.BoxGeometry(16, 1.8, 36), matCrane)
    boom.position.set(0, 24.5, -2)
    gantry.add(boom)
    root.add(gantry)
  }

  const containerColors = [0xc93b32, 0x2c6eb5, 0xe09a24, 0x3b8a5a]
  const containerGeo = new T.BoxGeometry(6.2, 2.7, 2.6)
  for (let i = 0; i < 12; i++) {
    const box = new T.Mesh(
      containerGeo,
      new T.MeshStandardMaterial({ color: containerColors[i % containerColors.length], roughness: 0.72, metalness: 0.28 }),
    )
    box.position.set(960 + (i % 6) * 14, 1.4 + Math.floor(i / 6) * 2.7, 456)
    box.castShadow = true
    root.add(box)
  }

  // Instanced buildings grouped by district for high frame rates.
  const groups = { highrise: [], midrise: [], residential: [] }
  layout.buildings.forEach((b, i) => {
    if (skipBuildingIndices && skipBuildingIndices.has(i)) return
    groups[b.district].push(b)
  })

  const unitBox = new T.BoxGeometry(1, 1, 1)
  const makeDistrict = (list, mat, cast) => {
    if (!list.length) return null
    const inst = new T.InstancedMesh(unitBox, mat, list.length)
    inst.castShadow = cast
    inst.receiveShadow = true
    list.forEach((b, i) => {
      dummy.position.set(b.x, b.h * 0.5, b.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(b.w, b.h, b.d)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    })
    inst.instanceMatrix.needsUpdate = true
    root.add(inst)
    return inst
  }

  const instHigh = makeDistrict(groups.highrise, matHighrise, true)
  const instMid = makeDistrict(groups.midrise, matMidrise, true)
  const instRes = makeDistrict(groups.residential, matResidential, false)

  // Glowing horizontal window ribbons on highrises for crisp dusk/night skyline silhouette.
  const bands = []
  for (const b of groups.highrise) {
    for (let y = 16; y < b.h - 10; y += 18) bands.push({ x: b.x, y, z: b.z, w: b.w + 0.35, d: b.d + 0.35 })
  }
  const bandInst = new T.InstancedMesh(new T.BoxGeometry(1, 1.8, 1), matGlassBand, bands.length)
  bands.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(p.w, 1, p.d)
    dummy.updateMatrix()
    bandInst.setMatrixAt(i, dummy.matrix)
  })
  bandInst.instanceMatrix.needsUpdate = true
  root.add(bandInst)

  // Rooftop landing helipads.
  for (const hp of layout.helipads) {
    const pad = new T.Mesh(new T.CylinderGeometry(hp.r, hp.r, 0.22, 24), matAsphalt)
    pad.position.set(hp.x, hp.y + 0.11, hp.z)
    pad.receiveShadow = true
    root.add(pad)
    const ring = new T.Mesh(new T.RingGeometry(hp.r * 0.72, hp.r * 0.86, 24), matPad)
    ring.rotation.x = -Math.PI * 0.5
    ring.position.set(hp.x, hp.y + 0.24, hp.z)
    root.add(ring)
  }

  // Trees (instanced trunk + crown).
  const trunks = new T.InstancedMesh(new T.CylinderGeometry(0.28, 0.38, 3.4, 7), matBark, layout.trees.length)
  const crowns = new T.InstancedMesh(new T.IcosahedronGeometry(2.3, 1), matLeaf, layout.trees.length)
  layout.trees.forEach((tr, i) => {
    dummy.position.set(tr.x, 1.7 * tr.s, tr.z)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.setScalar(tr.s)
    dummy.updateMatrix()
    trunks.setMatrixAt(i, dummy.matrix)
    dummy.position.set(tr.x, 4.4 * tr.s, tr.z)
    dummy.updateMatrix()
    crowns.setMatrixAt(i, dummy.matrix)
  })
  trunks.instanceMatrix.needsUpdate = true
  crowns.instanceMatrix.needsUpdate = true
  root.add(trunks, crowns)

  // Streetlights (instanced poles + emissive bulbs).
  const poles = new T.InstancedMesh(new T.CylinderGeometry(0.11, 0.15, 7.2, 6), matSteel, layout.lamps.length)
  const bulbs = new T.InstancedMesh(new T.BoxGeometry(0.65, 0.35, 0.65), matBulb, layout.lamps.length)
  layout.lamps.forEach((lm, i) => {
    dummy.position.set(lm.x, 3.6, lm.z)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    poles.setMatrixAt(i, dummy.matrix)
    dummy.position.set(lm.x, 7.35, lm.z)
    dummy.updateMatrix()
    bulbs.setMatrixAt(i, dummy.matrix)
  })
  poles.instanceMatrix.needsUpdate = true
  bulbs.instanceMatrix.needsUpdate = true
  root.add(poles, bulbs)

  // Solid collision boxes for fast ray/push-out checks (bridges + buildings), carrying real metadata for helmet targeting.
  // Upgraded enterable buildings manage their own carved-doorway wall & door colliders.
  const colliders = []
  layout.buildings.forEach((b, i) => {
    if (skipBuildingIndices && skipBuildingIndices.has(i)) return
    colliders.push({
      id: `nc_bldg_${i}`,
      name: `${b.district === 'highrise' ? 'NOVA TOWER' : b.district === 'residential' ? 'COAST RESIDENCE' : 'NOVA BLOCK'} ${String(i + 1).padStart(2, '0')}`,
      classification: b.district === 'highrise' ? 'BUILDING · HIGHRISE' : b.district === 'residential' ? 'BUILDING · RESIDENTIAL' : 'BUILDING · MIDRISE',
      district: b.district,
      w: Math.round(b.w),
      d: Math.round(b.d),
      h: Math.round(b.h),
      minX: b.x - b.w * 0.5,
      maxX: b.x + b.w * 0.5,
      minY: 0,
      maxY: b.h,
      minZ: b.z - b.d * 0.5,
      maxZ: b.z + b.d * 0.5,
    })
  })
  // Include the 12 harbor shipping containers so walking, flying, and driving stop solidly at them.
  for (let i = 0; i < 12; i++) {
    const cx = 960 + (i % 6) * 14
    const cy = 1.4 + Math.floor(i / 6) * 2.7
    const cz = 456
    colliders.push({
      id: `nc_container_${i}`,
      name: `CARGO CONTAINER ${String(i + 1).padStart(2, '0')}`,
      classification: 'PROP · CONTAINER',
      minX: cx - 3.1,
      maxX: cx + 3.1,
      minY: cy - 1.35,
      maxY: cy + 1.35,
      minZ: cz - 1.3,
      maxZ: cz + 1.3,
    })
  }

  const tmpVec = new T.Vector3()
  function ray(origin, dir, maxDist = 200, radius = 0) {
    let best = null
    // Check building AABBs first via slab intersection.
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]
      const minX = c.minX - radius, maxX = c.maxX + radius
      const minY = c.minY, maxY = c.maxY + radius
      const minZ = c.minZ - radius, maxZ = c.maxZ + radius
      let tmin = 0, tmax = best ? best.distance : maxDist
      let nx = 0, ny = 0, nz = 0
      const checkAxis = (o, d, lo, hi, ax) => {
        if (Math.abs(d) < 1e-8) return o >= lo && o <= hi
        let t1 = (lo - o) / d, t2 = (hi - o) / d, sign = -1
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1 }
        if (t1 > tmin) { tmin = t1; nx = ax === 0 ? sign : 0; ny = ax === 1 ? sign : 0; nz = ax === 2 ? sign : 0 }
        tmax = Math.min(tmax, t2)
        return tmin <= tmax
      }
      if (!checkAxis(origin.x, dir.x, minX, maxX, 0)) continue
      if (!checkAxis(origin.y, dir.y, minY, maxY, 1)) continue
      if (!checkAxis(origin.z, dir.z, minZ, maxZ, 2)) continue
      if (tmin >= 0 && tmin < (best ? best.distance : maxDist)) {
        tmpVec.copy(origin).addScaledVector(dir, tmin)
        best = {
          distance: tmin,
          point: tmpVec.clone(),
          normal: new T.Vector3(nx, ny, nz),
          object: root,
          building: true,
          meta: {
            id: c.id,
            name: c.name,
            classification: c.classification,
            w: c.w,
            d: c.d,
            h: c.h,
            district: c.district,
          },
        }
      }
    }
    return best
  }

  function separate(pos, radius = 0.5) {
    if (pos.x < NOVA_BOUNDS.minX - 6) return false
    let hit = false
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]
      if (pos.y > c.maxY + 0.5 || pos.y + 1.8 < c.minY) continue
      const cx = Math.max(c.minX, Math.min(c.maxX, pos.x))
      const cz = Math.max(c.minZ, Math.min(c.maxZ, pos.z))
      const dx = pos.x - cx, dz = pos.z - cz
      const d2 = dx * dx + dz * dz
      if (d2 >= radius * radius) continue
      hit = true
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2)
        pos.x += (dx / d) * (radius - d)
        pos.z += (dz / d) * (radius - d)
      } else {
        const dl = pos.x - c.minX, dr = c.maxX - pos.x
        const dt = pos.z - c.minZ, db = c.maxZ - pos.z
        const m = Math.min(dl, dr, dt, db)
        if (m === dl) pos.x = c.minX - radius
        else if (m === dr) pos.x = c.maxX + radius
        else if (m === dt) pos.z = c.minZ - radius
        else pos.z = c.maxZ + radius
      }
    }
    return hit
  }

  function quality(preset) {
    const low = preset === 'low'
    const med = preset === 'medium'
    if (instHigh) instHigh.castShadow = !low
    if (instMid) instMid.castShadow = !low && !med
    if (instRes) instRes.castShadow = preset === 'ultra'
    trunks.visible = !low
    crowns.visible = !low
    poles.visible = !low
    bulbs.visible = !low
  }

  function update(_dt, _time, dusk = 0) {
    matGlassBand.emissiveIntensity = 0.14 + dusk * 1.15
    matBulb.color.setHex(dusk > 0.25 ? 0xfff0c4 : 0xbfc8d4)
  }

  return {
    root,
    layout,
    colliders,
    bridgeMeshes,
    ray,
    separate,
    ground: novaGroundHeight,
    isLand: isNovaLand,
    quality,
    update,
  }
}
