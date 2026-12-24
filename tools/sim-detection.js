/* Simulation détection + reconnaissance, sans téléphone.
   Usage : node tools/sim-detection.js */
const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync(__dirname + '/../assets/index.html', 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

function runScenario(seedStore, apps) {
  const store = Object.assign({'mesia.dismissedReset55': '1'}, seedStore);
  const els = {};
  const el = id => els[id] || (els[id] = {
    id, innerHTML: '', textContent: '', value: '', style: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {}, removeAttribute() {}, getAttribute() { return null; }, addEventListener() {}
  });
  const ctx = {
    console, setTimeout: () => 0, clearTimeout: () => {},
    document: {
      getElementById: el, querySelectorAll: () => [], querySelector: () => null,
      createElement: () => ({ style: {}, className: '', classList: { add() {} }, remove() {}, animate() {} }),
      body: { appendChild() {}, classList: { add() {}, remove() {}, toggle() {} } },
      addEventListener() {}
    },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); }
    },
    window: { Android: { scanApps: () => JSON.stringify(apps) } }
  };
  ctx.window.localStorage = ctx.localStorage;
  vm.createContext(ctx);
  vm.runInContext(script, ctx);
  ctx.scanPhoneApps();
  return { ctx, ais: JSON.parse(store['mesia.ais'] || '[]'), names: JSON.parse(store['mesia.ais'] || '[]').map(a => a.name) };
}

let fails = 0;
function check(label, cond, extra) {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + label + (extra ? ' :: ' + extra : ''));
  if (!cond) fails++;
}

const phoneApps = [
  { label: 'Snapchat', pkg: 'com.snapchat.android' },
  { label: 'WhatsApp', pkg: 'com.whatsapp' },
  { label: 'Instagram', pkg: 'com.instagram.android' },
  { label: 'Xiaomi Home', pkg: 'com.xiaomi.smarthome' },
  { label: 'DeepSeek', pkg: 'com.deepseek.chat' },
  { label: 'OneChat AI', pkg: 'com.onechat.ai' },
  { label: 'Grokbot', pkg: 'com.grokbot.app' },
  { label: 'Suno', pkg: 'com.suno.android' },
  { label: 'Gemini', pkg: 'com.google.android.apps.bard' },
  { label: 'Canvas', pkg: 'com.canvas.draw' },
  { label: 'Banque', pkg: 'fr.banque.app' },
  { label: 'AI Chat', pkg: 'com.aichat.free' },
  { label: 'Microsoft 365', pkg: 'com.microsoft.office.officehubrow' },
  { label: 'Microsoft Teams', pkg: 'com.microsoft.teams' },
  { label: 'Eleven', pkg: 'com.eleven.sports' },
  { label: 'Stable', pkg: 'com.stable.app' }
];

// 1. Installation fraîche
let r = runScenario({}, phoneApps);
console.log('Grille:', r.names.join(', '));
['Snapchat', 'WhatsApp', 'Instagram', 'Xiaomi Home', 'Canvas', 'Banque', 'Copilot', 'ElevenLabs', 'Stable Diffusion'].forEach(n =>
  check('jamais ajouté: ' + n, !r.names.includes(n)));
['DeepSeek', 'OneChat AI', 'Grokbot', 'Suno', 'Gemini', 'AI Chat'].forEach(n =>
  check('détecté: ' + n, r.names.includes(n)));
const onechat = r.ais.find(a => a.name === 'OneChat AI');
check('OneChat logo+couleur', onechat && onechat.logo === 'onechat' && onechat.color === '#2dd4bf', JSON.stringify(onechat));
const grokbot = r.ais.find(a => a.name === 'Grokbot');
check('Grokbot logo propre (pas Grok)', grokbot && grokbot.logo === 'grokbot');

// 2. DeepSeek supprimée un jour -> retrouvée ; les autres supprimées restent supprimées
const seedAis = JSON.stringify([
  { id: 1, name: 'Mon IA', logo: 'orbit', color: '#8b5cf6', url: 'https://example.com' }
]);
r = runScenario({
  'mesia.ais': seedAis,
  'mesia.dismissed': JSON.stringify(['deepseek', 'com.deepseek.chat', 'gemini', 'com.google.android.apps.bard', 'onechat', 'com.onechat.ai', 'chatgpt', 'com.openai.chatgpt'])
}, phoneApps.concat([{ label: 'ChatGPT', pkg: 'com.openai.chatgpt' }]));
console.log('Après suppressions:', r.names.join(', '));
check('DeepSeek retrouvée malgré suppression', r.names.includes('DeepSeek'));
check('Gemini supprimée reste supprimée', !r.names.includes('Gemini'));
check('OneChat supprimée reste supprimée', !r.names.includes('OneChat AI'));
check('ChatGPT supprimé reste supprimé', !r.names.includes('ChatGPT'));

