// The parts of SpeechAnalyzer that don't need a microphone. No Expo or iOS-only code here, so it can
// also be compiled and tried on a Mac.
import AVFoundation
import Speech

struct Piece {
  let text: String
  let start: Double
  let end: Double
  let isFinal: Bool
}

struct TranscriberError: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}

@available(iOS 26.0, macOS 26.0, *)
enum Transcriber {
  static func make(language: String) async throws -> SpeechTranscriber {
    guard SpeechTranscriber.isAvailable else {
      throw TranscriberError("SpeechTranscriber isn't available on this device")
    }
    guard let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: language))
    else { throw TranscriberError("SpeechTranscriber doesn't support \(language)") }

    return SpeechTranscriber(
      locale: locale,
      transcriptionOptions: [],
      reportingOptions: [.volatileResults],
      attributeOptions: [.audioTimeRange]
    )
  }

  /// Downloads the language if it isn't on the device yet, which needs the internet.
  static func install(_ transcriber: SpeechTranscriber, onDownload: () -> Void) async throws {
    if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
      onDownload()
      try await request.downloadAndInstall()
    }
  }

  static func piece(_ result: SpeechTranscriber.Result) -> Piece {
    Piece(
      text: String(result.text.characters),
      start: result.range.start.seconds,
      end: result.range.end.seconds,
      isFinal: result.isFinal
    )
  }

  /// Transcribes a finished recording, and returns only the final pieces.
  static func transcribe(file: URL, language: String, onDownload: () -> Void) async throws -> [Piece] {
    let transcriber = try await make(language: language)
    try await install(transcriber, onDownload: onDownload)

    let audio = try AVAudioFile(forReading: file)
    let analyzer = SpeechAnalyzer(modules: [transcriber])
    let results = Task {
      var pieces: [Piece] = []
      for try await result in transcriber.results where result.isFinal {
        pieces.append(piece(result))
      }
      return pieces
    }
    do {
      if let last = try await analyzer.analyzeSequence(from: audio) {
        try await analyzer.finalizeAndFinish(through: last)
      } else {
        await analyzer.cancelAndFinishNow()
      }
    } catch {
      results.cancel()
      throw error
    }
    return try await results.value
  }

  static func languages() async -> [String: Any] {
    [
      "available": SpeechTranscriber.isAvailable,
      "supported": await SpeechTranscriber.supportedLocales.map { $0.identifier(.bcp47) }.sorted(),
      "installed": await SpeechTranscriber.installedLocales.map { $0.identifier(.bcp47) }.sorted(),
    ]
  }
}

/// Converts microphone buffers to the format the analyzer asks for.
final class BufferConverter {
  private var converter: AVAudioConverter?

  func convert(_ buffer: AVAudioPCMBuffer, to format: AVAudioFormat) -> AVAudioPCMBuffer? {
    if buffer.format == format { return buffer }
    if converter?.inputFormat != buffer.format || converter?.outputFormat != format {
      converter = AVAudioConverter(from: buffer.format, to: format)
      converter?.primeMethod = .none
    }
    guard let converter else { return nil }

    let ratio = format.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 16
    guard let output = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: capacity) else { return nil }

    var given = false
    var error: NSError?
    let status = converter.convert(to: output, error: &error) { _, inputStatus in
      // Each input buffer is handed over once. Handing it over again would repeat audio.
      inputStatus.pointee = given ? .noDataNow : .haveData
      defer { given = true }
      return given ? nil : buffer
    }
    return status == .error ? nil : output
  }
}
