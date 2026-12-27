'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),C=require('../engine.js');
const src=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
process.env.TZ='Asia/Seoul';
const now=new Date('2026-12-28T10:00:00+09:00'),S=C.blank(),g=S.gyms[0];
Object.assign(g,{comfort:'Pink',working:'Red',project:'Brown',bridge:true,equipment:['wall','floor','bar','box','overhang','hangboard']});
Object.assign(S.profile,{experience:'intermediate',fingerEligible:true,fingerConditioning:true});
S.schedule={start:'2026-12-28',overrides:{}};
const original=JSON.stringify(S),p=C.createPlan(S,{now,intent:'limit',minutes:120});
const finger=p.tasks.find(t=>t.variant==='finger'),prep=p.tasks.find(t=>t.variant==='finger-prep');
assert(prep&&finger);assert.equal(p.tasks.indexOf(prep)+1,p.tasks.indexOf(finger));
assert.deepEqual(prep.steps.map(z=>z.sec),[5,45,5]);assert(!C.fingerPrepComplete(prep));
const restored=C.sessionFrom(p,now);
assert(C.validState({...S,sessions:[restored]}));
assert.deepEqual(C.normalize(JSON.parse(JSON.stringify({...S,sessions:[restored]}))).sessions[0].tasks,restored.tasks);
assert.equal(JSON.stringify(S),original);
let b=C.trainingBalance(S,g,now);assert.equal(b.rows.find(r=>r.key==='fingerStrength').guide,'1 day');assert.equal(b.rows.find(r=>r.key==='project').count,0);
const home=C.normalGym({id:'home',name:'Home',equipment:['floor','hangboard'],grades:[]});assert.equal(C.trainingBalance(S,home,now).rows.find(r=>r.key==='fingerStrength').guide,'Not prescribed here');
const noEquipment={...g,equipment:['wall','floor']};assert.equal(C.trainingBalance(S,noEquipment,now).rows.find(r=>r.key==='fingerStrength').guide,'Not prescribed here');
assert(b.rows.find(r=>r.key==='dynamic').window===14);
assert(C.fingerHoldConcern(finger,7,8));assert(C.fingerHoldConcern(finger,6,6));assert(!C.fingerHoldConcern(finger,7,7));
class Node {
 constructor(tag){this.tagName=tag;this.children=[];this.style={};this.attributes={};this.value='';this._text='';this.classList={add(){},toggle(){}};}
 append(...x){this.children.push(...x);}
 prepend(...x){this.children.unshift(...x);}
 replaceChildren(...x){this.children=x;this._text='';}
 setAttribute(k,v){this.attributes[k]=String(v);}
 set textContent(v){this._text=String(v);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>typeof c==='string'?c:c.textContent).join(' ');}
}
const output=new Node('root');
let saves=0,renders=0,concluded=null,selected=null;
const context=vm.createContext({C,S,root:output,document:{createElement:tag=>new Node(tag),getElementById:()=>output},window:{ClimbEngine:C},Date,console,save:()=>saves++,render:()=>renders++,show:()=>{},confirm:()=>true,
 timer:(c,sec)=>new Node('timer'),left:c=>Math.ceil(c.duration-c.acc),elapsed:c=>c.acc||0,
 conclude:(s,t,skip=false)=>{t.status=skip?'skipped':'done';concluded={s,t,skip};},selectTask:(s,i)=>{selected=i;},restartUI:()=>{},reviewUI:()=>{},endSession:()=>{},status:t=>t.status,activeDateLabel:()=>'',sessionChallenge:()=>({l:new Node('label'),i:{value:''}}),current:s=>s.tasks[s.selected]});
