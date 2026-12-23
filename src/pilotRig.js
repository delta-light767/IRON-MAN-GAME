// Single consistent AEGIS pilot rig with a sculpted athletic male physique
// (broad shoulders, V-taper torso, natural arms-open stance, articulated hands,
// handsome Tony Stark-inspired head with clear hairline, swept dark hair,
// realistic hazel eyes, groomed goatee/mustache & form-fitting tactical suit).
// Styled in a dark ballistic-weave undersuit synced to finishes[suit].
import * as T from 'three'

// Reusable scratch colors (zero allocations inside pose()).
const _tmpColor = new T.Color()
const _white = new T.Color(0xffffff)

function dampVal(cur, target, lambda, dt) {
  return T.MathUtils.lerp(cur, target, 1 - Math.exp(-lambda * Math.max(0.001, dt)))
}

function gauss(x, mu, sigma) {
  const d = (x - mu) / sigma
  return Math.exp(-d * d)
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

// Keep dark ballistic undersuit rich and dark-charcoal (never washed-out grey under RoomEnvironment),
// while subtly carrying the hue of finishes[suit].
function tintSuit(target, hex, scale = 0.55, lift = 0.025) {
  target.setHex(hex)
  target.r = Math.min(1, target.r * scale + lift)
  target.g = Math.min(1, target.g * scale + lift)
  target.b = Math.min(1, target.b * scale + lift)
  return target
}

// Builds a closed or open sculpted mesh from anatomical cross-section slices.
// Winding verified outward: cross(+Y, +theta) = (+cos, 0, +sin).
// UVs: u = 0..1 around theta (0:+X, 0.25:+Z back, 0.5:-X, 0.75:-Z front), v = 0..1 bottom..top.
function makeSculpted(rows, segs, sampleFn, capBottom = true, capTop = true) {
  const positions = []
  const uvs = []
  const indices = []

  const ringStride = segs + 1
  for (let i = 0; i <= rows; i++) {
    const v = i / rows
    for (let j = 0; j <= segs; j++) {
      const u = j / segs
      const ang = u * Math.PI * 2
      const pt = sampleFn(v, ang)
      positions.push(pt[0], pt[1], pt[2])
      uvs.push(u, v)
    }
  }

  for (let i = 0; i < rows; i++) {
    const r0 = i * ringStride
    const r1 = (i + 1) * ringStride
    for (let j = 0; j < segs; j++) {
      const a = r0 + j
      const b = r0 + j + 1
      const c = r1 + j
      const d = r1 + j + 1
      indices.push(a, c, b, b, c, d)
    }
  }

  if (capBottom) {
    const centerIdx = positions.length / 3
    let cx = 0, cy = 0, cz = 0
    for (let j = 0; j < segs; j++) {
      cx += positions[j * 3]
      cy += positions[j * 3 + 1]
      cz += positions[j * 3 + 2]
    }
    positions.push(cx / segs, cy / segs, cz / segs)
    uvs.push(0.5, 0)
    for (let j = 0; j < segs; j++) indices.push(centerIdx, j, j + 1)
  }

  if (capTop) {
    const centerIdx = positions.length / 3
    const base = rows * ringStride
    let cx = 0, cy = 0, cz = 0
    for (let j = 0; j < segs; j++) {
      const k = (base + j) * 3
      cx += positions[k]
      cy += positions[k + 1]
      cz += positions[k + 2]
    }
    positions.push(cx / segs, cy / segs, cz / segs)
    uvs.push(0.5, 1)
    for (let j = 0; j < segs; j++) indices.push(centerIdx, base + j + 1, base + j)
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Helper for a partial surface patch wrapping cleanly over any sculpted sampleFn.
function makePatch(vMin, vMax, uMin, uMax, rows, cols, sampleFn, offset = 0.008) {
  const positions = []
  const uvs = []
  const indices = []
  const stride = cols + 1
  for (let i = 0; i <= rows; i++) {
    const tv = i / rows
    const v = T.MathUtils.lerp(vMin, vMax, tv)
    for (let j = 0; j <= cols; j++) {
      const tu = j / cols
      const u = T.MathUtils.lerp(uMin, uMax, tu)
      const ang = u * Math.PI * 2
      const p = sampleFn(v, ang)
      // Outward radial offset keeping patch flush to muscle contour.
      const len = Math.hypot(p[0], p[2]) || 1
      positions.push(p[0] + (p[0] / len) * offset, p[1], p[2] + (p[2] / len) * offset)
      uvs.push(tu, tv)
    }
  }
  for (let i = 0; i < rows; i++) {
    const r0 = i * stride
    const r1 = (i + 1) * stride
    for (let j = 0; j < cols; j++) {
      const a = r0 + j, b = r0 + j + 1, c = r1 + j, d = r1 + j + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function makeFabricTextures() {
  const size = 256
  const colorCv = document.createElement('canvas')
  colorCv.width = colorCv.height = size
  const cCtx = colorCv.getContext('2d')

  const bumpCv = document.createElement('canvas')
  bumpCv.width = bumpCv.height = size
  const bCtx = bumpCv.getContext('2d')

  cCtx.fillStyle = '#d4d8df'
  cCtx.fillRect(0, 0, size, size)
  bCtx.fillStyle = '#787878'
  bCtx.fillRect(0, 0, size, size)

  const cell = 14
  for (let y = 0; y < size; y += cell / 2) {
    const row = Math.round(y / (cell / 2))
    const off = (row % 2) * (cell / 2)
    for (let x = -cell; x < size + cell; x += cell) {
      const px = x + off
      cCtx.fillStyle = 'rgba(255,255,255,0.08)'
      cCtx.beginPath()
      cCtx.moveTo(px + cell * 0.5, y)
      cCtx.lineTo(px + cell - 1, y + cell * 0.25)
      cCtx.lineTo(px + cell * 0.5, y + cell * 0.5 - 1)
      cCtx.lineTo(px + 1, y + cell * 0.25)
      cCtx.closePath()
      cCtx.fill()

      cCtx.strokeStyle = 'rgba(18,22,28,0.22)'
      cCtx.lineWidth = 1
      cCtx.stroke()

      bCtx.fillStyle = '#bababa'
      bCtx.beginPath()
      bCtx.moveTo(px + cell * 0.5, y + 1)
      bCtx.lineTo(px + cell - 1.5, y + cell * 0.25)
      bCtx.lineTo(px + cell * 0.5, y + cell * 0.5 - 1.5)
      bCtx.lineTo(px + 1.5, y + cell * 0.25)
      bCtx.closePath()
      bCtx.fill()

      bCtx.strokeStyle = '#303030'
      bCtx.lineWidth = 1.1
      bCtx.stroke()
    }
  }

  const map = new T.CanvasTexture(colorCv)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(4, 4)
  map.colorSpace = T.SRGBColorSpace

  const bumpMap = new T.CanvasTexture(bumpCv)
  bumpMap.wrapS = bumpMap.wrapT = T.RepeatWrapping
  bumpMap.repeat.set(4, 4)
  return { map, bumpMap }
}

// High-res face & skin texture aligned to makeSculpted head UVs:
// u = 0.75 is straight front (-Z), u = 0.5 left ear (-X), u = 1.0/0.0 right ear (+X), u = 0.25 back (+Z).
// Canvas y = 0 is top (v = 1 crown), y = 1 is bottom (v = 0 chin/underjaw).
function makeFaceTexture() {
  const W = 512, H = 512
  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const ctx = cv.getContext('2d')

  // Warm healthy olive-tan masculine skin tone.
  ctx.fillStyle = '#d49d7a'
  ctx.fillRect(0, 0, W, H)

  // Subtle ambient occlusion under jaw/neck & temples.
  const neckShade = ctx.createLinearGradient(0, H * 0.80, 0, H)
  neckShade.addColorStop(0, 'rgba(92,52,36,0)')
  neckShade.addColorStop(1, 'rgba(72,38,24,0.34)')
  ctx.fillStyle = neckShade
  ctx.fillRect(0, H * 0.80, W, H * 0.20)

  // Subtle skin pores & natural warm tone variation.
  for (let i = 0; i < 3600; i++) {
    const x = (i * 97) % W
    const y = (i * 193 + Math.floor(i / 24) * 17) % H
    ctx.fillStyle = i % 3 === 0 ? 'rgba(164,86,62,0.055)' : 'rgba(244,210,180,0.045)'
    ctx.fillRect(x, y, 2, 2)
  }

  // Soft warm cheekbone tone (left u~0.68, right u~0.82, v~0.44 => y~0.56).
  for (const u of [0.68, 0.82]) {
    const gx = W * u, gy = H * 0.54
    const blush = ctx.createRadialGradient(gx, gy, 4, gx, gy, 42)
    blush.addColorStop(0, 'rgba(196,96,74,0.22)')
    blush.addColorStop(1, 'rgba(196,96,74,0)')
    ctx.fillStyle = blush
    ctx.fillRect(gx - 44, gy - 44, 88, 88)
  }

  // Soft under-eye depth shadows (v~0.54 => y~0.46).
  for (const u of [0.70, 0.80]) {
    const ex = W * u, ey = H * 0.46
    const sh = ctx.createRadialGradient(ex, ey, 3, ex, ey, 26)
    sh.addColorStop(0, 'rgba(104,62,48,0.30)')
    sh.addColorStop(1, 'rgba(104,62,48,0)')
    ctx.fillStyle = sh
    ctx.fillRect(ex - 28, ey - 28, 56, 56)
  }

  // Subtle designer stubble hugging the lower jaw & cheeks (u = 0.58..0.92, v = 0.08..0.40 => y = 0.60..0.92).
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(W * 0.58, H * 0.62)
  ctx.quadraticCurveTo(W * 0.66, H * 0.66, W * 0.75, H * 0.63)
  ctx.quadraticCurveTo(W * 0.84, H * 0.66, W * 0.92, H * 0.62)
  ctx.lineTo(W * 0.94, H * 0.98)
  ctx.lineTo(W * 0.56, H * 0.98)
  ctx.closePath()
  ctx.clip()

  // Soft blended stubble fade + organic hash micro-follicles (zero horizontal scanlines!).
  const stubbleMask = ctx.createRadialGradient(W * 0.75, H * 0.80, W * 0.04, W * 0.75, H * 0.78, W * 0.22)
  stubbleMask.addColorStop(0, 'rgba(26,18,14,0.34)')
  stubbleMask.addColorStop(0.65, 'rgba(28,19,15,0.20)')
  stubbleMask.addColorStop(1, 'rgba(28,19,15,0.0)')
  ctx.fillStyle = stubbleMask
  ctx.fillRect(W * 0.52, H * 0.58, W * 0.46, H * 0.42)

  ctx.fillStyle = 'rgba(20,14,10,0.26)'
  for (let i = 0; i < 3200; i++) {
    const h1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453
    const h2 = Math.sin(i * 78.233 + 4.56) * 43758.5453
    const rx = h1 - Math.floor(h1)
    const ry = h2 - Math.floor(h2)
    const u = 0.57 + rx * 0.36
    const vTop = 0.62 + Math.abs(u - 0.75) * 0.32
    const y = H * (vTop + ry * (0.98 - vTop))
    if (y < H * 0.98) ctx.fillRect(W * u, y, 1.3, 1.5)
  }
  ctx.restore()

  // Sleek painted Tony Stark–style goatee / mustache contour blend right onto skin
  // (softens transitions between sculpted 3D beard & skin!).
  ctx.fillStyle = 'rgba(24,16,12,0.78)'
  // Mustache arch
  ctx.beginPath()
  ctx.moveTo(W * 0.688, H * 0.725)
  ctx.quadraticCurveTo(W * 0.75, H * 0.682, W * 0.812, H * 0.725)
  ctx.lineTo(W * 0.808, H * 0.742)
  ctx.quadraticCurveTo(W * 0.75, H * 0.708, W * 0.692, H * 0.742)
  ctx.closePath()
  ctx.fill()

  // Side anchor connectors framing mouth
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(W * (0.75 + s * 0.056), H * 0.73)
    ctx.quadraticCurveTo(W * (0.75 + s * 0.068), H * 0.79, W * (0.75 + s * 0.050), H * 0.85)
    ctx.lineTo(W * (0.75 + s * 0.036), H * 0.85)
    ctx.quadraticCurveTo(W * (0.75 + s * 0.052), H * 0.79, W * (0.75 + s * 0.044), H * 0.735)
    ctx.closePath()
    ctx.fill()
  }

  // Soul patch + tapered chin goatee
  ctx.beginPath()
  ctx.moveTo(W * 0.734, H * 0.778)
  ctx.lineTo(W * 0.766, H * 0.778)
  ctx.lineTo(W * 0.758, H * 0.83)
  ctx.lineTo(W * 0.742, H * 0.83)
  ctx.closePath()
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(W * 0.698, H * 0.84)
  ctx.quadraticCurveTo(W * 0.75, H * 0.822, W * 0.802, H * 0.84)
  ctx.lineTo(W * 0.788, H * 0.925)
  ctx.quadraticCurveTo(W * 0.75, H * 0.945, W * 0.712, H * 0.925)
  ctx.closePath()
  ctx.fill()

  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function makeHairTexture() {
  const size = 256
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')
  ctx.fillStyle = '#1b1410'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 600; i++) {
    const x = (i * 17) % size
    ctx.strokeStyle = i % 7 === 0 ? 'rgba(98,70,50,0.34)' : i % 2 === 0 ? 'rgba(46,32,24,0.58)' : 'rgba(12,9,7,0.58)'
    ctx.lineWidth = 1 + (i % 3) * 0.6
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.bezierCurveTo(x + 6, size * 0.33, x - 5, size * 0.66, x + 3, size)
    ctx.stroke()
  }
  const map = new T.CanvasTexture(cv)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(3, 2)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Flat front-facing iris texture (applied to a forward-facing iris cap disc — zero UV guess!).
function makeIrisTexture() {
  const size = 128
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')
  const cx = 64, cy = 64

  const ir = ctx.createRadialGradient(cx, cy, 8, cx, cy, 58)
  ir.addColorStop(0, '#1e120a')
  ir.addColorStop(0.28, '#6e4726')
  ir.addColorStop(0.75, '#472a16')
  ir.addColorStop(1, '#120b07')
  ctx.fillStyle = ir
  ctx.beginPath()
  ctx.arc(cx, cy, 58, 0, Math.PI * 2)
  ctx.fill()

  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(196,142,84,0.38)' : 'rgba(32,18,8,0.42)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18)
    ctx.lineTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52)
    ctx.stroke()
  }

  ctx.fillStyle = '#070709'
  ctx.beginPath()
  ctx.arc(cx, cy, 24, 0, Math.PI * 2)
  ctx.fill()

  // Crisp bright eye catchlights!
  ctx.fillStyle = 'rgba(255,255,255,0.94)'
  ctx.beginPath()
  ctx.arc(cx - 14, cy - 14, 9, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.beginPath()
  ctx.arc(cx + 16, cy + 12, 4.5, 0, Math.PI * 2)
  ctx.fill()

  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function makeTriMaskTexture() {
  const size = 128
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')
  ctx.clearRect(0, 0, size, size)
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.arc(64, 64, 48, 0, Math.PI * 2)
  ctx.stroke()

  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(64, 98)
  ctx.lineTo(31, 42)
  ctx.lineTo(97, 42)
  ctx.closePath()
  ctx.stroke()

  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.beginPath()
  ctx.arc(64, 62, 15, 0, Math.PI * 2)
  ctx.fill()

  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function createPilotRig(scene) {
  const root = new T.Group()
  root.name = 'AEGIS Pilot'
  root.visible = false
  scene.add(root)

  const fabric = makeFabricTextures()
  const faceMap = makeFaceTexture()
  const hairMap = makeHairTexture()
  const irisMap = makeIrisTexture()
  const coreMask = makeTriMaskTexture()

  // Rich, sleek dark ballistic-weave undersuit (high roughness / low metalness so it reads like woven fabric, NOT clay/plastic).
  const suitMat = new T.MeshStandardMaterial({
    color: 0x1d232d,
    map: fabric.map,
    bumpMap: fabric.bumpMap,
    bumpScale: 0.0085,
    roughness: 0.84,
    metalness: 0.06,
  })
  // Sleek contoured tactical armor panels contrasting sharply against the matte fabric.
  const padMat = new T.MeshPhysicalMaterial({
    color: 0x2c3442,
    bumpMap: fabric.bumpMap,
    bumpScale: 0.0032,
    roughness: 0.36,
    metalness: 0.56,
    clearcoat: 0.30,
    clearcoatRoughness: 0.34,
  })
  const trimMat = new T.MeshStandardMaterial({
    color: 0x8b1e24,
    roughness: 0.34,
    metalness: 0.66,
  })
  const edgeMat = new T.MeshStandardMaterial({
    color: 0x8e97a6,
    roughness: 0.24,
    metalness: 0.86,
  })
  const bootMat = new T.MeshStandardMaterial({
    color: 0x171a21,
    roughness: 0.68,
    metalness: 0.16,
  })
  const soleMat = new T.MeshStandardMaterial({
    color: 0x101216,
    roughness: 0.92,
    metalness: 0.04,
  })
  const glowMat = new T.MeshBasicMaterial({ color: 0x7ae2ff })
  const coreMat = new T.MeshBasicMaterial({ color: 0xdafbff })
  const coreEmblemMat = new T.MeshBasicMaterial({
    color: 0xbff6ff,
    map: coreMask,
    transparent: true,
    depthWrite: false,
  })

  // Realistic human skin/hair/eyes (matte-soft natural subsurface feel, zero wax/clay glare).
  const faceMat = new T.MeshPhysicalMaterial({
    color: 0xf7e4d5,
    map: faceMap,
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.16,
    sheenRoughness: 0.84,
    sheenColor: new T.Color(0xd99278),
  })
  const skinMat = new T.MeshPhysicalMaterial({
    color: 0xcf9674,
    roughness: 0.74,
    metalness: 0.0,
    sheen: 0.14,
    sheenRoughness: 0.84,
    sheenColor: new T.Color(0xd99278),
  })
  const lipMat = new T.MeshStandardMaterial({
    color: 0xa46254,
    roughness: 0.50,
    metalness: 0.0,
  })
  const lidMat = new T.MeshStandardMaterial({
    color: 0xa86f54,
    roughness: 0.70,
    metalness: 0.0,
  })
  const hairMat = new T.MeshStandardMaterial({
    color: 0x221712,
    map: hairMap,
    roughness: 0.82,
    metalness: 0.0,
  })
  const beardMat = new T.MeshStandardMaterial({
    color: 0x1e1511,
    roughness: 0.86,
    metalness: 0.02,
  })
  const scleraMat = new T.MeshStandardMaterial({
    color: 0xf2ede8,
    roughness: 0.22,
    metalness: 0.0,
  })
  const irisMat = new T.MeshPhysicalMaterial({
    map: irisMap,
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  })

  function addPart(parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
    const m = new T.Mesh(geo, mat)
    m.position.set(x, y, z)
    if (shadow) {
      m.castShadow = true
      m.receiveShadow = true
    }
    parent.add(m)
    return m
  }

  // ------------------------------------------------------------------
  // 1. PELVIS & HIPS (y = 0.94 m above ground, facing -Z)
  // ------------------------------------------------------------------
  const hips = new T.Group()
  hips.position.set(0, 0.94, 0)
  root.add(hips)

  function samplePelvis(v, ang) {
    const c = Math.cos(ang), s = Math.sin(ang)
    const y = -0.11 + v * 0.24
    const rx = (0.118 + 0.064 * Math.sin(Math.pow(v, 0.68) * Math.PI)) * 1.06
    const back = Math.max(0, s)
    const front = Math.max(0, -s)
    const glute = back * (0.048 * gauss(v, 0.42, 0.30) * (0.72 + 0.36 * Math.abs(Math.sin(ang * 2))))
    const groin = front * 0.014 * gauss(v, 0.14, 0.18)
    const rz = 0.098 + 0.024 * Math.sin(v * Math.PI) + glute - groin
    const cleft = back * back * (1 - Math.abs(c)) * 0.012 * gauss(v, 0.42, 0.30)
    return [c * rx, y, s * rz - cleft]
  }
  addPart(hips, makeSculpted(14, 26, samplePelvis), suitMat)

  // Contoured tactical utility belt wrapping seamlessly around pelvis.
  addPart(hips, makePatch(0.70, 0.96, 0, 1, 3, 28, samplePelvis, 0.008), padMat)
  addPart(hips, makePatch(0.78, 0.90, 0.70, 0.80, 2, 10, samplePelvis, 0.015), edgeMat, 0, 0, 0, false)
  addPart(hips, makePatch(0.81, 0.87, 0.72, 0.78, 2, 6, samplePelvis, 0.019), trimMat, 0, 0, 0, false)
  // Low-profile side belt modules hugging hips.
  addPart(hips, makePatch(0.62, 0.92, 0.93, 1.06, 3, 8, samplePelvis, 0.015), padMat)
  addPart(hips, makePatch(0.62, 0.92, 0.44, 0.57, 3, 8, samplePelvis, 0.015), padMat)

  // ------------------------------------------------------------------
  // 2. SPINE & BROAD V-TAPER ATHLETIC TORSO
  // ------------------------------------------------------------------
  const spine = new T.Group()
  spine.position.set(0, 0.085, 0)
  hips.add(spine)

  function sampleTorso(v, ang) {
    const c = Math.cos(ang), s = Math.sin(ang) // -s front (-Z), +s back (+Z)
    const y = -0.025 + v * 0.595
    const front = Math.max(0, -s)
    const back = Math.max(0, s)
    const side = Math.abs(c)

    // Heroic masculine V-taper: tight waist -> broad lats/ribcage -> muscular traps -> neck
    let rx = 0.162
    rx += 0.072 * gauss(v, 0.72, 0.25)
    rx -= 0.010 * gauss(v, 0.14, 0.14)
    rx += 0.020 * gauss(v, 0.84, 0.13)
    if (v > 0.82) {
      const t = (v - 0.82) / 0.18
      rx = T.MathUtils.lerp(rx, 0.068, Math.pow(t, 1.15))
    }

    let rz = 0.114 + 0.036 * gauss(v, 0.68, 0.28)
    if (v > 0.84) {
      const t = (v - 0.84) / 0.16
      rz = T.MathUtils.lerp(rz, 0.066, Math.pow(t, 1.1))
    }

    // Broad defined pectorals + subtle sternum dip.
    const pecLobe = Math.sin(Math.min(1, side * 1.48) * Math.PI)
    const pec = front * gauss(v, 0.68, 0.14) * (0.018 + 0.030 * pecLobe)
    const sternum = front * Math.exp(-Math.pow(c * 7.2, 2)) * gauss(v, 0.67, 0.14) * 0.015

    // Subtle sculpted athletic abs & oblique taper.
    const absWave = 0.004 * Math.sin(v * Math.PI * 10)
    const absBlock = front * gauss(v, 0.34, 0.19) * Math.exp(-Math.pow(c * 3.0, 2)) * (0.013 + absWave)
    const abSplit = front * Math.exp(-Math.pow(c * 8.5, 2)) * gauss(v, 0.34, 0.20) * 0.006

    // Scapulae & erector spinae.
    const scap = back * gauss(v, 0.72, 0.16) * Math.sin(Math.min(1, side * 1.4) * Math.PI) * 0.026
    const erector = back * gauss(v, 0.34, 0.22) * (0.014 * Math.sin(Math.min(1, side * 2.0) * Math.PI))
    const spineGroove = back * Math.exp(-Math.pow(c * 8.2, 2)) * 0.012 * gauss(v, 0.50, 0.38)

    const zShift = -0.009 * gauss(v, 0.70, 0.22) + 0.011 * gauss(v, 0.24, 0.18)
    const finalZ = s * (rz + pec + absBlock + scap + erector) + front * (sternum + abSplit) - back * spineGroove + zShift
    return [c * rx, y, finalZ]
  }
  addPart(spine, makeSculpted(24, 36, sampleTorso), suitMat)

  // Form-fitting movie-grade chest armor vest, oblique ribs & spine dock (ZERO floating boxes!).
  // Front pectoral left/right curved armor panels wrapping exact torso surface:
  addPart(spine, makePatch(0.56, 0.80, 0.57, 0.71, 6, 10, sampleTorso, 0.009), padMat)
  addPart(spine, makePatch(0.56, 0.80, 0.79, 0.93, 6, 10, sampleTorso, 0.009), padMat)
  // Crisp suit-accent trim bands under pectorals & across collarbone.
  addPart(spine, makePatch(0.545, 0.568, 0.58, 0.72, 2, 8, sampleTorso, 0.012), trimMat, 0, 0, 0, false)
  addPart(spine, makePatch(0.545, 0.568, 0.78, 0.92, 2, 8, sampleTorso, 0.012), trimMat, 0, 0, 0, false)
  addPart(spine, makePatch(0.79, 0.825, 0.56, 0.67, 2, 8, sampleTorso, 0.011), trimMat, 0, 0, 0, false)
  addPart(spine, makePatch(0.79, 0.825, 0.83, 0.94, 2, 8, sampleTorso, 0.011), trimMat, 0, 0, 0, false)

  // Sculpted abdominal compression plates & oblique ribs.
  for (let k = 0; k < 3; k++) {
    const v0 = 0.20 + k * 0.115
    addPart(spine, makePatch(v0, v0 + 0.075, 0.69, 0.81, 2, 8, sampleTorso, 0.006), padMat, 0, 0, 0, false)
    addPart(spine, makePatch(v0 + 0.02, v0 + 0.055, 0.54, 0.66, 2, 6, sampleTorso, 0.006), padMat, 0, 0, 0, false)
    addPart(spine, makePatch(v0 + 0.02, v0 + 0.055, 0.84, 0.96, 2, 6, sampleTorso, 0.006), padMat, 0, 0, 0, false)
  }

  // Form-fitting back scapula armor plates & glowing central spine dock!
  addPart(spine, makePatch(0.46, 0.82, 0.09, 0.21, 6, 10, sampleTorso, 0.010), padMat)
  addPart(spine, makePatch(0.46, 0.82, 0.29, 0.41, 6, 10, sampleTorso, 0.010), padMat)
  addPart(spine, makePatch(0.50, 0.78, 0.08, 0.105, 4, 4, sampleTorso, 0.013), trimMat, 0, 0, 0, false)
  addPart(spine, makePatch(0.50, 0.78, 0.395, 0.42, 4, 4, sampleTorso, 0.013), trimMat, 0, 0, 0, false)
  // Central glowing spinal link strip hugging exact back curve.
  addPart(spine, makePatch(0.24, 0.80, 0.225, 0.275, 8, 4, sampleTorso, 0.012), edgeMat, 0, 0, 0, false)
  addPart(spine, makePatch(0.30, 0.74, 0.241, 0.259, 6, 3, sampleTorso, 0.017), glowMat, 0, 0, 0, false)

  // Signature Arc-style chest reactor emblem recessed cleanly at the sternum.
  const coreHousing = new T.Group()
  coreHousing.position.set(0, 0.388, -0.174)
  coreHousing.rotation.x = -0.05
  spine.add(coreHousing)

  const coreBezel = addPart(coreHousing, new T.CylinderGeometry(0.052, 0.060, 0.024, 24), edgeMat, 0, 0, 0, false)
  coreBezel.rotation.x = Math.PI * 0.5
  const coreInner = addPart(coreHousing, new T.CylinderGeometry(0.041, 0.041, 0.016, 24), bootMat, 0, 0, -0.008, false)
  coreInner.rotation.x = Math.PI * 0.5
  addPart(coreHousing, new T.TorusGeometry(0.038, 0.006, 10, 28), glowMat, 0, 0, -0.015, false)
  const coreDot = addPart(coreHousing, new T.CylinderGeometry(0.020, 0.020, 0.008, 20), coreMat, 0, 0, -0.015, false)
  coreDot.rotation.x = Math.PI * 0.5
  const coreEmblem = new T.Mesh(new T.PlaneGeometry(0.070, 0.070), coreEmblemMat)
  coreEmblem.position.set(0, 0, -0.020)
  coreEmblem.rotation.y = Math.PI
  coreHousing.add(coreEmblem)

  // Tailored low-V tactical collar hugging back/sides of neck cleanly.
  addPart(spine, makePatch(0.88, 0.99, 0.02, 0.48, 4, 18, sampleTorso, 0.010), padMat)
  const collarRim = addPart(spine, new T.TorusGeometry(0.076, 0.0045, 8, 24, Math.PI * 1.15), glowMat, 0, 0.558, 0.005, false)
  collarRim.rotation.set(Math.PI * 0.5 + 0.08, 0, -Math.PI * 0.075)

  // Thick athletic neck with sculpted sternocleidomastoid curve.
  const neckGeo = makeSculpted(10, 20, (v, ang) => {
    const c = Math.cos(ang), s = Math.sin(ang)
    const y = -0.01 + v * 0.132
    const flare = (1 - v) * (1 - v) * 0.022
    const rx = 0.056 + flare
    const rz = 0.060 + flare * 0.9
    const apple = Math.max(0, -s) * Math.exp(-Math.pow(c * 5, 2)) * gauss(v, 0.50, 0.18) * 0.007
    return [c * rx, y, s * (rz + apple)]
  })
  addPart(spine, neckGeo, skinMat, 0, 0.522, -0.006)

  // ------------------------------------------------------------------
  // 3. HANDSOME TONY STARK–INSPIRED HEAD, CLEAN HAIRLINE, EYES & GOATEE
  // ------------------------------------------------------------------
  const head = new T.Group()
  head.position.set(0, 0.625, -0.012)
  spine.add(head)

  function sampleHead(v, ang) {
    const c = Math.cos(ang), s = Math.sin(ang) // -s front (-Z), +s back (+Z)
    const front = Math.max(0, -s)
    const back = Math.max(0, s)
    const side = Math.abs(c)
    const y = -0.028 + v * 0.256

    let rx = 0.088 * Math.sin(Math.pow(Math.max(0.01, v), 0.72) * Math.PI)
    rx = Math.max(0.016, rx * 1.05 + 0.010 * gauss(v, 0.62, 0.22))
    // Strong masculine jawline.
    rx += gauss(v, 0.24, 0.12) * Math.pow(side, 1.35) * (0.35 + 0.65 * front) * 0.014

    let rz = 0.098 * Math.sin(Math.pow(Math.max(0.01, v), 0.72) * Math.PI)
    rz = Math.max(0.018, rz * 1.08)

    const chin = front * gauss(v, 0.11, 0.085) * 0.028 * (1 - side * 0.58)
    const underJaw = front * gauss(v, 0.03, 0.04) * -0.016
    const cheek = front * gauss(v, 0.43, 0.09) * gauss(side, 0.62, 0.26) * 0.012
    const socket = front * gauss(v, 0.55, 0.065) * (gauss(c, -0.35, 0.16) + gauss(c, 0.35, 0.16)) * -0.012
    const browRidge = front * gauss(v, 0.64, 0.048) * (1 - side * 0.45) * 0.010
    const occiput = back * gauss(v, 0.60, 0.22) * 0.014

    return [c * rx, y, s * (rz + chin + underJaw + cheek + socket + browRidge + occiput)]
  }
  addPart(head, makeSculpted(28, 36, sampleHead), faceMat)

  // Sculpted natural nose (smooth tapered bridge + tip + nostril wings).
  const nosePts = [
    [0.002, 0.056], [0.013, 0.061], [0.0135, 0.072], [0.010, 0.088], [0.0085, 0.106], [0.004, 0.116],
  ].map(([r, y]) => new T.Vector2(r, y))
  const noseGeo = new T.LatheGeometry(nosePts, 12)
  noseGeo.scale(0.95, 1.0, 1.25)
  const nose = addPart(head, noseGeo, skinMat, 0, 0.002, -0.104, false)
  nose.rotation.x = -0.24
  for (const s of [-1, 1]) {
    const wing = addPart(head, new T.SphereGeometry(0.0085, 10, 8), skinMat, s * 0.0105, 0.064, -0.110, false)
    wing.scale.set(1.05, 0.68, 0.92)
  }

  // Expressive crisp forward-facing eyes (white sclera + flat forward hazel iris disc + sculpted lids!).
  for (const s of [-1, 1]) {
    const eyePivot = new T.Group()
    eyePivot.position.set(s * 0.031, 0.112, -0.094)
    eyePivot.rotation.y = s * -0.10
    head.add(eyePivot)

    // White sclera recessed naturally inside socket.
    const sclera = addPart(eyePivot, new T.SphereGeometry(0.0128, 14, 12), scleraMat, 0, 0, 0, false)
    sclera.scale.set(1.16, 0.72, 0.88)

    // Dedicated forward-facing (-Z) glossy iris cap — guaranteed centered & razor-sharp!
    const iris = new T.Mesh(new T.CircleGeometry(0.0068, 18), irisMat)
    iris.position.set(0, 0, -0.0114)
    iris.rotation.y = Math.PI
    eyePivot.add(iris)

    // Sculpted upper & lower eyelid framing the eye naturally.
    const upLidCurve = new T.CatmullRomCurve3([
      new T.Vector3(-0.0155, -0.001, -0.004),
      new T.Vector3(-0.006, 0.0072, -0.0115),
      new T.Vector3(0.006, 0.0072, -0.0115),
      new T.Vector3(0.0155, -0.001, -0.004),
    ])
    addPart(eyePivot, new T.TubeGeometry(upLidCurve, 12, 0.0028, 6, false), lidMat, 0, 0, 0, false)
    // Dark lash line accentuating focus.
    addPart(eyePivot, new T.TubeGeometry(upLidCurve, 12, 0.0014, 5, false), beardMat, 0, -0.0008, -0.0012, false)

    const lowLidCurve = new T.CatmullRomCurve3([
      new T.Vector3(-0.014, -0.002, -0.004),
      new T.Vector3(0, -0.0072, -0.0108),
      new T.Vector3(0.014, -0.002, -0.004),
    ])
    addPart(eyePivot, new T.TubeGeometry(lowLidCurve, 10, 0.0022, 6, false), lidMat, 0, 0, 0, false)

    // Sharp confident masculine eyebrows (straighter, focused angle right above brow ridge).
    const browCurve = new T.CatmullRomCurve3([
      new T.Vector3(s * 0.011, 0.125, -0.105),
      new T.Vector3(s * 0.030, 0.128, -0.102),
      new T.Vector3(s * 0.050, 0.125, -0.094),
    ])
    addPart(head, new T.TubeGeometry(browCurve, 10, 0.0038, 6, false), beardMat, 0, 0, 0, false)

    // Sculpted ears.
    const ear = addPart(head, new T.SphereGeometry(0.022, 10, 10), skinMat, s * 0.090, 0.096, -0.002, false)
    ear.scale.set(0.42, 1.08, 0.72)
    ear.rotation.z = s * -0.12
    const innerEar = addPart(head, new T.SphereGeometry(0.012, 8, 8), lidMat, s * 0.094, 0.096, -0.005, false)
    innerEar.scale.set(0.26, 0.82, 0.52)
  }

  // Sculpted natural lips with subtle charismatic confidence.
  const mouthCurve = new T.CatmullRomCurve3([
    new T.Vector3(-0.022, 0.038, -0.096),
    new T.Vector3(-0.008, 0.040, -0.104),
    new T.Vector3(0.008, 0.040, -0.104),
    new T.Vector3(0.022, 0.040, -0.096),
  ])
  addPart(head, new T.TubeGeometry(mouthCurve, 12, 0.0046, 6, false), lipMat, 0, 0, 0, false)
  const lowerLipCurve = new T.CatmullRomCurve3([
    new T.Vector3(-0.018, 0.032, -0.098),
    new T.Vector3(0, 0.029, -0.105),
    new T.Vector3(0.018, 0.033, -0.098),
  ])
  addPart(head, new T.TubeGeometry(lowerLipCurve, 10, 0.0048, 6, false), lipMat, 0, 0, 0, false)

  // Ultra-slim contoured 3D Tony Stark mustache & goatee hugging exact chin coordinates (zero floating jaw bars!).
  const stacheCurve = new T.CatmullRomCurve3([
    new T.Vector3(-0.027, 0.041, -0.097),
    new T.Vector3(-0.013, 0.049, -0.107),
    new T.Vector3(0, 0.050, -0.108),
    new T.Vector3(0.013, 0.049, -0.107),
    new T.Vector3(0.027, 0.041, -0.097),
  ])
  addPart(head, new T.TubeGeometry(stacheCurve, 14, 0.0044, 6, false), beardMat, 0, 0, 0, false)
  const goateeCurve = new T.CatmullRomCurve3([
    new T.Vector3(-0.027, 0.040, -0.095),
    new T.Vector3(-0.026, 0.019, -0.093),
    new T.Vector3(-0.016, 0.004, -0.092),
    new T.Vector3(0, 0.000, -0.095),
    new T.Vector3(0.016, 0.004, -0.092),
    new T.Vector3(0.026, 0.019, -0.093),
    new T.Vector3(0.027, 0.040, -0.095),
  ])
  addPart(head, new T.TubeGeometry(goateeCurve, 18, 0.0048, 6, false), beardMat, 0, 0, 0, false)
  // Tiny soul patch centered cleanly below lower lip.
  const patchCurve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0.026, -0.103),
    new T.Vector3(0, 0.006, -0.099),
  ])
  addPart(head, new T.TubeGeometry(patchCurve, 4, 0.0045, 6, false), beardMat, 0, 0, 0, false)

  // Single smooth sculpted masculine short-styled haircut (broad natural crown, zero pinch/turban):
  // clean hairline above brows at front, tapered over temples, full coverage down to the nape.
  const hairGeo = new T.SphereGeometry(1, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.62)
  const hPos = hairGeo.attributes.position
  for (let i = 0; i < hPos.count; i++) {
    const ux = hPos.getX(i), uy = hPos.getY(i), uz = hPos.getZ(i)
    const front = Math.max(0, -uz)
    const back = Math.max(0, uz)
    const top = Math.max(0, Math.min(1, (uy + 0.37) / 1.37))
    // Natural male cranial hair proportions hugging sampleHead cleanly.
    let rx = 0.098
    let ry = 0.104
    let rz = 0.110
    // Continuous smooth hairline lift (zero equator crease!):
    const rim = Math.pow(1 - top, 2.2)
    let yOff = rim * (front * 0.064 - Math.pow(front, 5) * 0.008 - back * 0.036)
    const crownLift = Math.pow(top, 1.5) * (0.008 + 0.010 * front) + 0.002 * Math.sin(ux * 9 + uz * 5) * top
    const part = 0.004 * ux * top * (0.4 + 0.6 * front)
    const tuck = 1 - rim * (0.055 * back + 0.030 * (1 - back))
    hPos.setXYZ(
      i,
      ux * rx * tuck,
      uy * ry + yOff + crownLift + part,
      uz * rz * tuck - rim * front * 0.008,
    )
  }
  hairGeo.computeVertexNormals()
  addPart(head, hairGeo, hairMat, 0, 0.138, 0.009)

  // Tapered nape strip blending seamlessly behind the skull above the collar.
  const napeGeo = makePatch(0.18, 0.56, 0.08, 0.42, 6, 18, sampleHead, 0.008)
  addPart(head, napeGeo, hairMat)

  // Sculpted sideburns hugging temples straight in front of ears.
  for (const s of [-1, 1]) {
    const sb = new T.CatmullRomCurve3([
      new T.Vector3(s * 0.086, 0.134, -0.028),
      new T.Vector3(s * 0.089, 0.105, -0.028),
      new T.Vector3(s * 0.085, 0.076, -0.034),
    ])
    addPart(head, new T.TubeGeometry(sb, 6, 0.007, 6, false), hairMat, 0, 0, 0, false)
  }

  // Sleek titanium comms earpiece on right ear with suit-accent LED.
  addPart(head, new T.BoxGeometry(0.016, 0.038, 0.030), edgeMat, 0.095, 0.094, -0.008, false)
  addPart(head, new T.BoxGeometry(0.007, 0.007, 0.009), glowMat, 0.104, 0.104, -0.016, false)

  // ------------------------------------------------------------------
  // 4. BROAD MUSCULAR ARMS & REAL ARTICULATED HANDS (OPEN STANCE!)
  // ------------------------------------------------------------------
  const upperArmGeo = makeSculpted(14, 20, (v, ang) => {
    const c = Math.cos(ang), s = Math.sin(ang) // -s front (bicep), +s back (tricep)
    const y = -0.278 + v * 0.320
    const front = Math.max(0, -s)
    const back = Math.max(0, s)
    let rx = 0.050 + 0.019 * gauss(v, 0.62, 0.30) + 0.012 * gauss(v, 0.88, 0.14)
    let rz = 0.052 + 0.017 * gauss(v, 0.62, 0.30)
    rz += front * gauss(v, 0.50, 0.22) * 0.017
    rz += back * gauss(v, 0.66, 0.20) * 0.015
    if (v > 0.90) {
      const t = (v - 0.90) / 0.10
      rx *= 1 - t * 0.32
      rz *= 1 - t * 0.32
    }
    return [c * rx, y, s * rz]
  })

  const lowerArmGeo = makeSculpted(14, 18, (v, ang) => {
    const c = Math.cos(ang), s = Math.sin(ang)
    const y = -0.258 + v * 0.272
    const flare = gauss(v, 0.72, 0.26)
    const rx = 0.036 + 0.022 * flare
    const rz = 0.034 + 0.020 * flare
    return [c * rx, y, s * rz]
  })

  function makeHand(elbow, side) {
    const wrist = new T.Group()
    wrist.position.set(0, -0.256, -0.002)
    // Anatomical relaxed palm orientation: palms face inward toward thighs, thumbs forward (-Z).
    wrist.rotation.y = -side * Math.PI * 0.40
    elbow.add(wrist)

    addPart(wrist, new T.BoxGeometry(0.070, 0.074, 0.026), bootMat, 0, -0.042, -0.002, false)
    const knuckleBar = addPart(wrist, new T.BoxGeometry(0.072, 0.015, 0.029), padMat, 0, -0.073, -0.002, false)
    knuckleBar.rotation.x = 0.08

    const fSpecs = [
      [-0.024, 0.062, 0.0135],
      [-0.008, 0.070, 0.0145],
      [0.009, 0.066, 0.0135],
      [0.024, 0.055, 0.0125],
    ]
    for (const [fx, len, rad] of fSpecs) {
      const fBase = new T.Group()
      fBase.position.set(fx * side * -1, -0.076, -0.002)
      fBase.rotation.set(0.20, 0, fx * side * -1.3)
      wrist.add(fBase)
      addPart(fBase, new T.CylinderGeometry(rad * 0.50, rad * 0.44, len * 0.55, 6), bootMat, 0, -len * 0.275, 0, false)
      const fTip = new T.Group()
      fTip.position.set(0, -len * 0.54, 0)
      fTip.rotation.x = 0.34
      fBase.add(fTip)
      addPart(fTip, new T.CylinderGeometry(rad * 0.43, rad * 0.34, len * 0.46, 6), bootMat, 0, -len * 0.23, 0, false)
    }

    const thumb = new T.Group()
    thumb.position.set(-side * 0.034, -0.034, -0.010)
    thumb.rotation.set(0.36, -side * 0.30, -side * 0.40)
    wrist.add(thumb)
    addPart(thumb, new T.CylinderGeometry(0.0088, 0.0078, 0.036, 6), bootMat, 0, -0.018, 0, false)
    const tTip = addPart(thumb, new T.CylinderGeometry(0.0072, 0.0058, 0.026, 6), bootMat, 0, -0.042, -0.006, false)
    tTip.rotation.x = 0.32
    return wrist
  }

  function makeArm(side) {
    // Broad shoulder spacing melting naturally into the trapezius & chest!
    const shoulder = new T.Group()
    shoulder.position.set(side * 0.228, 0.436, 0.006)
    spine.add(shoulder)

    // Smooth anatomical spherical deltoid blending cleanly into chest & upper arm (no pointy football pads!).
    const delt = addPart(shoulder, new T.SphereGeometry(0.074, 18, 14), padMat, side * 0.004, -0.008, 0)
    delt.scale.set(1.04, 1.08, 1.02)

    addPart(shoulder, upperArmGeo, suitMat, side * 0.006, 0, 0)
    // Clean elliptical bicep compression band with generous radial clearance (zero Z-fighting!).
    const band = addPart(shoulder, new T.TorusGeometry(0.068, 0.0075, 6, 20), trimMat, side * 0.006, -0.145, 0, false)
    band.rotation.x = Math.PI * 0.5
    band.scale.set(0.98, 1.12, 1)

    const elbow = new T.Group()
    elbow.position.set(side * 0.006, -0.278, 0)
    shoulder.add(elbow)

    addPart(elbow, new T.SphereGeometry(0.048, 10, 10), padMat, 0, 0.002, 0.010, false)
    addPart(elbow, lowerArmGeo, padMat)

    // Sleek contoured forearm rail & glowing wrist cuff.
    const bracer = addPart(elbow, new T.BoxGeometry(0.018, 0.142, 0.038), edgeMat, side * 0.046, -0.118, 0.005, false)
    bracer.rotation.z = side * -0.08
    addPart(elbow, new T.CylinderGeometry(0.040, 0.039, 0.022, 16), edgeMat, 0, -0.228, 0, false)
    addPart(elbow, new T.CylinderGeometry(0.0415, 0.0415, 0.0075, 16), glowMat, 0, -0.228, 0, false)

    const wrist = makeHand(elbow, side)
    return { shoulder, elbow, wrist }
  }

  // ------------------------------------------------------------------
  // 5. POWERFUL ATHLETIC LEGS & RUGGED MULTI-PART TACTICAL BOOTS
  // ------------------------------------------------------------------
  function sampleThigh(v, ang) {
    const c = Math.cos(ang), s = Math.sin(ang)
    const front = Math.max(0, -s), back = Math.max(0, s)
    const y = -0.44 + v * 0.48
    const bulk = gauss(v, 0.62, 0.36)
    const rx = 0.065 + 0.036 * bulk
    let rz = 0.067 + 0.036 * bulk
    rz += front * gauss(v, 0.56, 0.25) * 0.020
    rz += back * gauss(v, 0.68, 0.24) * 0.014
    return [c * rx, y, s * rz]
  }
  const thighGeo = makeSculpted(16, 22, sampleThigh)

  const shinGeo = makeSculpted(14, 20, (v, ang) => {
    const c = Math.cos(ang), s = Math.sin(ang)
    const back = Math.max(0, s)
    const y = -0.39 + v * 0.40
    const calf = gauss(v, 0.68, 0.22)
    const rx = 0.047 + 0.022 * calf
    let rz = 0.049 + 0.018 * calf
    rz += back * calf * 0.024
    return [c * rx, y, s * rz]
  })

  function makeLeg(side) {
    const hip = new T.Group()
    hip.position.set(side * 0.114, -0.04, 0)
    hips.add(hip)

    addPart(hip, thighGeo, suitMat)
    // Form-fitting outer thigh armor panel & retention strap hugging thigh curve!
    const uMin = side > 0 ? 0.92 : 0.42
    const uMax = side > 0 ? 1.08 : 0.58
    addPart(hip, makePatch(0.28, 0.78, uMin, uMax, 5, 6, sampleThigh, 0.008), padMat)
    addPart(hip, makePatch(0.32, 0.74, uMin + 0.065, uMax - 0.065, 4, 3, sampleThigh, 0.012), trimMat, 0, 0, 0, false)
    addPart(hip, makePatch(0.60, 0.65, 0, 1, 2, 18, sampleThigh, 0.008), padMat, 0, 0, 0, false)

    const knee = new T.Group()
    knee.position.set(0, -0.44, 0)
    hip.add(knee)

    const kneeCap = addPart(knee, new T.SphereGeometry(0.060, 14, 12), padMat, 0, 0.012, -0.032)
    kneeCap.scale.set(0.96, 1.05, 0.85)
    addPart(knee, new T.BoxGeometry(0.066, 0.020, 0.022), edgeMat, 0, 0.016, -0.072, false)

    addPart(knee, shinGeo, padMat)
    addPart(knee, new T.BoxGeometry(0.048, 0.22, 0.022), suitMat, 0, -0.18, -0.056, false)

    const ankle = new T.Group()
    ankle.position.set(0, -0.39, 0)
    knee.add(ankle)

    // Rugged matte tactical boot (sole bottom flush at local y = -0.070 => world y ~ 0.000).
    addPart(ankle, new T.CylinderGeometry(0.058, 0.056, 0.088, 14), bootMat, 0, 0.012, 0.004)
    addPart(ankle, new T.BoxGeometry(0.114, 0.028, 0.264), soleMat, 0, -0.056, -0.050)
    addPart(ankle, new T.BoxGeometry(0.108, 0.062, 0.216), bootMat, 0, -0.018, -0.042)
    const toe = addPart(ankle, new T.SphereGeometry(0.054, 12, 10), bootMat, 0, -0.028, -0.146)
    toe.scale.set(1.02, 0.64, 1.15)
    addPart(ankle, new T.BoxGeometry(0.112, 0.050, 0.052), bootMat, 0, -0.014, 0.056)
    addPart(ankle, new T.BoxGeometry(0.078, 0.009, 0.014), glowMat, 0, -0.014, 0.082, false)
    addPart(ankle, new T.BoxGeometry(0.086, 0.016, 0.026), edgeMat, 0, 0.006, -0.072, false)

    return { hip, knee, ankle }
  }

  const leftArm = makeArm(-1)
  const rightArm = makeArm(1)
  const leftLeg = makeLeg(-1)
  const rightLeg = makeLeg(1)

  let lastFinish = null
  function setPalette(finish, fallbackAccent = 0x7ae2ff) {
    if (finish === lastFinish) return
    lastFinish = finish
    if (Array.isArray(finish) && finish.length >= 9) {
      tintSuit(suitMat.color, finish[0], 0.55, 0.032)
      tintSuit(padMat.color, finish[1], 0.62, 0.040)
      tintSuit(trimMat.color, finish[5], 0.85, 0.025)
      edgeMat.color.setHex(finish[3])
      glowMat.color.setHex(finish[7])
      coreMat.color.setHex(finish[8])
      coreEmblemMat.color.setHex(finish[8])
      tintSuit(bootMat.color, finish[0], 0.45, 0.020)
    } else {
      _tmpColor.setHex(fallbackAccent)
      glowMat.color.copy(_tmpColor)
      coreMat.color.copy(_tmpColor).lerp(_white, 0.55)
      coreEmblemMat.color.copy(_tmpColor).lerp(_white, 0.35)
    }
  }

  // Smooth exponential-damped kinematic state.
  let phase = 0
  let sHipsY = 0.94
  let sSpineX = 0.022, sSpineY = 0, sSpineZ = 0
  let sHipsYRot = 0, sHipsZRot = 0
  let sHeadX = 0, sHeadY = 0
  let sLArmX = 0.04, sLArmY = 0, sLArmZ = -0.22, sLElbowX = 0.25, sLWristX = 0
  let sRArmX = 0.04, sRArmY = 0, sRArmZ = 0.22, sRElbowX = 0.25, sRWristX = 0
  let sLLegX = 0, sLKneeX = -0.05, sLAnkX = 0.02
  let sRLegX = 0, sRKneeX = -0.05, sRAnkX = 0.02
  let sHipsXRot = 0
  let sWalkMove = 0
  let sHeadZ = 0
  let lastMoveDir = 1

  // Zero-GC scratch objects for live 13-node ragdoll quaternion blending.
  const _down = new T.Vector3(0, -1, 0)
  const _up = new T.Vector3(0, 1, 0)
  const _vA = new T.Vector3()
  const _vB = new T.Vector3()
  const _vC = new T.Vector3()
  const _vUp = new T.Vector3()
  const _vRight = new T.Vector3()
  const _vBack = new T.Vector3()
  const _qParent = new T.Quaternion()
  const _qRootInv = new T.Quaternion()
  const _qTarget = new T.Quaternion()
  const _qIdent = new T.Quaternion()
  const _mBasis = new T.Matrix4()
  const _nodeMap = Object.create(null)

  function aimBoneTo(bone, parentPos, childPos, restDir, blend) {
    if (!bone || !bone.parent) return
    _vA.set(childPos.x - parentPos.x, childPos.y - parentPos.y, childPos.z - parentPos.z)
    if (_vA.lengthSq() < 1e-6) return
    _vA.normalize()
    bone.parent.getWorldQuaternion(_qParent)
    _qParent.invert()
    _vA.applyQuaternion(_qParent).normalize()
    _qTarget.setFromUnitVectors(restDir, _vA)
    bone.quaternion.slerp(_qTarget, blend)
  }

  function applyPhysics(snap) {
    if (!snap || !snap.nodes || snap.ragdollBlend <= 0.004) return
    const b = Math.min(1, Math.max(0, snap.ragdollBlend))
    const nodes = snap.nodes
    for (let i = 0; i < nodes.length; i++) _nodeMap[nodes[i].id] = nodes[i]
    const pelvis = _nodeMap.pelvis
    const chest = _nodeMap.chest
    const headN = _nodeMap.head
    const ls = _nodeMap.lShoulder, le = _nodeMap.lElbow, lh = _nodeMap.lHand
    const rs = _nodeMap.rShoulder, re = _nodeMap.rElbow, rh = _nodeMap.rHand
    const lk = _nodeMap.lKnee, lf = _nodeMap.lFoot
    const rk = _nodeMap.rKnee, rf = _nodeMap.rFoot
    if (!pelvis || !chest || !headN || !ls || !rs) return

    root.updateMatrixWorld(true)
    root.getWorldQuaternion(_qRootInv)
    _qRootInv.invert()

    // Blend hips local position toward physics pelvis relative to root anchor.
    _vA.set(pelvis.x, pelvis.y, pelvis.z)
    root.worldToLocal(_vA)
    hips.position.lerp(_vA, b)

    // Primary torso basis from live pelvis->chest (up) and lShoulder->rShoulder (right).
    _vUp.set(chest.x - pelvis.x, chest.y - pelvis.y, chest.z - pelvis.z)
    _vRight.set(rs.x - ls.x, rs.y - ls.y, rs.z - ls.z)
    if (_vUp.lengthSq() > 1e-6 && _vRight.lengthSq() > 1e-6) {
      _vUp.normalize()
      _vRight.normalize()
      _vBack.crossVectors(_vRight, _vUp)
      if (_vBack.lengthSq() > 1e-6) {
        _vBack.normalize()
        _vRight.crossVectors(_vUp, _vBack).normalize()
        _mBasis.makeBasis(_vRight, _vUp, _vBack)
        _qTarget.setFromRotationMatrix(_mBasis)
        _qTarget.premultiply(_qRootInv)
        hips.quaternion.slerp(_qTarget, b)
        spine.quaternion.slerp(_qIdent, b)
        spine.scale.lerp(_vB.set(1, 1, 1), b)
      }
    }

    root.updateMatrixWorld(true)
    aimBoneTo(head, chest, headN, _up, b)

    if (le && lh) {
      root.updateMatrixWorld(true)
      aimBoneTo(leftArm.shoulder, ls, le, _down, b)
      root.updateMatrixWorld(true)
      aimBoneTo(leftArm.elbow, le, lh, _down, b)
    }
    if (re && rh) {
      root.updateMatrixWorld(true)
      aimBoneTo(rightArm.shoulder, rs, re, _down, b)
      root.updateMatrixWorld(true)
      aimBoneTo(rightArm.elbow, re, rh, _down, b)
    }
    if (lk && lf) {
      root.updateMatrixWorld(true)
      leftLeg.hip.getWorldPosition(_vC)
      aimBoneTo(leftLeg.hip, _vC, lk, _down, b)
      root.updateMatrixWorld(true)
      aimBoneTo(leftLeg.knee, lk, lf, _down, b)
    }
    if (rk && rf) {
      root.updateMatrixWorld(true)
      rightLeg.hip.getWorldPosition(_vC)
      aimBoneTo(rightLeg.hip, _vC, rk, _down, b)
      root.updateMatrixWorld(true)
      aimBoneTo(rightLeg.knee, rk, rf, _down, b)
    }
  }

  function pose(dt, {
    speed = 0,
    running = false,
    grounded = true,
    mode = 'walk',
    time = 0,
    accent = null,
    finish = null,
    stumble = 0,
    surfaceId = 'concrete',
    slopePitch = 0,
    vy = 0,
    deployPose = 0,
    turnRate = 0,
    landing = 0,
    climbPhase = 0,
  } = {}) {
    if (finish) setPalette(finish, accent ?? 0x7ae2ff)
    else if (accent != null) glowMat.color.setHex(accent)

    const k = Math.min(0.06, Math.max(0.001, dt || 0.016))
    const blend = mode === 'sit' ? 14 : mode === 'deployFly' ? 8.5 : (mode === 'climbUp' || mode === 'climbDown') ? 14 : stumble > 0.05 ? 16 : 9.5

    let tHipsY = 0.94, tHipsXRot = 0, tHipsYRot = 0, tHipsZRot = 0
    let tSpineX = 0, tSpineY = 0, tSpineZ = 0
    let tHeadX = 0, tHeadY = 0, tHeadZ = 0
    // Three.js facing -Z, limbs along -Y:
    // left arm (-1) opens OUTWARD with NEGATIVE rotation.z!
    // right arm (+1) opens OUTWARD with POSITIVE rotation.z!
    let tLArmX = 0.04, tLArmY = 0, tLArmZ = -0.22, tLElbowX = 0.24, tLWristX = 0.04
    let tRArmX = 0.04, tRArmY = 0, tRArmZ = 0.22, tRElbowX = 0.24, tRWristX = 0.04
    let tLLegX = 0, tLKneeX = -0.045, tLAnkX = 0.02
    let tRLegX = 0, tRKneeX = -0.045, tRAnkX = 0.02

    const breath = Math.sin(time * 2.05)
    const heavySurface = surfaceId === 'mud' || surfaceId === 'sand' || surfaceId === 'shallowWater'

    if (mode === 'sit') {
      sWalkMove = dampVal(sWalkMove, 0, 12, k)
      tHipsY = 0.54
      tSpineX = -0.07 + breath * 0.008
      tHeadX = 0.02
      tLLegX = 1.38
      tRLegX = 1.38
      tLKneeX = -1.42
      tRKneeX = -1.42
      tLAnkX = 0.06
      tRAnkX = 0.06
      tLArmX = 0.62
      tRArmX = 0.62
      tLArmZ = -0.21
      tRArmZ = 0.21
      tLElbowX = 0.55
      tRElbowX = 0.55
      tLWristX = 0.14
      tRWristX = 0.14
    } else if (mode === 'crouch') {
      const moveTarget = Math.min(1, speed / 2.6)
      sWalkMove = dampVal(sWalkMove, moveTarget, 8.5, k)
      phase += k * 4.8 * Math.max(0.25, moveTarget)
      const sw = Math.sin(phase) * moveTarget
      tHipsY = 0.66 - Math.abs(sw) * 0.025
      tSpineX = -0.34
      tHeadX = 0.30
      tLLegX = 0.62 + sw * 0.32
      tRLegX = 0.62 - sw * 0.32
      tLKneeX = -1.16 - Math.max(0, -sw) * 0.22
      tRKneeX = -1.16 - Math.max(0, sw) * 0.22
      tLAnkX = 0.44
      tRAnkX = 0.44
      tLArmX = 0.22 - sw * 0.18
      tRArmX = 0.22 + sw * 0.18
      tLElbowX = 0.56
      tRElbowX = 0.56
    } else if (mode === 'doorReach') {
      sWalkMove = dampVal(sWalkMove, 0, 12, k)
      tSpineX = -0.08
      tSpineY = -0.14
      tRArmX = -0.92
      tRArmZ = 0.18
      tRElbowX = 0.42
      tLArmX = 0.06
    } else if (mode === 'talk') {
      sWalkMove = dampVal(sWalkMove, 0, 10, k)
      const gWave = Math.sin(time * 2.8)
      tSpineX = 0.02 + breath * 0.012
      tHeadX = -0.02 + Math.sin(time * 1.9) * 0.03
      tHeadY = Math.sin(time * 1.2) * 0.06
      tRArmX = -0.44 + gWave * 0.14
      tRElbowX = 0.72 + Math.cos(time * 2.8) * 0.12
      tLArmX = -0.22 - gWave * 0.08
      tLElbowX = 0.46
    } else if (mode === 'deployFly') {
      // Exact match to hero rig AIRBORNE_DEPLOYMENT pose in src/motion.js so real
      // armour panels align degree-for-degree around the pilot's body.
      const p = Math.max(0, Math.min(1, deployPose))
      sWalkMove = dampVal(sWalkMove, 0, 10, k)
      tHipsY = T.MathUtils.lerp(0.94, 1.06, p)
      tHipsXRot = -1.18 * p
      tSpineX = -0.14 * p
      tSpineY = 0
      tHeadX = 1.18 * p
      tHeadY = 0
      tLArmX = T.MathUtils.lerp(0.04, -0.32, p)
      tRArmX = T.MathUtils.lerp(0.04, -0.32, p)
      tLArmZ = T.MathUtils.lerp(-0.22, -0.56, p)
      tRArmZ = T.MathUtils.lerp(0.22, 0.56, p)
      tLArmY = 0.20 * p
      tRArmY = -0.20 * p
      tLElbowX = T.MathUtils.lerp(0.24, 0.20, p)
      tRElbowX = T.MathUtils.lerp(0.24, 0.20, p)
      tLWristX = -0.42 * p
      tRWristX = -0.42 * p
      tLLegX = -0.11 * p
      tRLegX = -0.05 * p
      tLKneeX = -0.18 * p
      tRKneeX = -0.18 * p
      tLAnkX = -0.48 * p
      tRAnkX = -0.48 * p
    } else if (mode === 'climbUp' || mode === 'climbDown') {
      // Articulated human traversal: reach & plant hands -> raise lead leg & shift weight -> stabilize.
      sWalkMove = dampVal(sWalkMove, 0, 14, k)
      const u = Math.max(0, Math.min(1, climbPhase))
      const plant = Math.sin(Math.min(1, u / 0.58) * Math.PI)
      const lift = Math.sin(Math.max(0, Math.min(1, (u - 0.14) / 0.68)) * Math.PI)
      const trail = Math.sin(Math.max(0, Math.min(1, (u - 0.36) / 0.58)) * Math.PI)
      const down = mode === 'climbDown'
      tHipsY = 0.94 - (down ? 0.12 : 0.14) * plant + (down ? 0.04 : 0.06) * lift
      tHipsXRot = (down ? -0.10 : -0.16) * plant
      tHipsYRot = (down ? 0.06 : -0.08) * lift
      tHipsZRot = 0.06 * lift
      tSpineX = (down ? -0.22 : -0.34) * plant
      tSpineY = -0.08 * lift
      tHeadX = (down ? -0.28 : 0.24) * plant
      // Hands reach forward and press flat on the bonnet/roof edge.
      tLArmX = (down ? -0.55 : -1.08) * plant + 0.04 * (1 - plant)
      tRArmX = (down ? -0.62 : -0.96) * plant + 0.04 * (1 - plant)
      tLArmZ = -0.22 - 0.10 * plant
      tRArmZ = 0.22 + 0.10 * plant
      tLElbowX = 0.24 + 0.56 * plant
      tRElbowX = 0.24 + 0.48 * plant
      tLWristX = 0.04 + 0.44 * plant
      tRWristX = 0.04 + 0.42 * plant
      // Alternating high-knee drive onto the vehicle edge, then trailing leg follows cleanly.
      tLLegX = (down ? 0.38 : 0.98) * lift
      tLKneeX = -0.045 - (down ? 0.52 : 1.08) * lift
      tLAnkX = 0.02 + 0.22 * lift
      tRLegX = (down ? 0.26 : 0.54) * trail - 0.16 * (lift * (1 - trail))
      tRKneeX = -0.045 - (down ? 0.44 : 0.72) * trail
      tRAnkX = 0.02 + 0.14 * trail
    } else {
      // Unified continuous stride phase for walk, run, stepOut, and stepIn.
      // When releasing a movement key, speed decays smoothly AND phase finishes
      // the active step cleanly toward the nearest planted neutral (k * PI)
      // instead of snapping legs backward mid-stride!
      const isStepping = mode === 'stepOut' || mode === 'stepIn'
      const refMax = isStepping ? 2.4 : (running ? 7.2 : 4.2)
      const moveTarget = Math.min(1, speed / refMax)
      const rising = moveTarget > sWalkMove
      sWalkMove = dampVal(sWalkMove, moveTarget, isStepping ? 7.8 : (rising ? 9.5 : 5.8), k)
      const move = grounded ? sWalkMove : sWalkMove * 0.35

      if (grounded) {
        if (speed > 0.08) {
          const freq = isStepping ? 5.6 : (running ? 11.2 : 7.0)
          phase += k * freq * Math.max(0.32, moveTarget)
          lastMoveDir = 1
        } else if (sWalkMove > 0.02) {
          // Coast FORWARD only to the next planted foot position (Math.ceil, never Math.round)
          // so the lead leg finishes the step cleanly and NEVER rolls/snaps backward on stop!
          const targetPhase = Math.ceil(phase / Math.PI) * Math.PI
          const diff = targetPhase - phase
          phase += diff * (1 - Math.exp(-k * 9.0)) * lastMoveDir
        }
      }

      const sinP = Math.sin(phase)
      const cosP = Math.cos(phase)
      // Natural horizontal relaxed falling posture only when genuinely descending fast (-vy > 1.2 m/s),
      // distinct from short crisp jumps, upright standing, and suit deployment.
      const fallAmt = !grounded ? Math.min(1, Math.max(0, (-vy - 1.2) / 9.8)) : 0
      const fallEase = fallAmt * fallAmt * (3 - 2 * fallAmt)
      const swing = grounded ? sinP * move : Math.sin(time * (4.2 + fallEase * 2.2)) * (0.16 + fallEase * 0.10)
      const idle = Math.max(0, 1 - move)

      // Pelvis: double-frequency vertical gait bounce, subtle yaw & coronal tilt, idle weight shift.
      const shift = Math.sin(time * 0.72) * 0.015 * idle
      const airDip = !grounded ? Math.min(0.10, Math.max(-0.04, -vy * 0.008)) : 0
      const gaitDrop = grounded ? (1 - Math.abs(cosP)) * (isStepping ? 0.018 : running ? 0.048 : 0.028) * move : 0
      tHipsY = 0.94 - gaitDrop + (grounded ? breath * 0.003 * idle : airDip)
      tHipsXRot = !grounded ? (-1.12 * fallEase + Math.sin(time * 3.1) * 0.055 * fallEase - 0.14 * (1 - fallEase)) : 0
      tHipsYRot = -sinP * (isStepping ? 0.07 : running ? 0.115 : 0.085) * move
      tHipsZRot = sinP * (isStepping ? 0.026 : 0.036) * move + shift * 0.8 + clampBank(turnRate * 0.03) + (!grounded ? Math.cos(time * 2.6) * 0.07 * fallEase : 0)

      // Spine counter-rotation against pelvis + natural lean into acceleration/run/slope.
      const stepLean = (mode === 'stepOut' ? -0.055 : mode === 'stepIn' ? -0.045 : 0) * sWalkMove
      const baseLean = (running ? -0.15 : -0.045) * move + stepLean + slopePitch * 0.28
      tSpineX = baseLean + 0.018 * idle + breath * 0.012 * idle - fallEase * 0.18
      tSpineY = sinP * (running ? 0.16 : 0.105) * move + Math.sin(time * 0.52) * 0.022 * idle
      tSpineZ = -shift * 0.65 - sinP * 0.022 * move + clampBank(-turnRate * 0.035)

      // Head stabilization: keeps gaze level and counter-rotates subtly against torso twist.
      tHeadX = (running ? 0.09 : 0.03) * move - breath * 0.009 * idle - slopePitch * 0.15 + fallEase * 0.86
      tHeadY = -sinP * 0.065 * move + Math.sin(time * 0.44) * 0.028 * idle
      tHeadZ = sinP * 0.015 * move

      // Legs: alternating swing, soft micro-bent knee at stance (never rigid straight!),
      // crisp heel-to-toe ankle roll coupled directly to stride phase.
      const legAmp = (isStepping ? 0.46 : (running ? 0.86 : 0.56)) * (heavySurface ? 0.90 : 1.0)
      const kneeBase = -0.045 * idle - 0.06 * move
      tLLegX = grounded ? swing * legAmp : -0.12 * fallEase + swing * 0.45
      tRLegX = grounded ? -swing * legAmp : -0.06 * fallEase - swing * 0.45
      tLKneeX = grounded
        ? kneeBase - Math.max(0, -Math.sin(phase + 0.58)) * legAmp * (heavySurface ? 1.15 : 0.94) - Math.max(0, Math.cos(phase)) * 0.14 * move
        : -0.34 - 0.18 * fallEase
      tRKneeX = grounded
        ? kneeBase - Math.max(0, Math.sin(phase + 0.58)) * legAmp * (heavySurface ? 1.15 : 0.94) - Math.max(0, -Math.cos(phase)) * 0.14 * move
        : -0.26 - 0.12 * fallEase
      // Heel strike (+dorsiflex) -> flat -> toe push-off (-plantarflex).
      tLAnkX = grounded ? (Math.sin(phase - 0.42) * 0.24 + Math.max(0, -sinP) * 0.10) * move + 0.02 * idle : -0.24
      tRAnkX = grounded ? (-Math.sin(phase - 0.42) * 0.24 + Math.max(0, sinP) * 0.10) * move + 0.02 * idle : -0.18

      // Arms: opposite phase to legs, natural shoulder protraction/retraction,
      // smooth elbow lag & articulated wrist follow-through.
      const armAmp = isStepping ? 0.34 : (running ? 0.78 : 0.46)
      const surfaceFlare = heavySurface ? 0.07 : 0
      const airFlare = !grounded ? 0.28 + 0.34 * fallEase : 0
      const flare = 0.22 + (running ? 0.08 : 0.042) * move + breath * 0.012 * idle + surfaceFlare + airFlare
      tLArmX = 0.04 * idle - swing * armAmp + (!grounded ? -0.18 * fallEase + 0.12 * (1 - fallEase) : 0)
      tRArmX = 0.04 * idle + swing * armAmp + (!grounded ? -0.14 * fallEase + 0.10 * (1 - fallEase) : 0)
      tLArmY = -swing * 0.14 * move + (!grounded ? 0.16 * fallEase : 0)
      tRArmY = -swing * 0.14 * move - (!grounded ? 0.16 * fallEase : 0)
      tLArmZ = -flare
      tRArmZ = flare
      tLElbowX = 0.24 + Math.max(0, -swing) * armAmp * 0.72 + (running ? 0.50 : 0.12) * move + (!grounded ? 0.32 + 0.16 * fallEase : 0)
      tRElbowX = 0.24 + Math.max(0, swing) * armAmp * 0.72 + (running ? 0.50 : 0.12) * move + (!grounded ? 0.28 + 0.14 * fallEase : 0)
      tLWristX = Math.sin(phase - 0.35) * 0.14 * move + 0.05 * idle - 0.18 * fallEase
      tRWristX = -Math.sin(phase - 0.35) * 0.14 * move + 0.05 * idle - 0.18 * fallEase

      // Instinctive active-balance arm windmilling & asymmetrical torso recovery during STUMBLE!
      if (stumble > 0.02) {
        const w = Math.sin(time * 17.5)
        const c = Math.cos(time * 14.0)
        tHipsY -= 0.08 * stumble
        tSpineX += (-0.28 + c * 0.14) * stumble
        tSpineZ += w * 0.22 * stumble
        tHeadX += 0.18 * stumble
        tLArmZ -= (0.48 + w * 0.28) * stumble
        tRArmZ += (0.48 - w * 0.28) * stumble
        tLArmX += (0.55 + c * 0.35) * stumble
        tRArmX += (0.45 - c * 0.35) * stumble
        tLElbowX += 0.50 * stumble
        tRElbowX += 0.44 * stumble
        tLKneeX -= 0.24 * stumble
        tRKneeX -= 0.18 * stumble
      }
      if (landing > 0.01 && grounded) {
        // Natural landing knee absorb paired with automatic sole-contact lock below.
        const lAmt = Math.min(1, landing)
        tSpineX -= 0.18 * lAmt
        tLKneeX -= 0.42 * lAmt
        tRKneeX -= 0.38 * lAmt
        tLLegX += 0.20 * lAmt
        tRLegX += 0.18 * lAmt
        tLArmZ -= 0.16 * lAmt
        tRArmZ += 0.16 * lAmt
      }
    }

    sHipsY = dampVal(sHipsY, tHipsY, blend, k)
    sHipsXRot = dampVal(sHipsXRot, tHipsXRot, blend, k)
    sHipsYRot = dampVal(sHipsYRot, tHipsYRot, blend, k)
    sHipsZRot = dampVal(sHipsZRot, tHipsZRot, blend, k)
    sSpineX = dampVal(sSpineX, tSpineX, blend, k)
    sSpineY = dampVal(sSpineY, tSpineY, blend, k)
    sSpineZ = dampVal(sSpineZ, tSpineZ, blend, k)
    sHeadX = dampVal(sHeadX, tHeadX, blend, k)
    sHeadY = dampVal(sHeadY, tHeadY, blend, k)
    sHeadZ = dampVal(sHeadZ, tHeadZ, blend, k)
    sLArmX = dampVal(sLArmX, tLArmX, blend, k)
    sLArmY = dampVal(sLArmY, tLArmY, blend, k)
    sLArmZ = dampVal(sLArmZ, tLArmZ, blend, k)
    sLElbowX = dampVal(sLElbowX, tLElbowX, blend, k)
    sLWristX = dampVal(sLWristX, tLWristX, blend, k)
    sRArmX = dampVal(sRArmX, tRArmX, blend, k)
    sRArmY = dampVal(sRArmY, tRArmY, blend, k)
    sRArmZ = dampVal(sRArmZ, tRArmZ, blend, k)
    sRElbowX = dampVal(sRElbowX, tRElbowX, blend, k)
    sRWristX = dampVal(sRWristX, tRWristX, blend, k)
    sLLegX = dampVal(sLLegX, tLLegX, blend, k)
    sLKneeX = dampVal(sLKneeX, tLKneeX, blend, k)
    sLAnkX = dampVal(sLAnkX, tLAnkX, blend, k)
    sRLegX = dampVal(sRLegX, tRLegX, blend, k)
    sRKneeX = dampVal(sRKneeX, tRKneeX, blend, k)
    sRAnkX = dampVal(sRAnkX, tRAnkX, blend, k)

    hips.position.set(0, sHipsY, 0)
    hips.rotation.set(sHipsXRot, sHipsYRot, sHipsZRot)
    spine.rotation.set(sSpineX, sSpineY, sSpineZ)
    head.rotation.set(sHeadX, sHeadY, sHeadZ)

    const chestScale = 1 + breath * 0.011
    spine.scale.set(1 + (chestScale - 1) * 0.45, 1, chestScale)

    leftArm.shoulder.rotation.set(sLArmX, sLArmY, sLArmZ)
    rightArm.shoulder.rotation.set(sRArmX, sRArmY, sRArmZ)
    leftArm.elbow.rotation.set(sLElbowX, 0, 0.06)
    rightArm.elbow.rotation.set(sRElbowX, 0, -0.06)
    if (leftArm.wrist) leftArm.wrist.rotation.x = sLWristX
    if (rightArm.wrist) rightArm.wrist.rotation.x = sRWristX

    leftLeg.hip.rotation.set(sLLegX, 0.04, -0.025)
    rightLeg.hip.rotation.set(sRLegX, -0.04, 0.025)
    leftLeg.knee.rotation.x = sLKneeX
    rightLeg.knee.rotation.x = sRKneeX
    leftLeg.ankle.rotation.x = sLAnkX
    rightLeg.ankle.rotation.x = sRAnkX

    // Zero-GC exact two-foot boot-sole contact lock in root-local space.
    // Guarantees the lowest sole corner sits flush at y = 0 relative to pilotPos.y
    // across standing, idle, walking, running, turning, stepping, and landing.
    if (grounded && mode !== 'sit' && mode !== 'deployFly' && mode !== 'climbUp' && mode !== 'climbDown') {
      const minY = computeLowestSoleY()
      const corr = Math.max(-0.28, Math.min(0.28, -minY))
      hips.position.y += corr
    }
  }

  const _mHips = new T.Matrix4()
  const _mJoint = new T.Matrix4()
  const _mLeg = new T.Matrix4()
  const _solePt = new T.Vector3()
  const _soleCorners = [
    [-0.057, -0.070, 0.082],
    [0.057, -0.070, 0.082],
    [-0.057, -0.070, -0.182],
    [0.057, -0.070, -0.182],
  ]

  function computeLowestSoleY() {
    hips.updateMatrix()
    _mHips.copy(hips.matrix)
    let minY = Infinity
    for (const leg of [leftLeg, rightLeg]) {
      leg.hip.updateMatrix()
      leg.knee.updateMatrix()
      leg.ankle.updateMatrix()
      _mLeg.multiplyMatrices(_mHips, leg.hip.matrix)
      _mJoint.multiplyMatrices(_mLeg, leg.knee.matrix)
      _mLeg.multiplyMatrices(_mJoint, leg.ankle.matrix)
      for (let i = 0; i < 4; i++) {
        const c = _soleCorners[i]
        _solePt.set(c[0], c[1], c[2]).applyMatrix4(_mLeg)
        if (_solePt.y < minY) minY = _solePt.y
      }
    }
    return Number.isFinite(minY) ? minY : 0
  }

  function clampBank(v) {
    return v < -0.14 ? -0.14 : v > 0.14 ? 0.14 : v
  }

  return { root, hips, spine, head, leftArm, rightArm, leftLeg, rightLeg, setPalette, pose, applyPhysics }
}
