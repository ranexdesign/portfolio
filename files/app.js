'use strict';
/* SPOON – private calorie & training tracker. All data stays in this browser (localStorage + IndexedDB). */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const K='fitlog-v1',R=x=>Math.round(+x||0),r1=x=>Math.round((+x||0)*10)/10;
/* sound effects: tiny WebAudio tones, no audio files. Always on (no setting). */
const sfx=(()=>{let ctx;const T={tick:[[1400,0,.03,.05]],success:[[660,0,.12,.09],[880,.09,.2,.09],[1320,.18,.28,.07]],warn:[[200,0,.16,.1],[150,.12,.3,.1]]};
  return k=>{try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;ctx=ctx||new A();if(ctx.state==='suspended')ctx.resume();
    const t0=ctx.currentTime;for(const [f,d,e,v] of (T[k]||T.tick)){const o=ctx.createOscillator(),g=ctx.createGain();o.type=k==='warn'?'triangle':'sine';o.frequency.value=f;g.gain.setValueAtTime(0,t0+d);g.gain.linearRampToValueAtTime(v,t0+d+.01);g.gain.exponentialRampToValueAtTime(.0001,t0+e);o.connect(g).connect(ctx.destination);o.start(t0+d);o.stop(t0+e+.02)}}catch(x){}}})();
/* haptics: Android uses vibrate(); iOS Safari 17.4+ taps via a hidden switch input */
const haptic=(()=>{let l;const mk=()=>{const i=document.createElement('input');i.type='checkbox';i.id='hapi';i.setAttribute('switch','');l=document.createElement('label');l.htmlFor='hapi';l.append(i);l.style.cssText='position:fixed;left:-99px;top:-99px;opacity:0;pointer-events:none';document.body.append(l)};
  const P={tick:8,success:[12,60,14],warn:[40]};
  return k=>{sfx(k);try{if(navigator.vibrate){navigator.vibrate(P[k]||8);return}if(!l)mk();l.click();if(k==='success')setTimeout(()=>l.click(),90)}catch(e){}}})();
let anim=true,wasOpen=false;
/* region defaults: US/Liberia/Myanmar use imperial units; Australia/NZ label food in kJ */
const REG=((navigator.language||'en-US').split('-')[1]||'').toUpperCase();
const DEFCFG=()=>({key:'',model:'',provider:'',units:['US','LR','MM'].includes(REG)?'imperial':'metric',energy:['AU','NZ'].includes(REG)?'kj':'kcal',online:true,lang:'en',country:REG||'ZZ'});
const DEF=()=>({profile:null,diary:{},acts:{},lifts:{},water:{},weights:[],recent:[],custom:[],plan:null,cfg:DEFCFG()});
let S=DEF();try{const o=JSON.parse(localStorage.getItem(K)||'{}');Object.assign(S,o);S.cfg={...DEFCFG(),...(o.cfg||{})};S.custom=S.custom||[]}catch(e){}
let askedPersist=false;
const save=()=>{try{localStorage.setItem(K,JSON.stringify(S))}catch(e){alert('Could not save (storage full or blocked).')}
  if(!askedPersist){askedPersist=true;try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}}};
const RECENT_DAYS=30,RECENT_MAX=40;
const pruneRecent=()=>{const c=Date.now()-RECENT_DAYS*864e5,n=S.recent.length;S.recent=S.recent.map(r=>r.at?r:{...r,at:Date.now()}).filter(r=>r.at>c);return S.recent.length!==n};
if(pruneRecent())save();
const dk=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const TODAY=()=>dk(new Date());
let cur=TODAY(),tab='today',sheet=null,res=[],pick=null,form={},msg='',advOpen=false;
const MEALS=['Breakfast','Lunch','Dinner','Snack'];
const ACT=[['Walking',3.5],['Running',9.8],['Cycling',7.5],['Weight training',5],['HIIT',8],['Swimming',6],['Yoga',2.5],['Sports (football etc.)',7]];
const ACTF=[['Sedentary (desk job, little exercise)',1.2],['Light (1–3 workouts/week)',1.375],['Moderate (3–5 workouts/week)',1.55],['Very active (6–7 workouts/week)',1.725]];
const sum=L=>L.reduce((a,i)=>({k:a.k+i.k,p:a.p+i.p,c:a.c+i.c,f:a.f+i.f}),{k:0,p:0,c:0,f:0});
const v=(k,d)=>esc(form[k]??d??'');
const opts=(arr,sel)=>arr.map(([l,x])=>`<option value="${x}" ${String(x)===String(sel)?'selected':''}>${esc(l)}</option>`).join('');

/* ---------- Units: data is always stored metric (kg, cm, ml, g, kcal); these only convert for display/input ---------- */
const LB=2.20462262,IN=2.54,OZ=28.349523,FLOZ=29.5735,KJ=4.184;
const U=()=>S.cfg.units==='imperial';
const wOut=kg=>U()?kg*LB:kg,wIn=x=>U()?x/LB:x,wU=()=>U()?'lb':'kg';
const fg=g=>U()?r1(g/OZ)+' oz':R(g)+' g';
const eOut=k=>S.cfg.energy==='kj'?k*KJ:k,eIn=x=>S.cfg.energy==='kj'?x/KJ:x;
const eU=()=>S.cfg.energy==='kj'?'kJ':'kcal',fe=k=>R(eOut(k));
const wstep=()=>U()?237:250,wunit=()=>U()?'fl oz':'L';
const fwater=ml=>U()?String(R(ml/FLOZ)):((ml/1000).toFixed(2).replace(/\.?0+$/,'')||'0');
const waterGoal=()=>Math.round(((S.profile?S.profile.w:57)*35)/wstep())*wstep();
const cmToFtIn=cm=>{const t=Math.round(cm/IN);return[Math.floor(t/12),t%12]};
const GOALS=()=>U()?[['Lose 1 lb per week',-500],['Lose 0.5 lb per week',-250],['Maintain weight',0],['Gain 0.5 lb per week',250],['Gain 1 lb per week',500]]
  :[['Lose 0.5 kg per week',-500],['Lose 0.25 kg per week',-250],['Maintain weight',0],['Gain 0.25 kg per week',250],['Gain 0.5 kg per week',500]];
const SEX=[['Male','m'],['Female','f'],['Other / prefer not to say','x']];

function calc(){const p=S.profile;if(!p)return null;
  const bmr=10*p.w+6.25*p.h-5*p.age+(p.sex==='m'?5:p.sex==='f'?-161:-78),maint=bmr*p.act;
  const floor=p.sex==='m'?1500:1200,raw=maint+p.adj;
  return{bmr:R(bmr),maint:R(maint),goal:R(Math.max(floor,raw)),floored:raw<floor,floor,bmi:p.w/((p.h/100)**2)}}
const bmiCat=b=>b<18.5?'Underweight':b<25?'Normal':b<30?'Overweight':'Obese';

const hwOn=()=>true;
const nowT=()=>new Date().toTimeString().slice(0,5);

const P={flame:['M220-400q0 63 28.5 118.5T328-189q-4-12-6-24.5t-2-24.5q0-32 12-60t35-51l113-111 113 111q23 23 35 51t12 60q0 12-2 24.5t-6 24.5q51-37 79.5-92.5T740-400q0-54-23-105.5T651-600q-21 15-44 23.5t-46 8.5q-61 0-101-41.5T420-714v-20q-46 33-83 73t-63 83.5q-26 43.5-40 89T220-400Zm260 24-71 70q-14 14-21.5 31t-7.5 37q0 41 29 69.5t71 28.5q42 0 71-28.5t29-69.5q0-20-7.5-37T551-306l-71-70Zm0-464v132q0 34 23.5 57t57.5 23q18 0 33.5-7.5T622-658l18-22q74 42 117 117t43 163q0 134-93 227T480-80q-134 0-227-93t-93-227q0-128 86-246.5T480-840Z','M160-400q0-105 50-187t110-138q60-56 110-85.5l50-29.5v132q0 37 25 58.5t56 21.5q17 0 32.5-7t28.5-23l18-22q72 42 116 116.5T800-400q0 95-49 171.5T622-113q23-26 35.5-58t12.5-67q0-38-14-71.5T615-370L480-502 346-370q-28 27-42 60.5T290-238q0 35 12.5 67t35.5 58q-80-39-129-115.5T160-400Zm320-18 92 90q18 18 28 41t10 49q0 53-38 90.5T480-110q-54 0-92-37.5T350-238q0-26 9.5-49t28.5-41l92-90Z'],home:['M220-180h150v-250h220v250h150v-390L480-765 220-570v390Zm-60 60v-480l320-240 320 240v480H530v-250H430v250H160Zm320-353Z','M160-120v-480l320-240 320 240v480H560v-280H400v280H160Z'],chart:['M660-160v-280h140v280H660Zm-250 0v-640h140v640H410Zm-250 0v-440h140v440H160Z','M660-160v-280h140v280H660Zm-250 0v-640h140v640H410Zm-250 0v-440h140v440H160Z'],dumb:['m550-84-42-42 142-142-382-382-142 142-42-42 56-58-56-56 85-85-42-42 42-42 43 41 84-84 56 56 58-56 42 42-142 142 382 382 142-142 42 42-56 58 56 56-86 86 42 42-42 42-42-42-84 84-56-56-58 56Z','m550-84-42-42 142-142-382-382-142 142-42-42 56-58-56-56 85-85-42-42 42-42 43 41 84-84 56 56 58-56 42 42-142 142 382 382 142-142 42 42-56 58 56 56-86 86 42 42-42 42-42-42-84 84-56-56-58 56Z'],user:['M372-523q-42-42-42-108t42-108q42-42 108-42t108 42q42 42 42 108t-42 108q-42 42-108 42t-108-42ZM160-160v-94q0-38 19-65t49-41q67-30 128.5-45T480-420q62 0 123 15.5T731-360q31 14 50 41t19 65v94H160Zm60-60h520v-34q0-16-9.5-30.5T707-306q-64-31-117-42.5T480-360q-57 0-111 11.5T252-306q-14 7-23 21.5t-9 30.5v34Zm324.5-346.5Q570-592 570-631t-25.5-64.5Q519-721 480-721t-64.5 25.5Q390-670 390-631t25.5 64.5Q441-541 480-541t64.5-25.5ZM480-631Zm0 411Z','M372-523q-42-42-42-108t42-108q42-42 108-42t108 42q42 42 42 108t-42 108q-42 42-108 42t-108-42ZM160-160v-94q0-38 19-65t49-41q67-30 128.5-45T480-420q62 0 123 15.5T731-360q31 14 50 41t19 65v94H160Z'],plus:['M450-450H200v-60h250v-250h60v250h250v60H510v250h-60v-250Z','M450-450H200v-60h250v-250h60v250h250v60H510v250h-60v-250Z'],drum:['M640-80q-67 0-101.5-22.5T480-150q-19-20-36.5-35T399-200q-45 0-100-15.5t-103.5-51Q147-302 114-359T80-499q-2-167 82.5-274T399-880q71 0 120 20.5t84.5 51.5q35.5 31 60 68.5T710-667q12 20 24 36.5t26 30.5q60 60 90 105t30 136q0 120-74.5 199.5T640-80Zm-.37-60q65.37 0 122.87-62.5T820-358.92q0-72.08-20.5-105.58T718-558q-20-20-36-43t-32-49q-43-69-92.58-119.5Q507.85-820 399-820q-136 0-197.5 96T140-505q0 73 30.5 120.5t72 75.5q41.5 28 85.31 38.5T399-260q45.25 0 72.75 22.4Q499.26-215.2 517-196q24 26 47.51 41 23.51 15 75.12 15ZM480.2-360q49.8 0 84.8-35.2t35-85q0-49.8-35.2-84.8t-85-35q-49.8 0-84.8 35.2t-35 85q0 49.8 35.2 84.8t85 35Zm-.2-120Z','M640-80q-67 0-101.5-22.5T480-150q-19-20-36.5-35T399-200q-45 0-100-15.5t-103.5-51Q147-302 114-359T80-499q-2-167 82.5-274T399-880q71 0 120 20.5t84.5 51.5q35.5 31 60 68.5T710-667q12 20 24 36.5t26 30.5q60 60 90 105t30 136q0 120-74.5 199.5T640-80ZM480.2-360q49.8 0 84.8-35.2t35-85q0-49.8-35.2-84.8t-85-35q-49.8 0-84.8 35.2t-35 85q0 49.8 35.2 84.8t85 35Z'],leaf:['M229.91-160q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm335 0q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm-170-165q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm335 0q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm-500-170q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm335 0q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm-170-165q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm335 0q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Z','M229.91-160q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm335 0q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm-170-165q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm335 0q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm-500-170q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm335 0q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm-170-165q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Zm335 0q-28.91 0-49.41-20.59-20.5-20.59-20.5-49.5t20.59-49.41q20.59-20.5 49.5-20.5t49.41 20.59q20.5 20.59 20.5 49.5t-20.59 49.41q-20.59 20.5-49.5 20.5Z'],drop:['M479-208q16 0 24.5-5.5T512-230q0-11-8.5-17t-25.5-6q-42 0-85.5-26.5T337-373q-2-9-9-14.5t-15-5.5q-11 0-17 8.5t-4 17.5q15 84 71 121.5T479-208Zm-227.5 34Q160-268 160-408q0-100 79.5-217.5T480-880q161 137 240.5 254.5T800-408q0 140-91.5 234T480-80q-137 0-228.5-94ZM666-216.5Q740-293 740-408q0-79-66.5-179.5T480-800Q353-688 286.5-587.5T220-408q0 115 74 191.5T480-140q112 0 186-76.5ZM480-480Z','M479-208q16 0 24.5-5.5T512-230q0-11-8.5-17t-25.5-6q-42 0-85.5-26.5T337-373q-2-9-9-14.5t-15-5.5q-11 0-17 8.5t-4 17.5q15 84 71 121.5T479-208Zm-227.5 34Q160-268 160-408q0-100 79.5-217.5T480-880q161 137 240.5 254.5T800-408q0 140-91.5 234T480-80q-137 0-228.5-94Z'],timer:['M360-860v-60h240v60H360Zm90 447h60v-230h-60v230ZM340.5-109.5Q275-138 226-187t-77.5-114.5Q120-367 120-441t28.5-139.5Q177-646 226-695t114.5-77.5Q406-801 480-801q67 0 126 22.5T711-716l51-51 42 42-51 51q36 40 61.5 97T840-441q0 74-28.5 139.5T734-187q-49 49-114.5 77.5T480-81q-74 0-139.5-28.5Zm352-119Q780-316 780-441t-87.5-212.5Q605-741 480-741t-212.5 87.5Q180-566 180-441t87.5 212.5Q355-141 480-141t212.5-87.5ZM480-440Z','M360-860v-60h240v60H360Zm90 447h60v-230h-60v230ZM340.5-109.5Q275-138 226-187t-77.5-114.5Q120-367 120-441t28.5-139.5Q177-646 226-695t114.5-77.5Q406-801 480-801q67 0 125.5 22T710-717l51-51 43 43-51 51q36 40 61.5 97T840-441q0 74-28.5 139.5T734-187q-49 49-114.5 77.5T480-81q-74 0-139.5-28.5Z'],cam:['M479.5-267q72.5 0 121.5-49t49-121.5q0-72.5-49-121T479.5-607q-72.5 0-121 48.5t-48.5 121q0 72.5 48.5 121.5t121 49Zm0-60q-47.5 0-78.5-31.5t-31-79q0-47.5 31-78.5t78.5-31q47.5 0 79 31t31.5 78.5q0 47.5-31.5 79t-79 31.5ZM140-120q-24 0-42-18t-18-42v-513q0-23 18-41.5t42-18.5h147l73-87h240l73 87h147q23 0 41.5 18.5T880-693v513q0 24-18.5 42T820-120H140Zm0-60h680v-513H645l-73-87H388l-73 87H140v513Zm340-257Z','M480-267q72 0 121-49t49-121q0-73-49-121.5T480-607q-73 0-121.5 48.5T310-437q0 72 48.5 121T480-267Zm0-60q-48 0-79-31.5T370-437q0-48 31-79t79-31q47 0 78.5 31t31.5 79q0 47-31.5 78.5T480-327ZM140-120q-24 0-42-18t-18-42v-513q0-23 18-41.5t42-18.5h147l73-87h240l73 87h147q23 0 41.5 18.5T880-693v513q0 24-18.5 42T820-120H140Z'],scan:['M40-120v-182h60v122h122v60H40Zm697 0v-60h122v-122h60v182H737ZM153-231v-499h80v499h-80Zm121 0v-499h42v499h-42Zm122 0v-499h83v499h-83Zm125 0v-499h121v499H521Zm163 0v-499h42v499h-42Zm83 0v-499h38v499h-38ZM40-658v-182h182v60H100v122H40Zm819 0v-122H737v-60h182v182h-60Z','M40-120v-182h60v122h122v60H40Zm697 0v-60h122v-122h60v182H737ZM153-231v-499h80v499h-80Zm121 0v-499h42v499h-42Zm122 0v-499h83v499h-83Zm125 0v-499h121v499H521Zm163 0v-499h42v499h-42Zm83 0v-499h38v499h-38ZM40-658v-182h182v60H100v122H40Zm819 0v-122H737v-60h182v182h-60Z'],prev:['M561-240 320-481l241-241 43 43-198 198 198 198-43 43Z','M561-240 320-481l241-241 43 43-198 198 198 198-43 43Z'],next:['M530-481 332-679l43-43 241 241-241 241-43-43 198-198Z','M530-481 332-679l43-43 241 241-241 241-43-43 198-198Z'],sheet:['M780-121H180q-24 0-42-18t-18-42v-599q0-24 18-42t42-18h600q24 0 42 18t18 42v599q0 24-18 42t-42 18ZM180-639h600v-141H180v141Zm130 60H180v398h130v-398Zm340 0v398h130v-398H650Zm-60 0H370v398h220v-398Z','M120-639v-141q0-24.75 17.63-42.38Q155.25-840 180-840h600q24.75 0 42.38 17.62Q840-804.75 840-780v141H120Zm60 518q-24.75 0-42.37-17.63Q120-156.25 120-181v-398h190v458H180Zm470 0v-458h190v398q0 24.75-17.62 42.37Q804.75-121 780-121H650Zm-280 0v-458h220v458H370Z'],pdf:['M331-431h37v-83h48q15.73 0 26.36-10.64Q453-535.28 453-551v-48q0-15.72-10.64-26.36Q431.73-636 416-636h-85v205Zm37-120v-48h48v48h-48Zm129 120h84q15 0 26-10.64 11-10.63 11-26.36v-131q0-15.72-11-26.36Q596-636 581-636h-84v205Zm37-37v-131h47v131h-47Zm133 37h37v-83h50v-37h-50v-48h50v-37h-87v205ZM260-200q-24 0-42-18t-18-42v-560q0-24 18-42t42-18h560q24 0 42 18t18 42v560q0 24-18 42t-42 18H260Zm0-60h560v-560H260v560ZM140-80q-24 0-42-18t-18-42v-620h60v620h620v60H140Zm120-740v560-560Z','M331-431h37v-83h48q15.73 0 26.36-10.64Q453-535.28 453-551v-48q0-15.72-10.64-26.36Q431.73-636 416-636h-85v205Zm37-120v-48h48v48h-48Zm129 120h84q15 0 26-10.64 11-10.63 11-26.36v-131q0-15.72-11-26.36Q596-636 581-636h-84v205Zm37-37v-131h47v131h-47Zm133 37h37v-83h50v-37h-50v-48h50v-37h-87v205ZM260-200q-24 0-42-18t-18-42v-560q0-24 18-42t42-18h560q24 0 42 18t18 42v560q0 24-18 42t-42 18H260ZM140-80q-24 0-42-18t-18-42v-620h60v620h620v60H140Z'],download:['M480-313 287-506l43-43 120 120v-371h60v371l120-120 43 43-193 193ZM220-160q-24 0-42-18t-18-42v-143h60v143h520v-143h60v143q0 24-18 42t-42 18H220Z','M480-313 287-506l43-43 120 120v-371h60v371l120-120 43 43-193 193ZM220-160q-24 0-42-18t-18-42v-143h60v143h520v-143h60v143q0 24-18 42t-42 18H220Z'],close:['m249-207-42-42 231-231-231-231 42-42 231 231 231-231 42 42-231 231 231 231-42 42-231-231-231 231Z','m249-207-42-42 231-231-231-231 42-42 231 231 231-231 42 42-231 231 231 231-42 42-231-231-231 231Z']};
/* Material Symbols (Outlined, 400) – [outline, filled] */
const FILLED=new Set(['flame','drum','leaf','drop']);
const ic=(n,s=20,c='currentColor',f)=>`<svg width="${s}" height="${s}" viewBox="0 -960 960 960" fill="${c}" aria-hidden="true"><path d="${P[n][(f??FILLED.has(n))?1:0]}"/></svg>`;
const ring=(pct,s,w,col,inner)=>{const r=(s-w)/2,C=2*Math.PI*r;return `<div class="rg" style="width:${s}px;height:${s}px"><svg width="${s}" height="${s}" style="transform:rotate(-90deg)"><circle cx="${s/2}" cy="${s/2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${w}"/><circle cx="${s/2}" cy="${s/2}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}" class="rp" style="--c:${C}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-Math.min(1,Math.max(0,pct||0)))}"/></svg><div class="in">${inner}</div></div>`};
const autoMeal=()=>{const h=new Date().getHours();return h<11?'Breakfast':h<16?'Lunch':h<20?'Dinner':'Snack'};

