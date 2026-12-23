# R-1166: the iPhone half of the Apple Watch link, the Expo module "ForgeAppleWatch". Found by Expo autolinking through
# ../expo-module.config.json, as ForgeBilling is. It sleeps in every build whose Info.plist has no MettleUpWatchLink.
# The pod is not named ForgeRest on purpose: gymAlertRing.ts looks for a native part with that name, and an iPhone must
# go on finding none.
Pod::Spec.new do |s|
  s.name           = 'ForgeRestWatch'
  s.version        = '1.0.0'
  s.summary        = 'The link between MettleUp on the iPhone and on the Apple Watch'
  s.description    = 'Hands the open workout to the Apple Watch and the sets logged there to the app (WatchConnectivity).'
  s.author         = 'MettleUp'
  s.homepage       = 'https://github.com/aucksy/ForgeAI'
  s.license        = { :type => 'Proprietary', :text => 'MettleUp' }
  s.platforms      = { :ios => '18.0' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'WatchConnectivity'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  # Not '**': Link/Package.swift and Link/Tests belong to the package's own tests, not to the app.
  s.source_files = '*.swift', 'Link/Sources/**/*.swift'
end
