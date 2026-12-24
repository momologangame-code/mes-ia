/* Simulation comportement: premier rendu, bouton retour, renommage.
   Usage : node tools/sim-comportement.js */
const fs=require('fs'),vm=require('vm');
const html=fs.readFileSync(__dirname+'/../assets/index.html','utf8');
const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
function scenario(store){
  const els={};
  const el=id=>els[id]||(els[id]={id,innerHTML:'',textContent:'',value:'',style:{display:''},classList:{_s:new Set(),add(c){this._s.add(c)},remove(c){this._s.delete(c)},toggle(c,f){f?this._s.add(c):this._s.delete(c)},contains(c){return this._s.has(c)}},setAttribute(k,v){(this._attrs=this._attrs||{})[k]=v},removeAttribute(){},getAttribute(){return null},addEventListener(){}});
  const ctx={console,setTimeout:()=>0,clearTimeout:()=>{},
    document:{getElementById:el,querySelectorAll:(sel)=>sel==='.overlay.open'?Object.values(els).filter(e=>e.classList.contains('open')):[],querySelector:()=>null,createElement:()=>({style:{},className:'',remove(){},animate(){}}),body:{appendChild(){},classList:{add(){},remove(){},toggle(){}}},addEventListener(){}},
    localStorage:{getItem:k=>(k in store?store[k]:null),setItem:(k,v)=>{store[k]=String(v)}},window:{}};
  vm.createContext(ctx);vm.runInContext(script,ctx);
  return {ctx,els,store};
}
let fails=0; const check=(l,c)=>{console.log((c?'PASS':'FAIL')+' '+l); if(!c)fails++;};
let {ctx,els}=scenario({});
check('version publique: grille vide au depart, juste Ajouter', ctx.ais.length===0 && ctx.prompts.length===0 && els.grid.innerHTML.includes('Ajouter'));
check('1er rendu anime', !els.grid.innerHTML.includes('animation:none'));
ctx.render();
check('2e rendu sans replay rise-in', els.grid.innerHTML.includes('animation:none'));
check('back sans rien = none', ctx.handleBack()==='none');
ctx.editing=true; ctx.render();
check('back en Modifier = closed', ctx.handleBack()==='closed' && ctx.editing===false);
ctx.openOv('ovAi');
check('back sheet ouverte = closed', ctx.handleBack()==='closed');
let s2=scenario({'mesia.ais':JSON.stringify([{id:9,name:'Suno',logo:'suno',color:'#fbbf24',url:'https://suno.com',status:'Gratuit',description:'',details:'',pkg:'com.suno.android'}])});
s2.ctx.openAiForm(s2.ctx.ais[0]); s2.els.aiName.value='Gemini'; s2.ctx.saveAi();
const ai=JSON.parse(s2.store['mesia.ais'])[0];
check('renommage: lien Gemini, pkg retire', ai.url==='https://gemini.google.com' && !ai.pkg);
let s3=scenario({'mesia.ais':JSON.stringify([{id:9,name:'Suno',logo:'suno',color:'#fbbf24',url:'https://mon-lien-perso.example',status:'Gratuit',description:'',details:''}])});
s3.ctx.openAiForm(s3.ctx.ais[0]); s3.els.aiName.value='Gemini'; s3.ctx.saveAi();
check('lien perso conserve au renommage', JSON.parse(s3.store['mesia.ais'])[0].url==='https://mon-lien-perso.example');

// v4.5 : données corrompues + ids dupliqués/non numériques
let s4=scenario({'mesia.ais':JSON.stringify([null,'texte',42,
  {id:5,name:'Suno',logo:'suno',color:'#fbbf24',url:'https://suno.com'},
  {id:5,name:'Gemini',logo:'gemini',color:'#60a5fa',url:'https://gemini.google.com'},
  {id:"x');alert(1);//",name:'Grok',logo:'grok',color:'#e2e8f0',url:'https://grok.com'}]),
  'mesia.prompts':JSON.stringify([null,{id:1,title:'T',target:'',body:'B'},{id:1,title:'T2',target:'',body:'B2'}])});
check('corrompu: 3 IA valides gardees', s4.ctx.ais.length===3);
check('corrompu: ids numeriques uniques', new Set(s4.ctx.ais.map(a=>a.id)).size===3 && s4.ctx.ais.every(a=>typeof a.id==='number'));
check('corrompu: prompts nettoyes ids uniques', s4.ctx.prompts.length===2 && s4.ctx.prompts[0].id!==s4.ctx.prompts[1].id);
check('corrompu: aucun onclick casse', !s4.els.grid.innerHTML.includes('alert'));
// v4.5 : renommage connu -> inconnu retire l'ancien lien connu, garde le perso
let s5=scenario({'mesia.ais':JSON.stringify([{id:9,name:'Suno',logo:'suno',color:'#fbbf24',url:'https://suno.com',status:'Gratuit',description:'',details:'',pkg:'com.suno.android'}])});
s5.ctx.openAiForm(s5.ctx.ais[0]); s5.els.aiName.value='Mon IA perso'; s5.ctx.saveAi();
const ai5=JSON.parse(s5.store['mesia.ais'])[0];
check('renommage inconnu: ancien lien connu retire', !ai5.url && !ai5.pkg);
// v4.5 : lien invalide refuse, rien sauvegarde
let s6=scenario({});
s6.ctx.openAiForm(null); s6.els.aiName.value='Test'; s6.els.aiUrl.value='pasunlien'; s6.ctx.saveAi();
check('lien invalide refuse', !JSON.parse(s6.store['mesia.ais']||'[]').some(a=>a.name==='Test') && s6.els.aiError.style.display==='block');
s6.els.aiUrl.value='exemple.com/page'; s6.ctx.saveAi();
check('lien valide accepte en https', JSON.parse(s6.store['mesia.ais']).some(a=>a.name==='Test' && a.url==='https://exemple.com/page'));
// v4.5 : bouton son aria comme
check('bouton son aria-pressed/label', els.btnSound._attrs && els.btnSound._attrs['aria-pressed']==='true' && els.btnSound._attrs['aria-label']==='Couper les sons');

