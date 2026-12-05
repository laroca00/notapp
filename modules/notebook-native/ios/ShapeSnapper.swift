import PencilKit
import UIKit

/// Turns a hand-drawn stroke into a clean shape: line, polyline, triangle,
/// rectangle, polygon, circle or ellipse. Returns nil when nothing fits well.
enum ShapeSnapper {
  enum Shape {
    case line(CGPoint, CGPoint)
    case polyline([CGPoint], closed: Bool)
    case ellipse(CGRect)
  }

  static func snap(_ stroke: PKStroke) -> PKStroke? {
    let samples = Array(stroke.path.interpolatedPoints(by: .distance(2)))
    guard samples.count >= 6 else { return nil }
    let points = samples.map { $0.location.applying(stroke.transform) }
    guard let shape = recognize(points) else { return nil }
    let outline = outlinePoints(shape)
    guard outline.count >= 2 else { return nil }

    let ref = samples[samples.count / 2]
    var t: TimeInterval = 0
    let controls = outline.map { p -> PKStrokePoint in
      t += 0.004
      return PKStrokePoint(
        location: p,
        timeOffset: t,
        size: ref.size,
        opacity: ref.opacity,
        force: ref.force,
        azimuth: ref.azimuth,
        altitude: ref.altitude
      )
    }
    let path = PKStrokePath(controlPoints: controls, creationDate: stroke.path.creationDate)
    return PKStroke(ink: stroke.ink, path: path, transform: .identity, mask: nil)
  }

  // MARK: Recognition

  static func recognize(_ p: [CGPoint]) -> Shape? {
    let box = bounds(of: p)
    let diag = hypot(box.width, box.height)
    guard diag > 16, let first = p.first, let last = p.last else { return nil }
    let length = pathLength(p)
    let closed = distance(first, last) < max(diag * 0.22, 18) && length > diag * 1.6

    if !closed {
      let span = distance(first, last)
      if maxDeviation(p, from: first, to: last) < max(span * 0.07, 5) {
        return .line(first, snapAngle(from: first, to: last))
      }
      let corners = cleaned(rdp(p, epsilon: diag * 0.05), closed: false, minEdge: diag * 0.08)
      if corners.count >= 3 && corners.count <= 5 { return .polyline(corners, closed: false) }
      return nil
    }

    // Circle / ellipse: every point sits near the ellipse inscribed in the bounding box.
    let c = CGPoint(x: box.midX, y: box.midY)
    let rx = box.width / 2
    let ry = box.height / 2
    if rx > 4 && ry > 4 {
      var err: CGFloat = 0
      for q in p {
        let dx = (q.x - c.x) / rx
        let dy = (q.y - c.y) / ry
        err += abs(sqrt(dx * dx + dy * dy) - 1)
      }
      err /= CGFloat(p.count)
      if err < 0.085 {
        if abs(rx - ry) / max(rx, ry) < 0.12 {
          let r = (rx + ry) / 2
          return .ellipse(CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2))
        }
        return .ellipse(box)
      }
    }

