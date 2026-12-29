export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  timestamp: number;
  level: LogLevel;
  scope: string;
  message: string;
  detail?: string;
}

export class Logger {
  private static readonly MAX_ENTRIES = 100;
  private static readonly entries: LogEntry[] = [];

  static info(scope: string, message: string, detail?: string): void {
    this.push('info', scope, message, detail);
  }

  static warn(scope: string, message: string, detail?: string): void {
    this.push('warn', scope, message, detail);
    console.warn(`[Deepworks:${scope}] ${message}`, detail ?? '');
  }

  static error(scope: string, message: string, err?: unknown): void {
    const detail = err instanceof Error ? `${err.name}: ${err.message}` : err ? String(err) : undefined;
    this.push('error', scope, message, detail);
    console.error(`[Deepworks:${scope}] ${message}`, err ?? '');
  }

  static getRecentEntries(): ReadonlyArray<LogEntry> {
    return this.entries;
  }

  private static push(level: LogLevel, scope: string, message: string, detail?: string): void {
    this.entries.push({
      timestamp: Date.now(),
      level,
      scope,
      message,
      detail,
    });
    if (this.entries.length > this.MAX_ENTRIES) {
      this.entries.shift();
    }
  }
}