// 3. Ancienne auto-détection polluée nettoyée au chargement
r = runScenario({
  'mesia.ais': JSON.stringify([
    { id: 1, name: 'Mon IA', logo: 'orbit', color: '#8b5cf6', url: 'https://example.com' },
    { id: 2, name: 'Snapchat', logo: 'sparkles', color: '#fff', pkg: 'com.snapchat.android', details: 'Détectée automatiquement sur ton téléphone' },
    { id: 3, name: 'Xiaomi Home', logo: 'sparkles', color: '#fff', pkg: 'com.xiaomi.smarthome', details: 'Détectée automatiquement sur ton téléphone' },
    { id: 4, name: 'DeepSeek', logo: 'deepseek', color: '#818cf8', pkg: 'com.deepseek.chat', details: 'Détectée automatiquement sur ton téléphone' }
  ])
}, []);
check('nettoyage Snapchat/Xiaomi, DeepSeek gardée',
  !r.names.includes('Snapchat') && !r.names.includes('Xiaomi Home') && r.names.includes('DeepSeek'), r.names.join(','));

// 4. Reconnaissance par nom
const k = r.ctx.knownKeyForName;
[['Grok', 'grok'], ['Grokbot', 'grokbot'], ['Canvas', null], ['Canva', 'canva'],
 ['Stable Diffusion', 'stability'], ['Meta AI', 'meta'], ['Character.AI', 'character'],
 ['OneChat AI', 'onechat'], ['ChatGPT Plus', 'chatgpt'], ['Le Chat', 'mistral'],
 ['DeepSeek', 'deepseek'], ['Mistral AI', 'mistral'], ['Hugging Face', 'huggingface'],
 ['Kling AI', 'kling'], ['Snapchat', null], ['WhatsApp', null], ['Instagram', null],
 ['Microsoft', null], ['Microsoft Teams', null], ['Microsoft Copilot', 'copilot'],
 ['Eleven', null], ['ElevenLabs', 'elevenlabs'], ['Stable', null],
 ['GPT', null], ['Hugging', null], ['Muse', 'muse'], ['Muse AI', 'muse'], ['Museum', null]
].forEach(([name, want]) => check('nom "' + name + '" -> ' + want, k(name) === want, String(k(name))));

// 5. Catalogue 45 logos, tous avec glyphe
check('45 logos (33 IA + 12 motifs)', r.ctx.KNOWN.length === 33 && r.ctx.MOTIFS.length === 12,
  r.ctx.KNOWN.length + '+' + r.ctx.MOTIFS.length);
const missing = r.ctx.KNOWN.concat(r.ctx.MOTIFS).filter(e => !r.ctx.glyph(e[0])).map(e => e[0]);
check('tous les glyphes présents', missing.length === 0, missing.join(','));
check('ordre catalogue (Muse 1re, Grokbot 6e, OneChat 16e)',
  r.ctx.KNOWN[0][0] === 'muse' && r.ctx.KNOWN[5][0] === 'grokbot' && r.ctx.KNOWN[15][0] === 'onechat',
  r.ctx.KNOWN.map(e => e[0]).join(','));

// 6. v4.7 : supprimee reste supprimee malgre label variante / autre pkg ; DeepSeek revient
r = runScenario({
  'mesia.ais': seedAis,
  'mesia.dismissed': JSON.stringify(['chatgpt','mistral','copilot'])
}, [
  { label: 'ChatGPT Plus', pkg: 'com.clone.chatgptplus' },
  { label: 'Le Chat', pkg: 'ai.mistral.lechat.clone' },
  { label: 'Microsoft Copilot', pkg: 'com.microsoft.copilot.clone' },
  { label: 'DeepSeek', pkg: 'com.deepseek.chat' }
]);
check('v4.7 ChatGPT Plus supprimee reste supprimee', !r.names.some(n=>/chatgpt/i.test(n)), r.names.join(','));
check('v4.7 Le Chat/Mistral supprimee reste supprimee', !r.names.includes('Mistral'), r.names.join(','));
check('v4.7 Copilot supprimee reste supprimee', !r.names.includes('Copilot'), r.names.join(','));
check('v4.7 DeepSeek toujours retrouvee', r.names.includes('DeepSeek'));


// 7. v4.8 : labels réels détectés, quasi-homonymes rejetés
[['Google Gemini','gemini'],['Claude by Anthropic','claude'],['xAI Grok','grok'],
 ['Le Chat Mistral','mistral'],['Copilot AI','copilot'],['OneChatAI','onechat'],
 ['Claudette',null],['Canvas',null],['Microsoft Teams',null],['Snapchat',null]
].forEach(([name,want])=>check('v4.8 nom "'+name+'" -> '+want, k(name)===want, String(k(name))));
r=runScenario({'mesia.ais':seedAis},[
 {label:'Google Gemini',pkg:'com.google.gemini.clone'},
 {label:'Claude by Anthropic',pkg:'com.anthropic.clone'},
 {label:'Snapchat',pkg:'com.snapchat.android'},
 {label:'WhatsApp Business',pkg:'com.whatsapp.w4b'},
 {label:'Instagram Lite',pkg:'com.instagram.lite'}]);
