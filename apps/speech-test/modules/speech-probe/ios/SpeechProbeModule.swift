import AVFoundation
import ExpoModulesCore
import Speech
import UIKit

public class SpeechProbeModule: Module {
  @MainActor private var log: SessionLog?
  @MainActor private var heartbeat: Timer?
  @MainActor private var observers: [NSObjectProtocol] = []
  @MainActor private var watched: URL?
  // Typed as Any because a stored property can't be limited to iOS 26.
  @MainActor private var live: Any?

  public func definition() -> ModuleDefinition {
    Name("SpeechProbe")
    Events("analyzer", "log")

    AsyncFunction("startSession") { (engine: String) -> String in
      try await self.startSession(engine: engine)
    }

    AsyncFunction("endSession") {
      await self.endSession()
    }

    Function("log") { (type: String, data: [String: Any]) in
      DispatchQueue.main.async { self.write(type, data) }
    }

    // The audio file of the other engine, so the heartbeat can show whether it still grows.
    Function("watchFile") { (uri: String) in
      DispatchQueue.main.async { self.watched = URL(string: uri) }
    }

    Function("appendText") { (folder: String, name: String, line: String) in
      let url = URL(fileURLWithPath: folder).appendingPathComponent(name)
      if !FileManager.default.fileExists(atPath: url.path) {
        FileManager.default.createFile(
          atPath: url.path, contents: nil,
          attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
      }
      let handle = try FileHandle(forWritingTo: url)
      defer { try? handle.close() }
      try handle.seekToEnd()
      try handle.write(contentsOf: Data((line + "\n").utf8))
    }

    AsyncFunction("startAnalyzer") { (language: String) in
      guard #available(iOS 26.0, *) else { throw TranscriberError("SpeechAnalyzer needs iOS 26") }
      try await self.startAnalyzer(language: language)
    }

    AsyncFunction("stopAnalyzer") {
      if #available(iOS 26.0, *) { await self.stopAnalyzer() }
    }

    AsyncFunction("transcribeFiles") { (folder: String, language: String) -> String in
      guard #available(iOS 26.0, *) else { throw TranscriberError("SpeechAnalyzer needs iOS 26") }
      return try await Self.transcribeFiles(folder: URL(fileURLWithPath: folder), language: language)
    }

    /// The folder of the last session of expo-speech-recognition, which has its audio.
    Function("lastRecording") { () -> String? in
      let folders = (try? FileManager.default.contentsOfDirectory(
        at: SessionLog.documents, includingPropertiesForKeys: nil)) ?? []
      return folders.filter { $0.lastPathComponent.hasSuffix("_expo") }
        .max { $0.lastPathComponent < $1.lastPathComponent }?.path
    }

    AsyncFunction("languages") { () -> [String: Any] in
      let recognizer: [[String: Any]] = SFSpeechRecognizer.supportedLocales()
        .sorted { $0.identifier < $1.identifier }
        .map { ["id": $0.identifier, "onDevice": SFSpeechRecognizer(locale: $0)?.supportsOnDeviceRecognition ?? false] }
      var analyzer: [String: Any] = ["available": false]
      if #available(iOS 26.0, *) { analyzer = await Transcriber.languages() }
      let all: [String: Any] = ["recognizer": recognizer, "analyzer": analyzer]
      let json = try JSONSerialization.data(withJSONObject: all, options: [.prettyPrinted, .sortedKeys])
      try json.write(to: SessionLog.documents.appendingPathComponent("languages.json"))
      return all
    }
  }

  @MainActor private func startSession(engine: String) throws -> String {
    endSession()
    let log = try SessionLog(engine: engine)
    self.log = log
    log.write("session", SessionLog.device)

    let names: [(Notification.Name, String)] = [
      (UIApplication.didEnterBackgroundNotification, "background"),
      (UIApplication.didBecomeActiveNotification, "active"),
      (UIApplication.protectedDataWillBecomeUnavailableNotification, "locking"),
      (UIApplication.protectedDataDidBecomeAvailableNotification, "unlocked"),
      (UIApplication.willTerminateNotification, "terminating"),
      (AVAudioSession.interruptionNotification, "audioInterruption"),
      (AVAudioSession.routeChangeNotification, "audioRouteChange"),
      (AVAudioSession.mediaServicesWereResetNotification, "mediaServicesReset"),
    ]
    observers = names.map { name, type in
      NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] note in
        var data: [String: Any] = [:]
        if let value = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt {
          data["phase"] = value == AVAudioSession.InterruptionType.began.rawValue ? "began" : "ended"
        }
        if let value = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt { data["reason"] = value }
        MainActor.assumeIsolated {
          guard let self else { return }
          if type == "audioRouteChange" {
            data["inputs"] = AVAudioSession.sharedInstance().currentRoute.inputs.map { $0.portName }
          }
          self.write(type, data)
          if type == "active", #available(iOS 26.0, *) { (self.live as? LiveAnalyzer)?.resumeIfNeeded() }
        }
      }
    }

