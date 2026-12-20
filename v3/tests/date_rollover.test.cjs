'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),C=require('../engine.js');
const src=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
process.env.TZ='Asia/Seoul';
const sat=new Date('2026-12-19T14:59:59Z'),sun=new Date('2026-12-19T15:00:01Z'),mon=new Date('2026-12-20T15:00:01Z');
assert.equal(C.localDate(sat),'2026-12-19');assert.equal(C.localDate(sun),'2026-12-20');assert.equal(C.localDate(mon),'2026-12-21');
let S=C.blank();S.schedule.start='2026-12-14';S.days=[0,1,6];
assert.equal(C.dayPlan(S,undefined,sun).date,'2026-12-20');
assert.equal(C.calendarRows(S,{now:sun})[0].date,'2026-12-14');
assert.equal(C.calendarRows(S,{now:mon})[0].date,'2026-12-21');
assert.equal(C.calendarRows(S,{now:mon}).at(-1).date,'2026-12-27');
// A Sunday log in KST must not be placed on Saturday because its stored timestamp is UTC.
let log={id:'test',date:sun.toISOString(),finishedAt:sun.toISOString(),ended:true,intent:'external',mode:'external',tasks:[],recovery:'normal'};
S.sessions.push(log);assert.equal(C.dayPlan(S,'2026-12-20',sun).actual[0].id,'test');assert.equal(C.dayPlan(S,'2026-12-19',sun).actual.length,0);
assert.equal(C.cycleInfo(S,undefined,mon).week,2);assert.equal(C.reviewPeriod(S,undefined,mon).start,'2026-12-14');
const yearEnd=new Date('2026-12-31T15:00:00Z');assert.equal(C.dayPlan(S,undefined,yearEnd).date,'2027-01-01');
assert.equal(C.localDate(C.addDays('2026-12-31',1)),'2027-01-01');
// Multi-zone and DST date arithmetic uses civil days, not UTC slices or fixed 24h offsets.
process.env.TZ='America/New_York';
const spring=new Date('2027-03-14T05:00:01Z');
assert.equal(C.dayPlan(S,undefined,spring).date,'2027-03-14');
assert.equal(C.localDate(C.addDays('2027-03-14',1)),'2027-03-15');
assert.equal(C.daysBetween('2027-03-13','2027-03-15'),2);
const fall=new Date('2027-11-07T04:00:01Z');
assert.equal(C.localDate(fall),'2027-11-07');assert.equal(C.localDate(C.addDays('2027-11-07',1)),'2027-11-08');
process.env.TZ='Asia/Seoul';
// Run the actual browser rollover functions with a simulated wall clock, UI, and active session.
let stamp=+sat,redraws=0,ticks=0,active=null,zone='Asia/Seoul';
class FakeDate extends Date{constructor(...args){super(...(args.length?args:[stamp]));}}
const header={textContent:''},oldSessionLabel={textContent:'',hidden:true};
const ctx=vm.createContext({Date:FakeDate,Intl:{DateTimeFormat:()=>({resolvedOptions:()=>({timeZone:zone})})},C:{...C,localDate:(d=new Date(stamp))=>C.localDate(d),active:()=>active},S:{},$:id=>id==='deviceToday'?header:id==='activeSessionDate'?oldSessionLabel:null,tab:'plan',planDate:'2026-12-19',observedDay:'2026-12-19',observedZone:zone,planEditing:false,planExpanded:true,planEditValues:null,trainScreen:'home',draft:null,draftDay:'',dayNotice:'',render:()=>{redraws++;},tick:()=>{ticks++;}});
vm.runInContext(src.slice(src.indexOf('function deviceZone()'),src.indexOf('function show(v)')),ctx);
vm.runInContext(src.slice(src.indexOf('function resumeApp()'),src.indexOf('setInterval(tick,250)')),ctx);
const run=expr=>vm.runInContext(expr,ctx);
run('refreshCalendar()');assert.match(header.textContent,/Saturday|Dec.*19|19.*Dec/);assert.equal(redraws,0);
stamp=+sun;run('resumeApp()');assert.equal(ctx.planDate,'2026-12-20');assert.match(header.textContent,/Sunday|Dec.*20|20.*Dec/);assert.equal(redraws,1);assert.equal(ticks,1);
run('resumeApp()');assert.equal(redraws,1,'no repeated rerender within same date');
ctx.planDate='2026-12-25';ctx.planEditing=true;ctx.planEditValues={date:'2026-12-25',minutes:'90'};ctx.planExpanded=true;stamp=+mon;
run('refreshCalendar()');assert.equal(ctx.planDate,'2026-12-25','intentional future date preserved');assert.equal(ctx.planEditValues.minutes,'90');assert.equal(redraws,2);
ctx.tab='train';ctx.trainScreen='draft';ctx.draft={id:'unstarted'};ctx.draftDay='2026-12-21';stamp=+new Date('2026-12-21T15:00:01Z');run('refreshCalendar()');assert.equal(ctx.draft,null);assert.match(ctx.dayNotice,/Review today/);assert.equal(redraws,3);
active={date:'2026-12-21T07:00:00Z',clock:{started:123,acc:10}};ctx.trainScreen='session';const same=JSON.stringify(active);stamp=+new Date('2026-12-22T15:00:01Z');run('refreshCalendar()');assert.equal(redraws,3,'active workout UI must not reset');assert.equal(JSON.stringify(active),same);assert.match(oldSessionLabel.textContent,/Unfinished session/);assert.equal(oldSessionLabel.hidden,false);
active=null;ctx.trainScreen='external';stamp=+new Date('2026-12-23T15:00:01Z');run('refreshCalendar()');assert.equal(redraws,3,'external log form is preserved');
ctx.trainScreen='home';zone='Pacific/Auckland';run('refreshCalendar()');assert.equal(redraws,4,'zone change refreshes day-sensitive view even if date unchanged');
assert(src.includes("window.addEventListener('pageshow',resumeApp)"));assert(src.includes("window.addEventListener('focus',resumeApp)"));assert(src.includes("document.addEventListener('visibilitychange',resumeApp)"));
assert(src.includes("draftDay!==C.localDate(now)||draft!==plan"),'start-session guard');assert(!src.includes('trainPrefill'),'no cached previous-day recommendation');
console.log('Date rollover tests passed: KST midnight, Sunday/Monday week boundary, year end, UTC timestamp grouping, DST, foreground return, timezone change, future selection, unsaved plan edit, expired draft and active workout preservation.');
