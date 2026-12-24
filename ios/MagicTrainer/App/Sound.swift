import AVFoundation
import UIKit

/// Short synthesised tones, the same notes as the web app. They follow the silent switch.
@MainActor
enum Sound {
    enum Cue { case good, bad, done }
    private static var players: [Cue: AVAudioPlayer] = [:]

    static func play(_ cue: Cue) {
        if players[cue] == nil {
            try? AVAudioSession.sharedInstance().setCategory(.ambient)
            let notes: [Double] = switch cue { case .good: [660, 880]; case .bad: [220, 175]; case .done: [523, 659, 784] }
            players[cue] = try? AVAudioPlayer(data: wav(notes))
        }
        players[cue]?.currentTime = 0
        players[cue]?.play()
    }

    private static func wav(_ notes: [Double]) -> Data {
        let rate = 44_100.0, gap = 0.09, length = 0.2
        var mix = [Double](repeating: 0, count: Int((gap * Double(notes.count - 1) + length) * rate))
        for (i, f) in notes.enumerated() {
            for n in 0..<Int(length * rate) {
                let t = Double(n) / rate
                mix[Int(Double(i) * gap * rate) + n] += sin(2 * .pi * f * t) * min(1, t / 0.008) * exp(-t * 22) * 0.35
            }
        }
        var d = Data()
        func put<T: FixedWidthInteger>(_ v: T) { withUnsafeBytes(of: v.littleEndian) { d.append(contentsOf: $0) } }
        let bytes = UInt32(mix.count * 2)
        d.append(Data("RIFF".utf8)); put(36 + bytes); d.append(Data("WAVEfmt ".utf8))
        put(UInt32(16)); put(UInt16(1)); put(UInt16(1)); put(UInt32(rate)); put(UInt32(rate * 2)); put(UInt16(2)); put(UInt16(16))
        d.append(Data("data".utf8)); put(bytes)
        for s in mix { put(Int16(max(-1, min(1, s)) * 32_000)) }
        return d
    }
}
