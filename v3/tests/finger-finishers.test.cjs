'use strict';
const assert=require('node:assert/strict'),C=require('../engine');
const now=new Date('2026-12-28T12:00:00+09:00');
function athlete(bridge=true){
 const s=C.blank();s.schedule={start:C.localDate(now),overrides:{}};
 Object.assign(s.gyms[0],{comfort:'Red',working:'Red',project:'Brown',bridge,equipment:['wall','floor','bar','box','overhang','hangboard']});
 Object.assign(s.profile,{experience:'intermediate',fingerEligible:true,fingerConditioning:true});
 return s;
}
const load=t=>['finger-prep','finger','finger-light'].includes(t.variant);
function check(p){
 assert(p.estimated<=p.minutes);
 assert.equal(p.tasks.at(-1).variant,'finger-cooldown');
 assert.deepEqual(p.tasks.at(-1).caps,[]);
 assert.deepEqual(p.tasks.at(-1).steps.map(z=>z.sec),[30,30,30]);
 assert(p.tasks.at(-1).steps.every(z=>z.kind==='work'));
 const first=p.tasks.findIndex(load);
 if(first>=0)assert(p.tasks.slice(first,-1).every(load),'all finger loading is a contiguous end section');
}
for(const bridge of [true,false])for(const intent of ['limit','mixed','aero','power','dynamic','recovery','assess'])for(const minutes of [20,30,45,60,75,90,120,180])for(const readiness of ['normal','tired','unknown']){
 const p=C.createPlan(athlete(bridge),{intent,minutes,readiness,now});check(p);
 assert(p.tasks.some(t=>t.kind==='climb'&&!load(t)));
 if(readiness!=='normal')assert(!p.tasks.some(load));
}
const s=athlete();
const project=C.createPlan(s,{now,intent:'limit'});assert(project.tasks.some(t=>t.variant==='finger'));check(project);
const mixed=C.createPlan(s,{now,intent:'mixed'});assert(mixed.tasks.some(t=>t.variant==='finger-light'));check(mixed);
s.profile.fingerConditioning=false;assert(!C.createPlan(s,{now,intent:'mixed'}).tasks.some(load));
s.profile.fingerConditioning=true;s.gyms[0].equipment=s.gyms[0].equipment.filter(x=>x!=='hangboard');const noBoard=C.createPlan(s,{now,intent:'limit'});assert(!noBoard.tasks.some(load));check(noBoard);
s.gyms[0].equipment=['floor','hangboard'];const home=C.createPlan(s,{now,intent:'home'});assert(home.tasks.some(t=>t.variant==='finger-light'));check(home);
assert.equal(C.createPlan(s,{now,readiness:'pain'}).tasks.length,0);
const logged=C.sessionFrom(mixed,now);logged.ended=true;logged.finishedAt=logged.date;const cool=logged.tasks.at(-1);cool.status='done';cool.logs=cool.steps.map((z,i)=>({step:i,kind:'work',recorded:true,actual:z.target}));s.sessions=[logged];assert.equal(C.trainingCoverage(s,now).fingerStrength,0);assert.equal(C.trainingCoverage(s,now).fingerConditioning,0);
console.log('Finger finisher tests passed: all ordinary intents, duration budgets, recovery gating, gym equipment, opt-in, no false strength credit.');
