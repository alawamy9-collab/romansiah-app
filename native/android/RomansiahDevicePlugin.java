package com.romansiah.app;
import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.provider.Settings;
import android.telephony.SmsManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name="RomansiahDevice", permissions={@Permission(alias="sms",strings={Manifest.permission.SEND_SMS})})
public class RomansiahDevicePlugin extends Plugin {
 @PluginMethod public void identify(PluginCall call){
  String id=Settings.Secure.getString(getContext().getContentResolver(),Settings.Secure.ANDROID_ID);
  if(id==null||id.length()<16){call.reject("تعذر التعرف على الهاتف");return;}
  JSObject result=new JSObject();result.put("id",id);call.resolve(result);
 }
 @PluginMethod public void sendSms(PluginCall call){
  if(getPermissionState("sms")!=PermissionState.GRANTED){requestPermissionForAlias("sms",call,"smsPermission");return;}
  submit(call);
 }
 @PermissionCallback private void smsPermission(PluginCall call){if(getPermissionState("sms")==PermissionState.GRANTED)submit(call);else call.reject("لم يمنح الهاتف صلاحية إرسال SMS");}
 private void submit(PluginCall call){
  String phone=call.getString("phone"),body=call.getString("body");
  if(phone==null||!phone.matches("\\+?\\d{7,15}")||body==null||body.trim().isEmpty()||body.length()>10000){call.reject("بيانات SMS غير صالحة");return;}
  Context context=getContext();String action=context.getPackageName()+".SMS_SENT."+UUID.randomUUID();
  AtomicBoolean done=new AtomicBoolean(false);AtomicInteger remaining=new AtomicInteger();
  BroadcastReceiver receiver=new BroadcastReceiver(){@Override public void onReceive(Context c,Intent intent){
   if(!action.equals(intent.getAction())||done.get())return;
   if(getResultCode()!=android.app.Activity.RESULT_OK){if(done.compareAndSet(false,true)){c.unregisterReceiver(this);call.reject("رفضت شبكة الهاتف إرسال الرسالة");}return;}
   if(remaining.decrementAndGet()==0&&done.compareAndSet(false,true)){c.unregisterReceiver(this);JSObject result=new JSObject();result.put("submitted",true);call.resolve(result);}
  }};
  try{
   SmsManager manager=Build.VERSION.SDK_INT>=31?context.getSystemService(SmsManager.class):SmsManager.getDefault();
   ArrayList<String> parts=manager.divideMessage(body);remaining.set(parts.size());
   if(Build.VERSION.SDK_INT>=33)context.registerReceiver(receiver,new IntentFilter(action),Context.RECEIVER_NOT_EXPORTED);else context.registerReceiver(receiver,new IntentFilter(action));
   ArrayList<PendingIntent> sent=new ArrayList<>();
   for(int i=0;i<parts.size();i++){Intent intent=new Intent(action).setPackage(context.getPackageName());sent.add(PendingIntent.getBroadcast(context,i,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));}
   manager.sendMultipartTextMessage(phone,null,parts,sent,null);
   new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(()->{if(done.compareAndSet(false,true)){try{context.unregisterReceiver(receiver);}catch(Exception ignored){}call.reject("تعذر تأكيد إرسال SMS؛ تحقق قبل إعادة المحاولة");}},60000);
  }catch(Exception e){if(done.compareAndSet(false,true)){try{context.unregisterReceiver(receiver);}catch(Exception ignored){}call.reject("تعذر إرسال SMS",e);}}
 }
 @PluginMethod public void setBadge(PluginCall call){
  int count=Math.max(0,call.getInt("count",0));NotificationManager manager=getContext().getSystemService(NotificationManager.class);int id=42801;
  if(count==0){manager.cancel(id);call.resolve();return;}
  try{
   if(Build.VERSION.SDK_INT>=26){NotificationChannel channel=new NotificationChannel("romansiah_team_badge_v1","عداد رسائل تواصل الفريق",NotificationManager.IMPORTANCE_LOW);channel.setShowBadge(true);channel.setSound(null,null);manager.createNotificationChannel(channel);}
   if(Build.VERSION.SDK_INT>=33&&getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED){call.resolve();return;}
   Intent launch=getContext().getPackageManager().getLaunchIntentForPackage(getContext().getPackageName());
   PendingIntent content=launch==null?null:PendingIntent.getActivity(getContext(),0,launch,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
   Notification.Builder builder=Build.VERSION.SDK_INT>=26?new Notification.Builder(getContext(),"romansiah_team_badge_v1"):new Notification.Builder(getContext());
   builder.setSmallIcon(getContext().getApplicationInfo().icon).setContentTitle("تواصل الفريق").setContentText(count+" رسالة غير مقروءة").setNumber(count).setOnlyAlertOnce(true).setShowWhen(false).setContentIntent(content);
   manager.notify(id,builder.build());call.resolve();
  }catch(Exception e){call.reject("تعذر تحديث عداد الإشعارات",e);}
 }
}
