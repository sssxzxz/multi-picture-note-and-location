package cn.zx.photomarker;
import android.app.*;
import android.os.*;
import android.content.*;
import android.net.Uri;
import android.graphics.Bitmap;
import android.webkit.WebView;
import java.io.*;
import java.lang.reflect.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.zip.*;
import org.json.*;

public class AttachmentTest extends Instrumentation {
 MainActivity activity;File data;int checks=0;
 public void onCreate(Bundle args){super.onCreate(args);start();}
 void check(boolean ok,String text){if(!ok)throw new AssertionError(text);checks++;}
 Object call(String name,Class<?>[] types,Object... args)throws Exception{Method m=MainActivity.class.getDeclaredMethod(name,types);m.setAccessible(true);try{return m.invoke(activity,args);}catch(InvocationTargetException e){throw (Exception)e.getCause();}}
 String eval(String script)throws Exception{CountDownLatch done=new CountDownLatch(1);String[] result={null};Field f=MainActivity.class.getDeclaredField("web");f.setAccessible(true);WebView web=(WebView)f.get(activity);runOnMainSync(()->web.evaluateJavascript(script,v->{result[0]=v;done.countDown();}));if(!done.await(10,TimeUnit.SECONDS))throw new Exception("JS timeout");return result[0];}
 String read()throws Exception{return (String)call("readState",new Class<?>[]{});}
 void write(String text)throws Exception{call("writeState",new Class<?>[]{String.class},text);}
 byte[] jpeg()throws Exception{Bitmap b=Bitmap.createBitmap(12,12,Bitmap.Config.ARGB_8888);b.eraseColor(0xff22aa88);ByteArrayOutputStream out=new ByteArrayOutputStream();b.compress(Bitmap.CompressFormat.JPEG,95,out);b.recycle();return out.toByteArray();}
 Set<String> entries(File zip)throws Exception{Set<String> names=new HashSet<>();try(ZipInputStream in=new ZipInputStream(new FileInputStream(zip))){ZipEntry e;while((e=in.getNextEntry())!=null)names.add(e.getName());}return names;}
 void export(File file)throws Exception{try(OutputStream out=new FileOutputStream(file)){call("backup",new Class<?>[]{OutputStream.class},out);}}
 void restore(File file)throws Exception{call("prepareRestore",new Class<?>[]{Uri.class},Uri.fromFile(file));}
 void waitFor(String script)throws Exception{for(int i=0;i<100;i++){if("true".equals(eval(script)))return;Thread.sleep(100);}throw new Exception("Condition timed out: "+script);}
 void tap(float x,float y){long now=SystemClock.uptimeMillis();android.view.MotionEvent down=android.view.MotionEvent.obtain(now,now,0,x,y,0),up=android.view.MotionEvent.obtain(now,now+60,1,x,y,0);down.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);up.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);sendPointerSync(down);SystemClock.sleep(60);sendPointerSync(up);down.recycle();up.recycle();waitForIdleSync();}
 void hideKeyboard()throws Exception{eval("document.activeElement.blur()");runOnMainSync(()->((android.view.inputmethod.InputMethodManager)activity.getSystemService(Context.INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(activity.getWindow().getDecorView().getWindowToken(),0));Thread.sleep(400);}
 public void onStart(){Bundle result=new Bundle();try{
  activity=(MainActivity)startActivitySync(new Intent(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  waitFor("typeof Model!=='undefined'");
  // Isolated test directory: never replace an existing application data directory.
  data=new File(activity.getFilesDir(),"attachment-test-"+System.nanoTime());new File(data,"images").mkdirs();Field field=MainActivity.class.getDeclaredField("data");field.setAccessible(true);field.set(activity,data);
  // Read a synthetic XLSX through Android ContentResolver and the bridge callback.
  File workbook=new File(activity.getCacheDir(),"price-test.xlsx");
  try(ZipOutputStream zip=new ZipOutputStream(new FileOutputStream(workbook))){
   String[][] entries={{"xl/workbook.xml","<workbook xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships'><sheets><sheet name='Prices' r:id='r1'/></sheets></workbook>"},{"xl/_rels/workbook.xml.rels","<Relationships><Relationship Id='r1' Target='worksheets/sheet1.xml'/></Relationships>"},{"xl/worksheets/sheet1.xml","<worksheet><sheetData><row r='1'><c r='A1' t='inlineStr'><is><t>Ab12</t></is></c><c r='B1'><v>12.50</v></c></row></sheetData></worksheet>"}};
   for(String[] entry:entries){zip.putNextEntry(new ZipEntry(entry[0]));zip.write(entry[1].getBytes("UTF-8"));zip.closeEntry();}
  }
  JSONArray parsed=(JSONArray)call("readPriceWorkbook",new Class<?>[]{Uri.class},Uri.fromFile(workbook));check(parsed.getJSONObject(0).getJSONArray("rows").getJSONArray(0).getString(0).equals("Ab12"),"Android XLSX model read");check(parsed.getJSONObject(0).getJSONArray("rows").getJSONArray(0).getString(1).equals("12.5"),"Android XLSX price read");
  eval("window.priceResult=null;window.onPricesLoaded=r=>window.priceResult=r");Field pr=MainActivity.class.getDeclaredField("priceRequest");pr.setAccessible(true);pr.set(activity,"price-token");Intent workbookIntent=new Intent().setData(Uri.fromFile(workbook));runOnMainSync(()->activity.onActivityResult(6,Activity.RESULT_OK,workbookIntent));waitFor("window.priceResult!==null");check("true".equals(eval("window.priceResult.request==='price-token'&&window.priceResult.sheets[0].rows[0][1]==='12.5'")),"XLSX picker callback");
  eval("window.priceResult=null");runOnMainSync(()->activity.onActivityResult(6,Activity.RESULT_CANCELED,null));waitFor("window.priceResult!==null");check("true".equals(eval("window.priceResult.cancelled")),"XLSX picker cancellation");
  Files.write(workbook.toPath(),new byte[]{1,2,3});eval("window.priceResult=null");runOnMainSync(()->activity.onActivityResult(6,Activity.RESULT_OK,workbookIntent));waitFor("window.priceResult!==null");check("true".equals(eval("!!window.priceResult.error")),"XLSX corrupt file error");
  // Exercise full-resolution camera output with a null result Intent.
  eval("window.importResult=null;window.onProductImagesImported=r=>window.importResult=r");
  File cameraDir=new File(activity.getCacheDir(),"camera");cameraDir.mkdirs();File capture=new File(cameraDir,"capture_1234-abcd.jpg");Uri output=Uri.parse("content://cn.zx.photomarker.camera/"+capture.getName());
  try(OutputStream out=activity.getContentResolver().openOutputStream(output)){out.write(jpeg());}
  Field cf=MainActivity.class.getDeclaredField("cameraFile"),cr=MainActivity.class.getDeclaredField("cameraRequest");cf.setAccessible(true);cr.setAccessible(true);cf.set(activity,capture);cr.set(activity,"camera-success");runOnMainSync(()->activity.onActivityResult(5,Activity.RESULT_OK,null));waitFor("window.importResult!==null");
  check("1".equals(eval("window.importResult.files.length")),"camera null intent imports full output");check(!capture.exists(),"capture temporary file removed");
  eval("window.importResult=null");Files.write(capture.toPath(),jpeg());cf.set(activity,capture);runOnMainSync(()->activity.onActivityResult(5,Activity.RESULT_CANCELED,null));waitFor("window.importResult!==null");check("0".equals(eval("window.importResult.files.length"))&&!capture.exists(),"cancel camera does not add photo");
  eval("window.importResult=null");cf.set(activity,capture);runOnMainSync(()->activity.onActivityResult(5,Activity.RESULT_OK,null));waitFor("window.importResult!==null");check("0".equals(eval("window.importResult.files.length"))&&"true".equals(eval("!!window.importResult.error")),"missing camera output fails safely");
  File source1=new File(data,"source1.jpg"),source2=new File(data,"source2.jpg");Files.write(source1.toPath(),jpeg());Files.write(source2.toPath(),jpeg());
  eval("window.importResult=null;window.onProductImagesImported=r=>window.importResult=r");
  Field request=MainActivity.class.getDeclaredField("imageRequest");request.setAccessible(true);request.set(activity,"test-import");
  Intent picked=new Intent();ClipData clips=ClipData.newRawUri("one",Uri.fromFile(source1));clips.addItem(new ClipData.Item(Uri.fromFile(source2)));picked.setClipData(clips);
  runOnMainSync(()->activity.onActivityResult(4,Activity.RESULT_OK,picked));waitFor("window.importResult!==null");
  JSONObject imported=new JSONObject(new JSONArray("["+eval("JSON.stringify(window.importResult)")+"]").getString(0));JSONArray images=imported.getJSONArray("files");
  check(images.length()==2,"multi import");check(imported.getString("request").equals("test-import"),"request isolation");
  source1.delete();source2.delete();for(int i=0;i<images.length();i++)check(new File(data,"images/"+images.getString(i)).isFile(),"independent image copy");
  Files.write(new File(data,"images/img_shelf.jpg").toPath(),jpeg());Files.write(new File(data,"images/img_unused.jpg").toPath(),jpeg());
  JSONObject state=new JSONObject("{\"version\":1,\"photos\":[{\"id\":\"p\",\"name\":\"shelf\",\"file\":\"img_shelf.jpg\",\"marks\":[{\"id\":\"m\",\"product\":\"a\",\"x\":0.5,\"y\":0.5,\"w\":0.1,\"h\":0.1,\"angle\":0,\"shape\":\"dot\"}]}],\"products\":{\"a\":{\"model\":\"A\",\"price\":\"1\",\"attrs\":{}}},\"settings\":{\"font\":14,\"fields\":[\"model\"]}}");state.getJSONObject("products").getJSONObject("a").put("images",images);state.getJSONArray("photos").getJSONObject(0).put("annotations",new JSONArray("[{\"id\":\"ink\",\"type\":\"stroke\",\"color\":\"#ff0000\",\"width\":0.01,\"points\":[[0.1,0.1],[0.2,0.2]]},{\"id\":\"text\",\"type\":\"text\",\"color\":\"#00ff00\",\"size\":0.02,\"x\":0.1,\"y\":0.1,\"text\":\"shelf note\"}]"));write(state.toString());
  state.getJSONObject("settings").put("confirmDeletion",false);write(state.toString());
  File backup=new File(activity.getCacheDir(),"attachments.zip");export(backup);Set<String> names=entries(backup);check(names.size()==4&&names.contains("images/"+images.getString(0))&&names.contains("images/"+images.getString(1)),"backup contains shelf plus all attachments only");
  JSONObject changed=new JSONObject(state.toString());changed.getJSONObject("products").getJSONObject("a").put("price","99");write(changed.toString());restore(backup);
  waitFor("state.products.a && state.products.a.price==='1'");check(new JSONObject(read()).getJSONObject("products").getJSONObject("a").getJSONArray("images").length()==2,"restored image associations");
  check("2".equals(eval("state.photos[0].annotations.length")),"annotations restored from full ZIP");check("true".equals(eval("state.photos[0].annotations[1].text==='shelf note'&&state.photos[0].annotations[0].points.length===2")),"stroke and text values restored");
  check("false".equals(eval("state.settings.confirmDeletion")),"delete confirmation off restored from ZIP");
  Field current=MainActivity.class.getDeclaredField("data");current.setAccessible(true);File restoredData=(File)current.get(activity);for(int i=0;i<images.length();i++)check(new File(restoredData,"images/"+images.getString(i)).isFile(),"restored image bytes");
  check(new JSONObject(new String(Files.readAllBytes(new File(data,"state.json").toPath()),"UTF-8")).getJSONObject("products").getJSONObject("a").getString("price").equals("99"),"import preserves original collection");
  check(!data.equals(restoredData),"imported collection uses independent directory");
  JSONObject catalog=(JSONObject)call("readCatalog",new Class<?>[]{});
  String importedId=catalog.getString("active");
  Class<?>[] changeTypes={String.class,String.class,String.class,String.class};
  String blank=eval("JSON.stringify(blankCollection('Empty'))");
  blank=new JSONArray("["+blank+"]").getString(0);
  call("changeCollection",changeTypes,"copy","Copy",blank,"en");
  JSONObject copyState=new JSONObject(read());
  File copyDir=(File)current.get(activity);
  check(!copyDir.equals(restoredData)&&new File(copyDir,"images/img_shelf.jpg").isFile(),"copy owns photo file");
  check(new File(copyDir,"images/"+images.getString(0)).isFile(),"copy owns attachment");
  copyState.getJSONObject("products").getJSONObject("a").put("price","21");write(copyState.toString());
  String copyId=((JSONObject)call("readCatalog",new Class<?>[]{})).getString("active");
  call("changeCollection",changeTypes,"open",importedId,blank,"en");
  check(new JSONObject(read()).getJSONObject("products").getJSONObject("a").getString("price").equals("1"),"copy edits isolated");
  call("changeCollection",changeTypes,"open",copyId,blank,"en");
  call("changeCollection",changeTypes,"delete",copyId,blank,"en");
  check(!copyDir.exists()&&new File(restoredData,"images/img_shelf.jpg").isFile(),"deleting copy preserves source files");
  call("changeCollection",changeTypes,"new","Empty",blank,"en");
  check(new JSONObject(read()).getJSONArray("photos").length()==0&&new JSONObject(read()).getJSONObject("layout").getJSONArray("shelves").length()==0,"blank collection");
  call("changeCollection",changeTypes,"open",importedId,blank,"en");
  // Missing attachment and damaged attachment must be rejected without replacing current state.
  for(boolean damaged:new boolean[]{false,true}){File bad=new File(activity.getCacheDir(),"bad-"+damaged+".zip");try(ZipOutputStream out=new ZipOutputStream(new FileOutputStream(bad))){out.putNextEntry(new ZipEntry("state.json"));out.write(state.toString().getBytes("UTF-8"));out.closeEntry();out.putNextEntry(new ZipEntry("images/img_shelf.jpg"));out.write(jpeg());out.closeEntry();for(int i=0;i<images.length();i++){if(i==0&&!damaged)continue;out.putNextEntry(new ZipEntry("images/"+images.getString(i)));out.write(i==0?new byte[]{1,2,3}:jpeg());out.closeEntry();}}
   String before=read();boolean failed=false;try{restore(bad);}catch(Exception e){failed=true;}check(failed&&read().equals(before),"bad backup rejected without data loss");}
  JSONObject old=new JSONObject(state.toString());old.getJSONObject("settings").remove("confirmDeletion");old.getJSONObject("products").getJSONObject("a").remove("images");write(old.toString());File legacy=new File(activity.getCacheDir(),"legacy.zip");export(legacy);check(entries(legacy).size()==2,"legacy backup export");restore(legacy);waitFor("state.products.a && !state.products.a.images");check(!new JSONObject(read()).getJSONObject("products").getJSONObject("a").has("images"),"legacy restore");
  check("true".equals(eval("state.settings.confirmDeletion")),"old backup defaults deletion confirmation on");
  eval("window.importResult=null;window.onProductImagesImported=r=>window.importResult=r");runOnMainSync(()->activity.onActivityResult(4,Activity.RESULT_CANCELED,null));waitFor("window.importResult!==null");check("0".equals(eval("window.importResult.files.length")),"cancel picker completes request");
  // Real Android touch sequence: marker is underneath the dialog's Add Attribute button.
  waitFor("!!bitmap");
  eval("p().annotations=[];editing=true;adding=false;setToolsHidden(false);editMark(p().marks[0]);");
  hideKeyboard();
  JSONObject point=new JSONObject(new JSONArray("["+eval("JSON.stringify((()=>{const r=$('addAttr').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,width:innerWidth};})())")+"]").getString(0));
  double x=point.getDouble("x"),y=point.getDouble("y");
  eval("$('dialog').close();setToolsHidden(true);p().marks[0].x=("+x+"-tx)/bitmap.width/scale;p().marks[0].y=("+y+"-ty)/bitmap.height/scale;selected=null;draw();window.releaseWasOpen=null;document.addEventListener('pointerup',()=>window.releaseWasOpen=$('dialog').open)");
  Field wf=MainActivity.class.getDeclaredField("web");wf.setAccessible(true);WebView wv=(WebView)wf.get(activity);int[] loc=new int[2],width={0};runOnMainSync(()->{wv.getLocationOnScreen(loc);width[0]=wv.getWidth();});float ratio=(float)(width[0]/point.getDouble("width"));
  for(int n=0;n<3;n++){
   tap(loc[0]+(float)x*ratio,loc[1]+(float)y*ratio);try{waitFor("$('dialog').open");}catch(Exception e){throw new Exception(e.getMessage()+" target="+eval("document.elementFromPoint("+x+","+y+").outerHTML")+" pointer="+eval("JSON.stringify({release:window.releaseWasOpen,pending:pendingTap,gesture:gesture})"));}
   check("false".equals(eval("window.releaseWasOpen")),"dialog must not open during touch release");
   check("0".equals(eval("$('attrs').children.length")),"opening touch must not activate form button");
   hideKeyboard();JSONObject button=new JSONObject(new JSONArray("["+eval("JSON.stringify((()=>{const r=$('addAttr').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})())")+"]").getString(0));
   tap(loc[0]+(float)button.getDouble("x")*ratio,loc[1]+(float)button.getDouble("y")*ratio);waitFor("$('attrs').children.length===1");check(true,"new dialog touch works");eval("$('dialog').close()");
  }
  eval("editMark(p().marks[0]);$('model').value='unsaved draft';$('deleteMark').click()");waitFor("$('deleteConfirm').open");runOnMainSync(()->activity.onBackPressed());waitFor("!$('deleteConfirm').open");check("true".equals(eval("$('dialog').open&&$('model').value==='unsaved draft'")),"Android back cancels deletion and preserves draft");check("1".equals(eval("p().marks.length")),"Android back does not delete mark");
  result.putString("stream","OK: "+checks+" Android attachment import/backup/restore checks\n");finish(Activity.RESULT_OK,result);
 }catch(Throwable e){result.putString("stream","FAIL: "+e.toString()+"\n"+android.util.Log.getStackTraceString(e));finish(Activity.RESULT_CANCELED,result);}}
}
