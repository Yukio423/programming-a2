'use strict';
// Tuning: emission per second, lifetimes in seconds, speeds in pixels per second.
const CONFIG = {maxParticles:320, maxOrbitParticles:160, pixelRatio:1.5, renderFollow:34, emission:65, size:1.4, speed:21, lifetime:2.1,
  openRatio:1.18, closeRatio:1.08, stableTime:.08, smoothing:.42, trackingFPS:15, lostHandTimeout:1500,
  dualStable:.12, dualSpeed:.65, throwSpeed:.42, dualGrace:.55, throwVelocity:650, followResponse:19, dualMinGap:.22, dualCooldown:1.8, dualRadius:62,
  burstDelay:.08, burstSpeed:100, forwardThrowSpeed:.42, singleOrbitFraction:0, chargeTime:1.1, orbitFraction:.8, orbitRadius:42, orbitSpeed:1.35, releaseSpeed:155,
  depthScale:[.55,1,1.5], depthOpacity:[.38,.75,.9], depthSpeed:[.6,1,1.35],
  glowRadius:54, glowResponse:5, trailSpacing:7, motionEmission:35, motionInfluence:.12,
  colors:['#ecfbff','#b5e5fa','#79b9df']};
const $=id=>document.getElementById(id), canvas=$('snow'), ctx=canvas.getContext('2d'), video=$('video');
let gateOpen=false,gateBaseline=0,gateLast=0,gateTimer=null,gateTransition=0;
function enterGate(){if(gateOpen)return;gateOpen=true;document.body.classList.add('immersive');$('ice-gate').classList.add('gate-opening');const transition=++gateTransition;gateTimer=setTimeout(()=>{if(transition!==gateTransition)return;$('ice-gate').hidden=true;$('gate-video').srcObject=null;openTutorial()},1200)}
function gateGesture(landmarks,now){
 if(gateOpen)return false;
 const valid=landmarks.length===2&&landmarks.every(lm=>fingerCount(lm,CONFIG.closeRatio)>=3);
 if(!valid){gateBaseline=0;gateLast=0;$('gate-status').textContent='Show both open palms, hold briefly, then push toward the camera.';return true}
 const scale=landmarks.reduce((sum,lm)=>sum+Math.hypot(lm[0].x-lm[9].x,lm[0].y-lm[9].y),0)/2;
 if(!gateBaseline){gateBaseline=scale;gateLast=now}
 $('gate-status').textContent='Both palms found · Push toward the camera to open the gate.';
 if(now-gateLast>.15&&scale>gateBaseline*1.2){enterGate();resetDual();endGesture();return true}
 if(now-gateLast>4){gateBaseline=scale;gateLast=now}
 return true;
}
let modelWarmed=false;
let previewHidden=false;
function updateCameraUI(){
 const active=!!stream&&stream.getVideoTracks().some(track=>track.readyState==='live');
 $('camera-state').textContent=active?(previewHidden?'Camera active · Preview hidden':'Camera active'):'Camera off';
 $('toggle-camera').disabled=!active;
 $('toggle-camera').textContent=previewHidden?'Show camera':'Hide camera';
 $('toggle-camera').setAttribute('aria-pressed',String(previewHidden));
 $('toggle-camera').setAttribute('aria-label',previewHidden?'Show camera preview':'Hide camera preview');
 video.classList.toggle('preview-hidden',previewHidden);
}
$('toggle-camera').onclick=()=>{previewHidden=!previewHidden;updateCameraUI()};
let particles=[],mode='idle',stream=null,hands=null,session=0,open=false,candidate=false,since=0,lastSeen=0;
let targetPoint={x:.5,y:.5};
let point={x:.5,y:.5},w=1,h=1,last=performance.now(),credit=0,busy=false,lastTrack=0;
let glow=0, previousPoint=null, charge=0, releaseWave=null;
let dual={active:false,since:0,gap:0,speed:0,last:0,cooldown:0,armed:true,palms:[],center:null,vx:0,vy:0,formed:false,palmScale:0,forwardSpeed:0,missingSince:null,throwSince:null};
function resetDual(){dual={active:false,since:0,gap:0,speed:0,last:0,cooldown:0,armed:true,palms:[],center:null,vx:0,vy:0,formed:false,palmScale:0,forwardSpeed:0,missingSince:null,throwSince:null}}
function palmOf(lm){return [0,5,9,13,17].reduce((a,i)=>({x:a.x+(1-lm[i].x)/5,y:a.y+lm[i].y/5}),{x:0,y:0})}
function fingerCount(lm,ratio){const d=(a,b)=>Math.hypot(lm[a].x-lm[b].x,lm[a].y-lm[b].y);return [[8,6],[12,10],[16,14],[20,18]].filter(([t,p])=>d(t,0)>d(p,0)*ratio).length}
// Sort hands horizontally to prevent result-order changes from creating false velocities.
function updateDual(landmarks,now){
 const valid=landmarks.length===2&&landmarks.every(lm=>fingerCount(lm,CONFIG.closeRatio)>=3);
 if(!valid){if(dual.active){if(dual.missingSince===null)dual.missingSince=now;dual.last=0;dual.palmScale=0;dual.forwardSpeed=0;dual.throwSince=null;if(now-dual.missingSince<CONFIG.dualGrace){status('Holding snowball · Bring both hands back into view');return true}endGesture();previousPoint=null}dual.active=false;dual.since=0;dual.last=0;dual.speed=0;dual.center=null;dual.formed=false;return false}
 dual.missingSince=null;
 const palms=landmarks.map(palmOf).sort((a,b)=>a.x-b.x),gap=Math.hypot(palms[1].x-palms[0].x,palms[1].y-palms[0].y);
 if(!dual.since)dual.since=now;
 const dt=now-dual.last;if(dual.last&&dt>0&&dt<.5)dual.speed=dual.speed*.55+(gap-dual.gap)/dt*.45;else dual.speed=0;
 const center={x:(palms[0].x+palms[1].x)/2,y:(palms[0].y+palms[1].y)/2};
 if(dual.center&&dt>0&&dt<.3){dual.vx=dual.vx*.2+(center.x-dual.center.x)/dt*.8;dual.vy=dual.vy*.2+(center.y-dual.center.y)/dt*.8}else{dual.vx=0;dual.vy=0;dual.forwardSpeed=0}
 // Use apparent palm growth as a monocular cue for forward motion.
 const scales=landmarks.map(lm=>Math.hypot(lm[0].x-lm[9].x,lm[0].y-lm[9].y));
 const palmScale=(scales[0]+scales[1])/2;
 if(dual.palmScale&&dt>0&&dt<.3)dual.forwardSpeed=dual.forwardSpeed*.2+Math.log(Math.max(.001,palmScale)/dual.palmScale)/dt*.8;else dual.forwardSpeed=0;
 dual.palmScale=palmScale;
 dual.center=center;dual.last=now;dual.gap=gap;dual.palms=palms;
 if(now-dual.since<CONFIG.dualStable)return false;
 if(!dual.active){endGesture();previousPoint=null;dual.active=true;dual.armed=false;dual.speed=0;dual.vx=0;dual.vy=0;dual.forwardSpeed=0}
 targetPoint.x=(palms[0].x+palms[1].x)/2;
 targetPoint.y=(palms[0].y+palms[1].y)/2;
 if(gap<CONFIG.dualMinGap&&now>=dual.cooldown){dual.armed=true;dual.formed=true}
 // Throw using midpoint motion or forward palm growth rather than separation alone.
 const velocity=Math.hypot(dual.vx,dual.vy);
 const forward=dual.forwardSpeed>CONFIG.forwardThrowSpeed;
 const ready=dual.formed&&dual.armed&&now>dual.cooldown&&(forward||(gap>CONFIG.dualMinGap&&velocity>CONFIG.throwSpeed))&&charge>.2;
 if(ready){
  const x=forward?0:dual.vx/velocity,y=forward?-.22:dual.vy/velocity;
  for(const p of particles){if(p.orbit){p.orbit=false;p.thrown=true;p.forward=forward;p.burstIn=CONFIG.burstDelay;p.vx=x*CONFIG.throwVelocity+(Math.random()-.5)*25;p.vy=y*CONFIG.throwVelocity+(Math.random()-.5)*25;p.life=1.8;p.total=2}}
  open=false;charge=0;releaseWave=null;dual.armed=false;dual.formed=false;dual.cooldown=now+CONFIG.dualCooldown;
 }
 open=dual.formed&&now>=dual.cooldown;
 status(now<dual.cooldown?'Snowball launched · Bring your palms together to restart':open?'Two-hand shaping · Pull apart to enlarge, then push toward the camera':'Bring open palms together to create a snowball');return true;
}
// Tracking loss stops emission without triggering a release.
function endGesture(release=false){
 const strength=charge;
 if(release&&strength>.15)releaseWave={x:screenPoint().x,y:screenPoint().y,age:0,strength};
 open=false;charge=0;
 for(const p of particles){if(!p.orbit)continue;p.orbit=false;
 if(release){const a=Math.atan2(p.y-screenPoint().y,p.x-screenPoint().x),speed=CONFIG.releaseSpeed*(.4+.6*strength);p.vx=Math.cos(a)*speed;p.vy=Math.sin(a)*speed-12;p.life=Math.max(p.life,1.3);p.total=Math.max(p.total,p.life+.15);}
 }
}

