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
let a=setup();let one=makeCompleted(a,'mixed',12);assert.equal(one.target,4);let two=makeCompleted(a,'mixed',8);assert.equal(two.target,4);let three=C.createPlan(a,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar');assert.equal(three.target,5);
let changed=setup();makeCompleted(changed,'mixed',12,'box A');makeCompleted(changed,'mixed',8,'box B');assert.equal(C.createPlan(changed,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar').target,4);
let reduced=setup();makeCompleted(reduced,'mixed',12);makeCompleted(reduced,'mixed',8,'same','assisted-bar','reduce');assert.equal(C.createPlan(reduced,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar').target,3);
C.restartTask(one,now);assert(one.archive.length===1&&one.logs.length===0);assert(C.completedWork(one).length>0);
assert.equal(C.exposure(s,now).finger.sessions,1);
assert(!C.createPlan(s,{now,intent:'dynamic'}).tasks.some(t=>t.hard));
assert(C.validState(s));assert(C.validState(C.normalize(JSON.parse(JSON.stringify(s)))));
let finger=setup();finger.profile.priority='finger';finger.profile.fingerEligible=false;assert(!C.createPlan(finger,{intent:'limit',now}).tasks.some(t=>t.variant==='finger'));finger.profile.fingerEligible=true;assert(C.createPlan(finger,{intent:'limit',now}).tasks.some(t=>t.variant==='finger'));
let novice=setup();novice.profile.experience='new';assert(!C.createPlan(novice,{intent:'limit',now}).tasks.some(t=>t.hard));
console.log('V3 engine: timing budgets, equipment, gym isolation, recovery, novice and pain guards, progression and restart tests passed');


// Climbing-first: test time caps and supplementary limits across multiple intents.
let climber=setup();climber.gyms[0].equipment.push('overhang');
for(const minutes of [20,30,45,60,90,120,180])for(const intent of ['limit','aero','dynamic','power','mixed','recovery']){
 const p=C.createPlan(climber,{minutes,intent,now}),a=C.allocation(p.tasks);
 assert(p.estimated<=minutes,JSON.stringify({minutes,intent,estimated:p.estimated}));
 assert(p.tasks.some(t=>t.kind==='climb'&&t.variant!=='finger'),'wall practice '+minutes+' '+intent);
 assert(a.supplementary<=Math.floor(a.climbing*.5),'supplement cap relative to climbing');
 assert(a.supplementary<=minutes*60*.25,'supplement cap relative to available time');
 let firstStrength=p.tasks.findIndex(t=>t.kind==='strength'),lastClimb=p.tasks.map(t=>t.kind).lastIndexOf('climb');
 assert(firstStrength<0||firstStrength>lastClimb,'wall practice before accessories');
}
const long=C.createPlan(climber,{minutes:120,intent:'limit',now});
assert(long.tasks.some(t=>t.variant==='project'));
assert(long.tasks.some(t=>t.variant==='footwork')&&long.tasks.some(t=>t.variant==='beta'));
assert(long.tasks.filter(t=>['limit','project'].includes(t.variant)).reduce((n,t)=>n+t.n,0)<=6);
let short=C.createPlan(climber,{minutes:30,intent:'limit',now});assert(short.tasks.some(t=>t.variant==='limit'));
let newer=setup();
for(let i=0;i<2;i++){
 let date=new Date(+now-(i===0?7:3)*86400000),x=C.sessionFrom(C.createPlan(newer,{minutes:120,intent:'limit',now:date}),date);
 for(let t of x.tasks.filter(t=>['limit','project'].includes(t.variant))){t.status='done';t.at=t.steps.length;t.logs=t.steps.filter(z=>z.kind==='work').map((z,j)=>({kind:'work',recorded:true,actual:1,outcome:'complete',grade:t.suggestedGrade,problem:'problem-'+i+'-'+j,novel:'new'}));t.summary=C.summarize(t,'good',null,'same wall');}x.ended=true;x.recovery='normal';newer.sessions.push(x);
}
assert.equal(C.hardAttemptBudget(newer,newer.gyms[0],now),7);
assert(C.gradeEvidence(newer,newer.gyms[0]).suggestion);
const other=C.normalGym({id:'other',name:'Other',grades:['Pink','Red','Brown'],comfort:'Pink',working:'Red',project:'Brown',equipment:['wall','floor']});
assert.equal(C.gradeEvidence(newer,other).newWorkingSends,0);
console.log('Climbing-first tests passed: planned wall work, accessory cap, prioritisation, projecting, evidence isolation and cautious repeat-attempt progression.');

// Calendar uses dates and real records, not generated completions.
const calendar=setup(),day='2026-12-17';calendar.schedule={start:day,overrides:{}};
const cw=C.calendarRows(calendar,{from:'2026-12-14',to:'2026-12-20',now});
assert.equal(cw.length,7);assert.equal(cw[0].status,'Before plan');assert.equal(C.dayPlan(calendar,day,now).planned,true);
const cycle=C.calendarRows(calendar,{from:'2026-12-14',to:'2027-03-07',now});
assert.equal(cycle.length,84);assert.equal(C.cycleInfo(calendar,'2027-01-25',now).phase.name,'Reduced load');
assert.equal(C.cycleInfo(calendar,'2027-03-08',now).cycle,2);
assert(cycle.filter(r=>r.week===7&&r.planned).every(r=>r.intent==='recovery'&&r.minutes<calendar.minutes));
for(let i=1;i<cycle.length;i++){const prior=cycle[i-1],current=cycle[i];assert(!['limit','dynamic','power'].includes(prior.intent)||!['limit','dynamic','power'].includes(current.intent),'adjacent hard days');}
for(let r of cycle)assert.deepEqual(C.dayPlan(calendar,r.date,now),r,'day and cycle consistent');
assert.equal(C.calendarRows(calendar,{from:'2026-12-32',now}).length,0);
assert.equal(C.parseDay('2027-02-29'),null);
assert.equal(C.parseDay('2028-02-29').getDate(),29);
let before=JSON.stringify(calendar);
for(let r of cycle.filter(r=>r.planned&&r.date>=day)){let plan=C.forecastSession(calendar,r,now);assert(plan&&plan.estimated<=r.minutes);assert(plan.tasks.some(t=>t.kind==='climb'&&t.variant!=='finger'));}
assert.equal(JSON.stringify(calendar),before,'forecast must not create data');
const dest='2026-12-18';assert(!C.moveDay(calendar,day,'2026-12-19',now),'cannot overwrite training');
assert(C.moveDay(calendar,day,dest,now));assert(!C.dayPlan(calendar,day,now).planned);assert(C.dayPlan(calendar,dest,now).planned);
assert(C.setDay(calendar,dest,{intent:'aero',minutes:45,gymId:calendar.gymId},now));assert.equal(C.dayPlan(calendar,dest,now).minutes,45);
assert(!C.setDay(calendar,'2026-12-16',{rest:true},now),'no past edits');
let normalized=C.normalize(JSON.parse(JSON.stringify(calendar)));assert.equal(C.dayPlan(normalized,dest,now).minutes,45);assert.equal(normalized.schedule.start,day);
let legacy=C.blank();delete legacy.schedule;let migrated=C.normalize(legacy);assert(migrated.schedule.start&&migrated.schedule.overrides);
assert(C.setDay(calendar,dest,null,now));assert(!C.dayPlan(calendar,dest,now).planned);
assert(C.setDay(calendar,day,null,now));let prescribed=C.dayPlan(calendar,day,now),session=C.sessionFrom(C.forecastSession(calendar,prescribed,now),now);
assert.equal(session.recovery,'unknown');calendar.sessions.push(session);
assert.equal(C.dayPlan(calendar,day,now).status,'In progress');assert(!C.setDay(calendar,day,{rest:true},now));assert.equal(C.forecastSession(calendar,C.dayPlan(calendar,day,now),now),null);
session.ended=true;session.finishedAt=now.toISOString();session.recovery='poor';
let work=session.tasks.find(t=>t.kind==='climb');work.logs.push({kind:'work',recorded:true,actual:1,outcome:'complete'});
assert.equal(C.dayPlan(calendar,day,now).status,'Logged');assert.equal(C.dayPlan(calendar,'2026-12-19',now).intent,'recovery');
assert.equal(C.dayPlan(calendar,'2026-12-19',now).light,true);
let late=setup();late.schedule={start:day,overrides:{}};let old=C.sessionFrom(C.createPlan(late,{intent:'limit',now:new Date(+now-3*86400000)}),new Date(+now-3*86400000));old.ended=true;old.finishedAt=old.date;old.tasks.find(t=>t.hard).logs=[{kind:'work',recorded:true,actual:0,outcome:'miss'}];late.sessions.push(old);
let future=C.dayPlan(late,'2027-01-04',now);
assert.equal(future.intent,'limit');assert.equal(C.forecastSession(late,future,now).intent,'limit','future preview must not assume a long break without future records');
console.log('Calendar tests passed: cycles, consistent date views, rest separation, future previews, schedule edits, move conflicts, recovery, no phantom logs and old backup migration.');
