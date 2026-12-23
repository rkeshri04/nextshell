import Foundation
import UIKit

/// One folder for each session, under Documents, with every event as a line of JSON. It is written
/// natively so that events are kept even when JavaScript is asleep.
@MainActor
final class SessionLog {
  let folder: URL
  private let handle: FileHandle
  private let startedAt = Date()

  nonisolated static var documents: URL {
    FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
  }

  init(engine: String) throws {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.dateFormat = "yyyy-MM-dd_HH-mm-ss"
    folder = Self.documents.appendingPathComponent("\(formatter.string(from: startedAt))_\(engine)")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    // The log has to stay writable while the phone is locked.
    let url = folder.appendingPathComponent("events.jsonl")
    FileManager.default.createFile(
      atPath: url.path, contents: nil,
      attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
    handle = try FileHandle(forWritingTo: url)
  }

  var elapsed: Double { Date().timeIntervalSince(startedAt) }

  func write(_ type: String, _ data: [String: Any] = [:]) {
    var line = data
    line["type"] = type
    line["at"] = (elapsed * 1000).rounded() / 1000
    line["time"] = ISO8601DateFormatter().string(from: Date())
    line["app"] = Self.appState
    guard JSONSerialization.isValidJSONObject(line),
      var json = try? JSONSerialization.data(withJSONObject: line, options: [.sortedKeys])
    else { return }
    json.append(0x0A)
    try? handle.write(contentsOf: json)
  }

  static var appState: String {
    switch UIApplication.shared.applicationState {
    case .active: return "active"
    case .inactive: return "inactive"
    case .background: return "background"
    @unknown default: return "unknown"
    }
  }

  static var device: [String: Any] {
    UIDevice.current.isBatteryMonitoringEnabled = true
    let thermal = ["nominal", "fair", "serious", "critical"]
    let state = ProcessInfo.processInfo.thermalState.rawValue
    return [
      "battery": Int((UIDevice.current.batteryLevel * 100).rounded()),
      "charging": UIDevice.current.batteryState == .charging || UIDevice.current.batteryState == .full,
      "thermal": thermal.indices.contains(state) ? thermal[state] : "unknown",
      "lowPower": ProcessInfo.processInfo.isLowPowerModeEnabled,
      "locked": !UIApplication.shared.isProtectedDataAvailable,
      "iOS": UIDevice.current.systemVersion,
    ]
  }
}
