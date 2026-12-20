import assert from 'node:assert/strict';

// Interact with the two real extension frontends; never read or mutate their stores.
export async function verifyNativeCoexistence({
    page,
    ours,
    official,
    capture,
    activate = async () => {}
}) {
    const read = async (evaluate) =>
        evaluate
            ? (
                  await evaluate(
                      `({body:document.body.innerText,values:[...document.querySelectorAll('input')].map(n=>n.value)})`
                  )
              ).result?.result?.value
            : undefined;
    const officialHas = (value, count) =>
        (value?.values.includes('"R10 observed prop"') ||
            value?.body.includes('R10 observed prop')) &&
        (value?.values.includes(String(count)) ||
            new RegExp('State:\\s*' + count + '(?:\\D|$)').test(value?.body));
    const select = async () => {
        if (official) {
            await activate('Components');
            await page.waitForTimeout(500);
            await official(
                `(()=>{const node=[...document.querySelectorAll('[data-testname="ComponentTreeListItem"]')].find(n=>n.textContent.includes('CoexistCounter'));if(!node)throw Error('Official real component missing');for(const type of ['mousedown','mouseup','click'])node.dispatchEvent(new MouseEvent(type,{bubbles:true}));return true;})()`
            );
        }
        if (!ours) return;
        await activate('React');
        await ours(
            `(()=>{[...document.querySelectorAll('a')].find(n=>n.textContent==='Components')?.click();return true;})()`
        );
        await page.waitForTimeout(300);
        await ours(
            `(()=>{const node=[...document.querySelectorAll('.dt-components-tree__node')].find(n=>n.textContent.includes('CoexistCounter'));if(!node)throw Error('Our real component missing');node.click();return true;})()`
        );
    };
    const inspect = async (stage, count) => {
        let result;
        for (let attempt = 0; attempt < 40; attempt++) {
            result = { ours: await read(ours), official: await read(official) };
            if (
                (!ours ||
                    (result.ours?.body.includes('R10 observed prop') &&
                        result.ours.body.includes(`\n${count}`))) &&
                (!official || officialHas(result.official, count))
            )
                break;
            if (stage === 'reloaded') await select();
            await page.waitForTimeout(250);
        }
        console.log('Coexistence stage', stage, JSON.stringify(result));
        await capture(stage);
        if (ours) {
            assert.match(result.ours.body, /CoexistCounter/);
            assert.match(result.ours.body, /R10 observed prop/);
            assert(
                result.ours.body.includes(`\n${count}`),
                'Our selected hook state missing'
            );
            assert(
                !/ComponentGroup|ComponentLeaf/.test(result.ours.body),
                'Fabricated tree'
            );
        }
        if (official)
            assert(
                officialHas(result.official, count),
                'Official selected prop/state missing'
            );
        assert.equal(
            await page.locator('#increment').textContent(),
            `R10 observed prop: ${count}`
        );
        return { stage, count, ...result };
    };
    await select();
    const before = await inspect('selected', 7);
    await page.locator('#increment').click();
    const committed = await inspect('committed', 8);
    await page.reload();
    await page.waitForTimeout(3000);
    await select();
    const reloaded = await inspect('reloaded', 7);
    return { before, committed, reloaded };
}