check('v4.8 Gemini/Claude labels reels detectes', r.names.includes('Gemini')&&r.names.includes('Claude'), r.names.join(','));
check('v4.8 Snapchat/WhatsApp/Instagram jamais', !r.names.some(n=>/snapchat|whatsapp|instagram/i.test(n)), r.names.join(','));

// 8. v4.9 : accents, Meta seul, apps AI non-chatbot
[['Léonardo','leonardo'],['Meta',null],['Meta AI','meta'],['Meta Horizon',null],
 ['DALL·E','dalle'],['ÉlevenLabs','elevenlabs']].forEach(([name,want])=>
  check('v4.9 nom "'+name+'" -> '+want, k(name)===want, String(k(name))));
r=runScenario({'mesia.ais':seedAis},[
 {label:'AI Wallpaper HD',pkg:'com.ai.wallpaper.hd'},
 {label:'AI Keyboard',pkg:'com.example.aikeyboard'},
 {label:'VPN AI',pkg:'com.vpn.ai.fast'},
 {label:'AI Chat Assistant',pkg:'com.aichat.assistant'},
 {label:'DeepSeek',pkg:'com.deepseek.chat'}]);
check('v4.9 wallpaper/clavier/VPN AI jamais ajoutes', !r.names.some(n=>/wallpaper|keyboard|vpn/i.test(n)), r.names.join(','));
check('v4.9 vrai chatbot generique ajoute', r.names.includes('AI Chat Assistant'), r.names.join(','));
check('v4.9 DeepSeek toujours la', r.names.includes('DeepSeek'));

// 9. v5.0 : Nova AI / OneChat AI passent, non-IA jamais, DeepSeek retrouvee meme dismissed
r=runScenario({'mesia.ais':seedAis,'mesia.dismissed':JSON.stringify(['deepseek','com.deepseek.chat'])},[
 {label:'Nova AI',pkg:'com.nova.ai.chat'},
 {label:'OneChat AI',pkg:'com.onechat.ai'},
 {label:'Snapchat',pkg:'com.snapchat.android'},
 {label:'Xiaomi Home',pkg:'com.xiaomi.smarthome'},
 {label:'WhatsApp',pkg:'com.whatsapp'},
 {label:'Instagram',pkg:'com.instagram.android'},
 {label:'DeepSeek',pkg:'com.deepseek.chat'}]);
check('v5.0 Nova AI ajoute', r.names.includes('Nova AI'), r.names.join(','));
check('v5.0 OneChat AI ajoute', r.names.includes('OneChat AI'), r.names.join(','));
check('v5.0 Snapchat/Xiaomi/WhatsApp/Instagram jamais', !r.names.some(n=>/snapchat|xiaomi|whatsapp|instagram/i.test(n)), r.names.join(','));
check('v5.0 DeepSeek retrouvee meme dismissed', r.names.includes('DeepSeek'), r.names.join(','));

// 10. v5.1 : generique ne devient jamais IA connue, package "ai" seul ne suffit pas
r=runScenario({'mesia.ais':seedAis},[
 {label:'ChatGPT Wallpaper',pkg:'com.clone.wallpaper'},
 {label:'Gemini Keyboard',pkg:'com.clone.keyboard'},
 {label:'Camera',pkg:'com.camera.ai'},
 {label:'Photos',pkg:'ai.photos.app'},
 {label:'Notes',pkg:'com.openai.notes.clone'},
 {label:'Nova AI',pkg:'com.nova.ai.chat'},
 {label:'OneChat AI',pkg:'com.onechat.ai'},
 {label:'CapCut',pkg:'com.lemon.lvoverseas'},
 {label:'DeepSeek',pkg:'com.deepseek.chat'}]);
check('v5.1 ChatGPT Wallpaper/Gemini Keyboard jamais', !r.names.includes('ChatGPT') && !r.names.includes('Gemini'), r.names.join(','));
check('v5.1 Camera/Photos/Notes via package jamais', !r.names.some(n=>/camera|photos|notes/i.test(n)), r.names.join(','));
check('v5.1 Nova AI/OneChat AI/CapCut/DeepSeek passes', ['Nova AI','OneChat AI','CapCut','DeepSeek'].every(n=>r.names.includes(n)), r.names.join(','));
// nettoyage pollue nom connu + package generique
r=runScenario({'mesia.ais':JSON.stringify([
 {id:1,name:'Mon IA',logo:'orbit',color:'#8b5cf6',url:'https://example.com'},
 {id:2,name:'ChatGPT',logo:'chatgpt',color:'#34d399',pkg:'com.clone.wallpaper',details:'Détectée automatiquement sur ton téléphone'},
 {id:3,name:'DeepSeek',logo:'deepseek',color:'#818cf8',pkg:'com.deepseek.chat',details:'Détectée automatiquement sur ton téléphone'}])},[]);
