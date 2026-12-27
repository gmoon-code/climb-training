/* Climb Training V3 preview: deterministic, local-only programming.
 * Numerical rules are conservative coaching defaults, not validated thresholds.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ClimbEngine=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const VERSION=3, KEY='climb-training-v3', DAY=86400000;
const DAY_NAMES=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const CAP={climb:'Climbing skill',finger:'Finger loading',pull:'Vertical pulling',row:'Horizontal pulling',push:'Pushing',knee:'Knee-dominant legs',hip:'Hip extension',calf:'Lower legs',core:'Core',shoulder:'Shoulder control',dynamic:'Dynamic movement',aero:'Aerobic climbing',power:'Power endurance',mobility:'Mobility'};
const EQUIP={wall:'Bouldering walls',slab:'Slab',overhang:'Overhang',rope:'Roped climbing',board:'Training board',hangboard:'Hangboard with stable foot support',bar:'Pull-up bar with safe access',box:'Stable box / step',bands:'Resistance bands',dumbbells:'Dumbbells',bench:'Bench',rings:'Rings',cable:'Cable machine',floor:'Clear floor / exercise mat'};
const INTENTS={limit:'Hard bouldering & projecting',aero:'Climbing endurance',dynamic:'Dynamic climbing technique',power:'Climbing power endurance',mixed:'Varied bouldering & technique',recovery:'Easy technique & recovery',home:'General strength',calibrate:'Familiarisation & technique',assess:'Climbing performance check'};
const id=()=>Math.random().toString(36).slice(2)+Date.now().toString(36);
const finite=(v,lo,hi,fallback)=>Number.isFinite(+v)&&v!==''&&v!==null?Math.min(hi,Math.max(lo,+v)):fallback;
const safe=(x,max=120)=>String(x??'').trim().slice(0,max);
const clone=x=>JSON.parse(JSON.stringify(x));
function defaultGym(){return {id:'home-gym',name:'My gym',scale:'custom',grades:['Pink','Red','Brown'],comfort:'',working:'',project:'',target:'',bridge:false,equipment:['wall','floor'],notes:''};}
function blank(){return {version:VERSION,profile:{name:'',experience:'unknown',priority:'balanced',fingerEligible:false,fingerConditioning:false,baseline:{pull:null,push:null,pistol:null,legRaise:null}},gyms:[defaultGym()],gymId:'home-gym',days:[1,2,4,6],minutes:120,sessions:[],benchmarks:[],assessmentProfiles:[],active:null,legacy:null,schedule:{start:localDate(),overrides:{}}};}
function normalGym(g){const grades=Array.isArray(g?.grades)?[...new Set(g.grades.map(x=>safe(x,32)).filter(Boolean))].slice(0,50):[];const eq=Array.isArray(g?.equipment)?g.equipment.filter(k=>Object.hasOwn(EQUIP,k)):[];return {id:safe(g?.id)||id(),name:safe(g?.name)||'My gym',scale:safe(g?.scale)||'custom',grades,comfort:grades.includes(g?.comfort)?g.comfort:'',working:grades.includes(g?.working)?g.working:'',project:grades.includes(g?.project)?g.project:'',target:grades.includes(g?.target)?g.target:'',bridge:g?.bridge===true&&grades.includes(g?.working)&&grades.includes(g?.project)&&grades.indexOf(g.project)>grades.indexOf(g.working),equipment:[...new Set(eq)],notes:safe(g?.notes,500)};}
function validState(s){return !!(s&&s.version===3&&s.profile&&Array.isArray(s.days)&&Array.isArray(s.gyms)&&s.gyms.length&&Array.isArray(s.sessions)&&Array.isArray(s.benchmarks)&&s.sessions.every(x=>x&&typeof x.id==='string'&&typeof x.date==='string'&&x.gym&&typeof x.gym.id==='string'&&typeof x.gym.name==='string'&&Array.isArray(x.gym.grades)&&Array.isArray(x.tasks)&&(!x.tasks.length||Number.isInteger(x.selected)&&x.selected>=0&&x.selected<x.tasks.length)&&x.tasks.every(t=>t&&typeof t.id==='string'&&Array.isArray(t.steps)&&t.steps.every(z=>z&&['work','rest'].includes(z.kind)&&Number.isFinite(z.sec)&&z.sec>=0&&z.sec<=3600)&&Number.isInteger(t.at)&&t.at>=0&&t.at<=t.steps.length&&Array.isArray(t.logs)&&Array.isArray(t.archive)&&Array.isArray(t.caps)&&['pending','done','skipped'].includes(t.status)&&['timed','climb','strength'].includes(t.kind)&&t.archive.every(a=>a&&Array.isArray(a.logs)))));}
function normalize(s){if(!validState(s))throw Error('Not a valid V3 backup');const b=blank();s.profile={...b.profile,...s.profile,baseline:{...b.profile.baseline,...s.profile.baseline}};s.gyms=s.gyms.map(normalGym);if(!s.gyms.some(g=>g.id===s.gymId))s.gymId=s.gyms[0].id;s.days=[...new Set(s.days.filter(n=>Number.isInteger(n)&&n>=0&&n<=6))];if(!s.days.length)s.days=b.days;s.minutes=Math.round(finite(s.minutes,20,180,120));if(!s.sessions.some(x=>x.id===s.active&&!x.ended))s.active=null;s.schedule=normalSchedule(s.schedule,s);s.assessmentProfiles=(Array.isArray(s.assessmentProfiles)?s.assessmentProfiles:[]).map(normalAssessment).filter(Boolean);return s;}
const gymOf=(s,gid)=>s.gyms.find(g=>g.id===gid)||s.gyms.find(g=>g.id===s.gymId)||s.gyms[0];
const active=s=>s.sessions.find(x=>x.id===s.active&&!x.ended);
// Opt-in self-reported starting plan. Never infer ability from a grade label for other users.
function reportedRedBrown(s,gymId=s.gymId){
 const g=s.gyms.find(g=>g.id===gymId);if(!g||!g.equipment.includes('wall')||active(s))return false;
 const red=g.grades.find(z=>z.toLowerCase()==='red'),brown=g.grades.find(z=>z.toLowerCase()==='brown');
 if(!red||!brown||g.grades.indexOf(red)>=g.grades.indexOf(brown))return false;
 g.comfort=red;g.working=red;g.project=brown;g.bridge=true;if(g.target&&g.grades.indexOf(g.target)<g.grades.indexOf(red))g.target='';
 if(s.profile.experience==='unknown'||s.profile.experience==='new')s.profile.experience='intermediate';
 s.gymId=g.id;return true;
}
function localDate(d=new Date()){let y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),n=String(d.getDate()).padStart(2,'0');return y+'-'+m+'-'+n;}
function weekStart(d=new Date()){let x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x;}
function inWeek(xs,now=new Date()){let w=weekStart(now),e=new Date(w);e.setDate(e.getDate()+7);return xs.filter(x=>+new Date(x.date)>=+w&&+new Date(x.date)<+e);}
function actuals(t){return [...(t.archive||[]).flatMap(a=>a.logs||[]),...(t.logs||[])].filter(z=>z.kind==='work'&&z.recorded);}
function completedWork(t){return actuals(t).filter(z=>z.actual>0||z.outcome==='partial'||z.outcome==='miss'||z.outcome==='complete');}
function exposure(s,now=new Date(),days=7){let out={};for(const c in CAP)out[c]={sessions:0,sets:0};for(const x of s.sessions){const dt=+new Date(x.date);if(dt>+now||dt<+now-days*DAY)continue;let hit=new Set();for(const t of x.tasks){let logs=completedWork(t);if(!logs.length)continue;for(const c of t.caps||[]){if(!out[c])continue;hit.add(c);out[c].sets+=logs.length;}}for(const c of hit)out[c].sessions++;}return out;}
function hardRecent(s,now=new Date()){return s.sessions.some(x=>{let d=+new Date(x.finishedAt||x.date);return d<=+now&&+now-d<48*3600000&&(x.externalHard||x.tasks.some(t=>t.hard&&(completedWork(t).length||t.exposureUncertain)));});}
const step=(kind,title,text,sec=0,target=null,unit='')=>({kind,title,text,sec,target,unit});
const rest=(sec,text='Step off or put the equipment down. Relax, breathe. Continue only when ready. Add time if needed.')=>step('rest','Rest',text,sec);
function makeTask(spec,n,target,unit,secs,restSec){const steps=[];for(let j=0;j<n;j++){const title=(unit==='attempt'?'Attempt':unit==='catch'?'Attempt':unit==='sec'?'Interval':unit==='per side'?'Set':'Set')+' '+(j+1)+' of '+n;steps.push(step('work',title,spec.text,secs,target,unit));if(j<n-1&&restSec)steps.push(rest(restSec));}return {...spec,n,target,unit,steps,at:0,logs:[],archive:[],status:'pending',clock:null,summary:null,doneAt:null};}
const lib={
 pull:{title:'Assisted pull-ups',caps:['pull'],options:[{id:'assisted-bar',requires:['bar','box'],name:'Foot-assisted pull-ups',text:'Set a stable, non-slip step beneath the bar; reach it without jumping. Grip just wider than shoulders and keep a foot on the step throughout.\nBend elbows down toward your ribs and bring your chin toward the bar without craning your neck. Press through your foot just enough to assist.\nLower slowly to a comfortable straight-arm position; repeat without swinging. Use enough assistance to leave 2–3 clean reps in reserve.'},{id:'band-pulldown',requires:['bands'],name:'Band pulldown (secure attachment)',text:'Attach an intact band to a secure, manufacturer-approved overhead anchor. Sit or kneel so it stays gently taut with arms overhead.\nDraw elbows toward your ribs, keeping ribs over hips; pause briefly. Return upward slowly without allowing the band to snap back.\nChoose light resistance and stop with 2–3 clean reps left. Do not lean or force the shoulder range.'},{id:'cable-pulldown',requires:['cable'],name:'Cable pulldown',text:'Set the seat and thigh pad, select a manageable weight and grip the bar a little wider than shoulders.\nPull elbows downward until the bar is near the upper chest within comfortable range; keep the torso mostly upright.\nReturn slowly until arms are comfortably extended. Avoid pulling behind your neck, rocking, or shrugging; leave 2–3 clean reps.'}]},
 row:{title:'Rows',caps:['row'],options:[{id:'db-row',requires:['dumbbells'],name:'Supported dumbbell row',text:'Place one hand on a stable support, stagger your feet and hinge forward with a flat back. Hold the dumbbell in the other hand, arm extended comfortably.\nPull the elbow toward your hip while keeping the chest and pelvis still. Lower slowly until the arm straightens.\nComplete the prescribed reps on the first side, then repeat on the other side before resting. Avoid twisting or jerking; leave 2–3 reps.',unit:'per side'},{id:'band-row',requires:['bands'],name:'Resistance-band row',text:'Use an intact band with a secure manufacturer-approved anchor in front of you at about chest height. Stand with feet stable and arms reaching forward.\nDraw elbows backward close to your ribs; keep shoulders relaxed and torso still.\nReturn slowly without letting the band snap back. Use a lighter band if you cannot finish with 2–3 clean reps left.'},{id:'ring-row',requires:['rings'],name:'Ring row',text:'Check that the rings are securely installed. Hold them, plant both feet and lean back slightly with arms comfortably straight; keep your body in a straight line.\nPull your chest toward the rings by bending elbows back. Lower slowly, keeping hips and shoulders moving together.\nStand more upright or move feet for an easier angle if needed. No sagging, jerking or pulling to failure.'},{id:'cable-row',requires:['cable'],name:'Cable row',text:'Set a manageable weight, sit facing the pulley with feet firmly supported and knees slightly bent. Hold the handle with arms forward.\nKeep your torso steady and pull elbows toward your sides. Pause briefly near your ribs.\nReturn slowly without rounding or rocking the back. Leave 2–3 controlled reps in reserve.'}]},
 push:{title:'Push-ups',caps:['push'],options:[{id:'pushup',requires:['floor'],name:'Push-ups',text:'Place hands slightly wider than shoulders on the floor or a stable elevated surface. Step feet back, or use knees on the floor, and keep a straight line from head to hips.\nBend elbows diagonally backward and lower your chest through a comfortable range. Press the surface away until arms straighten.\nKeep hips level without sagging, and stop with 2–3 clean reps left. Raise the hands on a secure surface if needed.'},{id:'db-press',requires:['dumbbells','bench'],name:'Dumbbell press',text:'Sit on a stable bench with a manageable dumbbell in each hand, then lie back with feet planted. Hold weights over the chest, wrists above elbows.\nLower slowly to a comfortable depth with elbows angled diagonally away from your torso. Press both weights up smoothly.\nDo not bounce, force depth or arch excessively. Finish with 2–3 clean reps in reserve and set the weights down safely.'}]},
 knee:{title:'Split squats',caps:['knee'],options:[{id:'db-split-squat',requires:['floor','dumbbells'],name:'Dumbbell split squats',text:'Stand in a staggered stance, feet about hip-width apart, holding manageable weights at your sides. Rear heel stays raised.\nBend both knees and lower your body vertically within comfortable range; keep the front knee tracking with the toes and front foot flat. Push through the front foot to stand.\nComplete the prescribed reps on one leg, then switch legs before resting. Do not bounce or lose balance; leave 2–3 clean reps.',unit:'per side'},{id:'split-squat',requires:['floor'],name:'Split squats',text:'Stand with one foot forward and the other behind, feet about hip-width apart. Hold a stable support if needed, rear heel lifted.\nSlowly bend both knees to lower straight down as far as comfortable; keep the front foot flat and knee in line with toes. Press through the front foot to stand.\nFinish the prescribed reps with that leg forward, then switch legs before resting. Do not bounce, force depth or train to failure.',unit:'per side'}]},
 hip:{title:'Hip extension',caps:['hip'],options:[{id:'db-hinge',requires:['dumbbells'],name:'Dumbbell hip hinge',text:'Stand with feet hip-width apart and weights in front of your thighs. Soften both knees and keep your spine neutral.\nSend hips backward as weights slide close to your legs. Stop when you feel a comfortable hamstring tension or before your back rounds.\nPress through feet and bring hips forward to stand upright. Do not lean backward at the top; leave 2–3 clean reps.'},{id:'bridge',requires:['floor'],name:'Glute bridges',text:'Lie on your back with feet flat, knees bent, arms resting at your sides. Place feet roughly hip-width apart.\nExhale, brace gently and press through heels to lift hips until shoulders, hips and knees roughly align. Pause briefly.\nLower slowly without arching the back or allowing knees to collapse inward. Leave 2–3 clean reps.'}]},
 calf:{title:'Calf raises',caps:['calf'],options:[{id:'calf',requires:['floor'],name:'Calf raises',text:'Stand with both feet hip-width apart on a flat floor, fingertips on a stable support.\nRise onto the balls of both feet with heels moving straight up. Pause briefly, then lower both heels slowly to the floor.\nKeep ankles aligned and avoid bouncing off the floor. Leave 2–3 controlled reps.'}]},
 core:{title:'Core control',caps:['core'],options:[{id:'deadbug',requires:['floor'],name:'Dead bug',text:'Lie on your back with arms pointing upward and knees and hips bent comfortably around 90 degrees. Exhale and gently brace so your lower back stays steady.\nSlowly reach one arm behind you while extending the opposite leg only as far as you can without arching. Return to the start and switch sides.\nAlternate until the prescribed number is completed on each side; one extension is one rep for that side. Shorten the reach if your back lifts.',unit:'per side'}]},
 shoulder:{title:'Shoulder control',caps:['shoulder'],options:[{id:'band-rotation',requires:['bands'],name:'Band external rotation',text:'Use a light intact band on a secure manufacturer-approved anchor at elbow height. Stand side-on, hold the band with your outer hand, and bend that elbow to about 90 degrees against your side.\nRotate the forearm outward while keeping elbow near your ribs and trunk still. Return slowly.\nComplete the prescribed reps on one side, turn around and repeat with the other arm. Avoid shrugging, twisting or painful range.',unit:'per side'},{id:'prone-y',requires:['floor'],name:'Prone Y raises',text:'Lie face down on a mat, forehead supported comfortably, arms reaching diagonally overhead in a Y, thumbs pointing up.\nGently lift both arms a small distance from the floor without lifting your chest; pause and lower slowly.\nKeep neck relaxed and avoid shrugging, arching the lower back or forcing range.'}]},
};
function variant(g,key){return lib[key]?.options.find(v=>v.requires.every(x=>g.equipment.includes(x)));}
function signatures(t){return [t.variant,t.context||'',t.setup||''].join('|');}
function comparable(s,task){return s.sessions.filter(x=>x.ended&&x.mode==='normal'&&x.recovery!=='poor').flatMap(x=>x.tasks.filter(t=>t.variant===task.variant&&t.context===task.context&&t.status==='done'&&t.summary&&!t.archive.length&&t.setup&&t.setup===task.setup).map(t=>({...t.summary,target:t.target,date:x.date,recovery:x.recovery}))).sort((a,b)=>a.date.localeCompare(b.date));}
function nextDose(s,spec,base,max){let p=comparable(s,spec),last=p.at(-1),prev=p.at(-2);if(!last)return base;const latest=s.sessions.filter(x=>x.ended&&x.tasks.some(t=>t.variant===spec.variant&&t.context===spec.context&&completedWork(t).length)).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);if(latest&&(latest.date>last.date||latest.recovery==='poor'||latest.mode!=='normal'))return Math.min(max,Math.max(1,last.target));if(last.outcome==='reduce')return Math.max(1,last.target-1);if(spec.goal==='development'&&last.recovery==='normal'&&last.complete&&last.quality==='good'&&last.effort>=5&&['easy','hold','pass'].includes(last.outcome))return Math.min(max,Math.max(1,last.target+1));if(last.outcome==='pass'&&prev?.outcome==='pass'&&last.recovery==='normal'&&prev.recovery==='normal'&&prev.target===last.target&&last.n===prev.n)return Math.min(max,last.target+1);return Math.min(max,Math.max(1,last.target));}
function strength(s,g,key,{light=false,maintenance=false}={}){
 const v=variant(g,key);if(!v)return null;let context=v.id,prev=s.sessions.flatMap(x=>x.tasks).filter(t=>t.variant===v.id&&t.setup).at(-1);
 const setup=prev?.setup||'';
 let spec={id:id(),name:v.name,variant:v.id,context,setup,caps:lib[key].caps,hard:false,kind:'strength',text:v.text,goal:maintenance?'maintenance':'development'};
 let base=key==='pull'?4:key==='calf'?10:6,max=key==='pull'?8:12;if(key==='push'&&s.profile.baseline.push!==null)base=Math.min(6,Math.max(3,Math.floor(s.profile.baseline.push*.6)));
 let n=light?1:2,target=light?base:nextDose(s,spec,base,max);
 if(!light&&spec.goal==='development'){const last=comparable(s,spec).at(-1),latest=s.sessions.filter(x=>x.ended&&x.tasks.some(t=>t.variant===spec.variant&&t.context===spec.context&&completedWork(t).length)).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);if(last?.recovery==='normal'&&latest?.date===last.date&&latest.recovery==='normal'&&latest.mode==='normal'&&last.complete&&last.quality==='good'&&last.effort>=5&&last.target>=max){spec.text+='\nThe previous set at this rep ceiling was too easy. Keep the reps fixed and, if the setup allows, use slightly less assistance, a small resistance increase or a slightly harder controlled variation. Record the new setup; do not add both difficulty and repetitions.';}}
 return makeTask(spec,n,target,v.unit||'reps',0,key==='pull'||key==='row'||key==='knee'||key==='hip'?150:90);
}
function climb(s,g,kind,nOverride){let cal=!!g.comfort&&!!g.working;const ctx=g.id+'|'+g.comfort+'|'+g.working+'|'+g.project;
 const defs={
  calibration:{name:'Find a comfortable level',caps:['climb'],hard:false,n:3,t:1,u:'attempt',rest:90,text:"Select one very easy boulder on large, positive holds with a clear landing. Read the start and finish from the floor.\nClimb once using comfortable footholds and controlled movement; downclimb when possible. Stop if you feel pumped or lose control.\nAfter the rest, choose a slightly harder problem only if the last one felt easy. Do not project."},
  technique:{name:'Easy technique bouldering',caps:['climb'],hard:false,n:4,t:1,u:'attempt',rest:90,text:'Choose one easy problem on positive holds'+(g.comfort?' at or below '+g.comfort:'')+'. From the ground, plan the first few feet and hand movements.\nOn each move, look at the foothold, place your toe quietly once and shift your hips over that foot before reaching.\nMake one controlled attempt; downclimb where possible. Stop at the finish, fall or loss of control.'},
  footwork:{name:'Footwork practice',caps:['climb'],hard:false,n:4,t:1,u:'attempt',rest:75,text:'Choose one easy boulder on large handholds'+(g.comfort?' at or below '+g.comfort:'')+'. Identify small but comfortable footholds from the ground.\nWatch your foot all the way onto its hold, place the toe quietly once, then look toward the next handhold. Transfer your weight through that foot before releasing a hand.\nUse this pattern throughout one attempt. Avoid dragging or repeated repositioning; if accuracy drops, step off safely and rest.'},
  beta:{name:'Read and plan the problem',caps:['climb'],hard:false,n:3,t:1,u:'attempt',rest:90,text:"Choose one unfamiliar manageable boulder. From the floor, trace the start, finish and each likely hold. Pick a sequence for the hardest two or three moves, including which foot will be loaded.\nMake one attempt following your plan; change the sequence if needed to remain controlled.\nAfter stepping off, identify one choice that worked and one you would change. Save the result and rest; do not repeat immediately."},
  tension:{name:g.equipment.includes('overhang')?'Overhang body tension':'Hip positioning and balance',caps:['climb'],hard:false,n:3,t:1,u:'attempt',rest:90,text:g.equipment.includes('overhang')?"Choose one easy overhang on large holds with a clear landing. Start with toes firmly placed and shoulders comfortable.\nBefore moving a hand, press the toes into the holds and gently brace your trunk. Adjust hips toward the wall as needed; keep feet engaged as you reach.\nMake one controlled attempt. Step off if feet repeatedly cut or you cannot control the movement.":"Choose one easy vertical or slab boulder on positive holds. Before reaching, shift your weight over the supporting foot and rotate the hips toward the wall where comfortable.\nReach with one hand while the other hand and feet support you. Re-centre over a foot before the next move.\nMake one controlled attempt. Avoid forcing twisted positions or continuing when balance deteriorates."},
  coordination:{name:'Controlled weight shifts and reaches',caps:['climb'],hard:false,n:3,t:1,u:'attempt',rest:90,text:"Choose a low, easy boulder with large positive holds and a clear landing. Establish both feet and hands before moving.\nShift weight toward the foot that supports the next reach; briefly bend your knees, then extend through the legs and reach with one hand. Keep at least one foot supported.\nRepeat within one controlled attempt. No jumps or forced catches; step off before fatigue or loss of control."},
  efficiency:{name:'Efficient grip and movement',caps:['climb'],hard:false,n:3,t:1,u:'attempt',rest:90,text:"Choose one easy problem on large comfortable holds. Plan where you can stand on your feet, straighten your arms comfortably and adjust hip position.\nDuring one attempt, place each foot deliberately. Shift weight through the feet and keep only enough grip pressure to stay secure; never loosen a grip that is needed for safety.\nStop at the finish or before forearms begin to pump. Reflect on one position that saved effort, then rest."},
  assessment:{name:'Unfamiliar working-grade problems',caps:['climb','finger'],hard:true,n:4,t:1,u:'attempt',rest:240,text:"Choose a different unfamiliar boulder around your working grade for each attempt, using comparable wall styles across checks. Identify the start and finish and read the sequence before leaving the ground.\nMake one controlled attempt only. End at a send, fall or declining movement/landing control. Do not retry or force a maximum effort.\nRecord actual grade, problem identifier, style, result and familiarity; then take the full rest."},
  volume:{name:'Submaximal bouldering practice',caps:['climb'],hard:false,n:4,t:1,u:'attempt',rest:120,text:'Choose one manageable problem'+(g.comfort?' around '+g.comfort:' on positive holds')+'. Read the sequence; select one movement to execute deliberately (for example, a quiet foot or hip shift).\nMake one controlled attempt at about 5–6/10 effort, then downclimb where possible. If effort is higher or technique deteriorates, step off and choose an easier problem next time.\nRest before choosing a different problem or style. Do not repeat to exhaustion.'},
  transfer:{name:'Apply the movement on a different problem',caps:['climb'],hard:false,n:3,t:1,u:'attempt',rest:90,text:"Choose another manageable boulder with a similar movement to today’s drill but a different sequence. Identify exactly where you will use the movement before starting.\nMake one controlled attempt using that skill; notice whether it makes the move smoother or more secure.\nStep off after the attempt. If tired enough that the skill degrades, skip this block rather than add more climbing."},
  project:{name:(g.project||'Project')+' project links',caps:['climb','finger'],hard:true,n:2,t:1,u:'attempt',rest:240,text:'Choose one '+(g.project||'project-level')+' problem with a safe landing. From the floor, identify two or three connected moves on accessible holds; use only legal, safely reachable starting positions.\nTry that short sequence once. Step off if a move fails or becomes uncontrolled; no repeated throws or difficult falls.\nRecord the longest controlled link, using Partial if you linked moves but did not finish the boulder. Rest fully; skip if the previous block was exhausting.'},
  limit:{name:(g.working||'Challenging')+' bouldering',caps:['climb','finger'],hard:true,n:4,t:1,u:'attempt',rest:180,text:'Choose one '+(g.working||'working-level')+' boulder near your limit with a safe landing. Pick the crux and plan one specific adjustment (for example, change which foot bears weight or rotate a hip).\nTry the boulder once using that plan. Finish at a send, fall or loss of speed/control; do not retry within this attempt.\nSave the result and take the timed rest. Use one or two problems across this whole block, not one new problem every attempt.'},
  dynamic:{name:'Controlled deadpoints',caps:['dynamic','climb','finger'],hard:true,n:5,t:1,u:'catch',rest:150,text:"Select a low, repeatable reach to a large positive hold. Check the landing is clear; start with handholds and footholds you can control.\nBend through knees and hips, press through feet and extend toward the target. Reach near the point of least upward speed; keep at least one foot supported when possible. Catch with a slightly bent elbow and controlled shoulder.\nStep down safely and record one catch attempt. No forced jumps or repeated throws; stop if timing or catch control declines."},
  aero:{name:'Easy endurance intervals',caps:['aero','climb'],hard:false,n:2,t:300,u:'sec',rest:180,text:"Choose an easy low traverse on large holds with a clear path and landing. Start the timer when you leave the floor.\nMove continuously at a relaxed pace: place feet quietly, shift weight over them, and use comfortable straight arms when possible. Aim for mild forearm pump around 2–3/10.\nStep off at the timer or sooner if pump rises or movement becomes inaccurate. Record actual climbing seconds; rest before the next interval."},
  power:{name:'Power-endurance intervals',caps:['power','climb','finger'],hard:true,n:4,t:30,u:'sec',rest:120,text:"Select a repeatable moderate circuit with a clear landing. Use the same starting hold, direction and sequence for each round; decide these before starting.\nStart the timer as you begin and count each controlled completed hand move. Keep deliberate foot placement and use the same circuit, not progressively harder holds.\nStep off safely at the timer or sooner if grip or movement deteriorates. Record seconds and controlled moves, then rest fully."},
  finger:{name:'Supported finger holds',caps:['finger'],hard:true,n:3,t:7,u:'sec',rest:180,text:"Use a smooth rounded hangboard edge and a stable non-slip support beneath you. Reach the holds without jumping, with both feet supported.\nUse an open-hand or comfortable half-crimp position, shoulders engaged comfortably, elbows relaxed. Gradually transfer only moderate weight to your hands; keep both feet supported the entire time. Start timing once loaded.\nAt the timer, transfer weight back into feet before releasing. Stop immediately for pain or excessive effort. No full crimp, maximal loading or unsupported hanging."}
 };let z=defs[kind], spec={...z,id:id(),variant:kind,context:ctx,setup:'',kind:'climb',goal:'development',suggestedGrade:kind==='project'?g.project:['limit','assessment'].includes(kind)?g.working:['coordination','efficiency','footwork','beta','tension','volume','transfer','technique','aero'].includes(kind)?g.comfort:''};
 if(kind==='finger'&&!g.equipment.includes('hangboard'))return null;
 let recent=s.sessions.flatMap(x=>x.tasks).filter(t=>t.variant===kind&&t.context===ctx&&t.setup&&t.status==='done').at(-1);
 if(recent)spec.setup=recent.setup;
 if(kind==='aero'){let p=comparable(s,spec),last=p.at(-1),prev=p.at(-2);const newer=s.sessions.some(x=>x.ended&&last&&x.date>last.date&&x.tasks.some(t=>t.variant===kind&&t.context===ctx&&completedWork(t).length));z={...z,t:last?newer?last.target:last.outcome==='reduce'?Math.max(60,last.target-60):last.recovery==='normal'&&(last.outcome==='easy'||last.outcome==='pass'&&prev?.outcome==='pass'&&prev.recovery==='normal'&&prev.target===last.target&&prev.n===last.n)?Math.min(600,last.target+60):last.target:(!cal||['unknown','new'].includes(s.profile.experience)?120:300)};}
 if(kind==='dynamic'){let p=comparable(s,spec),a=p.at(-1),b=p.at(-2);if(a&&b&&a.recovery==='normal'&&b.recovery==='normal'&&a.quality==='good'&&b.quality==='good'&&a.n===b.n&&a.actual>=a.n-1&&b.actual>=b.n-1)spec.text+=' You have repeated controlled catches on this setup. If fully recovered, try a slightly different low reach only when you can still land safely. Record the changed setup; otherwise repeat the same movement.';}
 if(kind==='power'){
   let p=comparable(s,spec),last=p.at(-1),prev=p.at(-2);
   let newer=s.sessions.some(x=>x.ended&&last&&x.date>last.date&&x.tasks.some(t=>t.variant===kind&&t.context===ctx&&completedWork(t).length));
   if(last&&!newer)z={...z,t:last.outcome==='reduce'?Math.max(20,last.target-5):last.recovery==='normal'&&(last.outcome==='easy'||last.outcome==='pass'&&prev?.outcome==='pass'&&prev.recovery==='normal'&&prev.target===last.target&&last.n===prev.n)&&last.n>=2?Math.min(60,last.target+5):last.target};
   else if(last)z={...z,t:last.target};
 }
 let n=nOverride??z.n;return makeTask(spec,n,z.t,z.u,z.u==='sec'?z.t:0,z.rest);
}
function timeTask(name,variant,steps,caps=[]){return {id:id(),name,variant,context:'',setup:'',kind:'timed',caps,hard:false,goal:'maintenance',steps,n:steps.length,at:0,logs:[],archive:[],status:'pending',clock:null,summary:null};}
const timedMove=(title,sec,text)=>step('work',title,text,sec,sec,'sec');
const march='Walk or march in place with relaxed hands and gentle arm swings.\nBegin slowly, then increase pace until you feel warmer while still able to talk normally. Do not run or fatigue yourself.';
const shoulder='Stand tall with arms relaxed. Roll both shoulders up, back and down five times, then forward five times.\nRepeat slowly; keep the neck relaxed and use a comfortable range.';
const wrist='Hold your elbows loosely by your sides. Make five small wrist circles in each direction, then slowly open and close both hands five times.\nRepeat gently. Do not pull on fingers or force the wrists.';
const hipMarch='Stand beside a stable support. Lift one knee comfortably, move it slightly to the side and lower the foot.\nAlternate legs slowly, keeping your pelvis and trunk steady. Do not force the knee outward.';
const ankle=(side)=>'Stand facing a wall or stable support. Place your '+side+' foot forward, toes pointing ahead.\nKeep that heel flat and slowly guide the knee forward over the toes, then return. Repeat gently without bouncing or forcing range.';
const switches='Sit on a clear mat with knees bent, feet wider than hips and hands behind you for support.\nSlowly lower both knees toward one side, letting your hips rotate; pause briefly and return through the middle. Repeat to the other side.\nUse a comfortable range; a perfect 90-degree position is not required. Keep the movement slow and do not push your knees down.';
const easyWarm=(grade,round)=>'Choose one very easy boulder '+(grade?'below your comfortable '+grade+' grade':'on large positive holds')+' with a clear landing. '+(round===3?'Only if the first two felt easy, you may choose a slightly more challenging but still comfortable problem.':'Stay well below your limit.')+'\nMake one smooth attempt, with deliberate feet and no hard crimps or dynamic catches. Downclimb where possible, then step off.\nFinish the attempt as soon as you are safely on the floor, even if time remains. The separate recovery timer starts next. Do not add another attempt.';
const warmRest=()=>rest(90,'Step off the wall. Shake out your hands gently, breathe normally and wait until your forearms feel fresh. The next attempt begins only after this recovery. Extend rest if needed.');
const warmAttempt=(title,sec,text)=>step('work',title,text,sec,1,'attempt');
function warmBoulders(g,completed=0){
 let work=[];
 for(let i=completed+1;i<=3;i++){if(i>1)work.push(warmRest());work.push(warmAttempt('Warm-up boulder '+i+' of 3',80,easyWarm(g.comfort,i)));}
 return work;
}
function specificPreparation(kind,completed=0){
 const cue=kind==='finger'?'Keep both feet on stable support. On a large comfortable hold, gradually load your hands using an open hand or comfortable half crimp. Maintain an easy supported load for 3–5 seconds, then return weight to feet before releasing. No hard loading.':kind==='dynamic'?'Choose low, large holds and a clear landing. Shift weight onto a foot, extend through your legs and reach slowly to a nearby positive hold. Step down after one controlled reach; no jumps or forced catches.':'Choose positive holds away from the benchmark problems. Climb one short easy sequence, with deliberate feet and controlled movement, then downclimb. Keep the effort easy and stop before fatigue.';
 let work=[];
 for(let i=completed+1;i<=2;i++){work.push(warmRest(),warmAttempt('Assessment preparation '+i+' of 2',45,cue+'\nRepeat the same setup at retest. Finish as soon as safely off the holds; do not repeat within this attempt.'));}
 return work;
}
function warm(g,home){
 let work=[timedMove('Brisk walk or march',120,march),timedMove('Shoulder rolls',30,shoulder),timedMove('Wrist circles and hand opens',30,wrist),timedMove('Alternating hip openers',60,hipMarch),timedMove('Left ankle rocks',30,ankle('left')),timedMove('Right ankle rocks',30,ankle('right'))];
 if(!home&&g.equipment.includes('wall')){
  work.push(...warmBoulders(g));
 }else work.push(
  timedMove('Bodyweight squats',60,'Stand feet about shoulder-width, toes comfortably turned out.\nBend knees and hips as if sitting back toward a chair; keep feet flat and knees following toes. Stand smoothly.\nDo 6–8 easy reps, then rest for the remaining time. No deep or forced range.'),
  timedMove('Unloaded hip hinges',60,'Stand feet hip-width, knees soft, hands on hips.\nPush hips back with a neutral spine; stop at a comfortable hamstring stretch, then stand upright.\nDo 6–8 slow reps, resting for the remainder. Do not round your back.'),
  timedMove('Arm reaches',60,'Stand tall with arms by your sides. Slowly reach both arms forward and upward only as far as comfortable, then lower.\nDo 6–8 easy reps. Keep ribs over hips rather than leaning back; rest for the remaining time.'),
  timedMove('Easy calf raises',60,'Stand near stable support with both feet flat.\nRise slowly onto the balls of both feet, pause and lower with control. Do 6–8 easy reps, then rest.\nKeep ankles steady and avoid bouncing.'));
 return timeTask('Warm-up','warm',work);
}
function upgradeWarmup(s,t,completed){
 if(s.ended||t.variant!=='warm'||t.status!=='pending')return {changed:false};
 let changed=false;
 for(let i=t.at;i<t.steps.length;i++){
  const z=t.steps[i],easy=z.title==='Easy climbing'&&z.sec===420,prep=z.title==='Prepare for this check'&&z.sec===180&&!!s.protocol;
  if(easy||prep){
   const max=easy?3:2,started=i===t.at&&(t.clock?.started||t.clock?.acc>0||t.clock?.rung);
   if(started&&(!Number.isInteger(completed)||completed<0||completed>max))return {changed,needsCount:true,max,title:z.title};
   const count=started?completed:0;
   if(started){
    // The old combined timer never established an attempt count. Preserve the user's report and old clock separately.
    (t.warmupMigration??=[]).push({date:new Date().toISOString(),step:clone(z),clock:clone(t.clock),reportedAttempts:count});
   }
   const replacement=easy?warmBoulders(s.gym,count):specificPreparation(s.protocol.kind,count);
   // When all attempts are done, the following exercise transition (or assessment preparation) supplies recovery.
   t.steps.splice(i,1,...replacement);t.n=t.steps.length;
   if(i===t.at)t.clock=null;
   if(s.protocol)s.protocolDeviated=true;
   changed=true;i+=replacement.length-1;completed=undefined;continue;
  }
  // The previous release had 80-second work intervals. A warm-up boulder is ONE attempt, not 80 seconds of climbing.
  if(/^Warm-up boulder [123] of 3$/.test(z.title)&&z.unit==='sec'){
   const round=Number(z.title.match(/\d/)[0]);t.steps[i]=warmAttempt(z.title,z.sec,easyWarm(s.gym.comfort,round));changed=true;
   if(s.protocol)s.protocolDeviated=true;
  }
 }
 return {changed};
}
function mobility(g){return timeTask('Mobility','mobility',[
 timedMove(g.equipment.includes('floor')?'90–90 hip rotations':'Alternating hip openers',60,g.equipment.includes('floor')?switches:hipMarch),
 timedMove('Left ankle rocks',30,ankle('left')),
 timedMove('Right ankle rocks',30,ankle('right')),
 timedMove('Shoulder rolls',30,shoulder),
 timedMove('Wrist circles and hand opens',30,wrist)
],['mobility']);}
// Unloaded hand care is deliberately separate from strength and conditioning exposure.
function fingerCooldown(){return timeTask('Finger & forearm cool-down','finger-cooldown',[
 timedMove('Gentle hand opens and closes',30,'Relax your shoulders and keep wrists neutral. Slowly open both hands, then close into loose fists without squeezing. Repeat at an easy pace. No resistance, no forced range. Skip if painful.'),
 timedMove('Gentle tendon glides',30,'Hold your hands in front of you, wrists neutral. Start with straight fingers, slowly bend the middle and end joints into a comfortable hook, then open again. Follow with a loose fist and reopen. Repeat slowly without force. Stop for discomfort.'),
 timedMove('Relaxed wrist circles',30,'With elbows by your sides and fingers relaxed, make small wrist circles in both directions. Alternate directions slowly. Keep the movements comfortable; do not pull on fingers or force a stretch.')
]);}
const endLoadTask=t=>['finger-prep','finger','finger-light'].includes(t.variant);
function estimateTask(t){return t.steps.reduce((a,z)=>a+(z.sec||((z.unit==='attempt'||z.unit==='catch')?75:z.unit==='per side'?90:60)),0);}
function transition(a,b){if(!a||!b)return 0;if(['mobility','finger-cooldown'].includes(b.variant))return 60;if(a.hard||b.hard)return 180;if(a.variant==='warm')return 90;return 120;}
function planTime(ts){return ts.reduce((a,t,i)=>a+estimateTask(t)+transition(ts[i-1],t),120);}
// Estimates include prescribed intra-block rests and the transition before the block;
// warm-up is shown separately. These are not active time-on-wall measurements.
const isFingerTask=t=>['finger','finger-light'].includes(t.variant);
// Count actual exposures, not forecast tasks. Restarts/partial attempts still count as loading.
// A hard climbing day can include both projecting and a reduced-volume strength block.
function trainingCoverage(s,now=new Date(),days=7){
 const keys=['limit','project','hardClimbing','hard','fingerStrength','fingerConditioning','endurance','power','dynamic','skill','technique','pulling','antagonist','legs','pull','row','push','knee','hip','calf','core','shoulder'];
 const seen=Object.fromEntries(keys.map(k=>[k,new Set()]));
 for(const x of s.sessions){
  const end=new Date(x.finishedAt||x.date),age=+now-+end;
  if(!Number.isFinite(age)||age<0||age>=days*DAY)continue;
  const d=localDate(end),hit=k=>seen[k].add(d);
  if(x.externalHard)hit('hard');
  for(const t of x.tasks){
   const loaded=completedWork(t).length>0,uncertain=t.hard&&t.exposureUncertain;
   if(!loaded&&!uncertain)continue;
   if(t.hard)hit('hard');
   if(t.variant==='project'||t.variant==='limit'){hit(t.variant);hit('hardClimbing');}
   if(t.variant==='finger')hit('fingerStrength');
   if(t.variant==='finger-light')hit('fingerConditioning');
   if(t.variant==='aero')hit('endurance');
   if(t.variant==='power')hit('power');
   if(t.variant==='dynamic')hit('dynamic');
   if(t.kind==='climb'&&!isFingerTask(t))hit('skill');
   if(['technique','calibration','volume','footwork','beta','tension','transfer','coordination','efficiency'].includes(t.variant)&&loaded)hit('technique');
   if(t.kind==='strength'){
    const caps=t.caps||[];
    for(const k of caps)if(seen[k])hit(k);
    if(caps.some(k=>['pull','row'].includes(k)))hit('pulling');
    if(caps.some(k=>['push','shoulder'].includes(k)))hit('antagonist');
    if(caps.some(k=>['knee','hip','calf'].includes(k)))hit('legs');
   }
  }
 }
 return Object.fromEntries(keys.map(k=>[k,seen[k].size]));
}
function fingerReadiness(s,g,asOf){
 const coverage=trainingCoverage(s,asOf);
 const records=s.sessions.filter(x=>x.ended&&x.mode==='normal'&&x.recovery==='normal'&&+new Date(x.finishedAt||x.date)<=+asOf&&+asOf-new Date(x.finishedAt||x.date)<35*DAY)
  .flatMap(x=>x.tasks.filter(t=>t.variant==='finger'&&t.doseVersion===2&&t.status==='done'&&!t.archive.length&&t.summary?.complete&&t.summary?.quality==='good'&&['pass','easy'].includes(t.summary?.outcome)).map(()=>localDate(new Date(x.finishedAt||x.date))));
 const readyDays=[...new Set(records)].sort();
 const target=s.days.length>=4&&readyDays.length>=4&&daysBetween(readyDays[0],readyDays.at(-1))>=14&&!recoveryReview(s,asOf).repeat?2:1;
 const equipment=g.equipment.includes('hangboard');
 const eligible=s.profile.fingerEligible===true&&['intermediate','experienced'].includes(s.profile.experience)&&equipment;
 return {coverage,target,eligible,equipment};
}
// Expose ordinary-week guides alongside recorded days, not future or inferred work.
function trainingBalance(s,g= gymOf(s),now=new Date()){
 const f=fingerReadiness(s,g,now),v=f.coverage,fortnight=trainingCoverage(s,now,14),n=s.days.length;
 const wall=g.equipment.includes('wall'),known=!!g.comfort&&!!g.working&&['intermediate','experienced'].includes(s.profile.experience),recover=recoveryReview(s,now),cycle=cycleInfo(s,localDate(now),now);
 const light=cycle.phase.from===7||recover.repeat||recover.acute;
 const rows=[];
 const add=(key,label,guide,reason='',count=v[key]??0,window=7)=>rows.push({key,label,count,guide,reason,window});
 if(wall){
  add('hardClimbing','Hard climbing / projecting',known?(n>=4?'1–2 days':'1 day'):'Calibrate first',known?'Limit moves and project practice share demanding-load days.':'Confirm gym grades and experience before hard work.');
  if(g.project&&g.project!==g.working){
   const projectDays=new Set(s.sessions.filter(x=>gymMatch(x,g)&&+now-new Date(x.finishedAt||x.date)>=0&&+now-new Date(x.finishedAt||x.date)<7*DAY&&x.tasks.some(t=>t.variant==='project'&&(t.suggestedGrade||x.gym.project)===g.project&&completedWork(t).some(z=>!z.grade||z.grade===g.project))).map(x=>localDate(new Date(x.finishedAt||x.date))));
   add('project',g.project+' project practice',known?'Regular practice':'Calibrate first','Recorded project attempts at this gym and grade; partial links count as practice, not sends.',projectDays.size);
  }
  add('technique','Varied climbing / technique',n>=4?'2–4 days':n>=2?'1–2 days':'1 day','Different problems, movement and terrain.');
  add('endurance','Climbing endurance',n>=4?'1–2 days':n>=2?'1 day':'Rotate by week');
  add('dynamic','Dynamic movement','Rotate across weeks','Also developed through climbing; only dedicated work is counted.',fortnight.dynamic,14);
  add('power','Power endurance','Rotate across weeks','Demanding intervals share the hard-load budget.',fortnight.power,14);
 }
 const strengthHere=wall&&known&&f.eligible;
 add('fingerStrength','Dedicated finger strength',strengthHere?f.target+' day'+(f.target===1?'':'s'):'Not prescribed here',strengthHere?'A weekly target, subject to recovery and climbing priorities.':!wall?'Home profiles offer optional low-load conditioning, not demanding finger strength.':!f.equipment?'No suitable supported hangboard confirmed here.':!known?'Confirm gym grades and experience first.':'Confirm pain-free supported-hold experience in Settings.');
 if(s.profile.fingerConditioning===true)add('fingerConditioning','Optional finger conditioning',f.eligible?'0–2 days':'Not prescribed','Never a fatigue finisher or a missed-session make-up.');
 const available=keys=>keys.some(k=>!!variant(g,k));
 const strengthGoal=(keys,guide)=>available(keys)?guide:'Equipment unavailable here';
 add('pulling','Pulling strength',strengthGoal(['pull','row'],n>=4?'1–2 days':'Rotate / 1 day'));
 add('core','Core / body tension',strengthGoal(['core'],n>=4?'2 days':'1 day'));
 add('legs','Leg strength',strengthGoal(['knee','hip','calf'],n>=2?'1–2 days':'Rotate / 1 day'));
 add('antagonist','Shoulder / pushing',strengthGoal(['push','shoulder'],n>=2?'1–2 days':'Rotate / 1 day'));
 return {rows,hardDays:v.hard,light,window:7,asOf:localDate(now),gym:g.name};
}
// Concise effort and dose cues are presentation only: never regenerate a saved task.
function taskEffort(t){
 if(t.kind==='strength')return 'Finish the hardest set with 2–3 clean repetitions still possible.';
 if(t.variant==='finger'&&t.doseVersion===2)return 'Effort 6–7/10, lower if unfamiliar. Both feet supported; never lose grip on purpose.';
 if(t.variant==='finger-light')return 'Very light effort, 2–3/10. No forearm pump.';
 if(t.variant==='finger-prep')return 'Gentle, progressively loaded rehearsal; no fatigue.';
 if(t.variant==='aero')return 'Mild forearm pump, about 2–3/10. Stay relaxed and controlled.';
 if(t.variant==='power')return 'Challenging repeated movement; stop before grip or movement fails (pump below 8/10).';
 if(t.variant==='limit'||t.variant==='project')return 'Near-limit climbing, with full recovery. One controlled attempt per step.';
 if(t.variant==='volume')return 'Moderate effort, about 5–6/10. Pick a problem that fits the target.';
 if(t.variant==='dynamic')return 'Prioritise controlled catches and safe landings, not fatigue.';
 if(['technique','footwork','beta','tension','transfer','coordination','efficiency','calibration'].includes(t.variant))return 'Manageable climbing. Prioritise the movement and stop before technique deteriorates.';
 return '';
}
function fingerPrepComplete(t){
 return !!t&&t.variant==='finger-prep'&&t.status==='done'&&t.steps.every((z,i)=>z.kind!=='work'||t.logs.some(l=>l.kind==='work'&&l.step===i&&l.recorded&&l.actual>=z.target));
}
function fingerHoldConcern(t,actual,effort){
 if(!t||!['finger','finger-light'].includes(t.variant)||t.doseVersion!==2)return false;
 return actual<t.target||effort>(t.variant==='finger-light'?3:7);
}
function fingerPreparation(){
 const txt='Use the same comfortable rounded edge and stable, non-slip foot support as the strength block. Keep both feet supported, open hand or comfortable half-crimp. Transfer weight gently, then return it to the feet before releasing. Stop for pain or instability.';
 return timeTask('Prepare your fingers','finger-prep',[
  step('work','Light grip rehearsal',txt+' Effort 2–3/10.',5,5,'sec'),
  rest(45,'Step off, relax your hands and check that the fingers feel normal.'),
  step('work','Slightly firmer rehearsal',txt+' Effort about 4/10; do not strain.',5,5,'sec')
 ],[]);
}
// An individually timed, supported isometric exercise. The setup description is part of
// the comparison; a hold completed with more assistance is not a strength gain.
function fingerDose(s,g,kind,asOf){
 const conditioning=kind==='finger-light',ctx=g.id+'|supported-v2|'+kind;
 const history=s.sessions.filter(x=>x.ended&&+new Date(x.finishedAt||x.date)<=+asOf&&x.tasks.some(t=>t.variant===kind&&t.context===ctx&&completedWork(t).length)).sort((a,b)=>a.date.localeCompare(b.date));
 const latest=history.at(-1),last=latest?.tasks.filter(t=>t.variant===kind&&t.context===ctx&&completedWork(t).length).at(-1);
 const spec={id:id(),variant:kind,context:ctx,setup:last?.setup||'',kind:'climb',goal:conditioning?'maintenance':'development',doseVersion:2,caps:['finger'],hard:!conditioning,name:conditioning?'Low-load finger conditioning':'Supported finger strength',suggestedGrade:''};
 const valid=x=>x.ended&&x.mode==='normal'&&x.recovery==='normal'&&x.tasks.some(t=>t.variant===kind&&t.context===ctx&&t.setup&&t.setup===spec.setup&&t.status==='done'&&!t.archive.length&&t.summary?.quality==='good'&&t.summary.complete&&['pass','easy'].includes(t.summary.outcome));
 const lastGood=latest&&valid(latest),previous=history.at(-2),prev=previous?.tasks.filter(t=>t.variant===kind&&t.context===ctx&&completedWork(t).length).at(-1),twoGood=lastGood&&previous&&valid(previous)&&prev?.n===last?.n&&+new Date(latest.date)>+new Date(previous.date);
 let n=3,seconds=conditioning?15:7,restSec=conditioning?45:180;
 if(!conditioning&&last){
  if(last.summary?.outcome==='reduce'||last.status!=='done'||latest.recovery==='poor')n=2;
  else if(last.n===2)n=twoGood?3:2;
 }
 spec.text=conditioning?
  `Only continue if your fingers feel normal, without pain, lingering pump or reduced grip control. Use a rounded hangboard edge and stable non-slip foot support. Keep both feet firmly supported, and load very gently (2–3/10 effort). Use an open-hand or comfortable half-crimp grip, never a full crimp.
Start the timer once the load is steady. Release by returning weight to your feet. This is gentle conditioning, not a strength-to-failure exercise. Stop before pump and skip if today has already been demanding.`:
  `Use a comfortable rounded hangboard edge and stable non-slip foot support. Keep both feet supported throughout. Complete the timed finger preparation first; stop for pain or instability.
Use an open-hand or comfortable half-crimp grip with shoulders engaged and elbows comfortable. Transfer weight gradually until the effort feels challenging but controlled (about 6–7/10, lower for an unfamiliar setup). Hold for the timer, then shift weight back to the feet before releasing. Never hang to grip failure, use a full crimp, add external weight or remove foot support.
Rest fully. If effort is rising above the target, reduce load or stop. Finish climbing and general strength before this block; do not return to hard climbing afterward.`;
 if(!conditioning&&n===2)spec.text+=`
The previous block was reduced, incomplete or followed by poor recovery. Repeat with easier support and fewer holds; do not make up missed work.`;
 else if(!conditioning&&twoGood&&last.summary.effort!=null&&prev.summary?.effort!=null&&last.summary.effort<=6&&prev.summary.effort<=6&&last.n===3){
  spec.text+=`
Two comparable, recovered sessions were controlled and within the effort target. If today is equally comfortable, reduce foot assistance by a very small amount while preserving both feet on the support. Keep the same edge, sets and hold length; record the changed setup. If load cannot be adjusted consistently, repeat the same setup.`;
 }
 return makeTask(spec,n,seconds,'sec',seconds,restSec);
}
function allocation(ts){let out={warm:0,climbing:0,finger:0,supplementary:0,other:0,total:planTime(ts)};ts.forEach((t,i)=>{let sec=estimateTask(t)+transition(ts[i-1],t);if(t.variant==='warm')out.warm+=sec;else if(endLoadTask(t))out.finger+=sec;else if(t.kind==='climb')out.climbing+=sec;else if(t.kind==='strength')out.supplementary+=sec;else out.other+=sec;});return out;}
function hardAttemptBudget(s,g,now){
 const ctx=g.id+'|'+g.comfort+'|'+g.working+'|'+g.project;
 const h=s.sessions.filter(x=>x.ended&&x.mode==='normal'&&x.intent==='limit'&&gymMatch(x,g)&&+new Date(x.date)<=+now&&x.tasks.some(t=>['limit','project'].includes(t.variant)&&t.context===ctx&&completedWork(t).length)).sort((a,b)=>a.date.localeCompare(b.date)).map(x=>{let ts=x.tasks.filter(t=>['limit','project'].includes(t.variant)&&t.context===ctx);let n=ts.reduce((q,t)=>q+t.logs.filter(l=>l.kind==='work'&&l.recorded).length,0);const ok=x.recovery==='normal'&&ts.every(t=>t.status==='done'&&t.summary?.quality==='good'&&t.logs.filter(l=>l.kind==='work'&&l.recorded).length===t.n&&!t.archive.length);return {n:n+(ok&&x.hardClimbBudgetOffset===2?2:0),ok};});
 let a=h.at(-1),b=h.at(-2);if(!a)return s.profile.experience==='experienced'?6:5;if(!a.ok)return Math.max(2,Math.min(4,a.n||3));if(b?.ok&&a.n===b.n)return Math.min(7,Math.max(4,a.n+1));return Math.max(2,Math.min(7,a.n));
}
// Structured on-wall observations: keep direct performance distinct from training proxies.
const STYLES={slab:'Slab',vertical:'Vertical',overhang:'Overhang',roof:'Steep / roof',other:'Other'};
const LIMITERS={feet:'Foot placement or slipping',sequence:'Route reading or sequence',position:'Body position / tension',dynamic:'Timing a reach',grip:'Grip or forearm force',endurance:'Fatigue across moves',other:'Other / uncertain'};
const FOCUS_DRILLS={
 feet:{kind:'footwork',cue:'Look at each foothold, place the toe once and shift your weight before moving a hand.'},
 sequence:{kind:'beta',cue:'Read the crux and plan your feet and hand sequence before leaving the floor.'},
 position:{kind:'tension',cue:'Choose a useful hip position, press through your toes and keep the movement controlled.'},
 dynamic:{kind:'coordination',cue:'Practise a smooth weight shift and low controlled reach on large holds. No forced catches.'},
 grip:{kind:'efficiency',cue:'Choose comfortable positive holds and use feet and hip position to reduce unnecessary gripping.'},
 endurance:{kind:'efficiency',cue:'Use relaxed arms where possible, breathe and maintain economical footwork; stop before heavy pump.'}
};
const gymMatch=(x,g)=>x.gym?.id===g.id&&x.gym.scale===g.scale&&JSON.stringify(x.gym.grades)===JSON.stringify(g.grades);
function onWallEvidence(s,g,now=new Date()){
 const gradeMap=new Map(),first=new Map(),recentProblems=new Map(),links=new Map();
 // Include archived efforts for real attempt totals, but not as independent fresh assessment evidence.
 for(const x of s.sessions.filter(x=>x.ended&&gymMatch(x,g)&&+new Date(x.date)<=+now).sort((a,b)=>a.date.localeCompare(b.date))){
  for(const t of x.tasks){if(t.kind!=='climb'||t.unit!=='attempt'||String(t.variant||'').startsWith('bench_'))continue;
   for(const a of actuals(t)){if(!g.grades.includes(a.grade)||!['complete','partial','miss'].includes(a.outcome))continue;
    const problem=safe(a.problem,120).toLowerCase(),key=problem?a.grade+'|'+problem:'',row={date:x.date,session:x.id,grade:a.grade,problem,key,style:Object.hasOwn(STYLES,a.style)?a.style:'',limiter:Object.hasOwn(LIMITERS,a.limiter)?a.limiter:'',mode:x.mode,finishedAt:x.finishedAt||x.date,outcome:a.outcome,novel:a.novel,variant:t.variant,archived:!t.logs.includes(a),recovery:x.recovery,quality:t.summary?.quality};
    // actuals returns the same log objects (including archived references).
    let v=gradeMap.get(a.grade)||{grade:a.grade,attempts:0,completedAttempts:0,known:new Set(),sends:new Set()};v.attempts++;if(key)v.known.add(key);if(a.outcome==='complete'){v.completedAttempts++;if(key)v.sends.add(key);}gradeMap.set(a.grade,v);
    if(key&&!first.has(key))first.set(key,row);
    if(key&&+now-+new Date(x.date)<=28*DAY&&[g.working,g.project].includes(a.grade)&&!row.archived){
      if(a.outcome==='complete')recentProblems.delete(key);
      else if(row.limiter&&Object.hasOwn(FOCUS_DRILLS,row.limiter))recentProblems.set(key,row);else recentProblems.delete(key);
    }
    if(key&&t.variant==='project'&&Number.isInteger(a.moves)&&a.moves>=0){let q=links.get(key)||{grade:a.grade,problem:safe(a.problem,120),best:0,attempts:0,completed:false};q.attempts++;q.best=Math.max(q.best,a.moves);q.completed ||= a.outcome==='complete';links.set(key,q);}
   }
  }
 }
 const results=[...gradeMap.values()].map(v=>({grade:v.grade,attempts:v.attempts,completedAttempts:v.completedAttempts,distinctProblems:v.known.size,distinctSends:v.sends.size})).sort((a,b)=>g.grades.indexOf(b.grade)-g.grades.indexOf(a.grade));
 // Compare only first recorded encounters explicitly marked unfamiliar, with a stable ID and terrain.
 // A familiar repeat never supplies a second unfamiliar attempt.
 const samples=[...first.values()].filter(r=>r.novel==='new'&&r.style&&!r.archived&&r.variant!=='project');
 const window=(style,older)=>{let a=samples.filter(r=>r.grade===g.working&&r.style===style&&(older?(+now-new Date(r.date))>28*DAY:(+now-new Date(r.date))>=0)&&(+now-new Date(r.date))<=(older?56:28)*DAY);return {n:a.length,sends:a.filter(r=>r.outcome==='complete').length,sessions:new Set(a.map(r=>r.session)).size};};
 const styles=Object.keys(STYLES).map(style=>({style,recent:window(style,false),prior:window(style,true)})).filter(z=>z.recent.n||z.prior.n);
 const cues=Object.keys(FOCUS_DRILLS).map(limiter=>{let q=[...recentProblems.values()].filter(r=>r.limiter===limiter);return {limiter,count:q.length,sessions:new Set(q.map(r=>r.session)).size};}).filter(v=>v.count>=3&&v.sessions>=2).sort((a,b)=>b.count-a.count);
 const focus=cues[0]||null;
 const working=samples.filter(r=>r.grade===g.working&&+now-new Date(r.date)<=28*DAY),sent=working.filter(r=>r.outcome==='complete');
 const review={n:working.length,sends:sent.length,styles:new Set(sent.map(r=>r.style)).size,sessions:new Set(sent.map(r=>r.session)).size};
 // A review prompt only, not a scientifically validated criterion for a grade change.
 review.ready=review.n>=6&&review.sends/review.n>=2/3&&review.styles>=2&&review.sessions>=2;
 return {grades:results,styles,focus,review,samples,links:[...links.values()].sort((a,b)=>b.best-a.best).slice(0,8),unfamiliar:samples.filter(r=>r.grade===g.working&&+now-new Date(r.date)<=28*DAY).length};
}
// A ceiling at the working grade does not establish competence at the next grade.
function gradeGap(s,g,now=new Date()){
 if(!g.working||!g.project||g.grades.indexOf(g.project)<=g.grades.indexOf(g.working))return {active:false,source:'',styles:[]};
 const rows=onWallEvidence(s,g,now).samples.filter(r=>r.grade===g.working&&r.mode==='normal'&&r.recovery==='normal'&&r.quality==='good'&&+now-new Date(r.date)<=28*DAY);
 const sends=rows.filter(r=>r.outcome==='complete'),styles=Object.keys(STYLES).filter(style=>{let a=rows.filter(r=>r.style===style);return a.length>=3&&a.filter(r=>r.outcome==='complete').length/a.length>=.75;});
 const observed=rows.length>=6&&sends.length/rows.length>=.75&&new Set(sends.map(r=>r.session)).size>=2;
 return {active:g.bridge===true||observed,source:g.bridge===true?'reported':observed?'observed':'',styles};
}
// Only a cue for the next unrecorded attempt. Never changes the dose, grade or protocol.
function attemptCue(t){
 if(!['limit','project','volume','dynamic'].includes(t.variant))return '';
 const last=t.logs.filter(z=>z.kind==='work'&&z.recorded).at(-1);
 if(!last||!last.challenge)return '';
 if(last.challenge==='easy'&&(last.outcome==='complete'||t.variant==='project'&&last.outcome==='partial'&&last.moves>0)){
  if(t.variant==='project')return 'If fully recovered, extend the same controlled sequence by one safely reachable move, or try a different crux. Do not force a full send.';
  if(t.variant==='limit')return 'Choose a harder problem within the suggested grade, preferably a style that challenges you. Keep the full recovery.';
  if(t.variant==='volume')return 'Choose a slightly more demanding problem or movement within the prescribed grade and effort target. Do not turn this into limit climbing.';
  return 'If control was excellent, try a slightly different low reach on positive holds with the same safe landing. Keep the same number of attempts.';
 }
 if(last.challenge==='hard'){
  if(t.variant==='project')return 'Shorten the link to one or two safely reachable moves, or practise an easier problem with the same movement. Stop if control is deteriorating.';
  return 'Use an easier problem or shorter controlled movement. Keep the recovery; skip the remaining attempts if you cannot maintain control.';
 }
 return '';
}
function gradeEvidence(s,g){
 let rows=new Map(), gradeKeys=new Set(g.grades), eligible=0;
 for(let x of s.sessions){if(!x.ended||x.mode!=='normal'||x.recovery!=='normal'||x.gym?.id!==g.id||x.gym.scale!==g.scale||JSON.stringify(x.gym.grades)!==JSON.stringify(g.grades))continue;let counted=false;
  for(let t of x.tasks){if(t.status!=='done'||t.archive.length||!t.summary||t.summary.quality!=='good'||t.kind!=='climb'||t.variant==='project'||String(t.variant||'').startsWith('bench_'))continue;
   for(let a of t.logs){if(a.kind!=='work'||!a.recorded||!gradeKeys.has(a.grade)||!a.problem?.trim()||a.novel!=='new'||a.outcome!=='complete')continue;
    let p=a.grade+'|'+a.problem.trim().toLowerCase();if(!rows.has(p)){rows.set(p,{grade:a.grade,session:x.id});counted=true;}
   }
  }if(counted)eligible++;
 }
 let working=[...rows.values()].filter(r=>r.grade===g.working),sessions=new Set(working.map(r=>r.session));
 return {newWorkingSends:working.length,sessions:sessions.size,eligibleSessions:eligible,suggestion:working.length>=3&&sessions.size>=2?'Several distinct new working-grade problems were completed with control. Review the total attempts, terrain and recent outcomes before revising your working grade.':''};
}
// Dates represent local calendar days, not UTC dates or simulated completed training.
function parseDay(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;let [y,m,d]=value.split('-').map(Number),date=new Date(y,m-1,d,12);return localDate(date)===value?date:null;}
function addDays(date,n){let d=typeof date==='string'?parseDay(date):new Date(date);if(!d)return null;d.setDate(d.getDate()+n);return d;}
function daysBetween(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/DAY);}
const PHASES=[
 {from:1,to:3,name:'Movement & baseline',goal:'Establish repeatable climbing measures. Practise route reading, footwork, varied problems and manageable endurance.',sequence:['mixed','aero','limit','mixed','recovery','mixed','recovery']},
 {from:4,to:6,name:'Build harder climbing',goal:'Prioritise quality working-grade attempts and difficult sequences, keeping endurance and movement practice in the week.',sequence:['limit','aero','dynamic','mixed','recovery','mixed','recovery']},
 {from:7,to:7,name:'Reduced load',goal:'Use easier climbing and shorter visits. Rest more if recovery is incomplete; do not compensate for missed hard sessions.',sequence:['recovery']},
 {from:8,to:10,name:'Project & apply skills',goal:'Focus on project links and controlled hard attempts, with endurance and varied movement on other visits.',sequence:['limit','aero','power','mixed','recovery','mixed','recovery']},
 {from:11,to:12,name:'Review climbing progress',goal:'Compare unfamiliar working-grade problems, project links and repeatable circuits. Review results before changing difficulty or focus.',sequence:['mixed','aero','limit','mixed','recovery','mixed','recovery']}
];
const HARD_INTENTS=new Set(['limit','dynamic','power','assess']);
const manualIntent=k=>Object.hasOwn(INTENTS,k)&&typeof k==='string';
function normalSchedule(raw,s,now=new Date()){
 const start=parseDay(raw?.start)?raw.start:localDate(now),overrides={};
 for(const [date,o] of Object.entries(raw?.overrides&&typeof raw.overrides==='object'?raw.overrides:{})){
  if(!parseDay(date)||!o||typeof o!=='object')continue;
  if(o.rest===true){overrides[date]={rest:true};continue;}
  if(!manualIntent(o.intent))continue;
  overrides[date]={intent:o.intent,minutes:Math.round(finite(o.minutes,20,180,s.minutes)),gymId:s.gyms.some(g=>g.id===o.gymId)?o.gymId:s.gymId};
 }
 return {start,overrides};
}
function cycleInfo(s,date,now=new Date()){
 date=date??localDate(now);
 let start=normalSchedule(s.schedule,s,now).start,anchor=localDate(weekStart(parseDay(start))),delta=daysBetween(anchor,date),week=Math.max(0,Math.floor(delta/7)),cycle=Math.floor(week/12)+1,number=week%12+1,phase=PHASES.find(p=>number>=p.from&&number<=p.to);
 return {start,anchor,cycle,week:number,phase,cycleStart:localDate(addDays(anchor,(cycle-1)*84)),before:date<start};
}
// Reusable measurement protocols. These are practical, submaximal checks, not a validated test battery.
const ASSESSMENTS={
 fixed:{name:'Fixed boulder check',desc:'Three familiar boulders at the same manageable working grade and wall style. One controlled attempt each, in the saved order; four minutes rest. Count full completions.',metric:'boulders completed',n:3},
 technique:{name:'Footwork observation',desc:'Repeat one easy familiar boulder twice, with two minutes rest. A partner counts unplanned foot slips or corrections. Count only on completed climbs.',metric:'foot corrections',n:2},
 endurance:{name:'Easy traverse check',desc:'Use the same easy traverse, direction and pace. Climb for up to three minutes, stopping sooner if pump rises above mild or movement deteriorates. Record actual seconds and peak pump.',metric:'seconds',n:1},
 dynamic:{name:'Controlled reach check',desc:'Repeat the same low, manageable reach onto a large positive hold five times. Rest three minutes between attempts. Count controlled catches; never force a jump or catch.',metric:'controlled catches',n:5},
 finger:{name:'Foot-supported hold check',desc:'Three seven-second holds with both feet on stable support, same smooth rounded edge and support, three minutes rest. Use an open hand or comfortable half crimp; never a full crimp. Stop for pain or if effort exceeds moderate. This is a loading-tolerance observation, not maximal finger strength.',metric:'seconds supported',n:3},
 force:{name:'Measured finger force (external)',desc:'Record a force value already measured with a suitable device by a qualified practitioner using the same test protocol. No maximal test instructions are provided here.',metric:'N',n:0}
};
function normalAssessment(a){
 if(!a||![1,2].includes(a.version)||!Object.hasOwn(ASSESSMENTS,a.kind)||typeof a.id!=='string'||!a.id||typeof a.gymId!=='string'||!a.gymId||!Array.isArray(a.grades)||!a.grades.every(z=>typeof z==='string'))return null;
 let name=safe(a.name,70),setup=safe(a.setup,500),grade=safe(a.grade,32),style=safe(a.style,30);
 if(!name||!setup||!a.scale)return null;
 let problems=Array.isArray(a.problems)?a.problems.map(z=>safe(z,100)):[],expected=a.kind==='fixed'?3:a.kind==='technique'?1:0;
 if(problems.length!==expected||problems.some(z=>!z)||new Set(problems.map(z=>z.toLowerCase())).size!==problems.length)return null;
 if(expected&&(!a.grades.includes(grade)||!Object.hasOwn(STYLES,style)||style==='other'))return null;
 return {version:a.version,id:safe(a.id),gymId:safe(a.gymId),scale:safe(a.scale),grades:a.grades.map(z=>safe(z,32)),kind:a.kind,name,setup,grade:expected?grade:'',style:expected?style:'',problems,archived:!!a.archived};
}
function makeAssessment(g,input){
 if(!g||!input||!Object.hasOwn(ASSESSMENTS,input.kind))return null;
 return normalAssessment({...input,id:id(),version:assessmentVersion(input),gymId:g.id,scale:g.scale,grades:clone(g.grades),archived:false});
}
function assessmentVersion(a){return a.kind==='force'?1:2;}
function assessmentKey(a){return JSON.stringify([a.version,a.id,a.gymId,a.scale,a.grades,a.kind,a.setup,a.grade,a.style,a.problems]);}
function assessmentMatches(a,g){return !!g&&a.gymId===g.id&&a.scale===g.scale&&JSON.stringify(a.grades)===JSON.stringify(g.grades);}
function assessmentEligibility(s,a,g){
 if(!a||a.archived||!assessmentMatches(a,g))return 'Gym or grading setup changed. Create a new assessment setup.';
 if(a.kind==='force')return '';
 if(!g.equipment.includes('wall'))return 'A climbing wall is required.';
 if(!g.comfort||!g.working)return 'Confirm comfortable and working grades in Settings first.';
 if(!['intermediate','experienced'].includes(s.profile.experience))return 'Use regular easy climbing until training experience and safe technique are confirmed.';
 if(a.kind==='finger'&&(!g.equipment.includes('hangboard')||!s.profile.fingerEligible||s.profile.experience!=='experienced'))return 'Only for experienced climbers with confirmed supported-hold eligibility and suitable equipment.';
 if(a.kind==='fixed'||a.kind==='technique'){
  const max=a.kind==='fixed'?g.working:g.comfort;
  if(g.grades.indexOf(a.grade)>g.grades.indexOf(max))return 'This grade is above your current suitable level. Use a new, manageable setup.';
  if((a.style==='slab'&&!g.equipment.includes('slab'))||(['overhang','roof'].includes(a.style)&&!g.equipment.includes('overhang')))return 'Confirm that this wall style is available in gym equipment settings.';
 }
 return '';
}
function assessmentTask(a,g){
 const spec={id:id(),variant:'bench_'+a.kind,name:ASSESSMENTS[a.kind].name,context:assessmentKey(a),setup:a.setup,kind:'climb',goal:'development',hard:['fixed','dynamic','finger'].includes(a.kind),caps:a.kind==='finger'?['finger']:a.kind==='endurance'?['climb','aero']:a.kind==='dynamic'?['climb','dynamic','finger']:a.kind==='fixed'?['climb','finger']:['climb']};
 let n=ASSESSMENTS[a.kind].n,unit=['fixed','technique'].includes(a.kind)?'attempt':a.kind==='dynamic'?'catch':'sec',target=a.kind==='endurance'?180:a.kind==='finger'?7:1,restSec=a.kind==='fixed'?240:a.kind==='technique'?120:180;
 let t=makeTask({...spec,text:ASSESSMENTS[a.kind].desc},n,target,unit,unit==='sec'?target:0,restSec);
 t.steps.filter(z=>z.kind==='work').forEach((z,i)=>{
  if(a.kind==='fixed'||a.kind==='technique')z.text='Climb '+a.problems[a.kind==='fixed'?i:0]+' ('+a.grade+', '+STYLES[a.style]+'). '+(a.kind==='fixed'?'Make one controlled attempt; no retry.':'Have your partner observe and count unplanned slips or foot repositioning. Do not count deliberate planned foot changes. Stop at the finish or fall.');
  else z.text=ASSESSMENTS[a.kind].desc+(a.kind==='endurance'?'\nStart timing at the first move. Keep feet precise and arms comfortably relaxed. Step off safely as soon as the stopping condition is reached.':a.kind==='dynamic'?'\nCheck the landing, start from the saved holds, press through your feet and reach smoothly. Catch with a controlled shoulder; step down after one attempt.':'\nSet both feet on stable support, load the saved hold gradually and start the timer at the prescribed load. Return weight to your feet before releasing.');
  z.text+=' Use the saved setup: '+a.setup+'. If the setup changed, stop this assessment rather than substitute a different test.';
 });
 return t;
}
function createAssessment(s,profileId,{readiness='unknown',minutes=s.minutes,now=new Date()}={}){
 const a=normalAssessment(s.assessmentProfiles?.find(x=>x.id===profileId)),g=a&&s.gyms.find(x=>x.id===a.gymId);
 const eligibility=assessmentEligibility(s,a,g);if(eligibility)return {error:eligibility};
 if(a.kind==='force')return {error:'Record an existing measured force result instead.'};
 if(active(s))return {error:'Finish or end your current session first.'};
 if(readiness!=='normal')return {error:'Defer assessment until fully recovered and pain-free. Choose easy work or rest as appropriate.'};
 const r=recoveryReview(s,now);if(r.repeat||r.acute||hardRecent(s,now))return {error:'Recent demanding climbing or poor recovery was recorded. Defer the assessment until recovered.'};
 if(['fixed','dynamic','finger'].includes(a.kind)){
  if(trainingCoverage(s,now).hard>=2)return {error:'Two demanding days were recorded in the past seven days. Defer this demanding assessment.'};
  const cycle=cycleInfo(s,localDate(now),now);if(!cycle.before&&cycle.phase.from===7)return {error:'This is a reduced-load week. Defer the demanding assessment.'};
 }
 const work=s.sessions.filter(x=>x.ended&&+new Date(x.date)<=+now&&x.mode!=='rest'&&(x.mode==='external'||x.externalHard||x.tasks.some(t=>completedWork(t).length))).sort((a,b)=>a.date.localeCompare(b.date));
 if(work.some(x=>localDate(new Date(x.date))===localDate(now)))return {error:'Assessment should be the first training work of the day. Choose another recovered visit.'};
 if(work.length&&+now-new Date(work.at(-1).date)>14*DAY)return {error:'Return with easier climbing after a break before attempting an assessment.'};
 a.version=assessmentVersion(a);
 let preparation=warm(g,false);preparation.steps.push(...specificPreparation(a.kind));preparation.n=preparation.steps.length;
 let tasks=[preparation,assessmentTask(a,g),fingerCooldown()],m=Math.round(finite(minutes,20,180,s.minutes)),estimated=Math.ceil(planTime(tasks)/60);
 if(estimated>m)return {error:'Allow at least '+estimated+' minutes for this complete assessment, including rests.'};
 return {plan:{policy:'fixed-assessment',gym:clone(g),intent:'assess',requested:'assess',minutes:m,mode:'normal',tasks,protocol:clone(a),protocolDeviated:false,estimated,reasons:['The individually timed warm-up is a new assessment protocol; compare only results using this version. Repeat the exact saved setup, order, warm-up and rests. This replaces the demanding part of a visit; do not add a second hard session.',ASSESSMENTS[a.kind].desc,'Stop when unsafe or painful. A changed or interrupted test remains in history but is not used for comparison.']}};
}
function recordForce(s,profileId,{value,date,confirmed=false,now=new Date()}={}){
 const a=normalAssessment(s.assessmentProfiles?.find(x=>x.id===profileId)),g=a&&s.gyms.find(x=>x.id===a.gymId),v=Number(value),d=new Date(date);
 if(assessmentEligibility(s,a,g)||a.kind!=='force'||active(s)||!confirmed||!Number.isFinite(v)||v<=0||v>5000||!Number.isFinite(+d)||+d>+now)return null;
 // Actual externally administered effort is deliberately counted as demanding exposure.
 return {id:id(),date:d.toISOString(),finishedAt:d.toISOString(),gym:clone(g),intent:'external',mode:'external',ended:true,minutes:0,estimated:0,tasks:[],notes:'External measured finger force',externalHard:true,recovery:'unknown',protocol:clone(a),externalForce:v,protocolConfirmed:true};
}
function assessmentResult(x){
 const a=normalAssessment(x.protocol);if(!a||!assessmentMatches(a,x.gym))return null;
 let result={date:x.date,session:x.id,protocol:a,key:assessmentKey(a),kind:a.kind,value:null,secondary:'',comparable:false,reason:'Incomplete assessment'};
 if(a.kind==='force'){
  if(x.mode==='external'&&x.ended&&Number.isFinite(x.externalForce)&&x.externalForce>0&&x.externalForce<=5000)result.value=x.externalForce;
 }else{
  let t=x.tasks.find(t=>t.variant==='bench_'+a.kind),warmup=x.tasks.find(t=>t.variant==='warm');
  if(!t)return result;
  let work=t.logs.filter(z=>z.kind==='work'&&z.recorded),expected=t.steps.map((z,i)=>z.kind==='work'?i:null).filter(z=>z!==null),valid=work.length===ASSESSMENTS[a.kind].n&&expected.length===work.length&&expected.every((i,j)=>work[j].step===i);
  valid=valid&&work.every(z=>['fixed','technique','dynamic'].includes(a.kind)?['complete','miss','partial'].includes(z.outcome):Number.isInteger(z.actual)&&z.actual>=1&&z.actual<=(a.kind==='endurance'?180:7)&&Number.isInteger(z.effort)&&z.effort>=0&&z.effort<=10);
  const sends=work.filter(z=>z.outcome==='complete').length;
  if(a.kind==='technique'){result.secondary=sends+'/'+work.length+' completed';if(valid&&sends===2&&work.every(z=>Number.isInteger(z.corrections)&&z.corrections>=0&&z.corrections<=300))result.value=work.reduce((n,z)=>n+z.corrections,0);}
  else if(valid&&['fixed','dynamic'].includes(a.kind))result.value=sends;
  else if(valid){result.value=work.reduce((n,z)=>n+z.actual,0);result.secondary='Peak reported '+(a.kind==='endurance'?'pump':'effort')+': '+Math.max(...work.map(z=>z.effort))+'/10';}
  if(x.mode!=='normal'||!valid||t.status!=='done'||!warmup||warmup.status!=='done'||warmup.archive.length||t.archive.length||!warmup.steps.every((z,i)=>z.kind!=='work'||warmup.logs.some(l=>l.step===i&&l.recorded&&l.actual>=z.target))||t.summary?.quality==='poor'||!['good','fair'].includes(t.summary?.quality))return result;
 }
 if(!x.ended||result.value===null)return result;
 if(['finger','endurance'].includes(a.kind)&&x.tasks.find(t=>t.variant==='bench_'+a.kind)?.logs.some(z=>z.recorded&&z.effort>(a.kind==='finger'?6:4))){result.reason='Effort exceeded the moderate test conditions';return result;}
 if(!x.protocolConfirmed||x.protocolDeviated){result.reason='Setup, rest or sequence not confirmed';return result;}
 if(x.recovery!=='normal'){result.reason=x.recovery==='poor'?'Poor recovery reported':'Recovery not yet recorded';return result;}
 result.comparable=true;result.reason='Matched protocol';return result;
}
function assessmentComparisons(s,g,now=new Date()){
 const groups=new Map();
 for(const x of s.sessions.filter(x=>x.ended&&+new Date(x.finishedAt||x.date)<=+now&&gymMatch(x,g)).sort((a,b)=>a.date.localeCompare(b.date))){
  let r=assessmentResult(x);if(!r)continue;let group=groups.get(r.key)||{protocol:r.protocol,records:[]};group.records.push(r);groups.set(r.key,group);
 }
 // At least two separate assessment days; no same-day repetitions as independent retests.
 return [...groups.values()].map(group=>{const records=group.records,latest=records.at(-1),usable=records.filter(r=>r.comparable),a=usable.at(-1),b=a&&usable.filter(r=>localDate(new Date(r.date))!==localDate(new Date(a.date))).at(-1);
 return {...group,latest,comparison:a&&b?{latest:a,prior:b,delta:a.value-b.value}:null};});
}
// Checkpoints use fixed four-calendar-week blocks within the existing 12-week roadmap.
// All results are derived from actual saved work, never forecast sessions.
function reviewPeriod(s,date,now=new Date()){
 date=date??localDate(now);
 const info=cycleInfo(s,date,now),index=Math.max(0,Math.floor(daysBetween(info.anchor,date)/28));
 const start=localDate(addDays(info.anchor,index*28)),next=localDate(addDays(start,28));
 return {number:index+1,start:start<info.start?info.start:start,end:localDate(addDays(next,-1)),next,index,anchor:info.anchor,planStart:info.start};
}
function recoveryReview(s,now=new Date()){
 const ordered=s.sessions.filter(x=>x.ended&&x.mode!=='rest'&&(x.externalHard||x.mode==='external'||x.tasks.some(t=>completedWork(t).length)))
  .filter(x=>{let time=+new Date(x.finishedAt||x.date);return time<=+now&&time>=+now-14*DAY;})
  .sort((a,b)=>new Date(a.finishedAt||a.date)-new Date(b.finishedAt||b.date));
 const byDay=new Map();
 for(const x of ordered){const d=localDate(new Date(x.finishedAt||x.date)),v=x.recovery==='poor'?'poor':x.recovery==='normal'?'normal':'unknown';let prior=byDay.get(d);byDay.set(d,prior==='poor'||v==='poor'?'poor':prior==='unknown'||v==='unknown'?'unknown':v);}
 const days=[...byDay.values()],lastPoor=days.lastIndexOf('poor'),poor=days.filter(v=>v==='poor').length,normalAfter=lastPoor<0?0:days.slice(lastPoor+1).filter(v=>v==='normal').length;
 const latest=ordered.at(-1),acute=latest?.recovery==='poor'&&+now-new Date(latest.finishedAt||latest.date)<2*DAY;
 return {poor,normalAfter,unknown:days.filter(v=>v==='unknown').length,repeat:poor>=2&&normalAfter<2,acute:!!acute};
}
function reviewTraining(s,g,now=new Date()){
 const period=reviewPeriod(s,localDate(now),now),evidence=onWallEvidence(s,g,now),today=localDate(now);
 const before=(offset)=>localDate(addDays(period.anchor,(period.index+offset)*28));
 const range=(offset)=>({from:[before(offset),period.planStart].sort().at(-1),to:before(offset+1)});
 const currentRange={from:period.start,to:localDate(addDays(today,1))},lastRange=range(-1),priorRange=range(-2);
 // Only first encounters on ordinary sessions, no archived attempts or known poor recovery.
 // Current grade is intentional; historical reviews are reconstructed for that same grade, not converted.
 const samples=evidence.samples.filter(r=>r.grade===g.working&&r.mode==='normal'&&r.recovery!=='poor'&&r.quality!=='poor'&&+new Date(r.finishedAt)<=+now);
 const inRange=(r,a)=>localDate(new Date(r.date))>=a.from&&localDate(new Date(r.date))<a.to&&localDate(new Date(r.finishedAt))<a.to;
 const sample=(a,style)=>{const rows=samples.filter(r=>inRange(r,a)&&(!style||r.style===style));return {n:rows.length,sends:rows.filter(r=>r.outcome==='complete').length,visits:new Set(rows.map(r=>localDate(new Date(r.date)))).size};};
 const current=sample(currentRange),currentStyles=Object.keys(STYLES).map(style=>({style,...sample(currentRange,style)})).filter(x=>x.n),last=period.index?sample(lastRange):null,prior=period.index>=2?sample(priorRange):null;
 const styles=Object.keys(STYLES).map(style=>{
  const a=sample(lastRange,style),b=sample(priorRange,style);
  const comparable=style!=='other'&&period.index>=2&&a.n>=4&&b.n>=4&&a.visits>=2&&b.visits>=2;
  const delta=comparable?a.sends/a.n-b.sends/b.n:null;
  return {style,last:a,prior:b,comparable,delta,signal:!comparable?'insufficient':delta>=.25?'higher':delta<=-.25?'lower':'similar'};
 }).filter(r=>r.last.n||r.prior.n);
 // Strength is a supporting dose observation, not a climbing grade or maximal-strength result.
 const strength=new Map();
 for(const x of s.sessions){
  if(!x.ended||x.mode!=='normal'||x.recovery!=='normal'||!gymMatch(x,g)||+new Date(x.finishedAt||x.date)>+now)continue;
  for(const t of x.tasks){
   if(t.kind!=='strength'||t.status!=='done'||t.archive.length||!t.setup||t.summary?.quality!=='good'||t.summary?.outcome!=='pass'||!t.summary.complete||!Number.isFinite(t.summary.actual))continue;
   const key=JSON.stringify([t.variant,t.context,t.setup,t.summary.n,t.unit]),r={date:x.date,finishedAt:x.finishedAt||x.date,actual:t.summary.actual,session:x.id,name:t.name};
   let rows=strength.get(key)||[];rows.push(r);strength.set(key,rows);
  }
 }
 const doseGains=[];
 if(period.index>=2)for(const rows of strength.values()){
  const a=rows.filter(r=>inRange(r,lastRange)),b=rows.filter(r=>inRange(r,priorRange));
  if(new Set(a.map(r=>localDate(new Date(r.date)))).size>=2&&new Set(b.map(r=>localDate(new Date(r.date)))).size>=2&&Math.min(...a.map(r=>r.actual))>Math.max(...b.map(r=>r.actual)))doseGains.push(a[0].name);
 }
 const comparable=styles.filter(r=>r.comparable),higher=comparable.filter(r=>r.signal==='higher'),lower=comparable.filter(r=>r.signal==='lower'),recovery=recoveryReview(s,now);
 let action='collect',title='Collect comparable climbing results',reason='Record unfamiliar problems at the same working grade and wall styles across visits. No progression decision from missing data.',focusStyle='';
 if(!g.working||!g.comfort){title='Confirm your gym grades';reason='Set your comfortable and working grade before evaluating changes.';}
 else if(!period.index){title='Establish your climbing baseline';reason='Use the first four-week block to record actual climbing, including unfamiliar problems and recovery.';}
 else if(comparable.length){
  if(lower.length){let weakest=lower.filter(r=>r.style!=='other').sort((a,b)=>a.delta-b.delta)[0];action='terrain';focusStyle=weakest?.style||'';title=focusStyle?'Review '+STYLES[focusStyle].toLowerCase()+' climbing':'Review movement and problem selection';reason='First-attempt completion was lower in at least one comparable style. Practise that style where suitable, then reassess on unfamiliar problems; the different problem sets may explain the change.';}
  else if(higher.length>=2){action='progress';title='Review climbing difficulty';reason='Observed first-attempt completion was higher in at least two comparable styles. Review difficulty only if current results and recovery also support it; no automatic grade change.';}
  else if(higher.length===1){action='varied';title='Keep varied climbing practice';reason='One style showed higher observed completion. Keep other styles in rotation and gather more comparable results.';}
  else{action='transfer';title='Review on-wall movement and transfer';reason='No clear increase in comparable first-attempt samples. Practise movement on the wall and reassess before increasing supplementary exercise.';}
  if(doseGains.length&&action==='transfer'){reason+=' Logged strength doses increased on matching setups, but climbing results did not show a clear increase.';}
 }
 // Familiar fixed checks complement generalisation to unfamiliar problems. They never establish a grade.
 const recentFixed=assessmentComparisons(s,g,now).filter(z=>z.protocol.kind==='fixed'&&z.comparison&&+now-new Date(z.comparison.latest.date)<=28*DAY&&+now-new Date(z.comparison.prior.date)<=56*DAY);
 const fixedConflict=recentFixed.some(z=>z.comparison.delta<0),fixedGains=recentFixed.some(z=>z.comparison.delta>0);
 if(action==='progress'&&fixedConflict){action='varied';title='Review mixed climbing evidence';reason+=' A recent familiar fixed check showed fewer completions. Repeat comparable checks before considering difficulty changes.';}
 else if(action==='transfer'&&fixedGains)reason+=' A familiar fixed set improved while unfamiliar results were similar; check transfer to new problems.';
 else if(action==='collect'&&fixedGains)reason+=' A familiar set improved, but unfamiliar results are still needed to evaluate wider climbing ability.';
 if(recovery.repeat||recovery.acute){action='recovery';title='Prioritise recovery';reason=recovery.repeat?'Unusual fatigue or soreness was logged on multiple recent days, without two later normally recovered days. Use shorter, easier training and check recovery again.':'Unusual fatigue or soreness was logged recently. Confirm recovery before demanding training.';focusStyle='';}
 const coverage=Object.fromEntries(Object.keys(CAP).map(k=>[k,0]));
 const sessions=s.sessions.filter(x=>x.ended&&gymMatch(x,g)&&inRange({date:x.date,finishedAt:x.finishedAt||x.date},currentRange)&&+new Date(x.finishedAt||x.date)<=+now);
 for(const x of sessions){let hit=new Set();for(const t of x.tasks)if(completedWork(t).length)for(const k of t.caps||[])if(Object.hasOwn(coverage,k))hit.add(k);for(const k of hit)coverage[k]++;}
 return {period,current,currentStyles,last,prior,lastRange,priorRange,styles,action,title,reason,focusStyle,recovery,fixedConflict,doseGains:[...new Set(doseGains)],coverage,focus:evidence.focus};
}
function actualFor(s,date){return s.sessions.filter(x=>localDate(new Date(x.date))===date);}
function actualHard(x){return !!(x.externalHard||x.tasks.some(t=>t.hard&&(completedWork(t).length||t.exposureUncertain)));}
function actualLabel(xs){if(xs.some(x=>!x.ended))return 'In progress';if(xs.some(x=>x.mode==='external'||x.tasks.some(t=>completedWork(t).length)))return 'Logged';if(xs.some(x=>x.mode==='rest'))return 'Rest logged';return 'Ended · no work logged';}
function nominalFor(s,phase,index,count,week,g){
 if(phase.from===7)return 'recovery';
 const reported=g?.bridge===true&&g.equipment.includes('wall')&&['intermediate','experienced'].includes(s.profile.experience)&&g.comfort&&g.working&&g.project&&g.grades.indexOf(g.project)>g.grades.indexOf(g.working);
 if(reported){
  if(index===0)return count===1&&week%3===0?'aero':'limit';
  if(index===1)return count===2&&week%3===0?'mixed':'aero';
  if(index===2){
   if([4,8,12].includes(week))return 'assess';
   if(s.profile.priority==='endurance'||week===10)return 'power';
   if(s.profile.priority==='dynamic'||[3,6].includes(week))return 'dynamic';
   return 'limit';
  }
  return index===3?'mixed':'recovery';
 }
 if([4,8,12].includes(week)&&index===0)return 'assess';
 const p=s.profile.priority,seq=phase.sequence.slice();if(phase.from===1&&week===1&&count>=3)seq[2]='assess';if(phase.from===11&&week===11)seq[0]='assess';
 if(count===1)return week===1||week===11?'assess':week%2===0&&p!=='endurance'?'limit':week%3===0?'aero':'mixed';
 if(count===2&&phase.from===1)return [week===1?'assess':week===2?'limit':'mixed','aero'][index%2];
 if(count===2&&phase.from===11)return [week===11?'assess':'mixed','aero'][index%2];
 if(p==='endurance'&&count>2&&phase.from!==1&&phase.from!==11)seq[2]='power';
 if(p==='dynamic'&&count>2&&phase.from!==11&&!(phase.from===1&&week===1))seq[2]='dynamic';
 return seq[index%seq.length];
}
// Forecast only session objectives and dates. Never insert fake efforts into session history.
// Preview doses using current actual data; the day-of session is always regenerated.
function calendarRows(s,{now=new Date(),from=localDate(weekStart(now)),to}={}){
 const first=parseDay(from);if(!first)return [];const last=to?parseDay(to):addDays(first,6);if(!last||+last<+first||daysBetween(from,localDate(last))>370)return [];
 const today=localDate(now),sch=normalSchedule(s.schedule,s,now),out=[],actual=new Map();if(Math.abs(daysBetween(today,from))>730||Math.abs(daysBetween(today,localDate(last)))>730)return [];
 for(const x of s.sessions){let d=localDate(new Date(x.date));if(!actual.has(d))actual.set(d,[]);actual.get(d).push(x);}
 // Include prior week for spacing across week boundaries. Actual past days fully replace forecasts.
 let start=addDays(weekStart(+first<+now?first:now),-7),lastHard='',hardThisWeek=0,slotIndex=0,hardDates=[],missedProjects=new Set();
 let latest=s.sessions.filter(x=>x.ended&&x.mode!=='rest'&&+new Date(x.date)<=+now).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
 let poor=latest?.recovery==='poor'&&+now-+new Date(latest.finishedAt||latest.date)<7*DAY;
 const recovery=recoveryReview(s,now),reviewCache=new Map();
 const reducing=new Set(trend(s,now).filter(t=>t.status==='Review recovery or dose'&&+new Date(t.last.date)<=+now&&+now-+new Date(t.last.date)<14*DAY).map(t=>t.last.variant==='assessment'?'assess':t.last.variant));
 const eligible=(date)=>date>=sch.start&&(sch.overrides[date]?sch.overrides[date].rest!==true:s.days.includes(parseDay(date).getDay()));
 for(let d=start;+d<=+last;d=addDays(d,1)){
  let date=localDate(d),info=cycleInfo(s,date,now),xs=actual.get(date)||[],o=sch.overrides[date],planned=eligible(date),count=0;
  if(d.getDay()===1||localDate(d)===localDate(start)){hardThisWeek=0;slotIndex=0;missedProjects.clear();}
  const week=weekStart(d);for(let j=0;j<7;j++)if(eligible(localDate(addDays(week,j))))count++;
  const g=gymOf(s,o?.gymId);const nominal=planned?(o?.intent||nominalFor(s,info.phase,slotIndex,Math.max(1,count),info.week,g)):null;if(planned)slotIndex++;let minutes=planned?(o?.minutes|| (info.phase.from===7?Math.max(20,Math.round(s.minutes*.7/5)*5):s.minutes)):0;
  let intent=nominal,reasons=[];
  if(g.bridge&&planned&&!xs.length&&date<today&&nominal==='limit')missedProjects.add(g.id);
  if(g.bridge&&missedProjects.has(g.id)&&date===today&&planned&&!xs.length&&!o&&info.phase.from!==7&&['aero','mixed'].includes(intent)&&trainingBalance(s,g,now).rows.find(r=>r.key==='project')?.count===0&&!hardRecent(s,now)&&trainingCoverage(s,now).hard<2){intent='limit';reasons.push('A project day was missed earlier this week. Use this recovered visit for project work instead of adding another visit.');}
  if(planned&&date>=today&&g.equipment.includes('wall')){
   if(!reviewCache.has(g.id))reviewCache.set(g.id,reviewTraining(s,g,now));
   const review=reviewCache.get(g.id);
   if(nominal==='assess'&&[4,8,12].includes(info.week))reasons.push('Four-week checkpoint: compare actual unfamiliar problems at matching grade and wall styles.');
   if(!o&&daysBetween(today,date)<=27&&review.action==='terrain'&&['mixed','limit'].includes(intent)&&review.focusStyle)reasons.push('Cycle review suggests deliberate practice on '+STYLES[review.focusStyle].toLowerCase()+' where suitable.');
  }
  if(planned&&date>=today&&recovery.repeat&&daysBetween(today,date)<=2){minutes=Math.max(20,Math.min(minutes,Math.round(s.minutes*.7/5)*5));if(g.equipment.includes('wall'))intent='recovery';reasons.push('Repeated poor recovery: use a shorter, easier visit and reassess.');}
  if(planned&&!g.equipment.includes('wall')){if(intent!=='home')reasons.push('No climbing wall at this location.');intent='home';}
  else if(planned&&(!g.comfort||!g.working)){if(intent!=='recovery'){intent='calibrate';reasons.push('Confirm your comfortable and working grades first.');}}
  else if(planned&&HARD_INTENTS.has(intent)&&['unknown','new'].includes(s.profile.experience)){intent='mixed';reasons.push('Start with manageable climbing while experience is assessed.');}
  if(planned&&g.equipment.includes('wall')&&info.phase.from===7&&HARD_INTENTS.has(intent)){intent='recovery';reasons.push('Reduced-load week: reserve harder climbing for a later visit.');}
  if(planned&&date>=today&&daysBetween(today,date)<=7&&reducing.has(intent)&&HARD_INTENTS.has(intent)){reasons.push('Repeated comparable results suggest reviewing this dose. Use manageable technique work before reassessing.');intent='mixed';}
  if(planned&&date>=today&&poor&&daysBetween(today,date)<=2&&intent!=='recovery'&&g.equipment.includes('wall')){intent='recovery';reasons.push('Recent unusual fatigue or soreness was logged. Confirm recovery before harder work.');}
  if(planned&&HARD_INTENTS.has(intent)&&((lastHard&&daysBetween(lastHard,date)<2)||hardThisWeek>=2||hardDates.filter(x=>daysBetween(x,date)<7).length>=2||(date===today&&trainingCoverage(s,now).hard>=2))){intent='mixed';reasons.push('Hard climbing is separated from other demanding days; review readiness on the day.');}
  if(xs.some(actualHard)){lastHard=date;hardThisWeek++;hardDates.push(date);}
  else if(date>=today&&!xs.length&&planned&&HARD_INTENTS.has(intent)){lastHard=date;hardThisWeek++;hardDates.push(date);}
  let status=xs.length?actualLabel(xs):date<sch.start?'Before plan':date<today?(planned?'Not logged':'Rest'):(planned?'Planned':'Rest');
  if(date>=from)out.push({date,planned,nominal,intent,minutes,gymId:g.id,gymName:g.name,status,override:!!o,reasons,actual:xs.map(x=>({id:x.id,intent:x.intent,mode:x.mode,ended:x.ended})),cycle:info.cycle,week:info.week,phase:g.bridge&&info.phase.from===1?'Project movement & volume':info.phase.name,light:info.phase.from===7||date>=today&&(poor||recovery.repeat)&&daysBetween(today,date)<=2});
 }
 return out;
}
function dayPlan(s,date,now=new Date()){date=date??localDate(now);return calendarRows(s,{from:date,to:date,now})[0];}
function setDay(s,date,value,now=new Date()){
 if(!parseDay(date)||date<localDate(now)||actualFor(s,date).length)return false;
 s.schedule=normalSchedule(s.schedule,s,now);
 if(value===null){delete s.schedule.overrides[date];return true;}
 if(value?.rest===true){s.schedule.overrides[date]={rest:true};return true;}
 if(!manualIntent(value?.intent)||!Number.isFinite(+value.minutes)||+value.minutes<20||+value.minutes>180||!s.gyms.some(g=>g.id===value.gymId))return false;
 s.schedule.overrides[date]={intent:value.intent,minutes:Math.round(+value.minutes),gymId:value.gymId};return true;
}
function moveDay(s,from,to,now=new Date()){
 const today=localDate(now);if(!parseDay(from)||!parseDay(to)||from===to||from<today||to<today||actualFor(s,from).length||actualFor(s,to).length)return false;
 let a=dayPlan(s,from,now),b=dayPlan(s,to,now);if(!a?.planned||!b||b.planned)return false;
 return setDay(s,to,{intent:a.nominal,minutes:a.minutes,gymId:a.gymId},now)&&setDay(s,from,{rest:true},now);
}
function forecastSession(s,row,now=new Date()){if(!row?.planned||row.date<localDate(now)||row.actual.length)return null;let when=row.date===localDate(now)?now:parseDay(row.date);return createPlan(s,{gymId:row.gymId,minutes:row.minutes,intent:row.intent,now:when,asOf:now,readiness:row.light?'tired':'normal'});}
function intentFor(s,g,now,pref){if(pref&&Object.hasOwn(INTENTS,pref))return pref;if(g.bridge===true&&g.equipment.includes('wall')&&['intermediate','experienced'].includes(s.profile.experience)&&trainingCoverage(s,now).project===0&&!hardRecent(s,now))return 'limit';let n=s.days.length,w=inWeek(s.sessions,now).filter(x=>x.mode!=='rest'&&x.tasks.some(t=>completedWork(t).length)).length;let cv=exposure(s,now,14),special=cv.power.sessions<=cv.dynamic.sessions?'power':'dynamic';let sequence=n<=2?['mixed','aero']:n===3?['mixed','aero',special]:['limit','aero',special,'mixed'];if(s.profile.priority==='endurance'&&n>2)sequence=['aero','mixed','power','limit'];if(s.profile.priority==='dynamic'&&n>2)sequence=['dynamic','aero','mixed','limit'];return sequence[w%sequence.length];}
function createPlan(s,{gymId,minutes,readiness='normal',intent='',now=new Date(),asOf=now}={}){
 let g=gymOf(s,gymId),m=Math.round(finite(minutes,20,180,s.minutes)),requested=intentFor(s,g,now,intent),chosen=requested,reasons=[],hasWall=g.equipment.includes('wall'),recent=hardRecent(s,now),light=readiness==='tired'||readiness==='unknown',unfamiliar=!g.comfort||!g.working;
 const review=reviewTraining(s,g,asOf),recovery=review.recovery,nearTerm=+now-+asOf<=2*DAY,recentHardDays=trainingCoverage(s,now).hard;
 const reduced=cycleInfo(s,localDate(now),now);
 if(!reduced.before&&reduced.phase.from===7){light=true;m=Math.max(20,Math.min(m,Math.round(s.minutes*.7/5)*5));reasons.push('Reduced-load week: use a shorter, easier visit.');}
 if(nearTerm&&(recovery.repeat||recovery.acute)){light=true;reasons.push(review.reason);if(recovery.repeat)m=Math.max(20,Math.min(m,Math.round(s.minutes*.7/5)*5));}
 const latest=s.sessions.filter(x=>x.ended&&+new Date(x.date)<=+asOf&&x.mode!=='rest'&&(x.externalHard||x.tasks.some(t=>completedWork(t).length))).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);if(latest&&+asOf-+new Date(latest.date)>14*DAY){light=true;reasons.push('More than two weeks since recorded training: return with a shorter, easier session.');}
 if(readiness==='pain')return {gym:clone(g),intent:'recovery',requested,minutes:m,mode:'rest',tasks:[],reasons:['Do not load a painful area. Rest and seek assessment for significant or persistent pain.'],estimated:0};
 if(!hasWall){chosen='home';reasons.push('Climbing wall unavailable; using available general strength exercises.');}
 else if(unfamiliar){chosen='calibrate';reasons.push('No working and comfortable grades confirmed at this gym; begin with familiarisation.');}
 else if(light||recent&&HARD_INTENTS.has(chosen)){chosen='recovery';reasons.push(light?'Readiness is uncertain or low; use a lower-load session.':'A demanding climbing exposure was recorded within 48 hours; hard climbing is deferred.');}
 else if(['unknown','new'].includes(s.profile.experience)&&HARD_INTENTS.has(chosen)){chosen='calibrate';reasons.push('Training experience is unconfirmed; use manageable climbing until assessed.');}
 if(hasWall&&HARD_INTENTS.has(chosen)&&recentHardDays>=2){chosen='mixed';reasons.push('Two demanding days were recorded in the past seven days. Keep this visit moderate; no additional hard work.');}
 if(hasWall&&chosen==='home'){chosen=light?'recovery':'mixed';reasons.push('This gym has a climbing wall; choose a home profile for strength-only training.');}
 if(chosen==='limit'&&m<35&&g.bridge===true){chosen='mixed';reasons.push('Use this short visit for moderate climbing; save projects for a visit with room for progressive warm-up and full recovery.');}
 if(chosen==='recovery')light=true;
 let tasks=[warm(g,!hasWall)],deferred=[],cov=exposure(s,asOf),missing=[];
 const cooldown=fingerCooldown();
 const withFinisher=ts=>[...ts.filter(t=>!endLoadTask(t)),...ts.filter(endLoadTask),cooldown];
 const finishTime=ts=>planTime(withFinisher(ts));
 const fingerState=fingerReadiness(s,g,asOf),weekly=fingerState.coverage,longCoverage=trainingCoverage(s,asOf,14);
 const fingerDue=fingerState.eligible&&!light&&!recent&&!unfamiliar&&weekly.fingerStrength<fingerState.target&&weekly.hard<2&&recentHardDays<2&&m>=75;
 let fingerPlanned=false,hardClimbBudgetOffset=0,projectFirst=false;
 // An added strength block on a mixed day must not pre-empt the next hard session.
 const tomorrow=localDate(addDays(now,1)),tomorrowPlanned=s.schedule?.overrides?.[tomorrow]?s.schedule.overrides[tomorrow].rest!==true:s.days.includes(addDays(now,1).getDay());
 if(fingerDue&&hasWall&&chosen==='mixed'&&weekly.hardClimbing>0&&!tomorrowPlanned){
  const ft=fingerDose(s,g,'finger',asOf),prep=fingerPreparation();
  if(finishTime([...tasks,prep,ft])+15*60<=m*60){tasks.push(prep,ft);fingerPlanned=true;reasons.push('Moderate wall practice comes first; dedicated finger strength closes the visit only if grip has recovered. This counts as a demanding finger day.');}
 }
 const can=t=>!!t&&finishTime([...tasks,t])<=m*60;
 const append=t=>{if(!t)return false;if(can(t)){tasks.push(t);return true;}deferred.push(t.name);return false;};
 // Reserve time for the primary climbing block before optionally adding a preceding drill.
 const reviewTransfer=review.action==='transfer'&&!light;
 const skillKinds=['calibration','technique','footwork','beta','tension','volume','transfer','coordination','efficiency'];
 const evidence=hasWall?onWallEvidence(s,g,asOf):null,focus=evidence?.focus,focusSpec=focus?FOCUS_DRILLS[focus.limiter]:null;
 if(!light&&hasWall&&review.period.index&&['terrain','transfer','varied','progress'].includes(review.action)&&!['calibrate','recovery'].includes(chosen))reasons.push('Four-week review: '+review.reason);
 if(evidence?.review.ready&&!review.fixedConflict&&!light&&!['calibrate','recovery'].includes(chosen))reasons.push('Recent unfamiliar working-grade results support reviewing the next suitable grade. Compare on a recovered day; do not automatically increase difficulty.');
 if(focusSpec&&!light&&!['calibrate','recovery'].includes(chosen))reasons.push('Recent climbing observations: '+LIMITERS[focus.limiter]+' on '+focus.count+' distinct unfinished problems across '+focus.sessions+' sessions. Practise this movement cue and check whether it transfers; this is a reported limitation, not a diagnosis.');
 const gap=gradeGap(s,g,asOf),bridge=hasWall&&!light&&['intermediate','experienced'].includes(s.profile.experience)&&gap.active;
 if(bridge&&!['calibrate','recovery','home'].includes(chosen))reasons.push('Your working grade is manageable based on your reported ability or logged performance. Keep '+g.working+' for deliberate volume and comparable checks; prioritise controlled '+g.project+' links without automatically raising your grade.'+(gap.styles.length?' First-attempt success is especially frequent on '+gap.styles.map(z=>STYLES[z]).join(', ')+'.':''));
 let skillBudget=light?4:['unknown','new'].includes(s.profile.experience)?5:s.profile.experience==='experienced'?10:8,skillUsed=0;
 let priorSkill=s.sessions.filter(x=>x.ended&&x.policy==='climbing-first'&&gymMatch(x,g)&&x.mode==='normal'&&+new Date(x.date)<=+asOf&&x.tasks.some(t=>skillKinds.includes(t.variant))).sort((a,b)=>a.date.localeCompare(b.date)).map(x=>{let ts=x.tasks.filter(t=>skillKinds.includes(t.variant));return {n:ts.reduce((v,t)=>v+t.logs.filter(l=>l.kind==='work'&&l.recorded).length,0),ok:x.recovery==='normal'&&ts.every(t=>t.status==='done'&&t.summary?.quality==='good'&&!t.archive.length&&t.logs.filter(l=>l.kind==='work'&&l.recorded).length===t.n)};});
 if(bridge&&chosen==='mixed')skillBudget=Math.min(12,skillBudget+(m>=100?4:2));
 const priorMixed=s.sessions.filter(x=>x.ended&&x.intent==='mixed'&&x.mode==='normal'&&gymMatch(x,g)&&x.gym.working===g.working&&x.gym.comfort===g.comfort&&x.gym.project===g.project&&+new Date(x.date)<=+asOf&&+asOf-new Date(x.date)<=28*DAY).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
 const easyMixed=!light&&!recent&&chosen==='mixed'&&['intermediate','experienced'].includes(s.profile.experience)&&priorMixed?.challenge==='easy'&&priorMixed.recovery==='normal'&&priorMixed.tasks.filter(t=>skillKinds.includes(t.variant)).every(t=>t.status==='done'&&t.summary?.quality==='good'&&t.summary.complete&&!t.archive.length)&&priorMixed.tasks.some(t=>t.variant==='volume'&&t.status==='done'&&t.summary?.quality==='good'&&t.summary.complete&&!t.archive.length&&t.summary.sends===t.n);
 if(easyMixed&&m>=90){skillBudget=Math.min(12,skillBudget+1);reasons.push('Your previous comparable mixed session was reported too easy and recovery was normal. Aim for one more moderate main-block attempt if time and recorded skill volume permit.');}
 let sa=priorSkill.at(-1),sb=priorSkill.at(-2);
 if(!light&&sa){if(!sa.ok&&sa.n>0)skillBudget=Math.max(3,Math.min(skillBudget,sa.n));else if(sa.ok&&sb?.ok&&sa.n===sb.n)skillBudget=Math.min(12,Math.max(skillBudget,sa.n+1));}
 const drill=(kind,n)=>{let t=climb(s,g,kind,n);
 if(t&&bridge&&kind==='volume'){
  t.name='Challenging '+g.working+' practice';t.suggestedGrade=g.working;
  const styles=['a sloper problem with secure feet','a pinch problem with secure feet',g.equipment.includes('overhang')?'a manageable overhang with large holds':'a vertical balance problem','a comfortable edge problem without hard crimping','a problem requiring deliberate hip positioning','a different problem using a less-practised movement'];
  t.steps.filter(z=>z.kind==='work').forEach((z,i)=>{z.text='Choose one '+g.working+' problem, preferably '+styles[i%styles.length]+' if suitable holds and landings are available. Read the crux from the floor.\nMake one controlled attempt at about 5–6/10 effort. Use feet and hip positioning before pulling harder. If your grip is tired, choose large holds and a lower grade.\nIf the problem is easy, select a more demanding style next time; if it is too hard, step down and choose an easier problem. Rest fully.';});
 }
 if(t&&bridge&&kind==='project'){
  const tasks=['Select one '+g.project+' problem. From a safe accessible start, identify the crux. Attempt one safely accessible move or a short sequence.','Return to the same move. Change exactly one thing (foot position, hip angle, hand orientation or timing). Try once.','If the move was controlled, try linking one adjacent move. Otherwise practise one safely accessible move with a different sequence.','Link two or three connected moves if controlled. If you cannot link them, return to one manageable move and refine the beta.','Try the best controlled sequence again, or choose a second suitable project only if fresh. Avoid repeated uncontrolled falls.','Try a longer link from a safe start only if the previous moves were controlled. Stop if quality declines.'];
  t.steps.filter(z=>z.kind==='work').forEach((z,i)=>{z.text=tasks[Math.min(i,tasks.length-1)]+'\nOne attempt only. Use legal, safely reachable starts, clear landings and no forced catches. Record the longest controlled link (even one move) and the result. Stop before control deteriorates; take the full recovery.';});
 }


 if(t&&!light&&review.action==='terrain'&&review.focusStyle&&['volume','limit'].includes(kind)&&['slab','vertical','overhang','roof'].includes(review.focusStyle)){const terrain=review.focusStyle;if((terrain!=='slab'||g.equipment.includes('slab'))&&(!['overhang','roof'].includes(terrain)||g.equipment.includes('overhang'))){const work=t.steps.filter(z=>z.kind==='work');work.forEach((z,i)=>{z.text+=i<(work.length>=4?2:1)?' For this attempt, choose a '+STYLES[terrain].toLowerCase()+' problem if suitable holds and safe landings are available.':' For this attempt, choose a different wall style if available, keeping the same effort target.';});}}
 if(t&&kind==='transfer'&&focusSpec&&!light){t.name='Apply the focus on a different problem';for(const z of t.steps)if(z.kind==='work')z.text+=' '+focusSpec.cue;}else if(t&&kind==='transfer'&&reviewTransfer){for(const z of t.steps)if(z.kind==='work')z.text+=' Select one movement you practised today and deliberately use it on this problem; notice whether control or sequence improves.';}return t;};
 function fitMain(kind,n){for(let k=n;k>=1;k--){let t=drill(kind,k);if(can(t))return t;}return null;}
 function addFit(kind,n,min=1){if(skillKinds.includes(kind))n=Math.min(n,skillBudget-skillUsed);for(let k=n;k>=min;k--){let t=drill(kind,k);if(can(t)){tasks.push(t);if(skillKinds.includes(kind))skillUsed+=k;return true;}}return false;}
 function beforeMain(pre,main){let n=Math.min(skillBudget-skillUsed-(main&&skillKinds.includes(main.variant)?main.n:0),m>=75?3:2);if(n<1)return false;let x=drill(pre,n);if(main&&finishTime([...tasks,x,main])<=m*60){tasks.push(x);skillUsed+=n;return true;}return false;}
 if(hasWall){
  if(chosen==='calibrate'){
   addFit('calibration',m>=60?4:3);
   if(!light&&m>=35)addFit('footwork',m>=75?4:2,2);
   if(!light&&m>=60)addFit('beta',3,2);
  }else if(chosen==='recovery'){
   addFit('technique',m>=50?4:2);
   if(m>=50)addFit('footwork',2,2);
  }else if(chosen==='mixed'){
   let main=fitMain('volume',Math.min(skillBudget,m>=60?(bridge&&m>=100?8:bridge&&m>=90?6:4)+(easyMixed&&m>=90?1:0):2));if(main){beforeMain(focusSpec?.kind||'beta',main);if(can(main)){tasks.push(main);skillUsed+=main.n;}}
   addFit(focusSpec||reviewTransfer?'transfer':'footwork',m>=60?3:2,1);
   if(m>=65)addFit('tension',3,2);
   if(m>=90)addFit('transfer',3,2);
  }else if(chosen==='assess'){
   let budget=Math.min(4,hardAttemptBudget(s,g,asOf),m<45?2:4);let main=fitMain('assessment',budget);if(main){beforeMain('beta',main);append(main);}
   if(bridge&&main&&m>=90&&hardAttemptBudget(s,g,asOf)>main.n){
    let extra=drill('project',Math.min(2,hardAttemptBudget(s,g,asOf)-main.n));extra.name=g.project+' project practice after check';
    for(const z of extra.steps)if(z.kind==='work')z.text='Optional after the performance check: continue only if fully recovered, with no pain or loss of control. Skip if the check was demanding.\n'+z.text;
    append(extra);
   }
   if(bridge&&m>=75)addFit('volume',3,2);
   if(m>=60)addFit('footwork',3,2);if(m>=80)addFit('transfer',2,2);
   reasons.push('Compare the actual outcomes of distinct unfamiliar problems at the same grade and style. This is a practical coaching check, not a validated grade test.');
  }else if(chosen==='limit'&&bridge){
   projectFirst=true;
   let budget=Math.min(hardAttemptBudget(s,g,asOf),m<45?3:m<60?4:6);
   // Project moves come before supplementary loading. Reserve time for finger work only if it leaves at least three planned attempts at ordinary long visits.
   const f=fingerDue&&budget>=5&&m>=75?fingerDose(s,g,'finger',asOf):null,prep=f?fingerPreparation():null;
   if(f&&finishTime([...tasks,drill('project',budget-2),prep,f])+9*60<=m*60){budget-=2;fingerPlanned=true;hardClimbBudgetOffset=2;}
   let main=fitMain('project',budget);
   if(main){
    if(m>=45){let ramp=drill('volume',1);ramp.name='Progressive '+g.working+' boulder';ramp.steps[0].text='Choose one familiar or manageable '+g.working+' boulder on secure holds. Make one smooth attempt, gradually increasing effort to about 4–5/10. Step off before pump. Recover fully before the project.';if(finishTime([...tasks,ramp,main,...(fingerPlanned?[prep,f]:[])])<=m*60){append(ramp);skillUsed++;}}
    append(main);
    if(fingerPlanned){if(can(prep)&&finishTime([...tasks,prep,f])<=m*60){prep.steps[0].text+=' Begin only if your grip feels completely normal and pain-free after the project. Skip if you have any pump, unusual fatigue, discomfort or reduced control.';tasks.push(prep,f);reasons.push('The project is first. Supported finger strength follows only if grip has recovered; two demanding attempts were exchanged for the holds.');}else{fingerPlanned=false;hardClimbBudgetOffset=0;}}
    reasons.push('Prioritise '+g.project+' while fresh. Your '+g.working+' level is used for controlled warm-up and volume. A completed link is useful practice; do not force a full send.');
   }
   if(m>=60)addFit('volume',m>=90?5:3,2);
   if(m>=75)addFit('tension',2,2);
   if(m>=90)addFit('transfer',3,2);
   if(m>=100)addFit('footwork',2,2);
   let e=gradeEvidence(s,g);if(e.suggestion)reasons.push(e.suggestion);
  }else if(chosen==='limit'){
   let budget=Math.min(hardAttemptBudget(s,g,asOf),m<45?3:m<60?4:7);
   // A shared high-load budget protects actual hard climbing and project practice.
   // The subtraction is a conservative scheduling rule, not a physiological equivalence.
   if(fingerDue&&budget>=5&&finishTime([...tasks,fingerPreparation(),fingerDose(s,g,'finger',asOf)])+30*60<=m*60){
    const ft=fingerDose(s,g,'finger',asOf);tasks.push(fingerPreparation(),ft);fingerPlanned=true;budget-=2;hardClimbBudgetOffset=2;
    reasons.push('Dedicated finger strength shares today’s demanding-load budget. Two hard climbing attempts are removed; project practice remains. Only load fingers after climbing and general strength, if your grip feels normal.');
   }
   let projectN=g.project&&g.project!==g.working&&m>=45&&budget>=3?Math.min(2,bridge?Math.max(1,budget-2):Math.max(1,Math.floor(budget/3))):0;
   const recentProject=s.sessions.filter(x=>x.ended&&x.mode==='normal'&&x.recovery==='normal'&&gymMatch(x,g)&&+asOf-new Date(x.finishedAt||x.date)>=0&&+asOf-new Date(x.finishedAt||x.date)<28*DAY).flatMap(x=>x.tasks.filter(t=>t.variant==='project'&&t.context===g.id+'|'+g.comfort+'|'+g.working+'|'+g.project&&t.status==='done'&&!t.archive.length&&t.summary?.quality==='good'&&t.summary.complete).map(t=>({day:localDate(new Date(x.date)),linked:t.logs.some(z=>z.recorded&&(z.moves>0||z.outcome==='complete'))}))).slice(-2);
   if(bridge&&projectN&&budget>=6&&recentProject.length===2&&recentProject[0].day!==recentProject[1].day&&recentProject.every(t=>t.linked)){projectN=3;reasons.push('Recent recovered project visits included controlled links. Allocate one more attempt to project practice within the same hard-attempt budget; keep quality and recovery high.');}
   let main=fitMain('limit',Math.max(1,budget-projectN));
   if(main){beforeMain(focusSpec?.kind||'beta',main);append(main);}
   if(projectN&&main&&main.n+projectN<=budget)addFit('project',projectN);
   if(m>=50)addFit(focusSpec||reviewTransfer?'transfer':'footwork',m>=80?4:2,2);
   if(m>=75)addFit('tension',3,2);
   if(m>=100)addFit('transfer',3,2);
   let e=gradeEvidence(s,g);if(e.suggestion)reasons.push(e.suggestion);
  }else{
   let n=chosen==='aero'?(bridge&&m>=100?3:2):chosen==='dynamic'?5:4, main=fitMain(chosen,n);
   if(main){beforeMain(chosen==='dynamic'?'tension':'footwork',main);append(main);}
   if(chosen==='aero'&&bridge&&m>=60)addFit('volume',m>=90?4:2,2);
   if(m>=50)addFit(chosen==='aero'?'beta':'transfer',m>=80?4:2,2);
   if(m>=75)addFit(chosen==='dynamic'?'footwork':'tension',3,2);
   if(chosen==='aero'&&m>=100)addFit('transfer',3,2);
  }
  // On very short visits, preserve a small climbing block rather than substituting body exercises.
  if(!tasks.some(t=>t.kind==='climb'&&!isFingerTask(t)))addFit('technique',1);
 }
 // Supplementary strength is deliberately bounded by actual planned climbing time.
 // Rotate lower-body and upper/core coverage over sessions, without adding hard upper-body
 // pulling immediately following demanding finger work. No time quota is imposed.
 let hard=tasks.some(t=>t.hard),a=allocation(withFinisher(tasks)),strengthCap=hasWall?Math.min(Math.floor(m*60*.25),Math.floor(a.climbing*.50)):m*60;
 let supplementUsed=0,maxStrength=!hasWall?(light?3:6):light?0:m<45?1:(m>=90&&a.climbing>=1800)?3:2;
 if(chosen==='calibrate'&&!light)maxStrength=Math.min(1,maxStrength);
 const lower=['knee','hip','calf'],upper=['pull','row','push','core','shoulder'];
 // Maintenance still has a weekly target. Core and pulling are development targets;
 // missing equipment is a limitation, never a reason to fabricate an exercise.
 const strengthTargets={pull:2,row:1,push:1,knee:1,hip:1,calf:1,core:2,shoulder:1};
 const sortCoverage=keys=>keys.slice().sort((x,y)=>Math.max(0,strengthTargets[y]-weekly[y])-Math.max(0,strengthTargets[x]-weekly[x])||Math.max(0,2*strengthTargets[y]-longCoverage[y])-Math.max(0,2*strengthTargets[x]-longCoverage[x])||weekly[x]-weekly[y]||keys.indexOf(x)-keys.indexOf(y));
 let legs=sortCoverage(lower),top=sortCoverage(upper.filter(k=>!((hard||recent||light)&&['pull','row'].includes(k))&&!(light&&['push','shoulder'].includes(k))));
 if(chosen==='mixed'&&!recent&&!light&&!hard&&weekly.pull<2)top=['pull',...top.filter(k=>k!=='pull')];
 const first=chosen==='mixed'?[top[0],legs[0]]:[legs[0],top[0]];
 let order=[...first,...sortCoverage([...top,...legs].filter(k=>!first.includes(k)))];
 let count=0;
 for(const key of order.filter(Boolean)){
   if(count>=maxStrength)break;
   let t=strength(s,g,key,{light,maintenance:(key==='knee'&&s.profile.baseline.pistol>=5)||cov[key].sessions>=2});
   if(!t){missing.push(CAP[key]);continue;}
   let cost=estimateTask(t)+transition(tasks.filter(q=>!endLoadTask(q)).at(-1),t);
   if(supplementUsed+cost>strengthCap||!can(t)){deferred.push(CAP[key]);continue;}
   tasks.push(t);supplementUsed+=cost;count++;
 }
 // Conditioning stays optional, very low-load, and cannot use up a hard session.
 if(s.profile.fingerConditioning===true&&fingerState.eligible&&!light&&!recent&&!hard&&weekly.fingerConditioning<2&&m>=45&&(!hasWall||['mixed','aero'].includes(chosen))){
  const lastConditioning=s.sessions.some(x=>+asOf-new Date(x.finishedAt||x.date)>=0&&+asOf-new Date(x.finishedAt||x.date)<24*3600000&&x.tasks.some(t=>t.variant==='finger-light'&&completedWork(t).length));
  const priorConditioning=s.sessions.filter(x=>x.ended&&+new Date(x.finishedAt||x.date)<=+asOf&&x.tasks.some(t=>t.variant==='finger-light'&&completedWork(t).length)).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
  const priorCond=priorConditioning?.tasks.filter(t=>t.variant==='finger-light'&&completedWork(t).length).at(-1);
  const recentCondConcern=priorConditioning&&+asOf-new Date(priorConditioning.finishedAt||priorConditioning.date)<7*DAY&&(priorConditioning.recovery!=='normal'||priorCond.status!=='done'||priorCond.summary?.outcome==='reduce'||priorCond.summary?.outcome!=='pass');
  const ft=fingerDose(s,g,'finger-light',asOf);
  if(!lastConditioning&&!recentCondConcern&&can(ft)){tasks.push(ft);reasons.push('Gentle finger conditioning at the end only if grip feels normal after today’s activity. Skip it for fatigue, pump or discomfort.');}
 }
 if(hasWall&&!fingerPlanned&&['limit','mixed'].includes(chosen)&&!light&&weekly.fingerStrength<fingerState.target){
  reasons.push(!fingerState.equipment?'Dedicated finger work needs a confirmed hangboard and safe supported setup. Continue climbing-specific practice; do not improvise an edge.':!fingerState.eligible?'Dedicated finger work requires confirmed pain-free supported-hold experience.':recent?'Finger strength is deferred after recent demanding work.':'Dedicated finger strength remains a weekly target; leave time for a suitable recovered session without displacing hard projecting.');
 }
 if(m>=45&&(!hasWall||!light)&&can(mobility(g)))tasks.push(mobility(g));
 if(hasWall)reasons.unshift('Climbing and movement practice take priority. Supplementary work is limited and rotated across visits; stop or shorten the session if quality declines.');
 if(tasks.length===1)reasons.push('Available time/equipment may only permit warm-up. Add a suitable exercise or choose a longer session.');
 if(missing.length)reasons.push('No confirmed equipment for: '+[...new Set(missing)].join(', ')+'.');
 if(deferred.length)reasons.push('Deferred to protect time or recovery: '+[...new Set(deferred)].join(', ')+'.');
 if(finishTime(tasks)>m*60&&tasks.length===1)reasons.push('Estimated warm-up exceeds session time; shorten or rest rather than rushing.');
 tasks=withFinisher(tasks);
 reasons.push(tasks.some(endLoadTask)?'Finish all climbing and supplementary strength, recover, then complete the prescribed finger holds if comfortable. Finish with unloaded hand care.':'Finish with unloaded finger and forearm mobility. Dedicated loading is deferred when recovery, equipment, time or the weekly load budget does not allow it; mobility is not counted as strength.');
 return {policy:'climbing-first',fingerFinisher:true,hardClimbBudgetOffset,projectFirst,coverage:{actual:weekly,lookbackDays:7,fingerTarget:fingerState.target,fingerEligible:fingerState.eligible},review:{asOf:localDate(asOf),period:review.period.number,action:review.action,title:review.title,reason:review.reason,grade:g.working},gym:clone(g),intent:chosen,requested,minutes:m,mode:light||chosen==='recovery'?'easy':'normal',tasks,reasons,estimated:Math.ceil(planTime(tasks)/60)};
}
function sessionFrom(plan,now=new Date()){return {...clone(plan),id:id(),date:now.toISOString(),ended:plan.mode==='rest',finishedAt:plan.mode==='rest'?now.toISOString():null,recovery:'unknown',selected:0,transition:null,notes:'',readiness:plan.mode};}
function summarize(t,quality='unknown',effort=null,setup=''){
 const w=t.steps.filter(z=>z.kind==='work'),logs=t.logs.filter(z=>z.kind==='work'&&z.recorded),complete=logs.length===w.length,actual=logs.reduce((a,x)=>a+(Number(x.actual)||0),0),clean=quality==='good',adequate=complete&&logs.every((x,i)=>x.actual>=Number(w[i].target||0));let outcome='hold';
 if(quality==='poor'||(t.kind==='strength'&&effort!==null&&effort<1))outcome='reduce';
 else if(t.kind==='strength'){if(complete&&!adequate)outcome='reduce';else if(adequate&&clean&&effort!==null&&effort>=5&&setup.trim())outcome='easy';else if(adequate&&clean&&effort>=2&&effort<=4&&setup.trim())outcome='pass';}
 else if(t.variant==='aero'){if(effort>=5||complete&&!adequate)outcome='reduce';else if(adequate&&clean&&effort!==null&&effort<=3&&setup.trim())outcome=effort<=1?'easy':'pass';}
 else if(t.variant==='power'){let moveCounts=logs.map(x=>Number(x.moves)||0),retention=moveCounts[0]>0?moveCounts.at(-1)/moveCounts[0]:0;if(effort!==null&&effort>=8||complete&&!adequate||moveCounts[0]>0&&retention<.6)outcome='reduce';else if(adequate&&clean&&w.length>=2&&effort!==null&&effort<=7&&retention>=.8&&moveCounts.every(v=>v>0)&&setup.trim())outcome=effort<=2?'easy':'pass';}
 else if(t.variant==='finger'&&t.doseVersion===2){if(quality!=='good'||effort!==null&&effort>=8||complete&&!adequate)outcome='reduce';else if(adequate&&clean&&effort!==null&&setup.trim())outcome=effort<=5?'easy':'pass';}
 else if(t.variant==='finger-light'){if(quality!=='good'||effort!==null&&effort>3||complete&&!adequate)outcome='reduce';else if(adequate&&clean&&effort!==null&&setup.trim())outcome='pass';}
 else if(t.variant==='finger'&&effort!==null&&effort>=8)outcome='reduce';
 // Climbing attempts are practice/outcomes, not an automatic grade increase.
 return {outcome,actual,n:w.length,logged:logs.length,quality,effort,setup,complete,moves:logs.reduce((a,x)=>a+(x.moves||0),0),bestLink:Math.max(0,...logs.map(x=>x.moves||0)),sends:logs.filter(x=>x.outcome==='complete').length,target:t.target};
}
function restartTask(t,now=new Date()){if(t.clock&&(t.clock.started||t.clock.acc>0)&&t.hard)t.exposureUncertain=true;if(t.logs.length||t.at||t.summary||t.status!=='pending')t.archive.push({date:now.toISOString(),logs:clone(t.logs),summary:clone(t.summary),status:t.status,at:t.at});t.at=0;t.logs=[];t.status='pending';t.summary=null;t.clock=null;t.doneAt=null;}
function tracked(s){let data=[];for(const x of s.sessions)for(const t of x.tasks){if(!t.summary||!t.summary.logged)continue;data.push({date:x.date,gym:x.gym?.name||'',variant:t.variant,context:t.context,name:t.name,setup:t.setup,metric:t.unit,summary:t.summary,recovery:x.recovery,doseVersion:t.doseVersion,comparable:t.status==='done'&&x.ended&&x.mode==='normal'&&x.recovery!=='poor'&&!t.archive.length&&!!t.setup&&(!isFingerTask(t)||x.recovery==='normal'&&t.summary.complete&&t.summary.quality==='good')});}return data.sort((a,b)=>a.date.localeCompare(b.date));}
function trend(s,now=new Date()){let groups={};for(const r of tracked(s)){let key=[r.variant,r.context,r.setup].join('|');(groups[key]??=[]).push(r);}return Object.values(groups).map(a=>{let z=a.at(-1),b=a.filter(x=>x.comparable);let last=b.at(-1),prev=b.at(-2),older=b.at(-3),status='Insufficient comparable data';if(last?.summary.outcome==='easy')status='Completed with capacity left; review difficulty';if(last&&prev){let cmp=last.summary.n===prev.summary.n&&last.summary.target===prev.summary.target;if(cmp&&last.summary.outcome==='reduce'&&prev.summary.outcome==='reduce')status='Review recovery or dose';else if(last.summary.outcome==='pass'&&prev.summary.outcome==='pass'&&cmp)status='Repeated targets met';else status='Continue observing';if(older&&+new Date(last.date)-+new Date(older.date)>=28*DAY&&last.summary.actual===prev.summary.actual&&prev.summary.actual===older.summary.actual&&last.summary.n===older.summary.n&&last.summary.n===prev.summary.n&&last.summary.target===older.summary.target&&cmp)status='Review training emphasis';}return {last:z,status,records:a};});}
return {VERSION,KEY,CAP,EQUIP,INTENTS,DAY_NAMES,PHASES,STYLES,LIMITERS,lib,blank,normalize,validState,normalGym,gymOf,active,reportedRedBrown,localDate,parseDay,addDays,daysBetween,weekStart,inWeek,cycleInfo,ASSESSMENTS,normalAssessment,makeAssessment,assessmentVersion,assessmentEligibility,createAssessment,recordForce,assessmentResult,assessmentComparisons,reviewPeriod,reviewTraining,recoveryReview,calendarRows,dayPlan,setDay,moveDay,forecastSession,hardRecent,exposure,trainingCoverage,trainingBalance,taskEffort,fingerPrepComplete,fingerHoldConcern,estimateTask,transition,planTime,allocation,gradeEvidence,onWallEvidence,gradeGap,attemptCue,hardAttemptBudget,createPlan,sessionFrom,summarize,restartTask,upgradeWarmup,tracked,trend,completedWork,id};
});