// Match object-fit: contain. Landmarks are already mirrored before mapping.
function videoViewport(width=w,height=h,vw=video.videoWidth||4,vh=video.videoHeight||3){
 const scale=Math.min(width/vw,height/vh),drawWidth=vw*scale,drawHeight=vh*scale;
 return {x:(width-drawWidth)/2,y:(height-drawHeight)/2,width:drawWidth,height:drawHeight};
}
function screenPoint(){
 if(mode!=='camera')return {x:point.x*w,y:point.y*h};
 const rect=videoViewport();return {x:rect.x+point.x*rect.width,y:rect.y+point.y*rect.height};
}
function resize(){const r=canvas.getBoundingClientRect();w=r.width;h=r.height;previousPoint=null;const d=Math.min(devicePixelRatio,CONFIG.pixelRatio);canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0)}
new ResizeObserver(resize).observe(canvas);
function status(s){
 if($('status').textContent!==s)$('status').textContent=s;
 let label='Ready to begin',hint='Enable your camera, or explore snow with your mouse.';
 if(s.includes('No hand detected')||s.includes('ready')){label='Waiting for your hand';hint='Keep your whole hand visible, palm facing the camera, in good light.'}
 else if(s.includes('Palm snow')){label='One hand · Snow trails';hint='Move your palm to leave a trail. Close it to stop. Bring both palms together to form a snowball.'}
 else if(s.includes('Two-hand shaping')){label='Two hands · Shape a snowball';hint='Pull your hands apart slowly to enlarge the snowball, then push both palms toward the camera.'}
 else if(s.includes('Snowball launched')){label='Magic released';hint='Bring both palms together again after a brief cooldown to create another snowball.'}
 else if(s.includes('Holding snowball')){label='Looking for both hands';hint='Your snowball is held briefly. Keep both hands visible and avoid overlapping them.'}
 else if(s.includes('Bring open palms together')){label='Both hands detected';hint='Face your palms toward each other with a small gap, then slowly pull them apart. Keep both hands in view.'}
 else if(s.includes('extended')){label='Hand detected';hint='Extend at least three fingers to create snow. Close your hand to stop.'}
 else if(mode==='demo'){label='Mouse demo';hint='Move inside the canvas to create snow. Hold down or leave the canvas to stop. Two-hand magic needs a camera.'}
 else if(s.includes('Camera off')){label='Camera off';hint='Restart the camera or try the mouse demo.'}
 $('state-label').textContent=label;$('next-hint').textContent=hint;
}
function loading(title,hint){if(!gateOpen)$('gate-status').textContent=title+' · '+hint;$('loading').hidden=false;$('welcome').style.display='none';$('loading-title').textContent=title;$('loading-hint').textContent=hint;}
function showError(error){
 const messages={NotAllowedError:'Camera permission denied',NotFoundError:'No camera found',NotReadableError:'Camera unavailable'};
 if(!gateOpen){$('gate-status').textContent=(messages[error.name]||'Tracking unavailable')+'. Try again or enter without a gesture.';$('gate-start').disabled=false}
 status(messages[error.name]||'Unable to start tracking');$('state-label').textContent='Something needs attention';
 $('next-hint').textContent=error.name==='NotAllowedError'?'Allow camera access in Chrome site settings, then try again.':'Check that your camera is available and open this site through localhost or HTTPS. You can also try the mouse demo.';
 $('error-actions').hidden=false;$('error-detail').textContent=error.message||String(error);$('start').textContent='Restart magic ↗';
}
$('retry').onclick=()=>$('start').click();
function stop(){session++;$('loading').hidden=true;endGesture();resetDual();mode='idle';stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;$('gate-video').srcObject=null;updateCameraUI();$('mode').textContent='Waiting to begin';$('welcome').style.display='flex';status('Camera off');$('start').disabled=false}
function activate(m){updateCameraUI();$('loading').hidden=true;$('error-actions').hidden=true;mode=m;charge=0;releaseWave=null;previousPoint=null;glow=0;open=false;candidate=false;since=performance.now()/1000;credit=0;$('welcome').style.display='none';$('mode').textContent=m==='demo'?'Mouse demo':'Local hand tracking';}
$('stop').onclick=stop;
$('demo').onclick=()=>{stop();activate('demo');status('Move to create snow; hold down or leave the canvas to stop')};
$('reset').onclick=()=>{
 stop();particles=[];resetDual();releaseWave=null;charge=0;credit=0;glow=0;previousPoint=null;
 open=false;candidate=false;since=0;point={x:.5,y:.5};targetPoint={...point};
 ctx.clearRect(0,0,w,h);$('count').textContent='0 snow particles';
 gateOpen=false;gateBaseline=0;gateLast=0;gateTransition++;clearTimeout(gateTimer);
 $('ice-gate').classList.remove('gate-opening');$('ice-gate').hidden=false;
 document.body.classList.remove('immersive');$('layout-toggle').textContent='Immersive view';
 $('gate-status').textContent='Enable your camera, then push both palms toward it.';
 if($('tutorial').open)$('tutorial').close();
 status('Reset complete. Choose camera or mouse demo');$('gate-start').focus();
};
canvas.onpointermove=e=>{if(mode!=='demo')return;const r=canvas.getBoundingClientRect();point={x:(e.clientX-r.left)/w,y:(e.clientY-r.top)/h};open=e.buttons===0};
canvas.onpointerdown=()=>{if(mode==='demo')endGesture()};canvas.onpointerup=()=>{if(mode==='demo')open=true};canvas.onpointerleave=()=>{if(mode==='demo')endGesture()};
const MODEL_VERSION='0.4.1675469240';
const LOCAL_MODEL_BASE=new URL('./vendor/hands/',document.baseURI).href;
const CDN_MODEL_BASE=`https://cdn.jsdelivr.net/npm/@mediapipe/hands@${MODEL_VERSION}/`;
// Use the faster asset host on GitHub Pages, retaining local files as fallback.
const MODEL_SOURCES=location.hostname.endsWith('.github.io')?[CDN_MODEL_BASE,LOCAL_MODEL_BASE]:[LOCAL_MODEL_BASE];
let modelBase=MODEL_SOURCES[0];
function withTimeout(promise,ms,message){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error(message)),ms);Promise.resolve(promise).then(value=>{clearTimeout(timer);resolve(value)},error=>{clearTimeout(timer);reject(error)})})}
async function loadLibrary(){
 if(window.Hands)return;
 for(const base of MODEL_SOURCES){
  const script=document.createElement('script');script.src=base+'hands.js';
  try{await withTimeout(new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=()=>reject(new Error('Script download failed'));document.head.append(script)}),60000,'Script loading exceeded 60 seconds');modelBase=base;return}catch(error){script.remove();throw new Error('Tracking script '+script.src+' failed to load: '+error.message)}
 }
}
async function checkLocalAssets(){
 if(location.protocol==='file:')throw new Error('This is a file:// page. Start python3 -m http.server 8000 in the project folder and open http://localhost:8000 to load the model.');
 // Skip redundant HEAD checks during normal startup.
}
async function initializeModel(token){
 let lastError;
 for(const base of [modelBase,...MODEL_SOURCES.filter(s=>s!==modelBase)]){
  if(token!==session)return;
  const remote=base===CDN_MODEL_BASE;
  loading('Preparing hand tracking',remote?'Loading the lightweight model from the asset CDN.':'Loading tracking files from this site.');
  const instance=new Hands({locateFile:f=>new URL(f,base).href});
  instance.setOptions({maxNumHands:2,modelComplexity:0,minDetectionConfidence:.65,minTrackingConfidence:.65});
  const slowNotice=setTimeout(()=>{if(token===session)loading('Still downloading tracking files','The model download is slow. Keep this tab open, or enter without a gesture and try the mouse demo.');},15000);
  try{await withTimeout(instance.initialize(),remote?30000:120000,'Model download timed out. Check your connection or try the mouse demo.');if(token!==session){instance.close().catch(()=>{});return}return instance}
  catch(error){lastError=error;instance.close().catch(()=>{});console.warn('Model initialization failed',base,error)}finally{clearTimeout(slowNotice)}
 }
 throw new Error('Tracking model could not initialize: '+lastError.message+'. Check the connection and the deployed vendor/hands folder, or try the mouse demo.');
}
$('start').onclick=async()=>{stop();const token=session;let pendingModel=null;$('start').disabled=true;$('gate-start').disabled=true;$('error-actions').hidden=true;loading('Allow your camera to awaken the snow','Allow camera access in the browser prompt.');status('Preparing camera and tracking model…');try{
 await checkLocalAssets();if(token!==session)return;
 if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera access requires localhost or HTTPS');
 // Initialize the model alongside camera permission.
 const modelTask=hands?Promise.resolve(hands):loadLibrary().then(()=>initializeModel(token));
 pendingModel=modelTask;modelTask.catch(()=>{});
 const media=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:480},height:{ideal:360},frameRate:{ideal:24,max:30}},audio:false});if(token!==session){media.getTracks().forEach(t=>t.stop());return}stream=media;video.srcObject=media;if(!gateOpen){$('gate-video').srcObject=media;$('gate-video').play().catch(()=>{})}updateCameraUI();await video.play();if(token!==session)return;
 if(!hands){hands=await modelTask;if(token!==session)return;hands.onResults(results=>{
 if(mode!=='camera'||$('tutorial').open)return;const detected=results.multiHandLandmarks||[];if(gateGesture(detected,performance.now()/1000))return;if(detected.length)lastSeen=performance.now();if(updateDual(detected,performance.now()/1000))return;const lm=detected[0];if(!lm){endGesture();candidate=false;since=performance.now()/1000;status('Tracking active · No hand detected. Open your palm toward the camera');return}lastSeen=performance.now();
 const dist=(a,b)=>Math.hypot(lm[a].x-lm[b].x,lm[a].y-lm[b].y);
 // Compare fingertip and finger-joint distances with separate open and close thresholds.
 const extended=[ [8,6],[12,10],[16,14],[20,18] ].filter(([tip,pip])=>dist(tip,0)>dist(pip,0)*(open?CONFIG.closeRatio:CONFIG.openRatio)).length;
 const next=extended>=3;const now=performance.now()/1000;if(next!==candidate){candidate=next;since=now}if(now-since>CONFIG.stableTime){if(open&&!candidate)endGesture();else open=candidate;}
 const palm=[0,5,9,13,17].reduce((a,i)=>({x:a.x+lm[i].x/5,y:a.y+lm[i].y/5}),{x:0,y:0});targetPoint.x=1-palm.x;targetPoint.y=palm.y;
 status(open?`Palm snow · Move to leave trails · Close your hand to stop`:`Hand detected · extended ${extended}/4 · Extend at least three fingers`);
 });}
 if(token!==session)return;
 // Warm up the first inference before entering the interactive state.
 if(!modelWarmed){loading('Almost ready','Preparing the first tracking frame. Keep this page open.');status('Preparing the first tracking frame…');
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 await withTimeout(hands.send({image:video}),30000,'First-frame preparation timed out. Please restart');modelWarmed=true;}
 if(token!==session)return;
 activate('camera');if(!gateOpen)$('gate-status').textContent='Camera ready · Show both open palms, then push toward the camera.';lastSeen=performance.now();status('Model ready · Place your hand in view');
 }catch(e){if(token!==session)return;stop();showError(e)}finally{$('gate-start').disabled=false;if(token===session)$('start').disabled=false;else pendingModel?.then(instance=>{if(instance&&instance!==hands)instance.close().catch(()=>{})}).catch(()=>{})}};