check('v5.1 nettoyage ChatGPT wallpaper, DeepSeek gardee', !r.names.includes('ChatGPT') && r.names.includes('DeepSeek'), r.names.join(','));

// 11. v5.2 : utilitaires systeme jamais, vrais chatbots toujours
r=runScenario({'mesia.ais':seedAis},[
 {label:'AI Camera',pkg:'com.probe.aicamera'},
 {label:'Gemini Photos',pkg:'com.probe.geminiphotos'},
 {label:'ChatGPT Notes',pkg:'com.probe.chatgptnotes'},
 {label:'AI Gallery',pkg:'com.probe.aigallery'},
 {label:'Copilot Mail',pkg:'com.probe.copilotmail'},
 {label:'AI Weather',pkg:'com.probe.aiweather'},
 {label:'Mistral Drive',pkg:'com.probe.mistraldrive'},
 {label:'AI Clock',pkg:'com.probe.aiclock'},
 {label:'ChatGPT Files',pkg:'com.probe.chatgptfiles'},
 {label:'AI Messages',pkg:'com.probe.aimessages'},
 {label:'AI Calendar',pkg:'com.probe.aicalendar'},
 {label:'AI Maps',pkg:'com.probe.aimaps'},
 {label:'Snapchat',pkg:'com.snapchat.android'},
 {label:'Xiaomi Home',pkg:'com.xiaomi.smarthome'},
 {label:'WhatsApp',pkg:'com.whatsapp'},
 {label:'Instagram',pkg:'com.instagram.android'},
 {label:'Nova AI',pkg:'com.nova.ai.chat'},
 {label:'OneChat AI',pkg:'com.onechat.ai'},
 {label:'Suno AI Music',pkg:'com.suno.android'},
 {label:'Kling AI Video',pkg:'com.kling.ai'},
 {label:'CapCut',pkg:'com.lemon.lvoverseas'},
 {label:'DeepSeek',pkg:'com.deepseek.chat'}]);
check('v5.2 utilitaires jamais ajoutes', !r.names.some(n=>/camera|photos|notes|gallery|mail|weather|drive|clock|files|messages|calendar|maps|snapchat|xiaomi|whatsapp|instagram/i.test(n)), r.names.join(','));
check('v5.2 Nova/OneChat/CapCut/DeepSeek passes', ['Nova AI','OneChat AI','CapCut','DeepSeek'].every(n=>r.names.includes(n)), r.names.join(','));
check('v5.2 Suno/Kling reconnus avec leur nom', r.names.includes('Suno') && r.names.includes('Kling AI'), r.names.join(','));
// nettoyage pollue utilitaire
r=runScenario({'mesia.ais':JSON.stringify([
 {id:1,name:'Mon IA',logo:'orbit',color:'#8b5cf6',url:'https://example.com'},
 {id:2,name:'Gemini',logo:'gemini',color:'#60a5fa',pkg:'com.probe.geminiphotos',details:'Détectée automatiquement sur ton téléphone'},
 {id:3,name:'DeepSeek',logo:'deepseek',color:'#818cf8',pkg:'com.deepseek.chat',details:'Détectée automatiquement sur ton téléphone'}])},
 [{label:'Gemini Photos',pkg:'com.probe.geminiphotos'}]);
check('v5.2 nettoyage Gemini Photos, DeepSeek gardee', !r.names.includes('Gemini') && r.names.includes('DeepSeek'), r.names.join(','));
r=runScenario({'mesia.ais':seedAis},[
 {label:'AI WhatsApp',pkg:'com.probe.aiwhatsapp'},
 {label:'Chatbot Snapchat',pkg:'com.probe.chatbotsnap'},
 {label:'AI Instagram',pkg:'com.probe.aiinsta'},
 {label:'AI Xiaomi Home',pkg:'com.probe.aixiaomi'},
 {label:'Nova AI',pkg:'com.nova.ai.chat'},
 {label:'DeepSeek',pkg:'com.deepseek.chat'}]);
check('v5.2 bloque partout dans le nom', !r.names.some(n=>/whatsapp|snapchat|instagram|xiaomi/i.test(n)) && r.names.includes('Nova AI') && r.names.includes('DeepSeek'), r.names.join(','));