// v4.6 : url/img/pkg stockes dangereux ou non-texte nettoyes, prompt sans corps
let s7=scenario({'mesia.ais':JSON.stringify([
  {id:1,name:'Piege',logo:'sparkles',color:'#8b5cf6',url:'javascript:alert(1)',img:'data:text/html;base64,x',pkg:'com.x;rm'},
  {id:2,name:'Suno',logo:'suno',color:'#fbbf24',url:'https://suno.com',img:'data:image/jpeg;base64,abc',pkg:'com.suno.android'}]),
  'mesia.prompts':JSON.stringify([{id:1,title:'T',target:42,body:null}])});
check('v4.6 url javascript retiree', s7.ctx.ais[0].url===null && s7.ctx.ais[1].url==='https://suno.com');
check('v4.6 img non-image retiree, image gardee', s7.ctx.ais[0].img===null && !!s7.ctx.ais[1].img);
check('v4.6 pkg invalide retire, valide garde', !s7.ctx.ais[0].pkg && s7.ctx.ais[1].pkg==='com.suno.android');
check('v4.6 prompt corps/cible forces texte', s7.ctx.prompts[0].body==='' && s7.ctx.prompts[0].target==='');
let copied=null; s7.ctx.window.Android={copyText:t=>{copied=t}};
s7.ctx.copyPrompt(1,null);
check('v4.6 copie prompt vide, pas undefined', copied==='');
check('v4.6 particules invisibles avant delai', html.includes('.particle{ position:fixed; z-index:0; border-radius:50%; pointer-events:none; opacity:0;'));
check('v4.6 flash rayon 32% + transparent 62%', html.includes('border-radius:32%') && html.includes('transparent 62%'));

// v4.7 : verre depoli, thock exact, fenetre tap 900ms, multi-touch, burst partout
check('v5.0 dock verre depoli 95% blur8 (v5.9)', html.includes('rgba(22,27,43,.95)') && html.includes('backdrop-filter:blur(8px) saturate(1.25)'));
check('v5.0 thock 95ms gain .52 delai .006', html.includes('tone(175*P,.095,"triangle",.52,74*P,.006)'));
check('v4.7 audio suspendu en arriere-plan', html.includes('audioCtx.suspend()'));
const fakeTile=()=>({classList:{add(){},remove(){}},querySelector:()=>({getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})})});
let s8=scenario({'mesia.ais':JSON.stringify([{id:9,name:'SansLien',logo:'sparkles',color:'#8b5cf6',url:null,status:'Gratuit',description:'',details:''}])});
s8.ctx.pressAi({isPrimary:true,button:0,clientX:10,clientY:10,pointerId:1},9,fakeTile(),0);
check('v4.7 burst tuile sans lien', !!s8.ctx.lastPress && s8.ctx.lastPress.id===9);
s8.ctx.moveAi({clientX:200,clientY:200,pointerId:2});
check('v4.7 autre doigt annule pas', s8.ctx.lastPress.cancelled===false);
s8.ctx.cancelPress({pointerId:2});
check('v4.7 pointercancel autre doigt ignore', !!s8.ctx.lastPress);
s8.ctx.moveAi({clientX:200,clientY:200,pointerId:1});
check('v4.7 meme doigt glisse = annule', s8.ctx.lastPress.cancelled===true);
s8.ctx.editing=true; s8.ctx.lastPress=null;
s8.ctx.pressAi({isPrimary:true,button:0,clientX:10,clientY:10,pointerId:1},9,fakeTile(),0);
check('v4.7 burst en mode Modifier', !!s8.ctx.lastPress);
check('v4.7 fenetre 900ms tap+ajouter', (html.match(/Date\.now\(\)-lastPress\.time\)<900/g)||[]).length===2);
let s9=scenario({});
s9.ctx.openAiForm(null); s9.els.aiName.value='Test2'; s9.els.aiUrl.value='https://user:secret@exemple.com/page'; s9.ctx.saveAi();
check('v4.7 identifiants retires du lien', JSON.parse(s9.store['mesia.ais']).some(a=>a.name==='Test2' && a.url==='https://exemple.com/page'));


