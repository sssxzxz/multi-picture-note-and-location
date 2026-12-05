const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const {chromium}=require(path.join(process.env.NODE_REPL_NODE_MODULE_DIRS,'playwright'));
const M=require('../app/src/main/assets/model.js');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'C:/Users/49482/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({locale:'en-US',viewport:{width:412,height:850}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const state=M.fresh();state.products={a:{model:'A100',price:'9',attrs:{},images:[]},b:{model:'B200',price:'8',attrs:{}}};
  const mark=(id,product,x)=>({id,product,x,y:.4,shape:'dot',angle:0,w:.08,h:.06});
  state.photos=[{id:'p1',name:'入口货架',file:'img_a.jpg',shelfId:'b1-4',marks:[mark('left','a',.2)]},{id:'p2',name:'走廊货架',file:'img_b.jpg',shelfId:'A3',marks:[mark('middle','b',.5),mark('right','a',.8)]},{id:'p3',name:'未绑定',file:'img_c.jpg',marks:[]}];
  await page.addInitScript(seed=>{
   const all=JSON.parse(sessionStorage.collections||JSON.stringify({active:'old',entries:{old:{name:'Original',data:seed}}}));
   const save=()=>sessionStorage.collections=JSON.stringify(all);
   window.Native={
    catalog:()=>JSON.stringify({active:all.active,entries:Object.entries(all.entries).map(([id,s])=>({id,name:s.name}))}),
    load:()=>JSON.stringify(all.entries[all.active].data),
    saveForCollection:(id,raw)=>{if(id!==all.active)return 'stale';all.entries[id].data=JSON.parse(raw);save();return '';},
    changeCollection:(op,arg,blank)=>{
     if(op==='open')all.active=arg;
     if(op==='rename')all.entries[all.active].name=arg;
     if(op==='delete'){delete all.entries[arg];all.active=Object.keys(all.entries)[0];}
     if(op==='new'||op==='copy'||!all.active){const data=op==='copy'?JSON.parse(JSON.stringify(all.entries[all.active].data)):JSON.parse(blank);all.active=crypto.randomUUID();all.entries[all.active]={name:arg,data};}
     save();setTimeout(()=>window.collectionChanged(''),5);
    },
    importLayoutImage:req=>window.onProductImagesImported({request:req,files:['img_floor.jpg']})
   };
  },state);
  await page.route('https://local.app/**',async route=>{const pathname=new URL(route.request().url()).pathname;if(pathname.startsWith('/images/'))return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#91877b"/><path d="M0 250H1200M0 650H1200" stroke="#51483d" stroke-width="16"/></svg>'});const file=pathname==='/'?'index.html':pathname.slice(1);return route.fulfill({contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html',body:fs.readFileSync(path.join(__dirname,'../app/src/main/assets',file))});});
  await page.goto('https://local.app');await page.waitForFunction(()=>bitmap);


  const click=id=>page.locator('#'+id).click();
  const openMenu=async()=>{await click('menu');await click('collections');};
  const action=name=>page.getByRole('button',{name,exact:true}).click();
  const create=async(label,name)=>{await openMenu();await action(label);await page.locator('#collectionName').fill(name);await click('save');await page.waitForFunction(n=>JSON.parse(Native.catalog()).entries.some(e=>e.name===n)&&!document.querySelector('dialog[open]'),name);};
  await create('Rename collection','Store');await create('Duplicate collection','Copy');assert.equal(await page.evaluate(()=>state.layout.shelves.length),14);
  await click('menu');await click('layoutEditor');
  const board=page.locator('#layoutBoard');await board.locator('[data-shelf="D1"]').click();await page.locator('#shelfName').fill('Custom shelf');await click('background');
  assert.ok(await board.locator('image').count());await click('drawShelf');
  const box=await board.boundingBox();const drag=async(x,y,u,v)=>{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(u,v,{steps:5});await page.mouse.up();};
  await drag(box.x+30,box.y+180,box.x+80,box.y+210);await page.locator('#shelfName').fill('Back room');const shape=board.locator('.is-selected');const key=await shape.getAttribute('data-shelf');
  const handle=await board.locator('[data-resize]').boundingBox();await drag(handle.x+handle.width/2,handle.y+handle.height/2,handle.x+24,handle.y+34);
  const rect=await shape.boundingBox();await drag(rect.x+5,rect.y+5,rect.x+18,rect.y+12);
  await click('save');assert.ok(await page.evaluate(()=>M.validate(state).layout.shelves.some(s=>s.label==='Back room')));
  await click('menu');await click('bindShelf');await page.locator('#shelfSelect').selectOption(key);await click('save');
  assert.equal(await page.locator('#shelfMinimap .is-selected').getAttribute('data-shelf'),key);
  await create('Create collection','Empty');assert.deepEqual(await page.evaluate(()=>[state.photos.length,Object.keys(state.products).length,state.layout.shelves.length]),[0,0,0]);
  await openMenu();await action('Delete collection');await click('cancelDelete');assert.ok(await page.getByRole('button',{name:'Empty',exact:true}).isVisible());await action('Delete collection');await click('confirmDelete');await page.waitForFunction(()=>typeof state!=='undefined'&&state.photos.length===3&&!document.querySelector('dialog[open]'));
  assert.equal(await page.evaluate(()=>state.layout.shelves.find(s=>s.id==='D1').label),'D1');
  await openMenu();await action('Copy');await page.waitForFunction(k=>typeof state!=='undefined'&&state.photos[0]?.shelfId===k,key);assert.equal(await page.evaluate(()=>state.layout.background),'img_floor.jpg');
  assert.deepEqual(errors,[]);console.log('Passed: migration, create/copy/switch/delete, confirmation, draw/resize/move/name, background and custom binding.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
