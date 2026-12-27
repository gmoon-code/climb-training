'use strict';
const C=window.ClimbEngine,$=x=>document.getElementById(x),root=$('app');
const E=(tag,cls='',txt)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
const B=(txt,cls,fn)=>{let e=E('button',cls,txt);e.type='button';e.onclick=fn;return e;};
const P=(txt,cls='muted')=>E('p',cls,txt);
const panel=(title)=>{let x=E('div','panel');if(title)x.append(E('h2','',title));return x;};
const box=(cls,...nodes)=>{let x=E('div',cls);x.append(...nodes);return x;};
function F(label,type='text',value='',opts={}){let l=E('label','field',label),i=E(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;if(type==='checkbox')i.checked=!!value;else i.value=value??'';for(const [k,v] of Object.entries(opts))i[k]=v;l.append(i);if(type==='checkbox')l.prepend(i);return {l,i};}
function Sel(label,opts,value=''){let l=E('label','field',label),i=E('select');if(label)i.setAttribute('aria-label',label);for(const [v,n] of opts){let a=E('option','',n);a.value=v;i.append(a);}i.value=value;l.append(i);return {l,i};}
function line(a,b){return box('listrow',E('span','',a),E('span','small',b));}
function details(title){let d=E('details','panel');d.append(E('summary','',title));return d;}
function msg(el,txt){el.textContent=txt;}
let S=C.blank(),tab='train',timerRender=null,draft=null,editingGym=null,historyId=null,planDate=C.localDate(),planView='week',planExpanded=false,planEditing=false,planEditValues=null,assessmentScreen=null;
let observedDay=C.localDate(),observedZone=deviceZone(),trainScreen='home',draftDay='',dayNotice='';
let backupWarning='';
try{let x=JSON.parse(localStorage.getItem(C.KEY)||'null');if(x)S=C.normalize(x);else{const old=JSON.parse(localStorage.getItem('climb-training-v2')||'null');const old1=JSON.parse(localStorage.getItem('climb-training-v1')||'null');if(old||old1)S.legacy={v2:old,v1:old1};}}catch(e){backupWarning='Existing saved data could not be read. It has not been overwritten.';}
let blockedStorage=!!backupWarning;
function save(){if(blockedStorage){$('storageWarning').hidden=false;$('storageWarning').textContent=backupWarning;return;}try{localStorage.setItem(C.KEY,JSON.stringify(S));$('storageWarning').hidden=true;}catch(e){$('storageWarning').hidden=false;}}
// Never store the device's current calendar day in persisted training state.
function deviceZone(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'';}catch(e){return '';}}
function activeDateLabel(s,today){return s&&C.localDate(new Date(s.date))!==today?'Unfinished session from '+new Date(s.date).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})+'. Finish or end it before starting today’s session.':'';}
function refreshCalendar(redraw=true,now=new Date()){
 const today=C.localDate(now),zone=deviceZone(),changed=today!==observedDay||zone!==observedZone,oldDay=observedDay;
 const badge=$('deviceToday');if(badge){const text=now.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'});if(badge.textContent!==text)badge.textContent=text;}
 const prior=$('activeSessionDate');if(prior){const text=activeDateLabel(C.active(S),today);if(prior.textContent!==text)prior.textContent=text;prior.hidden=!text;}
 if(!changed)return false;
 observedDay=today;observedZone=zone;
 // Follow the new day if the user was looking at Today; preserve deliberately selected future/history dates.
 if(planDate===oldDay){planDate=today;planEditing=false;planEditValues=null;planExpanded=false;}else if(planDate<today&&planEditing){planEditing=false;planEditValues=null;}
 // An unstarted preview must be regenerated for the current date; an active workout is never replaced.
 if(draft){draft=null;draftDay='';dayNotice='The date or time zone changed. Review today’s session again before starting.';}
 if(redraw&&((tab==='train'&&!C.active(S)&&trainScreen!=='external')||tab==='plan'))render();
 return true;
}
function show(v){refreshCalendar(false);if(tab==='train'&&v!=='train')pauseCurrent();if(v==='plan'){planDate=C.localDate();planEditing=false;planEditValues=null;planExpanded=false;}tab=v;historyId=null;draft=null;draftDay='';assessmentScreen=null;for(let x of ['train','plan','progress','settings']){let b=$(x+'Tab');if(!b)continue;b.classList.toggle('active',x===v);b.setAttribute('aria-current',x===v?'page':'false');}render();window.scrollTo(0,0);}
function render(){refreshCalendar(false);timerRender=null;root.replaceChildren();if(tab==='train')train();else if(tab==='settings')settings();else if(tab==='plan')planUI();else progress();}
function timerText(sec){const n=Math.max(0,Math.floor(sec));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
function elapsed(c){return (c.acc||0)+(c.started?Math.max(0,Date.now()-c.started)/1000:0);}
function left(c){return Math.max(0,Math.ceil(c.duration-elapsed(c)));}
// Countdown alerts run entirely on the device. Browsers may require an initial tap
// for audio and may suspend both audio and timers when the phone is locked.
let restAudio=null,restClip=null,alertTest=null;
function restAlertMode(){return ['both','vibration','sound','android-notification','off'].includes(S.restAlert)?S.restAlert:'both';}
function soundEnabled(){const mode=restAlertMode();return mode==='both'||mode==='sound'||mode==='android-notification';}
function unlockRestAudio(){
 if(!soundEnabled())return Promise.resolve(null);
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return Promise.resolve(null);
  if(!restAudio||restAudio.state==='closed')restAudio=new Audio();
  const ctx=restAudio;if(ctx.state==='running')return Promise.resolve(ctx);
  return Promise.resolve(ctx.resume()).then(()=>ctx.state==='running'?ctx:null).catch(()=>null);
 }catch(e){return Promise.resolve(null);}
}
function cueSample(sec){
 // Clear, short two-tone cue at frequencies that small phone speakers reproduce well.
 const offset=sec<.24?sec:sec-.33;
 if(sec>=.24&&sec<.33||offset<0||offset>=.24)return 0;
 const envelope=Math.min(1,offset/.018,(.24-offset)/.04);
 return .48*envelope*Math.sin(2*Math.PI*(sec<.24?880:700)*offset);
}
function createRestClip(){
 if(restClip)return restClip;
 if(typeof window.Audio!=='function')return null;
 try{
  // Encode a tiny PCM WAV locally, so the media playback path also works offline.
  const hz=24000,count=Math.round(hz*.58),bytes=new Uint8Array(44+count*2),view=new DataView(bytes.buffer);
  const write=(offset,word)=>{for(let i=0;i<word.length;i++)bytes[offset+i]=word.charCodeAt(i);};
  write(0,'RIFF');view.setUint32(4,bytes.length-8,true);write(8,'WAVE');write(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,hz,true);view.setUint32(28,hz*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,count*2,true);
  for(let i=0;i<count;i++)view.setInt16(44+i*2,Math.round(32767*cueSample(i/hz)),true);
  let binary='';for(let i=0;i<bytes.length;i+=4096)binary+=String.fromCharCode(...bytes.subarray(i,i+4096));
  restClip=new window.Audio('data:audio/wav;base64,'+btoa(binary));restClip.preload='auto';restClip.volume=1;return restClip;
 }catch(e){return null;}
}
function prepareRestAudio(){if(!soundEnabled())return Promise.resolve(null);createRestClip();return unlockRestAudio();}
function playRestSound(ctx=restAudio){
 // Web Audio is a fallback when the browser rejects ordinary media playback.
 if(!ctx||ctx.state!=='running')return false;
 try{
  const t=ctx.currentTime;
  for(const [offset,freq] of [[0,880],[.33,700]]){
   const osc=ctx.createOscillator(),gain=ctx.createGain(),start=t+offset;
   osc.type='sine';osc.frequency.value=freq;gain.gain.setValueAtTime(0,start);
   gain.gain.linearRampToValueAtTime(.48,start+.018);gain.gain.linearRampToValueAtTime(.48,start+.20);gain.gain.linearRampToValueAtTime(0,start+.24);
   osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+.25);
   osc.onended=()=>{try{osc.disconnect();gain.disconnect();}catch(e){}};
  }
  return true;
 }catch(e){return false;}
}
function buzz(){
 try{if(typeof navigator.vibrate!=='function')return false;return navigator.vibrate([300,100,300])===true;}catch(e){return false;}
}
async function playAlertAudio(test=false){
 // Call play() directly, within the test's actual user gesture when applicable.
 const clip=createRestClip();
 const prepared=test?unlockRestAudio():null;
 if(clip){
  try{clip.currentTime=0;clip.muted=false;await clip.play();return 'media';}catch(e){}
 }
 const ctx=restAudio?.state==='running'?restAudio:prepared?await prepared:null;
 return playRestSound(ctx)?'web-audio':'blocked';
}
function notificationStatus(){
 const api=window.Notification;
 if(!api||!navigator.serviceWorker)return 'unsupported';
 if(api.permission==='denied')return 'denied';
 if(api.permission!=='granted'||S.restNotificationEnabled!==true)return 'not-enabled';
 return 'enabled';
}
async function enableRestNotifications(){
 const api=window.Notification;
 if(restAlertMode()!=='android-notification')return 'Select Sound + Android notification first.';
 if(!api||!navigator.serviceWorker)return 'This browser does not support system notifications. The ordinary sound alert is still available.';
 try{
  // Only this explicit Settings action requests permission; timers and tests never prompt.
  const permission=api.permission==='granted'?'granted':await api.requestPermission();
  if(permission!=='granted'){S.restNotificationEnabled=false;save();return 'Notification permission not granted. Sound remains enabled.';}
  S.restNotificationEnabled=true;save();return 'Notification alerts enabled. Press Test alert to check Android notification vibration.';
 }catch(e){return 'Could not request notification permission in this browser. Sound remains enabled.';}
}
async function sendRestNotification(test=false){
 const state=notificationStatus();if(state!=='enabled')return state;
 try{
  const registration=await navigator.serviceWorker.getRegistration();
  if(!registration?.active||typeof registration.showNotification!=='function')return 'worker-unavailable';
  // Recheck the opt-in in case the user switched modes while waiting.
  if(restAlertMode()!=='android-notification'||notificationStatus()!=='enabled')return 'off';
  await registration.showNotification(test?'Climbing rest alert test':'Rest finished',{
   body:test?'This is a test of the climbing timer notification.':'Your recovery timer has ended. Continue when you are ready.',
   icon:'../icon-192.png',tag:'climb-rest-alert',renotify:true,vibrate:[300,100,300],data:{climbRestAlert:true}
  });
  return 'sent';
 }catch(e){return 'failed';}
}
function boundedAlert(p,fallback,ms=3500){
 // Don't leave the tester on "Testing…" when a browser never resolves playback.
 let timer;return Promise.race([Promise.resolve(p).catch(()=>fallback),new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),ms);})]).finally(()=>clearTimeout(timer));
}
async function restAlert(test=false){
 const mode=restAlertMode(),vibration=mode==='both'||mode==='vibration'?(typeof navigator.vibrate!=='function'?'unsupported':buzz()?'accepted':'blocked'):'off';
 const soundTask=soundEnabled()?boundedAlert(playAlertAudio(test),'pending'):Promise.resolve('off');
 const notificationTask=mode==='android-notification'?boundedAlert(sendRestNotification(test),'pending'):Promise.resolve('off');
 const [sound,notification]=await Promise.all([soundTask,notificationTask]);
 return {vibration,sound,notification};
}
function alertReport(result){
 const v={accepted:'Vibration request accepted',blocked:'Vibration request blocked',unsupported:'Browser does not expose vibration',off:'Vibration off'}[result.vibration];
 const a={media:'Sound playback started','web-audio':'Sound alternate playback started',blocked:'Sound playback blocked or unavailable',pending:'Sound playback was not confirmed',off:'Sound off'}[result.sound];
 if(result.notification&&result.notification!=='off'){
  const n={sent:'Android notification sent; Android decides whether it vibrates', 'not-enabled':'Notification vibration not enabled — use Enable notifications',denied:'Notification permission denied',unsupported:'System notifications unavailable in this browser','worker-unavailable':'Notification service not ready — reopen the app',failed:'Notification could not be sent',pending:'Notification delivery was not confirmed'}[result.notification];
  return n+' · '+a+'.';
 }
 return v+' · '+a+'. If sound works but vibration is unavailable, try Sound + Android notification. No touch or keyboard feedback is required.';
}
function startAlertTest(status,delayed=false){
 if(restAlertMode()==='off'){msg(status,'Alerts are off. Choose a mode to test.');return;}
 alertTest=null;
 if(!delayed){msg(status,'Testing…');restAlert(true).then(r=>msg(status,alertReport(r))).catch(()=>msg(status,'Alert test failed. Sound and vibration could not be confirmed.'));return;}
 prepareRestAudio();alertTest={clock:{duration:5,acc:0,started:Date.now(),rung:false},status};msg(status,'Testing in 00:05');
}
function tickAlertTest(){
 if(!alertTest)return;
 const test=alertTest,remaining=left(test.clock);
 if(remaining){msg(test.status,'Testing in '+timerText(remaining));return;}
 alertTest=null;restAlert(false).then(r=>msg(test.status,alertReport(r))).catch(()=>msg(test.status,'Alert test failed. Sound and vibration could not be confirmed.'));
}
let restWake=null,wakePending=false,wakeAttempt=null;
function syncRestWakeLock(){
 const clock=activeRestClock(),visible=document.visibilityState==='visible';
 const shouldKeep=S.keepRestAwake!==false&&visible&&clock?.started&&left(clock)>0&&typeof navigator.wakeLock?.request==='function';
 if(!shouldKeep){
  wakeAttempt=null;
  if(restWake){const lock=restWake;restWake=null;try{Promise.resolve(lock.release()).catch(()=>{});}catch(e){}}
  return;
 }
 // Do not repeatedly request a lock rejected by the OS (e.g. battery saver).
 if(wakePending||wakeAttempt===clock||restWake)return;
 wakeAttempt=clock;wakePending=true;
 navigator.wakeLock.request('screen').then(lock=>{
  restWake=lock;
  lock.addEventListener?.('release',()=>{if(restWake===lock)restWake=null;},{once:true});
  if(S.keepRestAwake===false||document.visibilityState!=='visible'||activeRestClock()!==clock||!clock.started||left(clock)===0){restWake=null;return lock.release();}
 }).catch(()=>{}).finally(()=>{wakePending=false;});
}
function activeRestClock(){
 const s=C.active(S);if(!s)return null;const t=s.tasks[s.selected];
 if(s.transition?.to===s.selected&&t?.status==='pending')return s.transition.clock;
 if(t?.status==='pending'&&t.steps[t.at]?.kind==='rest')return t.clock;
 return null;
}
function finishCountdown(c,isRest){
 if(!c||!Number.isFinite(c.duration)||left(c)!==0||c.rung)return false;
 c.acc=c.duration;c.started=0;c.rung=true;save();
 if(isRest)restAlert();else buzz();
 return true;
}
function timer(c,sec,{rest=false,stopwatch=false}={}){
 const wrap=box('timerarea'),display=E('div','clock'),hint=P(''),btn=B('Start','primary',()=>{if(c.started){c.acc=elapsed(c);c.started=0;}else{if(!stopwatch&&left(c)===0)c.acc=0;c.started=Date.now();c.rung=false;}save();tick();});
 if(c.duration===undefined){Object.assign(c,{duration:sec,acc:0,started:rest?Date.now():0,rung:false});save();}
 let row=box('row');if(rest)row.append(B('+30 sec','secondary',()=>{c.duration+=30;c.rung=false;if(!c.started)c.started=Date.now();save();tick();}));row.append(btn,B('Reset','secondary',()=>{c.acc=0;c.started=rest?Date.now():0;c.rung=false;save();tick();}));wrap.append(display,hint,row);timerRender={c,display,hint,btn,stopwatch,rest};tick();return wrap;
}
function tick(){
 // Recovery continues even while viewing Plan, Progress or Settings. The persisted
 // rung flag prevents duplicate notifications on render, reload or visibility changes.
 tickAlertTest();syncRestWakeLock();
 const pendingRest=activeRestClock();if(pendingRest&&pendingRest!==timerRender?.c)finishCountdown(pendingRest,true);
 if(!timerRender)return;
 const {c,display,hint,btn,stopwatch,rest}=timerRender,n=stopwatch?Math.floor(elapsed(c)):left(c);
 display.textContent=timerText(n);if(!stopwatch&&n===0)finishCountdown(c,rest);
 btn.textContent=c.started?'Pause':!stopwatch&&n===0?'Restart':c.acc?'Resume':'Start timer';
 hint.textContent=stopwatch?(c.started?'Elapsed time':'Start when you begin.'):n===0?'Time is up. Continue only when ready.':c.started?'In progress':'Ready when you are.';
}
function pauseCurrent(){let s=C.active(S),t=s?.tasks[s.selected];if(t?.clock?.started&&t.steps[t.at]?.kind==='work'){t.clock.acc=elapsed(t.clock);t.clock.started=0;save();}}
function status(t){return t.status==='done'?'Completed':t.status==='skipped'?'Skipped':t.at?'In progress':'Upcoming';}
function weekStrip(now=new Date()){let row=E('div','week'),today=C.localDate(now),w=C.localDate(C.weekStart(now)),rows=C.calendarRows(S,{from:w,to:C.localDate(C.addDays(w,6)),now});for(let r of rows){let d=C.parseDay(r.date),el=E('div',(r.status==='Logged'?'trained':r.planned?'on':'')+(r.date===today?' is-today':''),C.DAY_NAMES[d.getDay()]);if(r.date===today)el.setAttribute('aria-current','date');el.append(E('div','',String(d.getDate())));row.append(el);}return row;}
function recoveryReminder(now=new Date()){
 const x=S.sessions.filter(x=>x.ended&&x.mode!=='rest'&&(x.mode==='external'||x.tasks.some(t=>C.completedWork(t).length))).sort((a,b)=>String(a.finishedAt||a.date).localeCompare(String(b.finishedAt||b.date))).at(-1);
 const age=x?+now-new Date(x.finishedAt||x.date):0;
 if(!x||x.recovery==='normal'||x.recovery==='poor'||age<12*3600000||age>=7*86400000)return null;
 const p=panel('How did you recover?');
 p.append(P('After '+new Date(x.date).toLocaleDateString()+'. This helps adjust the next workout; answer only if you have had enough time to assess recovery.'));
 const record=value=>{x.recovery=value;save();render();};
 p.append(box('row',B('Recovered normally','secondary',()=>record('normal')),B('Unusual fatigue / soreness','secondary',()=>record('poor'))),B('View session','link',()=>{show('progress');historyId=x.id;render();}));
 return p;
}
function trainingBalancePanel(g=C.gymOf(S),compact=false,now=new Date()){
 const balance=C.trainingBalance(S,g,now),p=compact?details('Training balance · past 7 days'):panel('Training balance');
 p.append(P('Recorded training days across locations (grade-specific project practice at this gym) · ordinary-week guides for '+balance.gym+'.'));
 if(balance.light)p.append(P('Recovery or a reduced-load week takes priority. Do not try to make up missed work.','notice'));
 for(const r of balance.rows){
  const row=box('coverage-row');row.append(box('coverage-name',E('strong','',r.label),E('span','muted',r.guide)),E('span','coverage-count',r.count+' '+(r.count===1?'day':'days')+(r.window===14?' / 14d':'')));
  p.append(row);
  if(r.reason&&(!compact||r.key==='fingerStrength'))p.append(P(r.reason,'coverage-note'));
 }
 p.append(P(balance.hardDays+' demanding '+(balance.hardDays===1?'day':'days')+' recorded in the past seven days. A day may cover several abilities. Counts describe exposure, not fitness or adequate maintenance.'),P('Targets are flexible guides. Do not add training to chase a number.'));
 return p;
}
function reportedPlanCard(g){
 const red=g.grades.find(z=>z.toLowerCase()==='red'),brown=g.grades.find(z=>z.toLowerCase()==='brown');
 if(!red||!brown||g.grades.indexOf(red)>=g.grades.indexOf(brown)||!g.equipment.includes('wall'))return null;
 const requested=new URLSearchParams(location.search).get('plan')==='red-brown';
 const matches=g.working===red&&g.project===brown;
 if(g.bridge&&matches&&['intermediate','experienced'].includes(S.profile.experience))return null;
 if(!requested&&!matches)return null;
 const p=panel('Red to Brown training');
 p.append(P('Use your reported starting point: Red is easy, Brown is challenging. Start project-focused programming immediately. This updates the ability settings for '+g.name+' only; your sessions, equipment and schedule are kept.'));
 p.append(B('Apply Red to Brown plan','primary full',()=>{if(blockedStorage){p.append(P('Saved data could not be read. Export or restore your backup first.','notice'));return;}if(!C.reportedRedBrown(S,g.id))return;save();dayNotice='Red to Brown training is active. Project work takes priority on your recovered hard days.';render();}));
 return p;
}
function train(){let s=C.active(S);if(s){trainScreen='session';sessionUI(s);return;}if(draft){trainScreen='draft';previewUI(draft);return;}trainScreen='home';let now=new Date(),screenDay=C.localDate(now),g=C.gymOf(S),p=panel('This week');p.append(weekStrip(now),P('Preferred training days: '+S.days.length+' · '+S.minutes+' min maximum'),B('View training plan','link',()=>show('plan')));root.append(p);const preset=reportedPlanCard(g);if(preset)root.append(preset);const reminder=recoveryReminder(now);if(reminder)root.append(reminder);
 let scheduled=C.dayPlan(S,screenDay,now),alreadyLogged=!!scheduled?.actual?.length,suggested=scheduled?.planned&&!alreadyLogged?scheduled.intent:'recovery',c=panel('Train today'),gym=Sel('Location',S.gyms.map(g=>[g.id,g.name]),scheduled?.planned?scheduled.gymId:S.gymId),time=F('Available minutes','number',scheduled?.planned&&!alreadyLogged?scheduled.minutes:alreadyLogged?Math.min(S.minutes,45):S.minutes,{min:20,max:180,step:5}),focus=Sel('Session focus',[['','Recommended: '+C.INTENTS[suggested]],...Object.entries(C.INTENTS).filter(([k])=>k!=='calibrate'&&k!=='home')],'');
 let sleep=Sel('Sleep & energy',[['normal','Normal for me'],['tired','Unusually tired / poor sleep'],['unknown','Not sure']],'normal'),sore=Sel('Soreness / pain',[['none','No unusual soreness or pain'],['tired','Unusual soreness / fatigue'],['pain','New or worsening pain']],'none');
 if(dayNotice){c.append(P(dayNotice,'notice'));dayNotice='';}if(g.bridge&&g.working&&g.project)c.append(P('Current progression: '+g.working+' practice and '+g.project+' projects.'));c.append(P(alreadyLogged?'There is already a training or rest log for today. If you choose another visit, start with an easy session.':scheduled?.planned?'From your plan: '+C.INTENTS[suggested]+'.':'No training scheduled today. If you choose to climb, an easy technique visit is recommended.'),gym.l,box('fields',time.l,focus.l),sleep.l,sore.l);if(S.legacy?.v2&&!S.sessions.length)c.append(P('Original V2 records are archived, but recent loading is not inferred from them. Log recent outside training before beginning a demanding workout.','notice'));
 if(!C.gymOf(S,gym.i.value).comfort||!C.gymOf(S,gym.i.value).working||S.profile.experience==='unknown')c.append(P('Complete your gym grades and training experience in Settings to unlock harder workouts. You can start with easy familiarisation.','notice'));
 const m=P('','status');c.append(B('Review today’s session','primary full',()=>{if(refreshCalendar()||C.localDate()!==screenDay)return;if(+time.i.value<20||+time.i.value>180||!Number.isFinite(+time.i.value)){msg(m,'Choose 20–180 minutes.');return;}let readiness=sore.i.value==='pain'?'pain':sore.i.value==='tired'||sleep.i.value==='tired'?'tired':sleep.i.value==='unknown'?'unknown':!focus.i.value&&scheduled?.light?'tired':'normal';let asOf=new Date();draft=C.createPlan(S,{gymId:gym.i.value,minutes:+time.i.value,readiness,intent:focus.i.value||suggested,now:asOf});draftDay=C.localDate(asOf);render();}),m,B('Log a session outside the app','link',externalLog),B('Repeatable assessments','link',()=>{progressGym=gym.i.value;show('progress');$('assessments')?.scrollIntoView({block:'start'});}));root.append(c);
 let recent=S.sessions.filter(x=>x.ended).at(-1);if(recent){const d=panel('Last session');d.append(P(new Date(recent.date).toLocaleDateString()+' · '+(C.INTENTS[recent.intent]||'Other training')),B('View recorded work','secondary full',()=>{show('progress');historyId=recent.id;render();}));root.append(d);} }
