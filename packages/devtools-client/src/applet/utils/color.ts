/** Port of applet utils/color.ts: a colour number as a 6-digit hex string. */
export function toHex(color: number): string {
    return color.toString(16).padStart(6, '0');
}
