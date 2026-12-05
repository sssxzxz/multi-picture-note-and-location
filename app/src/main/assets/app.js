'use strict';
const $=id=>document.getElementById(id),M=Model,bridge=window.Native;
let state=M.fresh(),current=null,bitmap=null,editing=false,adding=false,selected=null,q='',scale=1,tx=0,ty=0,history=[],future=[],loadedFile='',photoToken=0,labelBaseScale=1,targetId=null,annotationSelected=null,editTool='select',strokeDraft=null;
const collectionAtLoad=bridge?.catalog?JSON.parse(bridge.catalog()).active:null;
const canvas=$('canvas'),ctx=canvas.getContext('2d'),stage=$('stage');let cw=0,ch=0;
function toast(t){$('toast').textContent=T(t);$('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').style.display='none',3500);}
function persist(){try{M.normalize(state);const text=JSON.stringify(state);if(bridge){const error=collectionAtLoad?bridge.saveForCollection(collectionAtLoad,text):bridge.save(text);if(error)throw Error(error);}else localStorage.setItem('photo-marker',text);return true;}catch(e){toast(T("保存失败：")+T(e.message));return false;}}
function checkpoint(){history.push(JSON.stringify(state));if(history.length>40)history.shift();future=[];}
function p(){return state.photos.find(x=>x.id===current);}
function mark(){return p()?.marks.find(x=>x.id===selected);}
function undo(redo=false){const from=redo?future:history,to=redo?history:future;if(!from.length)return;clearLocationReturn();to.push(JSON.stringify(state));state=JSON.parse(from.pop());if(bridge?.appLanguage)state.settings.language=bridge.appLanguage()||state.settings.language;persist();refresh(false);}
function applyButtonTransparency(value=state.settings.buttonTransparency){document.documentElement.style.setProperty('--home-button-opacity',String(1-(Number.isFinite(value)?value:0)/100));}
function refresh(fit=true){applyButtonTransparency();I18n.set(state.settings.language);const list=M.results(state,q);const targets=M.targets(state,q);if(q){const target=targets.find(t=>t.mark.id===targetId&&t.photo.id===current)||targets.find(t=>t.photo.id===current)||targets[0];targetId=target?.mark.id||null;current=target?.photo.id||null;}if(!list.some(x=>x.id===current))current=list[0]?.id||null;selected=q?targetId:null;annotationSelected=null;const photo=p();$('photos').textContent=photo?.name||T("选择照片");$('count').textContent=list.length?`${list.findIndex(x=>x.id===current)+1} / ${list.length}`:q?T("没有匹配型号"):T("暂无照片");$('empty').style.display=state.photos.length?'none':'flex';$('prev').disabled=list.length<2;$('next').disabled=list.length<2;$('editbar').hidden=!editing;$('edit').textContent=editing?T("完成编辑"):T("进入编辑");$('add').className=adding?'primary':'';updateTargetNav();updateEditTools();updateShelfMinimap();
 if(!photo){bitmap=null;loadedFile='';draw();return;}
 if(loadedFile!==photo.file){const token=++photoToken;bitmap=null;const img=new Image();img.onload=()=>{if(token!==photoToken)return;bitmap=img;labelBaseScale=Math.max(cw/img.width,ch/img.height);loadedFile=photo.file;fitTargets();};img.onerror=()=>{if(token!==photoToken)return;toast(T("照片读取失败，请恢复完整备份"));};img.src=bridge?'https://local.app/images/'+photo.file:photo.preview;}
 else if(fit)fitTargets();else draw();
}
function fitAll(){if(!bitmap)return;scale=Math.max(cw/bitmap.width,ch/bitmap.height);tx=(cw-bitmap.width*scale)/2;ty=(ch-bitmap.height*scale)/2;draw();}
function fitTargets(){if(!bitmap)return;const m=p()?.marks.find(m=>m.id===targetId);if(!m){fitAll();return;}const view=M.centeredView(bitmap.width,bitmap.height,cw,ch,m);scale=view.scale;tx=view.tx;ty=view.ty;selected=m.id;draw();}
function updateTargetNav(){const targets=q?M.targets(state,q):[];const index=targets.findIndex(t=>t.photo.id===current&&t.mark.id===targetId);$('targetNav').hidden=!q;$('targetCount').textContent=targets.length?`${index+1} / ${targets.length}`:'0 / 0';$('targetPrev').disabled=index<=0;$('targetNext').disabled=index<0||index>=targets.length-1;}
function nextTarget(d){const targets=M.targets(state,q),i=targets.findIndex(t=>t.photo.id===current&&t.mark.id===targetId),t=targets[i+d];if(!t)return;current=t.photo.id;targetId=t.mark.id;refresh();}
function jumpToLocation(photoId,markId){locationReturn={nodes:[...$('dialogBody').childNodes],submit:$('form').onsubmit,parent:dialogParent,hidden:$('save').hidden,label:$('save').textContent,cancel:$('cancel').textContent};$('locationBack').hidden=false;$('dialog').close();q='';$('search').value='';adding=false;editTool='select';current=photoId;targetId=markId;refresh();}
function locationSection(productId){const places=state.photos.flatMap(photo=>photo.marks.filter(m=>m.product===productId).sort((a,b)=>a.x-b.x||a.y-b.y).map(m=>({photo,m})));const host=$('locations');host.innerHTML=I18n.html("<h3>位置（")+places.length+'）</h3>';places.forEach(({photo,m},i)=>{const b=document.createElement('button');b.type='button';b.textContent=(i+1)+' · '+photo.name+T(" · 跳转到位置");b.onclick=()=>jumpToLocation(photo.id,m.id);host.append(b);});}