// v4.8 : parité + bugs
check('v4.8 pas de plafond 112px', !html.includes('max-width:112px'));
check('v4.8 etiquette biblio dans le flux dim', html.includes('.pick .plabel{ max-width:100%') && !html.includes('bottom:9px'));
check('v4.8 etincelle coloree', html.includes('.glyph-spark{') && html.includes('background:currentColor; clip-path'));
check('v4.8 icone son SVG, pas emoji', html.includes('<svg width="20"') && !html.includes('🔊'));
check('v4.8 anneaux orbitaux epais gardes', html.includes('border:4.6px solid currentColor'));
check('v4.8 OneChat base du 1', html.includes('M18.5 26.5h11'));
check('v4.8 Grokbot tete 28x25', html.includes('width="28" height="25" rx="8.5"'));
let s10=scenario({'mesia.ais':JSON.stringify([{id:9,name:'Suno',logo:'suno',color:'#fbbf24',url:'https://suno.com',status:'Gratuit',description:'',details:''}])});
s10.ctx.openAiForm(s10.ctx.ais[0]); s10.els.aiName.value='Gemini'; s10.ctx.saveAi();
const ai10=JSON.parse(s10.store['mesia.ais'])[0];
check('v4.8 renommage logo+couleur suivent', ai10.logo==='gemini' && ai10.color==='#60a5fa', JSON.stringify(ai10));
let s11=scenario({});
s11.ctx.openAiForm(null); s11.els.aiName.value='Gemini'; s11.ctx.onAiNameInput();
check('v4.8 logo auto Gemini', s11.ctx.formLogo==='gemini');
s11.els.aiName.value='Nova'; s11.ctx.onAiNameInput();
check('v4.8 logo auto retire si nom change', s11.ctx.formLogo===null);
s11.els.aiName.value=''; s11.ctx.onAiNameInput();
check('v4.8 logo auto retire si nom vide', s11.ctx.formLogo===null);
let s12=scenario({'mesia.ais':JSON.stringify([{id:9,name:'ChatGPT Plus',logo:'chatgpt',color:'#34d399',url:'https://chatgpt.com'}])});
s12.ctx.askDelete(9); s12.ctx.confirmDelete();
check('v4.8 suppression retient cle connue', JSON.parse(s12.store['mesia.dismissed']).includes('chatgpt'));
let s13=scenario({'mesia.ais':JSON.stringify([{id:9,name:'DeepSeek',logo:'deepseek',color:'#818cf8',url:'https://chat.deepseek.com',pkg:'com.deepseek.chat'}])});
s13.ctx.askDelete(9); s13.ctx.confirmDelete();
check('v4.8 DeepSeek jamais dismissed', !(JSON.parse(s13.store['mesia.dismissed']||'[]').includes('deepseek')));
let s14=scenario({'mesia.ais':JSON.stringify([{id:9,name:'SansLien',logo:'sparkles',color:'#8b5cf6',url:null}])});
s14.ctx.lastPress={id:9,time:Date.now(),cancelled:true,nodes:[],el:null};
s14.ctx.tapAi(9,fakeTile(),0);
check('v4.8 tap annule sans lien n ouvre rien', !(s14.els.ovAi && s14.els.ovAi.classList.contains('open')));
s14.ctx.editing=true; s14.ctx.lastPress={id:9,time:Date.now(),cancelled:true,nodes:[],el:null};
s14.ctx.tapAi(9,fakeTile(),0);
check('v4.8 tap annule en Modifier n ouvre rien', !(s14.els.ovAi && s14.els.ovAi.classList.contains('open')));
const ids=new Set(); for(let i=0;i<500;i++) ids.add(s14.ctx.newId());
check('v4.8 newId 500 uniques monotones', ids.size===500);
let s15=scenario({'mesia.ais':JSON.stringify([{id:1,title:'PasUneIA'},{id:2,name:'  '},{id:3,name:'Suno',logo:'suno',color:'#fbbf24',url:'https://suno.com'}]),
 'mesia.prompts':JSON.stringify([{id:1,name:'PasUnPrompt',body:'x'},{id:2,title:'T',body:'B'}])});
check('v4.8 sanitize strict par type', s15.ctx.ais.length===1 && s15.ctx.prompts.length===1);


let s16=scenario({});
s16.ctx.openAiForm(null); s16.ctx.pickColor('#22d3ee'); s16.els.aiName.value='Gemini'; s16.ctx.onAiNameInput();
check('v4.8 couleur manuelle gardee', s16.ctx.formLogo==='gemini' && s16.ctx.formColor==='#22d3ee');
s16.els.aiName.value='Ab'; s16.ctx.onAiNameInput();
check('v4.8 couleur manuelle gardee nom court', s16.ctx.formColor==='#22d3ee');

// v4.9 : parite + bugs
check('v4.9 particules exactes', html.includes('[-90,58,1]') && html.includes('[-112,76,1]') && html.includes('cubic-bezier(.16,.75,.3,1)'));
check('v4.9 tailles glyphes 70/72/74', html.includes('anim-huggingface') && html.includes('width:72%') && html.includes('anim-globe{ width:74%'));
check('v4.9 centre orbital 72%', html.includes('.orb-center svg{ width:72%'));
check('v4.9 badge -8', html.includes('top:-8px; left:-8px'));
check('v4.9 master son 0.92', html.includes('masterGain.gain.value=0.92'));
check('v4.9 normalize accents', html.includes('normalize("NFD")'));
check('v4.9 overlay appui fond seulement', html.includes('downOnOv'));
let s17=scenario({'mesia.ais':JSON.stringify([{id:9,name:'Suno',logo:'suno',color:'#fbbf24',url:'https://suno.com',status:'Gratuit',description:'',details:''}])});
s17.ctx.openAiForm(s17.ctx.ais[0]); s17.els.aiName.value='Gemini';
s17.ctx.localStorage={getItem:()=>null,setItem:()=>{throw new Error('plein')}};
s17.ctx.saveAi();
check('v4.9 rollback saveAi si stockage plein', s17.ctx.ais[0].name==='Suno' && s17.ctx.ais[0].logo==='suno');
let s18=scenario({});
s18.ctx.openAiForm(null); s18.els.aiName.value='Meta'; s18.ctx.onAiNameInput();
check('v4.9 taper Meta propose logo Meta AI', s18.ctx.formLogo==='meta');

