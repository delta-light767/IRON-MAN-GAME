import {BufferGeometry,Mesh,MathUtils} from 'three'
import {suitOutTrackK,suitCloseTrackK,suitDeployTrack,SUIT_OUT_DURATION,SUIT_OUT_LATCHES,SUIT_CLOSE_DURATION,SUIT_CLOSE_LATCHES,DEPLOY_ASSEMBLE_DURATION} from './suitState.js'

// start, latch, then displacement and rotation of the open panel, expressed
// in the corresponding joint's local frame. Panels keep their dimensions.
const tracks={
  calf:      [.03,.48,.07,-.12,.19,.27,.25,-.17],
  shin:      [.1,.56,.11,-.11,-.23,-.33,-.23,.11],
  cap:       [.26,.64,.04,-.09,-.22,-.48,.06,0],
  thighBack: [.21,.66,.135,.01,.17,.13,.35,-.19],
  thigh:     [.28,.75,.19,.07,-.21,.04,-.26,-.21],
  waist0:    [.39,.82,.16,-.1,-.18,.19,-.32,-.05],
  waist1:    [.45,.87,.17,-.07,-.2,.18,-.34,-.03],
  waist2:    [.51,.92,.18,-.04,-.22,.16,-.36,0],
  wrist:     [.59,.98,.14,-.04,-.15,-.17,-.48,.17],
  wristBack: [.62,1.03,.15,-.03,.16,.17,.48,.17],
  rear:      [.69,1.11,.12,.08,.28,-.26,.31,-.14],
  shoulder:  [.76,1.22,.264,.17,.064,.34,.32,-.67],
  chest:     [.96,1.38,.26,.019,-.26,.17,-.45,-.24],
  core:      [1.23,1.56,0,-.015,-.24,.03,0,0],
  mask:      [1.57,1.98,0,0,0,0,0,0],
  eyes:      [1.57,1.98,0,0,0,0,0,0]
}
export const assemblyDuration=2.38
export const latches=[.03,.48,.64,.82,1.03,1.22,1.38,1.56,1.98,2.095]
export const suitOutDuration=SUIT_OUT_DURATION
export const suitOutLatches=SUIT_OUT_LATCHES
export const suitCloseDuration=SUIT_CLOSE_DURATION
export const suitCloseLatches=SUIT_CLOSE_LATCHES
export function makeAssembly(sections,armor){
  const parts=[]
  let active=false
  function build(){
    for(const {mesh,stages} of sections){
      const g=mesh.geometry,lists=new Map()
      function push(id,side,first,last){
        if(first===last)return
        const key=id+side
        if(!lists.has(key))lists.set(key,{id,side,indices:[]})
        const list=lists.get(key).indices
        for(let i=first;i<last;i++)list.push(g.index.array[i])
      }
      push('fixed',0,0,stages[0].index)
      stages.forEach(({name,side,index},i)=>push(name,side,index,stages[i+1]?.index??g.index.count))
      for(const {id,side,indices} of lists.values()){
        const piece=new BufferGeometry()
        // The entire rig continues to use the same GPU vertex buffers.
        for(const [name,attribute] of Object.entries(g.attributes))piece.setAttribute(name,attribute)
        piece.setIndex(indices)
        const panel=new Mesh(piece,mesh.material)
        // Detached plates inherit the scale that motion.pose already wrote
        // earlier in this frame, including the first swap from another suit.
        panel.scale.copy(mesh.scale)
        panel.name='Dock '+id
        panel.visible=false
        panel.userData.innerBody=id==='fixed'&&!!mesh.parent.userData.innerBody
        const zone=mesh.parent.finishZone??0
        mesh.parent.add(panel)
        parts.push({id,side,panel,zone})
      }
    }
  }
  function close(){
    if(!active)return
    active=false
    for(const {mesh} of sections)mesh.visible=true
    for(const {panel} of parts){
      panel.visible=false
      panel.position.set(0,0,0)
      panel.rotation.set(0,0,0)
    }
    armor.energy(1)
  }
  function applyPanel(id,s,p,k){
    const [,,x,y,z,rx,ry,rz]=tracks[id]
    if(id==='eyes'||id==='mask'){
      // A hinge at the temple carries the visor, not the whole helmet.
      // Pull forward first to clear the nose, then rotate onto the crown.
      const theta=.93*k,sn=Math.sin(theta),cs=Math.cos(theta)
      p.rotation.x=theta
      p.position.set(0,.146*(1-cs)-.068*sn+.069*k,-.068*(1-cs)-.146*sn-.043*k-.096*k*(1-k))
    }else{
      p.position.set(s*x*k,y*k,z*k)
      p.rotation.set(rx*k,ry*s*k,rz*s*k,'YXZ')
    }
  }
  function update(t){
    if(!(t>=0&&t<assemblyDuration))return close()
    if(!parts.length)build()
    if(!active){
      for(const {mesh} of sections)mesh.visible=false
      active=true
    }
    const a=MathUtils.smoothstep(t,0,.38)
    const power=MathUtils.smoothstep(t,1.54,1.77)
    armor.energy(1-a+power+2.3*Math.exp(-(((t-2.14)/.058)**2)))
    for(const {id,side:s,panel:p} of parts){
      p.visible=id!=='eyes'||t<.12||t>=2.095
      if(id==='fixed')continue
      const [start,end]=tracks[id]
      const u=MathUtils.clamp((t-start)/(end-start),0,1)
      // Open on short guides before driving each socket home. A tiny
      // rebound gives the locking pins a second contact beat.
      const k=a*(1-u*u*(2.25-1.25*u))+.024*Math.sin(MathUtils.clamp((t-end)/.085,0,1)*Math.PI)
      applyPanel(id,s,p,k)
    }
  }
  // Dedicated SuitOut: opens helmet/chest down to legs using the exact original
  // panel geometry and hinge transforms, hides inner occupant body as the pilot
  // steps forward, and stays physically open and empty while unoccupied.
  function updateOpen(t){
    if(!(t>=0))return close()
    if(!parts.length)build()
    if(!active){
      for(const {mesh} of sections)mesh.visible=false
      active=true
    }
    const dim=MathUtils.smoothstep(t,0,.45)
    armor.energy(Math.max(.10,1-.90*dim))
    const vacated=t>=.56
    for(const {id,side:s,panel:p} of parts){
      if(p.userData.innerBody){
        p.visible=!vacated
        continue
      }
      p.visible=id!=='eyes'||t<.22
      if(id==='fixed')continue
      applyPanel(id,s,p,suitOutTrackK(id,t))
    }
  }
  // Dedicated seamless SuitClose for in-world re-entry: starts directly from the
  // open shell state, locks panels bottom-to-top around the pilot, restores inner
  // body as chest closes, and powers armor energy up with a clean lock-on flash.
  function updateClose(t){
    if(!(t>=0&&t<suitCloseDuration))return close()
    if(!parts.length)build()
    if(!active){
      for(const {mesh} of sections)mesh.visible=false
      active=true
    }
    const power=MathUtils.smoothstep(t,0.72,1.38)
    armor.energy(Math.max(.10,.10+.90*power+2.1*Math.exp(-(((t-1.48)/.058)**2))))
    const refilled=t>=0.76
    for(const {id,side:s,panel:p} of parts){
      if(p.userData.innerBody){
        p.visible=refilled
        continue
      }
      p.visible=id!=='eyes'||t>=1.36
      if(id==='fixed')continue
      applyPanel(id,s,p,suitCloseTrackK(id,t))
    }
  }
  // Dedicated Airborne Suit Deployment (`*` key): real armour panels fly in
  // along curved radial body-clearance arcs and lock onto the moving hero rig
  // bones using the exact original hinge transforms. Never modifies hangar SuitUp!
  function zoneRevealTime(zone){
    if(zone===5)return 2.72       // head/helmet inner shell waits for faceplate close
    if(zone===2)return 1.06       // shoulder inner joint after pauldrons arrive
    if(zone===4||zone===8)return 1.66 // forearms & hands after gauntlets wrap
    if(zone===3||zone===7||zone===9)return 2.24 // pelvis/legs/boots after leg plates arrive
    return 1.42                   // spine/torso after rear + chest + core seal
  }
  function updateDeploy(t){
    if(!(t>=0&&t<DEPLOY_ASSEMBLE_DURATION))return close()
    if(!parts.length)build()
    if(!active){
      for(const {mesh} of sections)mesh.visible=false
      active=true
    }
    const power=MathUtils.smoothstep(t,2.10,2.88)
    armor.energy(Math.max(.14,.14+.86*power+2.6*Math.exp(-(((t-2.94)/.072)**2))))
    for(const {id,side:s,panel:p,zone} of parts){
      if(id==='fixed'){
        p.visible=t>=zoneRevealTime(zone)
        continue
      }
      const tr=suitDeployTrack(id,t)
      p.visible=id==='eyes'?(tr.visible&&t>=2.62):tr.visible
      if(!p.visible)continue
      applyPanel(id,s,p,tr.k)
      if(tr.dx||tr.dy||tr.dz||tr.rx||tr.ry||tr.rz){
        // Preserve true symmetry: center pieces (s === 0: core, mask, eyes, center rear)
        // never shift asymmetrically off x = 0; paired pieces mirror cleanly with s = -1/+1.
        const sx=s
        p.position.x+=sx*tr.dx
        p.position.y+=tr.dy
        p.position.z+=tr.dz
        p.rotation.x+=tr.rx
        p.rotation.y+=tr.ry*sx
        p.rotation.z+=tr.rz*sx
      }
    }
  }
  return {update,updateOpen,updateClose,updateDeploy,close,get active(){return active},get count(){return parts.length}}
}
