'use strict';
const assert=require('node:assert/strict'), C=require('../engine.js');
const day=(str)=>new Date(str+'T10:00:00+09:00');
const start='2026-12-28', now=day(start);
const daysAfter=(d,n)=>new Date(+d+n*86400000);
function athlete(){
 const s=C.blank(),g=s.gyms[0];
 Object.assign(s.profile,{experience:'intermediate',priority:'balanced',fingerEligible:true,fingerConditioning:true,baseline:{pull:3,push:10,pistol:5,legRaise:6}});
 Object.assign(g,{comfort:'Pink',working:'Red',project:'Brown',bridge:true,equipment:['wall','floor','overhang','bar','box','bench','hangboard']});
 s.schedule={start,overrides:{}};return s;
}
function complete(s,p,d,{recovery='normal',fingerEffort=6,skipFinger=false,challenge='right'}={}){
 const x=C.sessionFrom(p,d);
 for(const t of x.tasks){
  if(skipFinger&&t.variant==='finger'){t.status='skipped';continue;}
  t.logs=t.steps.flatMap((z,j)=>z.kind==='work'?[{kind:'work',step:j,recorded:true,actual:z.target??z.sec,outcome:z.unit==='attempt'||z.unit==='catch'?(t.variant==='project'?'partial':'complete'):'',moves:t.variant==='power'?10:t.variant==='project'?2:0,grade:t.suggestedGrade||'',problem:x.id+'-'+t.variant+'-'+j,novel:'new',style:'vertical'}]:[]);
  t.at=t.steps.length;t.status='done';t.setup=t.variant==='finger'?'20mm rounded edge, open hand, both feet on marked step':'consistent setup';
  t.summary=C.summarize(t,'good',t.variant==='finger'?fingerEffort:t.variant==='finger-light'?2:t.kind==='strength'?3:t.variant==='aero'?2:t.variant==='power'?6:null,t.setup);
 }
 x.ended=true;x.finishedAt=d.toISOString();x.recovery=recovery;x.challenge=challenge;
 s.sessions.push(x);return x;
}
const finger=p=>p.tasks.find(t=>t.variant==='finger');
const cond=p=>p.tasks.find(t=>t.variant==='finger-light');
const attempts=p=>p.tasks.filter(t=>['limit','project'].includes(t.variant)).reduce((q,t)=>q+t.n,0);
let s=athlete(),base=C.createPlan(s,{now,intent:'limit',minutes:120});
assert(finger(base));assert(base.tasks.some(t=>t.variant==='project'));assert(base.projectFirst);assert(base.tasks.findIndex(t=>t.variant==='project')<base.tasks.findIndex(t=>t.variant==='finger'));assert(base.tasks.some(t=>t.variant==='volume'));
assert.equal(attempts(base)+base.hardClimbBudgetOffset,C.hardAttemptBudget(s,s.gyms[0],now));
assert.equal(base.hardClimbBudgetOffset,2);
assert(finger(base).steps.filter(z=>z.kind==='work').every(z=>z.sec===7));assert(finger(base).steps.filter(z=>z.kind==='rest').every(z=>z.sec===180));assert(!cond(base));assert(C.allocation(base.tasks).finger>0);
assert.equal(JSON.stringify(s),JSON.stringify(athlete()),'planning must not mutate history or settings');
for(const readiness of ['unknown','tired','pain'])assert(!finger(C.createPlan(s,{now,intent:'limit',readiness})));
for(const intent of ['assess','power','dynamic','aero','recovery'])assert(!finger(C.createPlan(s,{now,intent})));
let noBoard=athlete();noBoard.gyms[0].equipment=noBoard.gyms[0].equipment.filter(k=>k!=='hangboard');assert(!finger(C.createPlan(noBoard,{now,intent:'limit'})));
let notEligible=athlete();notEligible.profile.fingerEligible=false;assert(!finger(C.createPlan(notEligible,{now,intent:'limit'})));
let novice=athlete();novice.profile.experience='new';assert(!finger(C.createPlan(novice,{now,intent:'limit'})));
let skipped=athlete();complete(skipped,C.createPlan(skipped,{now,intent:'limit'}),now,{skipFinger:true});assert.equal(C.trainingCoverage(skipped,daysAfter(now,1)).fingerStrength,0);
let x=complete(s,base,now);
assert.equal(C.trainingCoverage(s,daysAfter(now,1)).fingerStrength,1);
assert.equal(C.trainingCoverage(s,daysAfter(now,1)).hard,1);
assert.equal(C.trainingCoverage(s,daysAfter(now,1)).project,1);
assert(!finger(C.createPlan(s,{now:daysAfter(now,1),intent:'limit'})));
assert(!cond(C.createPlan(s,{now:daysAfter(now,1),intent:'mixed'})));
assert(!finger(C.createPlan(s,{now:daysAfter(now,4),intent:'limit'})),'do not repeat before the starting weekly target ages out');
const before=C.hardAttemptBudget(s,s.gyms[0],daysAfter(now,7));assert(before>=5,'successful shared sessions must not collapse the climbing budget');
let next=C.createPlan(s,{now:daysAfter(now,7),intent:'limit'});assert(finger(next));complete(s,next,daysAfter(now,7),{fingerEffort:9});
let reduced=C.createPlan(s,{now:daysAfter(now,14),intent:'limit'});assert(finger(reduced));assert.equal(finger(reduced).n,2);
let home=athlete();home.gyms[0].equipment=['hangboard','floor'];let homePlan=C.createPlan(home,{now,intent:'home',minutes:75});
assert(cond(homePlan));assert(!finger(homePlan));assert(!cond(C.createPlan(home,{now,intent:'home',minutes:75,readiness:'tired'})));
home.profile.fingerConditioning=false;assert(!cond(C.createPlan(home,{now,intent:'home',minutes:75})));
let minSetup=athlete();delete minSetup.profile.fingerConditioning;assert.equal(C.normalize(minSetup).profile.fingerConditioning,false);
for(const minutes of [20,30,45,60,75,90,120,180])for(const intent of ['limit','mixed','aero','power','dynamic','recovery','assess']){let p=C.createPlan(athlete(),{now,intent,minutes}),a=C.allocation(p.tasks);assert(p.estimated<=minutes);assert(a.supplementary<=a.climbing*.5);assert(a.supplementary<=minutes*60*.25);assert(p.tasks.some(t=>t.kind==='climb'&&!['finger','finger-light'].includes(t.variant)));}
// Twelve-week realistic schedule using only recorded successful simulations, never phantom forecasts.
for(const schedule of [[1,2,4,6],[1,3,5],[2,5]]){
 let u=athlete();u.days=schedule;let weeks=[];
 for(let i=0;i<84;i++){
  const d=daysAfter(now,i),date=C.localDate(d),row=C.dayPlan(u,date,d);if(!row.planned)continue;
  let p=C.createPlan(u,{now:d,minutes:row.minutes,intent:row.intent,readiness:row.light?'tired':'normal'});
  let combined=finger(p)&&p.intent==='limit';if(combined)assert(p.tasks.some(t=>t.variant==='project')&&p.tasks.findIndex(t=>t.variant==='project')<p.tasks.findIndex(t=>t.variant==='finger'));
  assert(p.estimated<=p.minutes);assert(!p.tasks.some(t=>t.hard)||!C.hardRecent(u,d));
  let log=complete(u,p,d),week=Math.floor(i/7);(weeks[week]??=[]).push({intent:p.intent,finger:!!finger(p),condition:!!cond(p),project:p.tasks.some(t=>t.variant==='project'),hard:p.tasks.some(t=>t.hard),strength:p.tasks.filter(t=>t.kind==='strength').map(t=>t.caps[0])});
 }
 console.log('schedule',schedule,'finger',weeks.map(w=>w.filter(x=>x.finger).length).join(','),'project',weeks.map(w=>w.filter(x=>x.project).length).join(','),'hard',weeks.map(w=>w.filter(x=>x.hard).length).join(','),'strength',weeks.flat().flatMap(x=>x.strength).reduce((a,k)=>(a[k]=(a[k]||0)+1,a),{}));
 assert(weeks.flat().some(x=>x.project));
 assert(weeks.flat().some(x=>x.strength.includes('knee')));
 if(schedule.length>=2)assert(weeks.flat().filter(x=>x.finger).length>=4,'dedicated finger work should recur rather than vanish');
 assert(weeks.every(w=>w.filter(x=>x.hard).length<=2),'hard days must remain protected');
 assert(weeks[6].every(x=>!x.hard),'reduced-load week must remain light');
 assert(u.gyms[0].working==='Red'&&u.gyms[0].project==='Brown');
 assert(C.validState(C.normalize(JSON.parse(JSON.stringify(u)))));
}
console.log('Adaptive coverage tests passed.');