const SHORT_INTENT={limit:'Project',aero:'Endur.',dynamic:'Dynamic',power:'Power',mixed:'Boulder',recovery:'Easy',home:'Strength',calibrate:'Intro',external:'Other',assess:'Check'};
const formatDay=(date,opts={weekday:'short',month:'short',day:'numeric'})=>C.parseDay(date)?.toLocaleDateString(undefined,opts)||date;
function dateRange(a,b){return formatDay(a,{month:'short',day:'numeric'})+' – '+formatDay(b,{month:'short',day:'numeric',year:'numeric'});}
function setPlanDate(date,reveal=false){if(!C.parseDay(date))return;planDate=date;planExpanded=false;planEditing=false;planEditValues=null;render();if(reveal)$('planDetail')?.scrollIntoView({block:'nearest'});}
function planGo(delta){
 let d=C.parseDay(planDate)||new Date();
 if(planView==='week')d=C.addDays(d,delta*7);
 else if(planView==='month'){d.setDate(1);d.setMonth(d.getMonth()+delta);}
 else d=C.addDays(C.cycleInfo(S,planDate).cycleStart,delta*84);
 let next=C.localDate(d),diff=C.daysBetween(C.localDate(),next);if(diff<-365||diff>365)return;setPlanDate(next);
}
function planTitle(row){if(row.actual.length){let a=row.actual.at(-1);return a.mode==='rest'?'Rest day':C.INTENTS[a.intent]||'Other training';}return row.planned?C.INTENTS[row.intent]:'Rest day';}
function planUI(){
 const now=new Date(),today=C.localDate(now),selected=C.parseDay(planDate)||now,info=C.cycleInfo(S,planDate,now),head=panel('Training plan');
 let tabs=box('row plan-tabs');for(const [value,label] of [['week','Week'],['month','Month'],['cycle','12 weeks']]){let b=B(label,'choice',()=>{planView=value;planExpanded=false;planEditing=false;planEditValues=null;render();});b.setAttribute('aria-pressed',String(planView===value));tabs.append(b);}head.append(tabs);
 let heading=planView==='week'?dateRange(C.localDate(C.weekStart(selected)),C.localDate(C.addDays(C.weekStart(selected),6))):planView==='month'?selected.toLocaleDateString(undefined,{month:'long',year:'numeric'}):'Cycle '+info.cycle+' · '+dateRange(info.cycleStart,C.localDate(C.addDays(info.cycleStart,83)));
 let prev=B('‹','secondary calendar-arrow',()=>planGo(-1)),next=B('›','secondary calendar-arrow',()=>planGo(1));prev.disabled=planView==='cycle'&&info.cycle<=1;prev.setAttribute('aria-label','Previous '+planView);next.setAttribute('aria-label','Next '+planView);
 head.append(box('calendar-nav',prev,E('h3','calendar-title',heading),next),B('Today','link',()=>{refreshCalendar(false);if(planView==='cycle')planView='week';setPlanDate(C.localDate());}));
 root.append(head,reviewPanel(C.gymOf(S),true));
 if(planView==='cycle'){cycleUI(info,today);return;}
 if(planView==='week'){
  const from=C.localDate(C.weekStart(selected)),rows=C.calendarRows(S,{from,to:C.localDate(C.addDays(from,6)),now}),list=panel();
  for(let r of rows){let day=C.parseDay(r.date),b=B('','plan-day',()=>setPlanDate(r.date,true));b.setAttribute('aria-pressed',String(r.date===planDate));b.setAttribute('aria-label',formatDay(r.date)+' · '+planTitle(r)+' · '+r.status);
   let when=box('plan-date',E('span','muted',C.DAY_NAMES[day.getDay()]),E('strong','',String(day.getDate()))),text=box('plan-day-text',E('strong','',planTitle(r)),E('span','muted',r.actual.length?r.status+(r.actual.length>1?' · '+r.actual.length+' entries':''):r.planned?r.minutes+' min · '+r.status:r.status));
   b.append(when,box('plan-dot '+(r.actual.length?'done':r.planned?'planned':'rest')),text);if(r.date===today)b.append(E('span','small today-mark','Today'));list.append(b);}
  root.append(list);
 }else{
  let first=new Date(selected.getFullYear(),selected.getMonth(),1,12),last=new Date(selected.getFullYear(),selected.getMonth()+1,0,12),start=C.localDate(C.weekStart(first)),end=C.localDate(C.addDays(C.weekStart(last),6)),rows=C.calendarRows(S,{from:start,to:end,now}),p=panel(),grid=E('div','month-grid');
  for(const d of ['M','T','W','T','F','S','S'])grid.append(E('span','month-label',d));
  for(let r of rows){let d=C.parseDay(r.date),a=r.actual.at(-1),k=a?a.intent:r.intent,b=B('','month-day '+(d.getMonth()===selected.getMonth()?'':'outside')+(r.actual.length?' logged':r.planned?' planned':''),()=>setPlanDate(r.date,true));b.setAttribute('aria-pressed',String(r.date===planDate));b.setAttribute('aria-label',formatDay(r.date)+' · '+planTitle(r)+' · '+r.status);if(r.date===today)b.classList.add('is-today');b.append(E('strong','',String(d.getDate())),E('span','month-focus',a?.mode==='rest'?'Rest':SHORT_INTENT[k]||'Rest'));grid.append(b);}
  p.append(grid,P('Select any date to view or edit the session.'));root.append(p);
 }
 const row=C.dayPlan(S,planDate,now);if(row)planDayUI(row,today);
 if(planView==='week')root.append(trainingBalancePanel(C.gymOf(S,row?.gymId),true,now));
 root.append(B('Change regular training days','link',()=>show('settings')));
}
function cycleUI(info,today){
 let p=panel('Training cycle'),start=info.cycleStart,end=C.localDate(C.addDays(start,83)),rows=C.calendarRows(S,{from:start,to:end}),current=C.cycleInfo(S,today);
 p.append(P('A provisional sequence of climbing goals. Exact exercises and progression are recalculated from recorded work and recovery, not from the week number alone. Dedicated finger work and supplementary strength are allocated within these sessions, according to current coverage, equipment and recovery.','copy'));
 for(const ph of C.PHASES){let part=box('phase-block');let isCurrent=info.cycle===current.cycle&&current.week>=ph.from&&current.week<=ph.to&&!current.before;const projectPhase=C.gymOf(S).bridge&&ph.from===1;part.append(E('h3','',projectPhase?'Project movement & volume':ph.name),P(projectPhase?'Practise project moves on recovered hard days, with working-grade volume, endurance and technique between them.':ph.goal,'muted'));
  let weeks=box('phase-weeks');for(let w=ph.from;w<=ph.to;w++){let a=C.localDate(C.addDays(start,(w-1)*7)),b=C.localDate(C.addDays(a,6)),rr=rows.filter(r=>r.date>=a&&r.date<=b),planned=rr.filter(r=>r.planned&&r.date>=today&&!r.actual.length).length,logged=rr.filter(r=>r.status==='Logged').length,btn=B('','cycle-week '+(isCurrent&&w===current.week?'selected':''),()=>{planView='week';setPlanDate(a);});btn.append(E('strong','','Week '+w+(isCurrent&&w===current.week?' · current':'')),E('span','muted',dateRange(a,b)),E('span','muted',logged+' logged'+(planned?' · '+planned+' upcoming':'')+([4,8,12].includes(w)?' · Review':'')));weeks.append(btn);}part.append(weeks);p.append(part);}
 p.append(P('Review unfamiliar-problem completions, project links, comparable endurance work and recovery before the next cycle. A new cycle does not automatically raise grades or load.'));
 const g=C.gymOf(S),e=C.gradeEvidence(S,g),objective=C.onWallEvidence(S,g);if(g.target)p.append(P('Goal at '+g.name+': '+g.target+' (current working grade: '+(g.working||'not assessed')+').'));if(objective.focus)p.append(P('Current practice focus: '+C.LIMITERS[objective.focus.limiter]+'.','notice'));if(e.newWorkingSends)p.append(P(g.name+': '+e.newWorkingSends+' distinct new working-grade completions with control. '+(e.suggestion||'Continue collecting comparable results.'),'notice'));
 root.append(p,B('View recorded progress','secondary full',()=>show('progress')));
}
function planDayUI(r,today){
 let p=panel(formatDay(r.date,{weekday:'long',month:'long',day:'numeric'}));p.id='planDetail';p.append(E('h3','',planTitle(r)));
 if(r.actual.length){for(const a of r.actual){let label=C.INTENTS[a.intent]||'Other training';p.append(B(label+' · '+(a.ended?'View log':'Resume'),'secondary full',()=>{if(!a.ended){show('train');return;}show('progress');historyId=a.id;render();}));}root.append(p);return;}
 if(r.date<today){p.append(P(r.status==='Not logged'?'No session was logged for this day. Missed sessions do not accumulate or increase future load.':r.status));root.append(p);return;}
 if(r.planned){p.append(P(r.gymName+' · '+r.minutes+' min available'+(r.date>today?' · Provisional':'')));if(r.nominal!==r.intent)p.append(P('Originally: '+C.INTENTS[r.nominal]));for(const reason of r.reasons)p.append(P(reason,'notice'));
  if(r.date===today)p.append(B('Review with today’s readiness','primary full',()=>{show('train');}));
  let preview=B(planExpanded?'Hide exercise preview':'Preview exercises','secondary full',()=>{planExpanded=!planExpanded;render();});p.append(preview);
  if(planExpanded){let draft=C.forecastSession(S,r);if(draft){let a=C.allocation(draft.tasks);let d=box('plan-preview');d.append(P(C.INTENTS[draft.intent]+' · '+draft.estimated+' min estimated'));if(draft.gym.equipment.includes('wall'))d.append(line('Climbing practice (with rests)',Math.round(a.climbing/60)+' min'),line('Supplementary strength',Math.round(a.supplementary/60)+' min'));if(a.finger)d.append(line('Dedicated finger work',Math.round(a.finger/60)+' min'));for(let [i,t] of draft.tasks.entries())d.append(taskPreview(t,draft.tasks[i-1],!!draft.protocol));d.append(P('Preview uses recorded results available now. Readiness, recovery, equipment and actual performance are checked again when you train.'));p.append(d);}}
 }else p.append(P('No training scheduled. Rest or add a session if you are recovered.'));
 p.append(B(planEditing?'Close editor':r.planned?'Edit session':'Add session','secondary full',()=>{planEditing=!planEditing;planEditValues=null;render();}));
 if(planEditing){const values=planEditValues?.date===r.date?planEditValues:{date:r.date,intent:r.nominal||'mixed',gymId:r.gymId,minutes:r.minutes||S.minutes,move:C.localDate(C.addDays(r.date,1))};planEditValues=values;
  let edit=box('plan-edit'),focus=Sel('Session focus',Object.entries(C.INTENTS),values.intent),gym=Sel('Location',S.gyms.map(g=>[g.id,g.name]),values.gymId),mins=F('Available minutes','number',values.minutes,{min:20,max:180,step:5}),message=P('','status');
  focus.i.onchange=()=>values.intent=focus.i.value;gym.i.onchange=()=>values.gymId=gym.i.value;mins.i.oninput=()=>values.minutes=mins.i.value;
  edit.append(focus.l,gym.l,mins.l,message,B('Save this date','primary full',()=>{if(!C.setDay(S,r.date,{intent:focus.i.value,gymId:gym.i.value,minutes:mins.i.value})){msg(message,'Choose a valid session and a duration of 20–180 minutes.');return;}save();planEditing=false;planEditValues=null;planExpanded=false;render();}));
  if(r.planned){let move=F('Move to a different date','date',values.move,{min:today,max:C.localDate(C.addDays(today,365))});move.i.oninput=()=>values.move=move.i.value;edit.append(move.l,B('Move session','secondary full',()=>{if(!C.moveDay(S,r.date,move.i.value)){msg(message,'Choose a future date without scheduled or logged training.');return;}save();setPlanDate(move.i.value);}),B('Make this a rest day','link',()=>{if(C.setDay(S,r.date,{rest:true})){save();planEditing=false;planEditValues=null;planExpanded=false;render();}}));}
  if(r.override)edit.append(B('Restore regular schedule for this date','link',()=>{if(C.setDay(S,r.date,null)){save();planEditing=false;planEditValues=null;planExpanded=false;render();}}));p.append(edit);
 }else if(r.override)p.append(P('This date has an individual schedule change.'));
 root.append(p);
}
function instructionList(text){const parts=String(text||'').split('\n').map(p=>p.trim()).filter(Boolean);if(parts.length<=1)return P(parts[0]||'','copy');const list=E('ol','exercise-instructions');for(const part of parts)list.append(E('li','',part));return list;}
function savedStepText(t,z){
 // Don't rewrite an already-started prescription or its recorded steps.
 // For older broad timed blocks, show concrete examples within the saved timer.
 if(t.variant==='mobility'&&z.title==='Hips & ankles')return 'Start with 30 seconds of seated hip switches on a clear mat: bend knees, place hands behind you, and gently rotate knees toward each side. If there is no clear floor, use alternating standing hip openers with stable support.\nFor 30 seconds on each side, face a stable support with one foot forward, keep its heel down and gently rock the knee forward over the toes. No forced range.';
 if(t.variant==='mobility'&&z.title==='Shoulders & wrists')return 'For 45 seconds, gently roll the shoulders forward and backward, keeping the neck relaxed.\nFor 45 seconds, make small wrist circles in both directions and slowly open and close your hands. Never pull on fingers.';
 if(t.variant==='warm'&&z.title==='General warm-up'&&!z.text.includes('saved assessment'))return 'March or walk briskly for 2 minutes, gradually warming up without fatigue.\nUse 30 seconds each for shoulder rolls and wrist circles with hand opens.\nSpend 1 minute alternating supported knee lifts outward, then 30 seconds per side on ankle rocks with heel down and knee tracking over toes.';
 if(t.variant==='warm'&&z.title==='Movement preparation')return 'Spend one minute each on bodyweight squats, unloaded hip hinges, comfortable arm reaches and easy calf raises.\nFor each movement, do 6–8 controlled reps, then rest for the rest of that minute. Keep ranges comfortable and movements slow.';
 return z.text;
}
function stepDose(z){
 if(z.kind==='rest')return timerText(z.sec);
 if(z.unit==='attempt'||z.unit==='catch')return '1 attempt'+(z.sec?' · up to '+timerText(z.sec):'');
 if(z.unit==='sec')return timerText(z.sec||z.target||0);
 if(z.unit==='per side')return z.target+' reps / side';
 if(z.target!==null&&z.target!==undefined&&z.unit)return z.target+' '+z.unit;
 return z.sec?timerText(z.sec):'';
}
function taskPreview(t,previous,protocol=false){
 const out=box('exercise-preview'),sec=C.estimateTask(t)+C.transition(previous,t);
 out.append(line(t.name,Math.ceil(sec/60)+' min'));
 const d=E('details','move-preview');d.append(E('summary','','See sets and rests'));
 const effort=!protocol&&C.taskEffort(t);if(effort)d.append(P(effort,'copy'));
 const transition=C.transition(previous,t);if(transition)d.append(line('Rest before exercise',timerText(transition)));
 for(const z of t.steps)d.append(line(z.title,stepDose(z)));
 out.append(d);return out;
}
function previewUI(plan){let c=panel(plan.protocol?.name||C.INTENTS[plan.intent]);c.append(P(plan.gym.name+' · '+(plan.mode==='rest'?'Rest':plan.estimated+' min estimated / '+plan.minutes+' min available')));
 if(plan.mode!=='rest'&&plan.gym.equipment.includes('wall')){let al=C.allocation(plan.tasks),minute=n=>Math.round(n/60)+' min';c.append(line('Climbing practice (with rests)',minute(al.climbing)),line('Warm-up',minute(al.warm)),line('Supplementary strength',minute(al.supplementary)));if(al.finger)c.append(line('Supported finger training',minute(al.finger)));c.append(P('Climbing is the primary work. Estimates include recovery, not continuous time on the wall.'));}
 if(plan.reasons.length){let d=E('details','spaced');d.open=true;d.append(E('summary','','Why this session?'));for(let r of plan.reasons)d.append(P(r));c.append(d);}
 plan.tasks.forEach((t,i)=>c.append(taskPreview(t,plan.tasks[i-1],!!plan.protocol)));c.append(P('Estimates include recovery. Extend rest or end early when needed.','subtle'),B(plan.mode==='rest'?'Record rest day':'Start session','primary full',()=>{const now=new Date();if(refreshCalendar()||draftDay!==C.localDate(now)||draft!==plan){draft=null;draftDay='';dayNotice='Review today’s session again before starting.';render();return;}let s=C.sessionFrom(plan,now);S.sessions.push(s);S.active=s.ended?null:s.id;draft=null;save();render();}),B('Change session','secondary full',()=>{draft=null;render();}));root.append(c);}
