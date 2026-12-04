# R-899: the iPhone half of the local Expo module "ForgeBilling" (StoreKit 2). Found by Expo autolinking through
# ../expo-module.config.json; the ios/ folder of the app is made fresh by `expo prebuild` on every build.
Pod::Spec.new do |s|
  s.name           = 'ForgeBilling'
  s.version        = '1.0.0'
  s.summary        = 'MettleUp Plus bought with Apple in-app purchase (StoreKit 2)'
  s.description    = 'MettleUp Plus bought with Apple in-app purchase (StoreKit 2), verified transactions only.'
  s.author         = 'MettleUp'
  s.homepage       = 'https://github.com/aucksy/ForgeAI'
  s.license        = { :type => 'Proprietary', :text => 'MettleUp' }
  s.platforms      = { :ios => '16.0' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'StoreKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = '**/*.{h,m,swift}'
end