// v5.0 : sons + fermeture + bibliotheque + rollbacks
check('v5.0 thock 175->74 gain .52 delai .006', html.includes('tone(175*P,.095,"triangle",.52,74*P,.006)'));
check('v5.0 compresseur knee/attack/release', html.includes('masterComp.knee.value=18') && html.includes('masterComp.attack.value=0.002') && html.includes('masterComp.release.value=0.12'));
check('v5.2 tick bruit 2900/2100 + 320->170', html.includes('noise(.016,.2,"highpass",2900,.7)') && html.includes('noise(.03,.1,"bandpass",2100,3,.003)') && html.includes('tone(320,.05,"triangle",.07,170,.004)'));
check('v5.0 close 760->380', html.includes('tone(760,.10,"sine",.10,380)'));
check('v5.2 erreur double triangle', html.includes('tone(220,.16,"triangle",.09,165,.13)'));
check('v5.0 badge pop .45s', html.includes('animation:pop-in .45s'));
check('v5.0 jiggle decale --jd', html.includes('--jd:') && html.includes('animation-delay:var(--jd,0s)'));
check('v5.0 bibliotheque keyclick index groupe', html.includes('pickLogo(') && html.includes('burst(el,color,idx||0,false,0.55)'));
let s19=scenario({}); s19.ctx.openAiForm(null); s19.ctx.pickColor('#22d3ee'); s19.ctx.pickLogo('gemini','#60a5fa',null,3);
check('v5.0 choix logo recolore et libere couleur manuelle', s19.ctx.formColor==='#60a5fa' && s19.ctx.colorManual===false);
let s20=scenario({'mesia.ais':JSON.stringify([{id:9,name:'Suno',logo:'suno',color:'#fbbf24',url:'https://suno.com'}])});
s20.ctx.askDelete(9);
const realSet=s20.ctx.localStorage.setItem; let calls=0;
s20.ctx.localStorage={getItem:k=>(k in s20.store?s20.store[k]:null),setItem:(k,v)=>{calls++; if(k==='mesia.ais') throw new Error('plein'); s20.store[k]=String(v);}};
s20.ctx.confirmDelete();
check('v5.0 rollback dismissed si suppression non enregistree', s20.ctx.ais.length===1 && !(JSON.parse(s20.store['mesia.dismissed']||'[]').includes('suno')));
check('v5.0 copie prompt verifiee', html.includes('copied = window.Android.copyText') && html.includes('if(!copied)'));
check('v5.0 scan rollback stockage plein', html.includes('beforeScan') && html.includes('ais = JSON.parse(beforeScan)'));


