// Helmet camera HUD + contextual interaction prompt driven strictly by live runtime values.
import { SUIT_STATES } from './suitState.js'

const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

function formatHeading(yawRad) {
  // AEGIS forward is -Z at yaw=0 (North). Increasing yaw turns left (West).
  const deg = (((-yawRad * 180) / Math.PI) % 360 + 360) % 360
  const idx = Math.round(deg / 45) % 8
  return `${String(Math.round(deg)).padStart(3, '0')}° ${cardinals[idx]}`
}

function bearingLabel(from, to) {
  const dist = Math.round(Math.hypot(to.x - from.x, to.z - from.z))
  return `${dist} m`
}

export function createHelmetHud() {
  const prompt = document.getElementById('interactPrompt')
  const promptKey = prompt?.querySelector('kbd')
  const promptText = prompt?.querySelector('span')
  const helmet = document.getElementById('helmetHud')
  const elHeading = document.getElementById('hlmHeading')
  const elMode = document.getElementById('hlmMode')
  const elAlt = document.getElementById('hlmAlt')
  const elSpeed = document.getElementById('hlmSpeed')
  const elPower = document.getElementById('hlmPower')
  const elHp = document.getElementById('hlmHp')
  const elNav = document.getElementById('hlmNav')
  const elSuit = document.getElementById('hlmSuit')
  const badge = document.getElementById('modeBadge')

  function setText(el, val) {
    if (el && el.textContent !== val) el.textContent = val
  }

  function update({
    active,
    suitState,
    helmetView,
    suitName,
    pos,
    speedMs = 0,
    altM = 0,
    yaw = 0,
    power = 1,
    hp = 100,
    boost = 0,
    promptLabel = '',
    suitAnchor,
    novaSpawn,
  }) {
    const showHelmet = !!active && !!helmetView &&
      (suitState === SUIT_STATES.FLYING || suitState === SUIT_STATES.GROUNDED)
    document.body.classList.toggle('helmet-view', showHelmet)
    document.body.classList.toggle('unsuited', !!active && suitState === SUIT_STATES.UNSUITED)
    document.body.classList.toggle('driving', !!active && suitState === SUIT_STATES.DRIVING)
    if (helmet) helmet.hidden = !showHelmet

    if (badge) {
      if (!active) badge.textContent = ''
      else if (suitState === SUIT_STATES.UNSUITED) badge.textContent = 'ON FOOT'
      else if (suitState === SUIT_STATES.DRIVING) badge.textContent = 'VEHICLE'
      else if (suitState === SUIT_STATES.EXITING) badge.textContent = 'EXITING'
      else if (suitState === SUIT_STATES.ENTERING) badge.textContent = 'SUIT UP'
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

    setText(elSuit, suitName || 'AEGIS')
    const statusText = suitState === SUIT_STATES.FLYING
      ? (boost > 0.36 ? 'BOOST' : 'AIRBORNE')
      : 'GROUNDED'
    setText(elMode, statusText)
    setText(elHeading, formatHeading(yaw))
    setText(elAlt, `${Math.round(Math.max(0, altM))} m`)
    setText(elSpeed, `${Math.round(speedMs * 3.6)} km/h`)
    setText(elPower, `${Math.round(Math.max(0, Math.min(1, power)) * 100)}%`)
    setText(elHp, `${Math.round(Math.max(0, hp))}%`)

    if (elNav) {
      if (suitAnchor?.exists && !suitAnchor.occupied) {
        setText(elNav, `SUIT ${bearingLabel(pos, suitAnchor)}`)
      } else if (pos.x < 900 && novaSpawn) {
        setText(elNav, `NOVA COAST ${bearingLabel(pos, novaSpawn)} E`)
      } else {
        setText(elNav, 'NOVA COAST')
      }
    }
  }

  return { update }
}
