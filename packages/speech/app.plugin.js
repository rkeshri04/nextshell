import configPlugins from "expo/config-plugins";

/**
 * Lets the app record in the background, and says why it needs the microphone and speech recognition.
 * iOS shows these reasons to the user, so there are no defaults.
 */
export default function withSpeech(
  config,
  { microphonePermission, speechRecognitionPermission } = {},
) {
  if (!microphonePermission || !speechRecognitionPermission) {
    throw new Error(
      "@nextshell/speech needs microphonePermission and speechRecognitionPermission in the app config",
    );
  }
  return configPlugins.withInfoPlist(config, (config) => {
    const plist = config.modResults;
    plist.NSMicrophoneUsageDescription = microphonePermission;
    plist.NSSpeechRecognitionUsageDescription = speechRecognitionPermission;
    plist.UIBackgroundModes = [...new Set([...(plist.UIBackgroundModes ?? []), "audio"])];
    return config;
  });
}
