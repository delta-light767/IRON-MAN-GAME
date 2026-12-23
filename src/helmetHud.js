// Functional Iron-Man-inspired first-person helmet interior HUD driven strictly by real game data.
// Throttles DOM writes (~12 Hz) and caches element references for lightweight runtime performance.
import { SUIT_STATES } from './suitState.js'
import { computeHelmetAlerts, buildTargetSilhouettePath } from './helmetTargeting.js'

const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

function formatHeading(yawRad) {
  const deg = (((-yawRad * 180) / Math.PI) % 360 + 360) % 360
  const idx = Math.round(deg / 45) % 8
  return `${String(Math.round(deg)).padStart(3, '0')}° ${cardinals[idx]}`
}

function bearingLabel(from, to) {
  const dist = Math.round(Math.hypot(to.x - from.x, to.z - from.z))
  return `${dist} m`
}

export function createHelmetHud(actions = {}) {
  const prompt = document.getElementById('interactPrompt')
  const promptKey = prompt?.querySelector('kbd')
  const promptText = prompt?.querySelector('span')
  const helmet = document.getElementById('helmetHud')
  const elHeading = document.getElementById('hlmHeading')
  const elMode = document.getElementById('hlmMode')
  const elAlt = document.getElementById('hlmAlt')
  const elSpeed = document.getElementById('hlmSpeed')
  const elVSpeed = document.getElementById('hlmVSpeed')
  const elAsm = document.getElementById('hlmAsm')
  const elPower = document.getElementById('hlmPower')
  const elPowerBar = document.getElementById('hlmPowerBar')
  const elHp = document.getElementById('hlmHp')
  const elRepulsor = document.getElementById('hlmRepulsor')
  const elStab = document.getElementById('hlmStab')
  const elHelmetStat = document.getElementById('hlmHelmetStat')
  const elNav = document.getElementById('hlmNav')
  const elCoords = document.getElementById('hlmCoords')
  const elGround = document.getElementById('hlmGround')
  const elTerrain = document.getElementById('hlmTerrain')
  const elSuit = document.getElementById('hlmSuit')
  const elAlerts = document.getElementById('hlmAlerts')
  const elReticle = document.getElementById('hlmReticle')
  const elRetName = document.getElementById('hlmRetName')
  const elRetDist = document.getElementById('hlmRetDist')
  const elPitchLadder = document.getElementById('hlmPitchLadder')
  const elScanState = document.getElementById('hlmScanState')
  const elScanFill = document.getElementById('hlmScanFill')
  const elTgtName = document.getElementById('hlmTgtName')
  const elTgtClass = document.getElementById('hlmTgtClass')
  const elTgtDist = document.getElementById('hlmTgtDist')
  const elTgtDetail = document.getElementById('hlmTgtDetail')
  const elWirePath = document.getElementById('hlmWirePath')
  const elNavSection = document.getElementById('hlmNavSection')
  const elFlightSection = document.getElementById('hlmFlightSection')
  const btnLock = document.getElementById('hlmBtnLock')
  const btnScan = document.getElementById('hlmBtnScan')
  const btnNav = document.getElementById('hlmBtnNav')
  const btnFlt = document.getElementById('hlmBtnFlt')
  const btnHud = document.getElementById('hlmBtnHud')
  const btnCam = document.getElementById('hlmBtnCam')
  const badge = document.getElementById('modeBadge')

  let hudVisible = true
  let showNav = true
  let showFlight = true
  let scanActive = false
  let scanProgress = 0
  let scannedId = null
  let lockedTarget = null
  let lastTargetId = null
  let lastAlertsKey = ''
  let lastWireId = null
  let lastTelemetryTime = -1
  let helmetEnteredAt = -1
  let wasHelmetShown = false
  let latestDetected = null

  function setText(el, val) {
    if (el && el.textContent !== val) el.textContent = val
  }

  function toggleLock() {
    if (lockedTarget) {
      lockedTarget = null
    } else if (latestDetected) {
      lockedTarget = latestDetected
    }
    btnLock?.classList.toggle('on', !!lockedTarget)
    return lockedTarget
  }

  function toggleScan() {
    scanActive = !scanActive
    if (!scanActive) {
      scanProgress = 0
      scannedId = null
    }
    btnScan?.classList.toggle('on', scanActive)
    return scanActive
  }

  function toggleHudVisible() {
    hudVisible = !hudVisible
    helmet?.classList.toggle('hlm-min', !hudVisible)
    btnHud?.classList.toggle('on', !hudVisible)
    return hudVisible
  }

  function toggleNavPanel() {
    showNav = !showNav
    if (elNavSection) elNavSection.hidden = !showNav
    btnNav?.classList.toggle('on', showNav)
  }

  function toggleFlightPanel() {
    showFlight = !showFlight
    if (elFlightSection) elFlightSection.hidden = !showFlight
    btnFlt?.classList.toggle('on', showFlight)
  }

  btnLock?.addEventListener('click', e => { e.stopPropagation(); toggleLock() })
  btnScan?.addEventListener('click', e => { e.stopPropagation(); toggleScan() })
  btnNav?.addEventListener('click', e => { e.stopPropagation(); toggleNavPanel() })
  btnFlt?.addEventListener('click', e => { e.stopPropagation(); toggleFlightPanel() })
  btnHud?.addEventListener('click', e => { e.stopPropagation(); toggleHudVisible() })
  btnCam?.addEventListener('click', e => { e.stopPropagation(); actions.onToggleCam?.() })

  function update({
    dt = 0.016,
    time = 0,
    active,
    suitState,
    helmetView,
    suitName,
    pos,
    speedMs = 0,
    verticalSpeed = 0,
    altM = 0,
    groundDistM = 0,
    yaw = 0,
    pitch = 0,
    bank = 0,
    power = 1,
    powerLockedOut = false,
    hp = 100,
    boost = 0,
    assemblyState = 'SEALED',
    terrainName = 'CONCRETE',
    forwardClearance = Infinity,
    landingDetected = false,
    detectedTarget = null,
    promptLabel = '',
    suitAnchor,
    novaSpawn,
  }) {
    const showHelmet = !!active && !!helmetView &&
      (suitState === SUIT_STATES.FLYING || suitState === SUIT_STATES.GROUNDED)
    document.body.classList.toggle('helmet-view', showHelmet)
    document.body.classList.toggle('hlm-grounded', showHelmet && suitState === SUIT_STATES.GROUNDED)
    document.body.classList.toggle('unsuited', !!active && suitState === SUIT_STATES.UNSUITED)
    document.body.classList.toggle('driving', !!active && suitState === SUIT_STATES.DRIVING)
    if (helmet) helmet.hidden = !showHelmet

    if (showHelmet && !wasHelmetShown) {
      helmetEnteredAt = time
      lastTelemetryTime = -1
    }
    wasHelmetShown = showHelmet

    if (badge) {
      if (!active) badge.textContent = ''
      else if (suitState === SUIT_STATES.UNSUITED) badge.textContent = 'ON FOOT'
      else if (suitState === SUIT_STATES.DRIVING) badge.textContent = 'VEHICLE'
      else if (suitState === SUIT_STATES.EXITING) badge.textContent = 'EXITING'
      else if (suitState === SUIT_STATES.ENTERING) badge.textContent = 'SUIT UP'
      else if (suitState === SUIT_STATES.AIRBORNE_DEPLOYMENT) badge.textContent = 'DEPLOYING'
      else if (helmetView) badge.textContent = 'HELMET'
      else badge.textContent = ''
      badge.hidden = !badge.textContent
    }

    if (prompt) {
      if (active && promptLabel) {
        prompt.hidden = false
        setText(promptKey, 'E')
        setText(promptText, promptLabel)
      } else {
        prompt.hidden = true
      }
    }

    if (!showHelmet || !pos) return

    latestDetected = detectedTarget
    if (lockedTarget && detectedTarget && lockedTarget.id === detectedTarget.id) {
      lockedTarget = detectedTarget
    }

    const activeTarget = lockedTarget || detectedTarget

    // Live horizon pitch ladder & reticle visual state run smoothly every frame.
    if (elPitchLadder) {
      const pitchPx = Math.max(-70, Math.min(70, pitch * 115))
      const rollDeg = Math.max(-28, Math.min(28, -bank * 38))
      elPitchLadder.style.transform = `translate(-50%, calc(-50% + ${pitchPx.toFixed(1)}px)) rotate(${rollDeg.toFixed(1)}deg)`
    }
    elReticle?.classList.toggle('locked', !!lockedTarget)
    elReticle?.classList.toggle('scanning', scanActive && !!activeTarget && scannedId !== activeTarget.id)

    // Advance live scanning progress when enabled & aimed at an object.
    if (scanActive && activeTarget) {
      if (lastTargetId !== activeTarget.id) {
        lastTargetId = activeTarget.id
        scanProgress = 0
        scannedId = null
      }
      if (scanProgress < 1) {
        scanProgress = Math.min(1, scanProgress + Math.max(0.001, dt) * 0.95)
        if (scanProgress >= 1) scannedId = activeTarget.id
      }
    } else if (!scanActive) {
      scanProgress = 0
    } else {
      scanProgress = Math.max(0, scanProgress - dt * 1.4)
      lastTargetId = null
    }

    // Throttle telemetry text updates to ~12 Hz to keep frame times crisp.
    if (lastTelemetryTime >= 0 && time - lastTelemetryTime < 0.08) return
    lastTelemetryTime = time

    const isFlying = suitState === SUIT_STATES.FLYING
    setText(elSuit, suitName || 'mRNA')
    const statusText = isFlying
      ? (landingDetected ? 'LANDING' : boost > 0.36 ? 'BOOST' : speedMs > 3 ? 'FLYING' : 'HOVER')
      : (landingDetected ? 'LANDING' : 'GROUNDED')
    setText(elMode, statusText)
    setText(elHeading, formatHeading(yaw))
    setText(elAlt, `${Math.round(Math.max(0, altM))} m`)
    setText(elSpeed, `${Math.round(speedMs * 3.6)} km/h`)
    setText(elVSpeed, `${verticalSpeed >= 0 ? '+' : ''}${verticalSpeed.toFixed(1)} m/s`)
    setText(elAsm, assemblyState)
    setText(elPower, `${Math.round(Math.max(0, Math.min(1, power)) * 100)}%`)
    if (elPowerBar) elPowerBar.style.transform = `scaleX(${Math.max(0, Math.min(1, power)).toFixed(3)})`
    setText(elHp, `${Math.round(Math.max(0, hp))}%`)
    setText(elRepulsor, powerLockedOut ? 'LOCKOUT' : isFlying ? (boost > 0.36 ? 'BOOST' : 'ACTIVE') : 'STANDBY')
    setText(elStab, powerLockedOut ? 'OFFLINE' : isFlying ? 'ACTIVE' : 'GROUNDED')
    setText(elHelmetStat, 'ACTIVE')
    elHelmetStat?.classList.toggle('warn', powerLockedOut)
    elHelmetStat?.classList.toggle('on', !powerLockedOut)

    setText(elCoords, `${Math.round(pos.x)} / ${Math.round(pos.z)}`)
    setText(elGround, `${Math.round(Math.max(0, groundDistM))} m`)
    setText(elTerrain, terrainName)

    if (elNav) {
      if (lockedTarget?.point) {
        setText(elNav, `TGT ${bearingLabel(pos, lockedTarget.point)}`)
      } else if (suitAnchor?.exists && !suitAnchor.occupied) {
        setText(elNav, `SUIT ${bearingLabel(pos, suitAnchor)}`)
      } else if (pos.x < 900 && novaSpawn) {
        setText(elNav, `NOVA COAST ${bearingLabel(pos, novaSpawn)} E`)
      } else {
        setText(elNav, 'NOVA COAST')
      }
    }

    // Target & Scan readout + real bounding wireframe silhouette.
    if (activeTarget) {
      const distStr = `${Math.round(activeTarget.distance)} m`
      setText(elRetName, activeTarget.name)
      setText(elRetDist, distStr)
      setText(elTgtName, activeTarget.name)
      setText(elTgtClass, activeTarget.classification)
      setText(elTgtDist, distStr)
      setText(elTgtDetail, scanActive && scannedId === activeTarget.id
        ? (activeTarget.detail || 'VERIFIED')
        : (activeTarget.recognized ? (scanActive ? 'SCANNING...' : activeTarget.detail) : 'UNREGISTERED'))
      if (elWirePath && lastWireId !== activeTarget.id) {
        elWirePath.setAttribute('d', buildTargetSilhouettePath(activeTarget))
        lastWireId = activeTarget.id
      }
    } else {
      setText(elRetName, '')
      setText(elRetDist, '')
      setText(elTgtName, 'NO TARGET')
      setText(elTgtClass, 'POINT TO ACQUIRE')
      setText(elTgtDist, '--')
      setText(elTgtDetail, '--')
      if (elWirePath && lastWireId !== '__none__') {
        elWirePath.setAttribute('d', buildTargetSilhouettePath(null))
        lastWireId = '__none__'
      }
    }

    if (elScanFill) elScanFill.style.width = `${Math.round(scanProgress * 100)}%`
    if (elScanState) {
      const st = !scanActive ? (lockedTarget ? 'LOCKED' : 'IDLE')
        : !activeTarget ? 'SWEEP'
        : scannedId === activeTarget.id ? 'COMPLETE'
        : 'SCANNING'
      setText(elScanState, st)
      elScanState.classList.toggle('on', st === 'COMPLETE' || st === 'LOCKED')
      elScanState.classList.toggle('warn', st === 'SCANNING')
    }

    // Contextual alerts driven strictly by real measurable conditions.
    const alerts = computeHelmetAlerts({
      flying: isFlying,
      landed: !isFlying,
      altM,
      verticalSpeed,
      speedMs,
      forwardClearance,
      powerLockedOut,
      lockedTarget,
      detectedTarget,
      helmetJustEnabled: time - helmetEnteredAt < 2.2,
      landingDetected,
    })
    const key = alerts.map(a => `${a.level}:${a.text}`).join('|')
    if (elAlerts && key !== lastAlertsKey) {
      lastAlertsKey = key
      elAlerts.replaceChildren(...alerts.map(a => {
        const div = document.createElement('div')
        div.className = `hlm-alert ${a.level}`
        div.textContent = a.text
        return div
      }))
    }
  }

  return { update, toggleLock, toggleScan, toggleHudVisible, toggleNavPanel, toggleFlightPanel }
}