    var corners = cleaned(closedRdp(p, epsilon: diag * 0.06), closed: true, minEdge: diag * 0.1)
    guard corners.count >= 3 && corners.count <= 8 else { return nil }
    if corners.count == 4 && isRectangular(corners) && isAxisAligned(corners) {
      let b = bounds(of: corners)
      corners = [
        CGPoint(x: b.minX, y: b.minY),
        CGPoint(x: b.maxX, y: b.minY),
        CGPoint(x: b.maxX, y: b.maxY),
        CGPoint(x: b.minX, y: b.maxY),
      ]
    }
    return .polyline(corners, closed: true)
  }

  // MARK: Outline

  static func outlinePoints(_ shape: Shape) -> [CGPoint] {
    switch shape {
    case let .line(a, b):
      return corner(a) + sampled(a, b) + corner(b)
    case let .polyline(corners, closed):
      var out: [CGPoint] = []
      let ring = closed ? corners + [corners[0]] : corners
      for i in 0..<(ring.count - 1) {
        out += corner(ring[i])
        out += sampled(ring[i], ring[i + 1])
      }
      out += corner(ring[ring.count - 1])
      return out
    case let .ellipse(rect):
      let rx = rect.width / 2
      let ry = rect.height / 2
      let perimeter = 2 * CGFloat.pi * sqrt((rx * rx + ry * ry) / 2)
      let n = max(48, Int(perimeter / 3))
      // A little overlap so the ends meet without a gap.
      return (0...(n + 3)).map { i in
        let a = CGFloat(i) / CGFloat(n) * 2 * .pi - .pi / 2
        return CGPoint(x: rect.midX + rx * cos(a), y: rect.midY + ry * sin(a))
      }
    }
  }

  /// The B-spline passes through a control point only when it is repeated.
  private static func corner(_ p: CGPoint) -> [CGPoint] { [p, p, p] }

  private static func sampled(_ a: CGPoint, _ b: CGPoint) -> [CGPoint] {
    let d = distance(a, b)
    let n = max(1, Int(d / 3))
    return (1..<n).map { i in
      let t = CGFloat(i) / CGFloat(n)
      return CGPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t)
    }
  }

  // MARK: Geometry

  static func distance(_ a: CGPoint, _ b: CGPoint) -> CGFloat { hypot(a.x - b.x, a.y - b.y) }

  static func bounds(of p: [CGPoint]) -> CGRect {
    var minX = CGFloat.greatestFiniteMagnitude, minY = CGFloat.greatestFiniteMagnitude
    var maxX = -CGFloat.greatestFiniteMagnitude, maxY = -CGFloat.greatestFiniteMagnitude
    for q in p {
      minX = min(minX, q.x); minY = min(minY, q.y)
      maxX = max(maxX, q.x); maxY = max(maxY, q.y)
    }
    return CGRect(x: minX, y: minY, width: maxX - minX, height: maxY - minY)
  }

  static func pathLength(_ p: [CGPoint]) -> CGFloat {
    var total: CGFloat = 0
    for i in 1..<p.count { total += distance(p[i - 1], p[i]) }
    return total
  }

  static func pointToSegment(_ q: CGPoint, _ a: CGPoint, _ b: CGPoint) -> CGFloat {
    let dx = b.x - a.x, dy = b.y - a.y
    let len2 = dx * dx + dy * dy
    if len2 == 0 { return distance(q, a) }
    let t = max(0, min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / len2))
    return distance(q, CGPoint(x: a.x + t * dx, y: a.y + t * dy))
  }

  static func maxDeviation(_ p: [CGPoint], from a: CGPoint, to b: CGPoint) -> CGFloat {
    p.reduce(CGFloat(0)) { max($0, pointToSegment($1, a, b)) }
  }

  /// Snaps nearly horizontal / vertical / diagonal lines to the exact angle.
  static func snapAngle(from a: CGPoint, to b: CGPoint) -> CGPoint {
    let len = distance(a, b)
    let angle = atan2(b.y - a.y, b.x - a.x)
    let step = CGFloat.pi / 4
    let target = (angle / step).rounded() * step
    guard abs(angle - target) < (5 * .pi / 180) else { return b }
    return CGPoint(x: a.x + len * cos(target), y: a.y + len * sin(target))
  }

  /// Ramer–Douglas–Peucker simplification.
  static func rdp(_ p: [CGPoint], epsilon: CGFloat) -> [CGPoint] {
    guard p.count > 2 else { return p }
    var index = 0
    var dmax: CGFloat = 0
    for i in 1..<(p.count - 1) {
      let d = pointToSegment(p[i], p[0], p[p.count - 1])
      if d > dmax { dmax = d; index = i }
    }
    if dmax > epsilon {
      let left = rdp(Array(p[0...index]), epsilon: epsilon)
      let right = rdp(Array(p[index...]), epsilon: epsilon)
      return Array(left.dropLast()) + right
    }
    return [p[0], p[p.count - 1]]
  }

  /// RDP for a closed loop: split at the point farthest from the start.
  static func closedRdp(_ p: [CGPoint], epsilon: CGFloat) -> [CGPoint] {
    guard p.count > 3 else { return p }
    var far = 0
    var dmax: CGFloat = 0
    for (i, q) in p.enumerated() {
      let d = distance(q, p[0])
      if d > dmax { dmax = d; far = i }
    }
    let a = rdp(Array(p[0...far]), epsilon: epsilon)
    let b = rdp(Array(p[far...]), epsilon: epsilon)
    var ring = Array(a.dropLast()) + b
    // The loop's end lands near its start; keep one of them.
    if ring.count > 1 && distance(ring[0], ring[ring.count - 1]) < epsilon * 2 { ring.removeLast() }
    return ring
  }

  /// Merges vertices that are too close and drops ones on a nearly straight edge.
  static func cleaned(_ input: [CGPoint], closed: Bool, minEdge: CGFloat) -> [CGPoint] {
    var p = input
    var changed = true
    while changed && p.count > 2 {
      changed = false
      let count = p.count
      for i in 0..<count {
        let lo = closed ? 0 : 1
        let hi = closed ? count : count - 1
        guard i >= lo && i < hi else { continue }
        let prev = p[(i - 1 + count) % count]
        let cur = p[i]
        let next = p[(i + 1) % count]
        let v1 = CGVector(dx: cur.x - prev.x, dy: cur.y - prev.y)
        let v2 = CGVector(dx: next.x - cur.x, dy: next.y - cur.y)
        let l1 = hypot(v1.dx, v1.dy), l2 = hypot(v2.dx, v2.dy)
        let turn = (l1 > 0 && l2 > 0) ? acos(max(-1, min(1, (v1.dx * v2.dx + v1.dy * v2.dy) / (l1 * l2)))) : 0
        if l1 < minEdge * 0.5 || turn < (22 * .pi / 180) {
          p.remove(at: i)
          changed = true
          break
        }
      }
    }
    return p
  }

  static func isRectangular(_ c: [CGPoint]) -> Bool {
    for i in 0..<4 {
      let a = c[(i + 3) % 4], b = c[i], d = c[(i + 1) % 4]
      let v1 = CGVector(dx: a.x - b.x, dy: a.y - b.y)
      let v2 = CGVector(dx: d.x - b.x, dy: d.y - b.y)
      let l = hypot(v1.dx, v1.dy) * hypot(v2.dx, v2.dy)
      guard l > 0 else { return false }
      let angle = acos(max(-1, min(1, (v1.dx * v2.dx + v1.dy * v2.dy) / l))) * 180 / .pi
      if abs(angle - 90) > 20 { return false }
    }
    return true
  }

  static func isAxisAligned(_ c: [CGPoint]) -> Bool {
    let angle = abs(atan2(c[1].y - c[0].y, c[1].x - c[0].x) * 180 / .pi)
    let m = angle.truncatingRemainder(dividingBy: 90)
    return m < 12 || m > 78
  }
}

