import PencilKit
import UIKit
import Vision

enum TextRecognizer {
  static func recognize(drawingBase64: String) throws -> String {
    guard let data = Data(base64Encoded: drawingBase64) else { return "" }
    let drawing = try PKDrawing(data: data)
    guard !drawing.strokes.isEmpty else { return "" }
    let rect = drawing.bounds.insetBy(dx: -20, dy: -20)
    var image: UIImage!
    // Render dark ink on white regardless of the device appearance.
    UITraitCollection(userInterfaceStyle: .light).performAsCurrent {
      let ink = drawing.image(from: rect, scale: 2)
      let renderer = UIGraphicsImageRenderer(size: rect.size, format: {
        let f = UIGraphicsImageRendererFormat()
        f.scale = 2
        return f
      }())
      image = renderer.image { ctx in
        UIColor.white.setFill()
        ctx.fill(CGRect(origin: .zero, size: rect.size))
        ink.draw(in: CGRect(origin: .zero, size: rect.size))
      }
    }
    guard let cg = image.cgImage else { return "" }
    return try recognize(cgImage: cg)
  }

  static func recognize(imageUri: String) throws -> String {
    let url = URL(string: imageUri) ?? URL(fileURLWithPath: imageUri)
    let path = url.isFileURL ? url.path : imageUri
    guard let image = UIImage(contentsOfFile: path), let cg = image.cgImage else { return "" }
    return try recognize(cgImage: cg, orientation: image.imageOrientation.cgOrientation)
  }

  private static func recognize(cgImage: CGImage, orientation: CGImagePropertyOrientation = .up) throws -> String {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    let supported = (try? request.supportedRecognitionLanguages()) ?? []
    let wanted = ["tr-TR", "en-US"].filter { supported.contains($0) }
    if !wanted.isEmpty { request.recognitionLanguages = wanted }
    if #available(iOS 16.0, *) { request.automaticallyDetectsLanguage = wanted.isEmpty }

    let handler = VNImageRequestHandler(cgImage: cgImage, orientation: orientation)
    try handler.perform([request])
    let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
    return lines.joined(separator: "\n")
  }
}

private extension UIImage.Orientation {
  var cgOrientation: CGImagePropertyOrientation {
    switch self {
    case .up: return .up
    case .down: return .down
    case .left: return .left
    case .right: return .right
    case .upMirrored: return .upMirrored
    case .downMirrored: return .downMirrored
    case .leftMirrored: return .leftMirrored
    case .rightMirrored: return .rightMirrored
    @unknown default: return .up
    }
  }
}
