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
 * Searches for a component and selects it. The search lists the match at the
 * top level, so nothing has to be opened first.
 */
export async function selectComponent(client: Client, name: string) {
    await client.getByPlaceholder('Find components...').fill(name);
    // The search is applied a moment after typing: then only the match is left.
    await expect(
        rows(client).filter({ hasText: 'AssetExplorerFixtures' })
    ).toHaveCount(0);
    const match = rows(client).filter({ hasText: name }).first();
    await expect(match).toBeVisible();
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
