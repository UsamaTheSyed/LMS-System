$ErrorActionPreference="Stop"
$PSNativeCommandUseErrorActionPreference=$true
Set-Location $PSScriptRoot
$sdk=if($env:ANDROID_HOME){$env:ANDROID_HOME}else{"$env:LOCALAPPDATA/Android/Sdk"}
$tool="$sdk/build-tools/35.0.0"
$jar="$sdk/platforms/android-35/android.jar"
New-Item -ItemType Directory -Force out,out/classes | Out-Null
& "$tool/aapt.exe" package -f -M AndroidManifest.xml -I $jar -S res -F out/base.apk
javac -encoding UTF-8 --release 8 -classpath $jar -d out/classes MainActivity.java
$classes=Get-ChildItem -Recurse out/classes -Filter *.class | Select-Object -ExpandProperty FullName
& "$tool/d8.bat" --lib $jar --min-api 26 --output out $classes
Push-Location out
try {
& "$tool/aapt.exe" add base.apk classes.dex
& "$tool/zipalign.exe" -f 4 base.apk aligned.apk
if(!(Test-Path pilot.jks)){
$env:PILOT_PASS=[Guid]::NewGuid().ToString('N')
Set-Content -Path pilot.key -Value $env:PILOT_PASS
keytool -genkeypair -keystore pilot.jks -storepass:env PILOT_PASS -keypass:env PILOT_PASS -alias pilot -keyalg RSA -keysize 3072 -validity 3650 -dname "CN=EduCore Test"
}
$env:PILOT_PASS=(Get-Content pilot.key -Raw).Trim()
& "$tool/apksigner.bat" sign --ks pilot.jks --ks-pass env:PILOT_PASS --out EduCore.apk aligned.apk
& "$tool/apksigner.bat" verify --verbose EduCore.apk
}finally{Remove-Item Env:PILOT_PASS -ErrorAction SilentlyContinue;Pop-Location}
