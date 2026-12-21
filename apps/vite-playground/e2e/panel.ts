/** What a person can reach in the DevTools client, inside or outside a frame. */
import { expect, type Page, type FrameLocator } from '@playwright/test';

export type Client = FrameLocator | Page;

export const open = (client: Client, title: string) =>
    client.locator(`a[aria-label="${title}"]`).click();

/** Rows of the Components tree. */
export const rows = (client: Client) =>
    client.locator('.group.cursor-pointer .font-data-field');

export const selectedRow = (client: Client) =>
    client.locator('.group.active .font-data-field');

/** One `key: value` row of the state viewer. */
export const field = (client: Client, key: string) =>
    client.locator('div.font-data-field').filter({
        has: client.locator(':scope > span.whitespace-nowrap', {
            hasText: key
        })
    });

/**
 * Searches for a component and selects it. The search leaves a match inside its
 * collapsed parents, so they are opened the way a person would open them.
 */
export async function selectComponent(client: Client, name: string) {
    await client.getByPlaceholder('Find components...').fill(name);
    const match = rows(client).filter({ hasText: name }).first();
    // The search is applied a moment after typing: then only one branch is left.
    await expect(
        rows(client).filter({ hasText: 'AssetExplorerFixtures' })
    ).toHaveCount(0);
    for (let depth = 0; depth < 8 && !(await match.isVisible()); depth++)
        await rows(client).last().dblclick();
    await match.click();
    await expect(selectedRow(client)).toContainText(name);
}

export async function openAsset(client: Client, name: string) {
    await open(client, 'Assets');
    await client.getByPlaceholder('Search...').fill(name);
    await client.getByRole('button', { name }).first().click();
    await expect(client.locator(`img[alt$="${name}"]`).last()).toBeVisible();
}

export async function selectModule(client: Client, name: string) {
    await open(client, 'Graph');
    await client.getByPlaceholder('Search modules...').fill(name);
    await client
        .locator('g[data-node-id]')
        .filter({ hasText: `${name}.tsx` })
        .click();
    await expect(client.getByTitle('Copy name')).toBeVisible();
}
