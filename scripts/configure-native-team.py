from pathlib import Path
import shutil
root=Path('android/app/src/main')
java=root/'java/com/romansiah/app'
shutil.copyfile('native/android/RomansiahDevicePlugin.java',java/'RomansiahDevicePlugin.java')
p=java/'MainActivity.java'
s=p.read_text()
if 'RomansiahDevicePlugin.class' not in s:
 if 'registerPlugin(RongtaPrinterPlugin.class);' not in s: raise SystemExit('Existing printer plugin registration not found')
 s=s.replace('registerPlugin(RongtaPrinterPlugin.class);','registerPlugin(RongtaPrinterPlugin.class);\n        registerPlugin(RomansiahDevicePlugin.class);')
 p.write_text(s)
p=root/'AndroidManifest.xml';s=p.read_text()
if 'android.permission.SEND_SMS' not in s:
 s=s.replace('<application','<uses-permission android:name="android.permission.SEND_SMS" />\n    <uses-feature android:name="android.hardware.telephony" android:required="false" />\n    <application',1);p.write_text(s)
raw=root/'res/raw';raw.mkdir(parents=True,exist_ok=True)
shutil.copyfile('public/romansiah_team_notification.mp3',raw/'romansiah_team_notification.mp3')