function render(){
  if(pruneRecent())save();
  const nb=(k,i,l)=>`<button class="${tab===k?'on':''}" data-a="tab" data-v="${k}" aria-label="${l}"${tab===k?' aria-current="page"':''}>${ic(i,24)}${l}</button>`;
  $('#nav').innerHTML=nb('today','home',tr('Home'))+nb('trends','chart',tr('Progress'))+`<button class="fab" data-a="fab" aria-label="Add food">${ic('plus',30)}</button>`+nb('train','dumb',tr('Train'))+nb('me','user',tr('Profile'));
  const T={trends:tr('Statistics'),train:tr('Training'),me:tr('Profile')},nm=S.profile?.name||'';
  $('#bar').innerHTML=`<div class="bi">${tab==='today'?`<img class="logo" src="logo.png" alt="SPOON" onerror="this.outerHTML='<b class=wm>SPOON</b>'"><button class="av" data-a="menu" aria-label="${tr('Menu')}">${esc((nm[0]||'S').toUpperCase())}</button>`:`<h1 class="bt">${T[tab]}</h1>`}</div>`;
  $('#app').innerHTML={today:vToday,trends:vTrends,train:vTrain,me:vMe}[tab]();
  $('#app').classList.toggle('enter',anim);anim=false;
  const sh=$('#sheet');sh.classList.remove('out');sh.innerHTML=sheet?vSheet():'';sh.classList.toggle('in',!!sheet&&!wasOpen);wasOpen=!!sheet;
}
function weekDays(){const d=new Date(cur+'T00:00:00');d.setDate(d.getDate()-d.getDay());return [...Array(7)].map((_,i)=>{const x=new Date(d);x.setDate(d.getDate()+i);return x})}
function strip(){
  const d=new Date(cur+'T00:00:00'),td=TODAY();
  return `<div class="card wk"><div class="wkh"><b>${d.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</b><span><button class="rb" data-a="week" data-v="-7" aria-label="Previous week">${ic('prev',20)}</button><button class="rb" data-a="week" data-v="7" aria-label="Next week">${ic('next',20)}</button></span></div><div class="days">${weekDays().map(x=>{const k=dk(x),has=(S.diary[k]||[]).length>0;return `<button class="dy ${k===cur?'on':''}" data-a="setday" data-v="${k}" ${k>td?'disabled':''}><small>${x.toLocaleDateString(undefined,{weekday:'narrow'})}</small><b>${x.getDate()}</b>${has?'<i></i>':''}</button>`}).join('')}</div></div>`}

/* ---------- Today ---------- */
function vToday(){
  const c=calc(),L=S.diary[cur]||[],A=S.acts[cur]||[],t=sum(L),burn=A.reduce((a,x)=>a+x.kcal,0);
  const goal=c?c.goal+burn:0,left=goal-t.k,w=S.water[cur]||0,wg=waterGoal();
  const logged=weekDays().filter(x=>(S.diary[dk(x)]||[]).length).length,hr=new Date().getHours();
  const nm=S.profile?.name||'';
  const mc=(n,x,tg,col,i)=>{const l=tg-x;return `<div class="card mc"><b>${tg?R(Math.abs(l)):R(x)}g</b><span class="mu">${n} ${tg?(l<0?'over':'left'):'eaten'}</span>${ring(tg?x/tg:0,68,8,col,ic(i,20,col))}</div>`};
  const rows=[...L.map((e,i)=>({e,i,f:1})),...A.map((e,i)=>({e,i,f:0}))].sort((a,b)=>(b.e.t||'').localeCompare(a.e.t||''));
  const W={
  hero:`<div class="card hero"><div><div class="num">${goal?fe(Math.abs(left)):fe(t.k)}</div><div class="mu" style="margin-top:8px;font-size:15px">${goal?(left<0?eU()+' over':eU()+' left'):eU()+' eaten'}</div></div>${ring(goal?t.k/goal:0,128,12,left<0?'var(--bad)':'var(--ink)',`<span class="fl">${ic('flame',24)}</span>`)}</div>`,
  macros:`<div class="macros">${mc('Protein',t.p,goal*.2/4,'var(--pr)','drum')}${mc('Carbs',t.c,goal*.5/4,'var(--cb)','leaf')}${mc('Fat',t.f,goal*.3/9,'var(--ft)','drop')}</div>`,
  week:`<div class="card lime"><div><span class="mu" style="color:inherit;opacity:.7">This week</span><b>${logged} of 7 days logged</b></div>${ring(logged/7,76,9,'var(--lime-d)',`<b style="font-size:22px">${logged}</b>`).replace('var(--track)','rgba(255,255,255,.55)')}</div>`,
  water:`<div class="card q"><div class="t"><span class="mu">Water</span><button class="plus ib" data-a="water" data-v="${wstep()}" aria-label="Add water" style="width:38px;height:38px">${ic('plus',18)}</button></div><b>${fwater(w)} <small>/ ${fwater(wg)} ${wunit()}</small></b></div>`,
  plan:planHome(L),
  burn:`<div class="card q" data-a="tab" data-v="train"><div class="t"><span class="mu">Burned</span><span class="ib">${ic('flame',18,'#e8a317')}</span></div><b>${fe(burn)} <small>${eU()}</small></b></div>`,
  meals:`${MEALS.map(m=>`<div class="card meal"><div><b>${m}</b><div><span class="kb">${ic('flame',14,'#e8a317')}${fe(sum(L.filter(e=>e.meal===m)).k)} ${eU()}</span></div></div><button class="plus" data-a="add" data-v="${m}" aria-label="Add to ${m}">${ic('plus',22)}</button></div>`).join('')}`,
  recent:`<div class="sec">Recently logged</div>
  ${rows.length?rows.map(({e,i,f})=>f?`<div class="log" data-a="logdet" data-v="f${i}" role="button" tabindex="0" aria-label="Details: ${esc(e.name)}"><div class="tile">${esc((e.name[0]||'•').toUpperCase())}</div><div class="lb"><div class="ln"><span>${esc(e.name)}</span>${e.t?`<em>${e.t}</em>`:''}</div><div class="lk">${ic('flame',20)}<b>${fe(e.k)} ${eU()}</b></div><div class="lm">${e.q?`<span>${esc(e.q)}</span>`:(e.g?`<span>${fg(e.g)}</span>`:'')}<span>${ic('drum',14,'var(--pr)')}${R(e.p)}g</span><span>${ic('leaf',14,'var(--cb)')}${R(e.c)}g</span><span>${ic('drop',14,'var(--ft)')}${R(e.f)}g</span></div></div><button class="x" data-a="delf" data-v="${i}">Remove</button></div>`
    :`<div class="log" data-a="logdet" data-v="a${i}" role="button" tabindex="0" aria-label="Details: ${esc(e.name)}"><div class="tile a">${ic('dumb',30,'#fff')}</div><div class="lb"><div class="ln"><span>${esc(e.name)}</span>${e.t?`<em>${e.t}</em>`:''}</div><div class="lk">${ic('flame',20)}<b>${fe(e.kcal)} ${eU()}</b></div><div class="lm"><span>${ic('timer',14)}${e.min} mins</span></div></div><button class="x" data-a="delact" data-v="${i}">Remove</button></div>`).join(''):'<div class="card empty">Nothing logged yet. Tap + to add your first meal.</div>'}`
  };
  const two=['water','burn'].filter(hwOn);
  return `<div class="gr"><span class="mu">${hr<12?'Good morning':hr<17?'Good afternoon':'Good evening'}</span><b>${esc(nm||'Welcome')}</b></div>${strip()}
  ${c?'':`<div class="card"><h2>Set up your daily target</h2><p class="mu" style="margin-top:0">Add your age, height and weight to see how many calories you need.</p><button data-a="tab" data-v="me">Open profile</button></div>`}
  ${['hero','macros','week'].filter(hwOn).map(k=>W[k]).join('')}${two.length?`<div class="two" style="grid-template-columns:${two.length>1?'1fr 1fr':'1fr'}">${two.map(k=>W[k]).join('')}</div>`:''}${['meals','plan','recent'].filter(hwOn).map(k=>W[k]).join('')}`;
}


/* extra icons (Material Symbols paths, same 960 viewBox) */
Object.assign(P,{
  search:['M784-120 532-372q-30 24-69 38t-83 14q-109 0-184.5-75.5T120-580q0-109 75.5-184.5T380-840q109 0 184.5 75.5T640-580q0 44-14 83t-38 69l252 252-56 56ZM380-400q75 0 127.5-52.5T560-580q0-75-52.5-127.5T380-760q-75 0-127.5 52.5T200-580q0 75 52.5 127.5T380-400Z'],
  bolt:['M422-232l207-248H469l29-227-185 267h139l-30 208ZM320-80l40-280H160l360-520h80l-40 320h240L400-80h-80Z'],
  upload:['M450-313v-371L330-564l-43-43 193-193 193 193-43 43-120-120v371h-60ZM220-160q-24 0-42-18t-18-42v-143h60v143h520v-143h60v143q0 24-18 42t-42 18H220Z']});
P.search[1]=P.search[0];P.bolt[1]=P.bolt[0];P.upload[1]=P.upload[0];

/* ---------- Add-food sheet ---------- */
const ymd=n=>{const d=new Date(cur+'T00:00:00');d.setDate(d.getDate()+n);return dk(d)};
const defSv=it=>it.sv&&it.sv[0];
const itemLine=it=>{const s=defSv(it);return s?`${fe(it.k*s.g/100)} ${eU()} · ${esc(s.n)}`:`${fe(it.k)} ${eU()} / 100 g`};
const itemRow=(it,i)=>`<div class="it" data-a="pick" data-v="${i}" role="button" tabindex="0"><div>${esc(it.name)}${it.brand?` <span class="mu">· ${esc(it.brand)}</span>`:''}${it.src==='ai'?' <span class="aib">AI estimate</span>':''}<div class="mu">${itemLine(it)}</div></div><span class="g">${ic('next',22)}</span></div>`;
function statTxt(){const s=sheet&&sheet.st,a=sheet&&sheet.sa;
  const t=s==='loading'?'Searching online…':s==='offline'?'Offline. Showing saved foods.':s==='error'?`Online search unavailable. Showing saved foods. <button class="x" data-a="retryq">Retry</button>`:'';
  const x=a==='loading'?'AI is helping…':a==='error'?'AI help unavailable.':'';
  return [t,x].filter(Boolean).join(' ')}