    // A gap between heartbeats means iOS suspended the app.
    heartbeat = Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated { self?.beat() }
    }
    return log.folder.path
  }

  @MainActor private func beat() {
    var data = SessionLog.device
    if let watched, let size = try? FileManager.default.attributesOfItem(atPath: watched.path)[.size] {
      data["fileBytes"] = size
    }
    if #available(iOS 26.0, *), let live = live as? LiveAnalyzer {
      data["secondsHeard"] = (live.secondsHeard * 10).rounded() / 10
      data["listening"] = live.isListening
    }
    write("heartbeat", data)
  }

  @MainActor private func endSession() {
    if log != nil { beat() }
    heartbeat?.invalidate()
    heartbeat = nil
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    observers = []
    watched = nil
    log = nil
  }

  @MainActor private func write(_ type: String, _ data: [String: Any]) {
    guard let log else { return }
    log.write(type, data)
    sendEvent("log", ["type": type, "at": log.elapsed])
  }

  @available(iOS 26.0, *)
  @MainActor private func startAnalyzer(language: String) async throws {
    let analyzer = LiveAnalyzer { [weak self] type, data in
      guard let self else { return }
      self.write("analyzer.\(type)", data)
      if type == "result", data["isFinal"] as? Bool == true, let folder = self.log?.folder {
        let line = "[\(Self.clock(data["start"] as? Double ?? 0))] \(data["text"] as? String ?? "")"
        Self.append(line, to: folder.appendingPathComponent("transcript.txt"))
      }
      var event = data
      event["type"] = type
      self.sendEvent("analyzer", event)
    }
    live = analyzer
    do {
      try await analyzer.start(language: language)
    } catch {
      await analyzer.stop()
      live = nil
      throw error
    }
  }

  @available(iOS 26.0, *)
  @MainActor private func stopAnalyzer() async {
    await (live as? LiveAnalyzer)?.stop()
    live = nil
  }

  /// Runs SpeechAnalyzer over the audio that the other engine saved, so both heard exactly the same.
  @available(iOS 26.0, *)
  private static func transcribeFiles(folder: URL, language: String) async throws -> String {
    let files = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
      .filter { $0.pathExtension == "wav" }
      .sorted { $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending }
    guard !files.isEmpty else { throw TranscriberError("No recording in \(folder.lastPathComponent)") }

    var lines: [String] = []
    for file in files {
      do {
        let audio = try AVAudioFile(forReading: file)
        let length = Double(audio.length) / audio.fileFormat.sampleRate
        let began = Date()
        let pieces = try await Transcriber.transcribe(file: file, language: language) {}
        lines.append("--- \(file.lastPathComponent): \(clock(length)) of audio, took \(Int(Date().timeIntervalSince(began))) s")
        lines += pieces.map { "[\(clock($0.start))] \($0.text)" }
      } catch {
        lines.append("--- \(file.lastPathComponent): \(error.localizedDescription)")
      }
    }
    let text = lines.joined(separator: "\n")
    try text.write(to: folder.appendingPathComponent("transcript-analyzer-from-file.txt"), atomically: true, encoding: .utf8)
    return text
  }

  private static func clock(_ seconds: Double) -> String {
    let total = max(0, Int(seconds))
    return String(format: "%02d:%02d", total / 60, total % 60)
  }

  private static func append(_ line: String, to url: URL) {
    if !FileManager.default.fileExists(atPath: url.path) {
      FileManager.default.createFile(
        atPath: url.path, contents: nil,
        attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
    }
    guard let handle = try? FileHandle(forWritingTo: url) else { return }
    defer { try? handle.close() }
    _ = try? handle.seekToEnd()
    try? handle.write(contentsOf: Data((line + "\n").utf8))
  }
}
