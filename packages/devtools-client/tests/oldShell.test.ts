import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
    });
}

describe('retired shell', () => {
    it('keeps the hand-made shell strings out of production code', () => {
        const forbidden = [
            'Tree filter',
            'Component tree',
            'ComponentGroup0',
            '<h1'
        ];
        const offenders = walk(join(__dirname, '../src'))
            .filter((file) => /\.(tsx?|css)$/.test(file))
            .flatMap((file) => {
                const text = readFileSync(file, 'utf8');
                return forbidden
                    .filter((needle) => text.includes(needle))
                    .map((needle) => `${file}: ${needle}`);
            });
        expect(offenders).toEqual([]);
    });
});