function current(s){return s.tasks[s.selected];}
function nextPending(s,i){let n=s.tasks.findIndex((t,j)=>j>i&&t.status==='pending');return n>=0?n:s.tasks.findIndex(t=>t.status==='pending');}
function startedTask(t){return !!t&&(t.at>0||t.logs.length||t.status==='done'||t.clock?.started||t.clock?.acc>0);}
function setTransition(s,from,to,force=false){let a=s.tasks[from],b=s.tasks[to];let sec=C.transition(a,b);s.transition=sec&&(force||startedTask(a))?{to,from,name:a.name,sec,clock:{duration:sec,acc:0,started:Date.now(),rung:false}}:null;}
function selectTask(s,i){if(i<0||i>=s.tasks.length)return;let prev=s.selected;pauseCurrent();if(s.fingerFinisher&&i<prev&&!['finger-prep','finger','finger-light','finger-cooldown'].includes(s.tasks[i].variant)){s.finisherGripReady=false;if(s.tasks.some(q=>['finger','finger-light'].includes(q.variant)&&startedTask(q)))s.fingerLoadConcern=true;}if(s.protocol&&prev!==i)s.protocolDeviated=true;if(prev===i){s.reviewComplete=s.tasks[i].status!=='pending';render();return;}const source=s.transition?.from??prev;let old=s.tasks[source];s.selected=i;s.reviewComplete=s.tasks[i].status!=='pending';if(s.tasks[i].status==='pending'&&(startedTask(old)||s.transition))setTransition(s,source,i,true);else s.transition=null;save();render();}
function conclude(s,t,skip=false){if(skip&&t.hard&&startedTask(t)){t.exposureUncertain=true;if(t.variant==='finger'&&t.doseVersion===2)s.fingerLoadConcern=true;}t.status=skip?'skipped':'done';t.doneAt=new Date().toISOString();t.clock=null;let i=s.tasks.indexOf(t),n=nextPending(s,i);if(n<0){s.transition=null;s.readyToFinish=true;}else{s.selected=n;setTransition(s,i,n);}save();render();}
function endSession(s){if(!confirm('End the session and keep recorded work?'))return;for(let t of s.tasks){if(t.status==='pending'){if(t.hard&&startedTask(t))t.exposureUncertain=true;if(t.logs.some(z=>z.recorded&&z.kind==='work'))t.summary=C.summarize(t,'unknown',null,t.setup);t.status='skipped';t.clock=null;}}s.ended=true;s.finishedAt=new Date().toISOString();s.transition=null;S.active=null;save();render();}
function sessionChallenge(value=''){return Sel('How challenging was this session? (optional)',[['','Not recorded'],['easy','Too easy — substantial capacity left'],['right','Appropriate for its goal'],['hard','Too demanding']],value||'');}
function sessionUI(s){let t=current(s),top=E('div');top.append(E('h2','',s.protocol?.name||C.INTENTS[s.intent]||'Training'),P(s.gym.name+' · '+s.estimated+' min estimated'));let startedEarlier=P(activeDateLabel(s,C.localDate()),'notice');startedEarlier.id='activeSessionDate';startedEarlier.hidden=!startedEarlier.textContent;top.append(startedEarlier);let bar=E('div','bar'),fill=E('span');fill.style.width=(s.tasks.filter(t=>t.status!=='pending').length/s.tasks.length*100)+'%';bar.append(fill);top.append(bar);root.append(top);
 let o=details('Session overview · choose exercise');o.open=!!s.overviewOpen;o.ontoggle=()=>{s.overviewOpen=o.open;save();};
 for(let [i,x] of s.tasks.entries()){let b=B(x.name,'',()=>{s.overviewOpen=false;selectTask(s,i);});if(i===s.selected)b.classList.add('selected');o.append(box('listrow',b,E('span','small',status(x))));}root.append(o);
 if(s.readyToFinish&&s.tasks.every(t=>t.status!=='pending')&&t.status!=='pending'&&!s.reviewComplete){let c=panel('Session complete'),ch=sessionChallenge(s.challenge);c.append(ch.l,P('After you have had time to recover, record your recovery in Progress. Until then it remains unassessed.'),B('Finish and save','primary full',()=>{s.challenge=ch.i.value;s.finishedAt=new Date().toISOString();s.ended=true;S.active=null;save();render();}));root.append(c);}
 else if(t.status!=='pending'){reviewUI(s,t);if(s.tasks.every(x=>x.status!=='pending'))root.append(B('Back to session summary','secondary full',()=>{s.reviewComplete=false;s.readyToFinish=true;save();render();}));}
 else if(s.transition&&s.transition.to===s.selected){let tr=s.transition,c=panel('Rest before '+t.name);c.classList.add('guide');c.append(P('After '+tr.name),P('Relax, breathe, and let the relevant muscles recover. Add extra time if needed.','copy'),timer(tr.clock,tr.sec,{rest:true}),B('Rest finished','primary full',()=>{if(left(tr.clock)>0&&!confirm('End recovery early? Continue only if fully ready.'))return;if(s.protocol&&left(tr.clock)>0)s.protocolDeviated=true;s.transition=null;save();render();}));root.append(c);}
 else if((t.hard||['finger-prep','finger-light'].includes(t.variant)||s.protocol&&t.variant!=='warm')&&s.tasks[0].variant==='warm'&&s.tasks[0].status!=='done'){let c=panel(t.name);c.append(P('Complete the warm-up first before demanding work.'),B('Go to warm-up','primary full',()=>selectTask(s,0)),B('Skip this exercise','secondary full',()=>conclude(s,t,true)));root.append(c);}
 else if(s.fingerLoadConcern&&(t.hard||['finger-prep','finger-light'].includes(t.variant))&&!s.protocol){
  let c=panel(t.name);c.append(P('Finger loading exceeded the planned effort or ended early. Leave further demanding grip work for a recovered session; choose easier work or finish for today.'),B('Skip demanding exercise','primary full',()=>conclude(s,t,true)),B('Choose a different exercise','secondary full',()=>{s.overviewOpen=true;save();render();}));root.append(c);
 }
 else if(s.fingerFinisher&&!s.finisherGripReady&&(['finger-prep','finger-light'].includes(t.variant)||t.variant==='finger'&&C.fingerPrepComplete(s.tasks.find(q=>q.variant==='finger-prep')))){
  let c=panel(t.name),i=s.tasks.findIndex((q,j)=>j<s.selected&&!['finger-prep','finger','finger-light','finger-cooldown'].includes(q.variant)&&q.status==='pending');
  if(i>=0){c.append(P('Finish or intentionally skip the earlier exercises before starting finger loading.'),B('Go to remaining exercise','primary full',()=>selectTask(s,i)));}
  else{c.append(P('After the final recovery, check your grip. Continue only if your fingers are pain-free, there is no pump or unusual fatigue, and control feels normal.'),B('Grip feels normal and pain-free','primary full',()=>{s.finisherGripReady=true;save();render();}));}
  c.append(B('Skip loaded finger exercises','secondary full',()=>{for(const f of s.tasks.filter(q=>q!==t&&['finger-prep','finger','finger-light'].includes(q.variant)&&q.status==='pending')){if(f.hard&&startedTask(f))f.exposureUncertain=true;f.status='skipped';f.doneAt=new Date().toISOString();f.clock=null;}conclude(s,t,true);}));root.append(c);
 }
 else if(!s.fingerFinisher&&s.projectFirst&&!s.postProjectGripReady&&(t.variant==='finger-prep'||t.variant==='finger'&&C.fingerPrepComplete(s.tasks.find(q=>q.variant==='finger-prep')))){
  let c=panel(t.name),i=s.tasks.findIndex(q=>q.variant==='project');
  if(i>=0&&s.tasks[i].status==='pending'){c.append(P('Project practice comes first today. Finish or intentionally skip that block before starting finger loading.'),B('Go to project practice','primary full',()=>selectTask(s,i)));}
  else{c.append(P('After the project recovery, check your grip. Continue only if your fingers are pain-free, there is no pump or unusual fatigue, and control feels normal.'),B('Grip feels normal and pain-free','primary full',()=>{s.postProjectGripReady=true;save();render();}));}
  c.append(B('Skip finger training','secondary full',()=>{const f=s.tasks.find(q=>q.variant==='finger'&&q.status==='pending');if(f&&f!==t){if(startedTask(f))f.exposureUncertain=true;f.status='skipped';f.doneAt=new Date().toISOString();f.clock=null;}conclude(s,t,true);}));root.append(c);
 }
 else if(t.variant==='finger'&&t.doseVersion===2&&s.tasks.some(q=>q.variant==='finger-prep'&&!C.fingerPrepComplete(q))){
  let c=panel(t.name),i=s.tasks.findIndex(q=>q.variant==='finger-prep');
  c.append(P('Complete the light finger preparation before these holds. If you skipped it because of discomfort, skip the strength block too.'),B('Go to finger preparation','primary full',()=>selectTask(s,i)),B('Skip finger strength','secondary full',()=>conclude(s,t,true)));root.append(c);
 }
 else if(t.at>=t.steps.length){resultUI(s,t);}
 else{guideUI(s,t);}
 let nav=box('row'),prev=B('← Previous exercise','secondary',()=>selectTask(s,s.selected-1)),next=B('Next exercise →','secondary',()=>selectTask(s,s.selected+1));prev.disabled=s.selected===0;next.disabled=s.selected===s.tasks.length-1;root.append(box('row',prev,next));
 if(t.status==='pending')root.append(B('Restart this exercise','link',()=>restartUI(s,t)));
 let ns=details('Session notes');let n=F('','textarea',s.notes,{maxLength:3000});n.i.oninput=()=>{s.notes=n.i.value;save();};ns.append(n.l);root.append(ns,B('End session now','link',()=>endSession(s)));}
