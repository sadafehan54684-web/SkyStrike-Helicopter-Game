// Moving-average FPS (1 s window) plus worst-frame readout (2 s window).
export class FpsMeter {
  constructor() {
    this.samples = []; // {t, dt}
    this.t = 0;
  }
  push(dt) {
    this.t += dt;
    this.samples.push({ t: this.t, dt });
    while (this.samples.length && this.t - this.samples[0].t > 2) this.samples.shift();
  }
  get avg() {
    let sum = 0, n = 0;
    for (let i = this.samples.length - 1; i >= 0 && this.t - this.samples[i].t <= 1; i--) {
      sum += this.samples[i].dt; n++;
    }
    return n && sum > 0 ? n / sum : 0;
  }
  get min() {
    let worst = 0;
    for (const s of this.samples) if (s.dt > worst) worst = s.dt;
    return worst > 0 ? 1 / worst : 0;
  }
  reset() { this.samples.length = 0; }
}
