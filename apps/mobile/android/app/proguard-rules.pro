# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# react-native-reanimated
-keep class com.swmansion.reanimated.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

# Add any project specific keep options here:

# 0.78.0 (qa-journeys run 43630726782, J3): a gym push that reaches the phone while the app is not running
# (or is still starting) crashed the app. The notification library loads its background loader by the class
# name written in expo-modules-core's manifest (Class.forName); R8 renamed the class, so the loader was null
# and TaskService.executeTask threw a NullPointerException. Keep the loader's name and members.
-keep class expo.modules.adapters.react.apploader.** { *; }
-keepnames class * implements expo.modules.apploader.HeadlessAppLoader

# R-1139: readable places in a crash of the phone part. The release build gives library classes new names in every
# build; without these lines each release would open new crash alerts. The true line number comes from mapping.txt,
# which release-apk.yml keeps beside each release. The last three keep method names but still let the build shorten
# the code: if the app grows by 1 MB or more, remove those three first (design D10).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
-keepnames class com.forgeai.** { *; }
-keepnames class * extends java.lang.Throwable
-keepnames class com.facebook.react.**
-keepnames class expo.modules.**
-keepnames class com.swmansion.**
-keepclassmembers,allowshrinking,allowoptimization class com.facebook.react.** { <methods>; }
-keepclassmembers,allowshrinking,allowoptimization class expo.modules.** { <methods>; }
-keepclassmembers,allowshrinking,allowoptimization class com.swmansion.** { <methods>; }