// v5.1 : alignements + bugs audit
check('v5.1 Ajouter sans floor/spark', !html.includes('--c45:rgba(139,92,246,.42)'));
check('v5.1 Creadex C stroke5', html.includes('A14.5 14.5 0 1 0 33.3 35.1" fill="none" stroke-width="5"'));
check('v5.2 CapCut pivot 26 dash 3/3.6', html.includes('transform-origin:26px 24px') && html.includes('stroke-dasharray="3 3.6"'));
check('v5.1 toast 96px padding10/16', html.includes('bottom:calc(96px') && html.includes('padding:10px 16px'));
check('v5.1 sheet scroll bloque + Echap', html.includes('body.sheet-open{ overflow:hidden; }') && html.includes('e.key==="Escape"'));
check('v5.2 sons pop/close/delete', html.includes('tone(480,.11,"sine",.13,920)') && html.includes('noise(.03,.12,"bandpass",2400,2)') && html.includes('tone(760,.10,"sine",.10,380)') && html.includes('tone(320,.22,"triangle",.14,110)') && html.includes('noise(.06,.18,"lowpass",700,1)'));
check('v5.1 apercu tilt -1.2s', html.includes('animation-delay:-1.2s'));
let s21=scenario({'mesia.ais':JSON.stringify([{id:9,name:'Gemini',logo:'',color:'#60a5fa',url:'https://gemini.google.com',status:'Gratuit',description:'',details:''}])});
s21.ctx.openAiForm(s21.ctx.ais[0]);
check('v5.1 formulaire logo connu preselectionne', s21.ctx.formLogo==='gemini');
let s22=scenario({});
s22.ctx.openAiForm(null); s22.els.aiName.value='Test'; s22.els.aiUrl.value='exemple.com:abc'; s22.ctx.saveAi();
check('v5.1 port invalide refuse', !JSON.parse(s22.store['mesia.ais']||'[]').some(a=>a.name==='Test'));
s22.els.aiUrl.value='exemple.com:8080/page'; s22.ctx.saveAi();
check('v5.1 port valide accepte', JSON.parse(s22.store['mesia.ais']).some(a=>a.name==='Test' && a.url==='https://exemple.com:8080/page'));
// v5.2 : sons exacts + affectations + alignements
check('v5.2 chaine maitre gain->compresseur', html.includes('masterGain.connect(masterComp); masterComp.connect(audioCtx.destination)'));
check('v5.2 attaque tone/noise', html.includes('linearRampToValueAtTime(gain||.12,st+.004)') && html.includes('linearRampToValueAtTime(gain,st+.0015)'));
check('v5.2 keyclick couches exactes', html.includes('noise(.02,.5,"highpass",2600*P,.7)') && html.includes('noise(.07,.34,"bandpass",430*P,1.6,.006)') && html.includes('var up=.115+Math.random()*0.02'));
check('v5.2 copy/save exacts', html.includes('tone(880,.12,"sine",.11,null,0)') && html.includes('tone(1175,.18,"sine",.1,null,.14)'));
check('v5.2 badge tick + feuille silencieuse', html.includes('sfx("pick"); openOv("ovConfirm",true)'));
check('v5.2 formulaire prompt pop, save/delete sons', html.includes("sfx(\\'open\\');promptFormId=0") && html.includes('promptFormId=null; sfx("save")') && html.includes('else sfx("delete")'));
check('v5.2 dock/sheet 60% rebound label 45%', html.includes('60%{transform:translate(-50%,-8px) scale(1.04)') && html.includes('60%{transform:translateY(-8px) scale(1.012)') && html.includes('45%{transform:translateY(-2.5px) scale(1.06)'));
check('v5.2 rim/spark/lettre', html.includes('inset 0 -10px 18px -14px rgba(0,0,0,.55)') && html.includes('drop-shadow(0 6px 8px color-mix') && html.includes('text-shadow:0 12px 18px currentColor'));
check('v5.2 gemini wobble-soft 6s', html.includes('.anim-gemini,.anim-copilot,.anim-meta,.anim-stability,.anim-sparkles{ animation:gemini-wobble 6s ease-in-out infinite alternate; }'));
check('v5.2 floor/spark delai tilt', html.includes("glyph-floor\" style=\"--c45:'+hexA(ai.color,.42)+';animation-delay:-'"));
let s23=scenario({}); s23.ctx.openAiForm(null);
s23.els.aiName.value='Gro'; s23.ctx.onAiNameInput();
check('v5.2 candidat prefixe <4 lettres aucun logo', s23.ctx.formLogo===null);
s23.els.aiName.value='Grok'; s23.ctx.onAiNameInput();
check('v5.2 Grok exact logo grok pas grokbot', s23.ctx.formLogo==='grok');
s23.els.aiName.value='Suno AI Music'; s23.ctx.onAiNameInput();
check('v5.2 Suno AI Music reconnu suno', s23.ctx.formLogo==='suno');
// v5.3 : click residuel apres pointercancel (scroll) ne lance rien
let sc=scenario({'mesia.ais':JSON.stringify([{id:1,name:'ChatGPT',logo:'chatgpt',color:'#34d399',url:'https://chatgpt.com'},{id:2,name:'Gemini',logo:'gemini',color:'#60a5fa',url:'https://gemini.google.com'}])});
sc.ctx.pressAi({clientX:10,clientY:10,pointerId:1,target:{closest:()=>null}},sc.ctx.ais[1].id,{classList:{add(){},remove(){}},querySelector:()=>({getBoundingClientRect:()=>({left:0,top:0,width:80,height:80})})},1);
sc.ctx.cancelPress({pointerId:1});
sc.ctx.tapAi(sc.ctx.ais[1].id,{classList:{add(){},remove(){}}},1);
check('v5.3 pointercancel puis click = aucun lancement', sc.ctx.launching===false);
// v5.3 : pivot gravité lunaire des logos au slide (valeurs exactes)
let sm=scenario({});
const gridHtml=sm.els.grid.innerHTML;
check('v5.3 moonswing sur chaque logo + Ajouter', (gridHtml.match(/moonswing/g)||[]).length===sm.ctx.ais.length+1);
check('v5.3 nom hors moonswing', gridHtml.indexOf('class="name"')>gridHtml.indexOf('moonswing'));
sm.ctx.editing=true; sm.ctx.render();
check('v5.3 badge supprimer hors moonswing', sm.els.grid.innerHTML.indexOf('class="badge"')<sm.els.grid.innerHTML.indexOf('moonswing'));
check('v5.3 CSS origine haut + will-change + gel geste', html.includes('.moonswing{ display:block; width:100%; height:100%; transform-origin:50% 0; transform:rotateX(0deg); transform-style:preserve-3d; will-change:transform; }') && html.includes('.grid.gesturing .glyph-spark, .grid.gesturing .glyph-floor'));
check('v5.6 constantes lune amplitude exacte', Math.abs(sm.ctx.MOON.omega-15/Math.sqrt(6))<1e-12 && sm.ctx.MOON.zeta===.28 && sm.ctx.MOON.maxAngle===27 && sm.ctx.MOON.velTau===.04 && sm.ctx.MOON.velDecayTau===.18 && sm.ctx.MOON.feedforward===2.5);
check('v5.3 cible zone morte 25 + formule', sm.ctx.moonTargetFor(25)===0 && sm.ctx.moonTargetFor(-20)===0
  && Math.abs(sm.ctx.moonTargetFor(300)-13.6)<0.4 && Math.abs(sm.ctx.moonTargetFor(1200)-24.2)<0.4
  && sm.ctx.moonTargetFor(-1200)<-23 && sm.ctx.moonTargetFor(4500)<27 && sm.ctx.moonTargetFor(4500)>26);