function resHTML(){
  if(!sheet)return'';
  const q=(form.q||'').trim();
  if(sheet.nf)return`<div class="card"><b>Barcode ${esc(sheet.nf)} isn't in the database yet</b><p class="mu" style="margin:6px 0 12px">Enter its calories with Quick add.</p><button data-a="mkbc" class="wide">Quick add</button></div>`;
  if(sheet.err)return`<p class="err">${esc(sheet.err)}</p>${sheet.errCode?`<button class="s wide" data-a="lookbc" data-v="${esc(sheet.errCode)}">Try again</button>`:''}`;
  if(sheet.busy)return'<p class="mu">Looking up…</p>';
  if(res.length)return res.map(itemRow).join('');
  if(q.length>=1&&!/^\d{8,14}$/.test(q))return`<p class="mu">${sheet.st==='loading'?'':'No match yet. '}Try another word, or use <b>Quick add</b> / <b>My foods</b>.</p>`;
  const y=S.diary[ymd(-1)]||[],ym=y.filter(e=>e.meal===sheet.meal);
  return(ym.length?`<button class="s wide" data-a="copyy">Copy yesterday's ${esc(sheet.meal.toLowerCase())} (${ym.length})</button>`:'')+
    (S.recent.length?`<h2 style="margin-top:14px">Recent</h2>`+S.recent.map((e,i)=>`<div class="it"><div>${esc(e.name)}<div class="mu">${e.q?esc(e.q)+' · ':''}${fe(e.k)} ${eU()}</div></div><button class="g" data-a="delrecent" data-v="${i}" aria-label="Remove from recent">${ic('close',20)}</button><button class="g" data-a="readd" data-v="${i}" aria-label="Add again">${ic('plus',22)}</button></div>`).join('')+`<button class="x wide" data-a="clrrecent" style="margin-top:6px">Clear all recent</button>`:'<p class="note">Type a food name, or tap the camera to photograph your meal. Common foods work offline.</p>')+sugHTML()}
function paint(){const r=$('#res'),s=$('#stat');if(r)r.innerHTML=resHTML();if(s)s.innerHTML=statTxt()}
function pickHTML(){
  const p=pick,sv=(p.sv||[]).map(s=>[s.n,s.g]),un=[...sv,...(U()?[['oz',OZ],['g',1]]:[['g',1],['oz',OZ]])];
  return`<div class="card"><b>${esc(p.name)}</b>${p.brand?`<div class="mu">${esc(p.brand)}</div>`:''}
  <div class="mu">Per 100 g: ${fe(p.k)} ${eU()} · P ${r1(p.p)} · C ${r1(p.c)} · F ${r1(p.f)}</div>
  <div class="row" style="margin-top:10px"><input data-k="amt" type="number" inputmode="decimal" min="0" step="any" aria-label="Amount" value="${v('amt',1)}"><select data-k="unit" aria-label="Unit">${opts(un.map(([n,g])=>[n,g]),form.unit)}</select></div>
  <div class="mu" id="tot" aria-live="polite"></div>
  <div class="row" style="margin-top:10px"><button class="s" data-a="unpick">Back</button><button data-a="addpick">Add to ${esc(sheet.meal)}</button></div></div>`}
function initPick(){const s=defSv(pick);form.amt=s?1:(U()?4:100);form.unit=String(s?s.g:(U()?OZ:1))}
function pickAmt(){const g=(+form.amt||0)*(+form.unit||0),p=pick;return{g,k:p.k*g/100,p:p.p*g/100,c:p.c*g/100,f:p.f*g/100}}
function updPick(){const t=$('#tot');if(!t||!pick)return;const a=pickAmt();t.textContent=`${fe(a.k)} ${eU()} · P ${r1(a.p)} · C ${r1(a.c)} · F ${r1(a.f)}  (${fg(a.g)})`}
function amtLabel(){const o=[...$('#sheet').querySelectorAll('select[data-k=unit] option')].find(x=>x.selected);const n=o?o.textContent:'g',a=+form.amt||0;return n==='g'||n==='oz'?`${r1(a)} ${n}`:`${r1(a)} × ${n}`}


/* ---------- Languages, countries, food suggestions ---------- */
const LANGS=[['en','English'],['hi','हिन्दी'],['es','Español']];
const TR={
 hi:{'Home':'होम','Progress':'प्रगति','Train':'कसरत','Profile':'प्रोफ़ाइल','Statistics':'आँकड़े','Training':'कसरत','Search':'खोजें','Quick add':'जल्दी जोड़ें','My foods':'मेरे खाने','AI':'AI','Add to':'जोड़ें:','Close':'बंद करें','Cancel':'रद्द करें','Camera':'कैमरा','Choose photo':'फ़ोटो चुनें','Estimate & add':'अनुमान लगाकर जोड़ें','Search any food':'कोई भी खाना खोजें','Menu':'मेनू','Language':'भाषा','Details':'जानकारी','Suggestions':'सुझाव','Your name':'आपका नाम','Age':'उम्र','Sex (for the formula)':'लिंग (फ़ॉर्मूले के लिए)','Weight':'वज़न','Save':'सेव करें','Saved':'सेव हो गया','Country':'देश','Popular here':'आपके देश में लोकप्रिय','Popular in':'लोकप्रिय:','Tap a food to search it.':'खोजने के लिए किसी खाने पर टैप करें।','Menus and main screens are translated. Food names stay in English; names like roti, dal and chawal work in search.':'मेनू और मुख्य स्क्रीन अनुवादित हैं। खानों के नाम अंग्रेज़ी में रहते हैं; roti, dal, chawal जैसे नाम खोज में चलते हैं।','Activity level and goal are in the Profile tab.':'गतिविधि स्तर और लक्ष्य प्रोफ़ाइल टैब में हैं।'},
 es:{'Home':'Inicio','Progress':'Progreso','Train':'Entreno','Profile':'Perfil','Statistics':'Estadísticas','Training':'Entrenamiento','Search':'Buscar','Quick add':'Añadir rápido','My foods':'Mis alimentos','AI':'IA','Add to':'Añadir a','Close':'Cerrar','Cancel':'Cancelar','Camera':'Cámara','Choose photo':'Elegir foto','Estimate & add':'Estimar y añadir','Search any food':'Busca cualquier alimento','Menu':'Menú','Language':'Idioma','Details':'Datos','Suggestions':'Ideas','Your name':'Tu nombre','Age':'Edad','Sex (for the formula)':'Sexo (para la fórmula)','Weight':'Peso','Save':'Guardar','Saved':'Guardado','Country':'País','Popular here':'Populares en tu país','Popular in':'Populares en','Tap a food to search it.':'Toca un alimento para buscarlo.','Menus and main screens are translated. Food names stay in English; names like roti, dal and chawal work in search.':'Los menús y pantallas principales están traducidos. Los nombres de alimentos siguen en inglés.','Activity level and goal are in the Profile tab.':'El nivel de actividad y el objetivo están en la pestaña Perfil.'}
};
const tr=s=>(TR[S.cfg.lang]&&TR[S.cfg.lang][s])||s;
const COUNTRIES=[['IN','India'],['PK','Pakistan'],['BD','Bangladesh'],['NP','Nepal'],['US','United States'],['CA','Canada'],['GB','United Kingdom'],['AU','Australia'],['NZ','New Zealand'],['AE','UAE / Gulf'],['MX','Mexico'],['BR','Brazil'],['JP','Japan'],['CN','China'],['DE','Germany'],['FR','France'],['IT','Italy'],['ES','Spain'],['ZZ','Other']];
const CGRP={IN:'in',PK:'in',BD:'in',NP:'in',US:'us',CA:'us',GB:'uk',AU:'uk',NZ:'uk',AE:'me',MX:'lat',BR:'lat',JP:'as',CN:'as',DE:'eu',FR:'eu',IT:'eu',ES:'eu'};
const SUG={
 in:['Roti','Rice, white, cooked','Dal, cooked (lentil curry, tadka)','Paneer','Idli','Dosa, plain','Poha','Upma','Chole (chickpea curry)','Rajma (kidney bean curry)','Curd / plain yogurt, whole milk','Egg, whole, boiled','Omelette, plain','Chicken curry','Fish curry','Egg curry','Paratha, plain','Samosa','Tea with milk and sugar','Mixed vegetable curry','Aloo gobi','Khichdi','Sambar','Palak paneer','Lassi, sweet','Soya chunks, dry','Chickpeas, boiled','Banana','Guava','Papaya'],
 us:['Oatmeal, cooked with water','Bagel, plain','Egg, scrambled','Pancake, plain','Bacon, cooked','Cheeseburger','Hamburger','Pizza, cheese','Chicken breast, cooked, skinless','French fries','Peanut butter','Greek yogurt, plain, nonfat','Cottage cheese','Sandwich, chicken','Potato, baked','Tuna, canned in water','Salmon, cooked','Broccoli, cooked','Quinoa, cooked','Almonds','Blueberries','Avocado','Ice cream, vanilla','Cornflakes'],
 uk:['Bread, white','Egg, fried','Sausage, pork, cooked','Bacon, cooked','Cheddar cheese','Potato, baked','French fries','Tea with milk and sugar','Fish, fried','Sandwich, cheese','Oats, rolled, dry','Oatmeal, cooked with water','Milk, 2% (semi-skimmed)','Potato chips (crisps)','Apple','Banana','Chicken breast, cooked, skinless','Cottage cheese','Salmon, cooked','Green peas, boiled','Broccoli, cooked'],
 me:['Hummus','Rice, white, cooked','Chicken, fried','Dates, medjool','Lamb / mutton, cooked','Biryani, chicken','Naan','Chickpeas, boiled','Lentils, boiled','Almonds','Cucumber','Tomato','Egg, whole, boiled','Fish, fried','Greek yogurt, plain, whole milk','Greek yogurt, plain, nonfat'],
 lat:['Tortilla, flour','Black beans, boiled','Kidney beans, boiled','Rice, white, cooked','Avocado','Chicken breast, cooked, skinless','Egg, scrambled','Beef steak, cooked','Sweet corn, cooked','Tomato','Banana','Mango','Pineapple','Papaya','Watermelon','Cheddar cheese'],
 as:['Rice, white, cooked','Tofu, firm','Salmon, cooked','Edamame','Noodles, egg, cooked','Rice, fried','Egg, whole, boiled','Egg, fried','Shrimp / prawns, cooked','Pork chop, cooked','Tempeh','Soy sauce','Mushrooms','Cabbage','Broccoli, cooked','Sweet potato, baked','Chicken breast, cooked, skinless'],
 eu:['Bread, whole wheat','Pasta, cooked','Mozzarella','Croissant','Egg, whole, boiled','Apple','Orange','Pear','Ham, sliced','Olive oil','Salmon, cooked','Tuna, canned in water','Potato, boiled','Lentils, boiled','Broccoli, cooked','Cottage cheese','Greek yogurt, plain, nonfat','Greek yogurt, plain, whole milk','Chicken breast, cooked, skinless','Red wine'],
 gen:['Rice, white, cooked','Bread, whole wheat','Egg, whole, boiled','Chicken breast, cooked, skinless','Banana','Apple','Milk, whole','Potato, boiled','Pasta, cooked','Oats, rolled, dry','Lentils, boiled','Greek yogurt, plain, nonfat','Broccoli, cooked','Tofu, firm']
};
const TZC={'Asia/Kolkata':'IN','Asia/Calcutta':'IN','Asia/Karachi':'PK','Asia/Dhaka':'BD','Asia/Kathmandu':'NP','Asia/Katmandu':'NP','Europe/London':'GB','Pacific/Auckland':'NZ','Asia/Dubai':'AE','Asia/Riyadh':'AE','Asia/Qatar':'AE','Asia/Tokyo':'JP','Asia/Shanghai':'CN','Europe/Berlin':'DE','Europe/Paris':'FR','Europe/Rome':'IT','Europe/Madrid':'ES','America/Mexico_City':'MX','America/Sao_Paulo':'BR','America/Toronto':'CA','America/Vancouver':'CA'};
const detCountry=()=>{let z='';try{z=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}
  return TZC[z]||(z.startsWith('Australia/')?'AU':z.startsWith('America/')||z.startsWith('US/')?'US':CGRP[REG]?REG:'ZZ')};
