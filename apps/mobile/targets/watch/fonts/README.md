# Fonts of the Apple Watch app

Manrope in 4 weights: copies of `apps/mobile/android/wear/src/main/res/font/manrope_*.ttf`. Change them there first,
then copy them here, so both watches look the same.

Source: The Manrope Project, https://github.com/googlefonts/manrope, SIL Open Font License 1.1 (both stand inside each
file).

Trap: all 4 files carry the same inner name ("Manrope-ExtraLight"). So `Font.custom` and `UIAppFonts` cannot tell them
apart. `Screens/Look.swift` loads each file by its path. When one is missing, the picture job reports every text as cut.
