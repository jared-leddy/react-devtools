/**
 * Compares a capture with its committed baseline. A baseline is only ever
 * written when asked for, and writing one withdraws its approval.
 */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

/** Channel difference below which two pixels count as the same. */
const PIXEL_TOLERANCE = 24;
/** Share of pixels that may differ before a capture fails. */
export const RATIO_LIMIT = 0.00005;

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const decode = (png) =>
    sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

export function createBaselines(directory, { update = false } = {}) {
    const manifest = path.join(directory, 'approval.json');
    const approvals = existsSync(manifest)
        ? JSON.parse(readFileSync(manifest, 'utf8'))
        : {};

    return {
        /** Names whose current baseline nobody has approved yet. */
        unapproved: (names) =>
            names.filter((name) => !approvals[name]?.approvedBy),
        async compare(name, png, output) {
            const file = path.join(directory, `${name}.png`);
            if (update) {
                mkdirSync(directory, { recursive: true });
                const unchanged =
                    existsSync(file) &&
                    (await difference(readFileSync(file), png)).ratio <=
                        RATIO_LIMIT;
                if (!unchanged) {
                    writeFileSync(file, png);
                    approvals[name] = { approvedBy: null, sha256: sha256(png) };
                    writeFileSync(
                        manifest,
                        `${JSON.stringify(approvals, null, 4)}\n`
                    );
                }

                return unchanged ? 'unchanged' : 'written, awaiting review';
            }
            assert(
                existsSync(file),
                `No baseline ${file}. Run with --update, then review it.`
            );
            const baseline = readFileSync(file);
            assert.equal(
                sha256(baseline),
                approvals[name]?.sha256,
                `${name} was edited without going through --update`
            );
            const { diff, ratio, size } = await difference(baseline, png);
            if (ratio > RATIO_LIMIT) {
                writeFileSync(path.join(output, `${name}-actual.png`), png);
                if (diff)
                    writeFileSync(path.join(output, `${name}-diff.png`), diff);
                assert.fail(
                    `${name} differs from its baseline: ${size ?? `${(ratio * 100).toFixed(3)}% of pixels`}`
                );
            }

            return `${(ratio * 100).toFixed(3)}% of pixels differ`;
        }
    };
}

async function difference(expected, actual) {
    const a = await decode(expected);
    const b = await decode(actual);
    const { height, width } = a.info;
    if (width !== b.info.width || height !== b.info.height)
        return {
            ratio: 1,
            size: `${b.info.width}x${b.info.height}, baseline ${width}x${height}`
        };
    const marked = Buffer.from(a.data);
    let different = 0;
    for (let i = 0; i < a.data.length; i += 4) {
        const delta =
            Math.abs(a.data[i] - b.data[i]) +
            Math.abs(a.data[i + 1] - b.data[i + 1]) +
            Math.abs(a.data[i + 2] - b.data[i + 2]);
        if (delta <= PIXEL_TOLERANCE) continue;
        different++;
        marked.set([255, 0, 255, 255], i);
    }

    return {
        diff: await sharp(marked, { raw: { channels: 4, height, width } })
            .png()
            .toBuffer(),
        ratio: different / (width * height)
    };
}
