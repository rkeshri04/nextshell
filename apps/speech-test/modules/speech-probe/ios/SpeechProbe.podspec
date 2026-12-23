Pod::Spec.new do |s|
  s.name = 'SpeechProbe'
  s.version = '0.1.0'
  s.summary = 'SpeechAnalyzer and a log, for the speech test app'
  s.author = 'nextshell'
  s.homepage = 'https://example.invalid'
  s.license = 'MIT'
  s.platforms = { :ios => '16.4' }
  s.source = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