// A second dedicated block becomes eligible only after four recovered doses with
// sufficient spacing, and remains coupled to actual project practice.
let mature=athlete();mature.profile.fingerConditioning=false;
for(const offset of [0,7,14,21]){
 const d=daysAfter(now,offset),p=C.createPlan(mature,{now:d,intent:'limit'});assert(finger(p));
 complete(mature,p,d,{fingerEffort:5});
}
let firstDay=daysAfter(now,28),first=C.createPlan(mature,{now:firstDay,intent:'limit'});
assert.equal(first.coverage.fingerTarget,2);
assert(finger(first).steps[0].text.includes('Two comparable'));
complete(mature,first,firstDay,{fingerEffort:5});
let secondDay=daysAfter(firstDay,3),second=C.createPlan(mature,{now:secondDay,intent:'limit'});
assert(finger(second));assert(second.tasks.some(t=>t.variant==='project'));
complete(mature,second,secondDay,{fingerEffort:6});
assert(!finger(C.createPlan(mature,{now:daysAfter(firstDay,5),intent:'limit'})));
let homeCond=athlete();homeCond.gyms[0].equipment=['hangboard','floor'];
let hc=complete(homeCond,C.createPlan(homeCond,{now,intent:'home',minutes:75}),now);
assert(!cond(C.createPlan(homeCond,{now:daysAfter(now,.5),intent:'home',minutes:75})));
hc.recovery='unknown';assert(!cond(C.createPlan(homeCond,{now:daysAfter(now,2),intent:'home',minutes:75})));
let oneDay=athlete();oneDay.days=[1];let op=C.createPlan(oneDay,{now,intent:'limit',minutes:120});assert(finger(op));assert(op.tasks.some(t=>t.variant==='project'));assert(op.projectFirst&&op.tasks.some(t=>t.variant==='volume'));
console.log('Recovery and second-dose eligibility tests passed.');