const ctry=()=>S.cfg.cty||detCountry();
const cName=()=>(COUNTRIES.find(x=>x[0]===ctry())||COUNTRIES[COUNTRIES.length-1])[1];
const calLeft=()=>{const c=calc();if(!c)return null;const L=S.diary[cur]||[],A=S.acts[cur]||[],burn=A.reduce((a,x)=>a+x.kcal,0),g=c.goal+burn;return{goal:g,left:g-sum(L).k}};
/* built-in foods: suggestions work even if data/foods.json is missing */
const EMB=[["Rice, white, cooked","chawal, steamed rice",130.0,2.7,28.0,0.3,"1 cup",158.0],["Rice, brown, cooked","",123.0,2.7,25.6,1.0,"1 cup",195.0],["Rice, raw (uncooked)","",365.0,7.1,80.0,0.7,"1 cup",185.0],["Roti","chapati, phulka, fulka",297.0,9.8,46.0,7.6,"1 roti",40.0],["Paratha, plain","",326.0,7.5,47.0,12.0,"1 paratha",80.0],["Naan","",290.0,9.0,50.0,5.1,"1 naan",90.0],["Puri","poori",390.0,8.0,48.0,18.0,"1 puri",25.0],["Idli","",140.0,4.5,28.0,0.6,"1 idli",40.0],["Dosa, plain","",168.0,3.9,29.0,3.7,"1 dosa",85.0],["Masala dosa","",185.0,4.0,26.0,7.5,"1 dosa",180.0],["Upma","",120.0,3.0,17.0,4.5,"1 cup",200.0],["Poha","",130.0,2.5,24.0,2.5,"1 cup",150.0],["Khichdi","",110.0,4.0,18.0,2.5,"1 cup",220.0],["Oats, rolled, dry","oatmeal, porridge oats",379.0,13.2,67.7,6.5,"1/2 cup",40.0],["Oatmeal, cooked with water","",71.0,2.5,12.0,1.5,"1 cup",234.0],["Cornflakes","",357.0,7.5,84.0,0.4,"1 bowl",30.0],["Granola","",471.0,10.0,64.0,20.0,"1/2 cup",50.0],["Muesli","",340.0,10.0,66.0,5.5,"1/2 cup",55.0],["Bread, white","toast",266.0,8.9,49.0,3.3,"1 slice",28.0],["Bread, whole wheat","brown bread, wholemeal",252.0,12.3,42.7,3.5,"1 slice",32.0],["Bagel, plain","",250.0,10.0,49.0,1.5,"1 bagel",105.0],["Croissant","",406.0,8.2,45.8,21.0,"1 croissant",57.0],["Pancake, plain","",227.0,6.4,28.0,10.0,"1 pancake",40.0],["Tortilla, flour","wrap",312.0,8.2,51.6,7.8,"1 tortilla",45.0],["Pasta, cooked","spaghetti, macaroni, penne",158.0,5.8,31.0,0.9,"1 cup",140.0],["Noodles, instant, prepared","ramen, maggi",138.0,4.5,19.8,4.6,"1 cup",170.0],["Noodles, egg, cooked","",138.0,4.5,25.0,2.1,"1 cup",160.0],["Quinoa, cooked","",120.0,4.4,21.3,1.9,"1 cup",185.0],["Couscous, cooked","",112.0,3.8,23.0,0.2,"1 cup",157.0],["Rice, fried","",163.0,4.0,24.0,5.8,"1 cup",198.0],["Biryani, chicken","",165.0,8.0,20.0,5.5,"1 plate",350.0],["Biryani, vegetable","",150.0,3.5,24.0,4.5,"1 plate",330.0],["Atta (whole wheat flour)","",340.0,13.2,72.0,2.5,"1 cup",120.0],["All-purpose flour (maida)","",364.0,10.3,76.3,1.0,"1 cup",125.0],["Popcorn, air-popped","",387.0,12.9,77.8,4.5,"1 cup",8.0],["Potato, boiled","",87.0,1.9,20.1,0.1,"1 medium",170.0],["Potato, baked","",93.0,2.5,21.0,0.1,"1 medium",173.0],["Mashed potato","",113.0,2.0,16.0,4.2,"1 cup",210.0],["French fries","chips, fries",312.0,3.4,41.0,15.0,"1 medium serving",117.0],["Sweet potato, baked","",90.0,2.0,20.7,0.2,"1 medium",114.0],["Pizza, cheese","pizza slice",266.0,11.4,33.3,9.8,"1 slice",107.0],["Cheeseburger","",295.0,15.0,30.0,12.0,"1 burger",120.0],["Hamburger","",254.0,13.0,31.0,9.0,"1 burger",110.0],["Samosa","",262.0,3.5,25.0,17.0,"1 samosa",60.0],["Sandwich, cheese","",290.0,12.0,30.0,13.0,"1 sandwich",130.0],["Sandwich, chicken","",230.0,15.0,24.0,8.0,"1 sandwich",170.0],["Sambar","",50.0,2.5,7.0,1.5,"1 cup",250.0],["Rasam","",25.0,1.0,4.0,0.6,"1 cup",240.0],["Curd rice","",120.0,3.5,18.0,3.5,"1 cup",200.0],["Dal, cooked (lentil curry, tadka)","daal, dhal",105.0,6.2,15.0,2.5,"1 katori",150.0],["Lentils, boiled","",116.0,9.0,20.1,0.4,"1 cup",198.0],["Chole (chickpea curry)","chana masala",150.0,7.0,20.0,4.5,"1 katori",150.0],["Rajma (kidney bean curry)","",120.0,6.0,16.0,3.5,"1 katori",150.0],["Chicken curry","",140.0,12.0,4.0,8.0,"1 katori",150.0],["Butter chicken","",150.0,11.0,6.0,9.0,"1 cup",240.0],["Paneer butter masala","",190.0,8.0,8.0,14.0,"1 katori",150.0],["Palak paneer","",147.0,7.0,5.0,11.0,"1 katori",150.0],["Mixed vegetable curry","sabzi, sabji",89.0,2.0,9.0,5.0,"1 katori",120.0],["Aloo gobi","",95.0,2.5,11.0,4.5,"1 katori",120.0],["Egg curry","",120.0,8.0,4.0,8.0,"1 katori",150.0],["Fish curry","",110.0,12.0,3.0,5.5,"1 katori",150.0],["Egg, whole, boiled","",155.0,12.6,1.1,10.6,"1 large egg",50.0],["Egg, fried","",196.0,13.6,0.8,14.8,"1 large egg",46.0],["Egg white","",52.0,10.9,0.7,0.2,"1 egg white",33.0],["Omelette, plain","",154.0,10.6,0.6,11.7,"1 omelette (2 eggs)",120.0],["Egg, scrambled","",149.0,10.0,1.6,11.0,"1 cup",220.0],["Chicken breast, cooked, skinless","",165.0,31.0,0.0,3.6,"1 breast",172.0],["Chicken thigh, cooked, skinless","",209.0,26.0,0.0,10.9,"1 thigh",90.0],["Chicken, fried","",246.0,19.0,9.0,15.0,"1 piece",100.0],["Beef steak, cooked","",250.0,26.0,0.0,15.0,"1 steak",170.0],["Ground beef, cooked (85% lean)","mince, keema",250.0,26.0,0.0,15.0,"1 patty",85.0],["Lamb / mutton, cooked","",294.0,25.0,0.0,21.0,"100 g",100.0],["Pork chop, cooked","",220.0,27.0,0.0,12.0,"1 chop",145.0],["Bacon, cooked","",541.0,37.0,1.4,42.0,"1 slice",8.0],["Ham, sliced","",145.0,21.0,1.5,5.5,"1 slice",28.0],["Sausage, pork, cooked","",325.0,19.0,1.0,27.0,"1 link",50.0],["Salmon, cooked","",206.0,22.1,0.0,12.4,"1 fillet",154.0],["Tuna, canned in water","",116.0,25.5,0.0,0.8,"1 can",142.0],["Cod, cooked","",105.0,22.8,0.0,0.9,"1 fillet",180.0],["Shrimp / prawns, cooked","",99.0,24.0,0.2,0.3,"100 g",100.0],["Fish, fried","",232.0,17.0,11.0,13.0,"1 fillet",120.0],["Tofu, firm","",144.0,17.3,2.8,8.7,"1/2 cup",126.0],["Tempeh","",192.0,20.3,7.6,10.8,"100 g",100.0],["Paneer","",265.0,18.0,1.2,20.8,"1 cube",20.0],["Soya chunks, dry","",345.0,52.0,33.0,0.5,"1/2 cup",30.0],["Edamame","",121.0,11.9,8.9,5.2,"1 cup",155.0],["Chickpeas, boiled","chana, garbanzo",164.0,8.9,27.4,2.6,"1 cup",164.0],["Kidney beans, boiled","rajma",127.0,8.7,22.8,0.5,"1 cup",177.0],["Black beans, boiled","",132.0,8.9,23.7,0.5,"1 cup",172.0],["Hummus","",166.0,7.9,14.3,9.6,"2 tbsp",30.0],["Protein powder, whey","",400.0,80.0,7.0,6.0,"1 scoop",30.0],["Milk, whole","",61.0,3.2,4.8,3.3,"1 cup",244.0],["Milk, 2% (semi-skimmed)","",50.0,3.3,4.8,2.0,"1 cup",244.0],["Milk, skim","",34.0,3.4,5.0,0.1,"1 cup",245.0],["Curd / plain yogurt, whole milk","dahi",61.0,3.5,4.7,3.3,"1 katori",100.0],["Greek yogurt, plain, nonfat","",59.0,10.2,3.6,0.4,"1 container",170.0],["Greek yogurt, plain, whole milk","",97.0,9.0,4.0,5.0,"1 container",170.0],["Cottage cheese","",98.0,11.1,3.4,4.3,"1/2 cup",113.0],["Cheddar cheese","",403.0,24.9,1.3,33.1,"1 slice",28.0],["Mozzarella","",280.0,28.0,3.1,17.1,"1 oz",28.0],["Cream cheese","",342.0,5.9,4.1,34.0,"1 tbsp",14.0],["Butter","",717.0,0.9,0.1,81.0,"1 tbsp",14.0],["Ghee","",900.0,0.0,0.0,100.0,"1 tsp",5.0],["Ice cream, vanilla","",207.0,3.5,23.6,11.0,"1/2 cup",66.0],["Lassi, sweet","",90.0,2.5,14.0,2.5,"1 glass",250.0],["Olive oil","cooking oil, vegetable oil",884.0,0.0,0.0,100.0,"1 tbsp",13.5],["Peanut butter","",588.0,25.0,20.0,50.0,"1 tbsp",16.0],["Almonds","",579.0,21.2,21.6,49.9,"1 handful",28.0],["Peanuts","",567.0,25.8,16.1,49.2,"1 handful",28.0],["Walnuts","",654.0,15.2,13.7,65.2,"1 handful",28.0],["Cashews","",553.0,18.2,30.2,43.9,"1 handful",28.0],["Chia seeds","",486.0,16.5,42.1,30.7,"1 tbsp",12.0],["Mayonnaise","",680.0,1.0,0.6,75.0,"1 tbsp",14.0],["Ketchup","",101.0,1.0,27.0,0.1,"1 tbsp",17.0],["Soy sauce","",53.0,8.0,4.9,0.6,"1 tbsp",16.0],["Sugar, white","",387.0,0.0,100.0,0.0,"1 tsp",4.2],["Honey","",304.0,0.3,82.4,0.0,"1 tbsp",21.0],["Jaggery","gur",383.0,0.4,98.0,0.1,"1 tsp",5.0],["Apple","",52.0,0.3,13.8,0.2,"1 medium",182.0],["Banana","",89.0,1.1,22.8,0.3,"1 medium",118.0],["Orange","",47.0,0.9,11.8,0.1,"1 medium",131.0],["Mango","",60.0,0.8,15.0,0.4,"1 cup pieces",165.0],["Grapes","",69.0,0.7,18.1,0.2,"1 cup",151.0],["Strawberries","",32.0,0.7,7.7,0.3,"1 cup",152.0],["Blueberries","",57.0,0.7,14.5,0.3,"1 cup",148.0],["Watermelon","",30.0,0.6,7.6,0.2,"1 cup",152.0],["Papaya","",43.0,0.5,10.8,0.3,"1 cup",145.0],["Pineapple","",50.0,0.5,13.1,0.1,"1 cup",165.0],["Pear","",57.0,0.4,15.2,0.1,"1 medium",178.0],["Peach","",39.0,0.9,9.5,0.3,"1 medium",150.0],["Pomegranate seeds","",83.0,1.7,18.7,1.2,"1/2 cup",87.0],["Guava","",68.0,2.6,14.3,1.0,"1 fruit",55.0],["Avocado","",160.0,2.0,8.5,14.7,"1/2 avocado",100.0],["Dates, medjool","",277.0,1.8,75.0,0.2,"1 date",24.0],["Raisins","",299.0,3.1,79.2,0.5,"1 small box",43.0],["Broccoli, cooked","",35.0,2.4,7.2,0.4,"1 cup",156.0],["Spinach, raw","palak",23.0,2.9,3.6,0.4,"1 cup",30.0],["Carrot, raw","",41.0,0.9,9.6,0.2,"1 medium",61.0],["Tomato","",18.0,0.9,3.9,0.2,"1 medium",123.0],["Cucumber","",15.0,0.7,3.6,0.1,"1 cup",104.0],["Onion","",40.0,1.1,9.3,0.1,"1 medium",110.0],["Cauliflower, cooked","",23.0,1.8,4.1,0.5,"1 cup",124.0],["Cabbage","",25.0,1.3,5.8,0.1,"1 cup",89.0],["Green peas, boiled","",84.0,5.4,15.6,0.2,"1 cup",160.0],["Bell pepper (capsicum)","",31.0,1.0,6.0,0.3,"1 medium",119.0],["Sweet corn, cooked","",96.0,3.4,21.0,1.5,"1 ear",90.0],["Mushrooms","",22.0,3.1,3.3,0.3,"1 cup",70.0],["Okra (bhindi), cooked","",22.0,1.9,4.5,0.2,"1 cup",160.0],["Eggplant (brinjal), cooked","",35.0,0.8,8.7,0.2,"1 cup",99.0],["Lettuce","",15.0,1.4,2.9,0.2,"1 cup",36.0],["Tea with milk and sugar","chai, masala chai",45.0,1.3,7.0,1.3,"1 cup",150.0],["Coffee, black","",1.0,0.1,0.0,0.0,"1 cup",240.0],["Latte (whole milk)","",55.0,3.0,4.6,2.9,"1 small",240.0],["Orange juice","",45.0,0.7,10.4,0.2,"1 cup",248.0],["Cola","",42.0,0.0,10.6,0.0,"1 can",355.0],["Beer","",43.0,0.5,3.6,0.0,"1 bottle",355.0],["Red wine","",85.0,0.1,2.6,0.0,"1 glass",150.0],["Coconut water","",19.0,0.7,3.7,0.2,"1 cup",240.0],["Potato chips (crisps)","",536.0,7.0,53.0,35.0,"1 small bag",28.0],["Chocolate, dark (70%)","",598.0,7.8,45.9,42.6,"1 square",10.0],["Chocolate, milk","",535.0,7.6,59.4,29.7,"1 square",10.0],["Cookie, chocolate chip","",488.0,5.4,64.0,24.0,"1 cookie",30.0],["Donut, glazed","",421.0,4.9,51.0,22.0,"1 donut",60.0],["Gulab jamun","",371.0,4.0,55.0,15.0,"1 piece",40.0]];

const EMBI=EMB.map(r=>({name:r[0],al:r[1],k:r[2],p:r[3],c:r[4],f:r[5],sv:[{n:r[6],g:r[7]}],brand:'',src:'gen'}));
const findFood=n=>EMBI.find(x=>x.name===n)||FoodDB.local(n,8).find(x=>x.name===n)||null;
/* foods typical for the chosen country (or matching a search) that fit what is left of today's calorie goal */
function sugFit(q){
  const cl=calLeft(),qq=(q||'').trim();let base;
  if(qq){const T=FoodDB.norm(qq).split(' ').filter(Boolean);
    base=EMBI.filter(x=>{const s=' '+FoodDB.norm(x.name+' '+x.al)+' ';return T.every(t=>s.includes(t))});
    FoodDB.local(qq,20).forEach(it=>{if(!base.some(b=>b.name===it.name))base.push(it)})}
  else base=SUG[CGRP[ctry()]||'gen'].map(n=>EMBI.find(x=>x.name===n)).filter(Boolean);
  const budget=cl?(cl.left>0?Math.min(cl.left,Math.max(250,cl.goal*.35)):100):1e9;
  const L=base.map(it=>{const sv=defSv(it)||{n:'100 g',g:100},f=sv.g/100,kc=it.k*f;return{it,sv,kc,p:it.p*f,pd:it.k?it.p*4/it.k:0,fit:kc<=budget}});
  L.sort((a,b)=>(b.fit-a.fit)||(b.pd-a.pd));
  let list=L;if(!qq){list=L.filter(x=>x.fit);if(!list.length)list=L.slice().sort((a,b)=>a.kc-b.kc).slice(0,6)}
  return{cl,budget,list,q:qq}}
const sugRow=(x,a,cl)=>`<div class="it" data-a="${a}" data-v="${esc(x.it.name)}" role="button" tabindex="0"><div>${esc(x.it.name)}${x.it.brand?` <span class="mu">· ${esc(x.it.brand)}</span>`:''}<div class="mu">${fe(x.kc)} ${eU()} · P ${r1(x.p)} g · ${esc(x.sv.n)}</div><div class="tags">${x.pd>=.25?'<span class="tag">High protein</span>':''}${x.kc<=120?'<span class="tag">Light</span>':''}${cl&&x.fit?'<span class="tag ok">Fits your goal</span>':''}${cl&&!x.fit?'<span class="tag no">Too big for now</span>':''}</div></div><span class="g">${ic('next',22)}</span></div>`;
const sugHead=(cl,q)=>cl?(cl.left>0?`<p class="note" style="margin-top:0"><b>${fe(cl.left)} ${eU()}</b> left today. ${q?'Results':'Smart picks'} for ${esc(cName())}, best protein for the calories first.</p>`:`<p class="note" style="margin-top:0">You have reached today's goal. Showing the lightest options for ${esc(cName())}.</p>`):`<p class="note" style="margin-top:0">Save your details (Details tab) to see which foods fit your calorie goal. Showing foods for ${esc(cName())}.</p>`;
function sugList(q){const r=sugFit(q);
  return sugHead(r.cl,r.q)+(r.list.length?r.list.map(x=>sugRow(x,'suggm',r.cl)).join(''):`<p class="mu">No match. Try another word, or use Search in Add food.</p>`)}
