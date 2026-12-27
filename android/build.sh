#!/bin/bash
# Constrói o APK do Circuitos Lab sem Gradle (só build-tools + android.jar).
set -e
SDK=/home/claude/android-sdk; BT=$SDK/bt35/android-15; JAR=$SDK/android-34/android.jar
cd "$(dirname "$0")"; rm -rf build; mkdir -p build/classes build/res build/apk assets
rm -rf assets/www && cp -r /home/claude/circuitos-lab/public assets/www && rm -rf assets/www/sw.js assets/www/app
VER=${1:-1.0}; CODE=${2:-1}
sed -i "s/android:versionCode=\"[0-9]*\" android:versionName=\"[^\"]*\"/android:versionCode=\"$CODE\" android:versionName=\"$VER\"/" AndroidManifest.xml
$BT/aapt2 compile --dir res -o build/res/res.zip
$BT/aapt2 link -I $JAR --manifest AndroidManifest.xml -o build/apk/base.apk build/res/res.zip -A assets --java build/gen --min-sdk-version 24 --target-sdk-version 34 --version-code $CODE --version-name $VER
javac --release 8 -nowarn -encoding UTF-8 -classpath $JAR -d build/classes $(find src build/gen -name '*.java') 2>&1 | grep -v "warning" || true
$BT/d8 --release --min-api 24 --lib $JAR --output build/apk $(find build/classes -name '*.class')
cd build/apk && zip -q -u base.apk classes.dex && cd ../..
$BT/zipalign -f -p 4 build/apk/base.apk build/apk/aligned.apk
KS=/home/claude/android-keystore/circuitos-lab.jks
if [ ! -f $KS ]; then mkdir -p $(dirname $KS); keytool -genkeypair -keystore $KS -alias circuitoslab -keyalg RSA -keysize 2048 -validity 10000 -storepass "$(cat $(dirname $KS)/pass)" -keypass "$(cat $(dirname $KS)/pass)" -dname "CN=Circuitos Lab, O=Circuitos Lab, C=PT"; fi
$BT/apksigner sign --ks $KS --ks-key-alias circuitoslab --ks-pass "pass:$(cat $(dirname $KS)/pass)" --key-pass "pass:$(cat $(dirname $KS)/pass)" --out "build/Circuitos-Lab-$VER.apk" build/apk/aligned.apk
$BT/apksigner verify --print-certs "build/Circuitos-Lab-$VER.apk" | head -3
ls -la build/*.apk
