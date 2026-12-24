/** A value that chases its goal without jerks: it keeps its own speed between frames. */
export class SmoothValue {
  value = 0;
  private velocity = 0;

  jumpTo(value: number) {
    this.value = value;
    this.velocity = 0;
  }

  /** `time` is roughly how many seconds the value lags behind a steadily moving goal. */
  chase(goal: number, time: number, dt: number) {
    if (dt <= 0) return this.value;
    const omega = 2 / Math.max(time, 1e-4);
    const x = omega * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const gap = this.value - goal;
    const push = (this.velocity + omega * gap) * dt;
    this.velocity = (this.velocity - omega * push) * decay;
    this.value = goal + (gap + push) * decay;
    return this.value;
  }
}

export const easing = (dt: number, time: number) => 1 - Math.exp(-dt / time);