function sugHTML(){const r=sugFit(''),L=r.list.slice(0,6);return L.length?`<h2 style="margin-top:14px">${tr('Suggestions')}</h2>`+sugHead(r.cl,'')+L.map(x=>sugRow(x,'sugg',r.cl)).join(''):''}
function vMenu(){
  const sec=sheet.sec||'lang',p=S.profile||{},imp=U(),ft=p.h?cmToFtIn(p.h):['',''];
  const tabs=[['lang','Language'],['basic','Details'],['foods','Suggestions']].map(([k,l])=>`<button class="${sec===k?'on':''}" data-a="msec" data-v="${k}">${tr(l)}</button>`).join('');
  let b='';
  if(sec==='lang'){
    b=LANGS.map(([k,l])=>`<div class="it" data-a="lang" data-v="${k}" role="button" tabindex="0"><div>${l}</div>${(S.cfg.lang||'en')===k?'<b aria-label="selected">✓</b>':''}</div>`).join('')+`<p class="note">${tr('Menus and main screens are translated. Food names stay in English; names like roti, dal and chawal work in search.')}</p>`;
  }else if(sec==='basic'){
    const hgt=imp?`<div class="row"><label class="fld">Height (ft)<input data-k="hf" type="number" inputmode="numeric" value="${v('hf',ft[0])}"></label><label class="fld">Height (in)<input data-k="hi" type="number" inputmode="numeric" value="${v('hi',ft[1])}"></label></div>`:`<label class="fld">Height (cm)<input data-k="h" type="number" inputmode="decimal" value="${v('h',p.h)}"></label>`;
    b=`<input data-k="name" placeholder="${tr('Your name')}" value="${v('name',p.name)}"><div class="row"><label class="fld">${tr('Age')}<input data-k="age" type="number" inputmode="numeric" value="${v('age',p.age)}"></label><label class="fld">${tr('Sex (for the formula)')}<select data-k="sex">${opts(SEX,form.sex??p.sex)}</select></label></div>
    <div class="row"><label class="fld">${tr('Weight')} (${wU()})<input data-k="w" type="number" inputmode="decimal" value="${v('w',p.w?r1(wOut(p.w)):'')}"></label>${imp?'':hgt}</div>${imp?hgt:''}
    <button class="wide" data-a="msave">${tr('Save')}</button>${msg?`<p class="err">${esc(msg)}</p>`:''}<p class="note">${tr('Activity level and goal are in the Profile tab.')}</p>`;
  }else{
    b=`<label class="fld">${tr('Country')}<select data-k="cty">${opts(COUNTRIES.map(([k,l])=>[l,k]),ctry())}</select></label><input data-k="sq" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search foods, e.g. paneer, chicken, rice" value="${v('sq')}"><div id="sres">${sugList(form.sq)}</div>`;
  }
  const nm=(p.name||'').trim();
  return `<div class="sh" role="dialog" aria-modal="true" aria-label="${tr('Menu')}"><div class="hd"><span class="av sm">${esc((nm[0]||'S').toUpperCase())}</span><b>${esc(nm||'SPOON')}</b><button class="g" data-a="close">${tr('Close')}</button></div><div class="tabs">${tabs}</div>${b}</div>`}

/* ---------- Log item details ---------- */
function vDetail(){
  const {k,i}=sheet.det,food=k==='f',e=food?(S.diary[cur]||[])[i]:(S.acts[cur]||[])[i];
  if(!e)return'';
  const parts=String(e.name||'').split(' · '),title=parts[0],brand=parts.slice(1).join(' · ');
  const when=new Date(cur+'T00:00:00').toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'});
  const meta=[food?e.meal:'Activity',when,e.t].filter(Boolean).map(esc).join(' · ');
  const head=`<div class="hd"><b>${tr('Details')}</b><button class="g" data-a="close">${tr('Close')}</button></div><div class="dt"><div class="${food?'tile':'tile a'}">${food?esc((title[0]||'•').toUpperCase()):ic('dumb',30,'#fff')}</div><div class="dn"><b>${esc(title)}</b>${brand?`<div class="mu">${esc(brand)}</div>`:''}<div class="mu">${meta}</div></div></div>`;
  let body;
  if(food){
    const pk=(+e.p||0)*4,ck=(+e.c||0)*4,fk=(+e.f||0)*9,tot=pk+ck+fk,pc=x=>tot?Math.round(x/tot*100):0;
    const mrow=(l,g,ico,col,kc)=>`<div class="dm"><span class="dl">${ic(ico,16,col)}${l}</span><b>${r1(g)} g</b><div class="bar"><i style="width:${pc(kc)}%;background:${col}"></i></div><small>${pc(kc)}%</small></div>`;
    const per=+e.g>0?`<div class="dr"><span>Per 100 g</span><b>${fe(e.k/e.g*100)} ${eU()} · P ${r1(e.p/e.g*100)} · C ${r1(e.c/e.g*100)} · F ${r1(e.f/e.g*100)}</b></div>`:'';
    body=`<div class="card dk"><div class="num">${fe(e.k)}</div><div class="mu">${eU()}</div></div>
    <div class="dr"><span>Amount</span><b>${e.q?esc(e.q):(+e.g>0?fg(e.g):'1 serving')}</b></div>
    ${+e.g>0&&e.q?`<div class="dr"><span>Weight</span><b>${fg(e.g)}</b></div>`:''}
    <div class="dr"><span>Meal</span><b>${esc(e.meal||'')}</b></div>
    <div class="dr"><span>Logged at</span><b>${esc(e.t||'')||'-'}</b></div>
    <div class="sec" style="margin:14px 0 6px">Macros</div>
    ${mrow('Protein',e.p,'drum','var(--pr)',pk)}${mrow('Carbs',e.c,'leaf','var(--cb)',ck)}${mrow('Fat',e.f,'drop','var(--ft)',fk)}${per}
    <div class="dact"><button class="wide" data-a="detadd">Add again</button><button class="s wide" data-a="detdel">Remove</button></div>`;
  }else{
    body=`<div class="card dk"><div class="num">${fe(e.kcal)}</div><div class="mu">${eU()} burned</div></div>
    <div class="dr"><span>Duration</span><b>${e.min} mins</b></div>
    <div class="dr"><span>Logged at</span><b>${esc(e.t||'')||'-'}</b></div>
    <div class="dact"><button class="s wide" data-a="detdel">Remove</button></div>`;
  }
  return `<div class="sh" role="dialog" aria-modal="true" aria-label="${esc(title)}">${head}${body}</div>`;
}

function vSheet(){
  if(sheet.menu)return vMenu();
  if(sheet.det)return vDetail();
  if(sheet.cam)return `<div class="sh" role="dialog" aria-modal="true" aria-label="Take a photo"><div class="hd"><b>Take a photo</b><button class="g" data-a="stopcam">${tr('Cancel')}</button></div><div class="cam"><video id="cam" playsinline muted autoplay></video></div><p class="note">Point the camera at your plate, then tap Capture.</p><button class="wide" data-a="shoot">Capture</button></div>`;
  const m=sheet.mode;let b='';
  const T=[['search','Search'],['quick','Quick add']];T.push(['ai','AI']);
  const tabs=T.map(([k,l])=>`<button class="${m===k?'on':''}" data-a="mode" data-v="${k}">${tr(l)}</button>`).join('');
  if(m==='search'){
    b=`<div class="row"><input id="q" data-k="q" data-live="1" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search foods" placeholder="${tr('Search any food')}" value="${v('q')}"><button class="s sq" data-a="camera" aria-label="Photograph your meal">${ic('cam',24)}</button></div>`+
      (pick?pickHTML():`<div class="note" id="stat" role="status" aria-live="polite" style="margin-top:0">${statTxt()}</div><div id="res">${resHTML()}</div>`);
  }else if(m==='quick'){
    b=`<input data-k="qn" placeholder="What did you eat?" value="${v('qn')}"><div class="row"><input data-k="qk" type="number" inputmode="decimal" placeholder="${eU()}" value="${v('qk')}"><input data-k="qp" type="number" inputmode="decimal" placeholder="Protein g" value="${v('qp')}"></div><div class="row"><input data-k="qc" type="number" inputmode="decimal" placeholder="Carbs g" value="${v('qc')}"><input data-k="qf" type="number" inputmode="decimal" placeholder="Fat g" value="${v('qf')}"></div><button data-a="quick" style="width:100%">Add</button>`;
  }else if(m==='mine'){
    b=`<p class="note" style="margin-top:0">Save your own foods and recipes. Values are per 100 g. They stay on this device and show up in search.</p>
    <input data-k="mn" placeholder="Name" value="${v('mn')}"><div class="row"><input data-k="mk" type="number" inputmode="decimal" placeholder="${eU()}" value="${v('mk')}"><input data-k="mp" type="number" inputmode="decimal" placeholder="Protein g" value="${v('mp')}"></div><div class="row"><input data-k="mc" type="number" inputmode="decimal" placeholder="Carbs g" value="${v('mc')}"><input data-k="mf" type="number" inputmode="decimal" placeholder="Fat g" value="${v('mf')}"></div>
    <div class="row"><input data-k="ms" type="number" inputmode="decimal" placeholder="1 serving = g (optional)" value="${v('ms')}"><input data-k="mb" inputmode="numeric" placeholder="Barcode (optional)" value="${v('mb')}"></div>
    <button data-a="savemine" class="wide">Save food</button>`+
    (S.custom.length?`<h2 style="margin-top:16px">Your foods</h2>`+S.custom.map((x,i)=>`<div class="it"><div data-a="pickmine" data-v="${i}" role="button" tabindex="0">${esc(x.name)}<div class="mu">${fe(x.k)} ${eU()} / 100 g</div></div><button class="x" data-a="delmine" data-v="${i}" aria-label="Delete ${esc(x.name)}">${ic('close',18)}</button></div>`).join(''):'');
  }else{
    if(!aiReady()){b=`<div class="card"><b>Add an AI key to use this</b><p class="mu" style="margin:6px 0 12px">Photograph or describe a meal and an AI model estimates calories and macros. Paste your own API key once; it stays on this device.</p><button class="wide" data-a="gokey">Add API key</button></div>`}else{
    const pair=()=>`<div class="pair"><button class="s" data-a="camera">${ic('cam',20)}${tr('Camera')}</button><button class="s" data-a="photo">${tr('Choose photo')}</button></div>`;
    b=`${pair()}${sheet.img?`<div class="ph"><img src="${sheet.img}" alt="Meal photo"><button class="x" data-a="rmphoto">Remove</button></div>`:''}<textarea data-k="t" rows="3" placeholder="${sheet.img?'Optional note, e.g. 2 rotis, less oil':'Describe your meal, e.g. chicken salad and a bagel'}">${v('t')}</textarea>
      <button data-a="ai" class="wide" ${sheet.busy?'disabled':''}>${sheet.busy?'Estimating…':tr('Estimate & add').replace('&','&amp;')}</button>
      <p class="note">AI estimates are rough. Check them, and delete entries that look off.${sheet.img?' The photo is sent to your AI provider only for this estimate and is not saved in SPOON.':''}</p>${sheet.err?`<p class="err">${esc(sheet.err)}</p>`:''}`}
  }
  return `<div class="sh" role="dialog" aria-modal="true" aria-label="Add food"><div class="hd"><b>${tr('Add to')} ${esc(sheet.meal)}</b><button class="g" data-a="close">${tr('Close')}</button></div><div class="tabs">${tabs}</div>${b}</div>`;
}
const pushFood=(items)=>{const L=S.diary[cur]=S.diary[cur]||[];items.forEach(e=>{e.t=e.t||nowT();L.push(e);S.recent=[{...e,at:Date.now()},...S.recent.filter(r=>r.name!==e.name)].slice(0,RECENT_MAX)});save();sheet=null;form={};anim=true;haptic('success');render()};

/* ---------- Live search: local results appear instantly while typing; online results are a background top-up ---------- */
let qT=0,qAC=null,qSeq=0;
function onQuery(){
  const q=(form.q||'').trim();
  clearTimeout(qT);qSeq++;qAC&&qAC.abort();
  sheet.nf=null;sheet.err='';sheet.errCode='';sheet.busy=false;sheet.st='';
  if(/^\d{8,14}$/.test(q)){res=[];paint();qT=setTimeout(()=>lookBarcode(q),200);return}
  res=q?FoodDB.local(q):[];
  sheet.aiR=[];clearTimeout(aiT);sheet.sa='';
  if(q.length>=2){sheet.st='loading';qT=setTimeout(()=>remote(q),300);aiSearch(q,qSeq)}
  paint()}
