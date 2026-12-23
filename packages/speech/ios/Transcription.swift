// The parts that don't need a microphone. No Expo or iOS-only code here, so it can also be tried on a Mac.
import AVFoundation
import Speech

struct SpeechError: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}

@available(iOS 26.0, macOS 26.0, *)
enum Transcription {
  static func support(_ language: String) async -> String {
    guard let locale = await locale(language) else { return "unsupported" }
    return await isInstalled(locale) ? "installed" : "downloadable"
  }

  static func makeInstalled(_ language: String) async throws -> SpeechTranscriber {
    guard let locale = await locale(language) else { throw SpeechError("\(language) isn't supported") }
    guard await isInstalled(locale) else { throw SpeechError("\(language) has to be downloaded first") }
    let transcriber = make(locale)
    // iOS can have a language that this app hasn't claimed yet. It works offline too, so errors don't matter.
    try? await AssetInventory.assetInstallationRequest(supporting: [transcriber])?.downloadAndInstall()
    return transcriber
  }

  static func download(_ language: String, onProgress: @escaping (Double) -> Void) async throws {
    guard let locale = await locale(language) else { throw SpeechError("\(language) isn't supported") }
    guard let request = try await AssetInventory.assetInstallationRequest(supporting: [make(locale)]) else { return }
    let observation = request.progress.observe(\.fractionCompleted) { progress, _ in
      onProgress(progress.fractionCompleted)
    }
    defer { observation.invalidate() }
    try await request.downloadAndInstall()
  }

  private static func locale(_ language: String) async -> Locale? {
    guard SpeechTranscriber.isAvailable else { return nil }
    return await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: language))
  }

  private static func isInstalled(_ locale: Locale) async -> Bool {
    let id = locale.identifier(.bcp47)
    return await SpeechTranscriber.installedLocales.contains { $0.identifier(.bcp47) == id }
  }

  private static func make(_ locale: Locale) -> SpeechTranscriber {
    SpeechTranscriber(
      locale: locale,
      transcriptionOptions: [],
      reportingOptions: [.volatileResults],
      attributeOptions: [.audioTimeRange]
    )
  }
}

/// Converts microphone buffers to the format the analyzer asks for.
final class BufferConverter {
  private var converter: AVAudioConverter?

  func convert(_ buffer: AVAudioPCMBuffer, to format: AVAudioFormat) -> AVAudioPCMBuffer? {
    if buffer.format == format { return buffer }
    if converter == nil {
      converter = AVAudioConverter(from: buffer.format, to: format)
      converter?.primeMethod = .none
    }
    guard let converter else { return nil }

    let ratio = format.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 16
    guard let output = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: capacity) else { return nil }

    var given = false
    let status = converter.convert(to: output, error: nil) { _, inputStatus in
      // Each input buffer is handed over once. Handing it over again would repeat audio.
      inputStatus.pointee = given ? .noDataNow : .haveData
      defer { given = true }
      return given ? nil : buffer
    }
    return status == .error ? nil : output
  }
}