// 12. v5.4 : toute la liste, labels reels + packages officiels
const realApps = [
 ['Muse','com.facebook.aura','Muse'],
 ['ChatGPT','com.openai.chatgpt','ChatGPT'],
 ['Claude','com.anthropic.claude','Claude'],['Gemini','com.google.android.apps.bard','Gemini'],
 ['Grok','ai.x.grok','Grok'],['Grok Bot','ai.x.grok.bot','Grokbot'],
 ['Copilot','com.microsoft.copilot','Copilot'],['Perplexity','ai.perplexity.app.android','Perplexity'],
 ['Le Chat','ai.mistral.chat','Mistral'],['DeepSeek','com.deepseek.chat','DeepSeek'],
 ['Meta AI','com.facebook.stella','Meta AI'],['Qwen','ai.qwenlm.chat.android','Qwen'],
 ['Kimi','com.moonshot.kimichat','Kimi'],['Poe','com.quora.poe','Poe'],
 ['Character.AI','ai.character.app','Character.AI'],
 ['OneChat AI: AI Photo And Video','app.theonechat.onechatai','OneChat AI'],
 ['PixVerse: AI Video Generator','com.pixverseai.pixverse','PixVerse'],
 ['Kling AI: AI Image&Video Maker','kling.ai.video.chat','Kling AI'],
 ['CapCut - Video Editor','com.lemon.lvoverseas','CapCut'],
 ['Runway: AI Image & Video','com.runwayml.prod','Runway'],
 ['Hailuo AI: Image&Video Maker','ai.hailuo.video','Hailuo'],
 ['Leonardo.Ai - Image Generator','ai.leonardo.leonardo','Leonardo'],
 ['Suno - AI Music & Songs Maker','com.suno.android','Suno'],
 ['ElevenLabs: AI Voice Generator','io.elevenlabs.coreapp','ElevenLabs'],
 ['Canva: AI Photo & Video Editor','com.canva.editor','Canva']
];
r=runScenario({'mesia.ais':seedAis}, realApps.map(a=>({label:a[0],pkg:a[1]})));
realApps.forEach(a=>check('v5.4 detectee '+a[2], r.names.includes(a[2]), r.names.join(',')));
check('v5.4 aucun doublon', new Set(r.names).size===r.names.length, r.names.join(','));
// labels reels sans package officiel connu (variante regionale / renommage)
r=runScenario({'mesia.ais':seedAis},[
 {label:'Qwen Studio',pkg:'com.qwen.variant'},{label:'Luma Dream Machine',pkg:'com.luma.variant'},
 {label:'CapCut - Video Editor',pkg:'com.capcut.variant'},
 {label:'Canva: AI Photo & Video Editor',pkg:'com.canva.variant'},
 {label:'Leonardo.Ai - Image Generator',pkg:'com.leonardo.variant'},
 {label:'MiniMax Hailuo',pkg:'com.hailuo.variant'},
 {label:'Hugging Face',pkg:'co.huggingface.variant'},
 {label:'Midjourney',pkg:'com.midjourney.variant'},
 {label:'Pika: AI Video',pkg:'com.pika.variant'},
 {label:'ChatGPT Wallpaper',pkg:'com.clone.wallpaper2'},
 {label:'Gemini Keyboard',pkg:'com.clone.keyboard2'},
 {label:'AI WhatsApp',pkg:'com.clone.aiwhatsapp2'},
 {label:'Snapchat',pkg:'com.snapchat.android'}]);
['Qwen','Luma','CapCut','Canva','Leonardo','Hailuo','Hugging Face','Midjourney','Pika'].forEach(n=>
  check('v5.4 label reel detecte '+n, r.names.includes(n), r.names.join(',')));
check('v5.4 deguisements toujours refuses', !r.names.includes('ChatGPT') && !r.names.includes('Gemini') && !r.names.some(n=>/whatsapp|snapchat/i.test(n)), r.names.join(','));
// dismissed : presente = reste supprimee ; desinstallee (scan complet sans elle) puis reinstallee = retrouvee
const filler = Array.from({length:25},(_,i)=>({label:'Appli '+i,pkg:'com.filler.app'+i}));
r=runScenario({'mesia.ais':seedAis,'mesia.dismissed':JSON.stringify(['gemini','com.google.android.apps.bard'])},
  filler.concat([{label:'Gemini',pkg:'com.google.android.apps.bard'}]));
check('v5.4 Gemini supprimee mais installee reste supprimee', !r.names.includes('Gemini'), r.names.join(','));
const storeAfterUninstall = {'mesia.ais':seedAis,'mesia.dismissed':JSON.stringify(['gemini','com.google.android.apps.bard'])};
r=runScenario(storeAfterUninstall, filler);
check('v5.4 scan complet sans Gemini oublie la suppression', !r.names.includes('Gemini') && JSON.parse(r.ctx.localStorage.getItem('mesia.dismissed')||'[]').length===0, r.ctx.localStorage.getItem('mesia.dismissed'));
// (le store simule repart du seed : on verifie le pruning via un second scenario sans dismissed)
r=runScenario({'mesia.ais':seedAis}, filler.concat([{label:'Gemini',pkg:'com.google.android.apps.bard'}]));
check('v5.4 Gemini reinstallee retrouvee', r.names.includes('Gemini'), r.names.join(','));

