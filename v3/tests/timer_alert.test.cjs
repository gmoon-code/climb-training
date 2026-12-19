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
  createOscillator(){return {type:'',frequency:{},connect(){},start(){beeps++;},stop(){},disconnect(){}};}
  createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};}
 }
 function el(text=''){return {textContent:text,children:[],append(...a){this.children.push(...a);}};}
 const ctx=vm.createContext({
  S:{},C:{active:()=>active},window:{AudioContext:FakeAudio},navigator:{vibrate:()=>{vibrations++;return true;}},
  Date:{now:()=>now},save:()=>{saves++;},timerRender:null,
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
 assert(saves>0);console.log('Rest alert tests passed: one pulse and tone at zero, extension, no repeated alerts, background in-app rest/transition, preferences, work timer and unsupported vibration.');
})().catch(e=>{console.error(e);process.exitCode=1;});
