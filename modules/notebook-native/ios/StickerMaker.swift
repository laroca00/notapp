import CoreImage
import PencilKit
import UIKit
import Vision

/// Turns photos and drawings into die-cut stickers: transparent PNGs with a white edge.
enum StickerMaker {
  enum Failure: LocalizedError {
    case unreadableImage
    case noSubject
    case needsNewerOS
    case emptyDrawing
    case writeFailed

    var errorDescription: String? {
      switch self {
      case .unreadableImage: return "Fotoğraf açılamadı."
      case .noSubject: return "Bu fotoğrafta belirgin bir kişi, hayvan ya da nesne bulunamadı."
      case .needsNewerOS: return "Fotoğraftan sticker yapmak için iPadOS 17 veya daha yeni bir sürüm gerekir."
      case .emptyDrawing: return "Önce bir şey çiz."
      case .writeFailed: return "Sticker kaydedilemedi."
      }
    }
  }

  private static let context = CIContext()
  private static let maxSide: CGFloat = 900

  /// Cuts the main subject(s) out of a photo, like long-pressing a photo in the Photos app.
  static func liftSubject(imageUri: String, outputUri: String) throws -> [String: Double] {
    guard #available(iOS 17.0, *) else { throw Failure.needsNewerOS }
    guard let image = UIImage(contentsOfFile: path(of: imageUri)), let source = normalized(image).cgImage else {
      throw Failure.unreadableImage
    }
    let handler = VNImageRequestHandler(cgImage: source, orientation: .up)
    let request = VNGenerateForegroundInstanceMaskRequest()
    try handler.perform([request])
    guard let observation = request.results?.first, !observation.allInstances.isEmpty else { throw Failure.noSubject }
    let buffer = try observation.generateMaskedImage(
      ofInstances: observation.allInstances,
      from: handler,
      croppedToInstancesExtent: true
    )
    let cut = downscaled(CIImage(cvPixelBuffer: buffer))
    return try save(withOutline(cut), to: outputUri)
  }

  /// Renders a PencilKit drawing (base64 data) as a sticker.
  static func drawingToSticker(drawingBase64: String, outputUri: String) throws -> [String: Double] {
    guard let data = Data(base64Encoded: drawingBase64) else { throw Failure.emptyDrawing }
    let drawing = try PKDrawing(data: data)
    guard !drawing.strokes.isEmpty else { throw Failure.emptyDrawing }
    var ink: UIImage!
    UITraitCollection(userInterfaceStyle: .light).performAsCurrent {
      ink = drawing.image(from: drawing.bounds.insetBy(dx: -4, dy: -4), scale: 2)
    }
    guard let cg = ink.cgImage else { throw Failure.emptyDrawing }
    return try save(withOutline(downscaled(CIImage(cgImage: cg))), to: outputUri)
  }

  // MARK: - Helpers

  private static func path(of uri: String) -> String {
    if let url = URL(string: uri), url.isFileURL { return url.path }
    return uri
  }

  /// Bakes the EXIF orientation into the pixels so Vision and the output agree.
  private static func normalized(_ image: UIImage) -> UIImage {
    guard image.imageOrientation != .up else { return image }
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    return UIGraphicsImageRenderer(size: image.size, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: image.size))
    }
  }

  private static func downscaled(_ image: CIImage) -> CIImage {
    let extent = image.extent
    let factor = min(1, maxSide / max(extent.width, extent.height))
    let moved = image.transformed(by: CGAffineTransform(translationX: -extent.minX, y: -extent.minY))
    return factor < 1 ? moved.transformed(by: CGAffineTransform(scaleX: factor, y: factor)) : moved
  }

  /// Adds a white border around the opaque pixels (a dilated white silhouette underneath).
  private static func withOutline(_ image: CIImage) -> CIImage {
    let radius = max(6, max(image.extent.width, image.extent.height) / 45)
    let silhouette = image.applyingFilter("CIColorMatrix", parameters: [
      "inputRVector": CIVector(x: 0, y: 0, z: 0, w: 0),
      "inputGVector": CIVector(x: 0, y: 0, z: 0, w: 0),
      "inputBVector": CIVector(x: 0, y: 0, z: 0, w: 0),
      "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1),
      "inputBiasVector": CIVector(x: 1, y: 1, z: 1, w: 0),
    ])
    // Grow the canvas so the border has room around the subject.
    let extent = image.extent.insetBy(dx: -radius * 2, dy: -radius * 2)
    let canvas = CIImage(color: .clear).cropped(to: extent)
    let outline = silhouette.composited(over: canvas)
      .applyingFilter("CIMorphologyMaximum", parameters: [kCIInputRadiusKey: radius])
      .cropped(to: extent)
    return image.composited(over: outline)
  }

  private static func save(_ image: CIImage, to outputUri: String) throws -> [String: Double] {
    let extent = image.extent.integral
    guard let cg = context.createCGImage(image, from: extent),
          let png = UIImage(cgImage: cg).pngData() else { throw Failure.writeFailed }
    do {
      try png.write(to: URL(fileURLWithPath: path(of: outputUri)), options: .atomic)
    } catch {
      throw Failure.writeFailed
    }
    return ["width": Double(cg.width), "height": Double(cg.height)]
  }
}
