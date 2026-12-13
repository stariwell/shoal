export interface LogEntry {
  ts: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  scope: string;
  message: string;
}

const LOG_BUFFER: LogEntry[] = [];
const MAX_LOGS = 200;

export function logClient(level: LogEntry['level'], scope: string, message: string, reportToServer = false): void {
  const entry: LogEntry = {
    ts: new Date().toISOString(),
    level,
    scope,
    message,
  };
  LOG_BUFFER.push(entry);
  if (LOG_BUFFER.length > MAX_LOGS) LOG_BUFFER.shift();

  if (level === 'ERROR') {
    console.error(`[${scope}]`, message);
  } else if (level === 'WARN') {
    console.warn(`[${scope}]`, message);
  }

  if (reportToServer && typeof fetch === 'function' && typeof navigator !== 'undefined' && navigator.onLine) {
    fetch('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level, message: `[${scope}] ${message}` }),
    }).catch(() => {});
  }
}

export function getRecentLogs(): LogEntry[] {
  return [...LOG_BUFFER];
}
