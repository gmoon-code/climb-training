'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

(async()=>{
 const src=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
 const timerCode=src.slice(src.indexOf('function timerText('),src.indexOf('function pauseCurrent()'));
 let now=1000000,beeps=0,vibrations=0,saves=0,active=null;
 class FakeAudio{
  constructor(){this.state='suspended';this.currentTime=0;this.destination={};}
  resume(){this.state='running';return Promise.resolve();}
  createOscillator(){return {type:'',frequency:{},connect(){},start(t){if(t===0)beeps++;},stop(){},disconnect(){}};}
  createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};}
 }
 function el(text=''){return {textContent:text,children:[],append(...a){this.children.push(...a);}};}
 const ctx=vm.createContext({
  S:{},C:{active:()=>active},window:{AudioContext:FakeAudio},navigator:{vibrate:()=>{vibrations++;return true;}},
  Date:{now:()=>now},document:{visibilityState:'visible'},btoa,setTimeout,clearTimeout,msg:(el,value)=>{el.textContent=value;},save:()=>{saves++;},timerRender:null,
  box:()=>el(),E:()=>el(),P:()=>el(),B:(text,cls,onclick)=>Object.assign(el(text),{onclick})
 });
 vm.runInContext(timerCode,ctx);
 const run=code=>vm.runInContext(code,ctx);
 await run('unlockRestAudio()');
 assert.equal(run('restAlertMode()'),'both');
 const rest={duration:90,acc:0,started:now,rung:false};
 active={selected:0,tasks:[{status:'pending',at:0,steps:[{kind:'rest'}],clock:rest}],transition:null};
 ctx.clock=rest;
 const wrap=run('timer(clock,90,{rest:true})'),row=wrap.children[2];
 now+=89999;run('tick()');assert.deepEqual([beeps,vibrations],[0,0]);
 now+=1;run('tick()');assert.deepEqual([beeps,vibrations],[1,1]);assert(rest.rung);assert.equal(rest.started,0);
 run('tick();timer(clock,90,{rest:true});tick()');assert.deepEqual([beeps,vibrations],[1,1],'no repeats on render or repeated ticks');
 row.children[0].onclick();assert.equal(rest.duration,120);assert(!rest.rung);now+=30000;run('tick()');assert.deepEqual([beeps,vibrations],[2,2],'extension re-arms');
 // Even if the user is viewing another app tab, the selected active rest is processed.
 ctx.timerRender=null;active.transition={to:0,clock:{duration:90,acc:0,started:now,rung:false}};now+=90000;run('tick()');assert.deepEqual([beeps,vibrations],[3,3]);run('tick()');assert.deepEqual([beeps,vibrations],[3,3]);
 active=null;
 ctx.clock={duration:30,acc:30,started:0,rung:false};run('timer(clock,30)');assert.deepEqual([beeps,vibrations],[3,4],'work retains vibration without sound');
 ctx.S.restAlert='off';ctx.clock={duration:90,acc:90,started:0,rung:false};run('timer(clock,90,{rest:true})');assert.deepEqual([beeps,vibrations],[3,4]);
 ctx.S.restAlert='sound';ctx.navigator={};ctx.clock={duration:90,acc:90,started:0,rung:false};run('timer(clock,90,{rest:true})');assert.deepEqual([beeps,vibrations],[4,4],'sound works without Vibration API');
 ctx.S.restAlert='vibration';ctx.navigator={vibrate:()=>{vibrations++;return true;}};ctx.clock={duration:90,acc:90,started:0,rung:false};run('timer(clock,90,{rest:true})');assert.deepEqual([beeps,vibrations],[4,5]);
 ctx.S.restAlert='both';ctx.navigator={vibrate:()=>{throw Error('unsupported');}};ctx.clock={duration:90,acc:90,started:0,rung:false};run('timer(clock,90,{rest:true})');assert.equal(beeps,5,'sound works even when vibrate throws');
 assert(saves>0);console.log('Rest alert countdown tests passed: one pulse and tone at zero, extension, no repeated alerts, background in-app rest/transition, preferences, work timer and unsupported vibration.');
 // Android media path: direct real playback request, WAV validity, and Web Audio fallback.
 let mediaPlays=0,mediaReject=false;
 class FakeMedia{
  constructor(uri){assert(uri.startsWith('data:audio/wav;base64,'));const raw=Buffer.from(uri.split(',')[1],'base64');assert.equal(raw.toString('ascii',0,4),'RIFF');assert.equal(raw.toString('ascii',8,12),'WAVE');assert.equal(raw.readUInt32LE(24),24000);}
  play(){mediaPlays++;return mediaReject?Promise.reject(Error('blocked')):Promise.resolve();}
 }
 ctx.window.Audio=FakeMedia;ctx.navigator={vibrate:()=>true};ctx.S.restAlert='both';
 const direct=await run('restAlert(true)');assert.equal(direct.sound,'media');assert.equal(direct.vibration,'accepted');assert.equal(mediaPlays,1);assert.equal(beeps,5,'do not double-play Web Audio if media accepted');
 mediaReject=true;const fallback=await run('restAlert(false)');assert.equal(fallback.sound,'web-audio');assert.equal(beeps,6);
 ctx.navigator={};ctx.window.AudioContext=undefined;ctx.restAudio=null;run('restAudio=null');ctx.S.restAlert='both';
 const blocked=await run('restAlert(true)');assert.equal(blocked.vibration,'unsupported');assert.equal(blocked.sound,'blocked');assert(run('alertReport({sound:"blocked",vibration:"unsupported"})').includes('blocked'));
 mediaReject=false;ctx.status=el();run('startAlertTest(status,true)');now+=4999;run('tick()');assert.match(ctx.status.textContent,/Testing in/);const before=mediaPlays;now++;run('tick()');await new Promise(setImmediate);assert.equal(mediaPlays,before+1);assert.match(ctx.status.textContent,/Sound playback started/);run('tick()');assert.equal(mediaPlays,before+1);
 // Wake-lock requests once per active rest, with release at timer completion/visibility loss.
 let requests=0,releases=0;
 ctx.navigator={wakeLock:{request:()=>{requests++;return Promise.resolve({addEventListener(){},release(){releases++;return Promise.resolve();}});}}};
 active={selected:0,tasks:[{status:'pending',at:0,steps:[{kind:'rest'}],clock:{duration:90,acc:0,started:now,rung:false}}],transition:null};ctx.timerRender=null;
 run('syncRestWakeLock()');await new Promise(setImmediate);assert.equal(requests,1);run('syncRestWakeLock()');assert.equal(requests,1);
 ctx.document.visibilityState='hidden';run('syncRestWakeLock()');assert.equal(releases,1);
 ctx.document.visibilityState='visible';run('syncRestWakeLock()');await new Promise(setImmediate);assert.equal(requests,2);
 ctx.S.keepRestAwake=false;run('syncRestWakeLock()');assert.equal(releases,2);
 console.log('Android alert tests passed: local WAV media playback, no duplicate audio, fallback, unsupported hardware, five-second test, wake-lock acquisition and release.');

 // Notification-based vibration is opt-in, scoped to selected mode, without automatic permission prompts.
 let permissionPrompts=0,notifications=[];
 ctx.window.Notification={permission:'default',requestPermission(){permissionPrompts++;this.permission='granted';return Promise.resolve('granted');}};
 ctx.navigator={vibrate(){throw Error('ordinary vibration intentionally not used');},serviceWorker:{getRegistration:()=>Promise.resolve({active:{},showNotification:(title,opts)=>{notifications.push({title,opts});return Promise.resolve();}})}};
 ctx.S.restAlert='android-notification';ctx.S.restNotificationEnabled=false;
 let noOpt=await run('restAlert(true)');assert.equal(noOpt.notification,'not-enabled');assert.equal(noOpt.sound,'media');assert.equal(permissionPrompts,0);assert.equal(notifications.length,0);
 assert.match(await run('enableRestNotifications()'),/enabled/);assert.equal(permissionPrompts,1);assert.equal(ctx.S.restNotificationEnabled,true);
 let testNotice=await run('restAlert(true)');assert.equal(testNotice.notification,'sent');assert.equal(testNotice.vibration,'off');assert.equal(testNotice.sound,'media');assert.equal(notifications.length,1);assert.equal(notifications[0].title,'Climbing rest alert test');assert.equal(notifications[0].opts.tag,'climb-rest-alert');assert.equal(notifications[0].opts.renotify,true);assert.deepEqual(Array.from(notifications[0].opts.vibrate),[300,100,300]);
 let newRest=await run('restAlert(false)');assert.equal(newRest.notification,'sent');assert.equal(notifications.length,2);assert.equal(notifications[1].title,'Rest finished');
 ctx.S.restAlert='sound';assert.equal((await run('restAlert(true)')).notification,'off');assert.equal(notifications.length,2);
 ctx.S.restAlert='android-notification';ctx.window.Notification.permission='denied';assert.equal((await run('restAlert(true)')).notification,'denied');assert.equal(permissionPrompts,1);assert.equal(notifications.length,2);
 ctx.window.Notification.permission='granted';ctx.navigator.serviceWorker.getRegistration=()=>Promise.resolve(null);assert.equal((await run('restAlert(true)')).notification,'worker-unavailable');
 assert.equal(await run('boundedAlert(new Promise(()=>{}),"pending",10)'),'pending');
 assert(run('alertReport({sound:"media",vibration:"off",notification:"sent"})').includes('Android notification sent'));
 console.log('Notification alert tests passed: no automatic permission prompt, explicit opt-in, Android notification vibration request, preserved media sound, denial, mode changes, and bounded diagnostics.');

})().catch(e=>{console.error(e);process.exitCode=1;});
