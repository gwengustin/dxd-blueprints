#!/bin/bash
# Builds the debug app and installs it on the phone connected over USB (USB debugging on), without
# opening Android Studio. Uses Android Studio's Java and the default SDK folder unless JAVA_HOME /
# ANDROID_HOME are already set. Usage, from the project root: npm run android:install
set -e
LOCAL="${LOCALAPPDATA:-$HOME/AppData/Local}"
export JAVA_HOME="${JAVA_HOME:-C:/Program Files/Android/Android Studio/jbr}"
export ANDROID_HOME="${ANDROID_HOME:-$LOCAL/Android/Sdk}"
ADB="$ANDROID_HOME/platform-tools/adb"

npm run android:sync
(cd android && ./gradlew assembleDebug --console=plain -q)
"$ADB" devices | grep -q "device$" || {
  echo "No phone found: plug it in over USB, turn on USB debugging and accept the prompt on the phone."
  exit 1
}
"$ADB" install -r android/app/build/outputs/apk/debug/app-debug.apk
"$ADB" shell monkey -p app.virtualrefuge.prototype -c android.intent.category.LAUNCHER 1 >/dev/null
echo "Virtual refuge installed and started on the phone."