function guideUI(s,t){
 const upgrade=C.upgradeWarmup(s,t);
 if(upgrade.changed)save();
 if(upgrade.needsCount){
  pauseCurrent();
  const c=panel('Resume '+upgrade.title.toLowerCase()),count=Sel('How many of these easy attempts have you already done?',[['','Choose'],...Array.from({length:upgrade.max+1},(_,i)=>[String(i),i===upgrade.max?String(i)+' or more':String(i)])],'');
  c.append(P('This older session used one combined timer. Step off safely, select how many attempts you have already made, then continue with individual attempt and rest timers.'),count.l);
  if(s.protocol)c.append(P('Changing the warm-up means this assessment will be saved without comparison to older tests.','notice'));
  let status=P('','status');c.append(status,B('Continue with separate timers','primary full',()=>{if(count.i.value===''){msg(status,'Select the number already attempted.');return;}C.upgradeWarmup(s,t,+count.i.value);if(t.at>=t.steps.length)conclude(s,t);else{save();render();}}));root.append(c);return;
 }
 let z=t.steps[t.at],isRest=z.kind==='rest',c=panel(isRest?'Rest':t.name);c.classList.add('guide');let w=t.steps.filter(x=>x.kind==='work'),i=t.steps.slice(0,t.at+1).filter(x=>x.kind==='work').length,oneWarmAttempt=t.variant==='warm'&&z.unit==='attempt';
 if(!isRest){let desc=z.unit==='sec'?' · '+timerText(z.target):z.unit==='attempt'||z.unit==='catch'?' · one attempt':' · '+z.target+' '+z.unit;c.append(E('h3','',z.title+(z.target!==null?desc:'')));if(t.kind==='climb'&&(z.unit==='attempt'||z.unit==='catch'))c.append(P(w.length+' total attempts across this exercise. Finish one attempt before continuing.'));}
 if(!isRest&&!s.protocol){const effort=C.taskEffort(t);if(effort)c.append(P(effort,'effort-guide'));}
 c.append(instructionList(s.protocol?z.text:savedStepText(t,z)));if(!isRest&&!s.protocol&&s.mode==='normal'){let cue=C.attemptCue(t);if(cue)c.append(P(cue,'notice'));}if(oneWarmAttempt)c.append(P('Up to '+timerText(z.sec)+'. Finish immediately after one attempt; you do not need to wait for this timer.','subtle'));if(!isRest&&t.suggestedGrade&&t.kind==='climb')c.append(P('Suggested gym grade: '+t.suggestedGrade+' (choose an easier problem if needed).'));
 if(!t.clock)t.clock={};c.append(timer(t.clock,z.sec,{rest:isRest,stopwatch:!z.sec&&!isRest}));
 if(s.protocol&&!isRest&&String(t.variant||'').startsWith('bench_')){assessmentWorkUI(s,t,z,c);return;}
 let actual=null,outcome=null,moves=null,problem=null,novel=null,grade=null,style=null,limiter=null,challenge=null,holdEffort=null;
 if(!isRest&&z.kind==='work'&&t.kind!=='timed'){
  if(z.unit==='attempt'||z.unit==='catch'){outcome=Sel(z.unit==='catch'?'Catch result':'Attempt result',z.unit==='catch'?[['','Choose'],['complete','Controlled catch'],['miss','Missed / uncontrolled']]:t.variant==='project'?[['','Choose'],['complete','Completed the entire boulder'],['partial','Linked part of the project'],['miss','No controlled link']]:[['','Choose'],['complete','Completed'],['partial','Partially completed'],['miss','Not completed']],'');c.append(outcome.l);if(!s.protocol&&s.mode==='normal'&&['limit','project','volume','dynamic'].includes(t.variant)){challenge=Sel('How challenging was this attempt? (optional)',[['','Not recorded'],['easy','Too easy'],['right','Appropriate'],['hard','Too difficult']],'');c.append(challenge.l);}if(z.unit==='attempt'){grade=Sel('Grade (optional)',[['','Not specified'],...s.gym.grades.map(x=>[x,x])], '');c.append(grade.l);let d=E('details','spaced');d.open=['limit','project','assessment'].includes(t.variant);d.append(E('summary','','Problem details (optional)'),P('Use a unique identifier including the wall or reset. These details help distinguish unfamiliar climbs from repeat attempts.'));let previous=t.variant==='project'?t.logs.filter(a=>a.kind==='work'&&a.problem).at(-1):null;problem=F('Problem identifier', 'text',previous?.problem||'',{maxLength:120});novel=Sel('Familiarity',[['','Not specified'],['new','First attempt on an unfamiliar problem'],['practised','Previously attempted']],'');style=Sel('Wall style',[['','Not specified'],...Object.entries(C.STYLES)],previous?.style||'');limiter=Sel('What limited this attempt?',[['','Not sure / not specified'],...Object.entries(C.LIMITERS)],'');limiter.l.hidden=outcome.i.value==='complete';outcome.i.onchange=()=>{limiter.l.hidden=outcome.i.value==='complete';};d.append(problem.l,novel.l,style.l,limiter.l);c.append(d);if(t.variant==='project'){moves=F('Longest controlled link in this attempt (moves)','number','',{min:0,max:300,step:1});c.append(moves.l);}}}
  else{actual=F(z.unit==='sec'?'Actual seconds':z.unit==='per side'?'Clean reps on each side (lower count)':'Actual clean repetitions','number','',{min:0,max:z.unit==='sec'?z.target:1000,step:1});c.append(actual.l,B(z.unit==='sec'?'Use elapsed time':'Completed prescribed reps','secondary full',()=>{if(z.unit==='sec'){if(t.clock.started){t.clock.acc=elapsed(t.clock);t.clock.started=0;}actual.i.value=Math.min(z.target,Math.floor(elapsed(t.clock)));save();tick();}else actual.i.value=z.target;}));if(t.variant==='power'){moves=F('Controlled moves this round','number','',{min:0,max:300,step:1});c.append(moves.l);}
   if(t.doseVersion===2&&['finger','finger-light'].includes(t.variant)){holdEffort=Sel('Effort during this hold (0–10)',[['','Choose'],...Array.from({length:11},(_,i)=>[String(i),String(i)])],'');c.append(holdEffort.l,P('Release safely before recording. Ending early or exceeding the effort target will end this block instead of adding more loading.'));}}

 }
 let status=P('','status');
 c.append(status,B(isRest?'Rest finished':oneWarmAttempt?'Attempt finished':z.unit==='attempt'||z.unit==='catch'?'Save attempt':actual?'Save set':'Step finished','primary full',()=>{
 if(!oneWarmAttempt&&z.sec&&left(t.clock)>0&&!confirm(isRest?'End rest early? Continue only when recovered.':'End timed work early?'))return;if(s.protocol&&!oneWarmAttempt&&z.sec&&left(t.clock)>0)s.protocolDeviated=true;
 if(outcome&&!outcome.i.value){msg(status,'Select the result of your attempt.');return;}if(holdEffort&&holdEffort.i.value===''){msg(status,'Record your effort for this hold.');return;}if([actual,moves].filter(Boolean).some(f=>f.i.value===''||!Number.isInteger(+f.i.value)||+f.i.value<0||+f.i.value>+f.i.max)){msg(status,'Enter actual results, including zero if you could not complete the effort.');return;}
 if(!isRest){let value=oneWarmAttempt?1:outcome?(outcome.i.value==='complete'?1:0):actual?+actual.i.value:Math.min(z.target??z.sec,Math.floor(elapsed(t.clock)));t.logs.push({step:t.at,kind:'work',recorded:true,actual:value,elapsed:Math.floor(elapsed(t.clock)),outcome:outcome?.i.value||'',moves:moves?+moves.i.value:0,problem:problem?.i.value.trim()||'',grade:grade?.i.value||'',novel:novel?.i.value||'',style:style?.i.value||'',limiter:outcome?.i.value==='complete'?'':limiter?.i.value||'',challenge:challenge?.i.value||'',...(holdEffort?{effort:+holdEffort.i.value}:{})});}
 t.at++;t.clock=null;
 if(holdEffort&&C.fingerHoldConcern(t,+actual.i.value,+holdEffort.i.value)){
  const peak=Math.max(...t.logs.filter(l=>l.recorded&&Number.isFinite(l.effort)).map(l=>l.effort));
  t.summary=C.summarize(t,'unknown',peak,t.setup);
  if(t.variant==='finger')s.fingerLoadConcern=true;
  conclude(s,t,true);return;
 }
 if(t.at===t.steps.length&&t.kind==='timed')conclude(s,t);else{save();render();}
 }));
 if(t.steps[t.at+1])c.append(P(t.steps[t.at+1].kind==='rest'?'Next: '+timerText(t.steps[t.at+1].sec)+' recovery (starts automatically).':'Next: '+t.steps[t.at+1].title,'subtle'));
 c.append(B('Skip / finish exercise early','link',()=>{if(!confirm('Skip remaining steps and keep actual results?'))return;if(t.logs.length&&t.kind!=='timed'){
 const efforts=t.logs.filter(l=>l.recorded&&Number.isFinite(l.effort)).map(l=>l.effort);
 t.summary=C.summarize(t,'unknown',efforts.length?Math.max(...efforts):null,t.setup);
 if(t.variant==='finger'&&t.doseVersion===2)s.fingerLoadConcern=true;
 }conclude(s,t,true);}));
 root.append(c);}
