import AVFoundation
import Speech

/// SpeechAnalyzer fed from the microphone. The analyzer keeps running through calls and device
/// changes; only the audio engine is started again.
@available(iOS 26.0, *)
@MainActor
final class LiveAnalyzer {
  private let emit: (String, [String: Any]) -> Void
  private var analyzer: SpeechAnalyzer?
  private var input: AsyncStream<AnalyzerInput>.Continuation?
  private var results: Task<Void, Never>?
  private var engine: AVAudioEngine?
  private var format: AVAudioFormat?
  private var observers: [NSObjectProtocol] = []
  private let counter = AudioCounter()

  /// How much audio the microphone has delivered. Compared with the clock, it shows missing stretches.
  var secondsHeard: Double { counter.seconds }
  var isListening: Bool { engine?.isRunning ?? false }

  init(emit: @escaping (String, [String: Any]) -> Void) {
    self.emit = emit
  }

  func start(language: String) async throws {
    let transcriber = try await Transcriber.make(language: language)
    try await Transcriber.install(transcriber) { emit("downloading", ["language": language]) }
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber])
    else { throw TranscriberError("No audio format for the analyzer") }
    self.format = format

    let analyzer = SpeechAnalyzer(modules: [transcriber])
    let (stream, input) = AsyncStream.makeStream(of: AnalyzerInput.self)
    self.analyzer = analyzer
    self.input = input

    let emit = self.emit
    results = Task { @MainActor in
      do {
        for try await result in transcriber.results {
          let piece = Transcriber.piece(result)
          emit("result", ["text": piece.text, "start": piece.start, "end": piece.end, "isFinal": piece.isFinal])
        }
        emit("resultsEnded", [:])
      } catch {
        emit("error", ["message": error.localizedDescription])
      }
    }

    try await analyzer.start(inputSequence: stream)
    try startEngine()
    observe()
    emit("started", ["sampleRate": format.sampleRate])
  }

  func stop() async {
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    observers = []
    stopEngine()
    input?.finish()
    do {
      try await analyzer?.finalizeAndFinishThroughEndOfInput()
    } catch {
      emit("error", ["message": error.localizedDescription])
      await analyzer?.cancelAndFinishNow()
    }
    await results?.value
    results = nil
    analyzer = nil
    input = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    emit("stopped", [:])
  }

  private func startEngine() throws {
    guard let format, let input else { return }

    // The same session settings as expo-speech-recognition uses, so both engines hear alike.
    let session = AVAudioSession.sharedInstance()
    try session.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetooth])
    try session.setActive(true, options: .notifyOthersOnDeactivation)

    let engine = AVAudioEngine()
    let node = engine.inputNode
    let micFormat = node.outputFormat(forBus: 0)
    guard micFormat.sampleRate > 0, micFormat.channelCount > 0 else {
      throw TranscriberError("The microphone is busy")
    }

    Self.tap(node, micFormat: micFormat, analyzerFormat: format, input: input, counter: counter)
    engine.prepare()
    try engine.start()
    self.engine = engine
    emit("listening", ["sampleRate": micFormat.sampleRate, "route": Self.route()])
  }

  /// Not on the main actor, because the block runs on the audio thread.
  private nonisolated static func tap(
    _ node: AVAudioInputNode, micFormat: AVAudioFormat, analyzerFormat: AVAudioFormat,
    input: AsyncStream<AnalyzerInput>.Continuation, counter: AudioCounter
  ) {
    let converter = BufferConverter()
    node.installTap(onBus: 0, bufferSize: 4096, format: micFormat) { buffer, _ in
      counter.add(Double(buffer.frameLength) / micFormat.sampleRate)
      if let converted = converter.convert(buffer, to: analyzerFormat) {
        input.yield(AnalyzerInput(buffer: converted))
      }
    }
  }

  private func stopEngine() {
    engine?.inputNode.removeTap(onBus: 0)
    engine?.stop()
    engine = nil
  }

  private func restartEngine(reason: String) {
    stopEngine()
    do {
      try startEngine()
      emit("restarted", ["reason": reason])
    } catch {
      emit("restartFailed", ["reason": reason, "message": error.localizedDescription])
    }
  }

  private func observe() {
    let center = NotificationCenter.default
    observers = [
      center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
        let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        MainActor.assumeIsolated {
          guard let self else { return }
          if raw == AVAudioSession.InterruptionType.began.rawValue {
            self.stopEngine()
            self.emit("interrupted", [:])
          } else {
            self.emit("interruptionEnded", [:])
            self.restartEngine(reason: "interruption ended")
          }
        }
      },
      center.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] note in
        let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
        let reason = raw.flatMap(AVAudioSession.RouteChangeReason.init(rawValue:))
        MainActor.assumeIsolated {
          guard let self else { return }
          // Setting up our own session also changes the route. Only devices coming or going matter.
          guard reason == .newDeviceAvailable || reason == .oldDeviceUnavailable else { return }
          self.emit("routeChanged", ["route": Self.route()])
          self.restartEngine(reason: "device changed")
        }
      },
      center.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main) { [weak self] _ in
        MainActor.assumeIsolated {
          // iOS stops the engine when its hardware format changes.
          guard let self, let engine = self.engine, !engine.isRunning else { return }
          self.restartEngine(reason: "audio configuration changed")
        }
      },
    ]
  }

  /// Tries again if a restart failed, such as when the app comes to the front.
  func resumeIfNeeded() {
    if analyzer != nil && !observers.isEmpty && !isListening {
      restartEngine(reason: "app became active")
    }
  }

  static func route() -> String {
    let route = AVAudioSession.sharedInstance().currentRoute
    return (route.inputs.map { $0.portName } + ["->"] + route.outputs.map { $0.portName }).joined(separator: " ")
  }
}

/// Written from the audio thread and read from the main thread.
final class AudioCounter: @unchecked Sendable {
  private let lock = NSLock()
  private var total = 0.0
  var seconds: Double { lock.withLock { total } }
  func add(_ value: Double) { lock.withLock { total += value } }
}
