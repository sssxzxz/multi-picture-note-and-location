'use strict';
function blankCollection(name){
 const collection=Model.fresh();
 collection.collectionName=name;
 collection.layout={legacy:false,background:'',shelves:[]};
 return collection;
}
function collectionMenu(){
 const catalog=JSON.parse(bridge.catalog());
 const currentEntry=catalog.entries.find(entry=>entry.id===catalog.active);
 dialog('<h2>'+esc(T('集合'))+'</h2><p>'+esc(currentEntry.name)+'</p><div id="collectionList" class="list"></div><div class="collection-actions"></div>',null,T('关闭'),manage);
 const list=$('collectionList');
 const actions=$('dialogBody').querySelector('.collection-actions');
 function button(host,label,action){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;host.append(b);return b;
 }
 for(const entry of catalog.entries){
  button(list,entry.name,()=>changeCollection('open',entry.id)).disabled=entry.id===catalog.active;
 }
 function named(op,key){
  dialog('<h2>'+esc(T(key))+'</h2><label for="collectionName">'+esc(T('名称'))+'</label><input id="collectionName" required maxlength="100">',()=>{
   const name=$('collectionName').value.trim();if(!name)return false;
   changeCollection(op,name);return false;
  },T('保存'),collectionMenu);
  if(op==='rename')$('collectionName').value=currentEntry.name;
 }
 button(actions,T('新建集合'),()=>named('new','新建集合'));
 button(actions,T('重命名集合'),()=>named('rename','重命名集合'));
 button(actions,T('复制集合'),()=>named('copy','复制集合'));
 button(actions,T('删除集合'),()=>requestDelete(T('删除集合')+' · '+currentEntry.name,T('删除此集合中的全部资料？'),()=>changeCollection('delete',catalog.active))).className='danger';
}
function changeCollection(op,arg){
 if(!persist())return;
 // Keep the active view bound to its original directory until the switch completes.
 const blank=blankCollection(op==='new'?arg:T('新集合'));
 blank.settings.language=state.settings.language;
 dialog('<h2>'+esc(T('集合'))+'</h2><progress></progress>',null);
 $('cancel').disabled=true;
 bridge.changeCollection(op,arg,JSON.stringify(blank),state.settings.language,collectionAtLoad);
}
window.collectionChanged=error=>{
 if(error){$('cancel').disabled=false;collectionMenu();toast(error);return;}
 location.reload();
};
function layoutEditor(){
 const draft=JSON.parse(JSON.stringify(state.layout));
 let selected='',gesture=null,tool='select';
 dialog('<h2>'+esc(T('编辑布局'))+'</h2><p class="note">'+esc(T('拖动画出货架。选中后可移动，拖动圆点调整大小。'))+'</p><div id="layoutBoard"></div><div class="collection-actions"><button type="button" id="drawShelf">'+esc(T('添加货架'))+'</button><button type="button" id="background">'+esc(T('选择底图'))+'</button><button type="button" id="clearBackground">× '+esc(T('底图'))+'</button></div><label for="shelfName">'+esc(T('货架'))+'</label><input id="shelfName" maxlength="100"><button type="button" id="removeShelf" class="danger">'+esc(T('删除货架'))+'</button>',()=>{
  if($('background').dataset.loading)return false;
  if(draft.shelves.some(s=>!s.label.trim())){toast(T('名称'));return false;}
  const before=JSON.stringify(state);state.layout=draft;
  const ids=new Set(draft.shelves.map(s=>s.id));for(const photo of state.photos)if(photo.shelfId&&!ids.has(photo.shelfId))photo.shelfId='';
  if(!persist()){state=JSON.parse(before);return false;}
  history.push(before);if(history.length>40)history.shift();future=[];refresh(false);
 },T('保存'),manage);
 const board=$('layoutBoard'),field=$('shelfName');
 $('background').disabled=!bridge?.importLayoutImage;
 const active=()=>draft.shelves.find(s=>s.id===selected);
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 function render(){
  board.innerHTML=ShelfMap.svg(selected,0,draft,true);
  const s=active();if(s){
   const svg=board.querySelector('svg'),handle=document.createElementNS(svg.namespaceURI,'circle');
   handle.setAttribute('cx',s.x+s.w);handle.setAttribute('cy',s.y+s.h);handle.setAttribute('r',20);handle.setAttribute('fill','#00645b');handle.dataset.resize='1';svg.append(handle);
  }
  field.disabled=!s;field.value=s?.label||'';$('removeShelf').disabled=!s;
  $('clearBackground').disabled=!draft.background;$('drawShelf').classList.toggle('primary',tool==='draw');
 }
 field.oninput=()=>{if(active())active().label=field.value;};
 $('drawShelf').onclick=()=>{selected='';tool='draw';render();};
 $('removeShelf').onclick=()=>requestDelete(T('删除货架')+' · '+active().label,T('解除此货架的照片绑定？'),()=>{draft.shelves=draft.shelves.filter(s=>s.id!==selected);selected='';tool='draw';render();});
 $('clearBackground').onclick=()=>{draft.background='';render();};
 $('background').onclick=()=>{const token=M.id();$('background').dataset.loading='1';$('background').disabled=true;$('save').disabled=true;imageImportReceiver=result=>{
  if(result.request!==token||!board.isConnected)return;
  delete $('background').dataset.loading;$('background').disabled=false;$('save').disabled=false;
  if(result.files.length){draft.background=result.files[0];draft.legacy=false;render();}if(result.error)toast(result.error);
 };bridge.importLayoutImage(token);};
 function point(e){
  const svg=board.firstElementChild,pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
  const v=pt.matrixTransform(svg.getScreenCTM().inverse());return {x:clamp(v.x,0,844),y:clamp(v.y,0,812)};
 }
 board.onpointerdown=e=>{
  if(gesture||e.button!==0)return;
  const at=point(e),target=e.target.closest('[data-shelf]'),resize=e.target.hasAttribute('data-resize');
  if(!resize)selected=tool==='draw'?'':target?.dataset.shelf||'';
  let s=active();const mode=resize?'resize':s?'move':'draw';
  if(!s){s={id:M.id(),label:T('货架')+' '+(draft.shelves.length+1),x:at.x,y:at.y,w:1,h:1};draft.shelves.push(s);selected=s.id;}
  gesture={pointer:e.pointerId,mode,at,original:{...s}};board.setPointerCapture(e.pointerId);tool='select';render();
 };
 board.onpointermove=e=>{
  if(gesture?.pointer!==e.pointerId)return;
  const p=point(e),{mode,at,original:o}=gesture,s=active();
  if(mode==='draw'){s.x=Math.min(at.x,p.x);s.y=Math.min(at.y,p.y);s.w=Math.abs(at.x-p.x);s.h=Math.abs(at.y-p.y);}
  if(mode==='move'){s.x=clamp(o.x+p.x-at.x,0,844-o.w);s.y=clamp(o.y+p.y-at.y,0,812-o.h);}
  if(mode==='resize'){s.w=clamp(p.x-s.x,1,844-s.x);s.h=clamp(p.y-s.y,1,812-s.y);}
  render();
 };
 function finish(e,cancel){
  if(gesture?.pointer!==e.pointerId)return;
  const s=active();
  if(gesture.mode==='draw'&&(cancel||s.w<6||s.h<6)){draft.shelves.pop();selected='';}
  else if(cancel)Object.assign(s,gesture.original);
  gesture=null;render();
 }
 board.onpointerup=e=>finish(e,false);board.onpointercancel=e=>finish(e,true);render();
}
