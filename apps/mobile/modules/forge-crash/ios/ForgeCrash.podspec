# R-1139: the iPhone half of the local Expo module "ForgeCrash" (MetricKit). Found by Expo autolinking through
# ../expo-module.config.json; the ios/ folder of the app is made fresh by `expo prebuild` on every build.
Pod::Spec.new do |s|
  s.name           = 'ForgeCrash'
  s.version        = '1.0.0'
  s.summary        = 'The crashes that MettleUp screen code cannot see (MetricKit)'
  s.description    = 'Keeps the crash reports that Apple gives the app (MetricKit), a few named fields only.'
  s.author         = 'MettleUp'
  s.homepage       = 'https://github.com/aucksy/ForgeAI'
  s.license        = { :type => 'Proprietary', :text => 'MettleUp' }
  s.platforms      = { :ios => '16.0' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MetricKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = '**/*.{h,m,swift}'
end
