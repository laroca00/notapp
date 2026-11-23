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

    View(PencilCanvasView.self) {
      Events("onDrawingChange", "onPencilAction")

      Prop("page") { (view: PencilCanvasView, page: [String: Any]) in
        let key = page["key"] as? String ?? ""
        let drawing = page["drawing"] as? String
        view.setPage(key: key, drawing: drawing)
      }

      Prop("tool") { (view: PencilCanvasView, tool: [String: Any]) in
        view.setTool(
          kind: tool["kind"] as? String ?? "pen",
          color: tool["color"] as? String ?? "#000000",
          width: (tool["width"] as? NSNumber)?.doubleValue ?? 3
        )
      }

      Prop("fingerDrawing") { (view: PencilCanvasView, enabled: Bool) in
        view.setFingerDrawing(enabled)
      }

      AsyncFunction("undo") { (view: PencilCanvasView) in
        view.undo()
      }

      AsyncFunction("redo") { (view: PencilCanvasView) in
        view.redo()
      }

      AsyncFunction("getDrawing") { (view: PencilCanvasView) -> String in
        view.currentDrawing()
      }
    }
  }
}
