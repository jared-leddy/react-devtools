import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBudgets } from './check-budgets.mjs';

const measured = (p95) => ({ 1000: { open: { panelReadyMs: { p95 } } } });
const budgets = { 1000: { 'open.panelReadyMs': 100 } };

test('passes when every p95 is within its budget', () => {
    assert.deepEqual(checkBudgets(measured(100), budgets), []);
    assert.deepEqual(checkBudgets(measured(1), budgets), []);
});

test('fails with the size, metric and numbers when over budget', () => {
    assert.deepEqual(checkBudgets(measured(101), budgets), [
        '1000 components: open.panelReadyMs p95 101 is over the 100 budget'
    ]);
});

test('fails for a budgeted size or metric that was not measured', () => {
    assert.deepEqual(checkBudgets({}, budgets), [
        '1000 components: no results'
    ]);
    assert.deepEqual(checkBudgets({ 1000: { open: {} } }, budgets), [
        '1000 components: open.panelReadyMs was not measured'
    ]);
    assert.deepEqual(checkBudgets(measured(null), budgets), [
        '1000 components: open.panelReadyMs was not measured'
    ]);
});

test('the command line exits by whether the budgets hold', (context) => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'budgets-'));
    context.after(() => rmSync(directory, { recursive: true }));
    const write = (name, data) => {
        const file = path.join(directory, name);
        writeFileSync(file, JSON.stringify(data));

        return file;
    };
    const run = (...args) =>
        spawnSync(
            process.execPath,
            ['scripts/perf/check-budgets.mjs', ...args],
            { encoding: 'utf8' }
        ).status;
    const limits = write('budgets.json', { budgets });

    assert.equal(run(write('ok.json', { results: measured(1) }), limits), 0);
    assert.equal(
        run(write('slow.json', { results: measured(101) }), limits),
        1
    );
    assert.equal(run(write('empty.json', { results: {} })), 1);
    assert.equal(run(), 2);
});