function assessmentWorkUI(s,t,z,c){
 const kind=s.protocol.kind,timed=z.unit==='sec',obs=kind==='technique';
 let outcome=null,corrections=null,effort=null;
 if(timed){c.append(P('Start the timer when you begin. Step off or release the holds safely before recording. Ending early for the prescribed stop condition is a real result; never force the target.'));effort=Sel(kind==='endurance'?'Peak forearm pump (0–10)':'Peak effort (0–10)',[['','Choose'],...Array.from({length:11},(_,i)=>[String(i),String(i)])],'');c.append(effort.l);}
 else{outcome=Sel(kind==='dynamic'?'Reach result':'Attempt result',[['','Choose'],['complete',kind==='dynamic'?'Controlled catch':'Completed'],['miss',kind==='dynamic'?'Missed / uncontrolled':'Not completed']],'');c.append(outcome.l);if(obs){corrections=F('Observer’s unplanned foot slips / corrections','number','',{min:0,max:300,step:1});corrections.l.hidden=true;outcome.i.onchange=()=>{corrections.l.hidden=outcome.i.value!=='complete';};c.append(corrections.l);}}
 let status=P('','status');c.append(status,B(timed?'Stop and record actual time':'Save attempt','primary full',()=>{
  if(timed&&(effort.i.value===''||elapsed(t.clock)<1)){msg(status,'Start the timer and record the actual effort, or skip if you could not begin.');return;}
  if(!timed&&!outcome.i.value){msg(status,'Choose the actual result.');return;}
  if(obs&&outcome.i.value==='complete'&&(corrections.i.value===''||!Number.isInteger(+corrections.i.value)||+corrections.i.value<0||+corrections.i.value>300)){msg(status,'Enter the observer’s count, including zero.');return;}
  const actual=timed?Math.min(z.target,Math.floor(elapsed(t.clock))):outcome.i.value==='complete'?1:0;
  t.logs.push({step:t.at,kind:'work',recorded:true,actual,outcome:timed?(actual===z.target?'complete':'partial'):outcome.i.value,elapsed:Math.floor(elapsed(t.clock)),effort:timed?+effort.i.value:null,corrections:obs&&outcome.i.value==='complete'?+corrections.i.value:null});
  t.at++;t.clock=null;save();render();
 }));
 if(t.steps[t.at+1])c.append(P('Next: '+timerText(t.steps[t.at+1].sec)+' recovery. The timer starts automatically.'));
 c.append(B('Stop this assessment','link',()=>{if(!confirm('End the assessment and keep recorded work?'))return;t.summary=C.summarize(t,'unknown',null,t.setup);s.protocolDeviated=true;conclude(s,t,true);}));root.append(c);
}
function assessmentFinishUI(s,t){
 const c=panel('Assessment result'),q=Sel('Movement quality',[['','Choose'],['good','Controlled'],['fair','Some deterioration'],['poor','Unable to maintain control']],'');
 let unchanged=Sel('Were the exact saved setup, order, warm-up and rest durations followed?',[['','Choose'],['yes','Yes'],['no','No / not sure']],'');
 c.append(P('Record what actually happened. If anything differed, the result stays in history without being compared to earlier checks.'),q.l,unchanged.l);
 if(s.protocolDeviated)c.append(P('An early rest, warm-up or navigation change was recorded. This result will be retained separately.','notice'));
 let status=P('','status');c.append(status,B('Save assessment result','primary full',()=>{if(!q.i.value||!unchanged.i.value){msg(status,'Confirm quality and protocol conditions.');return;}s.protocolConfirmed=unchanged.i.value==='yes';t.summary=C.summarize(t,q.i.value,null,t.setup);conclude(s,t);}),B('Finish without comparison','link',()=>{s.protocolDeviated=true;t.summary=C.summarize(t,'unknown',null,t.setup);conclude(s,t,true);}));root.append(c);
}
function resultUI(s,t){if(s.protocol&&String(t.variant||'').startsWith('bench_')){assessmentFinishUI(s,t);return;}let c=panel(t.name);c.append(P('Record the result once. Recovery before the next exercise starts after saving.','copy'));let q=Sel('Movement quality',[['','Choose'],['good','Controlled throughout'],['fair','Some deterioration'],['poor','Unable to maintain control']],'');
 let needs=t.kind==='strength'||['aero','power','finger','finger-light'].includes(t.variant),label=t.kind==='strength'?'Repetitions left in reserve in the hardest set':t.variant==='aero'||t.variant==='power'?'Peak forearm pump (0–10)':'Peak effort (0–10)',eff=Sel(label,[['','Choose'],...Array.from({length:11},(_,i)=>[String(i),String(i)])],'');
 const loggedEfforts=t.logs.filter(l=>l.recorded&&Number.isFinite(l.effort)).map(l=>l.effort),loggedPeak=loggedEfforts.length?Math.max(...loggedEfforts):null;if(['finger','finger-light'].includes(t.variant)&&loggedPeak!==null)eff.i.value=String(loggedPeak);
 let st=F('Comparable setup (e.g. assistance, load, wall / holds)','text',t.setup,{maxLength:180}),status=P('','status');c.append(q.l);if(needs)c.append(eff.l);if(t.kind==='strength')c.append(P('Estimate how many MORE clean reps you could have done in your hardest set. Five or more suggests the exercise may be underdosed; record it even if you completed all prescribed reps.'));
 if(['finger','finger-light'].includes(t.variant))c.append(P('Record the edge, grip, exact foot support and any known load or assistance. Do not estimate finger force from hang duration.'));
 c.append(st.l,P('Use the same description only when setup is genuinely unchanged (for example, floor push-ups, or the same step and foot assistance). Leaving it blank saves the record without enabling automatic progression.'),status,B('Save result and continue','primary full',()=>{if(!q.i.value||needs&&!eff.i.value){msg(status,'Complete movement quality and effort.');return;}t.setup=st.i.value.trim();const recordedEffort=needs?Math.max(+eff.i.value,loggedPeak??0):null;t.summary=C.summarize(t,q.i.value,recordedEffort,t.setup);if(t.variant==='finger'&&t.doseVersion===2&&t.summary.outcome==='reduce')s.fingerLoadConcern=true;conclude(s,t);}),B('Finish early without assessment','link',()=>{t.summary=C.summarize(t,'unknown',null,t.setup);conclude(s,t,true);}));root.append(c);}
