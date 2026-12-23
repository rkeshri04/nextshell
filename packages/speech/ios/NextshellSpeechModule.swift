import AVFoundation
import ExpoModulesCore
import UIKit

// Its state is only used on the main actor.
public class NextshellSpeechModule: Module, @unchecked Sendable {
  // Typed as Any because a stored property can't be limited to iOS 26.
  @MainActor private var current: Any?
  @MainActor private var observers: [NSObjectProtocol] = []
  @MainActor private var background = UIBackgroundTaskIdentifier.invalid

  public func definition() -> ModuleDefinition {
    Name("NextshellSpeech")
    Events("text", "level", "ended", "download", "available")

    OnCreate {
      DispatchQueue.main.async { self.observe() }
    }

    OnDestroy {
      DispatchQueue.main.async {
        self.observers.forEach { NotificationCenter.default.removeObserver($0) }
        if #available(iOS 26.0, *), let run = self.current as? SpeechRun {
          Task { await run.cancel() }
        }
      }
    }

    AsyncFunction("getSupport") { (language: String) -> String in
      guard #available(iOS 26.0, *) else { return "unsupported" }
      return await Transcription.support(language)
    }

    AsyncFunction("download") { [weak self] (language: String) in
      guard #available(iOS 26.0, *) else { throw SpeechError("Speech needs iOS 26") }
      try await Transcription.download(language) { progress in
        self?.sendEvent("download", ["language": language, "progress": progress])
      }
    }

    AsyncFunction("start") { (id: Int, language: String, isMuted: Bool) -> Double in
      guard #available(iOS 26.0, *) else { throw SpeechError("Speech needs iOS 26") }
      return try await self.start(id, language, isMuted)
    }

    AsyncFunction("setMuted") { (id: Int, isMuted: Bool) in
      if #available(iOS 26.0, *) { await self.run(id)?.setMuted(isMuted) }
    }

    AsyncFunction("stop") { (id: Int) in
      guard #available(iOS 26.0, *), let run = await self.run(id) else { return }
      // The last words come after the microphone has stopped. `release` ends this.
      await self.stayAwake()
      await run.stop()
    }

    AsyncFunction("cancel") { (id: Int) in
      if #available(iOS 26.0, *) { await self.run(id)?.cancel() }
    }

    AsyncFunction("release") {
      await self.release()
    }
  }

  @available(iOS 26.0, *)
  @MainActor private func start(_ id: Int, _ language: String, _ isMuted: Bool) async throws -> Double {
    guard await AVAudioApplication.requestRecordPermission() else {
      throw SpeechError("The microphone isn't allowed. Turn it on in Settings")
    }
    let run = SpeechRun(id: id) { [weak self] name, data in
      if name == "ended" { self?.stayAwake() }
      self?.sendEvent(name, data.merging(["run": id]) { $1 })
    }
    run.setMuted(isMuted)
    current = run
    let startedAt = try await run.start(language: language)
    endStayAwake()
    return startedAt
  }

  @available(iOS 26.0, *)
  @MainActor private func run(_ id: Int) -> SpeechRun? {
    let run = current as? SpeechRun
    return run?.id == id ? run : nil
  }

  @MainActor private func release() {
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    endStayAwake()
  }

  /// Without a microphone, iOS soon suspends an app in the background. This gives it a little longer to
  /// get the last words and to start again.
  @MainActor private func stayAwake() {
    guard background == .invalid else { return }
    background = UIApplication.shared.beginBackgroundTask { [weak self] in
      MainActor.assumeIsolated { self?.endStayAwake() }
    }
  }

  @MainActor private func endStayAwake() {
    guard background != .invalid else { return }
    UIApplication.shared.endBackgroundTask(background)
    background = .invalid
  }

  /// When it makes sense to start again. The end of a call isn't always reported, so opening the app
  /// counts too.
  @MainActor private func observe() {
    let center = NotificationCenter.default
    observers = [
      center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
        let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        guard type == AVAudioSession.InterruptionType.ended.rawValue else { return }
        // iOS wakes a suspended app only for a moment, and the first try often comes too early.
        MainActor.assumeIsolated { self?.stayAwake() }
        self?.sendEvent("available")
      },
      center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
        self?.sendEvent("available")
      },
    ]
  }
}
