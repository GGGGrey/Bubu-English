// Send ~85 ms of mono sound at a time to the local recognizer, never to speakers.
class BubuMic extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frame = new Float32Array(4096)
    this.at = 0
  }
  process(inputs) {
    const channel = inputs[0]?.[0]
    if (channel) {
      for (let i = 0; i < channel.length; i++) {
        this.frame[this.at++] = Math.max(-1, Math.min(1, channel[i] || 0))
        if (this.at === this.frame.length) {
          this.port.postMessage(this.frame, [this.frame.buffer])
          this.frame = new Float32Array(4096)
          this.at = 0
        }
      }
    }
    return true
  }
}
registerProcessor('bubu-mic', BubuMic)
