/**
 * Formats elapsed milliseconds to race clock string (00:00:48.73)
 */
export function formatRaceTime(ms: number): string {
  if (ms < 0 || isNaN(ms)) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const hundredths = Math.floor((ms % 1000) / 10);

  const pad = (n: number, z = 2) => n.toString().padStart(z, '0');

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(hundredths)}`;
  }
  return `00:${pad(minutes)}:${pad(seconds)}.${pad(hundredths)}`;
}

/**
 * Formats lap duration seconds to string (8.24s)
 */
export function formatLapTime(seconds: number | null): string {
  if (seconds === null || seconds === undefined || isNaN(seconds)) return '--.--s';
  return `${seconds.toFixed(2)}s`;
}

/**
 * Formats current timestamp to 13:25:48 format
 */
export function formatTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
