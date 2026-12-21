/**
 * Compares a results file from `measure.mjs` with `budgets.json`.
 * Usage: node scripts/perf/check-budgets.mjs results.json [budgets.json]
 * Exits 1 when any measured p95 is over its budget, or a budgeted size or
 * metric is missing from the results.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Reads `open.panelReadyMs` style paths out of one size's results. */
function p95Of(results, path) {
    const [group, metric] = path.split('.');
    return results?.[group]?.[metric]?.p95;
}

/** Returns one message per budget that is exceeded or cannot be checked. */
export function checkBudgets(results, budgets) {
    const failures = [];
    for (const [size, limits] of Object.entries(budgets)) {
        const measured = results[size];
        if (!measured) {
            failures.push(`${size} components: no results`);
            continue;
        }
        for (const [path, limit] of Object.entries(limits)) {
            const value = p95Of(measured, path);
            if (typeof value !== 'number' || !Number.isFinite(value))
                failures.push(`${size} components: ${path} was not measured`);
            else if (value > limit)
                failures.push(
                    `${size} components: ${path} p95 ${value} is over the ${limit} budget`
                );
        }
    }
    return failures;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
    const [resultsPath, budgetsPath] = process.argv.slice(2);
    if (!resultsPath) {
        console.error('Usage: check-budgets.mjs results.json [budgets.json]');
        process.exit(2);
    }
    const results = JSON.parse(readFileSync(resultsPath, 'utf8')).results;
    const { budgets } = JSON.parse(
        readFileSync(
            budgetsPath ?? new URL('./budgets.json', import.meta.url),
            'utf8'
        )
    );
    const failures = checkBudgets(results, budgets);
    if (failures.length) {
        for (const failure of failures) console.error(failure);
        process.exit(1);
    }
    console.log(
        `Performance within budget for ${Object.keys(budgets).join(', ')} components.`
    );
}
