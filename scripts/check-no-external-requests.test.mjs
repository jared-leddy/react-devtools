import assert from 'node:assert/strict';
import test from 'node:test';
import { findExternalRequests } from './check-no-external-requests.mjs';

test('flags remote CSS imports, fonts and fetches', () => {
    assert.equal(
        findExternalRequests('a.css', '@import url("https://x.test/a.css");')
            .length > 0,
        true
    );
    assert.equal(
        findExternalRequests(
            'a.css',
            'src:url(https://fonts.gstatic.com/a.woff2)'
        ).length > 0,
        true
    );
    assert.equal(
        findExternalRequests(
            'a.js',
            'fetch("https://api.iconify.design/a.svg")'
        ).length > 0,
        true
    );
    assert.equal(
        findExternalRequests('a.html', '<link href="https://x.test/a.css">')
            .length,
        1
    );
});

test('allows namespaces, links and local assets', () => {
    assert.deepEqual(
        findExternalRequests(
            'a.js',
            'const ns="http://www.w3.org/2000/svg"; "https://react.dev/errors"'
        ),
        []
    );
    assert.deepEqual(
        findExternalRequests('a.css', 'src:url(./font.woff2)'),
        []
    );
    assert.deepEqual(
        findExternalRequests('a.html', '<script src="./a.js"></script>'),
        []
    );
});
