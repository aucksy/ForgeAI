# R-716: iPhone permission facts (what the code really does)

Read on origin/main 38f023b59, 30 Nov 2026. Plugin facts from the published package sources at the locked
versions (unpkg), not from memory. Card: docs/changes/R-716.json. Final texts approved by the coordinator on
30 Nov 2026 (microphone text changed from "Send feedback" to "Help and feedback", the screen's real name).

## The final texts (apps/mobile/app.json)

| Line (Info.plist key) | Written by | Final text |
|---|---|---|
| Camera (NSCameraUsageDescription) | expo-image-picker `cameraPermission` | MettleUp uses your camera when you scan your gym's QR poster to join or check in. You can also use the camera to take a photo or video in the app, such as a progress photo, a profile photo, or a video of your own exercise. |
| Photos (NSPhotoLibraryUsageDescription) | expo-image-picker `photosPermission` | MettleUp opens your photos only when you choose a photo or video to add to the app, such as a progress photo, your profile photo, or a video of your own exercise. |
| Microphone (NSMicrophoneUsageDescription) | expo-image-picker, expo-speech-recognition and expo-audio `microphonePermission`, the same text in all three | MettleUp uses your microphone only while you record a voice message after you tap "Speak" in "Help and feedback", or the sound of a video of your own exercise. |
| Speech recognition (NSSpeechRecognitionUsageDescription) | expo-speech-recognition `speechRecognitionPermission` | MettleUp uses speech recognition to turn your voice into text only when you tap a microphone button in a text box. |
| Add to photos (NSPhotoLibraryAddUsageDescription) | app.json `ios.infoPlist` (no plugin writes it) | MettleUp adds a picture or video to your photos only when you choose "Save Image" or "Save Video" in the share menu. |
| Face ID (NSFaceIDUsageDescription) | expo-secure-store `faceIDPermission: false` | Removed. The app never asks for Face ID. |

Why every microphone writer gets the same text: @expo/config-plugins 56.0.16 `applyPermissions` sets a given text,
keeps what is there when none is given, or writes "Allow $(PRODUCT_NAME) to access your microphone" when nothing
is there. expo-image-picker writes the microphone line too (for video with sound). With one text in all three,
plugin order cannot change what reaches the iPhone.

## Facts per line, with the code places

Camera
- Gym QR poster: apps/mobile/src/shop/PosterScanner.tsx (expo-camera CameraView, useCameraPermissions), used by
  the poster scan screen and the gym code step at first open. Join and check-in both start here.
- Photo or video: tracker/services/progressPhotos.ts, profilePhoto.ts, workoutPhotos.ts (photos),
  exerciseMedia.ts (photo or video of the member's own exercise), each through ImagePicker.launchCameraAsync after
  requestCameraPermissionsAsync.
- expo-camera 56.0.8 is installed but not in the plugin list. Its camera line, if it writes one, is the same key
  and the given text wins.

Photos
- The same four services through ImagePicker.launchImageLibraryAsync, only when the member picks "choose".
- app/(tabs)/coach.tsx also opens the library, inside the AI coach, which is switched off (FEATURES.coach).

Microphone
- Voice message: components/feedback/FeedbackComposer.tsx records with expo-audio (useAudioRecorder,
  requestRecordingPermissionsAsync) after the member taps "Speak" (feedbackVoice.ts). The composer opens from the
  "Help and feedback" page (settings/feedback.tsx) and the feedback sheet titled "Help and feedback".
- Exercise video: exerciseMedia.ts records video with sound through the camera.
- Voice typing: lib/voice.ts (expo-speech-recognition) also uses the microphone. Its only caller is the AI coach's
  box, components/chat/InputBar.tsx, and the coach is off, so the text leaves it out. A code comment beside the
  coach's voice button says: "If the AI coach comes back, update the iPhone microphone text in app.json to include
  voice typing." The card's escapes say the same.

Speech recognition
- lib/voice.ts useVoiceInput, used only by the microphone button in the coach's text box (off today). The text
  says "a microphone button in a text box", which stays true if the coach comes back.

Add to photos
- tracker/services/photoSave.ts ("Save to phone gallery") and tracker/components/ShareSheet.tsx (share picture)
  send a picture or video through the share menu (expo-sharing; expo-media-library is not installed). iOS closes
  an app at once when "Save Image" or "Save Video" is tapped there and this line is missing. Coordinator yes,
  30 Nov 2026. Proof: Save to phone gallery tapped on the iPhone simulator.

Face ID
- No requireAuthentication anywhere in src; expo-secure-store 56.0.4 adds a default Face ID line unless told not
  to. Removed with `faceIDPermission: false`.

## Not a permission line, but in the same family

- expo-audio 56.0.13 adds the background mode "audio" by default (enableBackgroundPlayback). The app never plays
  in the background, so a config plugin removes it on iPhone only (Apple rule 2.5.4); Android is unchanged.
- Notifications (expo-notifications) ask through the system prompt, which has no purpose line.

## Checked in the built app

scripts/ci/apple_basics.py (iPhone cloud run) reads the built Info.plist and fails when a line differs from this
table, when a default "Allow $(PRODUCT_NAME)" line is left, or when the Face ID line is present.
