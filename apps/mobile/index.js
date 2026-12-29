// The app's entry (package.json "main").
// #34 alerts: errors nothing caught are reported, with no personal data (src/lib/crashReport.ts). First of all, so an
// error in any file below is caught too. R-1139: then the reports that wait on the phone, and the crashes of the phone
// part (src/lib/crashStart.ts). These two load no theme file.
import './src/lib/crashReport';
import './src/lib/crashStart';
// Gym branding: the gym's colours go into the theme tokens BEFORE any screen file loads, so even colours a file
// copies when it first loads are the gym's (src/theme/bootTheme.ts). Then expo-router starts the app as before.
import './src/theme/bootTheme';
// The background job that pops up the gym's new notices: TaskManager needs it defined here, at the
// top level of the entry, so it exists when Android wakes the app with no screen.
import './src/shop/noticeTask';
// R-764: the background job that sends waiting help ratings and checks for help replies (Android).
import './src/lib/catchUpTask';
import 'expo-router/entry';
