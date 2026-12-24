#!/bin/bash
# Compile et signe Mes IA sans Gradle.
# Variables attendues : JAVA_HOME, ANDROID_BUILD_TOOLS, ANDROID_JAR,
# KEYSTORE, KEYSTORE_PASSWORD, KEY_PASSWORD (voir README).
set -e
cd "$(dirname "$0")"
APP="$PWD"
BUILD="$APP/build"
BT="${ANDROID_BUILD_TOOLS:?Définis ANDROID_BUILD_TOOLS (dossier build-tools du SDK Android)}"
AJAR="${ANDROID_JAR:?Définis ANDROID_JAR (platforms/android-34/android.jar)}"
KEYSTORE="${KEYSTORE:?Définis KEYSTORE (chemin de ton keystore, jamais publié)}"
: "${KEYSTORE_PASSWORD:?Définis KEYSTORE_PASSWORD}"
: "${KEY_PASSWORD:?Définis KEY_PASSWORD}"
if [ -n "$JAVA_HOME" ]; then export PATH="$JAVA_HOME/bin:$PATH"; fi
VERSION_CODE=$(grep -o 'android:versionCode="[0-9]*"' "$APP/AndroidManifest.xml" | grep -o '[0-9]*')
VERSION_NAME=$(grep -o 'android:versionName="[^"]*"' "$APP/AndroidManifest.xml" | cut -d'"' -f2)
rm -rf "$BUILD" && mkdir -p "$BUILD/classes" "$BUILD/dex" "$BUILD/compiled"
"$BT/aapt2" compile --dir "$APP/res" -o "$BUILD/compiled/res.zip"
"$BT/aapt2" link -o "$BUILD/mes-ia-unsigned.apk" -I "$AJAR" --manifest "$APP/AndroidManifest.xml" -A "$APP/assets" "$BUILD/compiled/res.zip" --min-sdk-version 26 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME"
javac -encoding UTF-8 -source 17 -target 17 -cp "$AJAR" -d "$BUILD/classes" "$APP/src/io/github/momologangame/mesia/MainActivity.java"
"$BT/d8" --lib "$AJAR" --output "$BUILD/dex" $(find "$BUILD/classes" -name '*.class')
cd "$BUILD/dex" && zip -q "$BUILD/mes-ia-unsigned.apk" classes.dex
"$BT/zipalign" -f -p 4 "$BUILD/mes-ia-unsigned.apk" "$BUILD/mes-ia-aligned.apk"
OUT="$APP/Mes-IA-v$VERSION_NAME.apk"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "pass:$KEYSTORE_PASSWORD" --key-pass "pass:$KEY_PASSWORD" --out "$OUT" "$BUILD/mes-ia-aligned.apk"
"$BT/apksigner" verify "$OUT" && echo SIGNATURE_OK
ls -lh "$OUT"