// Build snow textures once and reuse them for every frame.
// Three layers simulate depth using size, brightness and softness.
const snowSprites=CONFIG.depthScale.map((_,layer)=>{
 const sprite=document.createElement('canvas');sprite.width=sprite.height=64;
 const brush=sprite.getContext('2d');const gradient=brush.createRadialGradient(29,27,0,32,32,30);
 gradient.addColorStop(0,'rgba(255,255,255,1)');gradient.addColorStop(layer===2?.18:.35,'rgba(255,255,255,.95)');gradient.addColorStop(.6,'rgba(235,245,255,.3)');gradient.addColorStop(1,'rgba(235,245,255,0)');
 brush.fillStyle=gradient;brush.fillRect(0,0,64,64);return sprite;
});
function flake(p){
 const layer=p.depth,r=p.size*CONFIG.depthScale[layer]*2;
 ctx.globalAlpha=Math.sin(Math.PI*p.life/p.total)*CONFIG.depthOpacity[layer];
 ctx.drawImage(snowSprites[layer],p.x-r,p.y-r,r*2,r*2);
 ctx.globalAlpha=1;
}
function drawRelease(dt){
 if(!releaseWave)return;const wave=releaseWave;wave.age+=dt;if(wave.age>.75){releaseWave=null;return}
 const t=wave.age/.75;ctx.save();ctx.globalAlpha=(1-t)*.38*wave.strength;ctx.strokeStyle='#effaff';ctx.lineWidth=2*(1-t)+.5;
 ctx.beginPath();ctx.ellipse(wave.x,wave.y,18+t*135,12+t*90,0,0,Math.PI*2);ctx.stroke();ctx.restore();
}
function drawGlow(dt,now){
 glow+=((open?1:0)-glow)*(1-Math.exp(-CONFIG.glowResponse*dt));
 if(glow<.005)return;
 const x=screenPoint().x,y=screenPoint().y,r=CONFIG.glowRadius*(1+charge*.3)*(.9+.1*Math.sin(now/650));
 ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=glow;
 const gradient=ctx.createRadialGradient(x,y,0,x,y,r);gradient.addColorStop(0,'#dcf7ff70');gradient.addColorStop(.25,'#8bd9ff30');gradient.addColorStop(1,'#66c9ff00');ctx.fillStyle=gradient;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore();
}
function frame(now){const dt=Math.min((now-last)/1000,.05);last=now;ctx.clearRect(0,0,w,h);
 if(mode==='camera'){
 // Keep confirmed gestures while inference is in progress.
 if(!busy&&now-lastSeen>CONFIG.lostHandTimeout){endGesture();resetDual()}
 if(!busy&&now-lastTrack>1000/CONFIG.trackingFPS&&video.readyState>=2){busy=true;lastTrack=now;hands.send({image:video}).catch(error=>{if(mode==='camera'){console.error('Hand tracking failed',error);stop();showError(error)}}).finally(()=>busy=false)}
 }
 if(mode==='camera'){const blend=1-Math.exp(-CONFIG.renderFollow*dt);point.x+=(targetPoint.x-point.x)*blend;point.y+=(targetPoint.y-point.y)*blend;}
 if(open)charge=Math.min(1,charge+dt/CONFIG.chargeTime);
 drawGlow(dt,now);drawRelease(dt);
 const current={x:screenPoint().x,y:screenPoint().y};const previous=previousPoint||current;
 const dx=current.x-previous.x,dy=current.y-previous.y,distance=Math.hypot(dx,dy);
 if(open){
  // Interpolate emission along the palm path to avoid disconnected clumps.
  let orbitCount=particles.reduce((n,p)=>n+(p.orbit?1:0),0);
  const rate=CONFIG.emission*(dual.active&&orbitCount>=CONFIG.maxOrbitParticles?.3:1)+Math.min(CONFIG.motionEmission,distance/Math.max(dt,.001)/CONFIG.trailSpacing);
  credit+=rate*dt;const amount=Math.min(Math.floor(credit),CONFIG.maxParticles-particles.length);credit=Math.min(credit-Math.floor(credit),1);
  for(let i=0;i<amount;i++){const orbit=dual.active&&dual.formed&&orbitCount<CONFIG.maxOrbitParticles&&Math.random()<(dual.active?CONFIG.orbitFraction:CONFIG.singleOrbitFraction); if(orbit)orbitCount++;const depth=Math.floor(Math.random()*3),t=(i+Math.random())/amount,angle=Math.random()*Math.PI*2,life=CONFIG.lifetime*(.6+Math.random()*.4);particles.push({orbit,orbitAngle:angle,orbitRadius:CONFIG.orbitRadius*(.6+Math.random()*.6),depth,x:previous.x+dx*t+(Math.random()-.5)*24,y:previous.y+dy*t+(Math.random()-.5)*20,vx:Math.cos(angle)*CONFIG.speed+Math.max(-100,Math.min(100,dx/Math.max(dt,.001)*CONFIG.motionInfluence)),vy:Math.sin(angle)*CONFIG.speed-14+Math.max(-100,Math.min(100,dy/Math.max(dt,.001)*CONFIG.motionInfluence)),size:CONFIG.size*(.6+Math.random()*1.8),angle,spin:Math.random()-.5,life:orbit?life+CONFIG.chargeTime:life,total:orbit?life+CONFIG.chargeTime:life,color:CONFIG.colors[Math.floor(Math.random()*CONFIG.colors.length)]})}
 }else credit=0;
 previousPoint=current;
 particles=particles.filter(p=>{p.life-=dt;if(p.life<=0)return false;if(p.orbit&&open){
 // Smoothly follow orbit targets so snowballs do not jump between detections.
 p.orbitAngle+=CONFIG.orbitSpeed*dt;const radius=dual.active?(12+Math.min(1,dual.gap/.65)*CONFIG.dualRadius)*(p.orbitRadius/CONFIG.orbitRadius):p.orbitRadius*(1-.72*charge),blend=1-Math.exp(-CONFIG.followResponse*dt);
 p.x+=(screenPoint().x+Math.cos(p.orbitAngle)*radius-p.x)*blend;
 p.y+=(screenPoint().y+Math.sin(p.orbitAngle)*radius*.65-p.y)*blend;
 p.life=Math.max(p.life,1.2);flake(p);return true;
 }
 // Scatter existing particles after flight without creating additional particles.
 if(p.thrown&&p.burstIn!==undefined){p.burstIn-=dt;if(p.burstIn<=0){const a=Math.random()*Math.PI*2,speed=CONFIG.burstSpeed*(.55+Math.random()*.35);p.vx=p.vx*.08+Math.cos(a)*speed;p.vy=p.vy*.08+Math.sin(a)*speed-12;p.burstIn=undefined;p.life=1.3;p.total=1.6;}}
 p.vx+=Math.sin(now/900+p.angle)*dt*(p.thrown?2:8);p.vy+=dt*(p.thrown?25:9);p.x+=p.vx*dt*(p.thrown?1:CONFIG.depthSpeed[p.depth]);p.y+=p.vy*dt*(p.thrown?1:CONFIG.depthSpeed[p.depth]);p.angle+=p.spin*dt;flake(p);return true});const countLabel=`${particles.length} snow particles`;if($('count').textContent!==countLabel)$('count').textContent=countLabel;requestAnimationFrame(frame)}
