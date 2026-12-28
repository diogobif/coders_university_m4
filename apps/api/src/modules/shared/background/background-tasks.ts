import type { Logger } from "@nestjs/common";
import { describeError } from "../http/api-exception.filter";

/** Work that continues after the response, so that nobody waits for it or learns from its result. */
export class BackgroundTasks {
  private readonly running = new Set<Promise<void>>();

  constructor(private readonly logger: Pick<Logger, "error">) {}

  /** The name goes in the log when the task fails, so it must not contain personal data. */
  run(name: string, task: () => Promise<void>): void {
    const running = this.start(name, task).finally(() => this.running.delete(running));
    this.running.add(running);
  }

  /** Waits for every task, including those that start in the meantime. Never fails. */
  async finish(): Promise<void> {
    while (this.running.size > 0) {
      // eslint-disable-next-line no-await-in-loop -- a task can start another one
      await Promise.all(this.running);
    }
  }

  private async start(name: string, task: () => Promise<void>): Promise<void> {
    // Lets the response go out first.
    await new Promise((resolve) => setImmediate(resolve));
    try {
      await task();
    } catch (error) {
      this.logger.error(`${name} failed: ${describeError(error)}`);
    }
  }
}