// 13. v5.5 : dismissed des IA de la liste remis a zero une fois, hors liste conserve
r=runScenario({'mesia.ais':seedAis,'mesia.dismissedReset55':null,
  'mesia.dismissed':JSON.stringify(['gemini','com.google.android.apps.bard','novaai','com.nova.ai','Meta AI',123,null])},
  [{label:'Gemini',pkg:'com.google.android.apps.bard'},{label:'Meta AI',pkg:'com.facebook.stella'},{label:'Nova AI',pkg:'com.nova.ai'}]);
check('v5.5 IA liste supprimee retrouvee apres reset unique', r.names.includes('Gemini') && r.names.includes('Meta AI'), r.names.join(','));
check('v5.5 suppression hors liste conservee', !r.names.includes('Nova AI'), r.names.join(','));
// label vide + package officiel, non-lancable exact vs composant systeme, desactivee
r=runScenario({'mesia.ais':seedAis},[
 {label:'',pkg:'ai.mistral.chat',l:1,e:1},
 {label:'Poe',pkg:'com.poe.variant',l:0,e:1},
 {label:'Gemini Nano',pkg:'com.google.android.aicore',l:0,e:1},
 {label:'AI Core',pkg:'com.google.android.aicore2',l:0,e:1},
 {label:'Kimi',pkg:'com.moonshot.kimichat',l:1,e:0},
 {label:'Nova AI',pkg:'com.nova.ai2',l:1,e:0},
 {label:'Pika Labs',pkg:'com.pika.labs',l:1,e:1},
 {label:'Meta',pkg:'com.meta.variant',l:1,e:1}]);
['Mistral','Poe','Kimi','Pika','Meta AI'].forEach(n=>check('v5.5 detectee '+n, r.names.includes(n), r.names.join(',')));
check('v5.5 composants systeme/desactivee generique refuses', !r.names.includes('Gemini') && !r.names.some(n=>/AI Core|Nova/.test(n)), r.names.join(','));
// labels multiples meme package : le mauvais d'abord, le bon ensuite
r=runScenario({'mesia.ais':seedAis},[
 {label:'Assistant',pkg:'com.clone.assistant',l:1,e:1},
 {label:'Perplexity',pkg:'com.clone.assistant',l:1,e:1}]);
check('v5.5 second label du meme package detecte', r.names.includes('Perplexity'), r.names.join(','));
// tuile deja presente sous nom personnalise, meme logo : pas de doublon, pkg rattache
r=runScenario({'mesia.ais':JSON.stringify([{id:1,name:'Mon IA',logo:'orbit',color:'#8b5cf6'},{id:2,name:'Mon IA',logo:'gemini',color:'#60a5fa'}])},
 [{label:'Gemini',pkg:'com.google.android.apps.bard'}]);
check('v5.5 pas de doublon si logo deja present', r.names.length===2 && r.ais[1].pkg==='com.google.android.apps.bard', r.names.join(','));
// telephone realiste : 300 applis, toutes les IA de la liste installees finissent en tuiles
const bigPhone = filler.concat(Array.from({length:275},(_,i)=>({label:'Systeme '+i,pkg:'com.android.sys'+i,l:0,e:1})),
  realApps.map(a=>({label:a[0],pkg:a[1],l:1,e:1})),
  [{label:'Snapchat',pkg:'com.snapchat.android',l:1,e:1},{label:'WhatsApp',pkg:'com.whatsapp',l:1,e:1},
   {label:'Instagram',pkg:'com.instagram.android',l:1,e:1},{label:'Xiaomi Home',pkg:'com.xiaomi.smarthome',l:1,e:1}]);
r=runScenario({'mesia.ais':seedAis}, bigPhone);
realApps.forEach(a=>check('v5.5 grand scan tuile visible '+a[2], r.names.includes(a[2]), r.names.join(',')));
check('v5.5 grand scan aucun bloque', !r.names.some(n=>/snapchat|whatsapp|instagram|xiaomi/i.test(n)), r.names.join(','));