requestAnimationFrame(frame);window.addEventListener('pagehide',stop);

// Show the gesture guide after entering the gate; keep it available during play.
const tutorial=$('tutorial');
function openTutorial(){endGesture();resetDual();$('tutorial-camera').textContent=stream?'Continue':'Enable camera';if(!tutorial.open)tutorial.showModal()}
function closeTutorial(){tutorial.close()}
$('show-tutorial').onclick=openTutorial;
$('tutorial-close').onclick=closeTutorial;
$('tutorial-skip').onclick=closeTutorial;
$('tutorial-camera').onclick=()=>{closeTutorial();if(!stream)$('start').click()};
$('tutorial-demo').onclick=()=>{closeTutorial();enterGate();$('demo').click()};

$('gate-start').onclick=()=>{$('start').click()};
$('gate-enter').onclick=enterGate;

// Window-filling layout is automatic; browser fullscreen requires a button click.
$('layout-toggle').onclick=()=>{
 const immersive=document.body.classList.toggle('immersive');
 $('layout-toggle').textContent=immersive?'Window view':'Immersive view';
};
$('fullscreen-toggle').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch(error){status('Fullscreen unavailable · Use immersive view instead')}
};
document.addEventListener('fullscreenchange',()=>{
 $('fullscreen-toggle').textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen';
});

$('restart-camera').onclick=()=>{if(!$('start').disabled)$('start').click()};
