import ExpoModulesCore
import PencilKit
import UIKit
import UIKit.UIGestureRecognizerSubclass

final class PencilCanvasView: ExpoView, PKCanvasViewDelegate, UIPencilInteractionDelegate, UIGestureRecognizerDelegate {
  let canvas = PKCanvasView()
  let onDrawingChange = EventDispatcher()
  let onPencilAction = EventDispatcher()

  private var loadedKey: String?
  private var isLoading = false
  /// True while we replace the drawing ourselves (snapping, dashing, moving ink).
  private var isEditingStrokes = false
  private var saveWork: DispatchWorkItem?

  /// Page size in drawing units. The canvas zooms so that this fills the view.
  private var logicalSize = CGSize(width: 820, height: 1160)

  // Tool options handled here rather than by PencilKit.
  private var dashStyle = "solid"
  private var snapShapes = true
  private var isInking = true
  private var laserActive = false

  // Shape snapping: holding the Pencil still at the end of a stroke straightens it.
  private var lastStrokeCount = 0
  private var holdArmed = false
  private var holdWork: DispatchWorkItem?
  private var holdAnchor = CGPoint.zero

  private let watcher = TouchWatcher(target: nil, action: nil)
  private let laserLayer = CAShapeLayer()
  private let laserPath = UIBezierPath()
  private var laserFade: DispatchWorkItem?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    canvas.backgroundColor = .clear
    canvas.isOpaque = false
    // The page list scrolls; the canvas itself never does.
    canvas.isScrollEnabled = false
    canvas.showsVerticalScrollIndicator = false
    canvas.showsHorizontalScrollIndicator = false
    canvas.bouncesZoom = false
    canvas.contentInsetAdjustmentBehavior = .never
    #if targetEnvironment(simulator)
    // The simulator has no Apple Pencil; let mouse/finger input draw so UI tests can sketch.
    canvas.drawingPolicy = .anyInput
    #else
    canvas.drawingPolicy = .pencilOnly
    #endif
    canvas.delegate = self
    canvas.overrideUserInterfaceStyle = .light
    addSubview(canvas)

    watcher.delegate = self
    watcher.onBegan = { [weak self] touch in self?.touchBegan(touch) }
    watcher.onMoved = { [weak self] touch in self?.touchMoved(touch) }
    watcher.onEnded = { [weak self] touch in self?.touchEnded(touch) }
    canvas.addGestureRecognizer(watcher)

