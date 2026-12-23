import process from 'node:process';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { gotoPage, openClient } from './targets.mjs';
import { viewport } from './pages.mjs';

/**
 * Usage: node scripts/parity/style-probe.mjs <vue-url> <react-url> [out.md]
 * Opens both clients at the reference size and compares computed styles and
 * boxes of the nodes the owner's references pin down (rail width, row height,
 * base background, tree indent, filter input, tab icons). `accent` probes are
 * allowed to differ: the React client uses the React logo blue, not Vue green.
 */
const [vueUrl, reactUrl, out] = process.argv.slice(2);
if (!vueUrl || !reactUrl) {
    throw new Error('Usage: style-probe.mjs <vue-url> <react-url> [out.md]');
}

const box = ['width', 'height'];
const text = ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'color'];
const probes = [
    {
        page: '/overview',
        name: 'page background',
        props: ['backgroundColor'],
        select: 'body',
        climb: () =>
            globalThis.document
                .elementsFromPoint(1000, 780)
                .find(
                    (node) =>
                        !/, 0\)$/.test(
                            globalThis.getComputedStyle(node).backgroundColor
                        )
                ) ?? globalThis.document.body,
        type: 'exact'
    },
    {
        page: '/overview',
        name: 'rail link (Overview)',
        props: box,
        select: 'a[href="/overview"]',
        type: 'exact'
    },
    {
        page: '/overview',
        name: 'rail container',
        props: [
            'width',
            'borderRightWidth',
            'borderRightColor',
            'backgroundColor'
        ],
        select: 'a[href="/overview"]',
        climb: (el) => {
            let node = el;
            while (
                node.parentElement &&
                node.getBoundingClientRect().height < 700
            )
                node = node.parentElement;
            return node;
        },
        type: 'exact'
    },
    {
        page: '/components',
        name: 'tree filter input',
        props: [...box, ...text, 'backgroundColor', 'borderTopColor'],
        select: 'input[placeholder="Find components..."]',
        type: 'exact'
    },
    {
        page: '/components',
        name: 'selected tree row',
        props: [...box, 'color'],
        select: '.group.cursor-pointer',
        type: 'accent'
    },
    {
        page: '/components',
        name: 'tree row (second)',
        props: [...box, 'fontFamily', 'fontSize', 'paddingLeft'],
        select: '.group.cursor-pointer >> nth=1',
        type: 'exact'
    },
    {
        page: '/settings',
        name: 'settings title',
        props: text,
        select: 'text=DevTools Settings',
        type: 'exact'
    }
];

async function measure(client, probe) {
    const locator = client.locator(probe.select).first();
    await locator.waitFor({ state: 'attached', timeout: 8000 });
    return locator.evaluate(
        (el, { climbSource, props }) => {
            const target = climbSource
                ? new Function(`return (${climbSource})`)()(el)
                : el;
            const style = globalThis.getComputedStyle(target);
            const rect = target.getBoundingClientRect();
            const result = {};
            for (const prop of props) {
                result[prop] =
                    prop === 'width'
                        ? `${Math.round(rect.width * 10) / 10}px`
                        : prop === 'height'
                          ? `${Math.round(rect.height * 10) / 10}px`
                          : style[prop];
            }
            return result;
        },
        { climbSource: probe.climb?.toString(), props: probe.props }
    );
}

async function run(target, url) {
    const browser = await chromium.launch();
    const context = await browser.newContext({ colorScheme: 'dark', viewport });
    const page = await context.newPage();
    const results = {};
    try {
        await page.goto(url, { waitUntil: 'load' });
        const client = await openClient(context, page, target);
        for (const probe of probes) {
            try {
                await gotoPage(client, probe.page);
                results[probe.name] = await measure(client, probe);
            } catch (error) {
                results[probe.name] = {
                    error: String(error.message).split('\n')[0]
                };
            }
        }
    } finally {
        await browser.close();
    }
    return results;
}

/** Sub-pixel layout noise (scrollbars, rounding) is not a difference. */
function withinHalfPixel(a, b) {
    const x = /^(-?[\d.]+)px$/.exec(a ?? '');
    const y = /^(-?[\d.]+)px$/.exec(b ?? '');
    return Boolean(x && y && Math.abs(Number(x[1]) - Number(y[1])) <= 0.5);
}

const vue = await run('vue', vueUrl);
const react = await run('react', reactUrl);
const lines = [
    '# Computed-style probes',
    '',
    'Generated by `node scripts/parity/style-probe.mjs`. Vue 7.3.2 against the React client at 1920x828, dark mode.',
    '',
    '| Probe | Property | Vue | React | Result |',
    '| ----- | -------- | --- | ----- | ------ |'
];
let mismatches = 0;
for (const probe of probes) {
    const a = vue[probe.name];
    const b = react[probe.name];
    for (const prop of probe.props) {
        const av = a?.error ? `error: ${a.error}` : a?.[prop];
        const bv = b?.error ? `error: ${b.error}` : b?.[prop];
        const same = av === bv || withinHalfPixel(av, bv);
        const result = same
            ? 'match'
            : probe.type === 'accent' && prop !== 'height' && prop !== 'width'
              ? 'accent (intended)'
              : 'DIFFERS';
        if (result === 'DIFFERS') mismatches += 1;
        lines.push(
            `| ${probe.name} | ${prop} | \`${av}\` | \`${bv}\` | ${result} |`
        );
    }
}
lines.push('', `${mismatches} differing properties.`, '');
if (out) fs.writeFileSync(out, lines.join('\n'));
else console.log(lines.join('\n'));