function moonRun(ctx,hz,vel,slideSec,totalSec){
  const m=ctx.moon;
  m.angle=0;m.angVel=0;m.target=0;m.prevTarget=0;m.scrollVel=0;m.wheelAccum=0;
  m.touchId=1;m.touchY=100000;m.prevTouchY=100000;m.lastFrame=0;m.applied=null;m.nodes=[];
  let max=-1e9,min=1e9,early=0,signs=0,prev=0,t=0,settle=0;
  const frames=Math.round(totalSec*hz);
  for(let f=0;f<frames;f++){
    t+=1000/hz;
    if(f<Math.round(slideSec*hz)){ m.touchY-=vel/hz; m.lastTouchMoveT=t; }
    else if(m.touchId!==null){ m.touchId=null; m.lastTouchMoveT=t-1000; }
    ctx.moonFrame(t);
    const d=ctx.moonDisplay();
    max=Math.max(max,d); min=Math.min(min,d);
    if(t<=120) early=Math.max(early,Math.abs(d));
    if(Math.abs(d)>0.5){ settle=t/1000; if(prev!==0&&Math.sign(d)!==Math.sign(prev)) signs++; prev=d; }
  }
  return {max,min,early,signs,settle,angle:m.angle,display:ctx.moonDisplay(),scrollVel:m.scrollVel};
}
let rSlow=moonRun(sm.ctx,60,300,0.8,4);
check('v5.6 slide lent pic ~19deg', rSlow.max>15 && rSlow.max<23);
let r60=moonRun(sm.ctx,60,1800,0.5,4);
check('v5.3 reactif des premieres images (>2deg a 120ms)', r60.early>2);
check('v5.6 slide franc pic ~32deg', r60.max>28 && r60.max<34.3);
check('v5.3 balancement oscille des deux cotes', r60.min<-2 && r60.signs>=1);
check('v5.3 stabilisation ~2s puis repos exact', r60.settle>0.8 && r60.settle<3.2 && r60.angle===0 && r60.display===0 && r60.scrollVel===0);
let rDown=moonRun(sm.ctx,60,-1800,0.5,4);
check('v5.6 slide bas = pivot inverse', rDown.min<-28 && rDown.max>2);
let r90=moonRun(sm.ctx,90,1800,0.5,4), r120=moonRun(sm.ctx,120,1800,0.5,4);
check('v5.3 60/90/120Hz coherents', Math.abs(r60.max-r90.max)<2 && Math.abs(r60.max-r120.max)<2 && Math.abs(r90.min-r120.min)<2);
let rFlick=moonRun(sm.ctx,60,4500,0.18,4);
check('v5.6 flick pic borne plafond doux <34.3', rFlick.max>26 && rFlick.max<34.3 && rFlick.angle===0);
sm.ctx.moon.angle=60; check('v5.6 plafond doux asymptote 34.3', sm.ctx.moonDisplay()>33.5 && sm.ctx.moonDisplay()<34.3);
sm.ctx.moon.angle=20; check('v5.6 sous 28.5deg affiche tel quel', sm.ctx.moonDisplay()===20);
// meme angle pour tous les logos, applique en une fois, reset propre
sm.ctx.moon.nodes=[{style:{}},{style:{}},{style:{}}];
sm.ctx.moon.angle=10; sm.ctx.moon.applied=null; sm.ctx.moonApply(true);
check('v5.3 tous les logos meme rotateX', sm.ctx.moon.nodes.every(n=>n.style.transform==='rotateX(10.00deg)'));
sm.ctx.moonStop();
check('v5.3 stop remet transform vide', sm.ctx.moon.nodes.every(n=>n.style.transform==='') && sm.ctx.moon.angle===0);
sm.ctx.moon.nodes=[];
// reduced motion : la boucle ne demarre pas
sm.ctx.moon.reduced=true; sm.ctx.moonStart();
check('v5.3 reduced-motion sans pivot', sm.ctx.moon.raf===0);
sm.ctx.moon.reduced=false;
// fuzz gestes : jamais NaN, jamais hors bornes
let seed=1234567; const rnd=()=>{ seed=(seed*1103515245+12345)%2147483648; return seed/2147483648; };
let fuzzOk=true;
for(let g=0;g<300&&fuzzOk;g++){
  const m=sm.ctx.moon;
  m.angle=0;m.angVel=0;m.target=0;m.prevTarget=0;m.scrollVel=0;m.wheelAccum=0;m.lastFrame=0;m.applied=null;m.nodes=[];
  m.touchId=1;m.touchY=100000;m.prevTouchY=100000;
  let t=0; const hz=[60,90,120][g%3];
  for(let f=0;f<hz*3;f++){
    t+=1000/hz;
    if(f%Math.max(1,Math.round(hz/6))===0){
      if(rnd()<0.65){ m.touchId=1; m.touchY-=(rnd()*2-1)*900; m.lastTouchMoveT=t; }
      else { m.touchId=null; m.lastTouchMoveT=t-1000; if(rnd()<0.4) m.wheelAccum+=(rnd()*2-1)*600; }
    } else if(m.touchId!==null){ m.touchY-=(rnd()*2-1)*70; m.lastTouchMoveT=t; }
    sm.ctx.moonFrame(t);
    const d=sm.ctx.moonDisplay();
    if(!isFinite(d)||!isFinite(m.angle)||!isFinite(m.angVel)||Math.abs(m.angle)>70.001||Math.abs(d)>34.301||Math.abs(m.angVel)>900.001) fuzzOk=false;
  }
}
check('v5.3 fuzz 300 gestes bornes et finis', fuzzOk);
// v5.3 : vrais listeners geste (touch comme, relais 2e doigt, dock, feuille, molette, scroll)
(function(){
  const listeners={}, els2={};
  const el2=id=>els2[id]||(els2[id]={id,innerHTML:'',textContent:'',value:'',style:{},classList:{_s:new Set(),add(c){this._s.add(c)},remove(c){this._s.delete(c)},toggle(c,f){f?this._s.add(c):this._s.delete(c)},contains(c){return this._s.has(c)}},setAttribute(){},addEventListener(){}});
  const bodyCls={_s:new Set(),add(c){this._s.add(c)},remove(c){this._s.delete(c)},toggle(c,f){f?this._s.add(c):this._s.delete(c)},contains(c){return this._s.has(c)}};
  const ctx2={console,setTimeout:()=>0,clearTimeout:()=>{},
    document:{getElementById:el2,querySelectorAll:()=>[],querySelector:()=>null,createElement:()=>({style:{},className:'',remove(){},animate(){}}),body:{appendChild(){},classList:bodyCls},addEventListener(){},documentElement:{scrollHeight:800}},
    localStorage:{getItem:()=>null,setItem(){}},
    window:{scrollY:0,innerHeight:800,addEventListener:(t,f)=>{(listeners[t]=listeners[t]||[]).push(f);}}};
  vm.createContext(ctx2); vm.runInContext(script,ctx2);
  const fire=(t,ev)=>{(listeners[t]||[]).forEach(f=>f(ev));};
  const tev=(id,y,target)=>({changedTouches:[{identifier:id,clientY:y}],target:target||{closest:()=>null}});
  fire('touchmove',tev(1,400));
  check('v5.3 touchmove sans start ignore', ctx2.moon.touchId===null);
  fire('touchstart',tev(1,500));
  fire('touchmove',tev(1,468));
  check('v5.3 doigt suivi (touch)', ctx2.moon.touchId==='t1' && ctx2.moon.touchY===468);
  fire('touchstart',tev(2,300));
  fire('touchmove',tev(2,260));
  check('v5.3 second doigt en attente', ctx2.moon.touchId==='t1' && ctx2.moon.touchY===468);
  fire('touchend',tev(1,468));
  check('v5.3 relais au second doigt', ctx2.moon.touchId==='t2' && ctx2.moon.touchY===260);
  fire('touchcancel',tev(2,260));
  check('v5.3 touchcancel libere le doigt', ctx2.moon.touchId===null);
  fire('touchstart',tev(1,500,{closest:s=>s.includes('.dock')?{}:null}));
  check('v5.3 geste depuis dock suivi comme', ctx2.moon.touchId==='t1');
  fire('touchend',tev(1,500));
  bodyCls.add('sheet-open');
  fire('touchstart',tev(1,500));
  check('v5.3 geste feuille ouverte ignore', ctx2.moon.touchId===null);
  bodyCls.remove('sheet-open');
  // pointer : souris ignoree, stylet suivi
  fire('pointerdown',{pointerId:9,pointerType:'mouse',button:0,clientY:500,target:{closest:()=>null}});
  check('v5.3 souris ignoree comme', ctx2.moon.touchId===null);
  fire('pointerdown',{pointerId:9,pointerType:'pen',button:0,clientY:500,target:{closest:()=>null}});
  check('v5.3 stylet suivi', ctx2.moon.touchId===9);
  fire('pointerup',{pointerId:9,pointerType:'pen',clientY:500});
  // vitesse lue en rAF depuis le doigt : slide haut -> scrollVel positive, angle monte
  fire('touchstart',tev(1,600));
  let t=1000;
  for(let f=0;f<30;f++){ t+=1000/60; ctx2.moon.touchY-=30; ctx2.moon.lastTouchMoveT=t; ctx2.moonFrame(t); }
  check('v5.3 slide haut vel positive + pivot', ctx2.moon.scrollVel>1000 && ctx2.moonDisplay()>15);
  fire('touchend',tev(1,ctx2.moon.touchY));
  ctx2.moon.lastTouchMoveT=t-1000;
  for(let f=0;f<240;f++){ t+=1000/60; ctx2.moonFrame(t); }
  check('v5.3 apres relachement repos exact', ctx2.moon.angle===0 && ctx2.moon.scrollVel===0);
  // molette aux bords (page qui tient dans l ecran)
  fire('wheel',{deltaY:240,deltaMode:0,target:{closest:()=>null}});
  check('v5.3 molette accumulee', ctx2.moon.wheelAccum===240);
  t+=1000/60; ctx2.moonFrame(t);
  check('v5.3 molette aux bords pilote le pivot', ctx2.moon.scrollVel>500 && ctx2.moon.wheelAccum===0);
  // momentum scroll apres relachement
  ctx2.moonStop(); ctx2.window.scrollY=0; ctx2.moon.lastScrollY=0; ctx2.moon.lastFrame=0;
  ctx2.window.scrollY=50; t+=1000/60; ctx2.moonFrame(t);
  check('v5.3 momentum scroll pilote le pivot', ctx2.moon.scrollVel>500);
})();

