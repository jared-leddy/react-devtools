import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {
    field,
    open,
    openAsset,
    rows,
    selectComponent,
    selectedRow,
    selectModule
} from './panel';

let browserErrors: string[];
test.beforeEach(async ({ page }) => {
    browserErrors = [];
    page.on('pageerror', (error) => {
        browserErrors.push(error.message);
    });
});
test.afterEach(() => {
    expect(browserErrors, 'Uncaught browser errors').toEqual([]);
});

const toggle = (page: Page) =>
    page.getByRole('button', { name: 'Toggle devtools panel' });
const inspector = (page: Page) =>
    page.getByRole('button', { name: 'Toggle component inspector' });
const frame = (page: Page) => page.locator('iframe[title="React DevTools"]');

async function openPanel(page: Page) {
    await page.goto('/');
    await expect(
        page.getByRole('heading', { name: 'React DevTools Vite Playground' })
    ).toBeVisible();
    await toggle(page).click();
    const client = page.frameLocator('iframe[title="React DevTools"]');
    await expect(client.locator('a[aria-label="Components"]')).toBeVisible();
    return client;
}

async function capturePanel(page: Page, testInfo: TestInfo) {
    await testInfo.attach('product-panel', {
        body: await page.screenshot({
            path: testInfo.outputPath('product-panel.png')
        }),
        contentType: 'image/png'
    });
}

test('overlay opens, closes, and reopens with the keyboard shortcut', async ({
    page
}, testInfo) => {
    await openPanel(page);
    await capturePanel(page, testInfo);
    await toggle(page).click();
    await expect(frame(page)).toBeHidden();
    await page.keyboard.press('Alt+Shift+d');
    await expect(frame(page)).toBeVisible();
});

test('connection overview and component tree reflect the inspected page', async ({
    page
}, testInfo) => {
    const client = await openPanel(page);
    await open(client, 'Overview');
    await expect(client.getByText(/^\d+ components$/)).toBeVisible();
    await expect(client.getByText('v19.1.1')).toBeVisible();
    await open(client, 'Components');
    await expect(
        rows(client).filter({ hasText: 'VitePlaygroundApp' })
    ).toHaveCount(1);
    await expect(
        rows(client).filter({ hasText: 'ComponentGroup' })
    ).toHaveCount(0);
    await expect(
        page.locator(
            '[data-react-devtools-component-id], [data-react-devtools-source]'
        )
    ).toHaveCount(0);
    await capturePanel(page, testInfo);
});

test('component selection updates details and live page state', async ({
    page
}, testInfo) => {
    const client = await openPanel(page);
    await open(client, 'Components');
    await selectComponent(client, 'StateCounterDemo');
    await expect(field(client, 'Hook 0 (state)')).toContainText('0');
    await page
        .getByRole('article')
        .filter({
            has: page.getByRole('heading', {
                name: 'useState component',
                exact: true
            })
        })
        .getByRole('button', { name: 'Increment', exact: true })
        .click();
    await expect(page.getByTestId('state-count')).toHaveText('1');
    await expect(field(client, 'Hook 0 (state)')).toContainText('1');
    await capturePanel(page, testInfo);
});

test('overlay toolbar picks a real component on an unannotated app', async ({
    page
}, testInfo) => {
    const client = await openPanel(page);
    await open(client, 'Components');
    await inspector(page).click();
    await expect(inspector(page)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(inspector(page)).toHaveAttribute('aria-pressed', 'false');

    await inspector(page).click();
    const target = page.getByRole('heading', {
        name: 'useState component',
        exact: true
    });
    await target.hover();
    await expect(page.locator('[data-react-devtools-highlighter]')).toHaveCount(
        1
    );
    await target.click();
    await expect(inspector(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(selectedRow(client)).toContainText('StateCounterDemo');
    await capturePanel(page, testInfo);
});

test('assets tab loads real project assets and renders the image preview', async ({
    page
}, testInfo) => {
    const client = await openPanel(page);
    await openAsset(client, 'devtools-mark.svg');
    await expect
        .poll(() =>
            client
                .locator('img[alt$="devtools-mark.svg"]')
                .last()
                .evaluate((image: HTMLImageElement) => image.naturalWidth)
        )
        .toBeGreaterThan(0);
    await capturePanel(page, testInfo);
});

test('graph tab loads real Vite modules and module relationships', async ({
    page
}, testInfo) => {
    const client = await openPanel(page);
    await selectModule(client, 'VitePlaygroundApp');
    await expect(
        client.getByRole('button', { name: /PlainReactDemos\.tsx/ }).first()
    ).toBeVisible();
    await capturePanel(page, testInfo);
});

test('Nekuta stores follow the page, the page follows the panel, and actions reach the timeline', async ({
    page
}, testInfo) => {
    const client = await openPanel(page);
    await open(client, 'Stores');
    await client.getByText('vite-counter').first().click();
    const count = client.locator('div.font-data-field').filter({
        has: client.locator(':scope > span.whitespace-nowrap', {
            hasText: /^count$/
        })
    });
    await expect(count).toContainText('0');

    // The panel's overlay covers the demo, so its buttons are clicked in place.
    const counter = page.locator('article', {
        hasText: 'Nekuta counter store'
    });
    await counter
        .getByRole('button', { name: 'Increment' })
        .dispatchEvent('click');
    await counter
        .getByRole('button', { name: 'Increment' })
        .dispatchEvent('click');
    await expect(count).toContainText('2');

    // The reverse direction: a value edited in the panel reaches the page.
    await count.hover();
    await count.getByRole('button', { name: 'More actions' }).click();
    await client.getByText('Edit Value').click();
    await count.locator('input').fill('9');
    await count.locator('input').press('Enter');
    await expect(page.getByTestId('nekuta-counter-count')).toHaveText('9');
    await expect(page.getByTestId('nekuta-counter-doubled')).toHaveText('18');

    // The plugin's timeline layer was added before the panel connected.
    await client.getByText('Timeline', { exact: true }).first().click();
    await expect(client.getByText('State edited')).toBeVisible();
    await expect(client.getByText(/increment/)).toHaveCount(2);
    await capturePanel(page, testInfo);
});

test('a plugin layer and the event it added at setup reach a panel that connects late', async ({
    page
}, testInfo) => {
    const client = await openPanel(page);
    await open(client, 'Timeline');
    await expect(client.getByText('Nekuta actions')).toBeVisible();
    await client.getByText('Custom plugin playground').click();
    await expect(client.getByText('Custom plugin registered')).toBeVisible();
    await capturePanel(page, testInfo);
});
