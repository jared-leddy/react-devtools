import assert from 'node:assert/strict';
import test from 'node:test';
import {
    expandVariantGroups,
    extractTemplateClasses,
    translateAttribute,
    translateToken
} from './uno-to-tailwind.mjs';

test('translates numeric shorthands and opacity', () => {
    assert.equal(translateToken('p2'), 'p-2');
    assert.equal(translateToken('op65'), 'opacity-65');
    assert.equal(translateToken('hover:op-100'), 'hover:opacity-100');
});

test('translates hex colors, important and ratios', () => {
    assert.equal(translateToken('dark:bg-#121212'), 'dark:bg-[#121212]');
    assert.equal(translateToken('!text-primary-600'), 'text-primary-600!');
    assert.equal(translateToken('bg-gray:5'), 'bg-gray/5');
});

test('maps shortcut name collisions and $ui prefix', () => {
    assert.equal(translateToken('text-base'), 'text-base-color');
    assert.equal(translateToken('$ui-z-max-override'), 'ui-z-max-override');
    assert.equal(translateToken('of-hidden'), 'overflow-hidden');
});

test('expands variant groups', () => {
    assert.deepEqual(expandVariantGroups('hover:(bg-active op-100) w-full'), [
        'hover:bg-active',
        'hover:op-100',
        'w-full'
    ]);
});

test('translates attributify values', () => {
    assert.deepEqual(translateAttribute('border', 'r base'), [
        'border-r',
        'border-base'
    ]);
    assert.deepEqual(translateAttribute('flex', '~ col items-start'), [
        'flex',
        'flex-col',
        'items-start'
    ]);
});

test('extracts classes from a template', () => {
    const { classes } = extractTemplateClasses(
        '<div border="r base" class="bg-base of-hidden" p2 h-full></div>'
    );
    assert.ok(classes.includes('border-r'));
    assert.ok(classes.includes('overflow-hidden'));
    assert.ok(classes.includes('p-2'));
});
