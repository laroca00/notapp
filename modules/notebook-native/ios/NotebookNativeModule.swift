import ExpoModulesCore

public class NotebookNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NotebookNative")

    Events("onAssistantText")

    AsyncFunction("recognizeDrawingText") { (drawing: String) -> String in
      try TextRecognizer.recognize(drawingBase64: drawing)
    }

    AsyncFunction("recognizeImageText") { (uri: String) -> String in
      try TextRecognizer.recognize(imageUri: uri)
    }

    AsyncFunction("liftSubject") { (imageUri: String, outputUri: String) -> [String: Double] in
      try StickerMaker.liftSubject(imageUri: imageUri, outputUri: outputUri)
    }

    AsyncFunction("drawingToSticker") { (drawing: String, outputUri: String) -> [String: Double] in
      try StickerMaker.drawingToSticker(drawingBase64: drawing, outputUri: outputUri)
    }

    Function("assistantAvailability") { () -> [String: Any] in
      Assistant.availability()
    }

    Function("resetAssistant") { (conversationId: String) in
      Assistant.resetConversation(conversationId)
    }

    AsyncFunction("askAssistant") { (conversationId: String, requestId: String, prompt: String) async throws -> String in
      try await Assistant.ask(conversationId: conversationId, prompt: prompt) { [weak self] text in
        self?.sendEvent("onAssistantText", ["requestId": requestId, "text": text])
      }
    }

    // MARK: Lock

    Function("sha256") { (text: String) -> String in
      Security.sha256(text)
    }

    Function("biometryType") { () -> String in
      Security.biometryType()
    }

    AsyncFunction("authenticate") { (reason: String, promise: Promise) in
      Security.authenticate(reason: reason) { result in promise.resolve(result) }
    }

    // MARK: Import / export

    AsyncFunction("makePdf") { (images: [String], outputUri: String, pageWidth: Double) in
      try Exporter.makePdf(images: images, outputUri: outputUri, pageWidth: pageWidth)
    }

    AsyncFunction("pdfToImages") { (uri: String, outputDir: String, width: Double) -> [[String: Any]] in
      try Exporter.pdfToImages(uri: uri, outputDir: outputDir, width: width)
    }

    AsyncFunction("drawingImage") { (drawing: String, outputUri: String, width: Double, height: Double, scale: Double) in
      try Exporter.drawingImage(drawing: drawing, outputUri: outputUri, width: width, height: height, scale: scale)
    }

    AsyncFunction("readZipEntry") { (uri: String, entry: String) -> String in
      try Exporter.readZipEntry(uri: uri, entry: entry)
    }

    // The first view is the module's default view (PencilCanvas in JS).
    View(PencilCanvasView.self) {
      Events("onDrawingChange", "onPencilAction")

      Prop("page") { (view: PencilCanvasView, page: [String: Any]) in
        let key = page["key"] as? String ?? ""
        let drawing = page["drawing"] as? String
        view.setPage(key: key, drawing: drawing)
      }

      Prop("pageSize") { (view: PencilCanvasView, size: [String: Double]) in
        view.setPageSize(width: size["width"] ?? 820, height: size["height"] ?? 1160)
      }

      Prop("tool") { (view: PencilCanvasView, tool: [String: Any]) in
        view.setTool(
          kind: tool["kind"] as? String ?? "pen",
          color: tool["color"] as? String ?? "#000000",
          width: (tool["width"] as? NSNumber)?.doubleValue ?? 3,
          dash: tool["dash"] as? String ?? "solid",
          snap: tool["snap"] as? Bool ?? true
        )
      }

      Prop("fingerDrawing") { (view: PencilCanvasView, enabled: Bool) in
        view.setFingerDrawing(enabled)
      }

      Prop("ruler") { (view: PencilCanvasView, active: Bool) in
        view.setRuler(active)
      }

      AsyncFunction("undo") { (view: PencilCanvasView) in
        view.undo()
      }.runOnQueue(.main)

      AsyncFunction("redo") { (view: PencilCanvasView) in
        view.redo()
      }.runOnQueue(.main)

      AsyncFunction("getDrawing") { (view: PencilCanvasView) -> String in
        view.currentDrawing()
      }.runOnQueue(.main)

      AsyncFunction("inkBounds") { (view: PencilCanvasView) -> [String: Double]? in
        view.inkBounds()
      }.runOnQueue(.main)

      AsyncFunction("transformInk") { (view: PencilCanvasView, matrix: [Double]) in
        view.transformInk(matrix)
      }.runOnQueue(.main)

      AsyncFunction("clearInk") { (view: PencilCanvasView) in
        view.clearInk()
      }.runOnQueue(.main)
    }

    View(PageSnapshotView.self) {
      AsyncFunction("snapshot") { (view: PageSnapshotView, drawing: String?, outputUri: String, scale: Double) in
        try view.snapshot(drawing: drawing, outputUri: outputUri, scale: scale)
      }.runOnQueue(.main)
    }
  }
}
