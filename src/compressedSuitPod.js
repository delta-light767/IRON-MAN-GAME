// High-detail Mark VII compact flying armor pod matching the uploaded reference photo:
// rounded crimson chest carapace with glowing circular cyan-white arc reactor, champagne-gold
// inner plates, swept red aero shoulder wing-cowls, brushed-silver side thruster ducts,
// exposed chrome hydraulic linkage struts, folded crimson/gold leg pods at the tail, and
// twin warm golden-white thruster plumes.
import * as T from 'three'

export function createCompressedSuitPod(scene) {
  const root = new T.Group()
  root.name = 'Compressed Suit Pod'
  root.visible = false
  scene.add(root)

  // Match the deep metallic crimson, champagne gold, brushed silver & warm exhaust from reference
  const crimsonMat = new T.MeshStandardMaterial({ color: 0x8f1a19, roughness: 0.24, metalness: 0.86 })
  const darkRedMat = new T.MeshStandardMaterial({ color: 0x5c1111, roughness: 0.34, metalness: 0.80 })
  const goldMat = new T.MeshStandardMaterial({ color: 0xd0b87c, roughness: 0.28, metalness: 0.84 })
  const silverMat = new T.MeshStandardMaterial({ color: 0xbec5cc, roughness: 0.26, metalness: 0.90 })
  const chromeMat = new T.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.14, metalness: 0.98 })
  const gunmetalMat = new T.MeshStandardMaterial({ color: 0x22262e, roughness: 0.48, metalness: 0.72 })
  const arcHaloMat = new T.MeshBasicMaterial({ color: 0x62dcff })
  const arcCoreMat = new T.MeshBasicMaterial({ color: 0xecfbff })
  const flameOuterMat = new T.MeshBasicMaterial({ color: 0xff8c2b, transparent: true, opacity: 0.58, depthWrite: false, blending: T.AdditiveBlending })
  const flameMidMat = new T.MeshBasicMaterial({ color: 0xffd175, transparent: true, opacity: 0.82, depthWrite: false, blending: T.AdditiveBlending })
  const flameCoreMat = new T.MeshBasicMaterial({ color: 0xfff8e8, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending })

  // Whole sculpted body tilted slightly so nose leads downward/forward just like the photo
  const body = new T.Group()
  root.add(body)

  // ---- 1. ROUNDED CRIMSON CHEST CARAPACE (front/lower nose dome) ----
  const chestGroup = new T.Group()
  chestGroup.position.set(0, -0.32, -0.02)
  body.add(chestGroup)

  const chestDomeGeo = new T.SphereGeometry(0.42, 22, 16)
  chestDomeGeo.scale(1.06, 0.88, 0.78)
  const chestDome = new T.Mesh(chestDomeGeo, crimsonMat)
  chestDome.castShadow = true
  chestGroup.add(chestDome)

  // Layered chamfered lower chest shell plates (left & right curving downward)
  for (const s of [-1, 1]) {
    const cheek = new T.Mesh(new T.BoxGeometry(0.24, 0.32, 0.22), crimsonMat)
    cheek.position.set(s * 0.27, -0.11, -0.14)
    cheek.rotation.set(0.22, -s * 0.36, -s * 0.28)
    chestGroup.add(cheek)

    const goldInlay = new T.Mesh(new T.BoxGeometry(0.12, 0.19, 0.08), goldMat)
    goldInlay.position.set(s * 0.24, -0.15, -0.24)
    goldInlay.rotation.set(0.32, -s * 0.42, -s * 0.38)
    chestGroup.add(goldInlay)

    const darkSeam = new T.Mesh(new T.BoxGeometry(0.18, 0.05, 0.12), gunmetalMat)
    darkSeam.position.set(s * 0.17, 0.12, -0.27)
    darkSeam.rotation.set(-0.2, -s * 0.25, -s * 0.32)
    chestGroup.add(darkSeam)

    // Side dark recessed chin/chest flank ribs
    const flank = new T.Mesh(new T.BoxGeometry(0.10, 0.30, 0.34), darkRedMat)
    flank.position.set(s * 0.38, -0.02, 0.05)
    flank.rotation.z = s * 0.18
    chestGroup.add(flank)
  }

  // ---- 2. LARGE GLOWING CIRCULAR ARC REACTOR CORE ----
  const arcGroup = new T.Group()
  arcGroup.position.set(0, 0.02, -0.325)
  chestGroup.add(arcGroup)

  const bezel = new T.Mesh(new T.TorusGeometry(0.132, 0.026, 12, 24), silverMat)
  const bezelDark = new T.Mesh(new T.CylinderGeometry(0.128, 0.128, 0.04, 24), gunmetalMat)
  bezelDark.rotation.x = Math.PI * 0.5
  const arcRing = new T.Mesh(new T.TorusGeometry(0.102, 0.018, 10, 24), arcHaloMat)
  arcRing.position.z = -0.012
  const arcCore = new T.Mesh(new T.CircleGeometry(0.095, 24), arcCoreMat)
  arcCore.rotation.y = Math.PI
  arcCore.position.z = -0.022
  const arcLight = new T.PointLight(0x7be8ff, 1.4, 3.6, 1.8)
  arcLight.position.z = -0.14
  arcGroup.add(bezel, bezelDark, arcRing, arcCore, arcLight)

  // ---- 3. INNER MECHANICAL SPINE, GOLD PLATES & CHROME HYDRAULIC LINKAGES ----
  const torsoSpine = new T.Mesh(new T.BoxGeometry(0.56, 0.52, 0.42), gunmetalMat)
  torsoSpine.position.set(0, 0.04, 0.04)
  torsoSpine.castShadow = true
  body.add(torsoSpine)

  // Center stacked gold & dark-red segmented rib plates (visible between the chrome pistons!)
  const ribPlate1 = new T.Mesh(new T.BoxGeometry(0.22, 0.16, 0.12), goldMat)
  ribPlate1.position.set(0, 0.12, -0.19)
  ribPlate1.rotation.x = -0.16
  const ribPlate2 = new T.Mesh(new T.BoxGeometry(0.26, 0.22, 0.16), crimsonMat)
  ribPlate2.position.set(0, -0.05, -0.18)
  const ribSlotL = new T.Mesh(new T.BoxGeometry(0.025, 0.14, 0.14), gunmetalMat)
  ribSlotL.position.set(-0.05, 0.12, -0.20)
  const ribSlotR = ribSlotL.clone()
  ribSlotR.position.x = 0.05
  body.add(ribPlate1, ribPlate2, ribSlotL, ribSlotR)

  // Exposed chrome hydraulic pistons & articulated hinge knuckles on both inner valleys
  const pistons = []
  for (const s of [-1, 1]) {
    const pGroup = new T.Group()
    pGroup.position.set(s * 0.23, 0.03, -0.20)
    const barrel = new T.Mesh(new T.CylinderGeometry(0.028, 0.032, 0.28, 10), silverMat)
    barrel.rotation.z = s * 0.22
    barrel.rotation.x = -0.24
    const rod = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 0.38, 10), chromeMat)
    rod.position.set(s * 0.02, -0.08, -0.02)
    rod.rotation.z = s * 0.22
    rod.rotation.x = -0.24
    const knuckleTop = new T.Mesh(new T.CylinderGeometry(0.042, 0.042, 0.05, 10), chromeMat)
    knuckleTop.rotation.z = Math.PI * 0.5
    knuckleTop.position.set(s * 0.02, 0.14, -0.01)
    const knuckleBot = knuckleTop.clone()
    knuckleBot.position.set(s * 0.04, -0.16, -0.04)
    // Secondary diagonal chrome link bar
    const link = new T.Mesh(new T.BoxGeometry(0.032, 0.24, 0.038), chromeMat)
    link.position.set(-s * 0.04, 0.02, -0.04)
    link.rotation.z = -s * 0.35
    pGroup.add(barrel, rod, knuckleTop, knuckleBot, link)
    body.add(pGroup)
    pistons.push(pGroup)
  }

  // ---- 4. SWEPT CRIMSON AERO WING-COWLS & BRUSHED-SILVER SIDE THRUSTER PODS ----
  const wings = []
  for (const s of [-1, 1]) {
    const wPivot = new T.Group()
    wPivot.position.set(s * 0.34, 0.08, 0.02)
    body.add(wPivot)

    // Swept aerodynamic red shoulder fin curving outward & up
    const finGeo = new T.ConeGeometry(0.16, 0.56, 6)
    finGeo.scale(0.55, 1.0, 1.45)
    const fin = new T.Mesh(finGeo, crimsonMat)
    fin.position.set(s * 0.18, 0.16, 0.06)
    fin.rotation.z = -s * 0.36
    fin.rotation.x = -0.18
    fin.castShadow = true
    wPivot.add(fin)

    // Curved armor shoulder fairing wrapping over the silver duct
    const fairing = new T.Mesh(new T.BoxGeometry(0.24, 0.44, 0.36), crimsonMat)
    fairing.position.set(s * 0.10, 0.06, 0.04)
    fairing.rotation.z = -s * 0.26
    fairing.castShadow = true
    wPivot.add(fairing)

    // Brushed-silver angled side thruster housing / rocket pod (iconic feature in photo!)
    const podGroup = new T.Group()
    podGroup.position.set(s * 0.20, -0.06, -0.06)
    podGroup.rotation.set(0.26, -s * 0.22, -s * 0.38)
    const duct = new T.Mesh(new T.BoxGeometry(0.19, 0.25, 0.26), silverMat)
    duct.castShadow = true
    const ductBevel = new T.Mesh(new T.BoxGeometry(0.21, 0.08, 0.28), silverMat)
    ductBevel.position.set(0, -0.09, -0.01)
    const ductCavity = new T.Mesh(new T.BoxGeometry(0.13, 0.16, 0.08), gunmetalMat)
    ductCavity.position.set(0, -0.05, -0.11)
    const redLip = new T.Mesh(new T.BoxGeometry(0.05, 0.26, 0.28), crimsonMat)
    redLip.position.set(s * 0.10, 0.02, 0.01)
    podGroup.add(duct, ductBevel, ductCavity, redLip)
    wPivot.add(podGroup)

    // Metallic gold trim strip on inner shoulder seam
    const trimGold = new T.Mesh(new T.BoxGeometry(0.09, 0.28, 0.12), goldMat)
    trimGold.position.set(s * 0.02, 0.18, -0.14)
    trimGold.rotation.z = -s * 0.24
    wPivot.add(trimGold)

    wings.push({ pivot: wPivot, side: s })
  }

  // ---- 5. FOLDED CRIMSON & GOLD LEG / BOOT THRUSTER PODS (upper tail of pod) ----
  const legs = []
  const flames = []
  const flameOuterGeo = new T.ConeGeometry(0.18, 1.35, 12)
  const flameMidGeo = new T.ConeGeometry(0.12, 0.98, 12)
  const flameCoreGeo = new T.ConeGeometry(0.068, 0.62, 10)

  for (const s of [-1, 1]) {
    const legPivot = new T.Group()
    legPivot.position.set(s * 0.18, 0.30, 0.02)
    body.add(legPivot)

    // Folded armored thigh block (crimson with chamfered gold inner plate)
    const thigh = new T.Mesh(new T.BoxGeometry(0.28, 0.44, 0.36), crimsonMat)
    thigh.position.set(s * 0.03, 0.22, 0.02)
    thigh.rotation.z = s * 0.10
    thigh.castShadow = true
    const thighGold = new T.Mesh(new T.BoxGeometry(0.13, 0.22, 0.08), goldMat)
    thighGold.position.set(-s * 0.03, 0.20, -0.15)
    thighGold.rotation.z = s * 0.14
    // Rounded crimson boot-cap cone tapering upward into exhaust
    const bootCapGeo = new T.SphereGeometry(0.15, 14, 12)
    bootCapGeo.scale(0.95, 1.35, 1.05)
    const bootCap = new T.Mesh(bootCapGeo, crimsonMat)
    bootCap.position.set(s * 0.01, 0.44, 0.01)
    bootCap.castShadow = true
    // Gold ankle ring collar
    const collar = new T.Mesh(new T.CylinderGeometry(0.105, 0.125, 0.07, 14), goldMat)
    collar.position.set(s * 0.01, 0.56, 0.01)
    // Thruster nozzle bell
    const noz = new T.Mesh(new T.CylinderGeometry(0.075, 0.10, 0.09, 12), gunmetalMat)
    noz.position.set(s * 0.01, 0.61, 0.01)
    // Outer sleek red leg-wing blade
    const legFin = new T.Mesh(new T.BoxGeometry(0.05, 0.46, 0.22), darkRedMat)
    legFin.position.set(s * 0.19, 0.26, 0.06)
    legFin.rotation.z = s * 0.12
    legPivot.add(thigh, thighGold, bootCap, collar, noz, legFin)

    // Layered warm golden-orange & white-hot exhaust plumes streaming UP/BACK from the boots!
    const plumeGroup = new T.Group()
    plumeGroup.position.set(s * 0.01, 0.64, 0.01)
    const fOuter = new T.Mesh(flameOuterGeo, flameOuterMat)
    fOuter.position.y = 0.66
    const fMid = new T.Mesh(flameMidGeo, flameMidMat)
    fMid.position.y = 0.48
    const fCore = new T.Mesh(flameCoreGeo, flameCoreMat)
    fCore.position.y = 0.30
    plumeGroup.add(fOuter, fMid, fCore)
    legPivot.add(plumeGroup)

    legs.push({ pivot: legPivot, side: s })
    flames.push(plumeGroup)
  }

  // Secondary dorsal/rear folded backplate armor
  const backShellGeo = new T.SphereGeometry(0.40, 16, 12)
  backShellGeo.scale(1.05, 1.15, 0.55)
  const backShell = new T.Mesh(backShellGeo, darkRedMat)
  backShell.position.set(0, 0.12, 0.22)
  body.add(backShell)

  function setPalette(finish, accent = 0x62dcff) {
    // Respect classic Mark VII look for default red/gold suit while dynamically adapting
    // to any alternate suit finish selected by the player.
    if (Array.isArray(finish)) {
      if (finish[2] != null) crimsonMat.color.setHex(finish[2])
      if (finish[2] != null) darkRedMat.color.setHex(finish[2]).multiplyScalar(0.62)
      if (finish[9] != null) goldMat.color.setHex(finish[9])
      if (finish[1] != null) gunmetalMat.color.setHex(finish[1])
      if (finish[7] != null) {
        arcHaloMat.color.setHex(finish[7])
        arcLight.color.setHex(finish[7])
      }
      return
    }
    if (finish) {
      if (finish.primary != null) {
        crimsonMat.color.setHex(finish.primary)
        darkRedMat.color.setHex(finish.primary).multiplyScalar(0.62)
      }
      if (finish.secondary != null) goldMat.color.setHex(finish.secondary)
      if (finish.frame != null) gunmetalMat.color.setHex(finish.frame)
    }
    if (accent != null) {
      arcHaloMat.color.setHex(accent)
      arcLight.color.setHex(accent)
    }
  }

  let flickerT = 0
  function update({ visible = false, x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, unfold = 0, thrust = 0, scale = 1 }) {
    root.visible = !!visible
    if (!visible) return
    flickerT += 0.16
    root.position.set(x, y, z)
    root.rotation.set(pitch, yaw, roll, 'YXZ')
    root.scale.setScalar(scale)

    const u = Math.max(0, Math.min(1, unfold))
    const e = u * u * (3 - 2 * u)

    // Smooth mechanical Mark VII unfolding: chest lowers/opens, shoulder fins & ducts flare wide,
    // hydraulic pistons telescope out, and folded boots swing apart & down.
    chestGroup.position.y = -0.32 - e * 0.16
    chestGroup.position.z = -0.02 - e * 0.14
    arcLight.intensity = 1.15 + Math.sin(flickerT * 1.6) * 0.18 + thrust * 0.45

    for (let i = 0; i < wings.length; i++) {
      const w = wings[i]
      w.pivot.rotation.z = -w.side * e * 0.92
      w.pivot.position.x = w.side * (0.34 + e * 0.24)
      w.pivot.rotation.y = w.side * e * 0.28
    }
    for (let i = 0; i < pistons.length; i++) {
      pistons[i].scale.y = 1 + e * 0.48
    }
    for (let i = 0; i < legs.length; i++) {
      const l = legs[i]
      l.pivot.rotation.z = -l.side * e * 0.42
      l.pivot.rotation.x = -e * 0.65
      l.pivot.position.x = l.side * (0.18 + e * 0.18)
      l.pivot.position.y = 0.30 + e * 0.12
    }

    const showJet = thrust > 0.04
    const pulse = 0.88 + Math.sin(flickerT * 3.7) * 0.14
    flameOuterMat.opacity = Math.min(0.72, thrust * 0.68 * pulse)
    flameMidMat.opacity = Math.min(0.92, thrust * 0.86 * pulse)
    flameCoreMat.opacity = Math.min(1.0, thrust * 0.98)
    for (let i = 0; i < flames.length; i++) {
      const fl = flames[i]
      fl.visible = showJet
      if (showJet) {
        fl.scale.set(0.76 + thrust * 0.34, (0.45 + thrust * 1.35) * pulse, 0.76 + thrust * 0.34)
      }
    }
  }

  function hide() {
    root.visible = false
  }

  return { root, setPalette, update, hide }
}