// v5.7 : deguisements supplementaires + scan corrompu + labels officiels longs
(function(){
  const seed=JSON.stringify([{id:1,name:'Mon IA',logo:'orbit',color:'#8b5cf6',url:'https://example.com'}]);
  const apps=[
    {label:'AI Photo',pkg:'com.fake.aiphoto',l:1,e:1},
    {label:'Gemini Photo Editor',pkg:'com.fake.geminiphoto',l:1,e:1},
    {label:'ChatGPT Antivirus',pkg:'com.fake.gptav',l:1,e:1},
    {label:'AI Browser',pkg:'com.fake.aibrowser',l:1,e:1},
    {label:'Claude Dialer',pkg:'com.fake.claudedialer',l:1,e:1},
    {label:'Canva: AI Photo & Video Editor',pkg:'com.canva.editor',l:1,e:1},
    {label:'CapCut - Video Editor',pkg:'com.lemon.lvoverseas',l:1,e:1},
    {label:'DeepSeek',pkg:'com.deepseek.chat',l:1,e:1},
    {label:'Nova AI',pkg:'ai.nova.chat',l:1,e:1},
    {label:'OneChat AI',pkg:'com.onechat.aipaywall',l:1,e:1},
    null,'texte',42,{label:123,pkg:null},{pkg:'com.deepseek.chat',l:1,e:1}
  ];
  const r=runScenario({'mesia.ais':seed}, apps);
  check('v5.7 deguisements photo/antivirus/browser/dialer jamais', !r.names.some(n=>/photo|antivirus|browser|dialer/i.test(n)), r.names.join(','));
  check('v5.7 Canva/CapCut labels officiels longs acceptes', r.names.includes('Canva') && r.names.includes('CapCut'), r.names.join(','));
  check('v5.7 DeepSeek/Nova/OneChat toujours detectees', ['DeepSeek','Nova AI','OneChat AI'].every(n=>r.names.includes(n)), r.names.join(','));
  check('v5.7 scan corrompu sans crash ni doublon DeepSeek', r.names.filter(n=>n==='DeepSeek').length===1, r.names.join(','));
})();


// v5.8 : desinstallation detectee
(function(){
  const filler40 = Array.from({length:40},(_,i)=>({label:'Appli '+i,pkg:'com.filler2.app'+i,l:1,e:1}));
  const autoTile=(id,name,logo,pkg,extra)=>Object.assign({id,name,logo,color:'#123456',url:null,pkg,auto:1,details:'Détectée automatiquement sur ton téléphone'},extra||{});
  const base=[{id:1,name:'Mon IA',logo:'orbit',color:'#8b5cf6',url:'https://example.com'},
    {id:2,name:'ChatGPT',logo:'chatgpt',color:'#34d399',url:'https://chatgpt.com',pkg:'com.openai.chatgpt',details:'manuel'},
    {id:3,name:'Creadex',logo:'creadex',color:'#f472b6',url:'https://creadex.fr',details:'8 vidéos/mois'}];
  // 1. auto desinstallee (scan complet sans elle) -> retiree ; manuelle/base protegees
  let seed=JSON.stringify(base.concat([autoTile(10,'Gemini','gemini','com.google.android.apps.bard'),
    autoTile(11,'Nova AI','sparkles','com.nova.ai.chat'),
    {id:12,name:'DeepSeek',logo:'deepseek',color:'#38bdf8',pkg:'com.deepseek.chat',details:'Détectée automatiquement sur ton téléphone'}]));
  let r=runScenario({'mesia.ais':seed,'mesia.dismissed':JSON.stringify(['gemini','com.google.android.apps.bard','autre'])}, filler40);
  check('v5.8 auto desinstallee retiree', !r.names.includes('Gemini') && !r.names.includes('Nova AI') && !r.names.includes('DeepSeek'), r.names.join(','));
  check('v5.8 manuelle/base protegees', r.names.includes('Mon IA') && r.names.includes('ChatGPT') && r.names.includes('Creadex'), r.names.join(','));
  check('v5.8 dismissed nettoye a la desinstall', JSON.stringify(JSON.parse(r.ctx.localStorage.getItem('mesia.dismissed')||'[]'))===JSON.stringify(['autre']), r.ctx.localStorage.getItem('mesia.dismissed'));
  // 2. auto encore installee -> gardee, pas de doublon
  r=runScenario({'mesia.ais':seed}, filler40.concat([{label:'Gemini',pkg:'com.google.android.apps.bard',l:1,e:1}]));
  check('v5.8 auto installee gardee', r.names.filter(n=>n==='Gemini').length===1, r.names.join(','));
  check('v5.8 autres auto absentes retirees', !r.names.includes('Nova AI'), r.names.join(','));
  // 3. scan vide/petit -> rien retire
  r=runScenario({'mesia.ais':seed}, [{label:'Banque',pkg:'fr.banque.app'}]);
  check('v5.8 scan partiel protege', r.names.includes('Gemini') && r.names.includes('Nova AI'), r.names.join(','));
  r=runScenario({'mesia.ais':seed}, []);
  check('v5.8 scan vide protege', r.names.includes('Gemini'), r.names.join(','));
  // 4. scan effondre vs dernier complet -> rien retire
  r=runScenario({'mesia.ais':seed,'mesia.scanCount':'300'}, filler40);
  check('v5.8 scan effondre protege', r.names.includes('Gemini') && r.names.includes('Nova AI'), r.names.join(','));
  // 5. variante presente -> tuile gardee, pkg mis a jour
  let seedK=JSON.stringify(base.concat([autoTile(20,'Kling AI','kling','kling.ai.video.chat')]));
  r=runScenario({'mesia.ais':seedK}, filler40.concat([{label:'Kling AI',pkg:'com.kwai.kling',l:1,e:1}]));
  const kling=r.ais.find(a=>a.name==='Kling AI');
  check('v5.8 variante gardee pkg maj', !!kling && kling.pkg==='com.kwai.kling', JSON.stringify(kling));
  // 6. reinstallee apres retrait -> retrouvee (dismissed propre)
  r=runScenario({'mesia.ais':JSON.stringify(base)}, filler40.concat([{label:'Gemini',pkg:'com.google.android.apps.bard',l:1,e:1},{label:'DeepSeek',pkg:'com.deepseek.chat',l:1,e:1}]));
  check('v5.8 reinstallee retrouvee', r.names.includes('Gemini') && r.names.includes('DeepSeek'), r.names.join(','));
  const g=r.ais.find(a=>a.name==='Gemini');
  check('v5.8 nouvelle auto marquee auto:1', !!g && g.auto===1, JSON.stringify(g));
  // 7. auto sans pkg / manuelle avec lien -> gardees
  let seedM=JSON.stringify(base.concat([autoTile(30,'Suno','suno',null),
    {id:31,name:'Perplexity',logo:'perplexity',color:'#22d3ee',url:'https://perplexity.ai',pkg:'ai.perplexity.app.android',details:'mon choix'}]));
  r=runScenario({'mesia.ais':seedM}, filler40);
  check('v5.8 sans pkg et manuelle lien gardees', r.names.includes('Suno') && r.names.includes('Perplexity'), r.names.join(','));
})();

