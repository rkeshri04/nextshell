Pod::Spec.new do |s|
  s.name = 'NextshellSpeech'
  s.version = '0.4.0'
  s.summary = 'SpeechAnalyzer for @nextshell/speech'
  s.author = 'nextshell'
  s.homepage = 'https://github.com/rkeshri04/nextshell'
  s.license = 'MIT'
  s.platforms = { :ios => '16.4' }
  s.source = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