// v5.7 : parite (inspection 24/12) + bugs trouves en boucle
check('v5.7 16 particules comme', html.includes('for(var i=0;i<16;i++)'));
check('v5.7 fond feuille noir 75% comme', html.includes('background:rgba(0,0,0,.75)'));
check('v5.7 image perso 512 + EXIF', html.includes('var size=512') && html.includes('imageOrientation:"from-image"'));
check('v5.7 etincelle toujours retiree', html.indexOf('setTimeout(function(){ node.remove(); },760); })(sp);') < html.indexOf('if(sp.animate)'));
let s57=scenario({});
s57.ctx.openAiForm(null); s57.els.aiName.value='PortTest'; s57.els.aiUrl.value='exemple.com:99999/page'; s57.ctx.saveAi();
check('v5.7 port 99999 refuse', s57.els.aiError.style.display==='block' && !s57.ctx.ais.some(a=>a.name==='PortTest'));
s57.els.aiUrl.value='exemple.com:8443/page'; s57.ctx.saveAi();
check('v5.7 port 8443 accepte', s57.ctx.ais.some(a=>a.name==='PortTest' && a.url==='https://exemple.com:8443/page'));
s57.els.aiName.value='PortZero'; s57.ctx.openAiForm(null); s57.els.aiName.value='PortZero'; s57.els.aiUrl.value='exemple.com:0/page'; s57.ctx.saveAi();
check('v5.7 port 0 refuse', !s57.ctx.ais.some(a=>a.name==='PortZero'));
// molette non consommee hors bords : expire, pas de boucle rAF infinie
(function(){
  const sc=scenario({}); const m=sc.ctx.moon;
  sc.ctx.window.scrollY=400; sc.ctx.window.innerHeight=800;
  m.maxScroll=2000; m.maxScrollAt=1e12; m.lastScrollY=400; m.lastFrame=0;
  m.wheelAccum=300; m.wheelAt=1000; m.lastTouchMoveT=1000;
  sc.ctx.moonFrame(1100);
  check('v5.7 molette fraiche hors bords pas encore expiree', m.wheelAccum===300);
  sc.ctx.moonFrame(1300);
  check('v5.7 molette expiree apres 180ms sans scroll', m.wheelAccum===0);
  for(let f=0;f<240;f++) sc.ctx.moonFrame(1300+f*16.7);
  check('v5.7 repos exact apres molette expiree', m.angle===0 && m.scrollVel===0 && m.wheelAccum===0);
})();

