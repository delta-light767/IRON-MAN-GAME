// Pure unified interaction targeting system for Phase 2.6.
// Ranks ALL nearby interactables (suit shell, building doors, interior doors, furniture,
// light switches, vehicle doors, vehicle climb edges, NPCs) by look alignment & distance
// so the player gets ONE clean contextual prompt with zero overlapping conflicts.
// Dependency-free so both browser runtime and Node unit tests import the exact same logic.

export function pickBestInteraction(candidates, origin, lookDir, { maxDist = 3.6 } = {}) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null
  const len = Math.hypot(lookDir?.x || 0, lookDir?.z || 0) || 1
  const lx = (lookDir?.x || 0) / len
  const lz = (lookDir?.z || -1) / len

  let best = null
  let bestScore = -Infinity

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i]
    if (!c || !c.pos) continue
    const range = c.maxDist ?? maxDist
    const dx = c.pos.x - origin.x
    const dy = (c.pos.y ?? origin.y ?? 0) - (origin.y ?? 0)
    const dz = c.pos.z - origin.z
    const distXZ = Math.hypot(dx, dz)
    if (distXZ > range || Math.abs(dy) > (c.maxDy ?? 2.3)) continue

    // Dot alignment between player look vector and candidate direction (1.0 = dead center).
    const align = distXZ > 0.08 ? (dx * lx + dz * lz) / distXZ : 1.0
    if (c.requireFacing && align < 0.25) continue

    // Prioritize higher priority items slightly, then look alignment, then closeness.
    const distScore = 1 - distXZ / Math.max(0.1, range)
    const score = (c.priority ?? 0) * 0.25 + align * 0.85 + distScore * 1.15
    if (score > bestScore) {
      bestScore = score
      best = { ...c, distance: distXZ, align, score }
    }
  }
  return best
}

// Gather all valid contextual interactions around the unsuited player.
export function gatherUnsuitedInteractions({
  pilotPos,
  suitAnchor,
  suitCanEnter,
  enterableBuildings,
  vehicles,
  npcs,
  activeSeat,
}) {
  if (activeSeat) {
    return [{
      kind: 'standUp',
      label: `STAND UP FROM ${activeSeat.label}`,
      key: 'E',
      pos: activeSeat.worldPos,
      maxDist: 10,
      priority: 10,
      target: activeSeat,
    }]
  }

  const out = []

  // 1. Parked unoccupied suit shell
  if (suitCanEnter && suitAnchor?.exists && !suitAnchor.occupied) {
    out.push({
      kind: 'enterSuit',
      label: 'ENTER SUIT',
      key: 'E',
      pos: { x: suitAnchor.x, y: suitAnchor.y + 1.0, z: suitAnchor.z },
      maxDist: 3.4,
      priority: 1.85,
      target: suitAnchor,
    })
  }

  // 2. Enterable building doors, light switches & interactive furniture
  if (Array.isArray(enterableBuildings)) {
    for (let i = 0; i < enterableBuildings.length; i++) {
      const b = enterableBuildings[i]
      if (Math.hypot(pilotPos.x - b.x, pilotPos.z - b.z) > Math.max(b.hw, b.hd) + 6) continue

      // Exterior & interior hinged doors
      for (let j = 0; j < b.doors.length; j++) {
        const d = b.doors[j]
        out.push({
          kind: 'door',
          label: `${d.open ? 'CLOSE' : 'OPEN'} ${d.isExterior ? 'DOOR · ' + d.label : d.label}`,
          key: 'E',
          pos: d.worldPos,
          maxDist: 3.2,
          maxDy: 1.9,
          priority: d.isExterior ? 2.4 : 2.2,
          target: d,
        })
      }

      // Toggleable ceiling light switches
      for (let j = 0; j < b.lights.length; j++) {
        const lt = b.lights[j]
        out.push({
          kind: 'light',
          label: lt.on ? 'TURN LIGHTS OFF' : 'TURN LIGHTS ON',
          key: 'E',
          pos: lt.worldSwitch,
          maxDist: 2.25,
          maxDy: 1.8,
          priority: 1.5,
          target: lt,
        })
      }

      // Interactive furniture (sofas, chairs, cupboards, refrigerators)
      for (let j = 0; j < b.furniture.length; j++) {
        const f = b.furniture[j]
        if (f.static) continue
        if (f.kind === 'sofa' || f.kind === 'chair') {
          out.push({
            kind: 'sit',
            label: `SIT ON ${f.label}`,
            key: 'E',
            pos: f.worldPos,
            maxDist: 2.35,
            maxDy: 1.5,
            priority: 1.35,
            target: f,
          })
        } else if (f.kind === 'cupboard' || f.kind === 'fridge') {
          out.push({
            kind: 'storage',
            label: `${f.open ? 'CLOSE' : 'OPEN'} ${f.label}`,
            key: 'E',
            pos: f.worldPos,
            maxDist: 2.45,
            maxDy: 1.6,
            priority: 1.4,
            target: f,
          })
        }
      }
    }
  }

  // 3. Parked drivable vehicles
  if (Array.isArray(vehicles)) {
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i]
      if (v.occupied) continue
      out.push({
        kind: 'vehicle',
        label: `ENTER ${v.label.toUpperCase()}`,
        key: 'E',
        pos: { x: v.x, y: (v.y ?? 0) + 0.8, z: v.z },
        maxDist: 5.5,
        maxDy: 2.0,
        priority: 2.1,
        target: v,
      })
    }
  }

  // 4. Living city NPCs
  if (Array.isArray(npcs)) {
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i]
      out.push({
        kind: 'npc',
        label: `TALK TO ${n.name.toUpperCase()}`,
        key: 'E',
        pos: { x: n.x, y: (n.y ?? 0) + 1.0, z: n.z },
        maxDist: 3.1,
        maxDy: 1.9,
        priority: 1.45,
        target: n,
      })
    }
  }

  return out
}
