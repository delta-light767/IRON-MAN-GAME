import {CEILING} from './altitude36.js'
import {touch33} from './touch33.js'
import {carrier33} from './carrier33.js'
import {deck33} from './deck33.js'
import {invasion33} from './invasion33.js'
import {gamepad32} from './gamepad32.js'
import {makeOptions,readOptions} from './settings32.js'
import {arcs} from './arc31.js'
import {works} from './hydro30.js'
import {mountExpand,mountView} from './sl/controls.js'
import {makeManual} from './manual.js'
import * as T from 'three'
import {createHero} from './hero.js'
import {runway as deck,runwayIntact} from './runway.js'
import {createBuildings} from './buildings.js'
import {harbor} from './harbor.js'
import {createCity} from './city.js'
import {makeView} from './view.js'
import {makeCourse} from './course.js'
import {effects} from './effects.js'
import {equipment} from './modules22.js'
import {audio} from './sound.js'
import {terrain} from './terrain.js'
import {makePier} from './pier25.js'
import {makeRain} from './street.js'
import {aftermath} from './aftermath.js'

import {createStats} from './stats.js'
import {flightMoves} from './stunts.js'
import {maneuvers} from './aero.js'
import {assemblyDuration,latches} from './assembly.js'
import {prepare19} from './assets19.js'
import {hangar} from './hangar.js'
import {createCrowd} from './pedestrians.js'
const V=T.Vector3,clamp=T.MathUtils.clamp,by=id=>document.getElementById(id)
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-dt*k))
const up=new V(0,1,0),down=new V(0,-1,0)
const canvas=by('game')
import {suits,finishes} from './suits.js'
import {pilotActions} from './pilot-actions.js'
import {createNovaCoast,NOVA_SPAWN} from './novaCoast.js'
import {isOnNovaBridge,buildNovaLayout} from './novaCoastLayout.js'
import {createPilotRig} from './pilotRig.js'
import {createNovaVehicles} from './novaVehicles.js'
import {createHelmetHud} from './helmetHud.js'
import {classifyHelmetTarget,raySphereDistance} from './helmetTargeting.js'
import {createSuitState,SUIT_STATES,SUIT_OUT_LATCHES,SUIT_CLOSE_DURATION,SUIT_CLOSE_LATCHES,ENTER_WALK_DURATION,DEPLOY_LATCHES,suitExitSpot,isGenuinelyGrounded,sampleCompressedArrival,GROUNDED_SUMMON_FLY_DURATION,GROUNDED_SUMMON_LAND_DIST} from './suitState.js'
import {classifySurface} from './physicsSurfaces.js'
import {createCharacterPhysics,CHAR_STATES} from './characterPhysics.js'
import {createNovaPropsSync} from './novaProps.js'
import {moveCapsuleSwept,resolveCapsuleAt,resolveVehicleFootprint,PILOT_RADIUS,PILOT_HEIGHT} from './pilotCollision.js'
import {detectVehicleClimb,buildClimbDownPlan,sampleClimbPose,getVehicleDeckMetrics,worldToVehicleLocal,surfaceHeightAtLocal} from './vehicleTraversal.js'
import {createCompressedSuitPod} from './compressedSuitPod.js'
import {assignEnterableBuildings,assignAegisEnterableBuildings} from './novaInteriors.js'
import {createNovaInteriorsWorld} from './novaInteriorsWorld.js'
import {createNovaNpcs} from './novaNpcs.js'
import {gatherUnsuitedInteractions,pickBestInteraction} from './interactionSystem.js'
import {buildAegisEntrances} from './buildingEntrances.js'
import {createAegisBuildingPortals} from './aegisBuildingPortals.js'
async function launch(){
 const model=readOptions()
 const [view]=await Promise.all([makeView(canvas,model.video),prepare19()])
 const {scene,camera}=view
 const city=createCity(scene)
 const aegisInt=assignAegisEnterableBuildings(city.lots)
 const blocks=createBuildings(scene,city.lots,aegisInt.skippedLotIds),hero=createHero(scene)
 view.weather.city(city,blocks)
 const port=harbor(scene)
 const works30=works(scene)
 const land=terrain(scene,city)
 const {enterable:enterableSpecs,replacedIndices:enterableIndices}=assignEnterableBuildings(buildNovaLayout())
 const novaCoast=createNovaCoast(scene,{skipBuildingIndices:enterableIndices})
 const novaInteriors=createNovaInteriorsWorld(scene,aegisInt.enterable.concat(enterableSpecs))
 const aegisPortals=createAegisBuildingPortals(scene,buildAegisEntrances(city.lots,aegisInt.skippedLotIds))
 const compressedPod=createCompressedSuitPod(scene)
 const groundAt=(x,z)=>novaCoast.isLand(x,z)?novaCoast.ground(x,z):land.ground(x,z)
 const novaNpcs=createNovaNpcs(scene,{groundAt})
 const supportY=(x,z,refY)=>{
   // Inside enterable multi-floor buildings, use exact floor & continuous stair-ramp height.
   const dynFloor=aegisPortals.sampleFloor(x,z,refY)
   if(dynFloor)return dynFloor.y
   const intFloor=novaInteriors.sampleFloor(x,z,refY)
   if(intFloor)return intFloor.y
   // Zero ray radius guarantees terrain/surface hits return the exact rendered surface Y
   // (a non-zero radius elevated grounded support by +radius on every terrain sample).
   const hit=trace(new V(x,refY+1.5,z),down,5.5,0,true,true)
   if(hit&&hit.normal.y>.65)return hit.point.y
   return groundAt(x,z)
 }
 const suitSM=createSuitState()
 const pilotRig=createPilotRig(scene)
 const helmetHud=createHelmetHud({onToggleCam:()=>toggleHelmetView()})
 const pilotPos=new V(),pilotVel=new V(),deployVel=new V()
 const summonStart=new V(),summonTarget=new V()
 let pilotYaw=0,pilotGrounded=true,pilotRunning=false,pilotCrouching=false,pilotMotionState='GROUNDED',pilotLandTimer=0,activeVehicle=null,outLatchIdx=0,enterLatchIdx=0,deployLatchIdx=0,summonDustDone=false
 let suitCamBlend=0,lastPilotSurfaceId='concrete',prevPilotYaw=0,pilotTurnRate=0,exitPrevU=0,enterPrevU=0,wadeSplashCD=0,deployCamBlend=0
 let helmetCamBlend=0,landingAlertTimer=0,hlmScanTimer=0,hlmTarget=null,hlmFwdClear=Infinity
 let vehicleClimbPlan=null,vehicleClimbTime=0,vehicleOnTop=null,vehicleDoorAnim=null
 let activeSeat=null,activeNpc=null,doorReachTimer=0,currentInteract=null
 const exitEndSpot={x:0,y:0,z:0,yaw:0}
 const _hlmDir=new V(),_hlmEye=new V(),_hlmTmp={x:0,y:0,z:0},_hlmVel={x:0,z:0}
 const npcDialogEl=by('npcDialog'),npcDlgName=by('npcDlgName'),npcDlgRole=by('npcDlgRole'),npcDlgLine=by('npcDlgLine'),npcDlgClose=by('npcDlgClose')
 function closeNpcDialog(){
   if(!activeNpc)return
   novaNpcs.endTalk(activeNpc)
   activeNpc=null
   if(npcDialogEl)npcDialogEl.hidden=true
 }
 function openNpcDialog(npc){
   if(!npc)return
   activeNpc=npc
   novaNpcs.startTalk(npc,pilotPos)
   if(npcDlgName)npcDlgName.textContent=npc.name
   if(npcDlgRole)npcDlgRole.textContent=npc.role
   if(npcDlgLine)npcDlgLine.textContent=npc.line
   if(npcDialogEl)npcDialogEl.hidden=false
   sound.click()
 }
 if(npcDlgClose)npcDlgClose.onclick=()=>closeNpcDialog()
 function toggleHelmetView(){
   if(!suitSM.inSuit)return
   const on=suitSM.toggleHelmet()
   if(!on){hlmScanTimer=0;hlmTarget=null;hlmFwdClear=Infinity}
   sound.click()
   notify(on?'Helmet view':'Chase view',1.1)
 }
 // Subtle, non-graphic edge vignette for hard ground impacts during ragdoll falls.
 const impactVignette=document.createElement('div')
 impactVignette.setAttribute('aria-hidden','true')
 impactVignette.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0;transition:opacity 90ms linear;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 56%,rgba(175,28,22,0.42) 100%)'
 document.body.appendChild(impactVignette)
 const samplePilotSurface=(x,z,refY=0)=>{
   const y=supportY(x,z,refY)
   const e=0.28
   const yL=supportY(x-e,z,refY),yR=supportY(x+e,z,refY)
   const yB=supportY(x,z-e,refY),yF=supportY(x,z+e,refY)
   const dx=Math.abs(yR-yL)>0.75?0:(yR-yL)/(2*e)
   const dz=Math.abs(yF-yB)>0.75?0:(yF-yB)/(2*e)
   const nLen=Math.hypot(-dx,1,-dz)||1
   const nx=-dx/nLen,ny=1/nLen,nz=-dz/nLen
   const inNovaCoast=novaCoast.isLand(x,z)
   const onBridge=!!isOnNovaBridge(x,z)
   const onPier=x<-175&&z<-900
   const onDeck=Math.abs(x-deck.x)<4.4&&z<=deck.apron&&z>deck.exit&&Math.abs(y-deck.top)<1.2
   const surface=classifySurface({x,y,z,normalY:ny,waterLevel:-1.15,inNovaCoast,onBridge,onPier,onDeck})
   return {y,nx,ny,nz,waterLevel:-1.15,surface}
 }
 const _rayOrigin=new V(),_rayDir=new V()
 const rayPilotWall=(x,y,z,dx,dz,maxDist,height=PILOT_HEIGHT)=>{
   _rayDir.set(dx,0,dz)
   let best=null
   const h1=0.35,h2=Math.min(0.95,height*0.52),h3=Math.min(1.55,height*0.84)
   for(const hOff of [h1,h2,h3]){
     _rayOrigin.set(x,y+hOff,z)
     const w=blocks.ray(_rayOrigin,_rayDir,maxDist,0.10)
     if(w&&w.normal.y<0.6&&(!best||w.distance<best.distance)){
       best={distance:w.distance,nx:w.normal.x,nz:w.normal.z,normalY:w.normal.y}
     }
     const c=city.ray?.(_rayOrigin,_rayDir,best?best.distance:maxDist,0.10,true)
     if(c&&c.normal.y<0.6&&(!best||c.distance<best.distance)){
       best={distance:c.distance,nx:c.normal.x,nz:c.normal.z,normalY:c.normal.y}
     }
     const wk=works30.ray(_rayOrigin,_rayDir,best?best.distance:maxDist,0.10)
     if(wk&&wk.normal.y<0.6&&(!best||wk.distance<best.distance)){
       best={distance:wk.distance,nx:wk.normal.x,nz:wk.normal.z,normalY:wk.normal.y}
     }
     const pt=port.ray(_rayOrigin,_rayDir,best?best.distance:maxDist,0.10)
     if(pt&&pt.normal.y<0.6&&(!best||pt.distance<best.distance)){
       best={distance:pt.distance,nx:pt.normal.x,nz:pt.normal.z,normalY:pt.normal.y}
     }
     const pr=pier?.ray?.(_rayOrigin,_rayDir,best?best.distance:maxDist,0.10)
     if(pr&&pr.normal.y<0.6&&(!best||pr.distance<best.distance)){
       best={distance:pr.distance,nx:pr.normal.x,nz:pr.normal.z,normalY:pr.normal.y}
     }
   }
   return best
 }
 const _wallTmp={x:0,y:0,z:0}
 const _wallVel={x:0,z:0}
 const pilotWorldAABBs=(x,z)=>{
   if(aegisPortals.isInside)return aegisPortals.collidersAt(x,z,46)
   const intBoxes=novaInteriors.collidersAt(x,z,46)
   if(!intBoxes.length)return novaCoast.colliders
   return novaCoast.colliders.concat(intBoxes)
 }
 const collidePilotWall=(x,y,z,r)=>{
   _wallTmp.x=x;_wallTmp.y=y;_wallTmp.z=z
   _wallVel.x=pilotVel.x;_wallVel.z=pilotVel.z
   const hit=resolveCapsuleAt(_wallTmp,_wallVel,{
     radius:r,
     height:PILOT_HEIGHT,
     aabbs:pilotWorldAABBs(x,z),
     vehicles:novaVehicles.vehicles,
     rayWall:rayPilotWall,
     iters:4
   })
   if(hit){
     return {x:_wallTmp.x,y,z:_wallTmp.z,nx:hit.nx,ny:0,nz:hit.nz}
   }
   return null
 }
 const charPhys=createCharacterPhysics()
 let novaProps=null
 const novaVehicles=createNovaVehicles(scene,{
   groundAt,
   collide:(p,v,all)=>{
     let hit=resolveVehicleFootprint(p,v.yaw,v.halfW,v.halfL,{
       aabbs:pilotWorldAABBs(p.x,p.z),
       vehicles:all,
       ignoreId:v.id,
       height:1.85,
       iters:4,
     })
     // Stop cleanly against AEGIS downtown buildings, bridges, harbor & traffic cars.
     const fwdX=-Math.sin(v.yaw),fwdZ=-Math.cos(v.yaw)
     const dirSign=v.speed<0?-1:1
     const probe=rayPilotWall(p.x,p.y,p.z,fwdX*dirSign,fwdZ*dirSign,v.halfL+0.12,1.65)
     if(probe&&probe.normalY<0.6){
       const push=Math.max(0,(v.halfL+0.12)-probe.distance)
       if(push>1e-4){
         p.x+=probe.nx*push;p.z+=probe.nz*push
         hit={nx:probe.nx,nz:probe.nz,pen:push}
       }
     }
     return hit
   },
   getSuitAnchor:()=>suitSM.anchor
 })
 scene.userData.ground=groundAt
 scene.userData.walks=city.walks
 // Build the ride meshes while road textures decode. Crossing the northern
 // district boundary during boost should only switch visibility.
 const rain=makeRain(scene,city)
 const pier=makePier(scene)
 view.primePark(pier)
 scene.userData.rain=await rain
 pier.paint(city)
 const fx=effects(scene,hero),sound=audio(),course=makeCourse(scene)
 sound.prepare()
 // Start the audio graph on a real gesture while the button is still down.
 // Direct keyboard/gamepad actions retain the normal init path.
 by('menu').addEventListener('pointerdown',()=>sound.init(),{once:true,passive:true})
 const debris=aftermath(scene,land,blocks,sound,city)
 const crowd=createCrowd(scene,city),aero=maneuvers(scene,sound),bay=hangar(scene,hero,suits)
 function alarm(p,r){pier.alarm(p,r);return crowd.alarm(p,r)}
 scene.userData.alarm=alarm
 let lighting=null
 function setLighting(value){
   lighting=value
   const sunset=lighting??launchAssist
   view.sunset(sunset)
   const label=lighting==null?'Auto':sunset?'Sunset':'Day'
   by('lightMode').querySelector('span').textContent=label
   by('lightMode').setAttribute('aria-label','City light · '+label)
   by('lightMode').title='City light [N] · '+label+' · Auto selects sunset at the launch deck'
   by('lightMode').classList.toggle('evening',!!lighting)
   if(mode==='play')notify(sunset?'Sunset':'Daylight',1.14)
   if(mode==='pause')view.render(time,pos,0,0,vel)
 }
 let suitTime=-1,latchIndex=0
 function suitUp(){
   if(mode!=='home'||bay.isOverview)return
   sound.init()
   suitTime=0;latchIndex=0
 }
 function lockSuit(){
   suitTime=-1;hero.assembly.close()
 }
 let zoom=0,zoomTarget=0,displayYaw=2.76,grab=null,poseFlash=0
 const stepping=DEBUG&&location.hash==='#capture'
 const keys=new Set(),pressed=(...k)=>k.some(c=>keys.has(c))
 const home=new V(0,78,324),pos=home.clone(),vel=new V()
 let mode='home',time=0,suit=0,yaw=0,pitch=-.066,turn=0,bank=0,flying=true,landed=false
 let lmb=false,rmb=false,boost=0,aim=0,fire=0,shotDelay=0,hand=0,shockCD=0,power=1,lockedOut=false
 let shake=0,glare=0,notice=0,hints=0,kit=suits[0],ramDelay=0,hitCount=0
 let since=0,frameCount=0,scale=1,shakeTime=0,lastfps=60
 let wingCarry=false
 let deckLoad=0,launchAssist=false,tracking=0,opening=0,launchChase=0,launchAge=5
 const launchTip='Hold W + Shift   /   Lean and launch',jumpTip='Take off with Space, then tap U'
 const padLaunch='Left stick ↑ + RB   /   Lean and launch',psLaunch=padLaunch.replace('RB','R1')
 const padJump='Take off with A, then LB + LT',psJump='Take off with ✕, then L1 + L2'
 let touch,carrier,deckFight,invasion,encounterVisible=false
 const hintFor=(keys,ps,xbox)=>touch?.enabled?(keys===launchTip?'Push the stick fully forward to launch':'Tap Lift, then Moves'): document.body.dataset.input==='gamepad'?document.body.dataset.pad==='ps'?ps:xbox:keys
 let practiceStart=false,padOpen=true,nextPadCheck=0
 let brace=0,braceTimer=0,preload=0,lastGust=-20
 let winding=false,queuedShot=false,orbit=0,orbitHold=0,ramTargetCD=0
 let hoverView=0,camDist=5.3,offset=.8,wasBoost=false,diving=false
 let glideAge=2,glidePose=0,glideSide=1,glidePrep=0,rollPulse=false,scuff=0,rollView=0
 let landing=0,braking=0,lastSpeed=0,strafe=0,kneel=0,dropView=2,impactAge=2,flare=0,plantView=0
 let rupture=null,ruptureCD=0,stutter=0,sprint=0,gripTravel=0
 const heading=new V(),lateral=new V()
 const gear=equipment({scene,hero,pos,vel,eye,camera,trace,heading,notify,fx,sound,
   recharge:inc=>{power=Math.min(1,power+inc)}})
 const externalFight=()=>!!(deckFight?.active||invasion?.active&&!invasion.won)
 const actions=pilotActions({externalFight,externalRay:(...args)=>deckFight?.ray(...args),
  externalTarget:(...args)=>invasion?.target(...args),scene,camera,fx,land,trace,sound,notify,alarm:scene.userData.alarm,interceptHit:gear.intercept,
  city,hero,pos,vel,heading,lateral,eye,pressed,breakAt,debris,
  rebound:()=>flying&&!diving&&aero.spring(pos,vel,direction(yaw,0),true),
   kick:(amount,light,hold=0)=>{shake=Math.max(shake,amount);glare=Math.max(glare,light);stutter=Math.max(stutter,hold)},
  knocked:()=>{
    by('retry').firstElementChild.textContent=invasion.active?'Retry invasion':actions.incidents.active?'Retry patrol':'Retry encounter'
    document.body.classList.add('knocked');gear.clear();clearKeys()
    flying=false;landed=true;diving=false;vel.setScalar(0)
    if(document.pointerLockElement===canvas)document.exitPointerLock()
  }})
 const stats=createStats({pos,vel,city,actions,blocks,enabled:!stepping,click:()=>sound.click()})
 const acro=flightMoves(sound)
 let boostLift=0,flightAngle=0,roofTone=0
 function overview(on){
   if(mode!=='home')return
   if(on)lockSuit()
   if(on&&zoomTarget)inspect()
   document.body.classList.toggle('overview',on);bay.overview(on)
   gallery.setView(on?'list':'grid')
   by('gallery').title=on?'Back to menu [G]':'Hangar [G]'
   document.querySelector('.picker').setAttribute('aria-label',on?'Select armor':'Equipped armor')
   // G can follow a pause-menu click before the browser blurs its hidden
   // button. Keep Enter on the visible hangar controls in that same frame.
   if(on)by('gallery').focus({preventScroll:true})
   else if(document.activeElement?.matches('#next,#prev,#gallery'))document.activeElement.blur()
 }
 const shade=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:{driveLight:{value:new T.Color()},ports:{value:new T.Vector4()}},
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 v;

     uniform vec3 driveLight;
     uniform vec4 ports;
     float pool(vec2 p){
       float a=dot(p,p);
       return exp(-34.*a)+.62*exp(-154.*a);
     }
     void main(){
       vec2 p=v-.5;
       float rim=1.-smoothstep(.14,.5,length(p));
       float beam=pool(p-ports.xy)+pool(p-ports.zw);
       vec3 wash=driveLight*beam;
       float light=clamp(dot(wash,vec3(.3,.55,.15)),0.,1.);
       gl_FragColor=vec4(vec3(.005,.01,.025)+wash,rim*light*.72);
     }`
 }))
 scene.add(shade);shade.rotation.x=-Math.PI*.5
 function contact(){
   const hit=trace(pos.clone().addScaledVector(up,.17),down,7.1,0,true)
   shade.visible=!!hit
   if(!hit)return
   shade.position.copy(hit.point).addScaledVector(hit.normal,.032)
   const d=Math.max(0,hit.distance-.17)
   // Project both ports onto the already traced contact surface. This
   // reacts to the actual boot spacing under preload and near the street.
   const fade=1-T.MathUtils.smoothstep(d,.32,4.6)
   const start=opening>0?T.MathUtils.smoothstep(opening,.72,.95):0
   const power=fade*(flying?.56+1.24*start:Math.min(.95,preload*8+.082*tracking*sprint*T.MathUtils.smoothstep(deck.spawnZ-pos.z,12,23)))
   const glow=shade.material.uniforms.driveLight.value,ports=shade.material.uniforms.ports.value
   shade.scale.set(1.37+d*.51+power*.77,1.14+d*.49+power*.86,1)
   shade.quaternion.setFromUnitVectors(new V(0,0,1),hit.normal)
   glow.setRGB(0,0,0)
   if(power>.001){
     glow.setHex(suit===0&&flying&&boost<.4&&opening<.8?0xffab45:kit.color)
     if(!suit)glow.lerp(new T.Color(0x20edff),Math.max(start,Math.min(1,preload*9)))
     glow.multiplyScalar(power)
     shade.updateWorldMatrix(true,false)
     for(let i=0;i<2;i++){
       const point=shade.worldToLocal(hero.feet[i].getWorldPosition(new V()))
       ports.setComponent(i*2,point.x);ports.setComponent(i*2+1,point.y)
     }
   }
   shade.visible=power>.001
 }
 const direction=(a,b)=>new V(-Math.sin(a)*Math.cos(b),Math.sin(b),-Math.cos(a)*Math.cos(b))
 function eye(){return pos.clone().addScaledVector(up,1.03)}
 function notify(text,seconds=2){by('status').textContent=text;notice=seconds}
 function setSuit(n,init=false){
   if(mode!=='home')return
   lockSuit()
   if(!init){sound.init();sound.click();poseFlash=1}
   suit=(n+suits.length)%suits.length;kit=suits[suit]
   hero.setSuit(suit);bay.select(suit);fx.tint(suit?kit.color:null,kit);sound.suit(suit)
   if(by('boostStat')){
     by('boostStat').textContent=Math.round(kit.boost*3.6)
     by('forceStat').textContent=kit.damage.toFixed(2)
     by('timeStat').textContent=(1/kit.charge).toFixed(1)
   }
   by('suitName').textContent=by('suitHud').textContent=kit.title.toUpperCase()
   by('suitLabel').textContent=String(suit+1).padStart(2,'0')+' / '+suits.length
   by('spec').textContent=kit.spec
   const detail=by('driveInfo')
   if(detail){
     detail.hidden=!kit.tip
     detail.querySelector('dt').textContent=kit.spec
     detail.querySelector('dd').textContent=kit.tip||''
   }
 }
 function trace(o,d,max,r=0,terrain=false,body=false,skipInvasion=false){
   let hit=blocks.ray(o,d,max,r)
   hit=works30.ray(o,d,hit?.distance??max,r)??hit
   const road=city.ray?.(o,d,hit?.distance??max,r,body)
   if(road&&(!hit||road.distance<hit.distance))hit=road
   const vessel=port.ray(o,d,hit?.distance??max,r)
   if(vessel&&(!hit||vessel.distance<hit.distance))hit=vessel
   const ride=pier.ray(o,d,hit?.distance??max,r)
   if(ride&&(!hit||ride.distance<hit.distance))hit=ride
   const nc=novaCoast.ray(o,d,hit?.distance??max,r)
   if(nc&&(!hit||nc.distance<hit.distance))hit=nc
   const ni=novaInteriors.ray(o,d,hit?.distance??max,r)
   if(ni&&(!hit||ni.distance<hit.distance))hit=ni
   const ap=aegisPortals.ray(o,d,hit?.distance??max,r)
   if(ap&&(!hit||ap.distance<hit.distance))hit=ap
   const span=hit?.distance??max
   if(carrier&&o.y+r+span*Math.max(0,d.y)>=carrier.root.position.y-165)
     hit=carrier.ray(o,d,span,r)??hit
   hit=carrier?.rubbleRay?.(o,d,hit?.distance??max,r)??hit
   if(!skipInvasion&&invasion?.active)hit=invasion.ray(o,d,hit?.distance??max,r,body)??hit
   if(terrain&&d.y<-.0001){
     const end=Math.min(hit?.distance??max,(-10.2+r-o.y)/d.y+.01)
     let start=Math.max(0,(r-o.y)/d.y)
     if(start<=end){
       const floorAt=t=>land.ground(o.x+d.x*t,o.z+d.z*t)
       let at=start
       while(at<end&&o.y+d.y*at>floorAt(at)+r+.0001)at=Math.min(end,at+.45)
       if(o.y+d.y*at<=floorAt(at)+r+.0001){
         let lo=Math.max(start,at-.45)
         for(let i=0;i<9;i++){const b=(lo+at)*.5;if(o.y+d.y*b>floorAt(b)+r)lo=b;else at=b}
         hit={distance:at,point:o.clone().addScaledVector(d,at),normal:up.clone(),ground:true}
       }
     }
   }
   return hit
 }
 const projectiles=arcs(scene,actions.aimTrace,(hit,axis,scale)=>{
   const target=hit.point,n=hit.normal??up
   fx.wave(target,7);fx.hit(target,n,1.3);fx.flash(target,0xffac41,1.6,.105)
   actions.incidents.area(target,6,54*scale,axis,'pulse')
   if(breakAt(target,8.75*scale,axis))debris.hit(target,n,1.1)
   sound.impact(false,'salvo')
   shake=Math.max(shake,.062*Math.min(1,45/Math.max(1,pos.distanceTo(target))))
 })
 carrier=carrier33(scene,{notify,ground:land.ground,lots:city.lots,roof:(o,d,l)=>blocks.ray(o,d,l),
   collapse:(p,r,d,lot)=>{
     const n=blocks.damage(p,r,d,{id:lot.id},true)
     if(n){hitCount+=n;view.shadow();debris.hit(p,up,1.3)}
     return n
   },
   surface:(p,r,d)=>{
     const n=land.damage(p,r)+city.damage(p,r,d)
     if(n){hitCount+=n;view.shadow()}
     return n
   },
   impact:(p,r,d)=>{debris.hit(p,up,2);if(p.distanceToSquared(pos)<640**2)sound.impact(true)},
   spark:(p,s)=>fx.flash(p,0xff9638,s,.15)})
 deckFight=deck33(scene,carrier,{notify,dead:()=>actions.dead,
   hurt:(n,from,d)=>actions.hurt(n,d??pos.clone().sub(from).normalize()),
   sound:name=>sound.combat(name),spark:(p,c)=>fx.flash(p,c,1,.1)})
 invasion=invasion33(scene,{camera,notify,ground:land.ground,quality:()=>model.video.preset,
   phone:()=>touch?.enabled??false,
   block:(o,d,l,r)=>blocks.ray(o,d,l,r),
   support:(o,d,l)=>blocks.ray(o,d,l,0)??city.ray(o,d,l,0,true),
   impact:p=>{if(p.distanceToSquared(pos)<430**2)sound.impact(true)},
   wall:(o,d,l,r)=>trace(o,d,l,r,true,true,true),
   hurt:(n,d)=>actions.hurt(n,d),crater:(p,r,d)=>breakAt(p,r,d,true,'invasion'),
   touchdown:(p,d)=>{city.roadCut(p,5.6);city.damage(p,5.4,d);alarm(p,36)},
   boom:(p,n,s)=>debris.hit(p,n,s),cue:name=>sound.combat(name)})
 function breakAt(p,r,d,continuous=false,source='',contact=null){
   alarm(p,27+r)
   const extra=(source==='carrier'?0:carrier.damage(p,r,d))+
     (source==='invasion'||!invasion.active?0:invasion.damage(p,r,d,contact))+
     (deckFight.active?deckFight.damage(p,r,d):0)
   const objects=works30.damage(p,r)+city.damage(p,r,d)+port.damage(p,r,d)+pier.damage(p,r)
   const surface=(objects>0&&r<8&&p.y>.08)?0:land.damage(p,r)
   const n=blocks.damage(p,r,d,null,continuous)+objects+surface
   if(n){hitCount+=n;view.shadow()}
   return n+extra
 }
 function clearMotion(){
   acro.reset();boostLift=flightAngle=roofTone=0
   wingCarry=false;launchAssist=false;tracking=opening=0
   preload=brace=braceTimer=0;lastGust=-20;sprint=stutter=orbit=orbitHold=ramTargetCD=0;winding=queuedShot=false
   pos.copy(home);vel.set(0,0,0);yaw=0;pitch=-.066;turn=0;bank=0;boost=0
   flying=true;landed=false;diving=false
   deckLoad=0;launchChase=0;launchAge=5;scene.userData.sunAdapt=0
   aim=fire=glare=shake=ramDelay=0
   glideAge=2;glidePrep=glidePose=rollView=scuff=0;glideSide=1;rollPulse=false
   landing=braking=lastSpeed=strafe=kneel=flare=plantView=0;dropView=impactAge=2
   aero.reset();hoverView=0;wasBoost=false;fx.clear();notice=0;by('status').textContent=''
 }
 function reset(jump=true,patrol=actions.incidents.active,invade=invasion.active){
   if(invasion.active)invasion.reset()
   encounterVisible=false;document.body.classList.remove('encounter33')
   stats.flush()
   suitSM.reset();pilotRig.root.visible=false;compressedPod.hide();aegisPortals.reset();closeNpcDialog();activeSeat=null;pilotCrouching=false;vehicleDoorAnim=null;activeVehicle=null;outLatchIdx=enterLatchIdx=deployLatchIdx=0;deployCamBlend=0
   impactVignette.style.opacity='0'
   hero.root.rotation.x=0
   document.body.classList.remove('helmet-view','unsuited','driving')
   hero.assembly.close();hero.root.visible=true
   projectiles.clear();actions.reset();gear.clear(true);clearMotion()
   power=1;lockedOut=false;shotDelay=shockCD=ruptureCD=0;rupture=null
   if(jump){
     if(invade){
       actions.clear();course.clear();invasion.start()
       hints=0;pos.set(-35,153,262);yaw=.222;pitch=-.045;camDist=6;offset=.58
       heading.copy(direction(yaw,pitch));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
     }else if(course.active)course.start(pos)
     else if(patrol){streetStart();pitch=-.075;actions.start(yaw)}
     else startFreeFlight()
   }
   if(lighting==null&&view.dusk&&!launchAssist)view.sunset(false)
   stats.anchor();view.shadow()
 }
 function checkPad(){
   nextPadCheck=time+1
   padOpen=runwayIntact(blocks)
   return padOpen
 }
 function deckFloor(){
   if(!checkPad())return null
   const floor=blocks.ray(new V(deck.x,deck.top+2,deck.spawnZ),down,2.4)
   return floor&&!floor.moving&&floor.normal.y>=.85?floor.point:null
 }
 function startFreeFlight(){
   if(practiceStart)return streetStart()
   const floor=deckFloor()
   if(floor)return startOnDeck(floor)
   // Keep the player's destruction when restarting without Restore city.
   streetStart()
   notify('Launch deck damaged   /   Starting at street level',3.3)
 }
 // This shortcut moves the pilot, never the world. Keep the current suit,
 // patrol health, cooldowns, battery, gate progress and all damage intact.
 function recallTower(){
   if(actions.busy||rupture)return notify(actions.holding?'Release the vehicle first':'Finish your move first',1.2)
   const floor=deckFloor()
   if(!floor)return notify('Launch deck damaged   /   Pause and restore city to rebuild',3.3)
   stats.flush();clearKeys();gear.clear();clearMotion()
   startOnDeck(floor)
   stats.anchor()
   // Discontinuous travel must not score a gate crossed by the teleport.
   if(course.active)course.update(0,eye(),camera)
 }
 function startOnDeck(floor){
   deckLoad=0;launchAssist=true;tracking=1;hints=0;by('hints').style.opacity=0
   pos.copy(floor);pos.y+=.018
   vel.setScalar(0);yaw=0;pitch=.025;turn=bank=0
   flying=false;landed=true;camDist=3.21;offset=0
   heading.copy(direction(yaw,pitch));lateral.set(1,0,0)
   camera.fov=55;view.shadow()
   if(lighting==null&&!view.dusk)view.sunset(true)
   notify(hintFor(launchTip,psLaunch,padLaunch),3.4)
 }
 function streetStart(){
   launchAssist=false;tracking=opening=0
   pos.set(0,.021,320);yaw=-.575;pitch=.166;flying=false;landed=true
   heading.copy(direction(yaw,pitch));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
   camDist=4.26;offset=.82;view.shadow()
 }
 function clearKeys(){touch?.clear();deckLoad=0;gear.release(true);preload=0;keys.clear();lmb=rmb=winding=queuedShot=false}
 function requestLock(){
   if(stepping||touch?.enabled||document.body.dataset.input==='gamepad')return
   if(document.pointerLockElement!==canvas){
     try{canvas.requestPointerLock?.()?.catch?.(()=>{})}catch{}
   }
 }
 function play(route=false,renew=false,patrol=false,practice=false,invade=invasion.active){
   if(mode==='boot')return
   manual.hide()
   sound.init();sound.click()
   clearKeys()
   if(mode==='home'){
     lockSuit();overview(false);scene.add(hero.root);camera.clearViewOffset();camera.fov=61
     hero.setSuit(suit)
     document.body.classList.remove('inspecting')
     scene.userData.speedLines=0;by('flash').style.opacity=0
     hero.root.visible=true;grab=null
   }
   if(route||patrol||invade)practiceStart=false
   else if(mode==='home'||renew&&practice)practiceStart=practice
   if(mode==='home'||patrol)hints=12
   if(renew){carrier.reset();deckFight.reset();works30.reset();blocks.reset();city.reset();port.reset();pier.reset();land.reset();debris.reset();crowd.reset();novaVehicles.reset();hitCount=0;padOpen=true;course.clear();reset(true,patrol||actions.incidents.active,invade)}
   if(route){actions.clear();reset(false);course.start(pos)}
   else if(patrol&&!actions.incidents.active){course.clear();streetStart();pitch=-.075;actions.start(yaw)}
   else if(mode==='home'&&!renew)startFreeFlight()
   if(mode==='home')setLighting(lighting)
   mode='play';document.body.dataset.mode=mode;stats.anchor()
   if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
   if(!actions.dead)requestLock()
 }
 function pause(){
   if(mode!=='play')return
   if(pier.riding)leaveRide()
   mode='pause';document.body.dataset.mode=mode;clearKeys();stats.flush()
   impactVignette.style.opacity='0'
   helmetHud.update({active:false,suitState:suitSM.state,helmetView:false})
   if(document.pointerLockElement===canvas)document.exitPointerLock()
   by('meridian').disabled=carrier.falling||carrier.wrecked||actions.dead
   by('meridian').querySelector('small').textContent=carrier.falling||carrier.wrecked?'Skyport down':'Visit the skyport'
   by('restart').querySelector('span').textContent=invasion.active?'Restart invasion':'Restore city'
   by('start').firstElementChild.textContent='Resume'
   by('start').querySelector('small').textContent='Continue playing'
   by('course').querySelector('small').textContent=course.active?'Leave the course':'Race the clock'
   by('course').querySelector('span').textContent=course.active?'Free flight':'Gate run'
   sound.update(false,0,0,false)
 }
 function menu(){
   if(pier.riding)leaveRide()
   clearKeys();course.clear();actions.clear();reset(false)
   impactVignette.style.opacity='0'
   helmetHud.update({active:false,suitState:suitSM.state,helmetView:false})
   mode='home';document.body.dataset.mode=mode
   manual.hide()
   by('start').firstElementChild.textContent='Free flight'
   by('start').querySelector('small').textContent='Explore the city'
   by('course').querySelector('small').textContent='Race the clock'
   by('course').querySelector('span').textContent='Gate run'
   scene.userData.speedLines=0;by('flash').style.opacity=0
   bay.scene.add(hero.root);hero.root.visible=true
   by('zoom').lastElementChild.textContent='Inspect suit'
   zoom=zoomTarget=0;displayYaw=2.76
   sound.update(false,0,0,false)
 }
 const manual=makeManual({mode:()=>mode,pause,play,click:()=>sound.click(),alive:()=>!actions.dead})
 const gallery=mountView(by('gallery').parentNode,{onChange:({view})=>{overview(view==='list');sound.click()}})
 const fullscreen=mountExpand(by('full').parentNode,{onChange:async({expanded})=>{
   try{
     if(expanded)await document.documentElement.requestFullscreen()
     else await document.exitFullscreen()
   }catch{syncFullscreen()}
 }})
 function syncFullscreen(){fullscreen.setExpanded(!!document.fullscreenElement)}
 document.addEventListener('fullscreenchange',syncFullscreen)
 syncFullscreen()
 function mute(){
   const enabled=sound.toggle()
   syncMute(enabled);options.saveMute(!enabled)
 }
 function syncMute(enabled){
   by('sound').setAttribute('aria-pressed',String(enabled))
   by('sound').title=enabled?'Mute sound [M]':'Enable sound [M]'
   by('waves').setAttribute('d',enabled?'M15 8q4 4 0 8m3-11q7 7 0 14':'M16 9l6 6m0-6-6 6')
 }
 by('start').onclick=()=>play()
 by('pier').onclick=()=>{if(mode==='home'){play();visitPier()}}
 function freeRoam(){return !actions.dead&&!course.active&&!actions.incidents.active&&!invasion.active}
 function visitMeridian(){
   if(carrier.falling||carrier.wrecked||actions.dead)return notify('Skyport down   /   Restore city',1.8)
   if(actions.busy||rupture)return notify('Finish your move first',1.2)
   stats.flush();clearKeys();gear.clear();clearMotion()
   const safe=carrier.deckAt(0,12)
   pos.copy(carrier.world(new V(0,safe?.035:12,12)))
   flying=!safe;landed=safe;pitch=-.08;camDist=5;offset=.55
   heading.copy(direction(yaw,pitch));lateral.set(1,0,0)
   hints=0;stats.anchor();view.shadow()
   if(lighting==null)view.sunset(false)
   if(course.active)course.update(0,eye(),camera)
 }
 by('meridian').onclick=()=>{play();visitMeridian()}
 by('invasion').onclick=()=>play(false,true,false,false,true)
 function visitPier(){
   if(!freeRoam())return notify('Northstar Pier   /   Switch to Free flight',2.1)
   if(actions.busy||rupture)return notify('Finish your move first',1.2)
   stats.flush();clearKeys();gear.clear();clearMotion()
   pier.stop();pos.set(-208,4.15,-987);pitch=.034;camDist=5;offset=.41
   heading.copy(direction(yaw,pitch));lateral.set(1,0,0)
   hints=0;stats.anchor();view.shadow()
 }
 function visitNovaCoast(){
   if(actions.busy||rupture)return notify('Finish your move first',1.2)
   suitSM.reset();suitSM.syncFlight(false,true);pilotRig.root.visible=false;compressedPod.hide();aegisPortals.reset();closeNpcDialog();activeSeat=null;pilotCrouching=false;vehicleDoorAnim=null;activeVehicle=null;vehicleClimbPlan=null;vehicleClimbTime=0;vehicleOnTop=null;suitCamBlend=0;deployLatchIdx=0;deployCamBlend=0;helmetCamBlend=0;landingAlertTimer=0;hlmScanTimer=0;hlmTarget=null;hlmFwdClear=Infinity;impactVignette.style.opacity='0';hero.assembly.close();hero.root.visible=true;hero.root.rotation.x=0
   document.body.classList.remove('helmet-view','unsuited','driving')
   stats.flush();clearKeys();gear.clear();clearMotion()
   pos.set(NOVA_SPAWN.x,NOVA_SPAWN.y,NOVA_SPAWN.z);yaw=NOVA_SPAWN.yaw;pitch=-.06
   charPhys.reset(pos.x,pos.y,pos.z,yaw)
   flying=false;landed=true;camDist=4.4;offset=.72
   heading.copy(direction(yaw,pitch));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
   hints=0;stats.anchor();view.shadow()
   notify('Nova Coast   /   Press E to exit suit',3.2)
 }
 if(by('novaCoastBtn'))by('novaCoastBtn').onclick=()=>{if(mode==='home'){play();visitNovaCoast()}}
 function beginSuitExit(){
   if(pier.riding)return
   const ok=suitSM.beginExit(pos,yaw,suit,{
     flying,landed,speed:vel.length(),busy:actions.busy||!!rupture,
     holding:actions.holding,diving,riding:!!pier.riding,dead:actions.dead
   })
   if(!ok){
     if(flying||!landed)notify('Land safely before exiting suit',1.6)
     else if(vel.length()>4.5)notify('Stop moving to exit suit',1.4)
     return
   }
   clearKeys();vel.setScalar(0);gear.clear();outLatchIdx=0;exitPrevU=0;suitCamBlend=0;helmetCamBlend=0;hlmScanTimer=0;hlmTarget=null;hlmFwdClear=Infinity;impactVignette.style.opacity='0'
   const rawSpot=suitExitSpot(suitSM.anchor)
   _hlmTmp.x=rawSpot.x;_hlmTmp.y=pos.y;_hlmTmp.z=rawSpot.z;_hlmVel.x=0;_hlmVel.z=0
   resolveCapsuleAt(_hlmTmp,_hlmVel,{
     radius:PILOT_RADIUS,height:PILOT_HEIGHT,
     aabbs:novaCoast.colliders,vehicles:novaVehicles.vehicles,
     rayWall:rayPilotWall,iters:4
   })
   exitEndSpot.x=_hlmTmp.x
   exitEndSpot.z=_hlmTmp.z
   exitEndSpot.y=supportY(_hlmTmp.x,_hlmTmp.z,pos.y)
   exitEndSpot.yaw=yaw
   pilotPos.copy(pos);pilotYaw=yaw;prevPilotYaw=yaw;pilotVel.setScalar(0);pilotGrounded=true
   charPhys.reset(pos.x,pos.y,pos.z,yaw)
   pilotRig.setPalette(finishes[suit],kit.color)
   pilotRig.root.visible=false
   sound.init()
   notify('Opening armor...',1.6)
 }
 function beginSuitEnter(){
   if(!suitSM.beginEnter(pilotPos,pilotYaw))return
   clearKeys();pilotVel.setScalar(0);enterLatchIdx=0;enterPrevU=0;suitCamBlend=0;helmetCamBlend=0;hlmScanTimer=0;hlmTarget=null;hlmFwdClear=Infinity;vehicleClimbPlan=null;vehicleClimbTime=0;vehicleOnTop=null;impactVignette.style.opacity='0'
   charPhys.reset(pilotPos.x,pilotPos.y,pilotPos.z,pilotYaw)
   const a=suitSM.anchor
   pilotRig.setPalette(finishes[a.suitIndex]??finishes[suit],kit.color)
   pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw
   pilotRig.root.visible=true
   pos.set(a.x,a.y,a.z);yaw=a.yaw;vel.setScalar(0)
   sound.init()
   notify('Suiting up...',2.3)
 }
 function beginAirborneDeploy(){
   if(!suitSM.canDeploy())return
   vehicleClimbPlan=null;vehicleClimbTime=0;vehicleOnTop=null
   const deploySuit=suitSM.anchor.exists?suitSM.anchor.suitIndex:suit
   const curFloor=supportY(pilotPos.x,pilotPos.z,pilotPos.y)
   const alreadyAirborne=!pilotGrounded||(pilotPos.y-curFloor)>1.2||pilotVel.y<-0.5
   const fwdX=-Math.sin(pilotYaw),fwdZ=-Math.cos(pilotYaw)
   if(alreadyAirborne){
     // Real free-fall: preserve exact position & velocity without stopping in mid-air.
     deployVel.copy(pilotVel)
   }else{
     // Starting from ground: launch into a smooth continuous vertical arc
     // with minimal forward drift so assembly finishes right near the launch point.
     deployVel.set(pilotVel.x*0.35+fwdX*0.6,Math.max(pilotVel.y,15.5),pilotVel.z*0.35+fwdZ*0.6)
     pilotGrounded=false
   }
   clearKeys();pilotVel.setScalar(0);pilotMotionState='GROUNDED';deployLatchIdx=0;deployCamBlend=0;suitCamBlend=0;impactVignette.style.opacity='0'
   charPhys.reset(pilotPos.x,pilotPos.y,pilotPos.z,pilotYaw)
   if(!suitSM.beginDeploy(pilotPos,pilotYaw,deploySuit))return
   pilotRig.setPalette(finishes[deploySuit]??finishes[suit],kit.color)
   pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw
   pilotRig.root.visible=true
   hero.setSuit(deploySuit)
   pos.copy(pilotPos);yaw=pilotYaw;vel.copy(deployVel)
   sound.init()
   notify('Incoming armor...',2.6)
 }
 function beginGroundedSummon(){
   if(!suitSM.canDeploy())return
   closeNpcDialog();activeSeat=null;pilotCrouching=false
   const summonSuit=suitSM.anchor.exists?suitSM.anchor.suitIndex:suit
   const fwdX=-Math.sin(pilotYaw),fwdZ=-Math.cos(pilotYaw)
   const sideX=Math.cos(pilotYaw),sideZ=-Math.sin(pilotYaw)
   // Place landing point cleanly right in front of the standing pilot.
   const rawX=pilotPos.x+fwdX*GROUNDED_SUMMON_LAND_DIST
   const rawZ=pilotPos.z+fwdZ*GROUNDED_SUMMON_LAND_DIST
   _hlmTmp.x=rawX;_hlmTmp.y=pilotPos.y;_hlmTmp.z=rawZ;_hlmVel.x=0;_hlmVel.z=0
   resolveCapsuleAt(_hlmTmp,_hlmVel,{
     radius:PILOT_RADIUS,height:PILOT_HEIGHT,
     aabbs:pilotWorldAABBs(rawX,rawZ),vehicles:novaVehicles.vehicles,
     rayWall:rayPilotWall,iters:4
   })
   const landY=supportY(_hlmTmp.x,_hlmTmp.z,pilotPos.y)
   summonTarget.set(_hlmTmp.x,landY,_hlmTmp.z)
   // Spawn compressed suit pod visibly up and forward-right so the flight arc is unmistakably clear!
   summonStart.set(pilotPos.x+fwdX*16+sideX*7,pilotPos.y+9.5,pilotPos.z+fwdZ*16+sideZ*7)
   clearKeys();pilotVel.setScalar(0);enterLatchIdx=0;enterPrevU=0;summonDustDone=false;suitCamBlend=0;impactVignette.style.opacity='0'
   charPhys.reset(pilotPos.x,pilotPos.y,pilotPos.z,pilotYaw)
   if(!suitSM.beginGroundedSummon(pilotPos,pilotYaw,{x:summonTarget.x,y:summonTarget.y,z:summonTarget.z},summonSuit))return
   hero.setSuit(summonSuit)
   compressedPod.setPalette(finishes[summonSuit]??finishes[suit],kit.color)
   compressedPod.update({visible:true,x:summonStart.x,y:summonStart.y,z:summonStart.z,yaw:pilotYaw,pitch:0.62,roll:0,unfold:0,thrust:0.95})
   pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw;pilotRig.root.visible=true
   pos.copy(summonTarget);yaw=pilotYaw;vel.setScalar(0)
   sound.init()
   notify('Incoming Mark VII pod...',2.0)
 }
 function findNearestExtDoor(p,maxDist=3.6){
   let best=null,bestD=maxDist
   for(const b of novaInteriors.buildings){
     if(Math.hypot(p.x-b.x,p.z-b.z)>Math.max(b.hw,b.hd)+maxDist+2)continue
     for(const d of b.doors){
       if(!d.isExterior)continue
       const dist=Math.hypot(d.worldPos.x-p.x,d.worldPos.z-p.z)
       if(dist<=bestD&&Math.abs((d.worldPos.y??0)-p.y)<=2.2){bestD=dist;best=d}
     }
   }
   return best
 }
 function claimAndEnterCityCar(c){
   if(!c||vehicleDoorAnim)return false
   const info=city.claimCar(c.id)
   if(!info)return false
   const kind=info.model==='atlas'?3:info.model==='sable'?0:info.taxi?2:1
   const label=info.model==='atlas'?'City SUV':info.model==='sable'?'Sports Coupe':info.taxi?'Yellow Taxi':'City Sedan'
   const v=novaVehicles.spawnDynamic({
     cityCarId:info.cityCarId,
     kind,
     label,
     x:info.x,
     y:info.y,
     z:info.z,
     yaw:info.heading+Math.PI,
     color:info.color,
   })
   if(!v)return false
   if(suitSM.state===SUIT_STATES.GROUNDED)parkSuitAndEnterVehicle(v)
   else enterVehicle(v)
   return true
 }
 function enterAegisPortal(ent){
   if(!ent||vehicleDoorAnim)return false
   if(suitSM.state===SUIT_STATES.GROUNDED&&!flying&&landed&&!actions.busy&&!pier.riding){
     suitSM.parkAt(pos,yaw,suit)
     flying=false;landed=true
   }
   const res=aegisPortals.enter(ent)
   if(!res)return false
   closeNpcDialog();activeSeat=null;pilotCrouching=false;vehicleClimbPlan=null;vehicleOnTop=null
   clearKeys();pilotVel.setScalar(0)
   pilotPos.set(res.spawn.x,res.spawn.y,res.spawn.z)
   pilotYaw=res.spawn.yaw;prevPilotYaw=pilotYaw;yaw=res.spawn.yaw;pitch=0
   pilotGrounded=true;pilotMotionState='GROUNDED'
   pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw;pilotRig.root.visible=true
   charPhys.reset(pilotPos.x,pilotPos.y,pilotPos.z,pilotYaw)
   sound.click()
   notify('Inside '+ent.name+'  ·  E at Exit Door to leave',2.8)
   return true
 }
 function exitAegisPortal(){
   const res=aegisPortals.exit()
   if(!res)return false
   closeNpcDialog();activeSeat=null;pilotCrouching=false
   clearKeys();pilotVel.setScalar(0)
   pilotPos.set(res.x,res.y,res.z)
   pilotYaw=res.yaw;prevPilotYaw=pilotYaw;yaw=res.yaw;pitch=0
   pilotGrounded=true;pilotMotionState='GROUNDED'
   pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw;pilotRig.root.visible=true
   charPhys.reset(pilotPos.x,pilotPos.y,pilotPos.z,pilotYaw)
   sound.click()
   notify('Exited '+res.entrance.name,1.8)
   return true
 }
 function parkSuitAndEnterVehicle(v){
   if(!v||vehicleDoorAnim)return false
   if(suitSM.state===SUIT_STATES.GROUNDED&&!flying&&landed&&!actions.busy&&!pier.riding){
     if(!suitSM.parkAt(pos,yaw,suit))return false
     pilotPos.copy(pos);pilotYaw=yaw;prevPilotYaw=yaw;pilotGrounded=true;pilotVel.setScalar(0)
     pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw;pilotRig.root.visible=true
     charPhys.reset(pilotPos.x,pilotPos.y,pilotPos.z,pilotYaw)
     flying=false;landed=true
   }
   enterVehicle(v)
   return true
 }
 function enterVehicle(v){
   if(!v||vehicleDoorAnim||!suitSM.canDeploy())return
   closeNpcDialog();activeSeat=null;pilotCrouching=false
   vehicleClimbPlan=null;vehicleClimbTime=0;vehicleOnTop=null
   clearKeys();pilotVel.setScalar(0)
   charPhys.reset(pilotPos.x,pilotPos.y,pilotPos.z,pilotYaw)
   novaVehicles.setDoorOpen(v.id,true)
   const doorP=novaVehicles.doorSpot(v)
   vehicleDoorAnim={
     kind:'enter',v,t:0,dur:0.62,
     startX:pilotPos.x,startY:pilotPos.y,startZ:pilotPos.z,startYaw:pilotYaw,
     doorX:doorP.x,doorY:doorP.y,doorZ:doorP.z,
     targetYaw:v.yaw,
   }
   sound.click()
   notify('Entering '+v.label+'...',1.2)
 }
 function exitVehicle(){
   const id=suitSM.exitVehicle()
   if(!id||!activeVehicle)return
   const v=activeVehicle
   const seat=new V()
   novaVehicles.seatWorld(v,seat)
   const spot=novaVehicles.exitSpot(v)
   _hlmTmp.x=spot.x;_hlmTmp.y=spot.y;_hlmTmp.z=spot.z;_hlmVel.x=0;_hlmVel.z=0
   resolveCapsuleAt(_hlmTmp,_hlmVel,{
     radius:PILOT_RADIUS,height:PILOT_HEIGHT,
     aabbs:pilotWorldAABBs(spot.x,spot.z),
     rayWall:rayPilotWall,iters:4,
   })
   spot.x=_hlmTmp.x;spot.z=_hlmTmp.z;spot.y=supportY(spot.x,spot.z,spot.y)
   novaVehicles.occupy(id,false)
   novaVehicles.setDoorOpen(id,true)
   activeVehicle=null
   pilotRig.root.visible=true
   vehicleDoorAnim={
     kind:'exit',v,t:0,dur:0.52,
     startX:seat.x,startY:seat.y,startZ:seat.z,startYaw:v.yaw,
     endX:spot.x,endY:spot.y,endZ:spot.z,targetYaw:spot.yaw,
   }
   sound.click()
 }
 const prompt=by('ride'),rideChoice=by('rideChoice')
 function rideInfo(){
   const pick=!pier.riding&&freeRoam()&&pier.offer(pos)
   const label=pier.riding?pier.name+'   /   Exit ride':pick?'Ride '+pier.title(pick):''
   rideChoice.hidden=!pick||!pier.atGate(pos)
   prompt.hidden=!label
   if(label&&prompt.lastElementChild.textContent!==label)prompt.lastElementChild.textContent=label
 }
 function board(){
   if(!freeRoam()||actions.busy||rupture||!pier.start(pier.offer(pos)))return
   stats.flush();clearKeys();gear.clear();clearMotion();stats.anchor()
   pier.seat(0,camera);pos.copy(camera.position);stats.anchor()
   hero.root.visible=shade.visible=false
   document.body.classList.add('riding')
   by('flash').style.opacity=0;scene.userData.speedLines=0
   rideInfo();sound.click();view.shadow()
 }
 function leaveRide(){
   const [x,z]=pier.gate(pier.riding)
   pier.stop();clearKeys();clearMotion()
   camera.up.copy(up);camera.fov=61
   hero.root.visible=true;document.body.classList.remove('riding')
   pos.set(x,2.4,z)
   heading.copy(direction(yaw,pitch));lateral.set(1,0,0)
   camDist=4;offset=.48;pitch=.1
   rideInfo();stats.anchor();sound.click();view.shadow()
 }
 by('patrol').onclick=()=>play(false,false,true)
 by('retry').onclick=()=>play(false,true)
 by('course').onclick=()=>{if(course.active){course.clear();play()}else play(true)}
 by('restart').onclick=()=>play(false,true)
 by('next').onclick=()=>setSuit(suit+1);by('prev').onclick=()=>setSuit(suit-1)
 by('hangar').onclick=menu
 function inspect(){
   if(mode!=='home')return
   if(bay.isOverview)overview(false)
   zoomTarget=1-zoomTarget;by('zoom').lastElementChild.textContent=zoomTarget?'Full suit':'Inspect suit'
   document.body.classList.toggle('inspecting',!!zoomTarget)
 }
 by('zoom').onclick=inspect
 by('assemble').onclick=suitUp
 by('inspect').ondblclick=e=>{if(!bay.isOverview||bay.pick(e.clientX,e.clientY,camera)<0)inspect()}
 by('inspect').onpointerdown=e=>{grab=e.clientX;gripTravel=0;e.currentTarget.setPointerCapture(e.pointerId)}
 by('inspect').onpointermove=e=>{if(grab!==null){gripTravel+=Math.abs(e.clientX-grab);displayYaw+=(e.clientX-grab)*.012;grab=e.clientX}}
 by('inspect').onpointerup=e=>{
   if(grab===null||gripTravel>5||mode!=='home')return
   if(!bay.isOverview)return
   const n=bay.pick(e.clientX,e.clientY,camera)
   if(n>=0&&suit!==n)setSuit(n)
 }
 by('inspect').onlostpointercapture=()=>grab=null
 by('lightMode').onclick=()=>{setLighting(lighting==null?true:lighting?false:null);sound.click()}
 function confirmSuit(){
   if(mode!=='home'||!bay.isOverview)return
   overview(false);sound.click();by('start').focus({preventScroll:true})
 }
 by('equipArmor').onclick=confirmSuit
 function changeWeather(){
   const w=view.weather
   const name=w.next(mode!=='play')
   const caption=w.label==='Auto'?'Weather':w.label
   const ui=by('weatherMode')
   ui.dataset.weather=name
   ui.querySelector('span').textContent=caption
   ui.title='Weather [O] · '+w.label
   ui.setAttribute('aria-label','Weather · '+w.label)
   if(mode==='play')notify('Weather · '+w.label,1.4)
   if(mode==='pause')view.render(time,pos,0,0,vel)
   sound.click()
 }
 by('weatherMode').onclick=changeWeather
 by('sound').onclick=mute
 document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&mode==='play'&&!actions.dead)pause()})
 addEventListener('blur',()=>{clearKeys();pause()})
 addEventListener('contextmenu',e=>e.preventDefault())
 addEventListener('keydown',e=>{
   let k=e.code
   if(options.visible){if(k==='Escape'){e.preventDefault();options.close()}return}
   if(k==='Comma'&&!stats.open&&!by('guide').open&&!e.repeat&&!e.ctrlKey&&!e.metaKey){
     e.preventDefault();options.open();return
   }
   if(k==='F3'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
     e.preventDefault()
     if(!e.repeat){meter.hidden=!meter.hidden;options.saveMeter(!meter.hidden);meter.textContent='FPS';frames=msTotal=0}
     return
   }
   if(stats.open)return
   if(['AltLeft','AltRight','Space','ArrowDown','ArrowUp','ArrowRight','ArrowLeft','Tab'].includes(k)&&mode==='play')e.preventDefault()
   if(e.repeat)return
   if(by('guide').open){
     if(k==='KeyH'||k==='Escape'){e.preventDefault();manual.dismiss(k==='KeyH')}
     return
   }
   if(pier.riding&&k!=='KeyM'&&k!=='KeyN'&&k!=='KeyO'){
     if(k==='Enter'||k==='Escape'){e.preventDefault();leaveRide()}
     else if(k==='KeyP')pause()
     return
   }
   if(k==='KeyH'){manual.open();return}
   if(k==='KeyM'){mute();return}
   if(k==='KeyO'){if(!e.repeat)changeWeather();return}
   if(k==='KeyN'){if(mode==='play')setLighting(!view.dusk);else by('lightMode').click();return}
   if(mode==='home'&&k==='KeyY'){suitUp();return}
   if(mode==='home'&&(k==='KeyG'||k==='Escape'&&bay.isOverview)){overview(!bay.isOverview);return}
   if(mode==='home'&&bay.isOverview){
     if(/^Digit[1-9]$/.test(k)){setSuit(Number(k.slice(-1))-1);return}
     if(k==='ArrowLeft'||k==='ArrowRight'){
       e.preventDefault();setSuit(suit+(k==='ArrowRight'?1:-1));return
     }
     if(k==='Enter'&&(!document.activeElement?.matches('button')||document.activeElement.matches('#next,#prev,#gallery'))){
       e.preventDefault();confirmSuit();return
     }
   }
   if(mode!=='play'){
     if(k==='Enter'&&document.activeElement.tagName!=='BUTTON')play()
     if(mode==='pause'&&k==='KeyP')play()
     return
   }
   if(actions.dead){
     if(k==='KeyR'||k==='Enter')by('retry').click()
     else if(k==='Escape'||k==='KeyP')pause()
     return
   }
   if(k==='Digit7'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){visitMeridian();return}
   if((e.key==='*'||k==='NumpadMultiply'||(k==='Digit8'&&e.shiftKey))&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
     if(suitSM.state===SUIT_STATES.UNSUITED&&!vehicleDoorAnim){
       const curFloor=supportY(pilotPos.x,pilotPos.z,pilotPos.y)
       const firmlyGrounded=isGenuinelyGrounded({
         state:suitSM.state,
         grounded:pilotGrounded,
         vy:pilotVel.y,
         heightAbove:pilotPos.y-curFloor,
         motionState:pilotMotionState,
         inVehicle:!!activeVehicle,
         onVehicle:!!vehicleOnTop,
         climbing:!!vehicleClimbPlan,
         physicsActive:charPhys.isPhysicsActive,
         sitting:!!activeSeat,
         talking:!!activeNpc,
       })
       if(firmlyGrounded)beginGroundedSummon()
       else beginAirborneDeploy()
     }
     return
   }
   if(k==='Digit8'&&!e.shiftKey&&!e.altKey&&!e.ctrlKey&&!e.metaKey){visitNovaCoast();return}
   if(k==='KeyB'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
     toggleHelmetView();return
   }
   if(k==='KeyV'&&suitSM.inSuit&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!pressed('KeyA','KeyD')&&(flying||!pressed('KeyS'))){
     toggleHelmetView();return
   }
   if(suitSM.helmetView&&suitSM.inSuit&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
     if(k==='KeyZ'){helmetHud.toggleScan();sound.click();return}
     if(k==='Tab'){e.preventDefault();helmetHud.toggleLock();sound.click();return}
   }
   if(k==='KeyC'&&suitSM.state===SUIT_STATES.UNSUITED&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!activeSeat&&!activeNpc&&!vehicleClimbPlan&&!vehicleDoorAnim){
     pilotCrouching=!pilotCrouching
     return
   }
   if(k==='Escape'&&activeNpc){
     closeNpcDialog();return
   }
   if(k==='KeyF'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!activeSeat&&!activeNpc&&!vehicleDoorAnim){
     if(suitSM.state===SUIT_STATES.DRIVING){exitVehicle();return}
     if(suitSM.state===SUIT_STATES.UNSUITED&&!charPhys.isPhysicsActive&&!aegisPortals.isInside){
       let nearCar=null,bestD=Infinity
       for(const cv of novaVehicles.vehicles){
         if(cv.occupied)continue
         const d=Math.hypot(cv.x-pilotPos.x,cv.z-pilotPos.z)
         if(d<=5.5&&d<bestD){bestD=d;nearCar=cv}
       }
       if(nearCar){enterVehicle(nearCar);return}
       const cc=city.nearestCar(pilotPos,5.8)
       if(cc){claimAndEnterCityCar(cc);return}
     }
     if(suitSM.state===SUIT_STATES.GROUNDED&&!flying&&landed&&!actions.busy&&!pier.riding){
       let nearCar=null,bestD=Infinity
       for(const cv of novaVehicles.vehicles){
         if(cv.occupied)continue
         const d=Math.hypot(cv.x-pos.x,cv.z-pos.z)
         if(d<=5.5&&d<bestD){bestD=d;nearCar=cv}
       }
       if(nearCar){parkSuitAndEnterVehicle(nearCar);return}
       const cc=city.nearestCar(pos,5.8)
       if(cc){claimAndEnterCityCar(cc);return}
     }
   }
   if(k==='KeyE'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
     if(suitSM.isTransitioning||vehicleClimbPlan||vehicleDoorAnim)return
     if(activeNpc){closeNpcDialog();return}
     if(suitSM.state===SUIT_STATES.DRIVING){exitVehicle();return}
     if(suitSM.state===SUIT_STATES.UNSUITED){
       if(vehicleOnTop){
         vehicleClimbPlan=buildClimbDownPlan(pilotPos,vehicleOnTop,groundAt)
         vehicleClimbTime=0;pilotVel.setScalar(0);pilotGrounded=false
         return
       }
       if(activeSeat){
         pilotPos.set(activeSeat.standPos.x,activeSeat.standPos.y,activeSeat.standPos.z)
         pilotYaw=activeSeat.seatYaw;prevPilotYaw=pilotYaw;activeSeat=null;pilotGrounded=true
         sound.click()
         return
       }
       if(currentInteract){
         const it=currentInteract
         if(it.kind==='enterSuit'){beginSuitEnter();return}
         if(it.kind==='door'){
           if(it.target.isExitDoor){exitAegisPortal();return}
           const opened=(aegisPortals.isInside?aegisPortals:novaInteriors).toggleDoor(it.target)
           doorReachTimer=0.28;sound.click()
           notify(opened?'Door opened':'Door closed',1.0)
           return
         }
         if(it.kind==='light'){
           const on=(aegisPortals.isInside?aegisPortals:novaInteriors).toggleLight(it.target)
           doorReachTimer=0.22;sound.click()
           notify(on?'Lights on':'Lights off',1.0)
           return
         }
         if(it.kind==='storage'){
           const opened=(aegisPortals.isInside?aegisPortals:novaInteriors).toggleStorage(it.target)
           doorReachTimer=0.26;sound.click()
           notify((opened?'Opened ':'Closed ')+it.target.label.toLowerCase(),1.0)
           return
         }
         if(it.kind==='sit'){
           activeSeat=it.target;pilotCrouching=false;pilotVel.setScalar(0)
           pilotPos.set(it.target.worldPos.x,it.target.worldPos.y,it.target.worldPos.z)
           pilotYaw=it.target.seatYaw;prevPilotYaw=pilotYaw
           sound.click()
           notify('Press E to stand up',1.8)
           return
         }
         if(it.kind==='vehicle'){enterVehicle(it.target);return}
         if(it.kind==='npc'){openNpcDialog(it.target);return}
       }
       if(!aegisPortals.isInside){
         const portalEnt=aegisPortals.nearest(pilotPos,4.2)
         if(portalEnt){enterAegisPortal(portalEnt);return}
       }
       if(suitSM.canEnter(pilotPos)){beginSuitEnter();return}
       const car=novaVehicles.nearest(pilotPos)
       if(car){enterVehicle(car);return}
       const cc=aegisPortals.isInside?null:city.nearestCar(pilotPos,5.8)
       if(cc){claimAndEnterCityCar(cc);return}
       return
     }
     if(suitSM.state===SUIT_STATES.GROUNDED&&!flying&&landed){
       const nearDoor=findNearestExtDoor(pos,3.6)
       if(nearDoor&&!nearDoor.open){
         novaInteriors.toggleDoor(nearDoor)
         sound.click()
         notify('Door opened — walk inside or press E to step out',1.8)
         return
       }
       const portalEnt=aegisPortals.nearest(pos,4.2)
       if(portalEnt){enterAegisPortal(portalEnt);return}
       beginSuitExit();return
     }
     if(flying){
       if(actions.holding)actions.input(k,yaw)
       else if(shockCD<=0&&actions.state.action!=='airdrop'){diving=true;vel.y=-62}
     }
     return
   }
   if(k==='KeyG'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){visitPier();return}
   if(k==='KeyY'&&freeRoam()&&pier.cycle(pos)){rideInfo();sound.click();return}
   if(k==='Enter'){board();return}
   if((k==='KeyI'||k==='Home')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
     e.preventDefault();recallTower();return
   }
   if(suitSM.state===SUIT_STATES.EXITING||suitSM.state===SUIT_STATES.ENTERING||suitSM.state===SUIT_STATES.AIRBORNE_DEPLOYMENT||suitSM.state===SUIT_STATES.GROUNDED_SUMMON){
     if(k==='Escape'||k==='KeyP')pause()
     return
   }
   keys.add(k)
   if(suitSM.state===SUIT_STATES.UNSUITED||suitSM.state===SUIT_STATES.DRIVING){
     if(k==='Escape'||k==='KeyP')pause()
     return
   }
   if(k==='Digit5'){gear.shield();return}
   if(k==='Digit6'){
     if(!actions.holding&&!actions.busy&&!diving&&!acro.name&&gear.attach()){
        if(!flying&&landed){fx.wash(pos,kit.color,.55,false);pos.y+=.045;vel.y=Math.max(vel.y,5)}
        flying=true;landed=launchAssist=false;preload=0
     }
     return
   }
   if(k==='Space'&&!flying&&landed)preload=.001
   if(['KeyJ','KeyK','KeyL','KeyT','Digit1','Digit2','Digit3','Digit4','Tab'].includes(k))actions.input(k,yaw,landed&&!flying)
   if(actions.state.action==='sweep'&&k!=='KeyR'&&k!=='KeyP'&&k!=='Escape'&&k!=='KeyH'&&k!=='KeyM')return
   if(actions.state.action==='backroll'&&(k==='KeyV'||k==='KeyF'))return
   if(k==='KeyV'&&landed&&!flying){
     const vault=pressed('KeyS')&&!actions.busy&&aero.spring(pos,vel,direction(yaw,0))
     flying=true;landed=false
     if(vault){pos.y+=.008;preload=0}
     else{vel.y=6;vel.addScaledVector(direction(yaw,0),12);pos.y+=.09}
   }
   if(flying&&!diving){
     if(k==='Space')acro.arm()
     const sign=+pressed('KeyD')-pressed('KeyA')
     if(!actions.busy&&!aero.busy&&(k==='KeyU'||k==='KeyV'&&sign)){
       if(!acro.begin(k,sign,vel,yaw,pos.y)&&acro.ceiling)notify('Too close to the flight ceiling',1.25)
       return
     }
     if(!acro.name)aero.key(k,pos,vel,heading,lateral)
   }
   if(k==='KeyU'&&!flying&&!manual.pinned)notify(hintFor(jumpTip,psJump,padJump),1.25)
   if(k==='KeyR'){if(invasion.active)play(false,true);else reset();return}
   if(k==='KeyX'&&ruptureCD<=0&&actions.startAction('fracture')){
     rupture={age:0,stage:0}
     ruptureCD=6
     sound.click()
   }
   if(k==='KeyE'&&flying){
      if(actions.holding)actions.input(k,yaw)
      else if(shockCD<=0&&actions.state.action!=='airdrop'){diving=true;vel.y=-62}
    }
   if(k==='Escape'||k==='KeyP')pause()
   if(k==='KeyF'){
     diving=false
     flying=!flying
     if(flying){if(landed)depart(0);landed=false;vel.y=Math.max(vel.y,11);pos.y+=.12}
   }
   if(k==='KeyQ'&&shockCD<=0&&actions.startAction('shock')){
     const center=eye(),r=17*kit.damage
     if(breakAt(center,r,up.clone()))debris.hit(center,up,1.3,true)
     if(actions.incidents.active)actions.incidents.area(center,r,55*kit.damage,up,'shock')
     fx.wave(center,r);sound.impact(true)
     shake=.25;glare=.8;shockCD=3.6
   }
 })
 addEventListener('keyup',e=>{if(pad.down(e.code)||touch?.down(e.code))return;keys.delete(e.code);if(e.code==='Digit6')gear.release()})
 addEventListener('mousemove',e=>lookMove(e.movementX,e.movementY))
 function lookMove(mx,my){
   if(mode!=='play'||actions.dead)return
   if(pier.riding){pier.look(clamp(mx,-160,160),clamp(my,-160,160));return}
   const k=rmb?.00132:.00206
   const dx=clamp(mx,-160,160)
   yaw-=dx*k;turn=clamp(turn-dx*.009,-.7,.7)
   pitch=clamp(pitch-my*k,-1.43,1.43)
 }
 function shootButton(button,down){
   if(down&&(mode!=='play'||actions.dead||pier.riding))return
   if(button===0){lmb=down;if(down&&actions.canFire)queuedShot=true}
   if(button===2)rmb=down
 }
 canvas.addEventListener('mousedown',e=>{
   if(mode!=='play'||actions.dead||pier.riding)return
   requestLock();shootButton(e.button,true)
 })
 addEventListener('mouseup',e=>{if(e.button===0)lmb=false;if(e.button===2)rmb=false})
 function depart(forward){
   boostLift=.22;vel.y=20
   if(forward)vel.addScaledVector(direction(yaw,0),forward*6.2)
   fx.wash(pos,kit.color,1,false);shake=Math.max(shake,.081)
   glare=Math.max(glare,.094)
 }
 function wallKick(side){
   if(!acro.rebound(vel,side))return
   aero.collide();braceTimer=.095
   fx.flash(eye(),kit.color,2.1,.12)
   shake=Math.max(shake,.083)
 }
 function motion(dt){
   if(suitSM.state===SUIT_STATES.EXITING){
     const t=suitSM.transitionTime
     while(outLatchIdx<SUIT_OUT_LATCHES.length&&t>=SUIT_OUT_LATCHES[outLatchIdx])sound.latch(outLatchIdx++)
     const finished=suitSM.advanceExit(dt)
     const a=suitSM.anchor,spot=exitEndSpot
     const walkU=T.MathUtils.smoothstep(suitSM.state===SUIT_STATES.UNSUITED?1:suitSM.transitionTime,0.54,1.66)
     const dist=Math.hypot(spot.x-a.x,spot.z-a.z)
     const stepSpd=dt>1e-4?Math.max(0,(walkU-exitPrevU)*dist/dt):0
     exitPrevU=walkU
     pilotRig.root.visible=suitSM.state===SUIT_STATES.UNSUITED||suitSM.transitionTime>=0.48
     // Walk cleanly forward out of the open suit and stop permanently at the exact pre-clamped end position.
     const px=walkU>=0.999?spot.x:T.MathUtils.lerp(a.x,spot.x,walkU)
     const pz=walkU>=0.999?spot.z:T.MathUtils.lerp(a.z,spot.z,walkU)
     const py=walkU>=0.999?spot.y:supportY(px,pz,a.y)
     pilotPos.set(px,py,pz)
     pilotYaw=spot.yaw;prevPilotYaw=spot.yaw
     pilotRig.root.position.copy(pilotPos)
     pilotRig.root.rotation.y=pilotYaw
     pilotRig.pose(dt,{mode:walkU<0.995?'stepOut':'idle',speed:walkU<0.995?stepSpd:0,grounded:true,time,finish:finishes[a.suitIndex]??finishes[suit],accent:kit.color})
     novaProps.update(dt)
     if(finished){
       pilotPos.set(spot.x,spot.y,spot.z)
       pilotVel.setScalar(0);pilotGrounded=true;pilotMotionState='GROUNDED'
       charPhys.reset(spot.x,spot.y,spot.z,spot.yaw)
       notify('WASD / Arrows walk   /   * deploy',3.0)
     }
     return
   }
   if(suitSM.state===SUIT_STATES.GROUNDED_SUMMON){
     const finished=suitSM.advanceGroundedSummon(dt)
     const sample=sampleCompressedArrival(suitSM.transitionTime,summonStart,summonTarget)
     // Compressed pod flies in smoothly -> touches down with soft dust -> unfolds into real open suit shell.
     compressedPod.update({
       visible:!finished&&sample.unfold<0.92,
       x:sample.x,y:sample.y,z:sample.z,
       yaw:suitSM.anchor.yaw,pitch:sample.pitch,roll:sample.roll,
       unfold:sample.unfold,thrust:sample.thrust,
       scale:1-sample.unfold*0.25,
     })
     if(sample.landed&&!summonDustDone){
       summonDustDone=true
       fx.dust(summonTarget,0.65)
       sound.latch(0)
       novaNpcs.startleNear(summonTarget,11)
     }
     pilotRig.root.position.copy(pilotPos)
     pilotRig.root.rotation.y=pilotYaw
     pilotRig.pose(dt,{mode:'idle',speed:0,grounded:true,time,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
     novaProps.update(dt)
     novaInteriors.update(dt,pilotPos)
     novaNpcs.update(dt,pilotPos,pilotPos)
     novaVehicles.updateDoors(dt)
     if(finished){
       compressedPod.hide()
       enterLatchIdx=0;enterPrevU=0
       pos.set(suitSM.anchor.x,suitSM.anchor.y,suitSM.anchor.z)
       yaw=suitSM.anchor.yaw
       notify('Suiting up...',2.0)
     }
     return
   }
   if(suitSM.state===SUIT_STATES.AIRBORNE_DEPLOYMENT){
     const t=suitSM.transitionTime
     while(deployLatchIdx<DEPLOY_LATCHES.length&&t>=DEPLOY_LATCHES[deployLatchIdx])sound.latch(deployLatchIdx++)
     const finished=suitSM.advanceDeploy(dt)
     const st=suitSM.enterStart
     const poseP=suitSM.deployPoseProgress
     const asmT=suitSM.deployAssembleTime
     const takeoffP=suitSM.deployTakeoffProgress
     const fwdX=-Math.sin(st.yaw),fwdZ=-Math.cos(st.yaw)
     const floorY=supportY(pos.x,pos.z,pos.y)
     const heightAbove=pos.y-floorY
     // Smoothly ignite repulsor cushion only as legs/helmet lock or near the ground.
     const lockFire=T.MathUtils.smoothstep(asmT,2.08,2.90)
     const proxFire=heightAbove<5.0&&deployVel.y<0?T.MathUtils.smoothstep(5.0,0.8,heightAbove):0
     const deployFire=Math.max(lockFire,proxFire)*(1-T.MathUtils.smoothstep(takeoffP,0.25,1.0))
     // Monotonically right the pilot upright into a solid suit-ready stance — never tip back flat.
     const deployStand=T.MathUtils.smoothstep(asmT,2.18,3.00)
     // Continuous gravity descent decelerating smoothly onto the exact assembly position
     // (zero forced forward launch or unwanted drift when SuitUp completes).
     const drag=Math.exp(-dt*(asmT>2.05?4.5:0.42))
     deployVel.x*=drag;deployVel.z*=drag
     if(takeoffP<=0){
       const cushion=deployFire*(deployVel.y<0?Math.min(20,Math.abs(deployVel.y)*3.2):0)
       deployVel.y=Math.max(-46,deployVel.y+(-11.2+cushion)*dt)
       pos.addScaledVector(deployVel,dt)
       const minBootY=floorY+0.021
       if(pos.y<minBootY){
         pos.y=minBootY
         if(deployVel.y<0)deployVel.y=0
       }
     }else{
       // Settle gently in place during the final locking/standing window (no forward fly-away).
       deployVel.x=damp(deployVel.x,0,7.5,dt)
       deployVel.z=damp(deployVel.z,0,7.5,dt)
       deployVel.y=damp(deployVel.y,0,heightAbove<=1.4?9.5:6.0,dt)
       pos.addScaledVector(deployVel,dt)
       if(pos.y<floorY+0.021){pos.y=floorY+0.021;deployVel.y=0}
     }
     yaw=st.yaw
     pilotPos.copy(pos)
     pilotYaw=st.yaw
     pilotRig.root.position.copy(pilotPos)
     pilotRig.root.rotation.y=pilotYaw
     // Hide bare pilot right as chest & Arc core armour seal around torso (asmT >= 1.44).
     pilotRig.root.visible=asmT<1.44
     pilotRig.pose(dt,{mode:'deployFly',deployPose:poseP,grounded:false,vy:deployVel.y,time,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
     hero.root.position.copy(pos)
     hero.root.rotation.y=yaw
     if(deployFire>0.35&&heightAbove<4.5&&takeoffP<0.7){
       fx.dust(new V(pos.x,floorY+0.05,pos.z),0.45+deployFire*0.35)
     }
     if(takeoffP>0.04&&takeoffP<0.38){
       glare=Math.max(glare,0.12*(1-takeoffP))
     }
     novaProps.update(dt)
     if(finished){
       const finalFloor=supportY(pos.x,pos.z,pos.y)
       const groundedFinish=(pos.y-finalFloor)<=1.25
       hero.assembly.close()
       hero.root.rotation.x=0
       pilotRig.root.visible=false
       vel.setScalar(0)
       boost=0;boostLift=0;wasBoost=false;opening=0
       pilotMotionState='GROUNDED'
       if(groundedFinish){
         pos.y=finalFloor+0.021
         flying=false;landed=true;diving=false
         fx.dust(pos,0.55)
       }else{
         flying=true;landed=false;diving=false
       }
       heading.copy(direction(yaw,0));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
       camDist=4.4;offset=0.65;camera.fov=59;suitCamBlend=0.85;deployCamBlend=0
       charPhys.reset(pos.x,pos.y,pos.z,yaw)
       shake=Math.max(shake,0.04)
       notify('Suit online',1.8)
     }
     return
   }
   if(suitSM.state===SUIT_STATES.ENTERING){
     const a=suitSM.anchor,st=suitSM.enterStart
     const finished=suitSM.advanceEnter(dt,SUIT_CLOSE_DURATION,ENTER_WALK_DURATION)
     const walkU=suitSM.enterWalkProgress
     const suitT=suitSM.enterSuitTime
     if(suitT>=0){
       while(enterLatchIdx<SUIT_CLOSE_LATCHES.length&&suitT>=SUIT_CLOSE_LATCHES[enterLatchIdx])sound.latch(enterLatchIdx++)
     }
     const dist=Math.hypot(a.x-st.x,a.z-st.z)
     const stepSpd=suitT<0&&dt>1e-4?Math.max(0,(walkU-enterPrevU)*dist/dt):0
     enterPrevU=walkU
     const px=T.MathUtils.lerp(st.x,a.x,walkU),pz=T.MathUtils.lerp(st.z,a.z,walkU)
     const py=T.MathUtils.lerp(st.y,a.y,walkU)
     pilotPos.set(px,py,pz)
     const walkYaw=dist>0.2?Math.atan2(-(a.x-st.x),-(a.z-st.z)):a.yaw
     const targetYaw=walkU<0.72?walkYaw:a.yaw
     const dy=Math.atan2(Math.sin(targetYaw-pilotYaw),Math.cos(targetYaw-pilotYaw))
     pilotYaw+=dy*(1-Math.exp(-dt*14))
     pilotRig.root.visible=suitT<0.78
     pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw
     pilotRig.pose(dt,{mode:suitT<0?'stepIn':'idle',speed:stepSpd,grounded:true,time,finish:finishes[a.suitIndex]??finishes[suit],accent:kit.color})
     novaProps.update(dt)
     novaInteriors.update(dt,pilotPos)
     novaNpcs.update(dt,pilotPos,pilotPos)
     novaVehicles.updateDoors(dt)
     if(finished){
       hero.assembly.close()
       pos.set(a.x,a.y,a.z);yaw=a.yaw;vel.setScalar(0);flying=false;landed=true
       pilotRig.root.visible=false
       // Start the chase camera at the exact ENTERING framing & smoothly glide out (zero pop!).
       camDist=3.8;offset=0;camera.fov=58;suitCamBlend=1.0
       notify('Suit online',1.6)
     }
     return
   }
   if(suitSM.state===SUIT_STATES.DRIVING&&activeVehicle){
     const forward=(+pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown'))
     const side=(+pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft'))
     const brake=pressed('Space')
     const v=novaVehicles.drive(activeVehicle.id,dt,{forward,side,brake})
     if(v){
       novaVehicles.seatWorld(v,pilotPos)
       pilotYaw=v.yaw
       pilotRig.root.position.copy(pilotPos)
       pilotRig.root.rotation.y=v.yaw
       pilotRig.pose(dt,{mode:'sit',grounded:true,time,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
       yaw=v.yaw
     }
     novaProps.update(dt)
     novaInteriors.update(dt,pilotPos)
     novaNpcs.update(dt,pilotPos,pilotPos)
     novaVehicles.updateDoors(dt)
     return
   }
   if(suitSM.state===SUIT_STATES.UNSUITED){
     novaInteriors.update(dt,pilotPos)
     novaNpcs.update(dt,pilotPos,pilotPos)
     novaVehicles.updateDoors(dt)
     if(doorReachTimer>0)doorReachTimer=Math.max(0,doorReachTimer-dt)
     if(vehicleDoorAnim){
       const va=vehicleDoorAnim
       va.t+=dt
       const u=Math.min(1,va.t/Math.max(0.01,va.dur))
       const e=u*u*(3-2*u)
       const v=va.v
       if(va.kind==='enter'){
         const seat=new V()
         novaVehicles.seatWorld(v,seat)
         if(u<0.42){
           const p=u/0.42
           pilotPos.set(T.MathUtils.lerp(va.startX,va.doorX,p),T.MathUtils.lerp(va.startY,va.doorY,p),T.MathUtils.lerp(va.startZ,va.doorZ,p))
           pilotYaw=va.targetYaw
           pilotRig.pose(dt,{mode:'doorReach',grounded:true,time,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
         }else{
           const p=(u-0.42)/0.58
           const pe=p*p*(3-2*p)
           pilotPos.set(T.MathUtils.lerp(va.doorX,seat.x,pe),T.MathUtils.lerp(va.doorY,seat.y,pe),T.MathUtils.lerp(va.doorZ,seat.z,pe))
           pilotYaw=va.targetYaw
           pilotRig.pose(dt,{mode:'sit',grounded:true,time,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
           if(p>0.65)novaVehicles.setDoorOpen(v.id,false)
         }
         pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw;pilotRig.root.visible=true
         if(u>=1){
           if(suitSM.enterVehicle(v.id)){
             activeVehicle=novaVehicles.occupy(v.id,true)
             notify(v.label+'   /   E to exit',2.2)
           }
           vehicleDoorAnim=null
         }
       }else{
         pilotPos.set(T.MathUtils.lerp(va.startX,va.endX,e),T.MathUtils.lerp(va.startY,va.endY,e),T.MathUtils.lerp(va.startZ,va.endZ,e))
         pilotYaw=va.targetYaw;prevPilotYaw=va.targetYaw
         pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw;pilotRig.root.visible=true
         pilotRig.pose(dt,{mode:u<0.45?'sit':'idle',grounded:u>0.6,time,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
         if(u>0.68)novaVehicles.setDoorOpen(v.id,false)
         if(u>=1){
           pilotPos.set(va.endX,va.endY,va.endZ)
           pilotVel.setScalar(0);pilotGrounded=true;pilotMotionState='GROUNDED'
           charPhys.reset(va.endX,va.endY,va.endZ,va.targetYaw)
           vehicleDoorAnim=null
         }
       }
       novaProps.update(dt)
       return
     }
     if(activeSeat){
       pilotPos.set(activeSeat.worldPos.x,activeSeat.worldPos.y,activeSeat.worldPos.z)
       pilotYaw=activeSeat.seatYaw;pilotVel.setScalar(0);pilotGrounded=true
       pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw;pilotRig.root.visible=true
       pilotRig.pose(dt,{mode:'sit',grounded:true,time,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
       novaProps.update(dt)
       return
     }
     if(activeNpc){
       pilotVel.setScalar(0);pilotGrounded=true
       pilotRig.root.position.copy(pilotPos);pilotRig.root.rotation.y=pilotYaw;pilotRig.root.visible=true
       pilotRig.pose(dt,{mode:'talk',grounded:true,time,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
       novaProps.update(dt)
       return
     }
     if(vehicleClimbPlan){
       const cv=novaVehicles.vehicles.find(c=>c.id===vehicleClimbPlan.vehicleId)
       if(!cv||cv.occupied||Math.abs(cv.speed||0)>0.6){
         vehicleClimbPlan=null;vehicleClimbTime=0;vehicleOnTop=null;pilotGrounded=true
       }else{
         vehicleClimbTime+=dt
         const s=sampleClimbPose(vehicleClimbPlan,vehicleClimbTime,cv)
         pilotPos.set(s.x,s.y,s.z)
         pilotYaw=s.yaw;prevPilotYaw=s.yaw;pilotVel.setScalar(0)
         pilotRig.root.visible=true
         pilotRig.root.position.copy(pilotPos)
         pilotRig.root.rotation.y=pilotYaw
         pilotRig.pose(dt,{mode:s.mode,climbPhase:s.phase,grounded:false,time,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
         novaProps.update(dt)
         if(s.done){
           if(vehicleClimbPlan.kind==='climbUp'){
             vehicleOnTop=cv;pilotGrounded=true;pilotMotionState='GROUNDED'
             notify('WASD walk on car   /   F climb down',2.4)
           }else{
             vehicleOnTop=null;pilotGrounded=true;pilotMotionState='GROUNDED'
             charPhys.reset(pilotPos.x,pilotPos.y,pilotPos.z,pilotYaw)
           }
           vehicleClimbPlan=null;vehicleClimbTime=0
         }
         return
       }
     }
     const forward=clamp((touch?.forward||pad?.forward||0)+(+pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown')),-1,1)
     const side=clamp((touch?.side||pad?.side||0)+(+pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')),-1,1)
     const wishMove=Math.abs(forward)>0.1||Math.abs(side)>0.1||pressed('Space')
     pilotRunning=pressed('ShiftLeft','ShiftRight')

     if(charPhys.isPhysicsActive){
       const physSnap=charPhys.update(dt,{
         anchorPos:pilotPos,anchorYaw:pilotYaw,vel:pilotVel,grounded:pilotGrounded,
         wishStandUp:wishMove,sampleSurface:samplePilotSurface,collideWall:collidePilotWall
       })
       pilotPos.set(physSnap.rootPos.x,physSnap.rootPos.y,physSnap.rootPos.z)
       pilotYaw=physSnap.rootYaw;prevPilotYaw=pilotYaw
       pilotVel.setScalar(0)
       pilotGrounded=physSnap.state!==CHAR_STATES.RAGDOLL
       lastPilotSurfaceId=physSnap.surface?.id||'concrete'
       impactVignette.style.opacity=String(Math.min(0.45,(physSnap.lastImpactStrength||0)*0.45).toFixed(3))
       if((physSnap.lastImpactStrength||0)>0.35)shake=Math.max(shake,physSnap.lastImpactStrength*0.032)
       novaProps.update(dt,{charPhys})
       pilotRig.root.visible=true
       pilotRig.root.position.copy(pilotPos)
       pilotRig.root.rotation.y=pilotYaw
       pilotRig.pose(dt,{speed:0,grounded:true,mode:'walk',time,surfaceId:lastPilotSurfaceId,finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color})
       pilotRig.applyPhysics(physSnap)
       return
     }

     const surfInfo=samplePilotSurface(pilotPos.x,pilotPos.z,pilotPos.y)
     const surf=surfInfo.surface
     lastPilotSurfaceId=surf.id
     const maxSpd=(pilotCrouching?2.4:pilotRunning?7.6:4.2)*(surf.moveScale??1)
     const fwd=new V(-Math.sin(yaw),0,-Math.cos(yaw))
     const lat=new V(Math.cos(yaw),0,-Math.sin(yaw))
     const wish=fwd.multiplyScalar(forward).addScaledVector(lat,side)
     if(wish.lengthSq()>1)wish.normalize()
     // Asymmetric acceleration/deceleration so stopping glides smoothly into the final footstep
     // instead of abruptly braking mid-stride.
     const hasWish=wish.lengthSq()>0.01
     const baseRate=hasWish?10.5:5.4
     const surfMult=surf.id==='mud'?0.58:surf.id==='shallowWater'?0.48:surf.id==='sand'?0.72:1.0
     const accelRate=baseRate*surfMult
     pilotVel.x=damp(pilotVel.x,wish.x*maxSpd,accelRate,dt)
     pilotVel.z=damp(pilotVel.z,wish.z*maxSpd,accelRate,dt)
     if(!hasWish&&Math.hypot(pilotVel.x,pilotVel.z)<0.04){pilotVel.x=0;pilotVel.z=0}
     // Mild downhill slope gravity assist on steep ramps/beach dunes.
     if(pilotGrounded&&surfInfo.ny<surf.slopeSlipCos){
       const slip=(1-surfInfo.ny)*9.5*dt
       pilotVel.x+=surfInfo.nx*slip;pilotVel.z+=surfInfo.nz*slip
     }
     if(pilotGrounded&&pressed('Space')){pilotVel.y=7.2*(surf.id==='mud'?0.86:1);pilotGrounded=false;pilotCrouching=false;pilotMotionState='JUMPING'}
     pilotVel.y=Math.max(-34,pilotVel.y-(surf.id==='shallowWater'?16:22)*dt)
     // Swept CCD capsule movement against Nova Coast buildings, enterable interiors, closed doors, parked vehicles, and AEGIS blocks.
     const prevX=pilotPos.x,prevZ=pilotPos.z
     const wasAirborne=!pilotGrounded,preLandVy=pilotVel.y
     // Integrate vertical velocity (moveCapsuleSwept only handles horizontal X/Z!).
     pilotPos.y+=pilotVel.y*dt
     moveCapsuleSwept(pilotPos,pilotVel,dt,{
       radius:PILOT_RADIUS,
       height:PILOT_HEIGHT,
       aabbs:pilotWorldAABBs(pilotPos.x,pilotPos.z),
       vehicles:novaVehicles.vehicles,
       ignoreVehicleId:vehicleOnTop?.id??null,
       rayWall:rayPilotWall,
       iters:4
     })
     if(!aegisPortals.isInside){
       pilotPos.x=clamp(pilotPos.x,-890,1950)
       pilotPos.z=clamp(pilotPos.z,-1230,815)
     }
     const hSpeed=Math.hypot(pilotVel.x,pilotVel.z)
     let floorInfo=samplePilotSurface(pilotPos.x,pilotPos.z,pilotPos.y)
     let floorY=floorInfo.y-(floorInfo.surface?.sink??0)
     if(vehicleOnTop){
       if(vehicleOnTop.occupied||Math.abs(vehicleOnTop.speed||0)>0.6){
         vehicleOnTop=null
       }else{
         const vm=getVehicleDeckMetrics(vehicleOnTop)
         const loc=worldToVehicleLocal(pilotPos,vehicleOnTop)
         if(Math.abs(loc.lx)>vm.halfW+0.08||Math.abs(loc.lz)>vm.halfL+0.08){
           // Smoothly climb down off the vehicle edge rather than dropping through geometry.
           vehicleClimbPlan=buildClimbDownPlan(pilotPos,vehicleOnTop,groundAt)
           vehicleClimbTime=0;pilotVel.setScalar(0);pilotGrounded=false
           sound.click()
           return
         }
         floorY=(vehicleOnTop.y??0)+surfaceHeightAtLocal(loc.lx,loc.lz,vm)
       }
     }
     if(!aegisPortals.isInside&&floorY<-1.75&&!novaCoast.isLand(pilotPos.x,pilotPos.z)){
       // Soft ocean edge: stop outward drift without snapping back.
       pilotPos.x=prevX;pilotPos.z=prevZ;pilotVel.x=0;pilotVel.z=0
     }else if(pilotPos.y<=floorY||(pilotGrounded&&pilotVel.y<=0&&pilotPos.y-floorY<=0.38)){
       if(wasAirborne&&preLandVy<-3.0){
         pilotLandTimer=clamp(Math.abs(preLandVy)*0.032,0.14,0.34)
         pilotMotionState='LANDING'
       }
       pilotPos.y=floorY;pilotVel.y=0;pilotGrounded=true
     }else if(pilotPos.y-floorY>0.38){
       pilotGrounded=false
       pilotMotionState=pilotVel.y>0.6?'JUMPING':'FALLING'
     }
     if(pilotLandTimer>0){
       pilotLandTimer=Math.max(0,pilotLandTimer-dt)
       if(pilotLandTimer<=0&&pilotGrounded)pilotMotionState='GROUNDED'
     }else if(pilotGrounded){
       pilotMotionState='GROUNDED'
     }
     // Subtle water/sand/mud contact splashes while briskly moving.
     wadeSplashCD-=dt
     if(pilotGrounded&&hSpeed>2.0&&wadeSplashCD<=0&&(floorInfo.surface.id==='shallowWater'||floorInfo.surface.id==='mud'||floorInfo.surface.id==='sand')){
       wadeSplashCD=pilotRunning?0.16:0.28
       novaProps.emitBurst(pilotPos.x,pilotPos.y+0.04,pilotPos.z,floorInfo.surface,hSpeed*0.18)
     }
     if(hSpeed>0.16){
       const wantYaw=Math.atan2(-pilotVel.x,-pilotVel.z)
       const dy=Math.atan2(Math.sin(wantYaw-pilotYaw),Math.cos(wantYaw-pilotYaw))
       pilotYaw+=dy*(1-Math.exp(-dt*12))
       pilotTurnRate=Math.abs(Math.atan2(Math.sin(pilotYaw-prevPilotYaw),Math.cos(pilotYaw-prevPilotYaw))/Math.max(dt,0.008))
       prevPilotYaw=pilotYaw
       // Sharp high-speed turn on slick mud triggers realistic balance stumble!
       if(pilotGrounded&&pilotRunning&&floorInfo.surface.id==='mud'&&pilotTurnRate>4.8&&hSpeed>3.6&&charPhys.state===CHAR_STATES.NORMAL){
         charPhys.triggerStumble(pilotVel.x/hSpeed,pilotVel.z/hSpeed,0.68)
       }
     }else{
       pilotTurnRate=damp(pilotTurnRate,0,10,dt)
     }
     // Two-way prop interaction before physics sync so bumps feel snappy & alive.
     novaProps.update(dt,{walkerPos:pilotPos,walkerVel:pilotVel})
     const physSnap=charPhys.update(dt,{
       anchorPos:pilotPos,anchorYaw:pilotYaw,vel:pilotVel,grounded:pilotGrounded,
       wishStandUp:wishMove,sampleSurface:samplePilotSurface,collideWall:collidePilotWall
     })
     impactVignette.style.opacity=String(Math.min(0.45,(physSnap.lastImpactStrength||0)*0.45).toFixed(3))
     const slopePitch=clamp((floorInfo.nx*(-Math.sin(pilotYaw))+floorInfo.nz*(-Math.cos(pilotYaw)))*1.4,-0.35,0.35)
     pilotRig.root.visible=true
     pilotRig.root.position.copy(pilotPos)
     pilotRig.root.rotation.y=pilotYaw
     pilotRig.pose(dt,{
       mode:doorReachTimer>0?'doorReach':pilotCrouching?'crouch':'walk',
       speed:hSpeed,running:pilotRunning&&!pilotCrouching,grounded:pilotGrounded,time,turnRate:pilotTurnRate,
       stumble:physSnap.stumbleStrength,surfaceId:floorInfo.surface.id,slopePitch,vy:pilotVel.y,
       landing:pilotLandTimer>0?clamp(pilotLandTimer/0.26,0,1):0,
       finish:finishes[suitSM.anchor.suitIndex]??finishes[suit],accent:kit.color
     })
     if(physSnap.ragdollBlend>0.005)pilotRig.applyPhysics(physSnap)
     return
   }
   novaProps.update(dt)
   if(actions.dead){
     const y=groundAt(pos.x,pos.z)+.021
     if(pos.y>y+.01){
       vel.y=Math.max(-48,vel.y-31*dt)
       const h=trace(eye(),down,1.05-vel.y*dt,.1,true)
       if(h){pos.y=Math.max(h.point.y+.024,y);vel.y=0}
       else pos.y=Math.max(y,pos.y+vel.y*dt)
     }
     return
   }
   const priorAir=flying||!landed,fall=vel.y,approachSpeed=Math.hypot(vel.x,vel.z)
   let side=touch.side||pad.side||(+pressed('KeyD')-pressed('KeyA')),forward=touch.forward||pad.forward||(+pressed('KeyW')-pressed('KeyS'))
   acro.update(dt,flying&&!diving)
   if(acro.name&&actions.busy)acro.cancel()
   if(acro.near)wallKick(side)
   const climb=+pressed('Space')-pressed('KeyC','ControlLeft')
   const look=+pressed('ArrowLeft')-pressed('ArrowRight')
   yaw+=look*dt*1.96+aero.reversal(dt)
   pitch=clamp(pitch+(+pressed('ArrowUp')-pressed('ArrowDown'))*dt*1.46,-1.43,1.43)
   // The approach pad and the tunnel share a centerline. Arm on foot,
   // including after flying in from the river or landing on the open pad.
   const onDeck=!flying&&Math.abs(pos.x-deck.x)<4.4&&pos.z<=deck.apron&&pos.z>deck.exit&&Math.abs(pos.y-deck.top-.17)<.22
   if(onDeck&&hitCount&&time>=nextPadCheck)checkPad()
   if(!onDeck||Math.cos(yaw)<.68||!padOpen)launchAssist=false
   else if(!launchAssist&&landed&&pos.z>deck.lift&&Math.cos(yaw)>.86&&checkPad()){
     launchAssist=true;hints=0
     notify(hintFor(launchTip,psLaunch,padLaunch),3.4)
   }
   // Straight sprint pulls a slightly off-axis landing onto the centerline.
   // Strafing, aiming and manual turns keep full control.
   const runIn=launchAssist&&landed&&forward>.1&&Math.cos(yaw)>.86&&pressed('ShiftLeft','ShiftRight')&&!actions.busy&&!rmb&&!lmb&&Math.abs(side)<.25&&!look
   // Load against planted boots. Cancelling either key cancels the impulse.
   if(!runIn||climb!==0)deckLoad=0
   if(runIn&&climb===0){
     deckLoad=Math.min(1,deckLoad+dt/.43)
     forward=0
     const center=clamp(Math.atan2(pos.x-deck.x,5),-.45,.45)
     yaw+=Math.atan2(Math.sin(center-yaw),Math.cos(center-yaw))*(1-Math.exp(-dt*12))
     pitch=damp(pitch,.025,7,dt)
     if(deckLoad>=1){
       flying=true;landed=launchAssist=false;preload=deckLoad=0
       forward=1;opening=1;launchAge=0
       vel.copy(direction(yaw,.125)).multiplyScalar(Math.min(kit.boost,54))
       pos.y+=.045
       aero.ignition(pos,heading,vel,suit?kit.color:null)
       notify('Airborne',.78)
     }
   }
   heading.copy(direction(yaw,pitch));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
   if(flying)preload=0
   const rolling=actions.state.action==='backroll'
   if(rolling&&!rollPulse&&actions.state.phase>.079){
     rollPulse=true
     fx.flash(eye(),kit.color,3.8,.12);shake=Math.max(shake,.047)
   }
   if(!rolling)rollPulse=false
   if((climb>0||preload>0)&&!flying&&!rolling){
     preload+=dt
     if(preload>=.115||!landed&&preload<.02){
       const pushed=landed&&!launchAssist
       actions.startAction('launch');flying=true;landed=false;vel.y=10;preload=0
       if(pushed)depart(forward)
       if(vel.y>0)pos.y+=.035
     }
   }
   // Ranged attacks own the arms. Keep steering and the flight motor live.
   const fast=pressed('ShiftLeft','ShiftRight')&&(!actions.busy||actions.rangedFire)
   sprint=damp(sprint,+(!flying&&fast),10,dt)
   if(climb>0)diving=false
   const skid=pressed('AltLeft','AltRight')
   aero.update(dt,flying&&!diving,skid,vel)
   const burning=flying&&((fast&&!lockedOut&&!skid)||aero.dash)&&!diving
   if(!flying||diving||acro.name||actions.busy&&!actions.rangedFire) aero.levelBank(dt)
   else aero.steer(dt,burning&&!lmb,side||-look,-turn,vel.length())
   if(burning&&!forward&&!side&&!climb)forward=1
   aero.trim(dt,!forward&&!climb&&!side&&!burning&&!lmb&&!rmb&&!actions.busy,skid,vel,lateral,heading,flying&&!diving)
   if(!wasBoost&&burning&&!aero.dash&&opening<.6)aero.ignition(pos,heading,vel,suit?kit.color:null)
   wasBoost=burning
   power=clamp(power+(burning?-kit.charge:.245)*dt,0,1)
   if(suit===1&&flying&&!burning&&vel.length()>32)power=Math.min(1,power+.44*dt)
   if(power===0)lockedOut=true
   if(power>.28)lockedOut=false
   boost=damp(boost,+burning,burning?9:5,dt)
   turn=damp(turn,0,7,dt)
   bank=damp(bank,(turn-side*.39+look*.37)*(flying?1:.18),7,dt)
   let dest=direction(yaw,flying?pitch:0).multiplyScalar(forward).addScaledVector(lateral,side*.96)
   if(flying)dest.y+=climb*.93
   if(dest.lengthSq()>1)dest.normalize()
   const speed=flying?(burning?kit.boost:kit.cruise):(fast?kit.sprint:kit.run)*(forward<0?.72:1)
   dest.multiplyScalar(speed)
   // Spread wings conserve forward speed. A turn, brake, landing or losing
   // forward input lets the pilot stop normally. No thrust is added at rest.
   wingCarry=false
   if(kit.carry&&flying&&!burning&&forward>0&&!climb&&!skid&&!diving&&!aero.busy&&!acro.name&&!gear.latched&&(!actions.busy||actions.rangedFire)){
     const extra=Math.min(kit.boost,vel.dot(heading))-kit.cruise
     if(extra>0){
       dest.addScaledVector(heading,extra*kit.carry)
       wingCarry=extra>3
     }
   }
   actions.move(dest,dt)
   if(gear.latched&&(!flying||diving||acro.name||actions.holding||actions.busy&&!actions.rangedFire))gear.release()
   if(diving)vel.set(0,-91,0)
   else if(flying){
     if(gear.latched){
       // Retain lateral momentum, allow steering around building corners.
       vel.lerp(dest,1-Math.exp(-dt*1.84))
       gear.pull(dt)
     }else if(!acro.move(dt,vel,dest)&&!aero.move(dt,vel,dest,burning)){
       if(boostLift>0&&climb>=0)dest.y=Math.max(dest.y,8.5*boostLift/.22)
       vel.lerp(dest,1-Math.exp(-dt*(burning?kit.throttle:dest.lengthSq()<.01?6.6:5.8)))
     }
   }
   else{
     vel.x=damp(vel.x,dest.x,15,dt);vel.z=damp(vel.z,dest.z,15,dt)
     vel.y=Math.max(-68,vel.y-34*dt)
   }
   boostLift=Math.max(0,boostLift-dt)
   landed=false
   const delta=vel.clone().multiplyScalar(dt)
   if(delta.lengthSq()>1e-10){
     let v=delta.clone().normalize(),len=delta.length(),impact
     // Three vertical samples keep the boots and torso out of intact floors.
     for(const y of [.39,.975,1.56]){
       const check=trace(pos.clone().addScaledVector(up,y),v,len+.004,.38,false,true)
       if(check&&(!impact||impact.distance>check.distance))impact=check
     }
     // Passive contact must never call breakAt or erase a load-bearing cell.
     // The capsule still slides along the tangent even with boost held.
     if(!impact)pos.add(delta)
     else{
       const moved=Math.max(0,impact.distance-.009)
       pos.addScaledVector(v,moved)
       if(impact.normal.y>.7&&vel.y<0){
         landed=true
         if((climb<=0||!flying)&&!diving){
           flying=false
           if(acro.name)acro.cancel()
           if(vel.y< -17){shake=.11;sound.impact()}
         }
       }
       const n=impact.normal,into=Math.min(0,vel.dot(n))
       vel.addScaledVector(n,-into)
       // Static friction on a rolling deck. Do not accumulate a sideways
       // component from gravity while the pilot has no movement input.
       if(impact.vessel&&landed&&!flying&&!side&&!forward&&vel.lengthSq()<.36)vel.setScalar(0)
       if(flying&&!diving&&into<0){
         acro.contact(n,vel,lateral,-into)
         if(acro.name&&Math.abs(n.y)>.39)acro.cancel()
         if(Math.abs(n.y)<.64){
           aero.collide()
           if(-into>8&&ramDelay<=0){
             if(impact.building)blocks.scuff?.(impact,-into,.38)
             fx.scuff(impact.point,v)
             sound.impact(false,'scrape')
             shake=Math.max(shake,Math.min(.11,-into*.0014))
             ramDelay=.37;braceTimer=.191
             vel.addScaledVector(n,Math.min(-into*.13,9))
           }
           wallKick(side)
         }
       }
       const slide=vel.clone().multiplyScalar(dt*(1-Math.min(1,moved/len)))
       if(slide.lengthSq()>.000001){
         const travel=slide.length(),d=slide.normalize()
         let edge=null
         for(const y of [.39,.975,1.56]){
           const hit=trace(pos.clone().addScaledVector(up,y),d,travel,.38,false,true)
           if(hit&&(!edge||hit.distance<edge.distance))edge=hit
         }
         pos.addScaledVector(d,edge?Math.max(0,edge.distance-.008):travel)
       }
     }
   }
   // Enforce solid collision against ALL Nova Coast buildings, enterable interiors,
   // shipping containers, and vehicles while suited so the armor stops right in front.
   const suitColHit=resolveCapsuleAt(pos,vel,{
     radius:0.42,
     height:1.90,
     aabbs:pilotWorldAABBs(pos.x,pos.z),
     vehicles:novaVehicles.vehicles,
     iters:4,
   })
   if(suitColHit&&!flying){
     const vn=vel.x*suitColHit.nx+vel.z*suitColHit.nz
     if(vn<0){vel.x-=suitColHit.nx*vn;vel.z-=suitColHit.nz*vn}
   }
   // A resting boot can still be closer to a roof than the collision
   // margin while gravity moves it less than a millimetre per tick. Test
   // support directly, including the first frame of a backward step.
   if(!landed&&!flying&&!priorAir&&vel.y<=0&&vel.y> -1.05){
     const under=trace(pos.clone().addScaledVector(up,.39),down,.042,.38,false,true)
     if(under&&under.normal.y>.7){
       pos.y+=.029-under.distance
       vel.y=0;landed=true
     }
   }
   if(carrier.hover(pos,vel)||invasion.reject(pos,vel)){
     flying=true;landed=diving=false;preload=deckLoad=0
     if(acro.name)acro.cancel()
   }
   let floor=groundAt(pos.x,pos.z)
   if(diving&&(landed||pos.y<=floor+.03)){
     diving=false;vel.setScalar(0);pos.y=Math.max(floor+.08,pos.y)
     const p=eye(),r=12*kit.damage
     if(breakAt(p,r,down.clone()))debris.hit(p,up,1.7,true)
     actions.startAction('slam')
     if(actions.incidents.active)actions.incidents.area(p,r,100*kit.damage,down,'slam')
     fx.wave(p,r);fx.hit(p,up,2);sound.impact(true)
     shake=.32;glare=1;shockCD=3.6;flying=true
     floor=groundAt(pos.x,pos.z)
   }
   if(pos.y<=floor+.035){
     if(vel.y< -14&&city.ground(pos.x,pos.z)===0){shake=.09;sound.impact()}
     pos.y=floor+.021;vel.y=Math.max(0,vel.y)
     if(!novaCoast.isLand(pos.x,pos.z)&&land.ground.isWater(pos.x,pos.z)){pos.y=Math.max(pos.y,floor+.2);flying=true}
     else if(climb<=0||rolling||preload>0){
       flying=false;landed=true
       if(acro.name)acro.cancel()
     }
   }
   if(pos.y>CEILING){pos.y=CEILING;vel.y=Math.min(0,vel.y)}
   if(pos.x<-895||pos.x>1960||pos.z>895||pos.z< -1311){
     pos.x=clamp(pos.x,-895,1960);pos.z=clamp(pos.z,-1311,895)
     notify('City limits   /   R to return',1.4)
   }
   suitSM.syncFlight(flying,landed)
   // Immediately shut off boosters, ignition glow, and speed lines on touchdown.
   if(landed&&!flying){boost=0;boostLift=0;wasBoost=false;opening=0}
   const justLanded=landed&&!flying&&priorAir
   if(justLanded)landingAlertTimer=2.0
   if(landingAlertTimer>0)landingAlertTimer=Math.max(0,landingAlertTimer-dt)
   aim=damp(aim,+rmb,13,dt)
   const raised=((lmb||rmb||queuedShot)&&actions.canFire)||(rupture&&rupture.age<.5)
   fire=damp(fire,raised?1:0,raised?42:9,dt)
   landing=damp(landing,0,6,dt)
   if(justLanded&&!diving){
     const dustStrength=clamp(.42+Math.max(0,-fall)*.055,.42,1.35)
     fx.dust(pos,dustStrength)
   }
   if(landed&&priorAir&&fall<-3){
     if(fall< -8)alarm(pos,clamp(11-fall*.61,16,42))
     if(suit===2&&fall< -17){
       fx.wave(pos,11);sound.combat('absorb')
       actions.incidents.area(pos,9,28,up)
       city.gust(pos,10)
     }
     landing=clamp(-fall*.06,0,1)
     boostLift=0
   }
   // A shallow, fast arrival transfers momentum into a two-foot skid.
   // Pick the leading leg from lateral travel and keep it through recovery.
   const glideAllowed=actions.state.action==='idle'&&!lmb&&!rmb&&!diving
   if(priorAir&&landed&&!flying&&fall< -3&&approachSpeed>11&&glideAllowed){
     glideAge=0;glideSide=vel.dot(lateral)<-.7?-1:1
     shake=Math.max(shake,.063);alarm(pos,16)
   }
   let setup=0
   if(flying&&fall< -4&&approachSpeed>11&&glideAllowed){
     const dist=-fall*.345
     const floor=trace(eye(),down,dist+1.04,0,true)
     if(floor&&floor.normal.y>.65)setup=1-T.MathUtils.smoothstep(floor.distance-1.03,0,dist)
   }
   glidePrep=damp(glidePrep,setup,setup>glidePrep?22:14,dt)
   if(!glideAllowed||!landed||flying||climb>0)glideAge=2
   glideAge+=dt
   const driving=forward||side
   const skidWeight=1-T.MathUtils.smoothstep(glideAge,driving?.12:.31,driving?.339:.652)
   glidePose=damp(glidePose,skidWeight,skidWeight>glidePose?33:glideAllowed?18:35,dt)
   // C or free fall can end in a planted landing. No action lock: the
   // first run, flight or attack input releases the pose immediately.
   if(landed&&!flying&&priorAir&&fall<-17&&Math.hypot(vel.x,vel.z)<7&&actions.state.action==='idle'&&climb<=0){
     impactAge=0;shake=Math.max(shake,.095)
     fx.shatter(pos.clone().addScaledVector(up,.17),up)
   }
   impactAge+=dt
   const interrupt=!landed||flying||side||forward||climb>0||preload||actions.state.action!=='idle'||lmb||rmb
   if(interrupt)impactAge=2
   const plant=T.MathUtils.smoothstep(impactAge,0,.117)*(1-T.MathUtils.smoothstep(impactAge,.41,.921))
   kneel=interrupt?damp(kneel,0,32,dt):plant
   let reach=0
   if(flying&&!diving&&vel.y< -11&&Math.hypot(vel.x,vel.z)<7&&actions.state.action==='idle'){
     const dist=-vel.y*.37
     const ground=trace(eye(),down,dist+1.04,0,true)
     if(ground&&ground.normal.y>.65)reach=1-T.MathUtils.smoothstep(ground.distance-1.03,0,dist)
   }
   flare=damp(flare,reach,reach>flare?25:14,dt)
   const current=vel.length()
   braceTimer=Math.max(0,braceTimer-dt)
   const braced=braceTimer>0
   // The wings bleed speed in level flight. Do not interpret that drag
   // as an air brake while W is still held or the pilot pitches up.
   const trim=braced||wingCarry
   braking=damp(braking,trim?0:clamp((lastSpeed-current)/dt/160,0,1),trim?24:7,dt)
   strafe=damp(strafe,side,9,dt);lastSpeed=current
   shotDelay-=dt;ramDelay-=dt;shockCD-=dt;ramTargetCD-=dt
   if(burning&&actions.incidents.active&&ramTargetCD<=0&&current>33){
     const n=actions.incidents.area(eye(),2.15,78*kit.damage,heading,'ram')
     if(n){ramTargetCD=.23;fx.wave(eye(),3.2);sound.combat('hit');shake=.13}
   }
 }
 function pose(dt){
   hero.root.position.copy(pos);hero.root.rotation.y=yaw;hero.root.rotation.x=0
   if(mode==='home'){
     hero.root.position.set(0,.028,0)
     hero.root.rotation.y=displayYaw+.045*Math.sin(time*.47)+.18*poseFlash
     if(suitTime>=0){
       suitTime+=dt
       while(latchIndex<latches.length&&suitTime>=latches[latchIndex])sound.latch(latchIndex++)
       if(suitTime>=assemblyDuration)lockSuit()
     }
     hero.update(dt,{time,suit,showcase:true,inspection:zoom,fly:1,assembly:suitTime})
     return
   }
   if(suitSM.state===SUIT_STATES.GROUNDED_SUMMON){
     const a=suitSM.anchor
     const showOpenShell=suitSM.transitionTime>=GROUNDED_SUMMON_FLY_DURATION
     hero.root.visible=showOpenShell
     if(showOpenShell){
       hero.root.position.set(a.x,a.y,a.z)
       hero.root.rotation.y=a.yaw
       hero.update(dt,{time,suit:a.suitIndex,fly:0,grounded:true,run:0,speed:0,assembly:-1,assemblyOpen:a.openTime})
     }
     shade.visible=false
     return
   }
   if(suitSM.state===SUIT_STATES.EXITING||suitSM.state===SUIT_STATES.UNSUITED||suitSM.state===SUIT_STATES.DRIVING){
     const a=suitSM.anchor
     hero.root.visible=a.exists&&!a.occupied
     hero.root.position.set(a.x,a.y,a.z)
     hero.root.rotation.y=a.yaw
     if(hero.root.visible)hero.update(dt,{time,suit:a.suitIndex,fly:0,grounded:true,run:0,speed:0,assembly:-1,assemblyOpen:a.openTime})
     shade.visible=false
     return
   }
   if(suitSM.state===SUIT_STATES.AIRBORNE_DEPLOYMENT){
     const a=suitSM.anchor
     const asmT=suitSM.deployAssembleTime
     const takeoffP=suitSM.deployTakeoffProgress
     hero.root.visible=asmT>=0
     hero.root.position.copy(pos)
     hero.root.rotation.y=yaw
     if(asmT>=0){
       const floorY=supportY(pos.x,pos.z,pos.y)
       const heightAbove=pos.y-floorY
       const lockFire=T.MathUtils.smoothstep(asmT,2.08,2.90)
       const proxFire=heightAbove<5.0&&deployVel.y<0?T.MathUtils.smoothstep(5.0,0.8,heightAbove):0
       const deployFire=Math.max(lockFire,proxFire)*(1-T.MathUtils.smoothstep(takeoffP,0.25,1.0))
       const deployStand=T.MathUtils.smoothstep(asmT,2.18,3.00)
       hero.update(dt,{
         time,suit:a.suitIndex,fly:1,grounded:false,run:0,
         speed:Math.max(8,takeoffP*24),boost:deployFire*0.72,
         pitch:-0.12+takeoffP*0.36,
         assembly:-1,assemblyOpen:-1,assemblyClose:-1,
         assemblyDeploy:asmT,deployTakeoff:takeoffP,
         deployFire,deployStand
       })
     }
     shade.visible=false
     return
   }
   if(suitSM.state===SUIT_STATES.ENTERING){
     const a=suitSM.anchor,suitT=suitSM.enterSuitTime
     hero.root.visible=true
     hero.root.position.set(a.x,a.y,a.z)
     hero.root.rotation.y=a.yaw
     if(suitT<0){
       hero.update(dt,{time,suit:a.suitIndex,fly:0,grounded:true,run:0,speed:0,assembly:-1,assemblyOpen:a.openTime,assemblyClose:-1})
     }else{
       hero.update(dt,{time,suit:a.suitIndex,fly:0,grounded:true,run:0,speed:0,assembly:-1,assemblyOpen:-1,assemblyClose:suitT})
     }
     shade.visible=false
     return
   }
   // Arm the wrist before emitting the bolt. Keep a short tap until contact.
   if((lmb||queuedShot)&&!rmb&&shotDelay<=0&&actions.canFire&&!winding&&mode==='play'){
     sound.prime(hand%2);actions.startAction('pulse');winding=queuedShot=true;shotDelay=.051
   }
   tracking=damp(tracking,+launchAssist,launchAssist?6:3.7,dt)
   opening=Math.max(0,opening-dt*1.52)
   launchAge=Math.min(5,launchAge+dt)
   const clearRun=flying&&vel.z< -16&&Math.abs(pos.x-deck.x)<4.4&&pos.y>deck.top&&pos.y<deck.top+8.9&&launchAge<2.6
   const funnel=clearRun?T.MathUtils.smoothstep(pos.z,deck.exit-5,deck.exit+61)*T.MathUtils.smoothstep(launchAge,.12,.362):0
   launchChase=damp(launchChase,funnel,funnel>launchChase?14:7.8,dt)
   const gate=deck.exit-pos.z
   const aperture=clearRun&&Math.cos(yaw)>.86?T.MathUtils.smoothstep(gate,-18,6)*(1-T.MathUtils.smoothstep(gate,8,55)):0
   scene.userData.inTunnel=Math.abs(pos.x-deck.x)<4.4&&pos.y>=deck.top-1&&pos.y<deck.top+8.9&&pos.z>deck.exit+10&&pos.z<deck.end
   scene.userData.sunAdapt=damp(scene.userData.sunAdapt||0,aperture,aperture>.05?17:6,dt)
   let contactSoon=braceTimer>0&&flying
   if(!contactSoon&&wasBoost&&vel.lengthSq()>32*32){
     const dir=vel.clone().normalize(),obstacle=blocks.ray(eye(),dir,vel.length()*.15+.48,.24)
     contactSoon=!!obstacle&&obstacle.normal.dot(dir)<-.28
   }
   brace=damp(brace,+contactSoon,contactSoon?25:10,dt)
   const run=clamp(Math.hypot(vel.x,vel.z)/7,0,1)
   const actualPitch=vel.length()>4?Math.asin(clamp(vel.y/vel.length(),-1,1)):pitch
   const ready=tracking*(1-T.MathUtils.smoothstep(vel.length(),.2,6)*(1-sprint))*(1-T.MathUtils.smoothstep(deck.spawnZ-pos.z,2,9))
   const windup=0
   const runwayBound=0
   const cover=tracking*(1-T.MathUtils.smoothstep(deck.spawnZ-pos.z,32,49))
   roofTone=cover
   const flatSpeed=Math.hypot(vel.x,vel.z)
   const ranged=['idle','pulse','beam','flame'].includes(actions.state.action)
   const freeFlight=flying&&!acro.name&&!aero.busy&&aero.drift<.15&&(!actions.busy||ranged)
   const freeLook=freeFlight&&flatSpeed>5
   const desiredYaw=freeLook?Math.atan2(-vel.dot(lateral),-vel.x*Math.sin(yaw)-vel.z*Math.cos(yaw)):0
   if(!flying||flatSpeed<1)flightAngle=0
   else flightAngle+=Math.atan2(Math.sin(desiredYaw-flightAngle),Math.cos(desiredYaw-flightAngle))*(1-Math.exp(-dt*12))
   flightAngle=Math.atan2(Math.sin(flightAngle),Math.cos(flightAngle))
   const circuit=acro.name==='Vertical loop',screw=acro.name==='Corkscrew'
   aero.front.move(dt,pos,heading)
   hero.update(dt,{time,transport:port.carry,deckLoad,deckAge:launchAge,kneel,flare,skate:glidePose,skateSide:glideSide,skatePrep:glidePrep,ready,windup,runwayBound,launchChase,
     glideWing:clearRun?T.MathUtils.smoothstep(launchAge,.04,.22)*(1-T.MathUtils.smoothstep(gate,8,66))*
       (1-.764*T.MathUtils.smoothstep(launchAge,.27,.54)*(1-T.MathUtils.smoothstep(gate,-64,-16))):0,
     cover,ignition:opening,chargeLift:Math.max(deckLoad*.62,Math.min(1,preload/.105)),arrest:aero.settle,brakeAge:aero.phase,carve:aero.carve,slip:aero.slip,surge:aero.front.gain,speed:vel.length(),
     shotDelay,winding,twinPulse:suit===11&&((winding?hand+1:hand)%3===0),shieldLife:gear.shieldLife,tetherTarget:gear.target,pathPitch:freeFlight&&ranged?actualPitch:undefined,sightPitch:pitch,
      pathYaw:flightAngle,loop:acro.loop,cork:acro.cork,wallKick:acro.kick,liftBurst:boostLift/.22,
     run:landed?run:0,fly:+flying,boost,bank,aim,fire,pitch:circuit||screw?0:fire>.1||['chest','salvo','beam','flame'].includes(actions.state.action)?pitch:actualPitch,suit,
     ...actions.state,breach:brace,grounded:landed,sprint,turn,vy:vel.y,hand:winding?hand%2:Math.max(0,hand-1)%2,
     strafe,brake:braking,land:Math.max(landing,preload*.36*8),drift:aero.drift,roll:aero.roll,flip:aero.flip,spring:aero.rebound,dive:+diving,vertical:clamp(vel.y/20,-1,1)})
   if(preload>0){
     for(const foot of hero.feet){
       const sole=foot.getWorldPosition(new V());sole.y+=.076
       fx.flash(sole,kit.color,.52+5.1*preload,.061)
     }
   }
   if(mode!=='home')contact()
   scuff-=dt
   if(glideAge<.32&&scuff<=0&&vel.lengthSq()>6){
     scuff=.042
     fx.scuff(hero.feet[glideSide>0?0:1].getWorldPosition(new V()),vel)
   }
 }
 function moveIsRanged(action){return ['pulse','beam','chest','salvo','flame','sweep','fracture','lift','carry','throw','airdrop'].includes(action)}
 function cameraFrame(dt){
   if(mode==='home'){
     zoom=damp(zoom,zoomTarget,8,dt);poseFlash=damp(poseFlash,0,5,dt)
     bay.update(camera,time,zoom,dt)
     return
   }else if(suitSM.state===SUIT_STATES.AIRBORNE_DEPLOYMENT){
     const takeoffP=suitSM.deployTakeoffProgress
     const dStage=suitSM.deployStage
     deployCamBlend=damp(deployCamBlend,1,4.5,dt)
     // Stage-aware heroic framing: rear-3/4 for back/shoulders -> flank arc for chest/arms/legs -> close front-3/4 for helmet lock -> chase for takeoff.
     let goalOrbit=0.82,goalDist=4.8,goalElev=0.62,goalFov=56
     if(dStage==='prep'){goalOrbit=0.72;goalDist=4.5;goalElev=0.45;goalFov=55}
     else if(dStage==='back'||dStage==='shoulders'){goalOrbit=2.35;goalDist=4.7;goalElev=0.85;goalFov=56}
     else if(dStage==='chest'||dStage==='arms'){goalOrbit=1.12;goalDist=4.9;goalElev=0.68;goalFov=57}
     else if(dStage==='waist'||dStage==='legs'){goalOrbit=1.45;goalDist=5.2;goalElev=0.58;goalFov=58}
     else if(dStage==='helmet'||dStage==='locking'){goalOrbit=0.58;goalDist=3.8;goalElev=0.62;goalFov=52}
     else if(dStage==='takeoff'){goalOrbit=0.10;goalDist=4.4;goalElev=1.28;goalFov=64}
     const orbitA=T.MathUtils.lerp(goalOrbit,0.10,takeoffP)
     const dist=T.MathUtils.lerp(goalDist,4.4,takeoffP)
     const elev=T.MathUtils.lerp(goalElev,1.28,takeoffP)
     const base=pos.clone().addScaledVector(up,1.12)
     const ang=yaw+orbitA
     const offsetVec=new V(Math.sin(ang)*dist,elev,Math.cos(ang)*dist)
     const camTarget=base.clone().add(offsetVec)
     camTarget.y=Math.max(camTarget.y,supportY(camTarget.x,camTarget.z,pos.y)+0.45)
     const wall=trace(base,offsetVec.clone().normalize(),offsetVec.length(),0.18,true)
     if(wall)camTarget.copy(base).addScaledVector(offsetVec.clone().normalize(),Math.max(0.8,wall.distance-0.14))
     camera.position.lerp(camTarget,1-Math.exp(-dt*(3.6+deployCamBlend*2.4)))
     camera.lookAt(base)
     camera.fov=damp(camera.fov,T.MathUtils.lerp(goalFov,64,takeoffP),4.8,dt)
     camera.updateProjectionMatrix();camera.updateMatrixWorld()
     return
   }else if(suitSM.state===SUIT_STATES.GROUNDED_SUMMON){
     // Smoothly frame both the standing pilot and incoming Mark VII compressed pod!
     const look=new V(
       (pilotPos.x+suitSM.anchor.x)*0.5,
       pilotPos.y+1.25,
       (pilotPos.z+suitSM.anchor.z)*0.5,
     )
     const back=direction(yaw,pitch).multiplyScalar(-4.9)
     const camTarget=look.clone().add(back)
     camTarget.y=Math.max(camTarget.y,supportY(camTarget.x,camTarget.z,pilotPos.y)+0.65)
     camera.position.lerp(camTarget,1-Math.exp(-dt*7))
     camera.lookAt(look)
     camera.fov=damp(camera.fov,62,6,dt)
     camera.updateProjectionMatrix();camera.updateMatrixWorld()
     return
   }else if(suitSM.state===SUIT_STATES.EXITING||suitSM.state===SUIT_STATES.ENTERING){
     // Keep the exact same camera angle and environment — smoothly track the
     // same pilot stepping out of and back into the open armor shell.
     const focus=suitSM.state===SUIT_STATES.EXITING&&suitSM.transitionTime>=0.52?pilotPos:pilotRig.root.visible?pilotPos:new V(suitSM.anchor.x,suitSM.anchor.y,suitSM.anchor.z)
     const base=focus.clone().addScaledVector(up,1.58)
     const back=direction(yaw,pitch).multiplyScalar(-3.8)
     const camTarget=base.clone().add(back)
     camTarget.y=Math.max(camTarget.y,supportY(camTarget.x,camTarget.z,focus.y)+0.35)
     const wall=trace(base,back.clone().normalize(),back.length(),0.18,true)
     if(wall)camTarget.copy(base).addScaledVector(back.clone().normalize(),Math.max(0.4,wall.distance-0.12))
     camera.position.lerp(camTarget,1-Math.exp(-dt*10))
     camera.rotation.set(pitch,yaw,0,'YXZ')
     camera.fov=damp(camera.fov,58,7,dt)
     hero.root.visible=true
     camera.updateProjectionMatrix();camera.updateMatrixWorld()
     return
   }else if(suitSM.state===SUIT_STATES.UNSUITED){
     let focusY=pilotPos.y+1.58,focusX=pilotPos.x,focusZ=pilotPos.z
     if(charPhys.isPhysicsActive){
       const com=charPhys.getSnapshot().com
       focusX=com.x;focusY=Math.max(pilotPos.y+0.78,com.y+0.56);focusZ=com.z
     }
     const base=new V(focusX,focusY,focusZ)
     const back=direction(yaw,pitch).multiplyScalar(charPhys.isPhysicsActive?-4.2:-3.8)
     const camTarget=base.clone().add(back)
     camTarget.y=Math.max(camTarget.y,supportY(camTarget.x,camTarget.z,pilotPos.y)+0.35)
     const wall=trace(base,back.clone().normalize(),back.length(),0.18,true)
     if(wall)camTarget.copy(base).addScaledVector(back.clone().normalize(),Math.max(0.4,wall.distance-0.12))
     camera.position.lerp(camTarget,1-Math.exp(-dt*(charPhys.isPhysicsActive?8.5:12)))
     camera.rotation.set(pitch,yaw,0,'YXZ')
     camera.fov=damp(camera.fov,pilotRunning?64:58,7,dt)
     hero.root.visible=true
     camera.updateProjectionMatrix();camera.updateMatrixWorld()
     return
   }else if(suitSM.state===SUIT_STATES.DRIVING&&activeVehicle){
     const v=activeVehicle
     const back=new V(Math.sin(v.yaw),0,Math.cos(v.yaw))
     const camTarget=new V(v.x,v.y+2.35,v.z).addScaledVector(back,6.2)
     camTarget.y=Math.max(camTarget.y,groundAt(camTarget.x,camTarget.z)+0.6)
     camera.position.lerp(camTarget,1-Math.exp(-dt*9))
     camera.lookAt(v.x,v.y+1.15,v.z)
     camera.fov=damp(camera.fov,60+Math.min(12,Math.abs(v.speed)*0.45),6,dt)
     hero.root.visible=true
     camera.updateProjectionMatrix();camera.updateMatrixWorld()
     return
   }else if(suitSM.helmetView&&suitSM.inSuit){
     helmetCamBlend=damp(helmetCamBlend,1,10,dt)
     const bob=landed?Math.sin(time*9)*0.015*Math.min(1,Math.hypot(vel.x,vel.z)/5):0
     _hlmEye.set(pos.x,pos.y+1.62+bob,pos.z)
     camera.position.lerp(_hlmEye,helmetCamBlend>0.98?1:1-Math.exp(-dt*14))
     camera.rotation.set(pitch,yaw,bank*0.08,'YXZ')
     camera.fov=damp(camera.fov,72+boost*8,8,dt)
     hero.root.visible=helmetCamBlend<0.72
     camera.updateProjectionMatrix();camera.updateMatrixWorld()
     return
   }else{
     helmetCamBlend=helmetCamBlend>0.002?damp(helmetCamBlend,0,12,dt):0
     hero.root.visible=true
     const skill=actions.state,core=skill.action==='chest'?Math.sin(skill.phase*Math.PI):0
     const fight=skill.stance
     const sweepView=skill.action==='sweep'?T.MathUtils.smoothstep(skill.phase,.11,.38)*(1-T.MathUtils.smoothstep(skill.phase,.722,1)):0
     rollView=damp(rollView,skill.action==='backroll'?Math.sin(skill.phase*Math.PI):0,11,dt)
     if(skill.action==='airdrop')dropView=skill.phase*.94
     else dropView=Math.min(2,dropView+dt*(lmb||rmb||!flying||skill.action!=='idle'?3:1))
     const arch=T.MathUtils.smoothstep(dropView,.071,.572)*(1-T.MathUtils.smoothstep(dropView,1.035,1.54))
     const follow=T.MathUtils.smoothstep(dropView,.43,.814)
     if(['punch','cross','kick','uppercut','parry','block'].includes(skill.action))orbitHold=.52
     orbitHold-=dt
     const orbitWant=orbitHold>0&&!lmb&&!rmb&&!flying&&!moveIsRanged(skill.action)
     orbit=damp(orbit,+orbitWant,orbitWant?8:10,dt)
     const pushIn=tracking*sprint*T.MathUtils.smoothstep(deck.spawnZ-pos.z,8,31)
     const focusDrop=(1-fight)*(1-Math.max(aim,fire))*(1-orbit)*Math.max(kneel,.52*flare)
     plantView=damp(plantView,Math.max(0,focusDrop),focusDrop>plantView?10:13,dt)
     // Move into the over-shoulder view only after coasting to a stop.
     // Keep the entire visor-to-boots silhouette between the HUD corners.
     const idleAir=+(flying&&!diving&&!lmb&&!rmb&&skill.action==='idle'&&!aero.label)
     const focus=idleAir*(1-T.MathUtils.smoothstep(vel.length(),2,19))*(1-fight)*(1-arch)
     hoverView=damp(hoverView,focus,focus>hoverView?3.7:8,dt)
     const slideView=aero.carve*(1-aim)*(1-orbit),glide=slideView*(1-boost)
     // Track the last strides through the aperture. Release the narrow
     // lens as the feet clear the deck or the player aims.
     const runwayLens=pushIn*(1-aim)*(1-orbit)
     const tunnel=launchChase*(1-aim)*(1-orbit)*(1-fire)
     suitCamBlend=suitCamBlend>0.002?damp(suitCamBlend,0,4.8,dt):0
     const desired=61-2.79*tunnel-8.95*runwayLens-4*glide+5.8*aero.front.gain-8*plantView-6*tracking+8*opening+boost*10-aim*14+fight*3-core*7+aero.drift*6+Math.sin(aero.flip*.5)**2*6+Math.min(3,vel.length()*.066)
     camera.fov=damp(camera.fov,T.MathUtils.lerp(desired,58,suitCamBlend),6,dt)
     const chase=boost*(1-tracking)*(1-aim)*(1-orbit)
     camDist=damp(camDist,4.4+1.17*tunnel+.39*opening+1.49*sweepView+.47*rollView-.493*glidePose-.97*hoverView-1.82*glide-.873*chase-1.19*tracking-.424*pushIn-.45*boost-1.45*aim+fight*.75+core*.48+(actions.holding?1.18:0)+Math.min(.95,vel.length()*.022)*(1-tracking),6,dt)
     offset=damp(offset,.79*(1-sweepView)*(1-tracking)+.168*hoverView-.73*glide-.24*aero.slip*(1-aim)+aim*.13-.74*boost-.34*fight+.68*core,6,dt)
     const base=pos.clone().addScaledVector(up,1.34+.174*opening*opening)
     const vertical=new V().crossVectors(lateral,heading)
     base.y-=.526*rollView+.388*glidePose+.393*hoverView+.186*glide+.223*chase+.436*tracking+.04*opening-.17*pushIn+.37*plantView
     base.y+=.331*tunnel
     base.y+=.32*sweepView+.39*fight+(actions.holding?.39:0)+Math.min(.018,vel.length()*.0015)*-Math.cos(4*Math.PI*(hero.stridePhase-.094))*(landed&&!actions.busy?1:0)
     const rise=.113*tracking*(1-Math.max(aim,fire))*(1-T.MathUtils.smoothstep(deck.spawnZ-pos.z,1,14))
     const delta=heading.clone().multiplyScalar(-camDist-.46*tunnel+.45*opening*(1-tracking)).addScaledVector(lateral,offset).addScaledVector(vertical,.48+boost*.16+rise*camDist)
     if(suitCamBlend>0.002){
       const enterBase=pos.clone().addScaledVector(up,1.58)
       const enterDelta=direction(yaw,pitch).multiplyScalar(-3.8)
       base.lerp(enterBase,suitCamBlend)
       delta.lerp(enterDelta,suitCamBlend)
     }
     // Track a vertical landing over the leading shoulder. This uses
     // the same wall sweep as flight and returns to aim on any action.
     if(plantView>.001){
       const close=direction(yaw,-.035).multiplyScalar(-2.11).addScaledVector(lateral,1.98)
       delta.lerp(close,plantView)
     }
     // Track both silhouettes for melee, moving the camera to the flank.
     // Re-use the regular wall sweep and return to the reticle when aiming.
     if(orbit>.001){
       const angle=orbit*1.04
       const sideView=direction(yaw,-.084).multiplyScalar(-4.05*Math.cos(angle))
       sideView.addScaledVector(lateral,3.54*Math.sin(angle)+.44);sideView.y+=.39
       delta.lerp(sideView,Math.min(1,orbit*2.15))
     }
     if(arch>0){
       const high=direction(yaw,0).multiplyScalar(-3.04+follow*1.6).addScaledVector(lateral,4.14)
       high.y=6.05*arch+follow*1.41
       delta.lerp(high,arch)
     }
     // Side dolly follows a full loop without flipping the horizon.
     const pass=acro.name==='Vertical loop'?Math.sin(acro.phase*Math.PI)**2:0
     if(pass){
       const cut=direction(yaw,0).multiplyScalar(-3).addScaledVector(lateral,11.8)
       cut.y=1.48
       delta.lerp(cut,pass)
     }
     let len=delta.length();delta.normalize()
     const wall=trace(base,delta,len,.18,true)
     const d=wall?Math.max(.18,wall.distance-.08):len
     camera.position.copy(base).addScaledVector(delta,d)
     camera.position.y=Math.max(camera.position.y,land.ground(camera.position.x,camera.position.z)+.21)
     hero.root.visible=d>.78
     camera.rotation.set(pitch-rise-0.0405*runwayLens+shake*Math.sin(shakeTime*83)*.047,yaw,bank*(.13+aero.drift*.27)-.26*aero.slip*(1-aim)+.062*Math.sin(aero.roll)+shake*Math.cos(shakeTime*95)*.045,'YXZ')
     if(pass>.001){
       const saved=camera.quaternion.clone()
       camera.lookAt(eye())
       camera.quaternion.slerp(saved,1-Math.min(1,pass*3.4))
     }
     if(plantView>.001){
       const saved=camera.quaternion.clone()
       camera.lookAt(pos.clone().addScaledVector(up,.646).addScaledVector(heading,.286))
       camera.quaternion.slerp(saved,1-plantView)
     }
     if(arch>0){
       const saved=camera.quaternion.clone()
       const center=eye().addScaledVector(direction(yaw,0),1.81+1.23*follow)
       center.y-=1.95*T.MathUtils.smoothstep(dropView,.336,.598)+2.26*follow
       camera.lookAt(center)
       camera.quaternion.slerp(saved,1-arch)
     }
     if(orbit>.001){
       const saved=camera.quaternion.clone()
       camera.lookAt(eye().addScaledVector(direction(yaw,0),.91))
       camera.quaternion.slerp(saved,1-orbit)
     }
   }
   camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 function activateRift(dt){
   ruptureCD-=dt
   if(!rupture)return
   const r=rupture
   r.age+=dt
   if(r.age<.31){
     for(const palm of hero.palms)fx.flash(palm.getWorldPosition(new V()),0xffbd63,1.4+r.age*4,.075)
     return
   }
   if(!r.hit){
     r.hit=actions.aimTrace(camera.position,heading,370,0,true)
     const target=r.hit?.point??eye().addScaledVector(heading,370)
     for(const palm of hero.palms)fx.shot(palm.getWorldPosition(new V()),target,false)
     if(!r.hit){rupture=null;ruptureCD=.6;return}
     r.dir=heading.clone()
     fx.hit(target,r.hit.normal,2.7);fx.wave(target,17)
     debris.hit(target,r.hit.normal,1.65,true)
     alarm(target,56)
     if(r.hit.building)city.gust(target,25)
     shake=.185;glare=.53;sound.impact(true)
     if(actions.incidents.active)actions.incidents.area(target,14,135*kit.damage,r.dir,'fracture')
     if(!r.hit.building){breakAt(target,13*kit.damage,r.dir);rupture=null;return}
   }
   if(r.age>=.31+r.stage*.095){
     const removed=blocks.damage(r.hit.point,6+r.stage*11,r.dir,r.hit,true)
     if(removed){view.shadow();hitCount+=removed;shake=Math.max(shake,.066)}
     if(++r.stage>=8)rupture=null
   }
 }
 function shoot(){
   if(!actions.canFire){winding=queuedShot=false;fx.laserTo(null);return}
   if(!rmb)fx.laserTo(null)
   if(!rmb&&(!winding||shotDelay>0))return
   const rotary=rmb&&suit===26,orb=!rmb&&suit===26
   if(rotary){fx.laserTo(null);if(shotDelay>0)return}
   const laser=rmb&&!rotary
   const axis=invasion.active?camera.getWorldDirection(new V()):heading
   const sight=actions.sight(camera.position,axis,invasion.active?1560:680)
   const end=sight?sight.point:camera.position.clone().addScaledVector(axis,660)
   const emitter=rotary?hero.spine.getObjectByName('cascade'):orb?hero.limbs[hand%2].elbow.getObjectByName('bracer'):null
   const a=emitter?emitter.localToWorld(new V(0,0,rotary?-.34:0)):hero.palms[hand%2].getWorldPosition(new V())
   const d=end.clone().sub(a).normalize()
   if(orb){
     if(!projectiles.launch(a,end,kit.damage,kit.color))return
     sound.combat('orb');fx.flash(a,kit.color,1.55,.069)
     hand++;winding=queuedShot=false;shotDelay=.46
     return
   }
   let hit=actions.aimTrace(a,d,a.distanceTo(end)+.5,sight?.enemy?.09:0,true)
   // Keep the exact picked point on thin grazing surfaces even if the second
   // (wrist) ray rounds past it. Real cover in front of the wrist still wins.
   if(sight?.unit&&!hit)hit=sight
   const target=hit?.point??end
   if(laser)fx.laserTo(target)
   else if(rotary)projectiles.volley(a,target,hit?.normal,kit.color,!!hit,emitter)
   else fx.shot(a,target,false)
   if(shotDelay>0)return
   hand++
   winding=queuedShot=false
   const twin=suit===11&&!laser&&hand%3===0
   if(twin)fx.shot(hero.palms[hand%2].getWorldPosition(new V()),target,false)
   if(rotary){
     sound.combat('cascade')
     fx.flash(a,kit.color,.54,.069)
   }else sound.shot(laser,(hand-1)%2,a.distanceTo(target))
   if(hit?.enemy){
     actions.incidents.damage(hit.enemy,(rotary?9:twin?50:laser?12:25)*kit.damage,d,laser?'beam':'pulse',target)
     fx.hit(target,hit.normal,.24);fx.flash(target,kit.color,1.05,.072);sound.combat('hit')
     shake=Math.max(shake,laser?.009:.044)
   }else if(hit){
     if(breakAt(target,(rotary?2.45:twin?6.7:laser?5.15:3.88)*kit.damage,d,laser,'',hit))debris.hit(target,hit.normal,laser?.88:1.1)
     fx.hit(target,hit.normal,laser?.8:1,laser)
     sound.impact()
     shake=Math.max(shake,laser?.009:.037)
   }
   shotDelay=rotary?.073:laser?.092:.151
 }
 function setText(el,text){
   const next=String(text)
   if(el.textContent!==next)el.textContent=next
 }
 function hud(dt){
   hints-=dt;notice-=dt
   const status=by('status')
   if(notice<=0||(!launchAssist&&[launchTip,padLaunch,psLaunch].includes(status.textContent))||(flying&&[jumpTip,padJump,psJump].includes(status.textContent)))setText(status,'')
   manual.update(dt,acro.name||aero.label||(glidePose>.45?'Skid':''),flying&&!diving,landed&&!flying)
   by('hints').style.opacity=!manual.pinned&&hints>0&&!course.active&&!launchAssist?1:0
   const dispPos=suitSM.state===SUIT_STATES.UNSUITED?pilotPos:suitSM.state===SUIT_STATES.DRIVING&&activeVehicle?new V(activeVehicle.x,activeVehicle.y,activeVehicle.z):pos
   const dispSpd=suitSM.state===SUIT_STATES.UNSUITED?Math.hypot(pilotVel.x,pilotVel.z):suitSM.state===SUIT_STATES.DRIVING&&activeVehicle?Math.abs(activeVehicle.speed):vel.length()
   setText(by('km'),Math.round(dispSpd*3.6))
   setText(by('alt'),Math.round(Math.max(0,dispPos.y+(suitSM.state===SUIT_STATES.GROUNDED||suitSM.state===SUIT_STATES.UNSUITED||suitSM.state===SUIT_STATES.DRIVING?0:5))))
   by('charge').style.transform='scaleX('+power+')'
   by('charge').style.background=lockedOut?'#ff7626':''
   const stageMap={balance:'Balancing',falling:'Falling',impact:'Impact',settled:'Down',recovery:'Recovering'}
   const footMove=pilotMotionState==='LANDING'?'Landing':pilotMotionState==='JUMPING'?'Jumping':pilotMotionState==='FALLING'?'Falling':dispSpd>5.2?'Running':dispSpd>0.25?'Walking':'Standing'
   const onFootLabel=stageMap[charPhys.fallStage]||(charPhys.state===CHAR_STATES.RAGDOLL||charPhys.state===CHAR_STATES.IMPACT?'Ragdoll':charPhys.state===CHAR_STATES.RECOVERY?'Recovering':charPhys.state===CHAR_STATES.STUMBLE?'Stumble':footMove)
   const surfLabel=lastPilotSurfaceId==='shallowWater'?'Water':lastPilotSurfaceId.charAt(0).toUpperCase()+lastPilotSurfaceId.slice(1)
   const deployStageLabel=suitSM.deployStage==='none'?'Deploying':`Deploy · ${suitSM.deployStage}`
   setText(by('stance'),(suitSM.state===SUIT_STATES.UNSUITED?(vehicleClimbPlan?(vehicleClimbPlan.kind==='climbUp'?'Climbing':'Climbing down'):vehicleOnTop?'On vehicle':`${onFootLabel} · ${surfLabel}`):suitSM.state===SUIT_STATES.DRIVING?'Vehicle':suitSM.state===SUIT_STATES.EXITING?'Exiting':suitSM.state===SUIT_STATES.ENTERING?'Suiting up':suitSM.state===SUIT_STATES.AIRBORNE_DEPLOYMENT?deployStageLabel:(acro.name||aero.label||actions.label||(gear.latched?'Tether':null)||(glidePose>.45?'Skid':null)||(diving?'Diving':flying?(wingCarry?'Glide':boost>.36?'Boost':vel.length()>3?'Flight':'Hover'):(landed?'Ground':'Free fall')))).toUpperCase())
   if(suitSM.state!==SUIT_STATES.UNSUITED)impactVignette.style.opacity='0'
   by('pulse').classList.toggle('hot',lmb&&!rmb);by('laser').classList.toggle('hot',rmb)
   by('burst').classList.toggle('hot',shockCD>3.12)
   setText(by('burst').lastElementChild,shockCD>0?shockCD.toFixed(1):'Q')
   by('rift').classList.toggle('hot',!!rupture)
   setText(by('rift').lastElementChild,ruptureCD>0?ruptureCD.toFixed(1):'X')
   scene.userData.speedLines=suitSM.inSuit?boost*boost:0;by('flash').style.opacity=glare
   by('reticle').style.opacity=String(suitSM.inSuit?(1-plantView)*(1-orbit)*(1-tracking*(1-Math.max(aim,fire))):0)
   by('reticle').style.transform='translate(-50%,-50%) scale('+(1-.34*aim)+')'
   let promptLabel=''
   currentInteract=null
   if(suitSM.state===SUIT_STATES.DRIVING&&activeVehicle){
     promptLabel='EXIT '+activeVehicle.label.toUpperCase()+'  [F / E]'
   }else if(suitSM.state===SUIT_STATES.UNSUITED&&!vehicleClimbPlan&&!vehicleDoorAnim&&!activeNpc){
     if(vehicleOnTop){
       promptLabel=''
     }else{
       const candidates=gatherUnsuitedInteractions({
         pilotPos,
         suitAnchor:suitSM.anchor,
         suitCanEnter:suitSM.canEnter(pilotPos),
         enterableBuildings:aegisPortals.isInside?aegisPortals.buildings:novaInteriors.buildings,
         vehicles:aegisPortals.isInside?[]:novaVehicles.vehicles,
         npcs:aegisPortals.isInside?[]:novaNpcs.npcs,
         activeSeat,
       })
       const lookDir=direction(yaw,0)
       currentInteract=pickBestInteraction(candidates,pilotPos,lookDir)
       if(currentInteract){
         if(currentInteract.kind==='vehicle'){
           promptLabel=currentInteract.label+'  [F / E]'
         }else{
           promptLabel=currentInteract.label
         }
       }else if(!aegisPortals.isInside){
         const pEnt=aegisPortals.nearest(pilotPos,4.2)
         const cc=city.nearestCar(pilotPos,5.8)
         if(pEnt)promptLabel='ENTER '+pEnt.name.toUpperCase()+'  [E]'
         else if(cc)promptLabel='DRIVE '+(cc.model==='atlas'?'CITY SUV':cc.model==='sable'?'SPORTS COUPE':cc.taxi?'YELLOW TAXI':'CITY SEDAN')+'  [F / E]'
       }
     }
   }else if(suitSM.state===SUIT_STATES.GROUNDED&&!flying&&landed&&vel.length()<=4.5&&!actions.busy&&!pier.riding){
     let nearCar=null,bestD=5.5
     for(const cv of novaVehicles.vehicles){
       if(cv.occupied)continue
       const d=Math.hypot(cv.x-pos.x,cv.z-pos.z)
       if(d<=bestD){bestD=d;nearCar=cv}
     }
     const cc=nearCar?null:city.nearestCar(pos,5.8)
     const nearDoor=findNearestExtDoor(pos,3.6)
     const pEnt=nearDoor?null:aegisPortals.nearest(pos,4.2)
     if(nearDoor&&!nearDoor.open)promptLabel='OPEN DOOR · '+nearDoor.label+'  [E]'
     else if(pEnt)promptLabel='ENTER '+pEnt.name.toUpperCase()+'  [E]'
     else if(nearCar)promptLabel='ENTER '+nearCar.label.toUpperCase()+'  [F]'
     else if(cc)promptLabel='DRIVE '+(cc.model==='atlas'?'CITY SUV':cc.model==='sable'?'SPORTS COUPE':cc.taxi?'YELLOW TAXI':'CITY SEDAN')+'  [F]'
     else if(nearDoor&&nearDoor.open)promptLabel='WALK IN OR EXIT SUIT  [E]'
     else promptLabel='EXIT SUIT'
   }
   const inHelmet=suitSM.helmetView&&suitSM.inSuit&&mode==='play'
   if(inHelmet){
     hlmScanTimer-=dt
     if(hlmScanTimer<=0){
       hlmScanTimer=0.08
       camera.getWorldDirection(_hlmDir)
       const rayHit=trace(camera.position,_hlmDir,280,0,true,false)
       let vehicleHit=null
       const vehList=novaVehicles.vehicles
       if(Array.isArray(vehList)){
         for(let i=0;i<vehList.length;i++){
           const v=vehList[i]
           if(!v||typeof v.x!=='number')continue
           const d=raySphereDistance(camera.position,_hlmDir,{x:v.x,y:(v.y??0)+0.9,z:v.z},2.2)
           if(d>0&&(!vehicleHit||d<vehicleHit.distance))vehicleHit={distance:d,vehicle:v}
         }
       }
       let suitHit=null
       if(suitSM.anchor.exists&&!suitSM.anchor.occupied){
         const sd=raySphereDistance(camera.position,_hlmDir,{x:suitSM.anchor.x,y:(suitSM.anchor.y??0)+1.0,z:suitSM.anchor.z},1.15)
         if(sd>0)suitHit={distance:sd,anchor:suitSM.anchor}
       }
       hlmTarget=classifyHelmetTarget({hit:rayHit,vehicleHit,suitHit,maxRange:280})
       if(flying){
         _hlmEye.set(pos.x,pos.y+1.4,pos.z)
         const clr=trace(_hlmEye,_hlmDir,45,0.25,false,false)
         hlmFwdClear=clr?clr.distance:Infinity
       }else{
         hlmFwdClear=Infinity
       }
     }
   }
   helmetHud.update({
     dt,time,
     active:mode==='play'&&!pier.riding&&!actions.dead,
     suitState:suitSM.state,helmetView:suitSM.helmetView,suitName:kit.title.toUpperCase(),
     pos:dispPos,speedMs:dispSpd,
     verticalSpeed:suitSM.inSuit?vel.y:pilotVel.y,
     altM:Math.max(0,dispPos.y),
     groundDistM:Math.max(0,dispPos.y-groundAt(dispPos.x,dispPos.z)),
     yaw,pitch,bank,
     power,powerLockedOut:lockedOut,
     hp:actions.stats().hp??100,boost,
     assemblyState:suitSM.isTransitioning?'TRANSITION':suitSM.inSuit?'SEALED':'OPEN',
     terrainName:(lastPilotSurfaceId||'concrete').toUpperCase(),
     forwardClearance:hlmFwdClear,
     landingDetected:landingAlertTimer>0,
     detectedTarget:hlmTarget,
     promptLabel,
     suitAnchor:suitSM.anchor,novaSpawn:NOVA_SPAWN
   })
 }
 const meter=by('meter19')
 let msTotal=0,frames=0
 meter.hidden=new URLSearchParams(location.search).get('fps')!=='1'&&!model.video.meter
 let recovery=0,lastVideo=''
 function graphics(v){
   const key=JSON.stringify({...v,meter:false})
   if(lastVideo===key)return
   lastVideo=key
   scale=1;since=frameCount=recovery=0
   view.configure(v)
   fx.quality(v.preset);hero.quality?.(v.preset);novaCoast.quality(v.preset)
   if(mode==='pause')view.render(time,pos,0,0,vel)
 }
 const options=makeOptions({model,sound,graphics,muted:syncMute,
   meter:on=>{meter.hidden=!on;msTotal=frames=0},
   before:()=>{if(mode==='play')pause();clearKeys()}})
 const pad=gamepad32({mode:()=>mode,riding:()=>!!pier.riding,dead:()=>actions.dead,
   overview:()=>bay.isOverview,pause,rotate:angle=>{displayYaw+=angle},aim:lookMove,shoot:shootButton,
   options:()=>model.controls,changed:(label,family)=>options.connection(label,family)})
 touch=touch33({canvas,mode:()=>mode,aim:lookMove,shoot:shootButton,pause,
   riding:()=>!!pier.riding,dead:()=>actions.dead,options:()=>model.controls})
 graphics(model.video)
 novaProps=createNovaPropsSync(T,scene,samplePilotSurface)
 setSuit(0,true);menu()
 pose(.8);cameraFrame(.01);view.showcase(bay.scene)
 function preflight(){
   return view.warm?.(hero.root,()=>mode==='home',deck,
     ()=>touch.enabled?[]:[deckFight.preflight(),...invasion.prepare()])
 }
 if(!stepping)preflight()
 by('start').disabled=false;by('start').firstElementChild.textContent='Free flight'
 document.body.dataset.mode=mode
 function drawMeter(dt){
   if(meter.hidden)return
   if(mode==='pause'||document.hidden){frames=msTotal=0;meter.textContent='PAUSED';return}
   msTotal+=dt*1000;frames++
   if(msTotal<500)return
   const ms=msTotal/frames
   meter.innerHTML='<strong>'+Math.round(1000/ms)+' FPS</strong><span>'+ms.toFixed(1)+' ms</span><span>'+canvas.width+' × '+canvas.height+'</span>'
   frames=msTotal=0
 }
 let prev=performance.now()
 function frame(stamp){
   const raw=Math.max(.0001,(stamp-prev)*.001);prev=stamp
   pad.poll(raw)
   drawMeter(raw)
   if(!stepping&&mode==='play'&&model.video.adaptive&&!document.hidden){
     since+=Math.min(.1,raw);frameCount++
     if(since>=1.6){
       lastfps=frameCount/since
       recovery=lastfps>=58?recovery+1:0
       const floor=Math.min(1,50/model.video.resolution)
       if(lastfps<49&&scale>floor)scale=Math.max(floor,scale-(lastfps<31?.2:.1))
       else if(recovery>=3&&scale<1){scale=Math.min(1,scale+.05);recovery=0}
       view.scale(scale)
       frameCount=since=0
     }
   }
   // Motion is substepped at 60 Hz. Keep the time of slow frames, but
   // never integrate an entire background-tab suspension on return.
   const dt=Math.min(.2,raw)*(stutter>0?.11:1)
   if(mode==='play')stutter=Math.max(0,stutter-raw)
   if(mode!=='pause'){
     time+=dt
     if(mode==='play')works30.update(dt)
     const nearRides=mode==='play'&&!pier.riding&&pier.near(pos)
     if(mode==='play'&&!nearRides)pier.update(dt,pos,+view.dusk)
     if(pier.riding){
       carrier.update(dt,pos,false);deckFight.update(dt,pos)
       const end=pier.seat(dt,camera)
       const speed=Math.min(45,camera.position.distanceTo(pos)/Math.max(dt,.001))
       pos.copy(camera.position)
       city.update(dt,time,land.ground);crowd.update(dt,pos,land.ground);pier.drawGuests(pos,camera)
       port.update(dt,pos,vel,false);debris.update(dt,camera)
       if(blocks.update(dt))view.shadow()
       sound.update(false,speed,0,true,{altitude:pos.y,suit,grounded:false,ride:pier.riding})
       view.render(time,pos,0,0,vel)
       if(end)leaveRide()
       if(!stepping)requestAnimationFrame(frame)
       return
     }
     if(mode==='play'){
       const stepState={kit,flying,beam:rmb,yaw,pitch}
       gear.tick(dt);projectiles.update(dt)
       if(suitSM.inSuit){
         actions.update(dt,stepState);yaw=stepState.yaw;pitch=stepState.pitch
       }
       let left=dt
       while(left>1e-6){
         const step=Math.min(left,nearRides?1/100:1/60)
         if(nearRides){
           pier.update(step,pos,+view.dusk)
           pier.separate(pos,vel)
         }
         carrier.update(step,pos,!flying&&landed)
         motion(step)
         if(nearRides&&pier.separate(pos,vel))pos.y=Math.max(pos.y,land.ground(pos.x,pos.z)+.021)
         left-=step
       }
       if(!actions.dead){
         deckFight.update(dt,pos)
         if(invasion.active)invasion.update(dt,pos)
       }
       if(externalFight()!==encounterVisible){
         encounterVisible=!encounterVisible
         document.body.classList.toggle('encounter33',encounterVisible)
       }
       shakeTime+=dt;shake*=Math.exp(-dt*5.5);glare*=Math.exp(-dt*5)
     }
     port.update(dt,pos,vel,flying,!flying&&landed)
     port.separate(pos,vel)
     scene.userData.classicFlight=mode==='play'&&!invasion.active&&!course.active&&!actions.incidents.active
     pose(dt);cameraFrame(dt)
     if(mode==='play'){
       if(suitSM.inSuit){actions.render(dt,yaw);if(!actions.dead)activateRift(dt);shoot();gear.draw()}
       else fx.laserTo(null)
       course.update(dt,eye(),camera,notify,sound.click);hud(dt);rideInfo()
     }else{
       view.showcase(bay.scene)
       if(!stepping)requestAnimationFrame(frame)
       return
     }
     fx.update(dt,camera,suitSM.inSuit?boost:0)
     novaCoast.update(dt,time,view.dusk)
     novaInteriors.update(dt,suitSM.inSuit?pos:pilotPos)
     aegisPortals.update(dt,suitSM.inSuit?pos:pilotPos)
     novaVehicles.updateDoors(dt)
     novaVehicles.updateLights(view.dusk)
     if(suitSM.inSuit&&flying&&pos.y<10&&vel.lengthSq()>34*34&&time-lastGust>.18){
       crowd.alarm(pos,14);pier.alarm(pos,14);lastGust=time
     }
     city.update(dt,time,land.ground,pos,vel)
     crowd.update(dt,pos,land.ground);pier.drawGuests(pos,camera)
     if(blocks.update(dt))view.shadow()
     stats.update(dt,flying,landed,port.carry)
     debris.update(dt,camera)
     sound.update(flying,vel.length(),boost,mode==='play',{spill:works30.flood.open?Math.max(0,1-Math.hypot(pos.x-858,pos.z+1116)/260):0,laser:rmb&&suit!==26&&actions.canFire,pulse:lmb&&!rmb&&actions.canFire,flame:actions.state.action==='flame',stride:hero.stridePhase,drift:aero.drift,dive:+diving,roll:aero.roll,turn,grounded:landed,suit,altitude:pos.y,action:actions.state.action,vertical:vel.y,charge:Math.max(deckLoad,Math.min(1,preload/.105)),cover:roofTone,glide:wingCarry,runway:launchAssist&&pressed('ShiftLeft','ShiftRight')&&pressed('KeyW')})
     view.render(time,pos,Math.min(1,vel.length()/110),turn,vel)
   }
   if(!stepping)requestAnimationFrame(frame)
 }
 addEventListener('resize',()=>{if(mode==='pause')view.render(time,pos)})
 if(DEBUG)window.pilot={preflight,touch,carrier,deckFight,invasion,visitMeridian,sound,options,pad,fx,projectiles,works30,pier,stats,acro,bay,port,actions,setSuit,city,crowd,aero,menu,land,blocks,debris,hero,view,course,keys,pos,vel,reset,trace,breakAt,play,pause,pose,motion,cameraFrame,shoot,step(sec){frame(prev+sec*1000)},
  look(a,b){yaw=a;pitch=b}, setFly(v){flying=v},state:()=>({mode,suit,dusk:view.dusk,wingCarry,launchAssist,kneel,flare,brace,glideAge,glidePose,glidePrep,glideSide,combat:actions.stats(),equipment:gear.stats(),hitCount,drift:aero.drift,roll:aero.roll,flip:aero.flip,spring:aero.rebound,arrest:aero.settle,brakeAge:aero.phase,carve:aero.carve,slip:aero.slip,surge:aero.front.gain,maneuver:acro.name||aero.label,position:pos.toArray(),speed:vel.length(),flying,landed,power,boost,shockCD,time,yaw,pitch,scale,lastfps,render:{...scene.userData.frameInfo},mem:{...view.renderer.info.memory}})}
 if(!stepping)requestAnimationFrame(frame)
}
launch()
