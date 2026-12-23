import AVFoundation
import Speech
import os

/// Listens to the microphone in one language, until it is stopped or loses the microphone.
@available(iOS 26.0, *)
@MainActor
final class SpeechRun {
  let id: Int
  private let send: (String, [String: Any]) -> Void
  private let engine = AVAudioEngine()
  private var analyzer: SpeechAnalyzer?
  private var input: AsyncStream<AnalyzerInput>.Continuation?
  private var results: Task<Void, Never>?
  private var observers: [NSObjectProtocol] = []
  /// Read on the audio thread.
  private let isMuted = OSAllocatedUnfairLock(initialState: false)
  private var isListening = false
  private var isCancelled = false

  init(id: Int, send: @escaping (String, [String: Any]) -> Void) {
    self.id = id
    self.send = send
  }

  /// Returns when it started to listen, in milliseconds since 1970.
  func start(language: String) async throws -> Double {
    let transcriber = try await Transcription.makeInstalled(language)
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
      throw SpeechError("No audio format for \(language)")
    }
    if isCancelled { throw CancellationError() }

    // The microphone first. What it hears waits in the stream until the analyzer is ready.
    let (stream, input) = AsyncStream.makeStream(of: AnalyzerInput.self)
    self.input = input
    do {
      try startMicrophone(format: format, input: input)
      let startedAt = Date().timeIntervalSince1970 * 1000
      let analyzer = SpeechAnalyzer(modules: [transcriber])
      self.analyzer = analyzer
      results = Task { [weak self] in await self?.report(transcriber, startedAt) }
      try await analyzer.start(inputSequence: stream)
      return startedAt
    } catch {
      await cancel()
      throw error
    }
  }

  /// Silence instead of nothing: the analyzer counts time by the audio it gets, and iOS only keeps an app
  /// running that uses the microphone.
  func setMuted(_ next: Bool) {
    isMuted.withLock { $0 = next }
  }

  /// Lets go of the microphone at once, and returns after the last words have been sent.
  func stop() async {
    stopMicrophone()
    do {
      try await analyzer?.finalizeAndFinishThroughEndOfInput()
    } catch {
      await analyzer?.cancelAndFinishNow()
    }
    await results?.value
  }

  func cancel() async {
    isCancelled = true
    stopMicrophone()
    results?.cancel()
    await analyzer?.cancelAndFinishNow()
  }

  private func report(_ transcriber: SpeechTranscriber, _ startedAt: Double) async {
    do {
      for try await result in transcriber.results {
        send("text", [
          "text": String(result.text.characters),
          "start": startedAt + result.range.start.seconds * 1000,
          "end": startedAt + result.range.end.seconds * 1000,
          "isFinal": result.isFinal,
        ])
      }
    } catch {}
    // Does nothing after `stop()`, which also ends the results.
    lose("failed")
  }

  private func lose(_ reason: String) {
    guard isListening else { return }
    stopMicrophone()
    send("ended", ["reason": reason])
  }

  private func startMicrophone(format: AVAudioFormat, input: AsyncStream<AnalyzerInput>.Continuation) throws {
    let session = AVAudioSession.sharedInstance()
    // Mixing, because an app in the background may not silence others. Starting again after a call would fail.
    try session.setCategory(
      .playAndRecord, mode: .measurement, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothHFP])
    try session.setActive(true, options: .notifyOthersOnDeactivation)

    let micFormat = engine.inputNode.outputFormat(forBus: 0)
    guard micFormat.sampleRate > 0, micFormat.channelCount > 0 else {
      throw SpeechError("The microphone is busy")
    }
    let send = self.send
    Self.tap(engine.inputNode, from: micFormat, to: format, input: input, isMuted: isMuted) { level in
      DispatchQueue.main.async { send("level", ["level": level]) }
    }
    isListening = true
    observe()
    engine.prepare()
    try engine.start()
  }

  /// Not on the main actor, because the block runs on the audio thread.
  private nonisolated static func tap(
    _ node: AVAudioInputNode, from micFormat: AVAudioFormat, to format: AVAudioFormat,
    input: AsyncStream<AnalyzerInput>.Continuation, isMuted: OSAllocatedUnfairLock<Bool>,
    onLevel: @escaping (Float) -> Void
  ) {
    let converter = BufferConverter()
    node.installTap(onBus: 0, bufferSize: 4096, format: micFormat) { buffer, _ in
      let isSilent = isMuted.withLock { $0 }
      onLevel(isSilent ? 0 : level(of: buffer))
      if let converted = converter.convert(buffer, to: format) {
        if isSilent { silence(converted) }
        input.yield(AnalyzerInput(buffer: converted))
      }
    }
  }

  private nonisolated static func silence(_ buffer: AVAudioPCMBuffer) {
    for channel in UnsafeMutableAudioBufferListPointer(buffer.mutableAudioBufferList) {
      if let data = channel.mData { memset(data, 0, Int(channel.mDataByteSize)) }
    }
  }

  /// From 0, at -50 dB or less, to 1.
  private nonisolated static func level(of buffer: AVAudioPCMBuffer) -> Float {
    guard let samples = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return 0 }
    let count = Int(buffer.frameLength)
    let power = (0..<count).reduce(Float(0)) { $0 + samples[$1] * samples[$1] } / Float(count)
    return min(1, max(0, 1 + 10 * log10(max(power, 1e-10)) / 50))
  }

  private func stopMicrophone() {
    guard isListening else { return }
    isListening = false
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    observers = []
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
    input?.finish()
  }

  /// Calls `lose` for whatever takes the microphone away. `reason` returns nil for the rest.
  private func observe() {
    func on(_ name: Notification.Name, _ object: Any? = nil, reason: @escaping @MainActor (Notification) -> String?) {
      observers.append(
        NotificationCenter.default.addObserver(forName: name, object: object, queue: .main) { [weak self] note in
          MainActor.assumeIsolated {
            if let reason = reason(note) { self?.lose(reason) }
          }
        })
    }
    on(AVAudioSession.interruptionNotification) { note in
      let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
      return type == AVAudioSession.InterruptionType.began.rawValue ? "interrupted" : nil
    }
    on(AVAudioSession.routeChangeNotification) { note in
      // Setting up our own session also changes the route. Only devices coming or going matter.
      let reason = (note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt)
        .flatMap(AVAudioSession.RouteChangeReason.init)
      return reason == .newDeviceAvailable || reason == .oldDeviceUnavailable ? "device" : nil
    }
    on(.AVAudioEngineConfigurationChange, engine) { [weak self] _ in
      // iOS stops the engine when the format of its microphone changes.
      self?.engine.isRunning == false ? "device" : nil
    }
    on(AVAudioSession.mediaServicesWereResetNotification) { _ in "failed" }
  }
}