/* AI helper: when an API key is set, ask the AI for matching foods while the online search runs (cached per query) */
const aiCache=new Map();let aiT=0;
function aiSearch(q,my){
  if(!aiReady()||q.length<3)return;
  sheet.sa='loading';
  aiT=setTimeout(async()=>{
    try{
      const ck=provOf()+'|'+q.toLowerCase();let items=aiCache.get(ck);
      if(!items){
        const P='You are a nutrition database inside a calorie tracker. The person is typing a food name: "'+q.replace(/"/g,"'")+'". Return up to 4 REAL edible foods or drinks they most likely mean (typical for locale '+(navigator.language||'en')+'), with values PER 100 g. STRICT RULES: only include things people actually eat or drink. If the text is not a food or drink (an object, a person, a place, gibberish, a random word, a sentence that is not about food), return exactly {"items":[]}. Never invent nutrition values for non-food things. Reply with ONLY JSON, no other text: {"items":[{"name":string,"edible":true,"kcal":number,"protein_g":number,"carbs_g":number,"fat_g":number,"serving":string,"serving_g":number}]}';
        const txt=await callAI(P,'');
        const a=JSON.parse(txt.replace(/<think>[\s\S]*?<\/think>/g,'').replace(/```json|```/g,'').trim()).items||[];
        items=a.filter(i=>i&&i.name&&i.edible===true&&isFinite(+i.kcal)&&+i.kcal>=0&&+i.kcal<=900&&(+i.protein_g||0)+(+i.carbs_g||0)+(+i.fat_g||0)<=101).slice(0,4).map((i,n)=>({id:'ai'+n,code:'',name:String(i.name).trim(),brand:'',k:+i.kcal,p:+i.protein_g||0,c:+i.carbs_g||0,f:+i.fat_g||0,sv:(+i.serving_g>0&&+i.serving_g<=2000)?[{n:String(i.serving||'1 serving'),g:+i.serving_g}]:[],src:'ai'}));
        aiCache.set(ck,items);
      }
      if(my!==qSeq||!sheet)return;
      sheet.aiR=items;sheet.sa='';res=[...res.filter(x=>x.src!=='ai'),...items];
    }catch(e){if(my!==qSeq||!sheet)return;sheet.sa='error'}
    paint()},800)}
async function remote(q){
  const my=qSeq;qAC=new AbortController();
  try{
    const r=await FoodDB.online(q,qAC.signal);if(my!==qSeq||!sheet)return;
    const base=res.filter(x=>x.src!=='ai'),seen=new Set(base.map(x=>x.code||x.id));res=[...base,...r.filter(x=>!seen.has(x.code||x.id))].slice(0,40).concat(sheet.aiR||[]);sheet.st='';
  }catch(e){if(e.name==='AbortError'&&my!==qSeq)return;if(my!==qSeq||!sheet)return;sheet.st=navigator.onLine===false?'offline':'error'}
  paint()}
async function lookBarcode(code){
  if(!sheet)return;sheet.busy=true;sheet.err='';sheet.errCode='';sheet.nf=null;sheet.mode='search';pick=null;paint();
  try{const it=await FoodDB.lookup(code);if(!sheet)return;sheet.busy=false;if(it){pick=it;initPick()}else sheet.nf=code;form.q=code}
  catch(e){if(!sheet)return;sheet.busy=false;sheet.errCode=code;sheet.err=navigator.onLine===false?"You're offline and this barcode isn't saved on your phone yet.":'Could not reach the food database. Check your connection and try again.';haptic('warn')}
  render();updPick()}

const PROV={
  gemini:{name:'Google Gemini',model:'gemini-flash-lite-latest'},
  ollama:{name:'Ollama Cloud',model:'qwen3-vl:235b'},
  xai:{name:'xAI Grok',model:'grok-4-fast'},
  groq:{name:'Groq',model:'qwen/qwen3.6-27b'},
  anthropic:{name:'Anthropic Claude',model:'claude-haiku-5-5'}
};

/* Built-in AI: SPOON's keys live on a small server (see worker.js), never in this file.
   Paste your deployed Worker URL below. Leave '' to require each user's own key. */
const PROXY_URL='';
const PROXY_PROVS=['gemini','xai'];
const DEFAULT_PROV='ollama'; // built-in AI starts on Ollama Cloud; users can switch or use their own key in Profile → AI
const MODELS={ollama:['qwen3-vl:235b','gpt-oss:120b'],gemini:['gemini-flash-lite-latest','gemini-flash-latest'],xai:['grok-4-fast','grok-4'],groq:['qwen/qwen3.6-27b'],anthropic:['claude-haiku-5-5','claude-sonnet-5-5']};
/* Built-in keys: visible to anyone who views this file. Set a spending limit on each key's account. */
const BUILTIN_KEYS={ollama:'bc3a1f13654a40cbbcf3857248e452e8.tti55Bks7MjjOK5hV3QaKb3r',xai:'',gemini:''};
const HAS_DEFAULT=()=>!!(PROXY_URL||BUILTIN_KEYS.ollama||BUILTIN_KEYS.xai||BUILTIN_KEYS.gemini);
const aiReady=()=>!!(S.cfg.key||HAS_DEFAULT());
const provOf=()=>S.cfg.provider||(!S.cfg.key&&HAS_DEFAULT()?DEFAULT_PROV:String(S.cfg.key).startsWith('sk-ant')?'anthropic':'gemini');
const modelOf=p=>{const m=(S.cfg.model||'').trim();return m&&(p==='anthropic'||!/^claude/i.test(m))?m:PROV[p].model};
async function callAI(prompt,img){
  let p=provOf();if(!S.cfg.key&&!PROXY_URL&&!BUILTIN_KEYS[p])p=DEFAULT_PROV;const m=modelOf(p),k=S.cfg.key||BUILTIN_KEYS[p]||'',b64=img?img.split(',')[1]:'',mime=img?((img.match(/^data:([^;]+)/)||[])[1]||'image/jpeg'):'',isPdf=mime==='application/pdf';let r,j;
  if(isPdf&&(p==='groq'||p==='xai'||p==='ollama'))throw new Error(PROV[p].name+' cannot read PDFs. Choose Gemini.');
  if(!k&&PROXY_URL){
    const pp=PROXY_PROVS.includes(p)?p:DEFAULT_PROV,mm=PROXY_PROVS.includes(p)?m:PROV[pp].model;
    r=await fetch(PROXY_URL,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({provider:pp,model:mm,prompt,img:img||''})});
    j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||('AI service error '+r.status));
    return j.text||'';
  }
  if(p==='gemini'){
    r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':k},body:JSON.stringify({contents:[{parts:[{text:prompt},...(b64?[{inlineData:{mimeType:mime,data:b64}}]:[])]}],generationConfig:{responseMimeType:'application/json',temperature:.2,maxOutputTokens:8192}})});
    j=await r.json();if(!r.ok)throw new Error(j.error?.message||r.status);
    return(j.candidates?.[0]?.content?.parts||[]).map(x=>x.text||'').join('');
  }
  if(p==='groq'||p==='xai'||p==='ollama'){
    r=await fetch(p==='ollama'?'https://ollama.com/v1/chat/completions':p==='xai'?'https://api.x.ai/v1/chat/completions':'https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+k},body:JSON.stringify({model:m,temperature:.2,max_tokens:6000,response_format:{type:'json_object'},messages:[{role:'user',content:b64?[{type:'text',text:prompt},{type:'image_url',image_url:{url:img}}]:prompt}]})});
    j=await r.json();if(!r.ok)throw new Error(j.error?.message||r.status);
    return j.choices?.[0]?.message?.content||'';
  }
  r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':k,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify({model:m,max_tokens:4096,messages:[{role:'user',content:b64?[{type:isPdf?'document':'image',source:{type:'base64',media_type:mime,data:b64}},{type:'text',text:prompt}]:prompt}]})});
  j=await r.json();if(!r.ok)throw new Error(j.error?.message||r.status);
  return j.content.map(x=>x.text||'').join('');
}
async function ai(){
  const t=(form.t||'').trim(),img=sheet.img||'';if(!t&&!img)return;sheet.busy=true;sheet.err='';render();
  const P='You are a nutrition expert. Estimate calories and macros for each food in this meal using typical portions (assume typical portions for the region with locale code '+(navigator.language||'en')+' when unclear). '+(img?'The meal is shown in the attached photo: identify each food and judge the portion size from the photo. ':'')+'Only include real edible foods or drinks. If the text or photo contains no food or drink (an object like a keyboard, gibberish, or anything not eaten), reply with exactly {\"items\":[]}. Never invent calories for non-food things. Always report grams for macros and kcal for energy, whatever units the person uses. Reply with ONLY JSON, no other text: {"items":[{"name":string,"kcal":number,"protein_g":number,"carbs_g":number,"fat_g":number}]}. '+(t?'Meal description: '+t:'');
  try{
    const txt=await callAI(P,img);
    const items=JSON.parse(txt.replace(/<think>[\s\S]*?<\/think>/g,'').replace(/```json|```/g,'').trim()).items;
    if(!items?.length)throw new Error('No food found in that. Try describing something edible.');
    pushFood(items.map(i=>({meal:sheet.meal,name:String(i.name||t||'Meal'),k:+i.kcal||0,p:+i.protein_g||0,c:+i.carbs_g||0,f:+i.fat_g||0})));
  }catch(e){sheet.busy=false;sheet.err='AI failed: '+e.message;haptic('warn');render()}
}

/* ---------- Camera: meal photo ---------- */
function shrink(file,max=1024){return new Promise((ok,no)=>{const u=URL.createObjectURL(file),im=new Image();
  im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height)),cv=document.createElement('canvas');cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);URL.revokeObjectURL(u);ok(cv.toDataURL('image/jpeg',.82))};
  im.onerror=()=>{URL.revokeObjectURL(u);no(new Error('bad image'))};im.src=u})}
['#pic','#snap'].forEach(id=>$(id).addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f||!sheet)return;
  try{sheet.img=await shrink(f);sheet.err='';sheet.mode='ai'}catch(x){sheet.err='Could not read that photo.'}render()}));

/* ---------- Live camera for meal photos ---------- */
let stream=null;
const stopCam=()=>{if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}};
async function startCam(){
  const vd=$('#cam');if(!vd)return;
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})}
  catch(e){stopCam();if(sheet){sheet.cam=false;sheet.mode='ai';sheet.err='Camera access was blocked. Allow camera permission in your browser or phone settings, or tap Choose photo.';render()}return}
  if(!sheet||!sheet.cam||!$('#cam')){stopCam();return}
  vd.srcObject=stream;try{await vd.play()}catch(e){}
}
function shoot(){
  const vd=$('#cam');if(!vd||!vd.videoWidth)return;
  const k=Math.min(1,1024/Math.max(vd.videoWidth,vd.videoHeight)),cv=document.createElement('canvas');
  cv.width=Math.round(vd.videoWidth*k);cv.height=Math.round(vd.videoHeight*k);cv.getContext('2d').drawImage(vd,0,0,cv.width,cv.height);
  sheet.img=cv.toDataURL('image/jpeg',.82);stopCam();sheet.cam=false;sheet.mode='ai';sheet.err='';
}

/* ---------- Trends ---------- */
function vTrends(){
  const c=calc(),goal=c?c.goal:2000,days=[...Array(7)].map((_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return dk(d)});
  const D=days.map(d=>sum(S.diary[d]||[])),mx=Math.max(goal*1.15,...D.map(x=>x.k)),H=162,B=172;
  const bars=D.map((x,i)=>{const X=i*44+10,hg=goal/mx*H,hk=x.k/mx*H,isT=i===6,wd=new Date(days[i]+'T00:00:00').toLocaleDateString(undefined,{weekday:'short'});
    return `<rect x="${X}" y="${B-hg}" width="16" height="${hg}" rx="6" fill="url(#ht)"/><rect x="${X+10}" y="${B-hk}" width="16" height="${Math.max(hk,0)}" rx="6" fill="${isT?'var(--lime-d)':'var(--lime)'}" opacity="${x.k?1:0}"/>${x.k?`<text x="${X+18}" y="${B-Math.max(hk,hg)-6}" text-anchor="middle">${R(x.k/goal*100)}%</text>`:''}<text x="${X+18}" y="188" text-anchor="middle">${wd}</text>`}).join('');
  const W=S.weights,lw=W[W.length-1],pw=W[W.length-2],mins=days.map(d=>(S.acts[d]||[]).reduce((a,x)=>a+x.min,0)),tm=mins.reduce((a,x)=>a+x,0),mm=Math.max(...mins,1);
  const lg=D.filter(x=>x.k>0),avg=lg.length?R(lg.reduce((a,x)=>a+x.k,0)/lg.length):0,wt=S.water[TODAY()]||0,wg=waterGoal();
  return `<div class="card stat"><div class="mu">Calories today</div><span class="tg">Target: <b>${c?fe(goal):'–'} ${eU()}</b></span><div class="big">${fe(D[6].k)} <small class="mu" style="font-size:20px;font-weight:500">${eU()}</small></div>
  <svg viewBox="0 0 320 196" width="100%" style="margin-top:14px"><defs><pattern id="ht" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="5" fill="var(--hatch)"/></pattern></defs>${bars}</svg>
  <p class="mu" style="margin:6px 0 0">Daily average ${fe(avg)} ${eU()} over ${lg.length} logged day${lg.length===1?'':'s'}</p></div>
  <div class="two"><div class="card q"><span class="mu">Exercise</span><div class="mini">${mins.map(m=>`<i style="height:${m/mm*100}%;opacity:${m?1:.25}"></i>`).join('')}</div><b>${(tm/60).toFixed(1)} <small>hours</small></b></div>
  <div class="card q"><span class="mu">Weight</span><div class="mini" style="align-items:center"><span class="ib" style="background:var(--lime-l)">${ic('user',20)}</span></div><b>${lw?r1(wOut(lw.w)):'–'} <small>${wU()}</small></b>${lw&&pw?`<small>${r1(wOut(lw.w-pw.w))>0?'+':''}${r1(wOut(lw.w-pw.w))} ${wU()} since ${pw.d.slice(5)}</small>`:''}</div></div>
  <div class="two"><div class="card q"><span class="mu">Water</span><div class="mini drops" style="align-items:center">${[...Array(5)].map((_,i)=>`<span style="opacity:${wt/wg>(i)/5?1:.2}">${ic('drop',22)}</span>`).join('')}</div><b>${fwater(wt)} <small>/ ${fwater(wg)} ${wunit()}</small></b></div>
  <div class="card q"><span class="mu">Daily average</span><div class="mini" style="align-items:center"><span class="ib" style="background:#fdf0cf">${ic('flame',20,'#e8a317')}</span></div><b>${fe(avg)} <small>${eU()}</small></b></div></div>`;
}

/* ---------- Train ---------- */
function vTrain(){
  const A=S.acts[cur]||[],Lf=S.lifts[cur]||[],all=Object.values(S.lifts).flat();
  const best=n=>Math.max(0,...all.filter(x=>x.n.toLowerCase()===n.toLowerCase()).map(x=>x.w));
  const vol=Lf.reduce((a,x)=>a+x.s*x.r*x.w,0);
  return `${strip()}
  <div class="card"><h2>Cardio / activity</h2>
  <select data-k="an">${opts(ACT.map(a=>[a[0],a[0]]),form.an)}</select>
  <div class="row"><input data-k="am" type="number" inputmode="numeric" placeholder="Minutes" value="${v('am')}"><input data-k="ak" type="number" inputmode="numeric" placeholder="${eU()} (optional)" value="${v('ak')}"></div>
  <button data-a="addact" style="width:100%">Log activity</button><p class="note">Burn is estimated from MET values and your weight. Exercise calories are added to your day’s target.</p>
  ${A.map((a,i)=>`<div class="it"><div>${esc(a.name)}<div class="mu">${a.min} min</div></div><span class="k">−${fe(a.kcal)}</span><button class="x" data-a="delact" data-v="${i}" aria-label="Remove">${ic('close',18)}</button></div>`).join('')}</div>
  <div class="card"><h2>Lifting log</h2>
  <input data-k="ln" placeholder="Exercise (e.g. Bench press)" value="${v('ln')}">
  <div class="row"><input data-k="ls" type="number" inputmode="numeric" placeholder="Sets" value="${v('ls')}"><input data-k="lr" type="number" inputmode="numeric" placeholder="Reps" value="${v('lr')}"><input data-k="lw" type="number" inputmode="decimal" placeholder="${U()?'Lb':'Kg'}" value="${v('lw')}"></div>
  <button data-a="addlift" style="width:100%">Add set</button>
  ${Lf.length?`<p class="mu" style="margin-top:10px">Total volume: <b>${R(wOut(vol))} ${wU()}</b></p>`:''}
  ${Lf.map((x,i)=>`<div class="it"><div>${esc(x.n)}<div class="mu">${x.s} × ${x.r} @ ${r1(wOut(x.w))} ${wU()} · best ${r1(wOut(best(x.n)))} ${wU()}</div></div><button class="x" data-a="dellift" data-v="${i}" aria-label="Remove">${ic('close',18)}</button></div>`).join('')}</div>`;
}

