export class TimeSystem {
  private readonly fixedStepSeconds: number;
  private readonly maxFrameDeltaSeconds: number;
  private accumulator = 0;
  private totalElapsedSeconds = 0;
  private simulationTick = 0;
  private paused = false;

  constructor(fixedStepHz = 60, maxFrameDeltaSeconds = 0.05) {
    this.fixedStepSeconds = 1 / Math.max(1, fixedStepHz);
    this.maxFrameDeltaSeconds = maxFrameDeltaSeconds;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getFixedStepSeconds(): number {
    return this.fixedStepSeconds;
  }

  getTotalElapsedSeconds(): number {
    return this.totalElapsedSeconds;
  }

  getSimulationTick(): number {
    return this.simulationTick;
  }

  /**
   * Advances elapsed time and invokes fixed-timestep simulation callbacks when unpaused.
   */
  advance(rawDeltaMs: number, onFixedStep: (dtSeconds: number, tick: number) => void): number {
    const dt = Math.min(this.maxFrameDeltaSeconds, Math.max(0, rawDeltaMs / 1000));
    this.totalElapsedSeconds += dt;
    if (this.paused) {
      return dt;
    }

    this.accumulator += dt;
    let steps = 0;
    const maxSubSteps = 4;
    while (this.accumulator >= this.fixedStepSeconds && steps < maxSubSteps) {
      this.accumulator -= this.fixedStepSeconds;
      this.simulationTick += 1;
      steps += 1;
      onFixedStep(this.fixedStepSeconds, this.simulationTick);
    }

    if (steps >= maxSubSteps) {
      this.accumulator = 0;
    }
    return dt;
  }
}
