// Three.js renderer, door/furniture animation, light toggles, and distance streaming
// for all enterable Nova Coast buildings defined by src/novaInteriors.js.
import * as T from 'three'
import {
  FLOOR_HEIGHT,
  DOOR_WIDTH,
  DOOR_HEIGHT,
  collectInteriorColliders,
  sampleInteriorFloor,
  findBuildingAt,
} from './novaInteriors.js'
import { rayAABBs } from './pilotCollision.js'

function makeSignTexture(title, subtitle, accentHex) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#0f1c2b'
  ctx.fillRect(0, 0, 512, 128)
  ctx.fillStyle = '#' + accentHex.toString(16).padStart(6, '0')
  ctx.fillRect(0, 0, 512, 12)
  ctx.fillRect(0, 116, 512, 12)
  ctx.fillStyle = '#f5fbff'
  ctx.font = 'bold 44px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(title.toUpperCase(), 256, 66)
  ctx.fillStyle = '#9dd9f5'
  ctx.font = '600 24px Arial, sans-serif'
  ctx.fillText(subtitle.toUpperCase(), 256, 99)
  const tex = new T.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

export function createNovaInteriorsWorld(scene, enterableBuildings) {
  const root = new T.Group()
  root.name = 'Nova Enterable Interiors'
  scene.add(root)

  const matCache = new Map()
  const stdMat = (color, roughness = 0.78, metalness = 0.08) => {
    const key = `${color}_${roughness}_${metalness}`
    if (!matCache.has(key)) {
      matCache.set(key, new T.MeshStandardMaterial({ color, roughness, metalness }))
    }
    return matCache.get(key)
  }

  const glassMat = new T.MeshStandardMaterial({
    color: 0x7cb0d4,
    transparent: true,
    opacity: 0.34,
    roughness: 0.14,
    metalness: 0.65,
  })
  const doorWoodMat = stdMat(0x6b4a32, 0.72, 0.06)
  const doorFrameMat = stdMat(0x28323e, 0.56, 0.25)
  const brassMat = stdMat(0xd4a957, 0.32, 0.85)
  const fridgeMat = stdMat(0xdbe3ea, 0.28, 0.42)
  const interiorShelfMat = stdMat(0xf0f4f8, 0.65, 0.08)
  const railMat = stdMat(0x3a4654, 0.48, 0.62)

  const doorEntries = []
  const furnitureEntries = []
  const lightEntries = []
  const buildingRecords = []

  for (const b of enterableBuildings) {
    const bGroup = new T.Group()
    bGroup.name = b.name
    bGroup.position.set(b.x, b.baseY, b.z)
    bGroup.rotation.y = b.yaw
    root.add(bGroup)

    const innerGroup = new T.Group()
    bGroup.add(innerGroup)

    const tmpl = b.tmpl
    const extMat = stdMat(tmpl.extColor, 0.82, 0.08)
    const intWallMat = stdMat(tmpl.wallColor, 0.86, 0.04)
    const accentMat = stdMat(tmpl.accentColor, 0.68, 0.12)
    const floorMat = stdMat(tmpl.floorColor, 0.72, 0.06)
    const upFloorMat = stdMat(tmpl.upperFloorColor, 0.74, 0.05)
    const trimMat = stdMat(tmpl.trimColor, 0.66, 0.2)

    // Ground floor slab inside building
    const gSlab = new T.Mesh(new T.BoxGeometry(b.W - 0.12, 0.12, b.D - 0.12), floorMat)
    gSlab.position.set(0, -0.05, 0)
    gSlab.receiveShadow = true
    bGroup.add(gSlab)

    // Entrance concrete porch apron, welcome mat & illuminated awning canopy
    const porch = new T.Mesh(new T.BoxGeometry(DOOR_WIDTH + 2.6, 0.09, 2.4), stdMat(0xb8c2cc, 0.84, 0.06))
    porch.position.set(0, -0.03, b.hd + 1.05)
    porch.receiveShadow = true
    bGroup.add(porch)

    const matEntry = new T.Mesh(new T.BoxGeometry(DOOR_WIDTH + 0.15, 0.03, 0.95), stdMat(0x28323e, 0.95, 0.0))
    matEntry.position.set(0, 0.03, b.hd + 0.65)
    matEntry.receiveShadow = true
    bGroup.add(matEntry)

    const awning = new T.Mesh(new T.BoxGeometry(DOOR_WIDTH + 2.8, 0.20, 1.65), accentMat)
    awning.position.set(0, DOOR_HEIGHT + 0.44, b.hd + 0.78)
    awning.castShadow = true
    bGroup.add(awning)

    // Glowing entrance transom light strip so doors stand out clearly day & night
    const transom = new T.Mesh(
      new T.BoxGeometry(DOOR_WIDTH + 0.4, 0.16, 0.14),
      new T.MeshBasicMaterial({ color: tmpl.lightColor }),
    )
    transom.position.set(0, DOOR_HEIGHT + 0.22, b.hd + 0.06)
    bGroup.add(transom)

    const porchLight = new T.PointLight(tmpl.lightColor, 1.15, 13, 1.6)
    porchLight.position.set(0, DOOR_HEIGHT + 0.18, b.hd + 1.15)
    bGroup.add(porchLight)

    // Building nameplate sign above entrance
    const signTex = makeSignTexture(b.name, b.typeLabel, tmpl.accentColor)
    const signMesh = new T.Mesh(
      new T.PlaneGeometry(Math.min(5.6, b.W * 0.56), 1.25),
      new T.MeshBasicMaterial({ map: signTex }),
    )
    signMesh.position.set(0, DOOR_HEIGHT + 1.26, b.hd + 0.10)
    bGroup.add(signMesh)

    // Exterior roof cap (extends smoothly if building looks taller)
    const roof = new T.Mesh(new T.BoxGeometry(b.W + 0.36, 0.42, b.D + 0.36), trimMat)
    roof.position.set(0, b.totalH + 0.18, 0)
    roof.castShadow = true
    roof.receiveShadow = true
    bGroup.add(roof)

    // Walls (exterior + interior partitions + upper railing)
    for (const w of b.walls) {
      const sx = w.x1 - w.x0
      const sy = w.y1 - w.y0
      const sz = w.z1 - w.z0
      const mat = w.kind === 'ext' ? extMat : w.kind === 'rail' ? railMat : intWallMat
      const mesh = new T.Mesh(new T.BoxGeometry(sx, sy, sz), mat)
      mesh.position.set((w.x0 + w.x1) * 0.5, (w.y0 + w.y1) * 0.5, (w.z0 + w.z1) * 0.5)
      mesh.castShadow = w.kind === 'ext'
      mesh.receiveShadow = true
      if (w.kind === 'ext') bGroup.add(mesh)
      else innerGroup.add(mesh)
    }

    // High-contrast exterior doorway frame jambs & lintel
    for (const s of [-1, 1]) {
      const jamb = new T.Mesh(new T.BoxGeometry(0.18, DOOR_HEIGHT + 0.12, 0.40), doorFrameMat)
      jamb.position.set(s * (DOOR_WIDTH * 0.5 + 0.06), DOOR_HEIGHT * 0.5, b.hd - 0.12)
      bGroup.add(jamb)
    }
    const lintelTrim = new T.Mesh(new T.BoxGeometry(DOOR_WIDTH + 0.36, 0.20, 0.42), doorFrameMat)
    lintelTrim.position.set(0, DOOR_HEIGHT + 0.08, b.hd - 0.12)
    bGroup.add(lintelTrim)

    // Decorative windows (front + rear)
    for (const win of b.windows) {
      const pane = new T.Mesh(new T.PlaneGeometry(win.w, win.h), glassMat)
      pane.position.set(win.lx, win.ly, win.lz)
      pane.rotation.y = win.rotY
      bGroup.add(pane)
      const frame = new T.Mesh(new T.BoxGeometry(win.w + 0.18, 0.12, 0.14), trimMat)
      frame.position.set(win.lx, win.ly - win.h * 0.5, win.lz)
      bGroup.add(frame)
    }

    // Multi-floor slab with stairwell cutout + physical stepped staircase
    if (b.floors > 1 && b.stairs) {
      const st = b.stairs
      const slabY = FLOOR_HEIGHT - 0.11
      const slabH = 0.22
      // Left main area (everything left of stairwell)
      const leftW = st.x0 - (-b.hw + 0.12)
      if (leftW > 0.2) {
        const sLeft = new T.Mesh(new T.BoxGeometry(leftW, slabH, b.D - 0.24), upFloorMat)
        sLeft.position.set((-b.hw + 0.12) + leftW * 0.5, slabY, 0)
        sLeft.receiveShadow = true
        innerGroup.add(sLeft)
      }
      // Landing deck behind top of stairs
      const backD = st.zTop - (-b.hd + 0.12)
      if (backD > 0.2) {
        const sBack = new T.Mesh(new T.BoxGeometry(b.hw - 0.12 - st.x0, slabH, backD), upFloorMat)
        sBack.position.set((st.x0 + b.hw - 0.12) * 0.5, slabY, (-b.hd + 0.12) + backD * 0.5)
        sBack.receiveShadow = true
        innerGroup.add(sBack)
      }
      // Front edge strip before stairs start
      const frontD = (b.hd - 0.12) - st.zBottom
      if (frontD > 0.2) {
        const sFront = new T.Mesh(new T.BoxGeometry(b.hw - 0.12 - st.x0, slabH, frontD), upFloorMat)
        sFront.position.set((st.x0 + b.hw - 0.12) * 0.5, slabY, st.zBottom + frontD * 0.5)
        sFront.receiveShadow = true
        innerGroup.add(sFront)
      }

      // Stepped stair treads + stringer rails
      const stepCount = st.steps
      const stLen = st.zBottom - st.zTop
      const treadD = stLen / stepCount
      const stepH = (st.y1 - st.y0) / stepCount
      const stW = st.x1 - st.x0
      for (let i = 0; i < stepCount; i++) {
        const sy = st.y0 + (i + 0.5) * stepH
        const sz = st.zBottom - (i + 0.5) * treadD
        const tread = new T.Mesh(new T.BoxGeometry(stW, stepH, treadD + 0.04), trimMat)
        tread.position.set((st.x0 + st.x1) * 0.5, sy, sz)
        tread.receiveShadow = true
        innerGroup.add(tread)
      }
      // Handrail sloping cleanly up inner stair edge
      const railLen = Math.hypot(stLen, st.y1 - st.y0)
      const railSlope = Math.atan2(st.y1 - st.y0, stLen)
      const hRail = new T.Mesh(new T.BoxGeometry(0.08, 0.08, railLen), brassMat)
      hRail.position.set(st.x0 + 0.08, st.y0 + (st.y1 - st.y0) * 0.5 + 0.92, (st.zBottom + st.zTop) * 0.5)
      hRail.rotation.x = railSlope
      innerGroup.add(hRail)
    }

    // Hinged doors (exterior + interior)
    for (const d of b.doors) {
      const pivot = new T.Group()
      pivot.position.set(d.hingeLx, d.ly, d.hingeLz)
      pivot.rotation.y = d.localYaw

      const panel = new T.Mesh(
        new T.BoxGeometry(d.width - 0.06, d.height - 0.04, 0.09),
        d.isExterior ? accentMat : doorWoodMat,
      )
      panel.position.set(-d.hingeSide * (d.width * 0.5), d.height * 0.5, 0)
      panel.castShadow = true
      pivot.add(panel)

      const handle = new T.Mesh(new T.BoxGeometry(0.07, 0.16, 0.16), brassMat)
      handle.position.set(-d.hingeSide * (d.width - 0.24), 1.05, 0)
      pivot.add(handle)

      // Small glass vision window on exterior doors
      if (d.isExterior) {
        const dWin = new T.Mesh(new T.PlaneGeometry(0.46, 0.72), glassMat)
        dWin.position.set(-d.hingeSide * (d.width * 0.5), 1.62, 0.05)
        pivot.add(dWin)
      }

      if (d.isExterior) bGroup.add(pivot)
      else innerGroup.add(pivot)
      doorEntries.push({ data: d, pivot })
    }

    // Toggleable ceiling lights + wall switches
    for (const lt of b.lights) {
      const lampMat = new T.MeshBasicMaterial({ color: lt.on ? tmpl.lightColor : 0x454d58 })
      const fixture = new T.Mesh(new T.BoxGeometry(1.8, 0.09, 0.55), lampMat)
      fixture.position.set(lt.lx, lt.ly, lt.lz)
      innerGroup.add(fixture)

      const point = new T.PointLight(tmpl.lightColor, lt.on ? 1.65 : 0, 18, 1.4)
      point.position.set(lt.lx, lt.ly - 0.4, lt.lz)
      innerGroup.add(point)

      const swPlate = new T.Mesh(new T.BoxGeometry(0.18, 0.28, 0.06), stdMat(0xeef2f5, 0.4, 0.2))
      swPlate.position.set(lt.switchLx, lt.switchLy, lt.switchLz)
      innerGroup.add(swPlate)
      const swLed = new T.Mesh(new T.BoxGeometry(0.06, 0.06, 0.07), new T.MeshBasicMaterial({ color: lt.on ? 0x4ce08a : 0xff5a4a }))
      swLed.position.set(lt.switchLx, lt.switchLy + 0.06, lt.switchLz)
      innerGroup.add(swLed)

      lightEntries.push({ data: lt, point, lampMat, ledMat: swLed.material })
    }

    // Interactive furniture (sofas, chairs, tables, desks, beds, cupboards, fridges)
    for (const f of b.furniture) {
      const fg = new T.Group()
      fg.position.set(f.lx, f.ly, f.lz)
      fg.rotation.y = f.rotY
      let doorPivot = null

      if (f.kind === 'sofa') {
        const seat = new T.Mesh(new T.BoxGeometry(f.w, 0.42, f.d), accentMat)
        seat.position.y = 0.22
        const back = new T.Mesh(new T.BoxGeometry(f.w, 0.52, 0.22), accentMat)
        back.position.set(0, 0.62, -f.d * 0.5 + 0.11)
        const armL = new T.Mesh(new T.BoxGeometry(0.18, 0.54, f.d), accentMat)
        armL.position.set(-f.w * 0.5 + 0.09, 0.42, 0)
        const armR = armL.clone(); armR.position.x = f.w * 0.5 - 0.09
        fg.add(seat, back, armL, armR)
      } else if (f.kind === 'chair') {
        const seat = new T.Mesh(new T.BoxGeometry(f.w, 0.10, f.d), trimMat)
        seat.position.y = 0.44
        const back = new T.Mesh(new T.BoxGeometry(f.w, 0.46, 0.08), accentMat)
        back.position.set(0, 0.70, -f.d * 0.5 + 0.05)
        for (const lx of [-f.w * 0.4, f.w * 0.4]) {
          for (const lz of [-f.d * 0.4, f.d * 0.4]) {
            const leg = new T.Mesh(new T.BoxGeometry(0.06, 0.44, 0.06), trimMat)
            leg.position.set(lx, 0.22, lz)
            fg.add(leg)
          }
        }
        fg.add(seat, back)
      } else if (f.kind === 'table' || f.kind === 'desk') {
        const top = new T.Mesh(new T.BoxGeometry(f.w, 0.09, f.d), f.kind === 'desk' ? trimMat : stdMat(0x8e6948, 0.64, 0.08))
        top.position.y = f.h - 0.045
        fg.add(top)
        for (const lx of [-f.w * 0.42, f.w * 0.42]) {
          for (const lz of [-f.d * 0.4, f.d * 0.4]) {
            const leg = new T.Mesh(new T.BoxGeometry(0.08, f.h - 0.06, 0.08), trimMat)
            leg.position.set(lx, (f.h - 0.06) * 0.5, lz)
            fg.add(leg)
          }
        }
      } else if (f.kind === 'bed') {
        const frame = new T.Mesh(new T.BoxGeometry(f.w, 0.34, f.d), trimMat)
        frame.position.y = 0.17
        const mattress = new T.Mesh(new T.BoxGeometry(f.w - 0.1, 0.24, f.d - 0.1), stdMat(0xe8ecf0, 0.9, 0.0))
        mattress.position.y = 0.44
        const pillow = new T.Mesh(new T.BoxGeometry(f.w * 0.65, 0.16, 0.46), stdMat(0xffffff, 0.92, 0.0))
        pillow.position.set(0, 0.60, -f.d * 0.34)
        const blanket = new T.Mesh(new T.BoxGeometry(f.w - 0.06, 0.26, f.d * 0.62), accentMat)
        blanket.position.set(0, 0.46, f.d * 0.16)
        fg.add(frame, mattress, pillow, blanket)
      } else if (f.kind === 'cupboard' || f.kind === 'fridge') {
        const shellMat = f.kind === 'fridge' ? fridgeMat : stdMat(0x7c5a3e, 0.72, 0.08)
        const back = new T.Mesh(new T.BoxGeometry(f.w, f.h, 0.08), shellMat)
        back.position.set(0, f.h * 0.5, -f.d * 0.5 + 0.04)
        const sL = new T.Mesh(new T.BoxGeometry(0.08, f.h, f.d), shellMat)
        sL.position.set(-f.w * 0.5 + 0.04, f.h * 0.5, 0)
        const sR = sL.clone(); sR.position.x = f.w * 0.5 - 0.04
        const top = new T.Mesh(new T.BoxGeometry(f.w, 0.08, f.d), shellMat)
        top.position.set(0, f.h - 0.04, 0)
        const bot = top.clone(); bot.position.y = 0.04
        const shelf1 = new T.Mesh(new T.BoxGeometry(f.w - 0.16, 0.05, f.d - 0.14), interiorShelfMat)
        shelf1.position.set(0, f.h * 0.45, -0.04)
        const shelf2 = shelf1.clone(); shelf2.position.y = f.h * 0.72
        fg.add(back, sL, sR, top, bot, shelf1, shelf2)

        doorPivot = new T.Group()
        doorPivot.position.set(-f.w * 0.5 + 0.04, f.h * 0.5, f.d * 0.5 - 0.03)
        const leaf = new T.Mesh(new T.BoxGeometry(f.w - 0.08, f.h - 0.08, 0.06), f.kind === 'fridge' ? fridgeMat : accentMat)
        leaf.position.set((f.w - 0.08) * 0.5, 0, 0)
        const knob = new T.Mesh(new T.BoxGeometry(0.06, 0.24, 0.08), brassMat)
        knob.position.set(f.w - 0.20, 0, 0.05)
        doorPivot.add(leaf, knob)
        fg.add(doorPivot)
      }

      innerGroup.add(fg)
      furnitureEntries.push({ data: f, group: fg, doorPivot })
    }

    buildingRecords.push({ data: b, group: bGroup, innerGroup })
  }

  function toggleDoor(doorData) {
    doorData.open = !doorData.open
    doorData.targetAngle = doorData.open ? -doorData.hingeSide * 1.48 : 0
    return doorData.open
  }

  function toggleStorage(furnData) {
    furnData.open = !furnData.open
    return furnData.open
  }

  function toggleLight(lightData) {
    lightData.on = !lightData.on
    for (const le of lightEntries) {
      if (le.data.id === lightData.id) {
        le.point.intensity = le.data.on ? 1.65 : 0
        le.lampMat.color.setHex(le.data.on ? 0xfff0d0 : 0x454d58)
        le.ledMat.color.setHex(le.data.on ? 0x4ce08a : 0xff5a4a)
      }
    }
    return lightData.on
  }

  function update(dt, viewerPos) {
    const k = Math.min(0.06, Math.max(0.001, dt || 0.016))
    // Distance-based streaming: hide heavy inner furniture & lights beyond 85 m
    for (let i = 0; i < buildingRecords.length; i++) {
      const rec = buildingRecords[i]
      const dist = viewerPos ? Math.hypot(viewerPos.x - rec.data.x, viewerPos.z - rec.data.z) : 0
      rec.innerGroup.visible = dist < 85
    }
    // Smooth spring animation for hinged exterior & interior doors
    for (let i = 0; i < doorEntries.length; i++) {
      const e = doorEntries[i]
      const d = e.data
      const diff = d.targetAngle - d.angle
      if (Math.abs(diff) > 0.001) {
        d.angle += diff * (1 - Math.exp(-k * 9.5))
      } else {
        d.angle = d.targetAngle
      }
      e.pivot.rotation.y = d.localYaw + d.angle
    }
    // Smooth cupboard & refrigerator door swings
    for (let i = 0; i < furnitureEntries.length; i++) {
      const e = furnitureEntries[i]
      if (!e.doorPivot) continue
      const target = e.data.open ? 1.38 : 0
      e.data.anim += (target - e.data.anim) * (1 - Math.exp(-k * 10))
      e.doorPivot.rotation.y = -e.data.anim
    }
  }

  function ray(origin, dir, maxDist = 200, radius = 0) {
    const boxes = collectInteriorColliders(enterableBuildings, origin.x, origin.z, maxDist + 24)
    if (!boxes.length) return null
    const hit = rayAABBs(boxes, origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, maxDist, radius)
    if (!hit) return null
    return {
      distance: hit.distance,
      point: new T.Vector3(
        origin.x + dir.x * hit.distance,
        origin.y + dir.y * hit.distance,
        origin.z + dir.z * hit.distance,
      ),
      normal: new T.Vector3(hit.nx, hit.ny, hit.nz),
      object: root,
      building: true,
    }
  }

  return {
    root,
    buildings: enterableBuildings,
    collidersAt: (px, pz, range = 46) => collectInteriorColliders(enterableBuildings, px, pz, range),
    sampleFloor: (wx, wz, curY) => sampleInteriorFloor(enterableBuildings, wx, wz, curY),
    buildingAt: (wx, wy, wz) => findBuildingAt(enterableBuildings, wx, wy, wz),
    ray,
    toggleDoor,
    toggleStorage,
    toggleLight,
    update,
  }
}