/* ---------- Profile ---------- */
const seg=(key,val,items)=>`<div class="tabs">${items.map(([l,x])=>`<button class="${val===x?'on':''}" data-a="cfg" data-k2="${key}" data-v="${x}" aria-pressed="${val===x}">${l}</button>`).join('')}</div>`;
const sw=(on,a,label)=>`<button class="sw ${on?'on':''}" data-a="${a}" role="switch" aria-checked="${on}" aria-label="${label}"></button>`;
function vMe(){
  const p=S.profile||{},c=calc(),imp=U();
  const ft=p.h?cmToFtIn(p.h):['',''];
  const hgt=imp?`<div class="row"><label class="fld">Height (ft)<input data-k="hf" type="number" inputmode="numeric" placeholder="ft" value="${v('hf',ft[0])}"></label><label class="fld">Height (in)<input data-k="hi" type="number" inputmode="numeric" placeholder="in" value="${v('hi',ft[1])}"></label></div>`
    :`<label class="fld">Height (cm)<input data-k="h" type="number" inputmode="decimal" placeholder="cm" value="${v('h',p.h)}"></label>`;
  return `<div class="card"><h2>Units</h2>${seg('units',S.cfg.units,[['Metric (kg, cm)','metric'],['Imperial (lb, ft)','imperial']])}${seg('energy',S.cfg.energy,[['Calories (kcal)','kcal'],['Kilojoules (kJ)','kj']])}<p class="note" style="margin-top:0">Your data is always stored in one standard form, so switching never changes your history.</p></div>
  <div class="card">
  <input data-k="name" placeholder="Your name" value="${v('name',p.name)}"><div class="row"><label class="fld">Age<input data-k="age" type="number" inputmode="numeric" placeholder="Age" value="${v('age',p.age)}"></label><label class="fld">Sex (for the formula)<select data-k="sex" aria-label="Sex used for the calorie formula">${opts(SEX,form.sex??p.sex)}</select></label></div>
  <div class="row"><label class="fld">Weight (${wU()})<input data-k="w" type="number" inputmode="decimal" placeholder="${wU()}" value="${v('w',p.w?r1(wOut(p.w)):'')}"></label>${imp?'':hgt}</div>${imp?hgt:''}
  <select data-k="act" aria-label="Activity level">${opts(ACTF.map(a=>[a[0],a[1]]),form.act??p.act??1.375)}</select>
  <select data-k="adj" aria-label="Goal">${opts(GOALS(),form.adj??p.adj??0)}</select>
  <button data-a="saveP" style="width:100%">Calculate &amp; save</button>${msg?`<p class="err">${esc(msg)}</p>`:''}</div>
  ${c?`<div class="card"><h2>Your numbers</h2><div class="mu">Maintenance energy</div><div class="big">${fe(c.maint)} <span class="mu">${eU()}/day</span></div>
  <p class="mu">Resting (BMR): ${fe(c.bmr)} ${eU()}<br>Daily goal: <b>${fe(c.goal)} ${eU()}</b><br>BMI: ${c.bmi.toFixed(1)} (${bmiCat(c.bmi)})</p>
  ${c.floored?`<p class="note">Your goal was raised to ${fe(c.floor)} ${eU()}, a commonly used minimum. Eating less than that should be done with a doctor or dietitian.</p>`:''}
  <p class="note">Mifflin–St Jeor equation × activity level. It’s an estimate: adjust after 2–3 weeks based on your weight trend. Not medical advice.</p></div>`:''}
  ${planCard()}
  <div class="card"><h2>Your data</h2><p class="note" style="margin-top:0">Everything is stored only on this device. Clearing website data deletes it, so save a backup now and then.</p>
  <div class="pair"><button class="s" data-a="backup">${ic('download',20)}Backup</button><button class="s" data-a="restore">${ic('upload',20)}Restore</button></div>
  <div class="pair"><button class="s" data-a="sheets">${ic('sheet',20)}Google Sheets</button><button class="s" data-a="pdf">${ic('pdf',20)}PDF</button></div>
  <div class="pair"><button class="s" data-a="csv">${ic('download',20)}CSV</button><button class="s" style="color:var(--bad)" data-a="wipe">Delete all</button></div>
  <p class="note">Exports use kcal, grams and ml. Backup is a JSON file you can restore on any device (it never contains your AI key).</p></div>
  <details class="card adv" ${advOpen?'open':''}><summary>AI (camera and meal description)</summary>
  <p class="note">Describe or photograph a meal and AI estimates it. ${HAS_DEFAULT()?'The default AI is <b>Ollama Cloud</b> and works without any setup. You can also switch to another model, or use your own API key (Ollama, Gemini, Grok, Groq or Claude): paste it below and it stays in this browser and is sent only to the provider you pick.':'Paste your own API key; it stays in this browser and is sent only to the provider you pick.'} Providers may keep prompts, so only send meals.</p>
  <select data-k="provider" aria-label="AI provider">${opts(Object.entries(PROV).map(([k,x])=>[x.name,k]),form.provider??provOf())}</select>
  <input data-k="key" type="password" autocomplete="off" placeholder="${HAS_DEFAULT()?'Use your own API key (optional)':'API key'}" value="${v('key',S.cfg.key)}"><input data-k="model" list="spoon-models" placeholder="Model (pick one or type; empty = default)" value="${v('model',S.cfg.model)}"><datalist id="spoon-models">${(MODELS[form.provider??provOf()]||[]).map(m=>`<option value="${m}">`).join('')}</datalist><button class="s" data-a="saveAI" style="width:100%">Save AI settings</button><p class="note">The AI tab and the camera button in Add food use this key.</p></details>
  <div class="card lime"><div><h2 style="margin-bottom:6px">Support SPOON</h2><p class="note" style="margin:0 0 14px">SPOON is free, with no ads and no tracking. If it helps you, you can buy me a coffee. Totally optional.</p><a class="btn" href="https://buymeacoffee.com/ranex" target="_blank" rel="noopener noreferrer"><svg width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="m480-120-58-52q-101-91-167-157T150-447.5Q111-500 95.5-544T80-634q0-94 63-157t157-63q52 0 99 22t81 62q34-40 81-62t99-22q94 0 157 63t63 157q0 46-15.5 90T810-447.5Q771-395 705-329T558-172l-78 52Z"/></svg> Buy me a coffee</a></div></div>`;
}
function saveP(){
  const w=wIn(+(form.w??r1(wOut(S.profile?.w||0)))),a=+(form.age??S.profile?.age);
  let h;if(U()){const ft=S.profile?cmToFtIn(S.profile.h):[0,0];h=((+(form.hf??ft[0])||0)*12+(+(form.hi??ft[1])||0))*IN}else h=+(form.h??S.profile?.h);
  const sex=form.sex??S.profile?.sex??'m',act=+(form.act??S.profile?.act??1.375),adj=+(form.adj??S.profile?.adj??0);
  if(!(a>0&&w>0&&h>0)){msg='Please fill in age, weight and height.';return render()}
  if(a<13||a>110||w<20||w>400||h<90||h>250){msg='Those numbers look unusual. Please double-check age, weight and height.';return render()}
  S.profile={name:(form.name??S.profile?.name??'').trim(),age:a,sex,w:Math.round(w*100)/100,h:Math.round(h*10)/10,act,adj};msg='';
  const last=S.weights[S.weights.length-1];
  if(!last||Math.abs(last.w-S.profile.w)>.001){S.weights=S.weights.filter(x=>x.d!==TODAY());S.weights.push({d:TODAY(),w:S.profile.w})}
  save();form={};render();
}


/* ---------- Export: rows, toast, PDF ---------- */
function exportRows(){
  const r=[['Date','Type','Meal','Item','Amount','kcal (activity = burned, negative)','Protein g','Carbs g','Fat g']];
  [...new Set([...Object.keys(S.diary),...Object.keys(S.acts),...Object.keys(S.water)])].sort().forEach(d=>{
    (S.diary[d]||[]).forEach(e=>r.push([d,'Food',e.meal,e.name,e.g?R(e.g)+' g':'',R(e.k),R(e.p),R(e.c),R(e.f)]));
    (S.acts[d]||[]).forEach(a=>r.push([d,'Activity','',a.name,a.min+' min',-R(a.kcal),'','','']));
    if(S.water[d])r.push([d,'Water','','Water',S.water[d]+' ml','','','','']);
  });
  return r}
