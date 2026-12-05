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

  #if canImport(FoundationModels)
  @available(iOS 26.0, *)
  private static func makeSession() -> LanguageModelSession {
    // Permissive guardrails only relax checks on transforming the user's own
    // text (summaries, rewrites of notes); safety checks on output stay on.
    let model = SystemLanguageModel(guardrails: .permissiveContentTransformations)
    return LanguageModelSession(model: model, instructions: instructions)
  }
  #endif

  private static func fail(_ message: String) -> NSError {
    NSError(domain: "Assistant", code: 2, userInfo: [NSLocalizedDescriptionKey: message])
  }

  /// Streams the answer; `onText` receives the full text so far. A conversation
  /// keeps its history until the context window fills, then starts over once.
  static func ask(
    conversationId: String,
    prompt: String,
    onText: @escaping (String) -> Void
  ) async throws -> String {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      if case .unavailable = SystemLanguageModel.default.availability {
        throw fail("Apple Intelligence şu anda hazır değil. Ayarlar > Apple Intelligence ve Siri bölümünden açık olduğunu ve modelin indirildiğini kontrol et.")
      }
      var retried = false
      while true {
        let session = await MainActor.run { () -> LanguageModelSession in
          if let existing = sessions[conversationId] as? LanguageModelSession, !existing.isResponding {
            return existing
          }
          let created = makeSession()
          sessions[conversationId] = created
          return created
        }
        do {
          var latest = ""
          for try await snapshot in session.streamResponse(to: prompt) {
            latest = snapshot.content
            onText(latest)
          }
          return latest
        } catch let error as LanguageModelSession.GenerationError {
          await MainActor.run { sessions[conversationId] = nil }
          if case .exceededContextWindowSize = error, !retried {
            retried = true
            onText("")
            continue
          }
          throw fail(message(for: error))
        } catch is CancellationError {
          throw fail("İstek iptal edildi.")
        } catch {
          await MainActor.run { sessions[conversationId] = nil }
          throw fail("Cevap alınamadı: \(error.localizedDescription)")
        }
      }
    }
    #endif
    throw NSError(domain: "Assistant", code: 1, userInfo: [NSLocalizedDescriptionKey: "Apple Intelligence bu cihazda kullanılamıyor."])
  }

  #if canImport(FoundationModels)
  @available(iOS 26.0, *)
  private static func message(for error: LanguageModelSession.GenerationError) -> String {
    switch error {
    case .exceededContextWindowSize:
      return "Not çok uzun geldi. Daha kısa bir soru sor ya da kapsamı \"Bu sayfa\" yap."
    case .guardrailViolation:
      return "Apple'ın güvenlik filtresi bu isteği engelledi. Soruyu biraz farklı yazmayı dene."
    case .unsupportedLanguageOrLocale:
      return "Apple Intelligence bu dili desteklemiyor. iPad dilini ya da Siri dilini kontrol et."
    case .assetsUnavailable:
      return "Apple Intelligence modeli henüz hazır değil (indiriliyor olabilir). Biraz sonra tekrar dene."
    case .rateLimited:
      return "Çok sık istek gönderildi. Birkaç saniye bekleyip tekrar dene."
    case .concurrentRequests:
      return "Önceki cevap hâlâ yazılıyor. Bitince tekrar dene."
    case .decodingFailure, .unsupportedGuide:
      return "Model cevabı tamamlayamadı. Tekrar dene."
    default:
      return "Apple Intelligence cevap veremedi: \(error.localizedDescription)"
    }
  }
  #endif
}
