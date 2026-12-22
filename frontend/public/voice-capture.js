// RoomWise opens a mono, 16 kHz AudioContext. Keep about 250 ms of audio
// before speech onset so the first consonant of a command isn't clipped.
class VoiceCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(320);
    this.offset = 0;
    this.reset();
    this.port.onmessage = () => this.reset();
  }

  reset() {
    this.paused = false;
    this.frames = [];
    this.voiced = 0;
    this.quiet = 0;
    this.offset = 0;
  }

  process(inputs) {
    const samples = inputs[0]?.[0];
    if (this.paused || !samples) return true;
    for (const sample of samples) {
      this.frame[this.offset++] = Math.max(-32768, Math.min(32767, sample * 32768));
      if (this.offset < this.frame.length) continue;
      this.offset = 0;
      let energy = 0;
      for (const v of this.frame) energy += v * v;
      const loud = energy / this.frame.length > 180 * 180;
      this.frames.push(this.frame.slice());
      if (loud) {
        this.voiced++;
        this.quiet = 0;
      } else {
        this.quiet++;
      }
      if (this.voiced < 6 && this.quiet > 8) {
        this.voiced = 0;
        if (this.frames.length > 12) this.frames.splice(0, this.frames.length - 12);
      }
      if (this.voiced === 6 && loud) this.port.postMessage('speech');
      if (this.frames.length >= 750 || (this.voiced >= 6 && this.quiet >= 38)) {
        const clip = new Int16Array(this.frames.length * this.frame.length);
        this.frames.forEach((f,i) => clip.set(f,i*this.frame.length));
        this.frames = [];
        this.paused = true;
        this.port.postMessage(clip.buffer, [clip.buffer]);
        break;
      }
    }
    return true;
  }
}
registerProcessor('roomwise-voice',VoiceCapture);