let toastT;function toast(t){let e=$('#toast');if(!e){e=document.createElement('div');e.id='toast';document.body.append(e)}e.textContent=t;e.className='on';clearTimeout(toastT);toastT=setTimeout(()=>e.className='',4200)}
function makePDF(){
  const W=595,H=842,M=40,LH=14,pages=[[]],ink='0.07 0.07 0.07 rg';let y=H-M-4;
  const esc2=t=>String(t).replace(/[^\x20-\x7E\xA0-\xFF]/g,'?').replace(/[\\()]/g,'\\$&');
  const line=(cells,bold,gap)=>{if(y<M+LH+(gap||0)){pages.push([]);y=H-M-4}y-=LH+(gap||0);const p=pages[pages.length-1];
    cells.forEach(([x,t])=>p.push(`BT /${bold?'F2':'F1'} ${bold?10.5:9.5} Tf ${ink} ${x} ${y} Td (${esc2(t)}) Tj ET`));return p};
  const rule=()=>pages[pages.length-1].push(`0.85 0.85 0.87 RG 0.6 w ${M} ${y-4} m ${W-M} ${y-4} l S`);
  const c=calc(),fmt=d=>new Date(d+'T00:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
  line([[M,'SPOON diary']],true);pages[0].push(`BT /F2 20 Tf ${ink} ${M} ${H-M-8} Td (SPOON diary) Tj ET`);pages[0].shift();y-=10;
  line([[M,'Saved '+new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})+(c?'   |   Daily goal '+c.goal+' kcal':'')]]);
  const days=[...new Set([...Object.keys(S.diary),...Object.keys(S.acts),...Object.keys(S.water)])].sort().reverse();
  if(!days.length)line([[M,'Nothing logged yet.']],false,10);
  days.forEach(d=>{const L=S.diary[d]||[],A=S.acts[d]||[],t=sum(L);
    line([[M,fmt(d)],[270,R(t.k)+' kcal'],[350,'P '+R(t.p)+'  C '+R(t.c)+'  F '+R(t.f)]],true,12);rule();
    L.forEach(e=>line([[M+6,e.meal],[M+70,String(e.name).slice(0,40)],[360,e.g?R(e.g)+' g':''],[405,R(e.k)+' kcal'],[465,'P '+R(e.p)],[500,'C '+R(e.c)],[532,'F '+R(e.f)]]));
    A.forEach(a=>line([[M+6,'Activity'],[M+70,a.name+', '+a.min+' min'],[405,'-'+R(a.kcal)+' kcal']]));
    if(S.water[d])line([[M+6,'Water'],[M+70,S.water[d]+' ml']]);
  });
  const o=['','','<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>','<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'],kids=[];
  pages.forEach(ops=>{const st=ops.join('\n'),ci=o.push(`<</Length ${st.length}>>\nstream\n${st}\nendstream`),pi=o.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${ci} 0 R>>`);kids.push(pi+' 0 R')});
  o[0]='<</Type/Catalog/Pages 2 0 R>>';o[1]=`<</Type/Pages/Kids[${kids.join(' ')}]/Count ${kids.length}>>`;
  let out='%PDF-1.4\n';const off=[];o.forEach((b,i)=>{off.push(out.length);out+=`${i+1} 0 obj\n${b}\nendobj\n`});
  const x=out.length;out+=`xref\n0 ${o.length+1}\n0000000000 65535 f \n`+off.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size ${o.length+1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return new Blob([Uint8Array.from(out,ch=>ch.charCodeAt(0)&255)],{type:'application/pdf'});
}

/* ---------- Diet plan ---------- */
const DAYK=['sun','mon','tue','wed','thu','fri','sat'];
let planBusy=false,planErr='';
const mealOf=s=>{s=String(s||'').toLowerCase();return/break|morning|early/.test(s)?'Breakfast':/lunch|noon|brunch/.test(s)?'Lunch':/dinner|supper|night/.test(s)?'Dinner':'Snack'};
const planDay=(d=cur)=>{const P=S.plan;if(!P||!P.days)return[];const w=new Date(d+'T00:00:00').getDay();return P.days[w]||P.days.all||[]};
const cleanItem=i=>({meal:mealOf(i.meal),name:String(i.name||'').trim().slice(0,80),q:String(i.q??i.qty??'').trim().slice(0,40),k:Math.max(0,+(i.k??i.kcal)||0),p:Math.max(0,+(i.p??i.protein_g)||0),c:Math.max(0,+(i.c??i.carbs_g)||0),f:Math.max(0,+(i.f??i.fat_g)||0)});
function cleanPlan(raw,name){
  if(!raw||typeof raw!=='object'||!raw.days||typeof raw.days!=='object')return null;
  const days={};
  for(const key of Object.keys(raw.days)){
    const s=String(key).toLowerCase().replace(/\s+/g,'');let idx;
    if(/^[0-6]$/.test(s))idx=+s;else if(/^(all|daily|everyday|any)$/.test(s))idx='all';else idx=DAYK.indexOf(s.slice(0,3));
    if(idx===-1||!Array.isArray(raw.days[key]))continue;
    const items=raw.days[key].map(cleanItem).filter(i=>i.name&&i.k<=3000).slice(0,60);
    if(items.length)days[idx]=(days[idx]||[]).concat(items);
  }
  return Object.keys(days).length?{name:String(raw.name||name||'My diet plan').slice(0,60),at:Date.now(),days}:null}
/* no AI key: read simple text such as "Breakfast: 2 eggs, 1 toast (200 kcal)" and match foods in the built-in database */
function parsePlanText(t){
  const days={};let day='all',meal='Snack';
  const add=it=>{(days[day]=days[day]||[]).push(it)};
  const dre=/^(sun|mon|tue|wed|thu|fri|sat)[a-z]*\s*[:\-–]?\s*$/i,mre=/^(breakfast|brunch|lunch|dinner|supper|snacks?|morning|evening|early morning|pre-?workout|post-?workout)\b/i;
  for(let line of String(t).split(/\r?\n/)){
    line=line.replace(/^[\s>*#•\-–]+/,'').trim();if(!line)continue;
    const dm=line.match(dre);if(dm){day=DAYK.indexOf(dm[1].toLowerCase());continue}
    const mm=line.match(mre);
    if(mm){meal=mealOf(mm[1]);line=line.slice(mm[0].length).replace(/^\s*(\([^)]*\))?\s*[:\-–]?\s*/,'');if(!line)continue}
    for(let seg of line.split(/[,;•]|\s\+\s|\s&\s/)){
      seg=seg.trim();if(!/[a-z]{2}/i.test(seg))continue;
      const kc=seg.match(/(\d+(?:\.\d+)?)\s*(?:kcal|cal)\b/i);
      let name=seg.replace(/\(?\s*\d+(?:\.\d+)?\s*(?:kcal|cal)\b\s*\)?/i,'').replace(/[()\-–:]+\s*$/,'').replace(/\s{2,}/g,' ').trim();
      if(name.length<2)continue;
      const lead=name.match(/^(\d+(?:\.\d+)?)\s*(x|g|gm|grams?|ml)?\s+(.+)$/i);
      const num=lead?+lead[1]:0,unit=lead&&lead[2]?lead[2].toLowerCase():'',term=lead?lead[3]:name;
      const hit=FoodDB.local(term,1)[0];let k=0,p=0,c=0,f=0,q='';
      if(hit){
        const s=defSv(hit),grams=/^(g|gm|gram|grams|ml)$/.test(unit);
        const g=grams?num:(s?s.g:100)*((unit==='x'||!unit)&&num?num:1);
        k=hit.k*g/100;p=hit.p*g/100;c=hit.c*g/100;f=hit.f*g/100;q=R(g)+' g';
        if(kc&&k>0){const m=+kc[1]/k;p*=m;c*=m;f*=m;k=+kc[1]}
      }else if(kc)k=+kc[1];
      add({meal,name:name.charAt(0).toUpperCase()+name.slice(1),q,k:R(k),p:r1(p),c:r1(c),f:r1(f)});
    }
  }
  return{days}}
async function aiPlan(text,img){
  const P=`You turn a diet plan into JSON. The plan is ${img?'in the attached file. ':'below. '}Include only real foods and drinks that the plan lists. If the meals differ by weekday, use the keys sun, mon, tue, wed, thu, fri, sat. If it is the same every day, use the single key "all". Each item looks like {"meal":"Breakfast","name":"Oats with milk","qty":"1 bowl","kcal":320,"protein_g":12,"carbs_g":50,"fat_g":8}. The meal must be Breakfast, Lunch, Dinner or Snack. Use the plan's own numbers when it gives them, otherwise estimate typical values for the stated quantity. Keep qty short. If this is not a diet plan or lists no food, reply {"days":{}}. Reply with ONLY JSON, no other text: {"name":string,"days":{"all":[...]}}.`+(text?'\n\nPLAN:\n'+text.slice(0,12000):'');
  const txt=await callAI(P,img||'');
  return JSON.parse(txt.replace(/<think>[\s\S]*?<\/think>/g,'').replace(/```json|```/g,'').trim())}
const fileURL=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error('Could not open that PDF'));r.readAsDataURL(f)});
let pdfLib=null;
function loadPdfJs(){
  if(pdfLib)return pdfLib;
  return pdfLib=new Promise((ok,no)=>{
    if(window.pdfjsLib)return ok(window.pdfjsLib);
    const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload=()=>{window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';ok(window.pdfjsLib)};
    s.onerror=()=>{pdfLib=null;no(new Error('Could not load the PDF reader. Check your connection.'))};
    document.head.append(s)})}
async function pdfText(file){
  const lib=await loadPdfJs(),doc=await lib.getDocument({data:await file.arrayBuffer()}).promise,out=[];
  for(let n=1;n<=Math.min(doc.numPages,20);n++){
    const tc=await (await doc.getPage(n)).getTextContent();let y=null,line='';
    for(const it of tc.content?tc.content.items:tc.items){
      const yy=it.transform?it.transform[5]:0;
      if(y!==null&&Math.abs(yy-y)>3){out.push(line);line=''}
      line+=(line&&!/\s$/.test(line)?' ':'')+it.str;y=yy;
      if(it.hasEOL){out.push(line);line='';y=null}
    }
    if(line)out.push(line)}
  return out.join('\n')}
async function importPlanFile(file){
  if(!file||planBusy)return;
  if(!(/pdf/i.test(file.type)||/\.pdf$/i.test(file.name))){planErr='Please choose a PDF file.';return render()}
  if(file.size>10*1024*1024){planErr='That PDF is too large (10 MB max).';return render()}
  const name=file.name.replace(/\.[^.]+$/,'');planBusy=true;planErr='';render();
  let aiErr='';
  try{
    let raw=null;
    if(aiReady()&&!['groq','xai','ollama'].includes(provOf())){try{raw=await aiPlan('',await fileURL(file))}catch(e){aiErr=e.message||'AI error'}}
    if(!raw||!cleanPlan(raw,name)){
      const t=await pdfText(file);
      if(t.trim().length<10)throw new Error(aiErr?'AI could not read this PDF: '+aiErr:'This PDF has no readable text (scanned?). Add a Gemini or Claude key in Profile, AI to read it.');
      raw=null;if(aiReady()){try{raw=await aiPlan(t,'')}catch(e){aiErr=aiErr||e.message||'AI error'}}
      if(!raw||!cleanPlan(raw,name))raw=parsePlanText(t)}
    const P=cleanPlan(raw,name);if(!P)throw new Error(aiErr?'AI could not read this PDF: '+aiErr:'No foods found in this PDF.');
    S.plan=P;save();toast('Diet plan added. It shows on Home.')
  }catch(e){planErr=e.message||'Could not read that PDF.'}
  finally{planBusy=false;render()}}
function planCard(){
  const st=planBusy?'Reading your PDF…':S.plan?'Current plan: <b>'+esc(S.plan.name)+'</b>':'Upload your diet plan as a PDF to log your meals in one tap.';
  const up=`<button class="s" data-a="planfile" ${planBusy?'disabled':''}>${ic('upload',20)}Upload PDF</button>`;
  const rm=S.plan?`<button class="s" style="color:var(--bad)" data-a="planrm" ${planBusy?'disabled':''}>Remove plan</button>`:'';
  return `<div class="card"><h2>Diet plan</h2><p class="note" style="margin-top:0">${st}</p>${planErr?`<p class="err">${esc(planErr)}</p>`:''}
  <div class="pair">${up}${rm}</div>
  <p class="note">It shows on Home, with one-tap logging. An AI key (under AI below) reads any PDF, even scans. Without one, text PDFs are matched to foods in the built-in database.</p></div>`}
function planHome(L){
  const P=S.plan;if(!P)return'';
  const wd=new Date(cur+'T00:00:00').toLocaleDateString(undefined,{weekday:'long'}),title=cur===TODAY()?"Today's plan":'Plan for '+wd,items=planDay();
  if(!items.length)return`<div class="sec">${title}</div><div class="card empty">Nothing planned for ${wd}.</div>`;
  const done=it=>L.some(e=>e.meal===it.meal&&e.name===it.name),tk=items.reduce((a,x)=>a+x.k,0);
  return `<div class="sec">${title} · ${fe(tk)} ${eU()}</div>`+MEALS.filter(m=>items.some(x=>x.meal===m)).map(m=>{
    const its=items.map((x,i)=>({x,i})).filter(o=>o.x.meal===m),all=its.every(o=>done(o.x));
    return `<div class="card pl"><div class="plh"><b>${m}</b>${all?'<span class="kb">Logged ✓</span>':`<button class="s" data-a="planmeal" data-v="${m}">Log all</button>`}</div>${its.map(({x,i})=>`<div class="pli${done(x)?' dn':''}"><div><span>${esc(x.name)}</span><div class="mu">${x.q?esc(x.q)+' · ':''}${fe(x.k)} ${eU()}</div></div>${done(x)?'<b aria-label="logged">✓</b>':`<button class="g" data-a="planlog" data-v="${i}" aria-label="Log ${esc(x.name)}">${ic('plus',22)}</button>`}</div>`).join('')}</div>`}).join('')}
const planIn=document.createElement('input');planIn.type='file';planIn.accept='application/pdf,.pdf';planIn.hidden=true;document.body.append(planIn);
planIn.addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';importPlanFile(f)});

/* ---------- Actions ---------- */
function dl(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();a.remove()}
const openSheet=(meal,mode="search")=>{sheet={meal,mode};res=[];pick=null;form={}};
const focusQ=()=>setTimeout(()=>{const q=$('#q');if(q&&!pick)q.focus()},60);
function act(a,val,el){
  const L=S.diary[cur]=S.diary[cur]||[];
  switch(a){
    case'tab':if(tab!==val)anim=true;tab=val;form={};msg='';break;
    case'day':{const d=new Date(cur+'T00:00:00');d.setDate(d.getDate()+ +val);cur=dk(d>new Date()?new Date():d);break}
    case'week':{anim=true;const d=new Date(cur+'T00:00:00');d.setDate(d.getDate()+ +val);cur=dk(d>new Date()?new Date():d);break}
    case'setday':if(cur!==val)anim=true;cur=val;break;
    case'fab':tab='today';openSheet(autoMeal());render();focusQ();return;
    case'water':S.water[cur]=Math.max(0,(S.water[cur]||0)+ +val);save();break;
    case'add':openSheet(val);render();focusQ();return;
    case'close':stopCam();if(sheet&&$('#sheet .sh')){$('#sheet').classList.add('out');setTimeout(()=>{sheet=null;form={};render()},200);return}sheet=null;form={};break;
    case'mode':stopCam();sheet.cam=false;sheet.mode=val;sheet.err='';sheet.nf=null;pick=null;render();if(val==='search')focusQ();return;
    case'gokey':stopCam();sheet=null;form={};tab='me';advOpen=true;render();window.scrollTo(0,document.body.scrollHeight);return;
    case'menu':stopCam();sheet={menu:true,sec:'lang'};pick=null;form={};render();return;
    case'msec':sheet.sec=val;render();return;
    case'lang':S.cfg.lang=val;save();document.documentElement.lang=val;render();return;
    case'msave':saveP();if(!msg)toast(tr('Saved'));return;
    case'suggm':{const x=findFood(val);if(!x)return;sheet={meal:autoMeal(),mode:'search'};res=[];form={q:x.name};pick={...x};initPick();render();updPick();return}
    case'sugg':{const x=findFood(val);if(!x)return;form.q=x.name;pick={...x};initPick();render();updPick();return}
    case'lookbc':sheet.err='';return lookBarcode(val);
    case'retryq':onQuery();return;
    case'unpick':pick=null;sheet.nf=null;render();return;
    case'pick':pick=res[+val];initPick();render();updPick();return;
    case'mkbc':form={qn:'',qk:'',qp:'',qc:'',qf:''};sheet.mode='quick';sheet.nf=null;render();return;
    case'copyy':{const ym=(S.diary[ymd(-1)]||[]).filter(e=>e.meal===sheet.meal);if(!ym.length)return;return pushFood(ym.map(e=>({...e,meal:sheet.meal,t:''})))}
    case'camera':if(!aiReady()){sheet.mode='ai';sheet.err='';break}
      if(!navigator.mediaDevices?.getUserMedia){$('#snap').click();return}
      sheet.cam=true;sheet.mode='ai';sheet.err='';render();startCam();return;
    case'stopcam':stopCam();sheet.cam=false;break;
    case'shoot':shoot();break;
    case'photo':$('#pic').click();return;
    case'rmphoto':sheet.img='';break;
    case'addpick':{const a=pickAmt();if(!(a.g>0))return;const p=pick;return pushFood([{meal:sheet.meal,name:p.name+(p.brand?' · '+p.brand:''),g:a.g,q:amtLabel(),k:a.k,p:a.p,c:a.c,f:a.f}])}
    case'logdet':{sheet={det:{k:val[0],i:+val.slice(1)}};pick=null;form={};render();return}
    case'detadd':{const e=(S.diary[cur]||[])[sheet.det.i];if(!e)return;const {t,...r}=e;return pushFood([{...r,t:''}])}
    case'detdel':{const d=sheet.det;(d.k==='f'?L:S.acts[cur]).splice(d.i,1);save();sheet=null;form={};break}
    case'delrecent':S.recent.splice(+val,1);save();break;
    case'clrrecent':if(!confirm('Clear all recent foods? Your diary is not affected.'))return;S.recent=[];save();break;
    case'planfile':planIn.click();return;
    case'planrm':if(!confirm('Remove your diet plan? Your diary is not affected.'))return;S.plan=null;planErr='';save();break;
    case'planlog':{const it=planDay()[+val];if(!it)return;return pushFood([{...it,t:''}])}
    case'planmeal':{const L2=S.diary[cur]||[],list=planDay().filter(x=>x.meal===val&&!L2.some(e=>e.meal===x.meal&&e.name===x.name));if(!list.length)return;return pushFood(list.map(x=>({...x,t:''})))}
    case'readd':{const {at,...r}=S.recent[+val];return pushFood([{...r,meal:sheet.meal,t:''}])}
    case'quick':if(!form.qn||form.qk===''||form.qk==null||!(+form.qk>=0))return;return pushFood([{meal:sheet.meal,name:form.qn,k:eIn(+form.qk),p:+form.qp||0,c:+form.qc||0,f:+form.qf||0}]);
    case'savemine':{const k=eIn(+form.mk);if(!(form.mn||'').trim()||form.mk===''||form.mk==null||!(k>=0))return toast('Add a name and the energy per 100 g.');
      const sg=+form.ms,code=String(form.mb||'').replace(/\D/g,'');
      S.custom.unshift({id:'m'+Date.now(),name:form.mn.trim(),k,p:+form.mp||0,c:+form.mc||0,f:+form.mf||0,sv:sg>0?[{n:'1 serving',g:sg}]:[],code});
      FoodDB.setMine(S.custom);save();form={};toast('Saved. Find it under Search.');break}
    case'delmine':S.custom.splice(+val,1);FoodDB.setMine(S.custom);save();break;
    case'pickmine':pick={...S.custom[+val],src:'mine'};initPick();sheet.mode='search';form.q=pick.name;render();updPick();return;
    case'ai':if(!aiReady()){sheet.mode='ai';break}return ai();
    case'delf':L.splice(+val,1);save();break;
    case'addact':{const m=+form.am;if(!(m>0))return;const e=ACT.find(x=>x[0]===(form.an||ACT[0][0]));
      const k=form.ak?eIn(+form.ak):e[1]*(S.profile?.w||70)*m/60;(S.acts[cur]=S.acts[cur]||[]).push({name:e[0],min:m,kcal:k,t:nowT()});form={};save();break}
    case'delact':S.acts[cur].splice(+val,1);save();break;
    case'addlift':{const s=+form.ls,r=+form.lr,w=wIn(+form.lw||0);if(!form.ln||!(s>0&&r>0))return;(S.lifts[cur]=S.lifts[cur]||[]).push({n:form.ln.trim(),s,r,w});form={};save();break}
    case'dellift':S.lifts[cur].splice(+val,1);save();break;
    case'cfg':{const k=el.dataset.k2;S.cfg[k]=val;save();form={};break}
    case'saveP':return saveP();
    case'saveAI':S.cfg={...S.cfg,key:(form.key??S.cfg.key).trim(),provider:form.provider||provOf(),model:(form.model??S.cfg.model??'').trim()};save();form={};msg='';toast(aiReady()?'Saved. Try the camera in Add food.':'AI key removed.');break;
    case'csv':dl('spoon-diary.csv',exportRows().map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n'),'text/csv');return;
    case'backup':{const {cfg,...rest}=S;const {key,...c2}=cfg;dl(`spoon-backup-${TODAY()}.json`,JSON.stringify({app:'spoon',v:2,saved:new Date().toISOString(),data:{...rest,cfg:c2}}),'application/json');toast('Backup saved. Keep it somewhere safe.');return}
    case'restore':$('#imp').click();return;
    case'sheets':{const tsv=exportRows().map(r=>r.map(c=>String(c).replace(/[\t\r\n]+/g,' ')).join('\t')).join('\n');
      const fb=()=>{dl('spoon-diary.csv',exportRows().map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n'),'text/csv');toast('Copy not allowed here. Saved a CSV: in Google Sheets use File → Import.')};
      try{navigator.clipboard.writeText(tsv).then(()=>toast('Copied. Tap cell A1 in the new sheet and paste.'),fb)}catch(e){fb();return}
      window.open('https://sheets.new','_blank','noopener');return}
    case'pdf':dl('spoon-diary.pdf',makePDF(),'application/pdf');return;
    case'wipe':if(confirm('Delete ALL data on this device? This cannot be undone.')){const c=S.cfg;S=DEF();S.cfg={...c,key:''};FoodDB.setMine([]);save();form={}}break;
  }
  render();
}
$('#imp').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const j=JSON.parse(await f.text()),d=j.data||j;if(!d||typeof d.diary!=='object')throw 0;
    if(!confirm('Replace everything on this device with this backup?'))return;
    const keep=S.cfg;S={...DEF(),...d};S.cfg={...DEFCFG(),...(d.cfg||{}),key:keep.key,provider:keep.provider,model:keep.model};S.custom=S.custom||[];FoodDB.setMine(S.custom);save();form={};render();toast('Backup restored.')}
  catch(x){toast('That file is not a SPOON backup.')}});
document.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t)return;const a=t.dataset.a;haptic(['delf','delact','dellift','wipe','delmine','detdel','delrecent','clrrecent','planrm'].includes(a)?'warn':'tick');act(a,t.dataset.v,t)});
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset.k)return;form[t.dataset.k]=t.value;if(t.dataset.live)onQuery();else if(t.dataset.k==='amt')updPick();else if(t.dataset.k==='sq'){const r=$('#sres');if(r)r.innerHTML=sugList(t.value)}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.k==='cty'){S.cfg.cty=t.value;save();render();return}if(t.tagName==='SELECT'&&t.dataset.k){form[t.dataset.k]=t.value;if(t.dataset.k==='unit')updPick()}});
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.dataset.enter)act(e.target.dataset.enter);
  else if(e.key==='Enter'&&e.target.dataset.live){e.preventDefault();e.target.blur()}
  else if((e.key==='Enter'||e.key===' ')&&e.target.getAttribute('role')==='button'&&e.target.dataset.a){e.preventDefault();e.target.click()}
  else if(e.key==='Escape'&&sheet)act('close')});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopCam();return}if(pruneRecent()){save();if(!sheet)render()}});
addEventListener('online',()=>{if(sheet&&sheet.mode==='search'&&(form.q||'').trim().length>=2&&['offline','error'].includes(sheet.st))onQuery()});
render();
addEventListener('scroll',()=>$('#bar').classList.toggle('sc',scrollY>4),{passive:true});
FoodDB.load().then(()=>{FoodDB.setMine(S.custom);
  const q=new URLSearchParams(location.search);if(q.get('scan')||q.get('camera')){tab='today';openSheet(autoMeal());render();act('camera')}else if(q.get('add')){openSheet(autoMeal());render();focusQ()}});