// v5.9 : parite (dock 95%, + rotatif) + hote strict + faux doublon emoji
check('v5.9 dock fond 95% comme', html.includes('background:rgba(22,27,43,.95); backdrop-filter:blur(8px)'));
check('v5.9 tuile Ajouter + tourne 90deg a l appui', html.includes('.add:active .glyph3d{ color:#fff; animation:none; transform:translateZ(30px) scale(1.05) rotate(90deg); }'));
let s59=scenario({});
s59.ctx.openAiForm(null); s59.els.aiName.value='HoteTest'; s59.els.aiUrl.value='google..com/page'; s59.ctx.saveAi();
check('v5.9 hote google..com refuse', !s59.ctx.ais.some(a=>a.name==='HoteTest'));
s59.els.aiUrl.value='_hote.com/page'; s59.ctx.saveAi();
check('v5.9 hote _hote.com refuse', !s59.ctx.ais.some(a=>a.name==='HoteTest'));
s59.els.aiUrl.value='mon-ia.exemple.com/page'; s59.ctx.saveAi();
check('v5.9 hote valide accepte', s59.ctx.ais.some(a=>a.name==='HoteTest' && a.url==='https://mon-ia.exemple.com/page'));
s59.ctx.openAiForm(null); s59.els.aiName.value='\u{1F525}'; s59.els.aiUrl.value=''; s59.ctx.saveAi();
s59.ctx.openAiForm(null); s59.els.aiName.value='\u{1F680}'; s59.els.aiUrl.value=''; s59.ctx.saveAi();
check('v5.9 deux noms emoji differents pas faux doublon', s59.ctx.ais.some(a=>a.name==='\u{1F525}') && s59.ctx.ais.some(a=>a.name==='\u{1F680}'));

console.log(fails?fails+' ECHEC(S)':'TOUT PASSE'); process.exit(fails?1:0);

// v5.9 logos
check('v5.9 ChatGPT barres hexagone', html.includes('M16.5 11 24 6.8 31.5 11v8.5') && html.includes('g-spin30'));
check('v5.9 Claude rayons pleins', html.includes('M24 24 21.6 8.6Q24 5.6 26.4 8.6Z'));
check('v5.9 Copilot ruban huit', html.includes('M24 24c-7-7-7-16 0-18'));
check('v5.9 PixVerse play pixels', html.includes('x="14.4" y="4.9" width="6.2"'));
check('v5.9 DeepSeek baleine + gouttelettes', html.includes('M6 30c2-10 10-17 20-17') && html.includes('class="spout"'));
check('v5.9 Mistral carres oranges grille', html.includes('x="5.6" y="9.0"') && html.includes('#f97316'));
check('v5.9 CapCut + 3 traits', html.includes('cx="13" cy="13" r="5.2"') && html.includes('class="cutlines"'));
check('v5.9 tailles glyphes 70/72/74', html.includes('anim-suno,.glyph3d svg.anim-stability{ width:72%') && html.includes('anim-globe{ width:74%'));
check('v5.9 Luma orbital centre 56', html.includes('luma:56') && html.includes('ORBITAL = {orbit:1, luma:1}'));