function restartUI(s,t){if(!confirm('Restart '+t.name+'? Earlier recorded efforts will be kept in the session history and counted towards loading, but will not be used to advance the dose.'))return;pauseCurrent();let i=s.tasks.indexOf(t);let worked=startedTask(t);C.restartTask(t);if(s.projectFirst&&t.variant==='project')s.postProjectGripReady=false;if(s.fingerFinisher)s.finisherGripReady=false;C.upgradeWarmup(s,t);if(s.protocol)s.protocolDeviated=true;s.selected=i;s.readyToFinish=false;s.reviewComplete=false;s.transition=null;if(worked)setTransition(s,i,i,true);save();render();}
function loggedStepText(t,z){return 'Step '+(z.step+1)+': '+(z.outcome||z.actual+(t.unit?' '+t.unit:''))+(z.moves?' · '+z.moves+' moves':'')+(Number.isFinite(z.effort)?' · effort '+z.effort+'/10':'');}
function reviewUI(s,t){let c=panel(t.name);if(t.variant==='finger'&&s.fingerLoadConcern)c.append(P('This block stopped or was reduced. Further demanding grip work is deferred today.','notice'));c.append(P(status(t)),...t.logs.map(z=>P(loggedStepText(t,z))),B('Restart this exercise','primary full',()=>restartUI(s,t)));if(t.archive.length){let d=E('details','spaced');d.append(E('summary','','Earlier attempts'));for(let a of t.archive)d.append(P(a.date.slice(0,10)+' · '+a.logs.length+' work records'));c.append(d);}root.append(c);}
function externalLog(){trainScreen='external';root.replaceChildren();let c=panel('Log other training'),g=Sel('Location',S.gyms.map(g=>[g.id,g.name]),S.gymId),mins=F('Minutes','number',60,{min:1,max:300,step:1}),date=F('When','datetime-local',C.localDate()+'T'+new Date().toTimeString().slice(0,5)),load=Sel('Climbing / upper-body load',[['easy','Easy / no demanding upper-body work'],['hard','Demanding climbing or upper-body strength'],['unknown','Not sure']],'unknown'),note=F('What did you do?','textarea','',{maxLength:500}),status=P('','status');c.append(g.l,date.l,mins.l,load.l,note.l,status,B('Save training log','primary full',()=>{let value=+mins.i.value,when=new Date(date.i.value);if(!Number.isFinite(value)||value<1||value>300||!note.i.value.trim()||!Number.isFinite(+when)||+when>Date.now()){msg(status,'Enter a past date, duration and brief description.');return;}S.sessions.push({id:C.id(),date:when.toISOString(),finishedAt:when.toISOString(),gym:JSON.parse(JSON.stringify(C.gymOf(S,g.i.value))),intent:'external',mode:'external',ended:true,minutes:value,estimated:value,tasks:[],notes:note.i.value.trim(),externalHard:load.i.value!=='easy',recovery:'unknown'});save();render();}),B('Cancel','secondary full',render));root.append(c);}
const PRESETS={custom:[],color:[],v:['VB',...Array.from({length:18},(_,i)=>'V'+i)],font:['3','4','4+','5','5+','6A','6A+','6B','6B+','6C','6C+','7A','7A+','7B','7B+','7C','7C+','8A','8A+','8B','8B+','8C','8C+','9A'],french:['4a','4b','4c','5a','5b','5c','6a','6a+','6b','6b+','6c','6c+','7a','7a+','7b','7b+','7c','7c+','8a','8a+','8b','8b+','8c','8c+','9a','9a+','9b','9b+','9c'],yds:['5.5','5.6','5.7','5.8','5.9',...Array.from({length:5},(_,j)=>['a','b','c','d'].map(s=>'5.'+(10+j)+s)).flat()]};
function settings(){let c=panel('Training profile'),name=F('Name (optional)','text',S.profile.name,{maxLength:60}),ex=Sel('Climbing experience',[['unknown','Not assessed'],['new','New to climbing'],['intermediate','Regular climber'],['experienced','Experienced with structured training']],S.profile.experience),priority=Sel('Main priority',[['balanced','Balanced climbing development'],['endurance','Endurance'],['dynamic','Dynamic movement'],['finger','Finger strength (if eligible)']],S.profile.priority),eligible=F('I have experience with supported finger holds, no pain, and can use suitable equipment safely.','checkbox',S.profile.fingerEligible),conditioning=F('Include low-load finger holds in the cool-down on eligible recovered days (including at home with suitable equipment).','checkbox',S.profile.fingerConditioning===true);
 let bs=['pull','push','pistol','legRaise'].map((key,i)=>[key,F(['Strict pull-ups','Push-ups','Pistol squats per leg','Controlled leg raises'][i],'number',S.profile.baseline[key]??'',{min:0,max:100,step:1})]);let b=E('details','spaced');b.append(E('summary','','Current abilities (optional)'),P('Self-reported starting values. Update through comparable assessments as training progresses.'));for(let [,f] of bs)b.append(f.l);let m=P('','status');c.append(name.l,ex.l,priority.l,eligible.l,P('Every training session ends with finger and forearm care. Supported strengthening or light holds are prescribed when the setup and recovery are suitable; unloaded care is used otherwise.'),conditioning.l,b,m,B('Save profile','primary full',()=>{let bad=bs.some(([,f])=>f.i.value!==''&&(!Number.isInteger(+f.i.value)||+f.i.value<0||+f.i.value>100));if(bad){msg(m,'Enter valid whole-number repetitions.');return;}S.profile={name:name.i.value.trim(),experience:ex.i.value,priority:priority.i.value,fingerEligible:eligible.i.checked,fingerConditioning:conditioning.i.checked,baseline:Object.fromEntries(bs.map(([k,f])=>[k,f.i.value===''?null:+f.i.value]))};save();msg(m,'Saved.');}));root.append(c);
 let sc=panel('Weekly schedule'),days=new Set(S.days),row=E('div','week');for(let d of [1,2,3,4,5,6,0]){let b=B(C.DAY_NAMES[d],days.has(d)?'on':'',()=>{days.has(d)?days.delete(d):days.add(d);b.classList.toggle('on',days.has(d));b.setAttribute('aria-pressed',days.has(d));});b.setAttribute('aria-pressed',days.has(d));row.append(b);}let min=F('Usual available minutes','number',S.minutes,{min:20,max:180,step:5}),st=P('','status');sc.append(P('Choose preferred days. You can train on any day and change time for a single session.'),row,min.l,st,B('Save schedule','primary full',()=>{if(!days.size||+min.i.value<20||+min.i.value>180||!Number.isFinite(+min.i.value)){msg(st,'Choose at least one day and 20–180 minutes.');return;}S.days=[...days];S.minutes=Math.round(+min.i.value);save();msg(st,'Saved.');}));root.append(sc);
 let alerts=panel('Rest timer alert'),mode=Sel('When recovery ends',[['both','Vibration and sound'],['vibration','Vibration only'],['sound','Sound only'],['android-notification','Sound + Android notification'],['off','Off']],restAlertMode()),awake=F('Keep screen awake during rest timers','checkbox',S.keepRestAwake!==false),alertStatus=P('','status');
 alertStatus.setAttribute('role','status');alertStatus.setAttribute('aria-live','polite');
 const permissionBtn=B('Enable notifications','secondary full',async()=>{msg(alertStatus,'Requesting notification permission…');msg(alertStatus,await enableRestNotifications());});
 const notificationHelp=box('spaced',P('Use this option if ordinary vibration does not work. It displays one Android notification when each rest ends. Android controls its vibration and may also play a notification sound. Touch and keyboard feedback do not need to be turned on.'),permissionBtn);
 function showNotificationOptions(){notificationHelp.hidden=mode.i.value!=='android-notification';}
 mode.i.onchange=()=>{S.restAlert=mode.i.value;alertTest=null;save();prepareRestAudio();showNotificationOptions();msg(alertStatus,mode.i.value==='android-notification'&&notificationStatus()!=='enabled'?'Tap Enable notifications, then test the alert.':'Saved.');};
 awake.i.onchange=()=>{S.keepRestAwake=awake.i.checked;save();syncRestWakeLock();};
 showNotificationOptions();
 alerts.append(mode.l,notificationHelp,awake.l,box('row',B('Test alert','secondary',()=>startAlertTest(alertStatus)),B('Test after 5 sec','secondary',()=>startAlertTest(alertStatus,true))),alertStatus,P('Test with media volume turned up. Browser acceptance does not guarantee the phone vibrated or made a sound.','subtle'));root.append(alerts);
 let g=panel('Gyms');for(const x of S.gyms){let r=box('listrow',B(x.name,'',()=>{editingGym=x.id;render();}),E('span','small',x.id===S.gymId?'Default':'Edit'));g.append(r);}g.append(B('Add gym or home profile','secondary full',()=>{let n=C.normalGym({name:'New gym',scale:'custom',grades:[],equipment:['floor']});S.gyms.push(n);editingGym=n.id;save();render();}));root.append(g);
 if(editingGym)gymEdit(C.gymOf(S,editingGym));
 let help=details('Training research and limitations');help.append(P('This rule-based preview uses evidence-informed exercise categories and conservative coaching defaults. It is not a validated training intervention or a medical assessment. Sessions are adjusted by recorded results, not a universal fitness score. Current data are stored locally.'));for(let [label,url] of [['Stien et al. (2023): climbing-specific training','https://pubmed.ncbi.nlm.nih.gov/36636194/'],['Faggian et al. (2025): climbing assessments','https://pubmed.ncbi.nlm.nih.gov/39216626/'],['Currier et al. (2026): resistance training','https://pubmed.ncbi.nlm.nih.gov/41843416/'],['Devise et al. (2022): finger training intensity','https://pubmed.ncbi.nlm.nih.gov/35498522/'],['Climbing recovery (2024)','https://pmc.ncbi.nlm.nih.gov/articles/PMC10885134/'],['Stien et al. (2024): movement practice','https://pubmed.ncbi.nlm.nih.gov/39015173/'],['Saeterbakken et al. (2024): finger strength vs bouldering performance','https://pubmed.ncbi.nlm.nih.gov/39450143/'],['Langer et al. (2024): on-wall and off-wall training','https://pubmed.ncbi.nlm.nih.gov/38976692/'],['Climbing testing review (2023)','https://pmc.ncbi.nlm.nih.gov/articles/PMC10203485/'],['Overuse injury review (2024)','https://pubmed.ncbi.nlm.nih.gov/38162697/']]){let a=E('a','',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';help.append(box('',a));}root.append(help);}
function gymEdit(g){let c=panel('Edit '+g.name),nm=F('Gym name','text',g.name,{maxLength:70}),scale=Sel('Grading system', [['custom','Custom labels or numbers'],['color','Colour tags'],['v','V-scale'],['font','Fontainebleau'],['french','French sport grades'],['yds','Yosemite']],g.scale),grades=F('Grades in easiest-to-hardest order (comma separated)','textarea',g.grades.join(', '),{maxLength:1600}),cal=E('div'),vals={comfort:g.comfort,working:g.working,project:g.project,target:g.target||''},gap=F('My working grade is usually a first-try send, but my project grade is still difficult.','checkbox',g.bridge===true);
 let readGrades=()=>[...new Set(grades.i.value.split(/[,\n]+/).map(x=>x.trim()).filter(Boolean))];
 function draw(){cal.replaceChildren();let options=[['','Not assessed'],...readGrades().map(x=>[x,x])];for(let [k,label] of [['comfort','Comfortable level'],['working','Working level'],['project','Project level'],['target','Long-term goal grade (optional)']]){let s=Sel(label,options,readGrades().includes(vals[k])?vals[k]:'');s.i.onchange=()=>{if(['working','project'].includes(k)&&vals[k]!==s.i.value)gap.i.checked=false;vals[k]=s.i.value;};cal.append(s.l);}}
 scale.i.onchange=()=>{if(PRESETS[scale.i.value]?.length){grades.i.value=PRESETS[scale.i.value].join(', ');vals={comfort:'',working:'',project:'',target:''};gap.i.checked=false;}draw();};grades.i.oninput=()=>{gap.i.checked=false;draw();};draw();
 c.append(nm.l,scale.l,grades.l,P('Order the grades as your gym defines them. Do not assume colour tags equal V-grades.'),cal,gap.l,P('Select this when you are between two grades. The plan will introduce more challenging working-grade practice and controlled project links, without automatically moving you up a grade.'),E('h3','','Available equipment'));let checks=E('div','checks'),items={};for(let [k,n] of Object.entries(C.EQUIP)){let f=F(n,'checkbox',g.equipment.includes(k));items[k]=f;checks.append(f.l);}c.append(checks);
 let status=P('','status');c.append(status,B('Save gym','primary full',()=>{let a=readGrades(),co=vals.comfort,wo=vals.working,pr=vals.project,ta=vals.target;if(!nm.i.value.trim()||a.length>50||a.some(x=>x.length>32)||co&&wo&&a.indexOf(co)>a.indexOf(wo)||wo&&pr&&a.indexOf(wo)>a.indexOf(pr)||wo&&ta&&a.indexOf(wo)>a.indexOf(ta)){msg(status,'Check the name, ordered grade labels and ability levels.');return;}if(gap.i.checked&&(!wo||!pr||a.indexOf(pr)<=a.indexOf(wo))){msg(status,'Choose a working grade and a harder project grade to enable grade-gap practice.');return;}let fresh=C.normalGym({id:g.id,name:nm.i.value,scale:scale.i.value,grades:a,...vals,bridge:gap.i.checked,notes:g.notes,equipment:Object.keys(items).filter(k=>items[k].i.checked)});S.gyms[S.gyms.findIndex(x=>x.id===g.id)]=fresh;editingGym=null;save();render();}),B('Make default gym','secondary full',()=>{S.gymId=g.id;save();msg(status,'Default gym updated.');}),B('Close editor','link',()=>{editingGym=null;render();}));root.append(c);c.scrollIntoView({block:'nearest'});}
function assessmentValue(r){
 if(!r||r.value===null)return 'No complete measurement'+(r?.secondary?' · '+r.secondary:'');
 let label=r.kind==='fixed'?r.value+'/3 completed':r.kind==='dynamic'?r.value+'/5 controlled catches':r.kind==='technique'?r.value+' unplanned corrections':r.kind==='finger'?r.value+'/21 supported sec':r.kind==='endurance'?r.value+'/180 sec':r.value+' N';
 return label+(r.secondary?' · '+r.secondary:'');
}
function assessmentPanel(g){
 const p=panel('Repeatable assessments');p.id='assessments';p.append(P('Repeat the same setup on recovered visits. Fixed boulders complement unfamiliar-problem results. Choose one check to replace training, not extra hard work.'));
 const groups=C.assessmentComparisons(S,g),profiles=(S.assessmentProfiles||[]).filter(a=>a.gymId===g.id&&!a.archived);
 for(const a of profiles){
  const group=groups.find(x=>x.protocol.id===a.id&&x.protocol.version===C.assessmentVersion(a)),d=box('spaced');d.append(E('h3','',a.name),P(C.ASSESSMENTS[a.kind].name));
  if(groups.some(x=>x.protocol.id===a.id&&x.protocol.version!==C.assessmentVersion(a)))d.append(P('Earlier warm-up protocol results are retained in history. Establish a baseline with the new timed warm-up.','subtle'));
  if(group?.latest)d.append(P('Last: '+assessmentValue(group.latest)+' · '+formatDay(C.localDate(new Date(group.latest.date))), 'copy'),P(group.latest.reason));
  if(a.kind!=='force'){let lastDate=group?.records.filter(r=>r.comparable).at(-1)?.date;d.append(P(lastDate?'Suggested retest: '+formatDay(C.localDate(C.addDays(C.localDate(new Date(lastDate)),28)))+' (adjust for recovery and unchanged setup).':'Establish a baseline on a recovered visit.'));}
  if(group?.comparison){const v=group.comparison;d.append(line('Previous matched visit',assessmentValue(v.prior)),line('Latest matched visit',assessmentValue(v.latest)),P('Observed difference only; familiar practice and day-to-day variation may affect results.'));}
  else d.append(P('Two matched visits on different days are needed for a comparison.'));
  const eligible=C.assessmentEligibility(S,a,g);if(eligible)d.append(P(eligible,'notice'));
  else d.append(B(a.kind==='force'?'Record measured force':'Repeat assessment','secondary full',()=>{assessmentScreen={type:'run',id:a.id};render();}));
  d.append(B('View setup / history','link',()=>{assessmentScreen={type:'history',id:a.id};render();}));p.append(d);
 }
 const inactive=groups.filter(group=>!profiles.some(a=>a.id===group.protocol.id));if(inactive.length){const d=E('details','spaced');d.append(E('summary','','Earlier assessment setups'));for(const group of inactive)d.append(line(group.protocol.name,assessmentValue(group.latest)));p.append(d);}
 p.append(B('Set up an assessment','primary full',()=>{assessmentScreen={type:'new',gymId:g.id};render();}));
 return p;
}
function assessmentPage(){
 let screen=assessmentScreen,g=C.gymOf(S,screen.gymId||progressGym),a=(S.assessmentProfiles||[]).find(x=>x.id===screen.id);
 const back=()=>{assessmentScreen=null;render();$('assessments')?.scrollIntoView({block:'start'});};
 if(screen.type==='new'){
  const p=panel('Set up an assessment'),kind=Sel('Assessment',Object.entries(C.ASSESSMENTS).map(([k,v])=>[k,v.name]),'fixed'),form=E('div'),status=P('','status');p.append(P(g.name),kind.l,form,status);
  function fields(){let k=kind.i.value,def=C.ASSESSMENTS[k],name=F('Setup name','text',def.name,{maxLength:70}),setup=F(k==='force'?'Device, side, grip, edge depth, body position and test procedure':'Repeatable setup / reset reference','textarea','',{maxLength:500}),problemFields=[],grade=null,style=null;form.replaceChildren(P(def.desc,'copy'),name.l);
   if(['fixed','technique'].includes(k)){grade=Sel('Grade',[['','Choose'],...g.grades.map(z=>[z,z])],k==='fixed'?g.working:g.comfort);style=Sel('Wall style',[['','Choose'],...Object.entries(C.STYLES).filter(([x])=>x!=='other')],'');form.append(grade.l,style.l);for(let i=0;i<(k==='fixed'?3:1);i++){let x=F((k==='fixed'?'Boulder '+(i+1):'Boulder')+' identifier (wall / hold or board problem ID)','text','',{maxLength:100});problemFields.push(x);form.append(x.l);}}
   const hint=k==='endurance'?'Record holds, route, direction and pace (e.g. one move every few seconds).':k==='dynamic'?'Record start and target holds, angle, footholds, and movement direction.':k==='finger'?'Record edge, grip, exact foot support position and assistance. No maximal loading.':k==='force'?'Use the identical side and measured value definition (e.g. peak or mean). Absolute force only; no estimated conversions.':'Record the exact set/board version and any agreed technique or observation conditions. Create a new setup if holds change.';
   form.append(setup.l,P(hint),B('Save setup','primary full',()=>{let a=C.makeAssessment(g,{kind:k,name:name.i.value,setup:setup.i.value,grade:grade?.i.value,style:style?.i.value,problems:problemFields.map(x=>x.i.value)});if(!a){msg(status,'Enter all setup details and distinct problem identifiers where required.');return;}let e=C.assessmentEligibility(S,a,g);if(e){msg(status,e);return;}S.assessmentProfiles??=[];S.assessmentProfiles.push(a);save();assessmentScreen={type:'run',id:a.id};render();}));}
  kind.i.onchange=fields;fields();p.append(B('Back to assessments','secondary full',back));root.append(p);return;
 }
 if(!a){back();return;}g=S.gyms.find(x=>x.id===a.gymId)||g;
 let p=panel(a.name);p.append(P(g.name+' · '+C.ASSESSMENTS[a.kind].name),P(C.ASSESSMENTS[a.kind].desc,'copy'),P(a.setup));
 if(a.problems.length)p.append(P(a.grade+' · '+C.STYLES[a.style]),...a.problems.map((z,i)=>line('Problem '+(i+1),z)));
 if(screen.type==='history'){
  const groups=C.assessmentComparisons(S,g).filter(x=>x.protocol.id===a.id);if(groups.length)for(const r of groups.flatMap(x=>x.records).sort((a,b)=>b.date.localeCompare(a.date)))p.append(line(formatDay(C.localDate(new Date(r.date))),assessmentValue(r)),P((r.protocol.version!==C.assessmentVersion(a)?'Earlier warm-up protocol · ':'')+r.reason),B('View session / recovery','link',()=>{assessmentScreen=null;historyId=r.session;render();}));
  else p.append(P('No recorded checks yet.'));
  p.append(B('Archive setup','link',()=>{if(confirm('Archive this setup? Earlier measurements will remain in history.')){a.archived=true;save();back();}}),B('Back to assessments','secondary full',back));root.append(p);return;
 }
 let status=P('','status');const eligible=C.assessmentEligibility(S,a,g);
 if(eligible)p.append(P(eligible,'notice'));
 else if(a.kind==='force'){
  const value=F('Measured force (N)','number','',{min:0.1,max:5000,step:'any'}),date=F('When measured','datetime-local',C.localDate()+'T'+new Date().toTimeString().slice(0,5)),confirmed=F('Same recorded device, side and procedure; administered by a qualified practitioner','checkbox',false);
  p.append(value.l,date.l,confirmed.l,status,B('Save measured result','primary full',()=>{let x=C.recordForce(S,a.id,{value:value.i.value,date:date.i.value,confirmed:confirmed.i.checked});if(!x){msg(status,'Enter an actual positive force in N, past measurement date, and confirm the protocol. Finish any active session first.');return;}S.sessions.push(x);save();back();}));
 }else{
  let ready=Sel('Readiness',[['','Choose'],['normal','Fully recovered, no pain, no demanding work in past 48 hours'],['tired','Unusual fatigue or soreness'],['pain','New or worsening pain'],['unknown','Not sure']],'');
  const unchanged=F('The exact saved setup is available and unchanged','checkbox',false),mins=F('Available minutes','number',S.minutes,{min:20,max:180,step:5});
  p.append(ready.l,unchanged.l,mins.l,status,B('Review assessment session','primary full',()=>{if(!unchanged.i.checked){msg(status,'Use an unchanged setup or create a new one.');return;}if(!Number.isFinite(+mins.i.value)||+mins.i.value<20||+mins.i.value>180){msg(status,'Choose 20–180 minutes.');return;}const asOf=new Date();let result=C.createAssessment(S,a.id,{minutes:+mins.i.value,readiness:ready.i.value,now:asOf});if(result.error){msg(status,result.error);return;}show('train');draft=result.plan;draftDay=C.localDate(asOf);if(draftDay!==C.localDate()){draft=null;draftDay='';dayNotice='The date changed. Review today’s assessment again.';}render();}));
 }
 p.append(B('Back to assessments','secondary full',back));root.append(p);
}
function reviewPanel(g,compact=false){
 const r=C.reviewTraining(S,g),p=panel('Four-week review'),sample=x=>x?.n?x.sends+'/'+x.n+' completed · '+x.visits+' days':'No sample';
 p.append(P(g.name+(g.working?' · Working: '+g.working:'')+(g.target?' · Goal: '+g.target:'')),P('Block '+r.period.number+' · '+dateRange(r.period.start,r.period.end)),line('Next review',formatDay(r.period.next)),E('h3','spaced',r.title),P(r.reason,'copy'));
 if(r.focus&&r.action!=='recovery')p.append(P('Current movement focus: '+C.LIMITERS[r.focus.limiter]+'.'));
 const d=compact?E('details','spaced'):box('spaced');
 if(compact)d.append(E('summary','','View review evidence'));
 d.append(line('Current block · unfamiliar problems',sample(r.current)));
 if(r.currentStyles.length)for(const a of r.currentStyles)d.append(line(C.STYLES[a.style],sample(a)));
 if(r.last)d.append(line('Last block · '+dateRange(r.lastRange.from,C.localDate(C.addDays(r.lastRange.to,-1))),sample(r.last)));
 if(r.prior)d.append(line('Previous block · '+dateRange(r.priorRange.from,C.localDate(C.addDays(r.priorRange.to,-1))),sample(r.prior)));
 if(r.prior&&r.styles.length){let table=box('spaced');table.append(E('h3','','Same-style comparison'));for(const a of r.styles){table.append(line(C.STYLES[a.style],a.comparable?(a.signal==='higher'?'Higher observed':a.signal==='lower'?'Lower observed':'Similar observed'):'Insufficient sample'),P('Last: '+sample(a.last)+' · Previous: '+sample(a.prior)));}d.append(table);}
 if(!r.styles.some(a=>a.comparable))d.append(P('For a useful comparison, record at least four distinct unfamiliar working-grade problems across two different training days per style in each block. Reuse the same grade and style categories.'));
 d.append(P('Changes compare different problem sets. The sample rules are coaching defaults, not validated grade tests.'));
 const fixed=C.assessmentComparisons(S,g).filter(group=>group.protocol.kind==='fixed'&&group.comparison);if(fixed.length)for(const group of fixed)d.append(line(group.protocol.name+(group.protocol.version!==C.assessmentVersion(group.protocol)?' (earlier warm-up)':''),assessmentValue(group.comparison.prior)+' → '+assessmentValue(group.comparison.latest)),P('Same familiar boulders; interpret alongside unfamiliar-problem performance.'));else if(compact)d.append(P('Optional: repeat a saved assessment on a recovered visit to track the same setup.'),B('View assessments','link',()=>{progressGym=g.id;show('progress');$('assessments')?.scrollIntoView({block:'start'});}));
 if(r.doseGains.length)d.append(P('Higher recorded strength doses on matching setups: '+r.doseGains.join(', ')+'. These are supplementary observations, not proof of harder climbing.'));
 d.append(line('Recent poor-recovery days',String(r.recovery.poor)),line('Recent unassessed recovery days',String(r.recovery.unknown)),B('View session recovery','link',()=>{show('progress');$('sessionHistory')?.scrollIntoView({block:'start'});}));
 if(!compact){const coverage=E('details','spaced');coverage.append(E('summary','','Current block training coverage'));for(const [k,v] of Object.entries(r.coverage))coverage.append(line(C.CAP[k],v+' visits'));coverage.append(P('Recorded exposures only; not a measure of maintenance or fitness.'));d.append(coverage);}
 p.append(d);
 if(compact)p.append(B('View climbing progress','link',()=>{progressGym=g.id;show('progress');}));
 return p;
}
let progressGym='';
function onWallProgress(){
 let g=C.gymOf(S,progressGym),data=C.onWallEvidence(S,g),p=panel('Climbing development'),sel=Sel('Gym',S.gyms.map(x=>[x.id,x.name]),g.id);
 sel.i.onchange=()=>{progressGym=sel.i.value;render();};p.append(sel.l);
 if(g.working)p.append(line('Working grade',g.working));let gap=C.gradeGap(S,g);if(gap.active)p.append(P('Current progression: '+g.working+' → '+g.project+'. Practise harder working-grade problems and controlled project links.'),B('Review gym levels','link',()=>{editingGym=g.id;show('settings');}));if(g.target)p.append(line('Long-term goal',g.target),line('Distinct completed problems at goal',String(data.grades.find(x=>x.grade===g.target)?.distinctSends||0)));
 if(!g.working)p.append(P('Set your current working grade and optional long-term goal in the gym settings.'),B('Edit gym','link',()=>{editingGym=g.id;show('settings');}));
 if(data.grades.length){p.append(E('h3','spaced','Distinct problems completed'));for(let q of data.grades)p.append(line(q.grade,q.distinctSends+' / '+q.distinctProblems+' identified problems'+' · '+q.attempts+' attempts'));}
 p.append(E('h3','spaced','Unfamiliar working-grade problems'),P('First recorded attempts on distinct unfamiliar problems, by wall style. Recent 28 days compared with the previous 28 days. A changing problem set is not a controlled experiment.'));
 if(!data.styles.length)p.append(P('No comparable first-attempt samples yet. On a performance check or hard climbing visit, record the problem ID, actual grade, familiarity, wall style and result.'));
 for(let v of data.styles){let a=v.recent,b=v.prior,comparable=a.n>=4&&b.n>=4&&a.sessions>=2&&b.sessions>=2;p.append(E('h3','spaced',C.STYLES[v.style]),line('Recent',a.n?a.sends+'/'+a.n+' first-attempt completions':'No sample'),line('Previous',b.n?b.sends+'/'+b.n+' first-attempt completions':'No sample'));if(!comparable)p.append(P('More distinct problems across visits are needed for useful comparison.'));else p.append(P('Compare these samples cautiously; differences in problem selection can affect results.'));}
 if(data.review.ready&&!C.reviewTraining(S,g).fixedConflict)p.append(P('Your recent first-attempt results across styles support reviewing the next suitable grade. This is a coaching review prompt, not a qualification or automatic promotion.','notice'));
 p.append(E('h3','spaced','What to practise next'));
 if(data.focus){p.append(P(C.LIMITERS[data.focus.limiter]+' was reported on '+data.focus.count+' distinct unfinished working/project-grade problems across '+data.focus.sessions+' recent sessions.'),P('Future sessions use a relevant movement drill and a transfer attempt where time permits. This is a reported pattern, not a confirmed physiological limitation.'));}
 else p.append(P('No repeated, specific limitation established. Continue varied practice and record what stopped challenging attempts.'));
 if(data.links.length){p.append(E('h3','spaced','Project links'));for(let q of data.links)p.append(line(q.grade+' · '+q.problem,(q.completed?'Completed · ':'')+q.best+' linked moves · '+q.attempts+' attempts'));}
 p.append(P('No automatic grade increase. Review multiple distinct problems across styles and recovery before changing your working grade.'));return p;
}
function measurementText(r){
 const z=r.summary,unit=r.metric==='sec'?' sec':r.metric==='attempt'?' completed attempts':r.metric==='catch'?' catches':' reps';
 if(r.variant==='finger'||r.variant==='finger-light')return z.logged+'/'+z.n+' holds recorded · '+z.actual+' sec total'+(z.effort!=null?' · effort '+z.effort+'/10':'');
 if(r.variant==='project')return (z.bestLink??0)+' longest linked moves · '+z.logged+' attempts';
 if(r.variant==='power')return z.moves+' controlled moves · '+z.logged+' rounds';
 return z.actual+unit+' · '+z.logged+' work records';
}
function progress(){if(assessmentScreen){assessmentPage();return;}if(historyId){history();return;}let c=details('Detailed exposure records'),cov=C.exposure(S);c.append(P('Past seven days · recorded work exposures, not fitness or physiological load scores. A small exposure may be insufficient for maintenance.'));for(let [k,n] of Object.entries(C.CAP)){let v=cov[k];c.append(line(n,v.sessions?v.sessions+' session'+(v.sessions===1?'':'s')+' · '+v.sets+' work records':'No logged work'));}let p=panel('Training measurements');let trends=C.trend(S);if(!trends.length)p.append(P('Record completed sets and comparable setups to establish trends.'));for(let group of trends){let r=group.last,z=r.summary;let unit=r.metric==='sec'?' sec':r.metric==='attempt'?' completed attempts':r.metric==='catch'?' catches':' reps';p.append(E('h3','spaced',r.name),P(measurementText(r)),P(group.status+' · '+(r.setup||'setup not specified')));if(['finger','finger-light'].includes(r.variant))p.append(P('Recorded support and hold duration are not a measurement of maximum finger force. Compare only on unchanged setups, with normal recovery.'));
 let d=E('details','spaced');d.append(E('summary','','Show history'));for(let x of group.records.slice().reverse())d.append(P(new Date(x.date).toLocaleDateString()+' · '+measurementText(x)+' · '+x.summary.outcome+(x.recovery==='normal'?' · normally recovered':x.recovery==='poor'?' · poor recovery':' · recovery unassessed')+(x.comparable?'':' · not used for comparison')));p.append(d);}
 let gc=details('All logged attempts by gym and grade'),gg=new Map();for(let x of S.sessions)for(let t of x.tasks)for(let z of [...t.archive.flatMap(a=>a.logs),...t.logs]){if(!z.grade||!z.outcome)continue;let key=JSON.stringify([x.gym.id,x.gym.name,x.gym.scale,x.gym.grades,z.grade]);let q=gg.get(key)||{name:x.gym.name,grade:z.grade,attempts:0,sends:0,partial:0};q.attempts++;q.sends+=z.outcome==='complete'?1:0;q.partial+=z.outcome==='partial'?1:0;gg.set(key,q);}gc.append(P('Actual bouldering attempts by gym and grade.'));if(!gg.size)gc.append(P('Log grade-labelled attempts to establish your climbing record.'));for(let q of gg.values())gc.append(line(q.name+' · '+q.grade,q.sends+'/'+q.attempts+' completed'));gc.append(P('Attempt results are not unique problems or grade conversions. A partial project link is not counted as a full completion.'));for(const g of S.gyms){let e=C.gradeEvidence(S,g);if(e.newWorkingSends)gc.append(P(g.name+': '+e.newWorkingSends+' distinct new working-grade problems completed with control in '+e.sessions+' session(s).'));if(e.suggestion)gc.append(P(e.suggestion,'notice'));}root.append(onWallProgress(),trainingBalancePanel(C.gymOf(S,progressGym)),reviewPanel(C.gymOf(S,progressGym)),assessmentPanel(C.gymOf(S,progressGym)),gc,p,c);
 let b=panel('Benchmark log'),m=Sel('Measurement',[['pull','Strict pull-ups (reps)'],['push','Push-ups (reps)'],['pistol','Pistol squat (reps per leg)'],['finger','Supported holds (sec, same setup)'],['aero','Easy traverse (sec)'],['dynamic','Controlled catches (same target)'],['power','Circuit moves (same setup)'],['grade','Completed problems (same grade and pool)']],'pull'),v=F('Actual value','number','',{min:0,max:10000,step:1}),f=F('Protocol / setup','text','',{maxLength:150}),st=P('','status');b.append(m.l,v.l,f.l,st,B('Record benchmark','primary full',()=>{if(v.i.value===''||!Number.isInteger(+v.i.value)||+v.i.value<0||+v.i.value>10000||!f.i.value.trim()){msg(st,'Enter a value and repeatable setup.');return;}S.benchmarks.push({type:m.i.value,value:+v.i.value,setup:f.i.value.trim(),gymId:S.gymId,date:new Date().toISOString()});save();render();}));for(let z of S.benchmarks.slice().reverse())b.append(P(z.date.slice(0,10)+' · '+z.type+': '+z.value+' · '+z.setup));root.append(b);
 let h=panel('Session history');h.id='sessionHistory';for(let x of S.sessions.slice().reverse()){h.append(box('listrow',B(new Date(x.date).toLocaleDateString()+' · '+(x.protocol?.name||C.INTENTS[x.intent]||'Other training'),'link',()=>{if(!x.ended){show('train');return;}historyId=x.id;render();}),E('span','small',x.ended?'Saved':'In progress')));}if(!S.sessions.length)h.append(P('No V3 sessions yet.'));root.append(h);
 let old=details('Earlier V1 / V2 records');let count=Object.keys(S.legacy?.v2?.sessions||{}).length;old.append(P(count?count+' original V2 sessions archived in this V3 backup. These do not count as comparable V3 measurements.':'No V2 sessions found on this device.'),P('The original app and its browser records remain unchanged.'),B('Open original app','secondary full',()=>location.href='../'));root.append(old);
 backupUI();}
function history(){let x=S.sessions.find(s=>s.id===historyId);if(!x){historyId=null;progress();return;}let c=panel(x.protocol?.name||C.INTENTS[x.intent]||'Other training');c.append(P(new Date(x.date).toLocaleString()+' · '+x.gym?.name),P(x.notes||'No notes.'));if(x.protocol){let r=C.assessmentResult(x);if(r)c.append(P(assessmentValue(r),'copy'),P(r.reason));}if(x.review){let a=E('details','spaced');a.append(E('summary','','Training decision at this visit'),P('Block '+x.review.period+' · '+x.review.asOf+' · '+(x.review.grade||'Grade not set')),P(x.review.title),P(x.review.reason));for(const reason of (x.reasons||[]))a.append(P(reason));c.append(a);}for(let t of x.tasks){c.append(E('h3','spaced',t.name),P(status(t)));for(let z of t.logs)c.append(P(loggedStepText(t,z)));for(let a of t.archive)c.append(P('Earlier attempt: '+a.logs.length+' recorded work steps'));}let ch=sessionChallenge(x.challenge),f=Sel('Recovery after this session',[['unknown','Not assessed'],['normal','Normal recovery'],['poor','Unusual soreness / fatigue']],x.recovery||'unknown');c.append(ch.l,f.l,B('Save feedback and recovery','primary full',()=>{x.challenge=ch.i.value;x.recovery=f.i.value;save();historyId=null;render();}),B('Back to progress','secondary full',()=>{historyId=null;render();}));root.append(c);}
function backupUI(){let c=panel('Backups'),i=E('input');i.type='file';i.accept='.json,application/json';i.hidden=true;let st=P('','status');c.append(P('Data stay on this device. Export a backup before clearing browser data or switching devices.'),box('row',B('Export backup','secondary',()=>{let a=E('a'),u=URL.createObjectURL(new Blob([JSON.stringify({version:3,state:S},null,2)],{type:'application/json'}));a.href=u;a.download='climb-training-v3-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}),B('Import backup','secondary',()=>i.click())),i,st);
 i.onchange=async()=>{try{let x=JSON.parse(await i.files[0].text());if(x.version===2&&x.state?.version===2&&x.state.sessions&&typeof x.state.sessions==='object'){if(!confirm('Archive the V2 backup alongside V3 records? The original app will not be changed.'))return;S.legacy={v2:x.state,v1:x.legacy||S.legacy?.v1||null};save();msg(st,'V2 backup archived.');return;}let n=C.normalize(x.state);if(!confirm('Replace V3 data with this backup? Original V2 storage will not be changed.'))return;S=n;blockedStorage=false;save();render();}catch(e){msg(st,'Choose a valid Climb Training backup.');}finally{i.value='';}};root.append(c);}
for(let v of ['train','plan','progress','settings'])if($(v+'Tab'))$(v+'Tab').onclick=()=>show(v);
document.addEventListener('click',()=>{prepareRestAudio();},true);
document.addEventListener('keydown',()=>{prepareRestAudio();},true);
// A suspended mobile browser may not execute intervals at midnight. Reconcile
// immediately on return, back/forward-cache restoration, and focus as well.
function resumeApp(){refreshCalendar();tick();}
setInterval(tick,250);setInterval(()=>refreshCalendar(),5000);
document.addEventListener('visibilitychange',resumeApp);
window.addEventListener('focus',resumeApp);window.addEventListener('pageshow',resumeApp);
save();render();
if('serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));

