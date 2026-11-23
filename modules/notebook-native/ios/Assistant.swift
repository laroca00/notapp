import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

/// On-device Apple Intelligence model (iPadOS 26+). Every entry point degrades
/// to a readable "unavailable" reason on older systems or unsupported iPads.
enum Assistant {
  static let instructions = """
  Sen bir not uygulamasının içindeki yardımcısın. Kullanıcı öğrenci ya da not tutan biri.
  Kullanıcının dilinde (çoğunlukla Türkçe) kısa, açık ve doğru cevap ver.
  Sana kullanıcının açık sayfasındaki notlar verilirse önce onlara dayan; notlarda olmayan bir şeyi notlarda varmış gibi söyleme.
  """

  static func availability() -> [String: Any] {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      switch SystemLanguageModel.default.availability {
      case .available:
        return ["available": true, "reason": NSNull()]
      case .unavailable(.deviceNotEligible):
        return ["available": false, "reason": "deviceNotEligible"]
      case .unavailable(.appleIntelligenceNotEnabled):
        return ["available": false, "reason": "appleIntelligenceNotEnabled"]
      case .unavailable(.modelNotReady):
        return ["available": false, "reason": "modelNotReady"]
      case .unavailable:
        return ["available": false, "reason": "unknown"]
      }
    }
    #endif
    return ["available": false, "reason": "osTooOld"]
  }

  // Holds LanguageModelSession instances; typed as AnyObject so the stored
  // property needs no availability annotation. Main-thread only.
  @MainActor private static var sessions: [String: AnyObject] = [:]

  static func resetConversation(_ conversationId: String) {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      Task { @MainActor in sessions[conversationId] = nil }
    }
    #endif
  }

  /// Streams the answer; `onText` receives the full text so far.
  static func ask(
    conversationId: String,
    prompt: String,
    onText: @escaping (String) -> Void
  ) async throws -> String {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      let session = await MainActor.run { () -> LanguageModelSession in
        if let existing = sessions[conversationId] as? LanguageModelSession { return existing }
        let created = LanguageModelSession(instructions: instructions)
        sessions[conversationId] = created
        return created
      }
      var latest = ""
      for try await snapshot in session.streamResponse(to: prompt) {
        latest = snapshot.content
        onText(latest)
      }
      return latest
    }
    #endif
    throw NSError(domain: "Assistant", code: 1, userInfo: [NSLocalizedDescriptionKey: "Apple Intelligence bu cihazda kullanılamıyor."])
  }
}
