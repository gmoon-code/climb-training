'use strict';
const assert=require('node:assert/strict'),C=require('../engine.js');
const day=n=>new Date(Date.parse('2026-12-28T10:00:00+09:00')+n*86400000);
function athlete(){
 const s=C.blank();s.schedule={start:'2026-12-28',overrides:{}};
 Object.assign(s.profile,{experience:'intermediate',fingerEligible:true,fingerConditioning:true});
 Object.assign(s.gyms[0],{comfort:'Pink',working:'Red',project:'Brown',bridge:true,equipment:['wall','floor','bar','box','overhang','hangboard']});
 s.gyms.push(C.normalGym({id:'other',name:'Other gym',scale:'V',grades:['V2','V4','V6'],comfort:'V2',working:'V4',project:'V6',bridge:true,equipment:['wall','floor','overhang']}),C.normalGym({id:'home',name:'Home',equipment:['floor','hangboard']}));
 return s;
}
function log(s,p,d,recovery='normal'){
 const x=C.sessionFrom(p,d);
 for(const t of x.tasks){
  t.logs=t.steps.flatMap((z,i)=>z.kind==='work'?[{kind:'work',step:i,recorded:true,actual:z.target??z.sec,outcome:z.unit==='attempt'||z.unit==='catch'?(t.variant==='project'?'partial':'complete'):'',grade:t.suggestedGrade||'',moves:t.variant==='project'?2:0,novel:'new',problem:x.id+'-'+t.variant+'-'+i,style:'vertical'}]:[]);
  t.at=t.steps.length;t.status='done';t.setup='Same exercise setup';t.summary=C.summarize(t,'good',t.variant==='finger'?6:t.variant==='finger-light'?2:t.kind==='strength'?3:2,t.setup);
 }
 x.finishedAt=d.toISOString();x.ended=true;x.recovery=recovery;s.sessions.push(x);return x;
}
const project=(s,g,d)=>C.trainingBalance(s,g,d).rows.find(r=>r.key==='project').count;
const hasHard=p=>p.tasks.some(t=>t.hard);
let s=athlete(),a=s.gyms[0],b=s.gyms[1];
const x=log(s,C.createPlan(s,{gymId:a.id,now:day(3),intent:'limit'}),day(3));
assert.equal(project(s,a,day(4)),1);assert.equal(project(s,b,day(4)),0);
log(s,C.createPlan(s,{gymId:b.id,now:day(6),intent:'limit'}),day(6));
assert.equal(project(s,a,day(7)),1);assert.equal(project(s,b,day(7)),1);
assert.equal(C.trainingCoverage(s,day(8)).hard,2);
assert(!C.hardRecent(s,day(8)),'exactly 48 hours allows review but not a third hard day');
for(const intent of ['limit','power','dynamic','assess','mixed'])for(const gymId of [a.id,b.id,'home']){
 const p=C.createPlan(s,{now:day(8),intent,gymId});assert(!hasHard(p),intent+' '+gymId);
}
assert(C.setDay(s,C.localDate(day(8)),{intent:'limit',minutes:120,gymId:b.id},day(8)));
assert.equal(C.dayPlan(s,C.localDate(day(8)),day(8)).intent,'mixed');
const fx=C.makeAssessment(a,{kind:'fixed',name:'3 fixed problems',setup:'Same wall and holds',grade:'Red',style:'vertical',problems:['a','b','c']});
s.assessmentProfiles=[fx];assert.match(C.createAssessment(s,fx.id,{readiness:'normal',now:day(8)}).error,/Two demanding days/);
assert(hasHard(C.createPlan(s,{now:day(10),intent:'limit'})),'older exposure ages out at seven days');
const oldProject=x.tasks.find(t=>t.variant==='project');for(const l of oldProject.logs)l.grade='Red';
assert.equal(project(s,a,day(8)),0,'a different recorded grade cannot count toward Brown practice');
assert.equal(C.trainingCoverage(s,day(8)).hard,2,'still counts actual demanding load');
let d=athlete();assert(!hasHard(C.createPlan(d,{now:day(42),intent:'limit'})),'manual hard focus cannot bypass deload');
assert(C.createPlan(d,{now:day(42),intent:'limit'}).minutes<d.minutes);
d.assessmentProfiles=[C.makeAssessment(d.gyms[0],{kind:'fixed',name:'Test',setup:'Same wall',grade:'Red',style:'vertical',problems:['a','b','c']})];
assert.match(C.createAssessment(d,d.assessmentProfiles[0].id,{readiness:'normal',now:day(42)}).error,/reduced-load/);
// Irregular 12-week attendance across gyms, home, short time caps and interruptions.
let u=athlete(),hardDays=0,projectDays=0,fingerDays=0,legs=0,missed=0;
for(let i=0;i<84;i++){
 const now=day(i),date=C.localDate(now);
 const row=C.dayPlan(u,date,now);if(!row.planned)continue;
 if(i%13===0){missed++;continue;}
 const gymId=i%19===0?'home':i%9===0?'other':u.gymId,minutes=[45,75,90,120][i%4],readiness=i%17===0?'tired':i%29===0?'pain':'normal';
 const before=JSON.stringify(u),p=C.createPlan(u,{now,gymId,minutes,readiness,intent:i%11===0?'limit':row.intent});
 assert.equal(JSON.stringify(u),before);assert(p.estimated<=minutes);
 if(hasHard(p)){assert(C.trainingCoverage(u,now).hard<2);assert(!C.hardRecent(u,now));hardDays++;}
 if(i>=42&&i<49)assert(!hasHard(p));
 if(gymId!=='home'&&readiness!=='pain')assert(p.tasks.some(t=>t.kind==='climb'&&!['finger','finger-light'].includes(t.variant)));
 if(gymId!=='home'&&gymId!==u.gymId)assert(!p.tasks.some(t=>t.variant==='finger'));
 if(p.tasks.some(t=>t.variant==='project'))projectDays++;
 if(p.tasks.some(t=>t.variant==='finger'))fingerDays++;
 if(p.tasks.some(t=>t.caps.includes('knee')||t.caps.includes('hip')||t.caps.includes('calf')))legs++;
 log(u,p,now,i%23===0?'poor':'normal');
}
assert(hardDays>0&&projectDays>0&&fingerDays>0&&legs>0&&missed>0);
assert(C.validState(C.normalize(JSON.parse(JSON.stringify(u)))));
console.log('Release validation passed: gym-specific project counts, cross-week shared hard limit, manual assessment guard, deload and irregular schedule.',{hardDays,projectDays,fingerDays,legs,missed});