function zoom(f,x=cw/2,y=ch/2){if(!bitmap)return;const base=Math.min(cw/bitmap.width,ch/bitmap.height),next=Math.max(base*.3,Math.min(base*30,scale*f));tx=x-(x-tx)*next/scale;ty=y-(y-ty)*next/scale;scale=next;draw();}
function draw(){ctx.clearRect(0,0,cw,ch);if(!bitmap||!p())return;ctx.drawImage(bitmap,tx,ty,bitmap.width*scale,bitmap.height*scale);drawAnnotations();const labels=[];const follow=state.settings.labelsFollowZoom,k=follow?scale/labelBaseScale:1,font=state.settings.font*k;ctx.font=`600 ${font}px sans-serif`;const hits=new Set(q?p().marks.filter(m=>m.id===targetId):[]);const marks=[...p().marks].sort((a,b)=>Number(hits.has(a))-Number(hits.has(b)));
 marks.forEach(m=>{const x=tx+m.x*bitmap.width*scale,y=ty+m.y*bitmap.height*scale,prod=M.product(state,m),hit=hits.has(m),active=selected===m.id&&(!q||editing);const color=active?'#ffbe52':hit?'#fcdf4b':'#61e4d0';ctx.save();ctx.translate(x,y);ctx.rotate(m.angle*Math.PI/180);ctx.lineWidth=active||hit?3:2;ctx.strokeStyle=color;ctx.fillStyle=color+'33';const w=m.w*bitmap.width*scale,h=m.h*bitmap.height*scale;if(m.shape==='dot'){ctx.beginPath();ctx.arc(0,0,Math.max(4,Math.min(18,m.w*120)),0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#173037';ctx.stroke();}else{ctx.beginPath();if(m.shape==='rect')ctx.rect(-w/2,-h/2,w,h);else ctx.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);ctx.fill();ctx.stroke();}ctx.restore();
 const lines=state.settings.fields.map(f=>f==='model'?prod.model:f==='price'?(prod.price?T("价格 ")+prod.price:''):(prod.attrs[f]!==undefined?f+' '+prod.attrs[f]:'')).filter(Boolean);if(!lines.length)return;if(!follow&&(x<0||x>cw||y<0||y>ch))return;
 const textWidth=Math.max(...lines.map(l=>ctx.measureText(l).width))+12*k;
 const lw=follow?textWidth:Math.min(cw-76,textWidth),lh=lines.length*(font+4*k)+8*k;
 let lx=x+12*k,ly=y-lh-8*k;
 if(!follow){
  lx=Math.max(4,Math.min(cw-lw-68,lx));ly=Math.max(4,Math.min(ch-lh-4,ly));
  for(let attempt=0;attempt<16;attempt++){if(!labels.some(r=>lx<r.x+r.w&&lx+lw>r.x&&ly<r.y+r.h&&ly+lh>r.y))break;ly+=lh+3;if(ly+lh>ch){ly=4;lx=Math.max(4,lx-lw-5);}}
  labels.push({x:lx,y:ly,w:lw,h:lh});
 }
 // Cull only after layout: a label can remain visible when its marker is off screen.
 if(lx+lw<0||lx>cw||ly+lh<0||ly>ch)return;
 ctx.strokeStyle=color;ctx.lineWidth=k;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(lx+5*k,ly+lh/2);ctx.stroke();ctx.fillStyle=hit?'#ffdf4bf2':'#10272be8';ctx.fillRect(lx,ly,lw,lh);ctx.fillStyle=hit?'#182a2e':'#f1fffc';lines.forEach((l,i)=>ctx.fillText(l,lx+6*k,ly+font+3*k+i*(font+4*k),lw-12*k));
 });}
new ResizeObserver(()=>{const r=stage.getBoundingClientRect();const oldW=cw,oldH=ch;cw=r.width;ch=r.height;canvas.width=cw*devicePixelRatio;canvas.height=ch*devicePixelRatio;ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);if(!oldW)fitAll();else{tx+=(cw-oldW)/2;ty+=(ch-oldH)/2;draw();}}).observe(stage);
function hitTest(x,y){if(!bitmap||!p())return null;return [...p().marks].reverse().find(m=>{let dx=x-(tx+m.x*bitmap.width*scale),dy=y-(ty+m.y*bitmap.height*scale),a=-m.angle*Math.PI/180,rx=dx*Math.cos(a)-dy*Math.sin(a),ry=dx*Math.sin(a)+dy*Math.cos(a);return m.shape==='dot'?Math.hypot(dx,dy)<22:Math.abs(rx)<Math.max(20,m.w*bitmap.width*scale/2)&&Math.abs(ry)<Math.max(20,m.h*bitmap.height*scale/2);});}
const pointers=new Map();let gesture=null,pendingTap=null,lastTap=0;
canvas.addEventListener('pointerdown',e=>{pendingTap=null;canvas.setPointerCapture(e.pointerId);const r=canvas.getBoundingClientRect(),v={x:e.clientX-r.left,y:e.clientY-r.top};pointers.set(e.pointerId,v);if(pointers.size===1){const hit=hitTest(v.x,v.y),a=editing&&editTool==='select'&&!adding?hitAnnotation(v.x,v.y):null;gesture={start:v,last:v,hit:hit?.id,aId:a?.id,aDrag:a?.id===annotationSelected,moved:false,drag:editing&&!adding&&hit?.id===selected,saved:false};if(editing&&editTool==='pen'&&bitmap&&p()&&insidePoint(photoPoint(v))){strokeDraft={id:M.id(),type:'stroke',color:inkColor,width:Math.min(1,inkWidth/(bitmap.width*labelBaseScale)),points:[photoPoint(v)]};gesture.ink=true;draw();}}else{strokeDraft=null;if(gesture?.saved){persist();}gesture={pinch:true,dist:distance(),mid:midpoint(),moved:true};}});
function distance(){const a=[...pointers.values()];return Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);}
function midpoint(){const a=[...pointers.values()];return{x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2};}
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!gesture)return;const r=canvas.getBoundingClientRect(),v={x:e.clientX-r.left,y:e.clientY-r.top};pointers.set(e.pointerId,v);if(pointers.size>1){const d=distance(),mid=midpoint();if(gesture.dist){if(bitmap&&(Math.abs(d-gesture.dist)>.5||Math.hypot(mid.x-gesture.mid.x,mid.y-gesture.mid.y)>.5))autoHideTools();zoom(d/gesture.dist,gesture.mid.x,gesture.mid.y);tx+=mid.x-gesture.mid.x;ty+=mid.y-gesture.mid.y;draw();}gesture.dist=d;gesture.mid=mid;gesture.pinch=true;gesture.moved=true;return;}if(gesture.pinch)return;if(gesture.ink){if(strokeDraft&&strokeDraft.points.length<20000){const pt=boundedPoint(v),last=strokeDraft.points.at(-1);if(Math.hypot((pt[0]-last[0])*bitmap.width*scale,(pt[1]-last[1])*bitmap.height*scale)>1)strokeDraft.points.push(pt);draw();}return;}let dx=v.x-gesture.last.x,dy=v.y-gesture.last.y;if(Math.hypot(v.x-gesture.start.x,v.y-gesture.start.y)>5)gesture.moved=true;if(gesture.moved){if(gesture.aDrag&&annotation()){if(!gesture.saved){checkpoint();gesture.saved=true;}const a=annotation(),dxn=dx/bitmap.width/scale,dyn=dy/bitmap.height/scale;if(a.type==='text'){a.x=Math.max(0,Math.min(1,a.x+dxn));a.y=Math.max(0,Math.min(1,a.y+dyn));}else{const xs=a.points.map(pt=>pt[0]),ys=a.points.map(pt=>pt[1]),mx=Math.max(-Math.min(...xs),Math.min(1-Math.max(...xs),dxn)),my=Math.max(-Math.min(...ys),Math.min(1-Math.max(...ys),dyn));a.points=a.points.map(pt=>[pt[0]+mx,pt[1]+my]);}}else if(gesture.drag&&!gesture.aId&&mark()){if(!gesture.saved){checkpoint();gesture.saved=true;}mark().x=Math.max(0,Math.min(1,mark().x+dx/bitmap.width/scale));mark().y=Math.max(0,Math.min(1,mark().y+dy/bitmap.height/scale));}else{if(bitmap)autoHideTools();tx+=dx;ty+=dy;}draw();}gesture.last=v;});
function pointerEnd(e){if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);if(pointers.size)return;if(!gesture)return;if(gesture.ink){if(strokeDraft){if((p().annotations||[]).length<5000){checkpoint();(p().annotations??=[]).push(strokeDraft);persist();}else toast(T("这张照片的批注数量已达上限"));}strokeDraft=null;gesture=null;pendingTap=null;draw();return;}if(gesture.saved)persist();pendingTap=!gesture.moved&&!gesture.pinch?gesture:null;gesture=null;}
// Open dialogs from the completed click, not pointerup: Android may dispatch a
// compatibility click after touch release and otherwise hit the newly opened form.
canvas.addEventListener('click',e=>{const tap=pendingTap;pendingTap=null;if(!tap)return;e.preventDefault();e.stopPropagation();let v=tap.start;if(editing&&editTool==='text'&&bitmap&&p()){const pt=photoPoint(v);if(insidePoint(pt))editAnnotation({id:M.id(),type:'text',x:pt[0],y:pt[1],size:Math.min(1,textSize/(bitmap.width*labelBaseScale)),color:inkColor,text:''},true);return;}if(editing&&editTool==='pen')return;if(tap.aId){annotationSelected=tap.aId;selected=null;draw();editAnnotation(annotation());return;}annotationSelected=null;if(adding&&editing&&bitmap&&p()){let x=(v.x-tx)/scale/bitmap.width,y=(v.y-ty)/scale/bitmap.height;if(x>=0&&x<=1&&y>=0&&y<=1)editMark({id:M.id(),x,y,w:state.settings.width,h:state.settings.height,angle:0,shape:state.settings.shape},true);}else if(tap.hit){selected=tap.hit;draw();if(editing)editMark(mark());else details(mark());}else{if(Date.now()-lastTap<300)zoom(2,v.x,v.y);lastTap=Date.now();selected=null;draw();}});
canvas.addEventListener('pointerup',pointerEnd);canvas.addEventListener('pointercancel',e=>{pendingTap=null;strokeDraft=null;pointers.delete(e.pointerId);if(gesture?.saved)persist();gesture=null;draw();});canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();zoom(e.deltaY<0?1.15:1/1.15,e.clientX-r.left,e.clientY-r.top);},{passive:false});
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let dialogParent=null,locationReturn=null;
function clearLocationReturn(){locationReturn=null;$('locationBack').hidden=true;}
function focusManagementHeading(){if(!dialogParent||!$('dialog').open||document.querySelector('#deleteConfirm[open],#imageViewer[open]'))return;const heading=$('dialogBody').querySelector('h2');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}bridge?.dismissKeyboard?.();}
function showMainDialog(){if(dialogParent){const heading=$('dialogBody').querySelector('h2');if(heading){heading.tabIndex=-1;heading.setAttribute('autofocus','');}}$('dialog').showModal();focusManagementHeading();}
function returnFromLocation(){if(!locationReturn)return false;const saved=locationReturn;clearLocationReturn();$('dialogBody').replaceChildren(...saved.nodes);$('form').onsubmit=saved.submit;dialogParent=saved.parent;$('save').hidden=saved.hidden;$('save').textContent=saved.label;$('cancel').textContent=saved.cancel;showMainDialog();return true;}
$('locationBack').onclick=returnFromLocation;
function dialog(html,save,label=T("保存"),back=null){applyButtonTransparency();clearLocationReturn();dialogParent=back;if($('dialog').open)$('dialog').close();$('dialogBody').innerHTML=html;$('save').disabled=false;$('save').textContent=label;$('save').hidden=!save;$('cancel').textContent=save?T("取消"):T("关闭");$('form').onsubmit=e=>{e.preventDefault();if(save&&save()!==false)$('dialog').close();};showMainDialog();}
function goBack(){if($('cancel').disabled)return true;const top=document.querySelector('#deleteConfirm[open]')||document.querySelector('#imageViewer[open]');if(top){top.close();return true;}if($('dialog').open){const back=dialogParent;if(back)back();else $('dialog').close();return true;}return returnFromLocation();}
window.goBack=goBack;$('dialog').addEventListener('cancel',e=>{e.preventDefault();goBack();});
$('cancel').onclick=()=>$('dialog').close();
$('dialog').addEventListener('close',()=>{if(!$('dialog').open)applyButtonTransparency();});
function attrRows(attrs){return Object.entries(attrs).map(([k,v])=>`<div class="attr"><input placeholder="${I18n.escape(T("属性名称"))}" value="${esc(k)}"><input placeholder="${I18n.escape(T("内容"))}" value="${esc(v)}"><button type="button" onclick="this.parentNode.remove()">×</button></div>`).join('');}
function readAttrs(){const attrs={};for(const row of $('attrs').children){const inputs=row.querySelectorAll('input'),k=inputs[0].value.trim();if(k)attrs[k]=inputs[1].value;}return attrs;}
function imageUrl(file){return 'https://local.app/images/'+encodeURIComponent(file);}
function showProductImage(file){
 let viewer=$('imageViewer');if(!viewer){viewer=document.createElement('dialog');viewer.id='imageViewer';viewer.addEventListener('close',focusManagementHeading);document.body.append(viewer);}
 viewer.innerHTML=I18n.html("<button type=\"button\" id=\"closeImage\">关闭图片</button><img alt=\"商品附图\" src=\"")+imageUrl(file)+'">';$('closeImage').onclick=()=>viewer.close();viewer.showModal();
}
// A separate modal preserves unsaved form values when deletion is cancelled.
function requestDelete(title,message,action){
 if(!state.settings.confirmDeletion){action();return;}
 let box=$('deleteConfirm');if(!box){box=document.createElement('dialog');box.id='deleteConfirm';box.addEventListener('close',focusManagementHeading);document.body.append(box);}
 if(box.open)return;
 box.innerHTML=I18n.html("<h2 id=\"deleteTitle\"></h2><p id=\"deleteMessage\"></p><div class=\"actions\"><button type=\"button\" id=\"cancelDelete\">取消</button><button type=\"button\" id=\"confirmDelete\" class=\"danger\">确认删除</button></div>");
 box.setAttribute('aria-labelledby','deleteTitle');$('deleteTitle').textContent=title;$('deleteMessage').textContent=message;
 $('cancelDelete').onclick=()=>box.close();$('confirmDelete').onclick=()=>{box.close();action();};box.showModal();$('cancelDelete').focus();
}
function imageSection(editable){return I18n.html("<h3>商品图片</h3><p class=\"note\">同型号的所有位置共用图片")+(editable?T("，保存后生效"):'')+'。</p><div id="productImages" class="product-images"></div>'+(editable?I18n.html("<button type=\"button\" id=\"addProductImages\">＋ 相册添加（可多选）</button><button type=\"button\" id=\"captureProductImage\">拍照添加</button><div id=\"imageDeleteConfirm\" hidden></div>"):'');}
let imageImportReceiver=null;
window.onProductImagesImported=result=>{if(imageImportReceiver)imageImportReceiver(result);};
function imageEditor(initial,editable=true){
 const host=$('productImages');let files=[...(initial||[])],request='',busy=false;
 const render=()=>{host.innerHTML='';if(!files.length)host.textContent=T("暂无图片");files.forEach((file,index)=>{const item=document.createElement('div'),view=document.createElement('button');view.type='button';view.className='image-thumb';view.innerHTML=I18n.html("<img alt=\"商品图片 ")+(index+1)+'" src="'+imageUrl(file)+'">';view.onclick=()=>showProductImage(file);item.append(view);
 if(editable){const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent=T("删除图片");remove.onclick=()=>requestDelete(T("删除这张商品图片？"),T("保存后，同型号的所有位置都不再显示此图片，商品与位置标记保留。取消编辑可放弃本次修改。"),()=>{files=files.filter(f=>f!==file);render();});item.append(remove);}host.append(item);});};
 const updateButtons=()=>{if(!editable)return;$('addProductImages').disabled=busy;$('captureProductImage').disabled=busy;$('addProductImages').textContent=busy?T("正在处理图片…"):T("＋ 相册添加（可多选）");};
 if(editable){const start=camera=>{if(busy)return;if(camera?!bridge?.captureProductImage:!bridge?.importProductImages){toast(T("添加图片请在安卓应用中使用"));return;}busy=true;request=M.id();updateButtons();if(camera)bridge.captureProductImage(request);else bridge.importProductImages(request);};$('addProductImages').onclick=()=>start(false);$('captureProductImage').onclick=()=>start(true);
 imageImportReceiver=result=>{if(!host.isConnected||!$('dialog').open||result.request!==request)return;busy=false;updateButtons();files=[...new Set([...files,...result.files])];render();if(result.error)toast(result.error);};}

 render();return {get:()=>[...files],ready:()=>{if(busy){toast(T("请等待图片导入完成"));return false;}return true;},set:next=>{files=[...(next||[])];request='';busy=false;if(editable){updateButtons();$('imageDeleteConfirm').hidden=true;}render();}};
}
function editMark(m,isNew=false){if(!m)return;const prod=M.product(state,m);let images;const imageDrafts=new Map();dialog(`<h2>${isNew?T("添加标记"):T("编辑标记")}</h2><p class="note">${I18n.escape(T("拖动位置：保存后在图上拖动选中的标记。型号相同，价格和资料同步。"))}</p><label>${I18n.escape(T("型号（未填写将自动编号）"))}</label><input id="model" value="${esc(prod.model)}"><label>${I18n.escape(T("价格（可留空）"))}</label><input id="price" value="${esc(prod.price)}" inputmode="decimal"><label>${I18n.escape(T("扩展属性"))}</label><div id="attrs">${attrRows(prod.attrs)}</div><button type="button" id="addAttr">＋ ${I18n.escape(T("添加属性"))}</button>${imageSection(true)}<div class="grid"><div><label>${I18n.escape(T("样式"))}</label><select id="shape"><option value="dot">${I18n.escape(T("圆点"))}</option><option value="rect">${I18n.escape(T("矩形框"))}</option><option value="ellipse">${I18n.escape(T("椭圆圈"))}</option></select></div><div><label>${I18n.escape(T("旋转角度"))}</label><input type="number" id="angle" min="-360" max="360" value="${m.angle}"></div><div><label>${I18n.escape(T("宽度（照片百分比）"))}</label><input type="number" id="width" min="0.2" max="100" step="0.1" value="${+(m.w*100).toFixed(2)}"></div><div><label>${I18n.escape(T("高度（照片百分比）"))}</label><input type="number" id="height" min="0.2" max="100" step="0.1" value="${+(m.h*100).toFixed(2)}"></div></div>${isNew?'':I18n.html("<p><button type=\"button\" id=\"deleteMark\" class=\"danger\">删除此位置标记</button></p>")}`,()=>{if(!images.ready())return false;const model=$('model').value.trim(),price=$('price').value,attrs=readAttrs();checkpoint();M.saveProduct(state,m,model,price,attrs,images.get());m.shape=$('shape').value;m.w=Number($('width').value)/100;m.h=Number($('height').value)/100;m.angle=Number($('angle').value);if(isNew)p().marks.push(m);state.settings.shape=m.shape;state.settings.width=m.w;state.settings.height=m.h;selected=m.id;persist();refresh(false);selected=m.id;draw();return true;});images=imageEditor(prod.images);$('shape').value=m.shape;$('addAttr').onclick=()=>$('attrs').insertAdjacentHTML('beforeend',attrRows({'':''}));
 let lastModel=prod.model;$('model').addEventListener('input',()=>{const model=$('model').value.trim();if(model===lastModel)return;const previous=lastModel;imageDrafts.set(previous,images.get());lastModel=model;const found=Object.values(state.products).find(x=>x.model===model&&model);images.set(imageDrafts.get(model)||[...new Set([...(found?.images||[]),...((!previous&&!prod.model)||(!found&&!Object.values(state.products).some(x=>x.model===previous))?(imageDrafts.get(previous)||[]):[])])]);if(found){$('price').value=found.price;$('attrs').innerHTML=attrRows(found.attrs);toast(T("已带出此型号资料"));}else{$('price').value='';$('attrs').innerHTML='';}});
 if(!isNew)$('deleteMark').onclick=()=>requestDelete(T("删除此位置标记？"),T("将移除此位置。如果这是商品的最后一个位置，其商品资料也会删除。可以撤销。"),()=>{checkpoint();p().marks=p().marks.filter(x=>x.id!==m.id);persist();selected=null;$('dialog').close();refresh(false);});
}
function details(m){const prod=M.product(state,m);dialog(`<h2>${esc(prod.model||T("未填写型号"))}</h2><p>${I18n.escape(T("价格："))}${esc(prod.price||T("未填写"))}</p>${Object.entries(prod.attrs).map(([k,v])=>`<p>${esc(k)}：${esc(v)}</p>`).join('')}<p class="note">${esc(p().name)} · ${I18n.escape(T("进入编辑后可修改资料"))}</p>${imageSection(false)}<div id="locations" class="list"></div>`,null);imageEditor(prod.images,false);locationSection(m.product);}
function settings(){const attrs=[...new Set(Object.values(state.products).flatMap(x=>Object.keys(x.attrs)))];const fields=[['model',T("型号")],['price',T("价格")],...attrs.map(k=>[k,k])];dialog(`<h2>${I18n.escape(T("统一显示设置"))}</h2><button type="button" id="languageSettings">${I18n.escape(T("语言"))}</button><button type="button" id="mapSettings">${esc(T("小地图方向"))}</button><label for="buttonTransparency">${esc(T("首页按钮透明度"))} <output id="buttonTransparencyValue">${state.settings.buttonTransparency}%</output></label><input id="buttonTransparency" type="range" min="0" max="100" step="1" value="${state.settings.buttonTransparency}"><p class="note">${esc(T("0% 不透明，100% 完全透明；仅影响首页按钮。"))}</p><label><input id="confirmDeletion" type="checkbox" ${state.settings.confirmDeletion?'checked':''}> ${I18n.escape(T("删除前确认"))}</label><p class="note">${I18n.escape(T("统一控制照片、商品、位置标记、商品附图、画笔和文字的删除确认。关闭后直接删除。"))}</p><label><input id="autoHideTools" type="checkbox" ${state.settings.autoHideTools?'checked':''}> ${I18n.escape(T("移动或缩放照片时自动隐藏工具"))}</label><label><input id="labelsFollowZoom" type="checkbox" ${state.settings.labelsFollowZoom?'checked':''}> ${I18n.escape(T("信息跟随标记缩放"))}</label><label>${I18n.escape(T("文字大小（跟随缩放时为照片初始铺满的字号）"))}</label><input id="font" type="number" min="8" max="40" value="${state.settings.font}"><label>${I18n.escape(T("显示的资料"))}</label>${fields.map(([k,n])=>`<label><input type="checkbox" data-field="${esc(k)}" ${state.settings.fields.includes(k)?'checked':''}> ${esc(n)}</label>`).join('')}<p class="note">${I18n.escape(T("全部标记共用这些显示设置。开启跟随缩放：信息固定在标记旁，字号和间距随照片缩放；关闭：字号不变，信息自动避让。"))}</p>`,()=>{checkpoint();state.settings.buttonTransparency=Number($('buttonTransparency').value);state.settings.confirmDeletion=$('confirmDeletion').checked;state.settings.autoHideTools=$('autoHideTools').checked;state.settings.labelsFollowZoom=$('labelsFollowZoom').checked;state.settings.font=Number($('font').value);state.settings.fields=[...document.querySelectorAll('[data-field]:checked')].map(x=>x.dataset.field);persist();draw();},T("保存"),manage);$('languageSettings').onclick=languageSettings;$('mapSettings').onclick=mapSettings;$('buttonTransparency').oninput=()=>{const value=Number($('buttonTransparency').value);$('buttonTransparencyValue').textContent=value+'%';applyButtonTransparency(value);};}
// The map is an independent overlay; moving the photo never moves the layout.
function updateShelfMinimap(){
 const photo=p(),map=$('shelfMinimap');map.hidden=!photo||state.layout?.shelves.length===0;
 map.setAttribute('aria-label',T('货架位置小地图')+(photo?.shelfId?' · '+photo.shelfId:''));
 map.innerHTML=photo?ShelfMap.svg(photo.shelfId,state.settings.mapRotation,state.layout):'';
}
function bindPhotoShelf(){
 const photo=p();if(!photo)return;
 dialog('<h2>'+esc(T('货架绑定'))+'</h2><p class="note shelf-photo-name">'+esc(photo.name)+'</p><div id="shelfPreview" aria-hidden="true"></div><label for="shelfSelect">'+esc(T('货架'))+'</label><select id="shelfSelect"><option value="">'+esc(T('不绑定货架'))+'</option>'+(state.layout||ShelfMap.legacyLayout()).shelves.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.label)+'</option>').join('')+'</select><p class="note">'+esc(T('选择货架后，左下角小地图会高亮对应位置。'))+'</p>',()=>{
  const id=$('shelfSelect').value;if((photo.shelfId||'')===id)return;
  // Only a successful write creates an undo step; preserve the draft on failure.
  const before=JSON.stringify(state),previous=photo.shelfId;photo.shelfId=id;
  if(!persist()){if(previous===undefined)delete photo.shelfId;else photo.shelfId=previous;return false;}
  history.push(before);if(history.length>40)history.shift();future=[];updateShelfMinimap();
 },T('保存'),manage);
 $('shelfSelect').value=photo.shelfId||'';
 const preview=()=>{$('shelfPreview').innerHTML=ShelfMap.svg($('shelfSelect').value,state.settings.mapRotation,state.layout);};
 $('shelfSelect').onchange=preview;preview();
}
function choosePhoto(){dialog(I18n.html("<h2>照片</h2><button type=\"button\" id=\"sortPhotos\">调整顺序</button><div id=\"photoList\" class=\"list\"></div>"),null);$('sortPhotos').disabled=state.photos.length<2;$('sortPhotos').onclick=sortPhotos;state.photos.forEach(photo=>{const b=document.createElement('button');b.textContent=photo.name+' · '+photo.marks.length+T(" 个标记");b.onclick=()=>{$('search').value='';q='';targetId=null;current=photo.id;$('dialog').close();refresh();};$('photoList').append(b);});}
function sortPhotos(){
 const original=state.photos.slice();
 let dragging=null,frame=0,lastY=0,dragOrder=[];
 const stop=()=>{cancelAnimationFrame(frame);frame=0;if(dragging)dragging.classList.remove('dragging');dragging=null;};
 dialog('<h2>'+esc(T('调整顺序'))+'</h2><p class="note">'+esc(T('拖动把手调整照片顺序，也可使用上下按钮。保存后生效。'))+'</p><div id="photoOrder" class="photo-order"></div>',()=>{
  const ids=[...host.children].map(row=>row.dataset.id);
  if(ids.every((id,i)=>id===original[i].id))return;
  const before=JSON.stringify(state),previous=state.photos;
  state.photos=ids.map(id=>original.find(photo=>photo.id===id));
  if(!persist()){state.photos=previous;return false;}
  history.push(before);if(history.length>40)history.shift();future=[];stop();refresh(false);
 },T('保存'),choosePhoto);
 const host=$('photoOrder');
 const update=()=>{[...host.children].forEach((row,i)=>{row.querySelector('.order-index').textContent=i+1;row.querySelector('.order-up').disabled=i===0;row.querySelector('.order-down').disabled=i===host.children.length-1;});};
 const move=(row,d)=>{const other=d<0?row.previousElementSibling:row.nextElementSibling;if(!other)return;if(d<0)host.insertBefore(row,other);else host.insertBefore(other,row);update();};
 original.forEach(photo=>{
  const row=document.createElement('div');row.className='photo-order-row';row.dataset.id=photo.id;
  row.innerHTML='<button type="button" class="order-handle" aria-label="'+esc(T('拖动排序'))+'">⠿</button><span class="order-index"></span><span class="order-name">'+esc(photo.name)+'</span><button type="button" class="order-up" aria-label="'+esc(T('上移'))+'">↑</button><button type="button" class="order-down" aria-label="'+esc(T('下移'))+'">↓</button>';
  row.querySelector('.order-up').onclick=()=>move(row,-1);row.querySelector('.order-down').onclick=()=>move(row,1);
  row.querySelector('.order-handle').onkeydown=e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();move(row,e.key==='ArrowUp'?-1:1);}};
  host.append(row);
 });update();
 const place=()=>{const other=[...host.children].find(row=>row!==dragging&&lastY<row.getBoundingClientRect().top+row.offsetHeight/2);host.insertBefore(dragging,other||null);update();};
 const scroll=()=>{if(!dragging||!host.isConnected||!$('dialog').open){stop();return;}const r=host.getBoundingClientRect();const delta=lastY<r.top+36?-8:lastY>r.bottom-36?8:0;if(delta){host.scrollTop+=delta;place();}frame=requestAnimationFrame(scroll);};
 host.onpointerdown=e=>{const handle=e.target.closest('.order-handle');if(!handle||e.button!==0||dragging)return;e.preventDefault();dragOrder=[...host.children];dragging=handle.parentElement;dragging.classList.add('dragging');lastY=e.clientY;host.setPointerCapture(e.pointerId);frame=requestAnimationFrame(scroll);};
 host.onpointermove=e=>{if(!dragging||!host.hasPointerCapture(e.pointerId))return;lastY=e.clientY;place();};
 host.onpointerup=e=>{if(host.hasPointerCapture(e.pointerId)){stop();host.releasePointerCapture(e.pointerId);}};
 host.onpointercancel=e=>{if(host.hasPointerCapture(e.pointerId)){dragOrder.forEach(row=>host.append(row));update();stop();host.releasePointerCapture(e.pointerId);}};
 host.onlostpointercapture=stop;
}
function manage(){dialog(I18n.html("<h2>管理</h2><div class=\"list\"><button id=\"collections\">集合</button><button id=\"layoutEditor\">编辑布局</button><button id=\"importPhoto\">＋ 导入照片</button><button id=\"rename\">重命名当前照片</button><button id=\"bindShelf\">绑定当前照片的货架</button><button id=\"display\">统一显示设置</button><button id=\"products\">商品资料</button><button id=\"importPrices\">从表格导入价格</button><button id=\"export\">导出完整备份</button><button id=\"restore\">导入为新集合</button><button id=\"recovery\">导出恢复前的自动备份</button><button id=\"removePhoto\" class=\"danger\">删除当前照片及其标记</button></div><p class=\"note\">资料仅保存在此手机。请定期导出备份到手机以外的位置。</p>"),null,T("保存"),()=>$('dialog').close());
 $('collections').hidden=!bridge?.catalog;$('collections').onclick=collectionMenu;$('layoutEditor').onclick=()=>{M.normalize(state);layoutEditor();};
 $('bindShelf').disabled=!p();$('bindShelf').onclick=bindPhotoShelf;
 $('importPhoto').onclick=importPhoto;$('display').onclick=settings;$('products').onclick=()=>products();$('importPrices').onclick=startPriceImport;$('rename').onclick=()=>{if(!p())return;dialog(I18n.html("<h2>照片名称</h2><input id=\"photoName\" required value=\"")+esc(p().name)+'">',()=>{checkpoint();p().name=$('photoName').value.trim()||T("未命名照片");persist();refresh(false);},T("保存"),manage);};
 if(bridge?.hasRecovery)$('recovery').hidden=!bridge.hasRecovery();
 $('export').onclick=()=>{if(persist()&&bridge)bridge.exportBackup(false);else if(!bridge)toast(T("完整备份请在安卓应用中使用"));};$('recovery').onclick=()=>bridge?.exportBackup(true);
 $('restore').onclick=()=>dialog(I18n.html("<h2>导入为新集合</h2><p>原集合将保留。</p>"),()=>{if(persist())bridge?.restoreBackup();},T("选择备份"),manage);
 $('removePhoto').onclick=()=>{const photo=p();if(!photo)return;requestDelete(T("删除这张照片？"),T("其位置标记、画笔和文字一并移除；不再有位置的商品资料同时删除。可以撤销。"),()=>{checkpoint();state.photos=state.photos.filter(x=>x.id!==photo.id);persist();$('dialog').close();refresh();});};
}
function confirmDeleteProducts(ids){
 const keys=new Set(ids),count=state.photos.flatMap(p=>p.marks).filter(m=>keys.has(m.product)).length;
 requestDelete(T("删除所选商品？"),T("将删除 ")+ids.length+T(" 个商品及其全部 ")+count+T(" 个位置标记。照片保留，可以撤销。"),()=>{checkpoint();M.deleteProducts(state,ids);persist();$('dialog').close();refresh(false);});
}
function products(view={}){
 const attributeFields=M.attributeOptions(state);
 const extraControls='<label for="productImageFilter">'+esc(T('图片筛选'))+'</label><select id="productImageFilter"><option value="all">'+esc(T('全部'))+'</option><option value="none">'+esc(T('无图片'))+'</option><option value="any">'+esc(T('有图片'))+'</option>'+M.imageCounts(state).map(n=>'<option value="count:'+n+'">'+esc(T('{n} 张图片').replace('{n}',n))+'</option>').join('')+'</select>'+(attributeFields.length?'<div class="grid" id="productAttributeFilters">'+attributeFields.map((field,i)=>'<div><label for="productAttribute'+i+'">'+esc(field.name)+'</label><select id="productAttribute'+i+'" data-attribute-index="'+i+'"><option value="all">'+esc(T('全部'))+'</option><option value="empty">'+esc(T('未填写'))+'</option>'+field.values.map(value=>'<option value="'+esc('value:'+value)+'">'+esc(value)+'</option>').join('')+'</select></div>').join('')+'</div>':'');
 const attributeFilters=()=>attributeFields.map((field,i)=>({name:field.name,value:$('productAttribute'+i).value}));

 const controls=I18n.html("<label for=\"productSearch\">搜索型号</label><input id=\"productSearch\" type=\"search\" placeholder=\"输入部分型号，不区分大小写\"><div class=\"grid\"><div><label for=\"productPriceFilter\">价格筛选</label><select id=\"productPriceFilter\"><option value=\"all\">全部价格</option><option value=\"empty\">未填写价格</option>")+M.priceOptions(state).map(x=>'<option value="'+esc(x.key)+'">'+esc(x.label)+'</option>').join('')+I18n.html("</select></div><div><label for=\"productSort\">排序</label><select id=\"productSort\"><option value=\"original\">原有顺序</option><option value=\"model-asc\">型号升序</option><option value=\"model-desc\">型号降序</option><option value=\"price-asc\">价格从低到高</option><option value=\"price-desc\">价格从高到低</option><option value=\"count-asc\">位置数量从少到多</option><option value=\"count-desc\">位置数量从多到少</option></select></div></div><p id=\"productResultCount\" role=\"status\"></p>");
 dialog(I18n.html("<h2>商品资料</h2>")+controls+extraControls+I18n.html("<p class=\"note\">选择商品后批量删除，其在所有照片中的位置标记也会删除。</p><div><button type=\"button\" id=\"selectAllProducts\">全选</button><button type=\"button\" id=\"clearProducts\">取消全选</button></div><p id=\"productSelection\"></p><button type=\"button\" id=\"deleteProducts\" class=\"danger\" disabled>删除所选商品</button><div id=\"productList\" class=\"list\"></div>"),null,T("保存"),manage);
 const selectedIds=()=>[...document.querySelectorAll('[data-product]:checked')].map(x=>x.dataset.product);
 const update=()=>{const n=selectedIds().length;$('productSelection').textContent=T("已选 ")+n+' / '+$('productList').children.length+T(" 个商品");$('deleteProducts').disabled=!n;};
 const render=()=>{const rows=M.productRows(state,$('productSearch').value,$('productPriceFilter').value,$('productSort').value,$('productImageFilter').value,attributeFilters());$('productList').textContent='';$('productResultCount').textContent=T("符合条件 ")+rows.length+' / '+Object.keys(state.products).length+T(" 个商品");
 rows.forEach(({id,prod,count})=>{
  const row=document.createElement('div');row.className='product-row';
  const check=document.createElement('input');check.type='checkbox';check.dataset.product=id;check.setAttribute('aria-label',T("选择 ")+prod.model);check.onchange=update;
  const b=document.createElement('button');b.type='button';b.textContent=prod.model+' · '+(prod.price||T("无价格"))+' · '+count+T(" 个位置");
  b.onclick=()=>{const listView={query:$('productSearch').value,price:$('productPriceFilter').value,sort:$('productSort').value,images:$('productImageFilter').value,attributes:attributeFilters()};let images;dialog('<h2>'+esc(prod.model)+I18n.html("</h2><label>价格</label><input id=\"productPrice\" value=\"")+esc(prod.price)+I18n.html("\"><label>扩展属性</label><div id=\"attrs\">")+attrRows(prod.attrs)+I18n.html("</div><button id=\"newAttr\" type=\"button\">＋ 添加属性</button>")+imageSection(true)+I18n.html("<div id=\"locations\" class=\"list\"></div><p><button type=\"button\" id=\"deleteProduct\" class=\"danger\">删除商品及全部位置标记</button></p>"),()=>{if(!images.ready())return false;checkpoint();prod.price=$('productPrice').value;prod.attrs=readAttrs();prod.images=images.get();persist();draw();},T("保存"),()=>products(listView));images=imageEditor(prod.images);locationSection(id);$('newAttr').onclick=()=>$('attrs').insertAdjacentHTML('beforeend',attrRows({'':''}));$('deleteProduct').onclick=()=>confirmDeleteProducts([id]);};
  row.append(check,b);$('productList').append(row);
 });update();$('selectAllProducts').disabled=!rows.length;};
 $('productSearch').value=view.query||'';$('productPriceFilter').value=view.price||'all';if(!$('productPriceFilter').value)$('productPriceFilter').value='all';$('productSort').value=view.sort||'original';if(!$('productSort').value)$('productSort').value='original';
 $('productImageFilter').value=view.images||'all';if(!$('productImageFilter').value)$('productImageFilter').value='all';$('productImageFilter').onchange=render;
 attributeFields.forEach((field,i)=>{const select=$('productAttribute'+i);select.value=view.attributes?.find(x=>x.name===field.name)?.value||'all';if(!select.value)select.value='all';select.onchange=render;});
 $('productSearch').oninput=render;$('productPriceFilter').onchange=render;$('productSort').onchange=render;
 $('selectAllProducts').onclick=()=>{document.querySelectorAll('[data-product]').forEach(x=>x.checked=true);update();};
 $('clearProducts').onclick=()=>{document.querySelectorAll('[data-product]').forEach(x=>x.checked=false);update();};
 $('deleteProducts').onclick=()=>{const ids=selectedIds();if(ids.length)confirmDeleteProducts(ids);};render();
}
function importPhoto(){$('dialog').close();if(bridge)bridge.importPhoto();else toast(T("照片导入请在安卓应用中使用"));}
window.onPhotoImported=photo=>{dialog(I18n.html("<h2>为照片命名</h2><input id=\"newName\" required value=\"")+esc(photo.name)+'">',()=>{checkpoint();state.photos.push({...photo,name:$('newName').value.trim()||T("未命名照片"),marks:[]});current=photo.id;q='';$('search').value='';persist();refresh();},T("导入"),manage);};
window.onNativeError=toast;window.onNativeMessage=toast;window.checkBackup=text=>{try{M.validate(JSON.parse(text));bridge.backupValidated(true);}catch(e){bridge.backupValidated(false);toast(T("备份无效：")+T(e.message));}};
window.onRestored=()=>{clearLocationReturn();try{state=M.normalize(M.validate(JSON.parse(bridge.load())));persist();history=[];future=[];loadedFile='';q='';targetId=null;annotationSelected=null;strokeDraft=null;editTool='select';$('search').value='';refresh();toast(T("完整备份已恢复"));}catch(e){toast(e.message);}};
$('search').addEventListener('input',()=>{clearLocationReturn();q=$('search').value.trim();targetId=null;adding=false;editTool='select';refresh();});$('clear').onclick=()=>{$('search').value='';q='';targetId=null;refresh();};
function next(d){const list=M.results(state,q);if(!list.length)return;targetId=null;current=list[(list.findIndex(x=>x.id===current)+d+list.length)%list.length].id;refresh();}
$('prev').onclick=()=>next(-1);$('next').onclick=()=>next(1);$('photos').onclick=choosePhoto;$('menu').onclick=manage;$('importFirst').onclick=importPhoto;$('edit').onclick=()=>{editing=!editing;adding=false;editTool='select';annotationSelected=null;if(editing){q='';$('search').value='';}refresh(false);};$('add').onclick=()=>{editTool='select';adding=!adding;refresh(false);};$('editSelected').onclick=()=>{if(annotation())editAnnotation(annotation());else if(mark())editMark(mark());else toast(T("请先点按一个标记或批注"));};$('undo').onclick=()=>undo();$('redo').onclick=()=>undo(true);
try{const text=bridge?bridge.load():localStorage.getItem('photo-marker');if(text){state=M.normalize(M.validate(JSON.parse(text)));if(bridge?.appLanguage)state.settings.language=bridge.appLanguage()||state.settings.language;persist();}else if(collectionAtLoad){state=blankCollection(T('我的集合'));persist();}}catch(e){toast(T("资料无法读取：")+T(e.message));}
I18n.set(state.settings.language);initializeExtras();refresh();


