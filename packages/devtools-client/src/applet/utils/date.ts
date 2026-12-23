export type TimeFormat = 'default' | 'ms';

/** Port of `formatTime` from applet utils/date.ts. */
export function formatTime(
    timestamp: Date | number | string,
    format?: TimeFormat
): string {
    const date = new Date(timestamp);
    const clock = /\d\d:\d\d:\d\d/.exec(date.toString())?.[0] ?? '';
    return `${clock}${format === 'ms' ? `.${String(date.getMilliseconds()).padStart(3, '0')}` : ''}`;
}
