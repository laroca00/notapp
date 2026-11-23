import ExpoModulesCore
import PencilKit
import UIKit

final class PencilCanvasView: ExpoView, PKCanvasViewDelegate, UIPencilInteractionDelegate {
  let canvas = PKCanvasView()
  let onDrawingChange = EventDispatcher()
  let onPencilAction = EventDispatcher()

  private var loadedKey: String?
  private var pendingDrawing: String?
  private var isLoading = false
  private var saveWork: DispatchWorkItem?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    canvas.backgroundColor = .clear
    canvas.isOpaque = false
    // The page list scrolls; the canvas itself never does.
    canvas.isScrollEnabled = false
    #if targetEnvironment(simulator)
    // The simulator has no Apple Pencil; let mouse/finger input draw so UI tests can sketch.
    canvas.drawingPolicy = .anyInput
    #else
    canvas.drawingPolicy = .pencilOnly
    #endif
    canvas.delegate = self
    canvas.overrideUserInterfaceStyle = .light
    addSubview(canvas)

    let pencil = UIPencilInteraction()
    pencil.delegate = self
    addInteraction(pencil)
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) is not supported")
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    canvas.frame = bounds
  }

  // MARK: Props

  func setPage(key: String, drawing: String?) {
    pendingDrawing = drawing
    guard key != loadedKey else { return }
    loadedKey = key
    isLoading = true
    if let drawing, let data = Data(base64Encoded: drawing), let d = try? PKDrawing(data: data) {
      canvas.drawing = d
    } else {
      canvas.drawing = PKDrawing()
    }
    canvas.undoManager?.removeAllActions()
    isLoading = false
  }

  func setTool(kind: String, color: String, width: Double) {
    let ui = UIColor(hex: color) ?? .black
    switch kind {
    case "eraser":
      canvas.tool = PKEraserTool(.vector)
    case "pixelEraser":
      canvas.tool = PKEraserTool(.bitmap)
    case "lasso":
      canvas.tool = PKLassoTool()
    case "marker":
      canvas.tool = PKInkingTool(.marker, color: ui, width: width)
    case "pencil":
      canvas.tool = PKInkingTool(.pencil, color: ui, width: width)
    default:
      canvas.tool = PKInkingTool(.pen, color: ui, width: width)
    }
  }

  func setFingerDrawing(_ enabled: Bool) {
    canvas.drawingPolicy = enabled ? .anyInput : .pencilOnly
  }

  // MARK: Functions

  func undo() { canvas.undoManager?.undo() }
  func redo() { canvas.undoManager?.redo() }

  func currentDrawing() -> String {
    canvas.drawing.dataRepresentation().base64EncodedString()
  }

  // MARK: PKCanvasViewDelegate

  func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) {
    guard !isLoading else { return }
    saveWork?.cancel()
    let work = DispatchWorkItem { [weak self] in
      guard let self else { return }
      self.onDrawingChange([
        "drawing": self.currentDrawing(),
        "isEmpty": self.canvas.drawing.strokes.isEmpty,
        "bottom": self.canvas.drawing.bounds.isNull ? 0 : self.canvas.drawing.bounds.maxY,
      ])
    }
    saveWork = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6, execute: work)
  }

  // MARK: UIPencilInteractionDelegate

  @available(iOS 17.5, *)
  func pencilInteraction(_ interaction: UIPencilInteraction, didReceiveTap tap: UIPencilInteraction.Tap) {
    onPencilAction(["action": "tap"])
  }

  @available(iOS 17.5, *)
  func pencilInteraction(_ interaction: UIPencilInteraction, didReceiveSqueeze squeeze: UIPencilInteraction.Squeeze) {
    if squeeze.phase == .ended { onPencilAction(["action": "squeeze"]) }
  }

  func pencilInteractionDidTap(_ interaction: UIPencilInteraction) {
    if #available(iOS 17.5, *) { return }
    onPencilAction(["action": "tap"])
  }
}

extension UIColor {
  convenience init?(hex: String) {
    var s = hex.trimmingCharacters(in: .whitespaces)
    if s.hasPrefix("#") { s.removeFirst() }
    guard s.count == 6 || s.count == 8, let v = UInt64(s, radix: 16) else { return nil }
    let hasAlpha = s.count == 8
    let r = CGFloat((v >> (hasAlpha ? 24 : 16)) & 0xFF) / 255
    let g = CGFloat((v >> (hasAlpha ? 16 : 8)) & 0xFF) / 255
    let b = CGFloat((v >> (hasAlpha ? 8 : 0)) & 0xFF) / 255
    let a = hasAlpha ? CGFloat(v & 0xFF) / 255 : 1
    self.init(red: r, green: g, blue: b, alpha: a)
  }
}
