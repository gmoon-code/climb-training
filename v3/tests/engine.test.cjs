'use strict';
const assert=require('node:assert/strict'), C=require('../engine.js');
const now=new Date('2026-12-17T08:00:00Z');
function setup(){let s=C.blank(),g=s.gyms[0];g.comfort='Pink';g.working='Red';g.project='Brown';g.equipment.push('bar','box','dumbbells','bands','hangboard');s.profile.experience='experienced';return s;}
function makeCompleted(s,intent,daysAgo=3,setup='same',variant='assisted-bar',result='pass'){
 let date=new Date(+now-daysAgo*86400000),p=C.createPlan(s,{intent,minutes:120,now:date});let x=C.sessionFrom(p,date),t=x.tasks.find(q=>q.variant===variant);assert(t,variant);t.setup=setup;t.logs=t.steps.map((z,j)=>({...z,step:j,recorded:z.kind==='work',actual:z.kind==='work'?z.target:0}));t.status='done';t.at=t.steps.length;t.summary=C.summarize(t,'good',3,setup);if(result!=='pass')t.summary.outcome=result;x.ended=true;x.finishedAt=date.toISOString();s.sessions.push(x);return t;
}
let s=setup();
assert.equal(C.createPlan(s,{readiness:'pain',now}).tasks.length,0);
assert.equal(C.createPlan(C.blank(),{intent:'limit',now}).intent,'calibrate');
assert.equal(C.createPlan(s,{readiness:'tired',intent:'limit',now}).intent,'recovery');
for(let minutes of [20,25,30,45,60,90,120,180])for(let intent of Object.keys(C.INTENTS)){let p=C.createPlan(s,{minutes,intent,now});assert(p.estimated<=minutes,JSON.stringify({intent,minutes,estimated:p.estimated}));assert.equal(p.tasks[0].variant,'warm');}
let limited=C.blank();limited.gyms[0].equipment=['floor'];let p=C.createPlan(limited,{minutes:75,now});assert.equal(p.intent,'home');assert(!p.tasks.some(t=>t.kind==='climb'||t.variant==='assisted-bar'));
let g2=C.normalGym({id:'other',name:'Different gym',grades:['V0','V1','V2'],comfort:'V0',working:'V1',equipment:['floor','wall']});s.gyms.push(g2);let alt=C.createPlan(s,{gymId:'other',intent:'limit',now});assert(alt.tasks.some(t=>t.name.includes('V1')));assert(!alt.tasks.some(t=>t.name.includes('Red')));
let hard=C.sessionFrom(C.createPlan(s,{intent:'limit',now:new Date(+now-24*3600000)}),new Date(+now-24*3600000));let h=hard.tasks.find(t=>t.hard);h.logs=[{kind:'work',recorded:true,actual:0,outcome:'miss'}];hard.ended=true;hard.finishedAt=hard.date;s.sessions.push(hard);assert(C.hardRecent(s,now));assert(!C.createPlan(s,{intent:'dynamic',now}).tasks.some(t=>t.hard));
let a=setup();let one=makeCompleted(a,'mixed',6);assert.equal(one.target,4);let two=makeCompleted(a,'mixed',3);assert.equal(two.target,4);let three=C.createPlan(a,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar');assert.equal(three.target,5);
let changed=setup();makeCompleted(changed,'mixed',6,'box A');makeCompleted(changed,'mixed',3,'box B');assert.equal(C.createPlan(changed,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar').target,4);
let reduced=setup();makeCompleted(reduced,'mixed',6);makeCompleted(reduced,'mixed',3,'same','assisted-bar','reduce');assert.equal(C.createPlan(reduced,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar').target,3);
C.restartTask(one,now);assert(one.archive.length===1&&one.logs.length===0);assert(C.completedWork(one).length>0);
assert.equal(C.exposure(s,now).finger.sessions,1);
assert(!C.createPlan(s,{now,intent:'dynamic'}).tasks.some(t=>t.hard));
assert(C.validState(s));assert(C.validState(C.normalize(JSON.parse(JSON.stringify(s)))));
let finger=setup();finger.profile.priority='finger';finger.profile.fingerEligible=false;assert(!C.createPlan(finger,{intent:'limit',now}).tasks.some(t=>t.variant==='finger'));finger.profile.fingerEligible=true;assert(C.createPlan(finger,{intent:'limit',now}).tasks.some(t=>t.variant==='finger'));
let novice=setup();novice.profile.experience='new';assert(!C.createPlan(novice,{intent:'limit',now}).tasks.some(t=>t.hard));
console.log('V3 engine: timing budgets, equipment, gym isolation, recovery, novice and pain guards, progression and restart tests passed');