    laserLayer.fillColor = UIColor.clear.cgColor
    laserLayer.strokeColor = UIColor(red: 1, green: 0.18, blue: 0.3, alpha: 0.95).cgColor
    laserLayer.lineWidth = 5
    laserLayer.lineCap = .round
    laserLayer.lineJoin = .round
    laserLayer.shadowColor = UIColor(red: 1, green: 0.1, blue: 0.25, alpha: 1).cgColor
    laserLayer.shadowRadius = 6
    laserLayer.shadowOpacity = 0.9
    laserLayer.shadowOffset = .zero
    layer.addSublayer(laserLayer)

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
    laserLayer.frame = bounds
    applyZoom()
  }

  /// PencilKit renders crisply at any size when the zoom happens inside the canvas
  /// (not as a scale transform on top of it). Drawing coordinates stay in page units.
  private func applyZoom() {
    guard bounds.width > 0, logicalSize.width > 0 else { return }
    let zoom = bounds.width / logicalSize.width
    canvas.minimumZoomScale = zoom
    canvas.maximumZoomScale = zoom
    if abs(canvas.zoomScale - zoom) > 0.0001 { canvas.zoomScale = zoom }
    canvas.contentSize = CGSize(width: logicalSize.width * zoom, height: logicalSize.height * zoom)
    canvas.contentOffset = .zero
  }

  // MARK: Props

  func setPage(key: String, drawing: String?) {
    guard key != loadedKey else { return }
    loadedKey = key
    isLoading = true
    if let drawing, let data = Data(base64Encoded: drawing), let d = try? PKDrawing(data: data) {
      canvas.drawing = d
    } else {
      canvas.drawing = PKDrawing()
    }
    lastStrokeCount = canvas.drawing.strokes.count
    canvas.undoManager?.removeAllActions()
    isLoading = false
  }

  func setPageSize(width: Double, height: Double) {
    guard width > 0, height > 0 else { return }
    logicalSize = CGSize(width: width, height: height)
    setNeedsLayout()
  }

  func setTool(kind: String, color: String, width: Double, dash: String, snap: Bool) {
    let ui = UIColor(hex: color) ?? .black
    dashStyle = dash
    snapShapes = snap
    laserActive = kind == "laser"
    isInking = true
    canvas.drawingGestureRecognizer.isEnabled = !laserActive
    switch kind {
    case "eraser":
      isInking = false
      canvas.tool = PKEraserTool(.vector, width: CGFloat(width))
    case "pixelEraser":
      isInking = false
      canvas.tool = PKEraserTool(.bitmap, width: CGFloat(width))
    case "lasso":
      isInking = false
      canvas.tool = PKLassoTool()
    case "laser":
      isInking = false
    case "marker":
      canvas.tool = PKInkingTool(.marker, color: ui, width: width)
    case "pencil":
      canvas.tool = PKInkingTool(.pencil, color: ui, width: width)
    case "monoline", "fountain", "watercolor", "crayon":
      if #available(iOS 17.0, *) {
        let type: PKInkingTool.InkType
        switch kind {
        case "monoline": type = .monoline
        case "fountain": type = .fountainPen
        case "watercolor": type = .watercolor
        default: type = .crayon
        }
        canvas.tool = PKInkingTool(type, color: ui, width: width)
      } else {
        canvas.tool = PKInkingTool(.pen, color: ui, width: width)
      }
    default:
      canvas.tool = PKInkingTool(.pen, color: ui, width: width)
    }
  }

  func setFingerDrawing(_ enabled: Bool) {
    canvas.drawingPolicy = enabled ? .anyInput : .pencilOnly
  }

  func setRuler(_ active: Bool) {
    canvas.isRulerActive = active
  }

  // MARK: Functions

  func undo() { canvas.undoManager?.undo() }
  func redo() { canvas.undoManager?.redo() }

  func currentDrawing() -> String {
    canvas.drawing.dataRepresentation().base64EncodedString()
  }

  /// Bounds of all ink in page units, or nil when the page has no ink.
  func inkBounds() -> [String: Double]? {
    let b = canvas.drawing.bounds
    if b.isNull || b.isEmpty { return nil }
    return ["x": b.minX, "y": b.minY, "width": b.width, "height": b.height]
  }

  /// Applies an affine transform [a, b, c, d, tx, ty] to every stroke (move / scale a selection).
  func transformInk(_ m: [Double]) {
    guard m.count == 6 else { return }
    let t = CGAffineTransform(a: m[0], b: m[1], c: m[2], d: m[3], tx: m[4], ty: m[5])
    applyDrawing(canvas.drawing.transformed(using: t))
  }

  func clearInk() {
    applyDrawing(PKDrawing())
  }

  /// Replaces the drawing in one undoable step and saves it.
  private func applyDrawing(_ next: PKDrawing) {
    let previous = canvas.drawing
    isEditingStrokes = true
    canvas.drawing = next
    isEditingStrokes = false
    lastStrokeCount = next.strokes.count
    canvas.undoManager?.registerUndo(withTarget: self) { target in
      target.applyDrawing(previous)
    }
    scheduleSave()
  }

  private func scheduleSave() {
    saveWork?.cancel()
    let work = DispatchWorkItem { [weak self] in
      guard let self else { return }
      let bounds = self.canvas.drawing.bounds
      self.onDrawingChange([
        "drawing": self.currentDrawing(),
        "isEmpty": self.canvas.drawing.strokes.isEmpty,
        "bottom": bounds.isNull ? 0 : bounds.maxY,
      ])
    }
    saveWork = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6, execute: work)
  }

  // MARK: PKCanvasViewDelegate

  func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) {
    guard !isLoading else { return }
    if !isEditingStrokes {
      let count = canvas.drawing.strokes.count
      let added = count == lastStrokeCount + 1
      lastStrokeCount = count
      if added && isInking && (snapShapes || dashStyle != "solid") {
        // Let the touch handlers finish first (they decide whether the stroke was held).
        DispatchQueue.main.async { [weak self] in self?.processNewStroke(expectedCount: count) }
      }
    }
    scheduleSave()
  }

  private func processNewStroke(expectedCount: Int) {
    let strokes = canvas.drawing.strokes
    let held = holdArmed
    holdArmed = false
    guard strokes.count == expectedCount, let last = strokes.last else { return }
    var replacement = [last]
    var changed = false
    if held && snapShapes, let snapped = ShapeSnapper.snap(last) {
      replacement = [snapped]
      changed = true
      UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    }
    if dashStyle != "solid" {
      replacement = replacement.flatMap { Dasher.dash($0, style: dashStyle) }
      changed = true
    }
    guard changed else { return }
    var next = canvas.drawing
    next.strokes = Array(strokes.dropLast()) + replacement
    applyDrawing(next)
  }

  // MARK: Touch watching (hold-to-snap, laser pointer)

  private func accepts(_ touch: UITouch) -> Bool {
    canvas.drawingPolicy == .anyInput || touch.type == .pencil
  }

  private func touchBegan(_ touch: UITouch) {
    guard accepts(touch) else { return }
    holdArmed = false
    holdAnchor = touch.location(in: self)
    if laserActive {
      laserFade?.cancel()
      laserLayer.removeAllAnimations()
      laserLayer.opacity = 1
      laserPath.removeAllPoints()
      laserPath.move(to: holdAnchor)
      laserLayer.path = laserPath.cgPath
      return
    }
    restartHoldTimer()
  }

  private func touchMoved(_ touch: UITouch) {
    guard accepts(touch) else { return }
    let p = touch.location(in: self)
    if laserActive {
      laserPath.addLine(to: p)
      laserLayer.path = laserPath.cgPath
      return
    }
    if hypot(p.x - holdAnchor.x, p.y - holdAnchor.y) > 3 {
      holdAnchor = p
      holdArmed = false
      restartHoldTimer()
    }
  }

  private func touchEnded(_ touch: UITouch) {
    holdWork?.cancel()
    guard laserActive else { return }
    let work = DispatchWorkItem { [weak self] in
      guard let self else { return }
      let fade = CABasicAnimation(keyPath: "opacity")
      fade.fromValue = 1
      fade.toValue = 0
      fade.duration = 0.5
      self.laserLayer.opacity = 0
      self.laserLayer.add(fade, forKey: "fade")
    }
    laserFade = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.7, execute: work)
  }

  private func restartHoldTimer() {
    holdWork?.cancel()
    guard snapShapes, isInking else { return }
    let work = DispatchWorkItem { [weak self] in
      guard let self, self.watcher.isTracking else { return }
      self.holdArmed = true
      UISelectionFeedbackGenerator().selectionChanged()
    }
    holdWork = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45, execute: work)
  }

  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
  ) -> Bool {
    true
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

/// Observes touches on the canvas without ever taking them over.
final class TouchWatcher: UIGestureRecognizer {
  var onBegan: ((UITouch) -> Void)?
  var onMoved: ((UITouch) -> Void)?
  var onEnded: ((UITouch) -> Void)?
  private var tracked: UITouch?

  var isTracking: Bool { tracked != nil }

  override init(target: Any?, action: Selector?) {
    super.init(target: target, action: action)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    guard tracked == nil, let touch = touches.first else { return }
    tracked = touch
    onBegan?(touch)
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    guard let touch = tracked, touches.contains(touch) else { return }
    onMoved?(touch)
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    finish(touches)
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    finish(touches)
  }

  private func finish(_ touches: Set<UITouch>) {
    guard let touch = tracked, touches.contains(touch) else { return }
    tracked = nil
    onEnded?(touch)
    state = .failed
  }

  override func reset() {
    super.reset()
    tracked = nil
  }
}

/// Renders its React children (paper, text, stickers…) plus a PencilKit drawing into one PNG.
final class PageSnapshotView: ExpoView {
  func snapshot(drawing: String?, outputUri: String, scale: Double) throws {
    let rect = bounds
    guard rect.width > 0, rect.height > 0 else { throw ExportError.emptyPage }
    let format = UIGraphicsImageRendererFormat()
    format.scale = CGFloat(scale)
    format.opaque = true
    var ink: UIImage?
    if let drawing, let data = Data(base64Encoded: drawing), let d = try? PKDrawing(data: data), !d.strokes.isEmpty {
      UITraitCollection(userInterfaceStyle: .light).performAsCurrent {
        ink = d.image(from: rect, scale: CGFloat(scale))
      }
    }
    let image = UIGraphicsImageRenderer(size: rect.size, format: format).image { ctx in
      UIColor.white.setFill()
      ctx.fill(rect)
      drawHierarchy(in: rect, afterScreenUpdates: true)
      ink?.draw(in: rect)
    }
    guard let png = image.pngData() else { throw ExportError.writeFailed }
    try png.write(to: Exporter.fileURL(outputUri))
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
