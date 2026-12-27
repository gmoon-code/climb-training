'use strict';
const assert=require('node:assert/strict'), C=require('../engine.js');
const now=new Date('2026-12-17T08:00:00Z');
function setup(){let s=C.blank(),g=s.gyms[0];g.comfort='Pink';g.working='Red';g.project='Brown';g.equipment.push('bar','box','dumbbells','bands','hangboard');s.profile.experience='experienced';return s;}
function makeCompleted(s,intent,daysAgo=3,setup='same',variant='assisted-bar',result='pass'){
 let date=new Date(+now-daysAgo*86400000),p=C.createPlan(s,{intent,minutes:120,now:date});let x=C.sessionFrom(p,date),t=x.tasks.find(q=>q.variant===variant);assert(t,variant);t.setup=setup;t.logs=t.steps.map((z,j)=>({...z,step:j,recorded:z.kind==='work',actual:z.kind==='work'?z.target:0}));t.status='done';t.at=t.steps.length;t.summary=C.summarize(t,'good',3,setup);if(result!=='pass')t.summary.outcome=result;x.ended=true;x.recovery='normal';x.finishedAt=date.toISOString();s.sessions.push(x);return t;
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
let finger=setup();finger.profile.priority='balanced';finger.profile.fingerEligible=false;assert(!C.createPlan(finger,{intent:'limit',now}).tasks.some(t=>t.variant==='finger'));finger.profile.fingerEligible=true;let fp=C.createPlan(finger,{intent:'limit',now});assert(fp.tasks.some(t=>t.variant==='finger'));assert(fp.tasks.some(t=>t.variant==='project'));assert.equal(fp.hardClimbBudgetOffset,2);assert(fp.tasks.findIndex(t=>t.variant==='finger')>fp.tasks.findIndex(t=>t.variant==='limit'));
let novice=setup();novice.profile.experience='new';assert(!C.createPlan(novice,{intent:'limit',now}).tasks.some(t=>t.hard));
console.log('V3 engine: timing budgets, equipment, gym isolation, recovery, novice and pain guards, progression and restart tests passed');


// Climbing-first: test time caps and supplementary limits across multiple intents.
let climber=setup();climber.gyms[0].equipment.push('overhang');
for(const minutes of [20,30,45,60,90,120,180])for(const intent of ['limit','aero','dynamic','power','mixed','recovery','assess']){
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
for(let i=1;i<cycle.length;i++){const prior=cycle[i-1],current=cycle[i];assert(!['limit','dynamic','power','assess'].includes(prior.intent)||!['limit','dynamic','power','assess'].includes(current.intent),'adjacent hard days');}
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
assert.equal(future.intent,'assess');assert.equal(C.forecastSession(late,future,now).intent,'assess','future preview must not assume a long break without future records');
console.log('Calendar tests passed: cycles, consistent date views, rest separation, future previews, schedule edits, move conflicts, recovery, no phantom logs and old backup migration.');

// Climbing performance and movement focus are based on actual distinct problems,
// not exercise completion, a guessed fitness score or a calendar deadline.
let athlete=setup(),ag=athlete.gyms[0];ag.target='Brown';
function evidenceVisit(ago,rows,{gym=ag,intent='assess'}={}){
 const donor=setup();donor.gyms=[C.normalGym(gym)];donor.gymId=gym.id;let date=new Date(+now-ago*86400000);
 let p=C.createPlan(donor,{intent,minutes:90,now:date}),x=C.sessionFrom(p,date),t=x.tasks.find(t=>t.variant===(intent==='assess'?'assessment':'limit'));assert(t);
 t.logs=rows.map(([problem,outcome,limiter,grade='Red',style='vertical',novel='new'])=>({kind:'work',recorded:true,actual:outcome==='complete'?1:0,outcome,problem,grade,style,novel,limiter}));
 t.at=t.steps.length;t.status='done';t.summary=C.summarize(t,'good',null,'same wall');x.ended=true;x.finishedAt=date.toISOString();x.recovery='normal';athlete.sessions.push(x);return x;
}
evidenceVisit(45,[['past1','miss','feet'],['past2','complete','']]);
evidenceVisit(40,[['past3','miss','sequence'],['past4','miss','position']]);
evidenceVisit(10,[['recent1','miss','feet'],['recent2','partial','feet']]);
evidenceVisit(5,[['recent3','miss','feet'],['recent4','complete','']]);
evidenceVisit(3,[['recent1','miss','feet','Red','vertical','practised'],['recent5','complete','']]);
let perf=C.onWallEvidence(athlete,ag,now),vertical=perf.styles.find(v=>v.style==='vertical');
assert.deepEqual(vertical.prior,{n:4,sends:1,sessions:2});
assert.deepEqual(vertical.recent,{n:5,sends:2,sessions:3});
assert.equal(perf.focus.limiter,'feet');assert.equal(perf.focus.count,3);assert.equal(perf.focus.sessions,3);
assert.equal(perf.grades.find(g=>g.grade==='Red').distinctProblems,9);
assert.equal(ag.working,'Red');assert.equal(ag.target,'Brown');
let targeted=C.createPlan(athlete,{intent:'mixed',minutes:120,now});
assert(targeted.tasks.some(t=>t.variant==='footwork'));assert(targeted.tasks.some(t=>t.variant==='transfer'&&t.steps.some(z=>z.text.includes('foothold'))));assert(targeted.reasons.some(r=>r.includes('reported limitation')));
let wrong=C.normalGym({...ag,id:'other'});assert.equal(C.onWallEvidence(athlete,wrong,now).grades.length,0);
let changedScale=C.normalGym({...ag,grades:['Pink','Orange','Red','Brown']});assert.equal(C.onWallEvidence(athlete,changedScale,now).grades.length,0);
evidenceVisit(1,[['recent1','complete','','Red','vertical','practised']]);
assert.equal(C.onWallEvidence(athlete,ag,now).focus,null,'subsequent actual send removes that outstanding limiter');
assert(!C.createPlan(athlete,{intent:'assess',minutes:90,now}).tasks.some(t=>t.hard),'assessment respects hard recovery');
assert(!C.createPlan(setup(),{intent:'assess',readiness:'pain',now}).tasks.length);
let bench=C.createPlan(setup(),{intent:'assess',minutes:90,now});assert(bench.tasks.some(t=>t.variant==='assessment'&&t.hard&&t.n<=4));
assert(bench.tasks.find(t=>t.variant==='assessment').steps.filter(z=>z.kind==='rest').every(z=>z.sec===240));
let testNovice=setup();testNovice.profile.experience='new';assert(!C.createPlan(testNovice,{intent:'assess',now}).tasks.some(t=>t.hard));
assert.equal(C.normalize(JSON.parse(JSON.stringify(athlete))).gyms[0].target,'Brown');
let strengthUnknown=setup();makeCompleted(strengthUnknown,'mixed',12);makeCompleted(strengthUnknown,'mixed',8);strengthUnknown.sessions.forEach(x=>x.recovery='unknown');assert.equal(C.createPlan(strengthUnknown,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar').target,4);
console.log('Performance tests passed: same-gym/grade/terrain samples, deduplication, goal persistence, targeted transfer, confirmed recovery, assessment safety and no automatic grade transitions.');
let reviewAthlete=setup(),rg=reviewAthlete.gyms[0];rg.target='Brown';
for(let i=0;i<2;i++){let date=new Date(+now-(i?3:7)*86400000),x=C.sessionFrom(C.createPlan(setup(),{intent:'assess',minutes:90,now:date}),date),t=x.tasks.find(t=>t.variant==='assessment');t.logs=Array.from({length:3},(_,j)=>({kind:'work',recorded:true,actual:j===2?0:1,outcome:j===2?'miss':'complete',problem:'check-'+i+'-'+j,grade:'Red',novel:'new',style:i?'overhang':'vertical'}));t.status='done';t.at=t.steps.length;t.summary=C.summarize(t,'good',null,'same setup');x.ended=true;x.finishedAt=x.date;x.recovery='normal';reviewAthlete.sessions.push(x);}
assert(C.onWallEvidence(reviewAthlete,rg,now).review.ready);assert.equal(rg.working,'Red');assert.equal(rg.target,'Brown');
let allHistory=JSON.stringify(reviewAthlete);C.createPlan(reviewAthlete,{intent:'limit',minutes:90,now});assert.equal(JSON.stringify(reviewAthlete),allHistory);
console.log('Grade review is descriptive and never promotes or mutates the athlete profile.');

// Fixed four-week reviews. Simulated histories are test fixtures only; never stored in the app.
const checkNow=new Date('2026-12-17T12:00:00');
function reviewFixture(first=[1,1],second=[3,3]){
 const s=setup(),g=s.gyms[0];s.schedule={start:'2026-10-05',overrides:{}};g.equipment.push('overhang','slab');g.target='Brown';
 let weeks=[['2026-10-12','2026-10-19'],['2026-11-09','2026-11-16']];
 for(let w=0;w<2;w++)for(let v=0;v<2;v++){
  const when=new Date(weeks[w][v]+'T12:00:00'),donor=setup(),x=C.sessionFrom(C.createPlan(donor,{intent:'assess',minutes:90,now:when}),when),t=x.tasks.find(t=>t.variant==='assessment');
  Object.assign(x,{ended:true,finishedAt:x.date,recovery:'normal',gym:JSON.parse(JSON.stringify(g))});
  t.logs=['vertical','overhang'].flatMap((style,k)=>Array.from({length:2},(_,j)=>{let i=v*2+j,success=i<(w?second:first)[k];return {kind:'work',recorded:true,actual:success?1:0,outcome:success?'complete':'miss',problem:w+'-'+style+'-'+i,grade:g.working,style,novel:'new'};}));
  t.status='done';t.at=t.steps.length;t.summary=C.summarize(t,'good',null,'same gym');s.sessions.push(x);
 }
 return s;
}
let gaining=reviewFixture(),gainingResult=C.reviewTraining(gaining,gaining.gyms[0],checkNow);
assert.equal(gainingResult.period.number,3);assert.equal(gainingResult.period.next,'2026-12-28');assert.equal(gainingResult.period.start,'2026-11-30');assert.equal(gainingResult.current.n,0);
assert.equal(gainingResult.action,'progress');assert.equal(gainingResult.last.n,8);assert.equal(gainingResult.prior.n,8);assert(gainingResult.styles.every(x=>x.signal==='higher'));
let initial=C.reviewTraining(gaining,gaining.gyms[0],new Date('2026-10-20T12:00:00'));assert.equal(initial.action,'collect');assert.equal(initial.last,null);
const priorSnapshot=JSON.stringify(gaining);let gainPlan=C.createPlan(gaining,{intent:'mixed',minutes:120,now:checkNow});assert.equal(gainPlan.review.action,'progress');assert.equal(gaining.gyms[0].working,'Red');assert.equal(JSON.stringify(gaining),priorSnapshot,'review generation must not mutate or fabricate records');
let uneven=reviewFixture([1,3],[3,1]),ug=uneven.gyms[0],u=C.reviewTraining(uneven,ug,checkNow);assert.equal(u.action,'terrain');assert.equal(u.focusStyle,'overhang');
// Include actual recent training so the return-after-break guard does not prevent practice.
let latestDate=new Date('2026-12-13T12:00:00'),recentX=C.sessionFrom(C.createPlan(setup(),{intent:'mixed',minutes:90,now:latestDate}),latestDate);
recentX.ended=true;recentX.finishedAt=recentX.date;recentX.recovery='normal';recentX.gym=JSON.parse(JSON.stringify(ug));recentX.tasks.find(t=>t.kind==='climb').logs.push({kind:'work',recorded:true,actual:1,outcome:'complete'});uneven.sessions.push(recentX);
let focused=C.createPlan(uneven,{intent:'mixed',minutes:120,now:checkNow});assert(focused.tasks.some(t=>t.variant==='volume'&&t.steps.some(z=>z.text.includes('overhang problem'))));assert(focused.reasons.some(r=>r.includes('Four-week review')));
let otherGym=C.normalGym({...ug,id:'elsewhere'});assert.equal(C.reviewTraining(uneven,otherGym,checkNow).action,'collect');
let plateau=reviewFixture([2,2],[2,2]),pg=plateau.gyms[0];
assert.equal(C.reviewTraining(plateau,pg,checkNow).action,'transfer');
for(const [index,date] of ['2026-10-15','2026-10-23','2026-11-12','2026-11-20'].entries()){
 let d=new Date(date+'T12:00:00'),x=C.sessionFrom(C.createPlan(setup(),{intent:'mixed',minutes:120,now:d}),d),t=x.tasks.find(t=>t.kind==='strength');assert(t);
 x.gym=JSON.parse(JSON.stringify(pg));x.ended=true;x.finishedAt=x.date;x.recovery='normal';t.status='done';t.setup='same load and equipment';t.summary={quality:'good',outcome:'pass',complete:true,actual:index<2?8:12,n:2,logged:2};plateau.sessions.push(x);
}
let pr=C.reviewTraining(plateau,pg,checkNow);assert(pr.doseGains.length);assert.equal(pr.action,'transfer');assert(pr.reason.includes('strength doses'));
let insufficient=reviewFixture();insufficient.sessions[0].tasks.find(t=>t.variant==='assessment').logs.forEach(z=>z.novel='practised');
assert.equal(C.reviewTraining(insufficient,insufficient.gyms[0],checkNow).action,'collect','do not mark a change using too little comparable data');
let tired=reviewFixture(),tg=tired.gyms[0];function recoveryLog(day,recovery){let d=new Date(day+'T10:00:00');tired.sessions.push({id:C.id(),date:d.toISOString(),finishedAt:d.toISOString(),gym:JSON.parse(JSON.stringify(tg)),intent:'external',mode:'external',ended:true,minutes:40,estimated:40,tasks:[],recovery,externalHard:false});}
recoveryLog('2026-12-10','poor');recoveryLog('2026-12-12','poor');recoveryLog('2026-12-12','poor');assert.equal(C.recoveryReview(tired,checkNow).poor,2);
assert.equal(C.reviewTraining(tired,tg,checkNow).action,'recovery');
let reducedPlan=C.createPlan(tired,{intent:'limit',now:checkNow,minutes:120});assert.equal(reducedPlan.mode,'easy');assert(reducedPlan.minutes<120);assert(!reducedPlan.tasks.some(t=>t.hard));assert(reducedPlan.estimated<=reducedPlan.minutes);
assert.equal(C.createPlan(tired,{intent:'limit',readiness:'pain',now:checkNow}).mode,'rest');
let near=C.dayPlan(tired,C.localDate(checkNow),checkNow);assert.equal(near.intent,'recovery');assert(near.light);
recoveryLog('2026-12-13','normal');recoveryLog('2026-12-14','unknown');assert(C.recoveryReview(tired,checkNow).repeat);recoveryLog('2026-12-15','normal');assert(!C.recoveryReview(tired,checkNow).repeat);
assert.equal(C.reviewTraining(tired,tg,checkNow).action,'progress');
let far=C.createPlan(tired,{intent:'mixed',now:new Date('2027-01-01T12:00:00'),asOf:checkNow});assert(!far.tasks.some(t=>t.kind==='climb'&&t.variant==='assessment'),'future preview does not invent a review or logs');
let checkpoint=C.calendarRows(gaining,{from:'2026-11-30',to:'2026-12-27',now:checkNow});assert(checkpoint.some(r=>r.week===12&&r.planned&&r.nominal==='assess'));
console.log('Four-week review simulations passed: fixed checkpoints, same-style gains/decline/plateau, supporting dose observations, insufficient evidence, gym isolation, terrain guidance, repeat recovery, pain priority, and preview immutability.');

// Repeatable assessment setup isolation, exact course, actual measured results, and safety.
let measure=setup(),mg=measure.gyms[0];measure.schedule={start:'2026-10-05',overrides:{}};mg.equipment.push('overhang','slab');
const profile=(kind,extra={})=>C.makeAssessment(mg,{kind,name:'Test '+kind,setup:'Fixed version 1, matching setup',grade:'Red',style:'vertical',problems:kind==='fixed'?['wall A #1','wall A #2','wall A #3']:kind==='technique'?['wall A #1']:[],...extra});
const fx=profile('fixed'),tech=profile('technique',{grade:'Pink'}),enduro=profile('endurance'),dyn=profile('dynamic'),fing=profile('finger'),force=profile('force');
assert(fx&&tech&&enduro&&dyn&&fing&&force);
assert.equal(profile('fixed',{problems:['same','SAME','other']}),null);
assert.equal(profile('fixed',{setup:''}),null);
measure.assessmentProfiles=[fx,tech,enduro,dyn,fing,force];
assert.deepEqual(C.normalize(JSON.parse(JSON.stringify(measure))).assessmentProfiles,measure.assessmentProfiles);
let olderState=JSON.parse(JSON.stringify(measure));delete olderState.assessmentProfiles;assert.deepEqual(C.normalize(olderState).assessmentProfiles,[]);
assert(C.createAssessment(measure,fx.id,{readiness:'pain',now}).error);
assert(C.createAssessment(measure,fx.id,{readiness:'normal',minutes:20,now}).error);
assert(C.createAssessment(measure,fing.id,{readiness:'normal',now}).error);
measure.profile.fingerEligible=true;
assert(!C.createAssessment(measure,fing.id,{readiness:'normal',now}).error);
for(const a of [fx,tech,enduro,dyn,fing]){
 const r=C.createAssessment(measure,a.id,{readiness:'normal',minutes:120,now});assert(r.plan,r.error);
 assert.equal(r.plan.tasks.length,3);assert.equal(r.plan.tasks.at(-1).variant,'finger-cooldown');assert(r.plan.estimated<=120);assert.equal(r.plan.tasks[0].variant,'warm');
 assert.equal(r.plan.tasks[1].steps.filter(z=>z.kind==='work').length,C.ASSESSMENTS[a.kind].n);
}
const beforeAssessment=JSON.stringify(measure);C.createAssessment(measure,fx.id,{readiness:'normal',now});assert.equal(JSON.stringify(measure),beforeAssessment);
const fixtureVisit=(a,date,vals,opts={})=>{
 let when=new Date(date+'T12:00:00'),donor=JSON.parse(JSON.stringify(measure));donor.sessions=[];donor.schedule={start:date,overrides:{}}; // Independent historical fixture, outside a reduced-load week.
 let r=C.createAssessment(donor,a.id,{readiness:'normal',minutes:120,now:when});assert(r.plan,r.error);let x=C.sessionFrom(r.plan,when),t=x.tasks[1],w=x.tasks[0];
 Object.assign(x,{ended:true,finishedAt:x.date,recovery:opts.recovery||'normal',protocolConfirmed:opts.confirmed!==false,protocolDeviated:!!opts.deviated});
 w.logs=w.steps.map((z,j)=>({step:j,kind:'work',recorded:true,actual:z.target}));w.at=w.steps.length;w.status='done';
 t.logs=t.steps.flatMap((z,j)=>{if(z.kind!=='work')return [];let v=vals[Math.floor(j/2)];if(a.kind==='technique')return [{step:j,kind:'work',recorded:true,actual:v<0?0:1,outcome:v<0?'miss':'complete',corrections:v<0?null:v}];if(['fixed','dynamic'].includes(a.kind))return [{step:j,kind:'work',recorded:true,actual:v,outcome:v?'complete':'miss'}];return [{step:j,kind:'work',recorded:true,actual:v,effort:opts.effort??3,outcome:'complete'}];});
 t.at=t.steps.length;t.status='done';t.summary=C.summarize(t,'good',null,t.setup);measure.sessions.push(x);return x;
};
let firstFixed=fixtureVisit(fx,'2026-11-22',[1,0,0]),secondFixed=fixtureVisit(fx,'2026-12-01',[1,1,0]);
let fixedComparison=C.assessmentComparisons(measure,mg,now).find(z=>z.protocol.id===fx.id);assert.equal(fixedComparison.comparison.delta,1);
let sameDay=fixtureVisit(fx,'2026-12-01',[1,1,1],{deviated:true});assert(!C.assessmentResult(sameDay).comparable);
let poorVisit=fixtureVisit(fx,'2026-12-05',[1,1,1],{recovery:'poor'});assert(!C.assessmentResult(poorVisit).comparable);
let unknownVisit=fixtureVisit(fx,'2026-12-09',[1,1,1],{recovery:'unknown'});assert(!C.assessmentResult(unknownVisit).comparable);
assert.equal(C.assessmentComparisons(measure,mg,now).find(z=>z.protocol.id===fx.id).comparison.delta,1);
assert.equal(C.onWallEvidence(measure,mg,now).grades.length,0,'fixed problems must not be counted as unfamiliar climbing');
assert(C.hardRecent(measure,new Date('2026-12-10T12:00:00')));
assert(C.createAssessment(measure,fx.id,{readiness:'normal',now:new Date('2026-12-10T12:00:00')}).error);
const techA=fixtureVisit(tech,'2026-11-08',[4,2]),techB=fixtureVisit(tech,'2026-11-15',[1,2]),techFail=fixtureVisit(tech,'2026-11-20',[1,-1]);
assert.equal(C.assessmentResult(techA).value,6);assert.equal(C.assessmentResult(techB).value,3);assert.equal(C.assessmentResult(techFail).value,null);
assert.equal(C.assessmentComparisons(measure,mg,now).find(z=>z.protocol.id===tech.id).comparison.delta,-3);
let endurance=fixtureVisit(enduro,'2026-11-24',[140]);assert.equal(C.assessmentResult(endurance).value,140);
let high=fixtureVisit(fing,'2026-11-26',[7,7,7],{effort:9});assert(!C.assessmentResult(high).comparable);
let dynA=fixtureVisit(dyn,'2026-12-03',[1,0,1,1,0]);assert.equal(C.assessmentResult(dynA).value,3);
C.restartTask(secondFixed.tasks[1],now);assert(!C.assessmentResult(secondFixed).comparable,'restart preserves earlier history but voids comparison');
assert.equal(C.recordForce(measure,force.id,{value:250,date:'2026-12-08T12:00:00',now,confirmed:false}),null);
let forceResult=C.recordForce(measure,force.id,{value:250,date:'2026-12-08T12:00:00',now,confirmed:true});assert(forceResult.externalHard);assert(!C.assessmentResult(forceResult).comparable);forceResult.recovery='normal';assert(C.assessmentResult(forceResult).comparable);measure.sessions.push(forceResult);
assert.equal(C.recordForce(measure,force.id,{value:250,date:'2027-01-08T12:00:00',now,confirmed:true}),null);
let newSetup=profile('fixed',{setup:'Different reset'});measure.assessmentProfiles.push(newSetup);fixtureVisit(newSetup,'2026-12-11',[1,1,1]);assert.equal(C.assessmentComparisons(measure,mg,now).find(z=>z.protocol.id===newSetup.id).comparison,null);
let otherAssessmentGym=C.normalGym({...mg,id:'rotating-gym'});assert.equal(C.assessmentComparisons(measure,otherAssessmentGym,now).length,0);
let gradeChanged=C.normalGym({...mg,grades:['Pink','Orange','Red','Brown']});assert(C.assessmentEligibility(measure,fx,gradeChanged));
assert(C.validState(C.normalize(JSON.parse(JSON.stringify(measure)))));
console.log('Assessment tests passed: reusable setup validation, backup migration, fixed boulders separate from unfamiliar data, performance and movement results, submaximal loading, safety/recovery guards, no comparison for interrupted results or changed setups, force recording, and gym isolation.');

// Named timed movements and purposeful execution instructions, with unchanged time budgets.
const guidance=setup(), gg=guidance.gyms[0];
gg.equipment=[...Object.keys(C.EQUIP)];
let gp=C.createPlan(guidance,{intent:'mixed',minutes:180,now});
let gw=gp.tasks[0];assert.equal(C.estimateTask(gw),720);
assert.deepEqual(gw.steps.slice(0,6).map(z=>[z.title,z.sec]),[['Brisk walk or march',120],['Shoulder rolls',30],['Wrist circles and hand opens',30],['Alternating hip openers',60],['Left ankle rocks',30],['Right ankle rocks',30]]);
assert.deepEqual(gw.steps.filter(z=>z.kind==='rest').map(z=>z.sec),[90,90]);
assert(gw.steps.filter(z=>z.title.startsWith('Warm-up boulder')).every(z=>z.text.includes('one smooth attempt')&&z.sec===80));
let gm=gp.tasks.find(t=>t.variant==='mobility');assert(gm);
assert.equal(C.estimateTask(gm),180);assert.deepEqual(gm.steps.map(z=>z.sec),[60,30,30,30,30]);
assert.equal(gm.steps[0].title,'90–90 hip rotations');assert(gm.steps[0].text.includes('hands behind you')&&gm.steps[0].text.includes('do not push'));
assert(gm.steps.every(z=>z.text.includes('\n')&&z.unit==='sec'&&z.sec===z.target));
gg.equipment=gg.equipment.filter(k=>k!=='floor');
assert.equal(C.createPlan(guidance,{intent:'mixed',minutes:180,now}).tasks.find(t=>t.variant==='mobility').steps[0].title,'Alternating hip openers');
gg.equipment=['floor'];assert.equal(C.estimateTask(C.createPlan(guidance,{minutes:180,now}).tasks[0]),540);
for(const group of Object.values(C.lib))for(const v of group.options){assert(v.text.split('\n').length>=3,v.id+' needs setup, action, and execution cues');if(v.unit==='per side')assert(/side|leg/.test(v.text),v.id);}
for(const a of [fx,tech,enduro,dyn,fing]){
 let donor=JSON.parse(JSON.stringify(measure));donor.sessions=[];
 let r=C.createAssessment(donor,a.id,{readiness:'normal',minutes:120,now});assert(r.plan,r.error);
 assert.deepEqual(r.plan.tasks[0].steps.map(z=>z.sec),[120,30,30,60,30,30,80,90,80,90,80,90,45,90,45],'version 2 assessment has discrete attempts and recovery');
 assert.equal(r.plan.protocol.version,2);
 assert.equal(C.estimateTask(r.plan.tasks[0]),990);
}
console.log('Movement guidance tests passed: named individual timers, climbing recovery, equipment fallback, structured strength instructions and separate assessment protocol versions.');

// Existing active sessions must not retain a continuous seven-minute climb/rest timer.
const makeLegacyWarmup=(at,clock)=>{
 let x=C.sessionFrom(C.createPlan(setup(),{intent:'mixed',minutes:120,now}),now),t=x.tasks[0];
 t.steps=[{kind:'work',title:'General warm-up',text:'Old general warm-up',sec:300,target:300,unit:'sec'},{kind:'work',title:'Easy climbing',text:'Old combined block',sec:420,target:420,unit:'sec'}];t.n=2;t.at=at;t.clock=clock;
 t.logs=at?[{step:0,kind:'work',recorded:true,actual:300,elapsed:300}]:[];
 return [x,t];
};
let [legacyVisit,legacyWarm]=makeLegacyWarmup(1,{duration:420,acc:0,started:0});
assert(C.upgradeWarmup(legacyVisit,legacyWarm).changed);assert.deepEqual(legacyWarm.steps.slice(1).map(z=>[z.kind,z.sec]),[['work',80],['rest',90],['work',80],['rest',90],['work',80]]);assert.equal(legacyWarm.logs.length,1);assert.equal(legacyWarm.at,1);assert.equal(legacyWarm.clock,null);assert(!C.upgradeWarmup(legacyVisit,legacyWarm).changed);
for(let n=0;n<=3;n++){
 let [visit,t]=makeLegacyWarmup(1,{duration:420,acc:105,started:0});
 let prior=JSON.stringify(t);let result=C.upgradeWarmup(visit,t);assert(result.needsCount);assert.equal(JSON.stringify(t),prior);
 assert(C.upgradeWarmup(visit,t,n).changed);assert.equal(t.warmupMigration[0].reportedAttempts,n);assert.equal(t.warmupMigration[0].clock.acc,105);assert.equal(t.logs.length,1);assert.equal(t.steps.slice(t.at).filter(z=>z.kind==='work').length,3-n);if(n>0&&n<3)assert.equal(t.steps[t.at].kind,'rest');if(n===3)assert.equal(t.at,t.steps.length);
}
let [futureVisit,futureWarm]=makeLegacyWarmup(0,{duration:300,acc:15,started:0});assert(C.upgradeWarmup(futureVisit,futureWarm).changed);assert.equal(futureWarm.clock.acc,15);assert.equal(futureWarm.steps[0].title,'General warm-up');
let [finishedVisit,finishedWarm]=makeLegacyWarmup(1,{duration:420,acc:105,started:0});finishedVisit.ended=true;let original=JSON.stringify(finishedWarm);assert(!C.upgradeWarmup(finishedVisit,finishedWarm).changed);assert.equal(JSON.stringify(finishedWarm),original);
let midNew=C.sessionFrom(C.createPlan(setup(),{intent:'mixed',minutes:120,now}),now),midWarm=midNew.tasks[0];midWarm.at=6;midWarm.steps[6].unit='sec';midWarm.steps[6].target=80;midWarm.clock={duration:80,acc:20,started:0};assert(C.upgradeWarmup(midNew,midWarm).changed);assert.equal(midWarm.steps[6].target,1);assert.equal(midWarm.clock.acc,20);
let oldAssessment=JSON.parse(JSON.stringify(firstFixed));oldAssessment.protocol.version=1;oldAssessment.id='old-v1';oldAssessment.date='2026-11-21T12:00:00';oldAssessment.finishedAt=oldAssessment.date;
measure.sessions.push(oldAssessment);let separated=C.assessmentComparisons(measure,mg,now).filter(q=>q.protocol.id===fx.id);assert.equal(separated.length,2);assert(separated.find(q=>q.protocol.version===1).records.every(r=>r.protocol.version===1));assert(separated.find(q=>q.protocol.version===2).records.every(r=>r.protocol.version===2));
let oldProfile=JSON.parse(JSON.stringify(measure));oldProfile.sessions=[];oldProfile.assessmentProfiles.find(a=>a.id===fx.id).version=1;assert.equal(C.createAssessment(oldProfile,fx.id,{readiness:'normal',minutes:120,now}).plan.protocol.version,2);
console.log('Separate rest tests passed: legacy untouched/current timer recovery, completed attempts explicitly reported, no historical mutation, early-finish attempt semantics, and distinct assessment protocol versions.');

{
// Adaptive difficulty: a reported grade gap changes training, not the grade or assessment protocol.
const gapAthlete=setup(),gg=gapAthlete.gyms[0];gg.bridge=true;
assert(C.gradeGap(gapAthlete,gg,now).active);
assert(!C.gradeGap(gapAthlete,{...gg,id:'different',bridge:false},now).active);
assert(!C.gradeGap(gapAthlete,{...gg,project:gg.working},now).active);
assert(C.normalize(JSON.parse(JSON.stringify(gapAthlete))).gyms[0].bridge);
const original=JSON.stringify(gapAthlete),gapLimit=C.createPlan(gapAthlete,{intent:'limit',minutes:120,now}),gapMixed=C.createPlan(gapAthlete,{intent:'mixed',minutes:120,now}),gapCheck=C.createPlan(gapAthlete,{intent:'assess',minutes:120,now});
const limitAttempts=gapLimit.tasks.filter(t=>['limit','project'].includes(t.variant)).reduce((sum,t)=>sum+t.n,0);
assert(limitAttempts<=C.hardAttemptBudget(gapAthlete,gg,now));
assert.equal(gapLimit.tasks.find(t=>t.variant==='project').n,C.hardAttemptBudget(gapAthlete,gg,now));
assert(gapLimit.projectFirst&&!gapLimit.tasks.some(t=>t.variant==='limit'));
assert(gapLimit.tasks.find(t=>t.variant==='project').steps.filter(z=>z.kind==='work').every(z=>z.text.includes('One attempt only')));
assert(gapMixed.tasks.find(t=>t.variant==='volume').suggestedGrade==='Red');
assert.equal(gapMixed.tasks.find(t=>t.variant==='volume').n,8);
assert(gapMixed.tasks.find(t=>t.variant==='volume').steps.every(z=>z.kind==='rest'||z.text.includes('5–6/10')));
const checkIndex=gapCheck.tasks.findIndex(t=>t.variant==='assessment'),projectIndex=gapCheck.tasks.findIndex(t=>t.variant==='project');
assert(checkIndex>=0&&projectIndex>checkIndex);
assert(gapCheck.tasks[checkIndex].steps.filter(z=>z.kind==='rest').every(z=>z.sec===240));
assert(gapCheck.tasks[projectIndex].steps.some(z=>z.text.includes('Optional after the performance check')));
assert(gapCheck.tasks.filter(t=>['assessment','project'].includes(t.variant)).reduce((sum,t)=>sum+t.n,0)<=C.hardAttemptBudget(gapAthlete,gg,now));
assert.equal(JSON.stringify(gapAthlete),original,'previews cannot alter profile or records');
for(const m of [20,30,45,60,90,120,180])for(const intent of ['limit','mixed','assess','aero','power','dynamic','recovery']){
 const p=C.createPlan(gapAthlete,{intent,minutes:m,now}),allocation=C.allocation(p.tasks);
 assert(p.estimated<=m);assert(allocation.supplementary<=allocation.climbing*.5);
}
const afterHard=C.sessionFrom(gapLimit,new Date(+now-86400000));
afterHard.tasks.find(t=>t.variant==='project').logs.push({kind:'work',recorded:true,outcome:'partial',actual:0,moves:2});
afterHard.ended=true;afterHard.finishedAt=afterHard.date;afterHard.recovery='normal';gapAthlete.sessions.push(afterHard);
assert(!C.createPlan(gapAthlete,{intent:'assess',now}).tasks.some(t=>t.hard));
assert.equal(C.createPlan(gapAthlete,{intent:'mixed',now}).tasks.find(t=>t.variant==='volume')?.suggestedGrade,'Red');
assert(!C.createPlan(gapAthlete,{intent:'mixed',now}).tasks.some(t=>t.hard));
assert.equal(C.createPlan(gapAthlete,{intent:'limit',readiness:'pain',now}).tasks.length,0);
const newGap=setup();newGap.gyms[0].bridge=true;newGap.profile.experience='new';
assert(!C.createPlan(newGap,{intent:'assess',now}).tasks.some(t=>t.hard));

// A completed too-easy strength dose advances only modestly, with confirmed recovery.
let easyStrength=setup(),oldEasy=makeCompleted(easyStrength,'mixed',3);
oldEasy.summary=C.summarize(oldEasy,'good',6,'same');
assert.equal(oldEasy.summary.outcome,'easy');
assert.equal(C.createPlan(easyStrength,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar').target,5);
oldEasy.summary.outcome='hold'; // legacy easy exercise summaries
assert.equal(C.createPlan(easyStrength,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar').target,5);
easyStrength.sessions[0].recovery='unknown';
assert.equal(C.createPlan(easyStrength,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar').target,4);
easyStrength.sessions[0].recovery='normal';oldEasy.summary.complete=false;
assert.equal(C.createPlan(easyStrength,{intent:'mixed',now}).tasks.find(t=>t.variant==='assisted-bar').target,4);
let projectTask=gapLimit.tasks.find(t=>t.variant==='project');
projectTask.logs=[{kind:'work',recorded:true,outcome:'partial',moves:2,challenge:'easy'}];
assert(C.attemptCue(projectTask).includes('one safely reachable move'));
projectTask.logs[0].challenge='hard';assert(C.attemptCue(projectTask).includes('Shorten the link'));
projectTask.logs[0].challenge='easy';projectTask.logs[0].outcome='miss';assert.equal(C.attemptCue(projectTask),'');
const checkTask=gapCheck.tasks[checkIndex];checkTask.logs=[{kind:'work',recorded:true,outcome:'complete',challenge:'easy'}];assert.equal(C.attemptCue(checkTask),'');
let mild=setup(),mildDate=new Date(+now-5*86400000),mildSession=C.sessionFrom(C.createPlan(mild,{intent:'mixed',minutes:120,now:mildDate}),mildDate),vol=mildSession.tasks.find(t=>t.variant==='volume');
for(const t of mildSession.tasks.filter(t=>t.kind==='climb')){t.logs=t.steps.filter(z=>z.kind==='work').map(z=>({kind:'work',recorded:true,actual:z.target,outcome:'complete'}));t.status='done';t.at=t.steps.length;t.summary=C.summarize(t,'good',null,'same');}mildSession.ended=true;mildSession.finishedAt=mildSession.date;mildSession.recovery='normal';mildSession.challenge='easy';mild.sessions.push(mildSession);
assert.equal(C.createPlan(mild,{intent:'mixed',minutes:120,now}).tasks.find(t=>t.variant==='volume').n,5);
mildSession.recovery='unknown';
assert.equal(C.createPlan(mild,{intent:'mixed',minutes:120,now}).tasks.find(t=>t.variant==='volume').n,4);
let ae=setup(),aeroTask=makeCompleted(ae,'aero',3,'same','aero');
aeroTask.summary=C.summarize(aeroTask,'good',1,'same');
assert.equal(aeroTask.summary.outcome,'easy');
assert.equal(C.createPlan(ae,{intent:'aero',now}).tasks.find(t=>t.variant==='aero').target,360);
ae.sessions[0].recovery='unknown';assert.equal(C.createPlan(ae,{intent:'aero',now}).tasks.find(t=>t.variant==='aero').target,300);
let pe=setup(),powerTask=makeCompleted(pe,'power',3,'same','power');powerTask.logs.filter(z=>z.kind==='work').forEach(z=>z.moves=10);
powerTask.summary=C.summarize(powerTask,'good',2,'same');assert.equal(powerTask.summary.outcome,'easy');
assert.equal(C.createPlan(pe,{intent:'power',now}).tasks.find(t=>t.variant==='power').target,35);
let observed=setup();
for(const d of [9,4]){
 const dt=new Date(+now-d*86400000),x=C.sessionFrom(C.createPlan(setup(),{intent:'assess',now:dt,minutes:120}),dt),t=x.tasks.find(t=>t.variant==='assessment');
 t.logs=Array.from({length:4},(_,i)=>({kind:'work',recorded:true,actual:1,outcome:'complete',grade:'Red',problem:'distinct-'+d+'-'+i,novel:'new',style:'vertical'}));t.status='done';t.at=t.steps.length;t.summary=C.summarize(t,'good',null,'same');x.ended=true;x.recovery='normal';x.finishedAt=x.date;observed.sessions.push(x);
}
assert.equal(C.gradeGap(observed,observed.gyms[0],now).source,'observed');
observed.sessions[0].recovery='unknown';assert(!C.gradeGap(observed,observed.gyms[0],now).active);
console.log('Adaptive tests passed: grade-gap calibration, preserved grades/check rests and hard budget, mixed feedback, strength underload, cue safety, recovery and time caps.');
}
