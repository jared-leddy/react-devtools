import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers';

export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls until `probe` returns something truthy; fails with what it last saw. */
export async function until(label, probe, { timeout = 15000 } = {}) {
    const deadline = Date.now() + timeout;
    let last;
    while (Date.now() < deadline) {
        try {
            last = await probe();
            if (last) return last;
        } catch (error) {
            last = error.message;
        }
        await delay(100);
    }
    assert.fail(`${label}: timed out, last saw ${JSON.stringify(last)}`);
}
