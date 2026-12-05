import Compression
import CryptoKit
import LocalAuthentication
import PDFKit
import PencilKit
import UIKit

enum ExportError: LocalizedError {
  case emptyPage
  case writeFailed
  case unreadablePdf
  case unreadableFile
  case missingEntry(String)

  var errorDescription: String? {
    switch self {
    case .emptyPage: return "Sayfa hazırlanamadı."
    case .writeFailed: return "Dosya yazılamadı."
    case .unreadablePdf: return "PDF açılamadı."
    case .unreadableFile: return "Dosya okunamadı."
    case let .missingEntry(name): return "Belgede \(name) bulunamadı."
    }
  }
}

/// PDF, image and archive helpers for import/export.
enum Exporter {
  static func fileURL(_ uri: String) -> URL {
    if let url = URL(string: uri), url.isFileURL { return url }
    return URL(fileURLWithPath: uri)
  }

  /// One PDF page per image, `pageWidth` points wide, height from the image's aspect.
  static func makePdf(images: [String], outputUri: String, pageWidth: Double) throws {
    let url = fileURL(outputUri)
    let renderer = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595, height: 842))
    try renderer.writePDF(to: url) { ctx in
      for uri in images {
        guard let image = UIImage(contentsOfFile: fileURL(uri).path), image.size.width > 0 else { continue }
        let w = CGFloat(pageWidth)
        let h = w * image.size.height / image.size.width
        let rect = CGRect(x: 0, y: 0, width: w, height: h)
        ctx.beginPage(withBounds: rect, pageInfo: [:])
        image.draw(in: rect)
      }
    }
  }

  /// Renders each PDF page to a JPEG in `outputDir`. Returns file names and pixel sizes.
  static func pdfToImages(uri: String, outputDir: String, width: Double) throws -> [[String: Any]] {
    guard let doc = PDFDocument(url: fileURL(uri)) else { throw ExportError.unreadablePdf }
    let dir = fileURL(outputDir)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    var result: [[String: Any]] = []
    for i in 0..<min(doc.pageCount, 300) {
      guard let page = doc.page(at: i) else { continue }
      let box = page.bounds(for: .mediaBox)
      let rotated = page.rotation % 180 != 0
      let pw = rotated ? box.height : box.width
      let ph = rotated ? box.width : box.height
      guard pw > 0, ph > 0 else { continue }
      let size = CGSize(width: width, height: width * ph / pw)
      let thumb = page.thumbnail(of: size, for: .mediaBox)
      let format = UIGraphicsImageRendererFormat()
      format.scale = 1
      format.opaque = true
      let image = UIGraphicsImageRenderer(size: size, format: format).image { ctx in
        UIColor.white.setFill()
        ctx.fill(CGRect(origin: .zero, size: size))
        let t = thumb.size
        thumb.draw(in: CGRect(x: (size.width - t.width) / 2, y: (size.height - t.height) / 2, width: t.width, height: t.height))
      }
      guard let data = image.jpegData(compressionQuality: 0.85) else { continue }
      let name = "\(UUID().uuidString.lowercased()).jpg"
      try data.write(to: dir.appendingPathComponent(name))
      result.append(["file": name, "width": Double(size.width), "height": Double(size.height)])
    }
    return result
  }

  /// A PencilKit drawing as a transparent PNG of the given page area.
  static func drawingImage(drawing: String, outputUri: String, width: Double, height: Double, scale: Double) throws {
    guard let data = Data(base64Encoded: drawing), let d = try? PKDrawing(data: data) else { throw ExportError.emptyPage }
    var image: UIImage!
    UITraitCollection(userInterfaceStyle: .light).performAsCurrent {
      image = d.image(from: CGRect(x: 0, y: 0, width: width, height: height), scale: CGFloat(scale))
    }
    guard let png = image.pngData() else { throw ExportError.writeFailed }
    try png.write(to: fileURL(outputUri))
  }

  /// Reads one file out of a zip archive (e.g. word/document.xml in a .docx) as UTF-8 text.
  static func readZipEntry(uri: String, entry: String) throws -> String {
    guard let data = try? Data(contentsOf: fileURL(uri)) else { throw ExportError.unreadableFile }
    let bytes = [UInt8](data)
    func u16(_ o: Int) -> Int { o + 1 < bytes.count ? Int(bytes[o]) | Int(bytes[o + 1]) << 8 : 0 }
    func u32(_ o: Int) -> Int { o + 3 < bytes.count ? u16(o) | u16(o + 2) << 16 : 0 }

    // End of central directory record.
    var eocd = -1
    var i = bytes.count - 22
    let stop = max(0, bytes.count - 65_557)
    while i >= stop {
      if u32(i) == 0x0605_4b50 { eocd = i; break }
      i -= 1
    }
    guard eocd >= 0 else { throw ExportError.unreadableFile }
    let count = u16(eocd + 10)
    var p = u32(eocd + 16)
    for _ in 0..<count {
      guard u32(p) == 0x0201_4b50 else { break }
      let method = u16(p + 10)
      let compressed = u32(p + 20)
      let size = u32(p + 24)
      let nameLen = u16(p + 28)
      let extraLen = u16(p + 30)
      let commentLen = u16(p + 32)
      let local = u32(p + 42)
      let name = String(decoding: bytes[(p + 46)..<min(bytes.count, p + 46 + nameLen)], as: UTF8.self)
      p += 46 + nameLen + extraLen + commentLen
      guard name == entry else { continue }

      let start = local + 30 + u16(local + 26) + u16(local + 28)
      guard start + compressed <= bytes.count else { throw ExportError.unreadableFile }
      let raw = Array(bytes[start..<(start + compressed)])
      if method == 0 { return String(decoding: raw, as: UTF8.self) }
      guard method == 8, size > 0 else { throw ExportError.unreadableFile }
      var out = [UInt8](repeating: 0, count: size)
      let written = compression_decode_buffer(&out, size, raw, raw.count, nil, COMPRESSION_ZLIB)
      guard written > 0 else { throw ExportError.unreadableFile }
      return String(decoding: out[0..<written], as: UTF8.self)
    }
    throw ExportError.missingEntry(entry)
  }
}

/// PIN hashing and Face ID / Touch ID for locked notebooks.
enum Security {
  static func sha256(_ text: String) -> String {
    SHA256.hash(data: Data(text.utf8)).map { String(format: "%02x", $0) }.joined()
  }

  static func biometryType() -> String {
    let context = LAContext()
    var error: NSError?
    guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else { return "none" }
    switch context.biometryType {
    case .faceID: return "faceID"
    case .touchID: return "touchID"
    default:
      if #available(iOS 17.0, *), context.biometryType == .opticID { return "opticID" }
      return "none"
    }
  }

  /// Resolves "success", "fallback" (user chose the PIN), "cancel", "unavailable" or "failed".
  static func authenticate(reason: String, completion: @escaping (String) -> Void) {
    let context = LAContext()
    context.localizedFallbackTitle = "PIN gir"
    context.localizedCancelTitle = "Vazgeç"
    var error: NSError?
    guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else {
      completion("unavailable")
      return
    }
    context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason) { ok, err in
      DispatchQueue.main.async {
        if ok { completion("success"); return }
        guard let la = err as? LAError else { completion("failed"); return }
        switch la.code {
        case .userFallback: completion("fallback")
        case .userCancel, .systemCancel, .appCancel: completion("cancel")
        case .biometryNotAvailable, .biometryNotEnrolled, .biometryLockout, .passcodeNotSet: completion("unavailable")
        default: completion("failed")
        }
      }
    }
  }
}