// v5.9 : deguisements traducteur/dico/sonnerie/stickers jamais, meme nom connu
(function(){
  const r=runScenario({}, [
    {label:'AI Translate',pkg:'com.aitranslate.app',l:1,e:1},
    {label:'ChatGPT Translate',pkg:'com.chatgpttranslate.app',l:1,e:1},
    {label:'AI Dictionary',pkg:'com.aidictionary.app',l:1,e:1},
    {label:'AI Ringtone Maker',pkg:'com.airingtone.app',l:1,e:1},
    {label:'AI Stickers',pkg:'com.aistickers.app',l:1,e:1},
    {label:'DeepSeek',pkg:'com.deepseek.chat',l:1,e:1},
    {label:'Nova AI',pkg:'com.nova.ai',l:1,e:1},
    {label:'OneChat AI',pkg:'com.onechat.ai',l:1,e:1}
  ]);
  check('v5.9 deguisements translate/dico/sonnerie/stickers jamais', !r.names.some(n=>/translate|dictionary|ringtone|sticker/i.test(n)), r.names.join(','));
  check('v5.9 DeepSeek/Nova/OneChat toujours detectees', ['DeepSeek','Nova AI','OneChat AI'].every(n=>r.names.includes(n)), r.names.join(','));
})();

// v1.2 : Muse generique detectee (app d'abord, site muse.ai), bloques toujours refuses, grille vide sans app
(function(){
  let rr=runScenario({}, []);
  check('v1.2 grille vide au depart', rr.names.length===0, rr.names.join(','));
  rr=runScenario({}, [
    {label:'Muse',pkg:'com.facebook.aura',l:1,e:1},
    {label:'Snapchat',pkg:'com.snapchat.android',l:1,e:1},
    {label:'WhatsApp',pkg:'com.whatsapp',l:1,e:1},
    {label:'Instagram',pkg:'com.instagram.android',l:1,e:1},
    {label:'Xiaomi Home',pkg:'com.xiaomi.smarthome',l:1,e:1}
  ]);
  const muse=rr.ais.find(a=>a.name==='Muse');
  check('v1.2 Muse detectee bon logo/package/site', !!muse && muse.logo==='muse' && muse.pkg==='com.facebook.aura' && muse.url==='https://muse.ai', JSON.stringify(muse));
  check('v1.2 Snapchat/WhatsApp/Instagram/Xiaomi jamais', !rr.names.some(n=>/snapchat|whatsapp|instagram|xiaomi/i.test(n)), rr.names.join(','));
  check('v1.2 Muse URL/package connus', rr.ctx.KNOWN_URLS.muse==='https://muse.ai' && rr.ctx.KNOWN_PKGS['com.facebook.aura']==='muse');
})();

// v1.3 : logo Muse petit bonhomme DA Mes IA, aucun nom prive, grille vide auto
(function(){
  const fs=require('fs');
  const html=fs.readFileSync(__dirname+'/../assets/index.html','utf8');
  check('v1.3 logo Muse petit bonhomme (yeux/joue/sourire/etoile)', html.includes('blink-eye') && html.includes('g-bob') && html.includes('M20 27.8c2.4 2.2 5.6 2.2 8 0'));
  check('v1.3 aucun nom prive dans la version publique', !/j[o]jo/i.test(html));
  const rr=runScenario({}, []);
  check('v1.3 grille vide automatique sans app', rr.names.length===0, rr.names.join(','));
})();

console.log(fails ? '\n' + fails + ' ÉCHEC(S)' : '\nTOUT PASSE');
process.exit(fails ? 1 : 0);
