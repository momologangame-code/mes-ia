const fs=require('fs');
const html=fs.readFileSync(process.env.HOME+'/workspace/mes-ia-apk/assets/index.html','utf8');
const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
const els={};
function el(id){ if(!els[id]) els[id]={id,innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},removeAttribute(){},getAttribute(){return null},addEventListener(){}}; return els[id]; }
global.document={getElementById:el,querySelectorAll:()=>[],querySelector:()=>null,createElement:()=>({style:{},className:''}),body:{appendChild(){},classList:{add(){},remove(){},toggle(){}}},addEventListener(){}};
global.localStorage={getItem:()=>null,setItem(){}};
global.window={};
try{ eval(script); console.log('GRID_LEN', els.grid.innerHTML.length); }
catch(e){ console.log('ERROR', e.stack); process.exit(1); }
