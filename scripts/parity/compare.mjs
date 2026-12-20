import { Buffer } from 'node:buffer';
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { pages } from './pages.mjs';

/**
 * Usage: node scripts/parity/compare.mjs <vue-dir> <react-dir> <out-dir> [id,id,...]
 * Produces <out-dir>/<id>-side-by-side.png (vue | react | diff) and report.json
 * with the share of differing pixels per page.
 */
const [vueDir, reactDir, out, idList] = process.argv.slice(2);
const ids = idList ? idList.split(',') : pages.map((page) => page.id);
if (!vueDir || !reactDir || !out) {
    throw new Error('Usage: compare.mjs <vue-dir> <react-dir> <out-dir>');
}
fs.mkdirSync(out, { recursive: true });
const THRESHOLD = 24;
const report = [];

async function raw(file) {
    const { data, info } = await sharp(file)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    return { data, ...info };
}

for (const id of ids) {
    const vuePath = path.join(vueDir, `${id}.png`);
    const reactPath = path.join(reactDir, `${id}.png`);
    if (!fs.existsSync(vuePath) || !fs.existsSync(reactPath)) {
        report.push({
            id,
            status: !fs.existsSync(reactPath) ? 'missing-react' : 'missing-vue'
        });
        continue;
    }
    const a = await raw(vuePath);
    const b = await raw(reactPath);
    if (a.width !== b.width || a.height !== b.height) {
        report.push({ id, status: 'size-mismatch' });
        continue;
    }
    const diff = Buffer.alloc(a.data.length);
    let different = 0;
    for (let i = 0; i < a.data.length; i += 4) {
        const delta =
            Math.abs(a.data[i] - b.data[i]) +
            Math.abs(a.data[i + 1] - b.data[i + 1]) +
            Math.abs(a.data[i + 2] - b.data[i + 2]);
        if (delta > THRESHOLD) {
            different++;
            diff[i] = 255;
            diff[i + 3] = 255;
        } else {
            const grey = Math.round(
                (a.data[i] + a.data[i + 1] + a.data[i + 2]) / 3
            );
            diff[i] = diff[i + 1] = diff[i + 2] = grey >> 1;
            diff[i + 3] = 255;
        }
    }
    const { width, height } = a;
    await sharp({
        create: { background: '#000', channels: 4, height, width: width * 3 }
    })
        .composite([
            { input: vuePath, left: 0, top: 0 },
            { input: reactPath, left: width, top: 0 },
            {
                input: diff,
                left: width * 2,
                raw: { channels: 4, height, width },
                top: 0
            }
        ])
        .png()
        .toFile(path.join(out, `${id}-side-by-side.png`));
    report.push({
        differingPixelShare: Number((different / (width * height)).toFixed(4)),
        id,
        status: 'compared'
    });
}
fs.writeFileSync(
    path.join(out, 'report.json'),
    JSON.stringify(report, null, 2)
);
console.table(report);