/// Splits a stroke into dashes or dots that follow the original path.
enum Dasher {
  static func dash(_ stroke: PKStroke, style: String) -> [PKStroke] {
    let pts = Array(stroke.path.interpolatedPoints(by: .distance(1)))
    guard pts.count > 2 else { return [stroke] }
    let w = max(1, pts[pts.count / 2].size.width)
    let dotted = style == "dotted"
    let on = dotted ? max(1, w * 0.5) : max(6, w * 3)
    let off = dotted ? max(4, w * 1.8) : max(5, w * 2)

    var result: [PKStroke] = []
    var segment: [PKStrokePoint] = []
    var drawing = true
    var run: CGFloat = 0

    func flush() {
      guard !segment.isEmpty else { return }
      var controls = segment
      // Very short dashes need extra control points to render as a dot.
      while controls.count < 4 { controls.append(controls[controls.count - 1]) }
      let path = PKStrokePath(controlPoints: controls, creationDate: stroke.path.creationDate)
      result.append(PKStroke(ink: stroke.ink, path: path, transform: stroke.transform, mask: nil))
      segment = []
    }

    for i in 0..<pts.count {
      if i > 0 { run += ShapeSnapper.distance(pts[i - 1].location, pts[i].location) }
      if drawing {
        segment.append(pts[i])
        if run >= on {
          flush()
          drawing = false
          run = 0
        }
      } else if run >= off {
        drawing = true
        run = 0
        segment = [pts[i]]
      }
    }
    flush()
    return result.isEmpty ? [stroke] : result
  }
}