const extract=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+a.length));
const run=s=>vm.runInContext(s,context);
run(extract('const E=','let S='));
run(extract('function timerText(','function elapsed('));
run(extract('function recoveryReminder(','function train()'));
run(extract('function stepDose(','function previewUI('));
run(extract('function instructionList(','function stepDose('));
run(extract('function guideUI(','function assessmentWorkUI('));
run(extract('function sessionUI(','function guideUI('));
run(extract('function measurementText(','function progress()'));
run(extract('function loggedStepText(','function reviewUI('));
context.p=p;context.prep=prep;context.finger=finger;context.now=now;
let balance=run('trainingBalancePanel(S.gyms[0],false,now)');
assert.match(balance.textContent,/Training balance/);assert.match(balance.textContent,/Brown project practice/);assert.match(balance.textContent,/Dedicated finger strength/);assert.match(balance.textContent,/counts|Counts describe exposure/);
let preview=run('taskPreview(finger,prep,false)');
assert.match(preview.textContent,/00:07/);assert.match(preview.textContent,/03:00/);assert.match(preview.textContent,/6–7\/10/);
assert.match(run('taskPreview(prep,p.tasks[0],false)').textContent,/00:45/);
const allNodes=(node)=>[node,...node.children.flatMap(c=>c instanceof Node?allNodes(c):[])];
const button=(node,name)=>allNodes(node).find(x=>x.tagName==='button'&&x.textContent===name);
const field=(node,prefix)=>allNodes(node).find(x=>x.tagName==='label'&&x._text.startsWith(prefix))?.children.find(x=>x.tagName==='select'||x.tagName==='input');
let session=C.sessionFrom(p,now),ft=session.tasks.find(t=>t.variant==='finger'),pt=session.tasks.find(t=>t.variant==='finger-prep');
session.tasks[0].status='done';session.selected=session.tasks.indexOf(ft);
context.session=session;context.ft=ft;context.pt=pt;
// Navigation must not let a user start the demanding hold before timed preparation.
run('sessionUI(session)');assert.match(output.textContent,/Complete the light finger preparation/);assert(button(output,'Go to finger preparation'));button(output,'Go to finger preparation').onclick();assert.equal(selected,session.tasks.indexOf(pt));output.replaceChildren();
output.replaceChildren();session.selected=session.tasks.indexOf(pt);run('sessionUI(session)');assert.match(output.textContent,/Finish or intentionally skip the earlier exercises/);assert(button(output,'Go to remaining exercise'));const project=session.tasks.find(t=>t.variant==='project');session.tasks.slice(0,session.selected).forEach(t=>t.status='done');output.replaceChildren();run('sessionUI(session)');assert(button(output,'Grip feels normal and pain-free'));button(output,'Grip feels normal and pain-free').onclick();assert(session.finisherGripReady);project.status='pending';
pt.status='done';pt.logs=pt.steps.map((z,i)=>({step:i,kind:z.kind,recorded:z.kind==='work',actual:z.kind==='work'?z.target:0}));assert(C.fingerPrepComplete(pt));
ft.clock={duration:7,acc:7,started:0};
run('guideUI(session,ft)');assert.match(output.textContent,/Effort during this hold/);assert.match(output.textContent,/00:07/);
field(output,'Actual seconds').value='7';field(output,'Effort during this hold').value='6';button(output,'Save set').onclick();assert.equal(ft.logs[0].effort,6);assert.equal(ft.at,1);assert.equal(ft.steps[ft.at].kind,'rest');assert.equal(ft.steps[ft.at].sec,180);assert(!concluded);
output.replaceChildren();ft.at=2;ft.clock={duration:7,acc:7,started:0};run('guideUI(session,ft)');field(output,'Actual seconds').value='7';field(output,'Effort during this hold').value='8';button(output,'Save set').onclick();
assert(concluded.skip);assert(session.fingerLoadConcern);assert.equal(ft.summary.outcome,'reduce');assert.equal(ft.summary.effort,8);
assert.match(run('loggedStepText(ft,ft.logs.at(-1))'),/effort 8\/10/);
output.replaceChildren();session.selected=session.tasks.findIndex(t=>t.variant==='project');run('sessionUI(session)');assert.match(output.textContent,/Finger loading exceeded/);assert(button(output,'Skip demanding exercise'));assert(!button(output,'Save attempt'));
const measured=run("measurementText({variant:'finger',metric:'sec',summary:{logged:3,n:3,actual:21,effort:6}})");
assert.match(measured,/3\/3 holds recorded.*21 sec total.*6\/10/);
let prior=C.sessionFrom(p,new Date(+now-86400000));prior.ended=true;prior.finishedAt=prior.date;prior.recovery='unknown';prior.tasks.find(t=>t.variant==='project').logs=[{kind:'work',recorded:true,actual:1}];S.sessions.push(prior);
let reminder=run('recoveryReminder(now)');assert(reminder);assert.match(reminder.textContent,/How did you recover/);button(reminder,'Recovered normally').onclick();assert.equal(prior.recovery,'normal');assert.equal(run('recoveryReminder(now)'),null);assert(saves>0&&renders>0);
console.log('Adaptive UI tests passed: recorded coverage, per-work/rest preview, timed preparation, effort recording and early stop, demanding-work guard, measured result display, recovery reminder, backup compatibility.');
// Exercise skip after an elapsed finger hold conservatively blocks subsequent hard work.
run(extract('function startedTask(','function endSession('));
run(extract('function nextPending(','function startedTask('));
const interrupted=C.sessionFrom(p,now),interruptedFinger=interrupted.tasks.find(t=>t.variant==='finger');
interrupted.selected=interrupted.tasks.indexOf(interruptedFinger);
interruptedFinger.clock={duration:7,acc:3,started:0};
context.interrupted=interrupted;context.interruptedFinger=interruptedFinger;
run('conclude(interrupted,interruptedFinger,true)');
assert(interrupted.fingerLoadConcern&&interruptedFinger.exposureUncertain);