function autoHideTools(){if(state.settings.autoHideTools)setToolsHidden(true);}
function setToolsHidden(hidden){document.body.classList.toggle('tools-hidden',hidden);$('toggleTools').textContent=hidden?T("显示工具"):T("隐藏工具");$('toggleTools').setAttribute('aria-pressed',String(hidden));}
$('toggleTools').onclick=()=>setToolsHidden(!document.body.classList.contains('tools-hidden'));

function positionPhotoInfo(){document.documentElement.style.setProperty('--menu-width',$('menu').getBoundingClientRect().width+'px');const r=document.querySelector('.search').getBoundingClientRect();document.documentElement.style.setProperty('--photo-info-top',(r.bottom+8)+'px');}
new ResizeObserver(positionPhotoInfo).observe(document.querySelector('.search'));new ResizeObserver(positionPhotoInfo).observe($('menu'));window.addEventListener('resize',positionPhotoInfo);positionPhotoInfo();

function languageSettings(){dialog('<h2>'+I18n.escape(T('语言'))+'</h2><select id="languageSelect"><option value="auto">'+I18n.escape(T('跟随系统'))+'</option>'+Object.entries(I18n.names).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')+'</select>',null,T('保存'),settings);$('languageSelect').value=state.settings.language;$('languageSelect').onchange=()=>{const previous=state.settings.language;state.settings.language=$('languageSelect').value;if(!persist()){state.settings.language=previous;return;}bridge?.saveAppLanguage?.(state.settings.language);I18n.set(state.settings.language);refresh(false);languageSettings();};}

function mapSettings(){
 let rotation=state.settings.mapRotation;
 dialog('<h2>'+esc(T('小地图方向'))+'</h2><div id="shelfPreview" aria-hidden="true"></div><div class="rotation-controls"><button type="button" id="rotateMap">'+esc(T('旋转 90°'))+'</button><output id="rotationValue"></output></div>',()=>{
  if(rotation===state.settings.mapRotation)return;
  const before=JSON.stringify(state),old=state.settings.mapRotation;state.settings.mapRotation=rotation;
  if(!persist()){state.settings.mapRotation=old;return false;}
  history.push(before);if(history.length>40)history.shift();future=[];updateShelfMinimap();
 },T('保存'),settings);
 const preview=()=>{$('shelfPreview').innerHTML=ShelfMap.svg(p()?.shelfId,rotation,state.layout);$('rotationValue').textContent=rotation+'°';};
 $('rotateMap').onclick=()=>{rotation=(rotation+90)%360;preview();};preview();
}
let searchComposing=false,compositionEnter=false;
$('search').addEventListener('compositionstart',()=>{searchComposing=true;});
$('search').addEventListener('compositionend',()=>{searchComposing=false;compositionEnter=true;setTimeout(()=>{compositionEnter=false;},0);});
$('search').addEventListener('keydown',e=>{
 if(e.key!=='Enter'&&e.key!=='Search')return;
 if(searchComposing||compositionEnter||e.isComposing||e.keyCode===229)return;
 e.preventDefault();if(!e.repeat&&q)nextTarget(1);
});
