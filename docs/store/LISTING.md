# Store listing text

_Draft for the owner's approval. Nothing here has been submitted. Items in **[OWNER]** need a decision._

## Name

The manifests currently say **React DevTools**. That is close to Meta's "React Developer Tools"; a store may treat it
as impersonation. **[OWNER]** choose the published name. Whatever it is, the listing must say it is independent.

## Short description (Chrome limit 132 characters)

> Inspect React components, props, hooks and state in a DevTools panel. Independent project; not affiliated with Meta.

(115 characters.) The manifest's `description` field is currently "Inspect React apps with the rebuilt React DevTools
extension." and should be changed to match once the owner approves this text.

## Description

> Adds a **React** panel to your browser's developer tools.
>
> - **Components**: browse the React component tree of the page you are developing, select a component and read its
>   props, hooks and context, and pick a component by clicking it on the page.
> - **Timeline**: see React commits as they happen.
> - **Stores and routes**: with the project's adapters, see your store's state and your router's routes.
> - Works beside the official React Developer Tools extension.
>
> **Privacy**: the extension sends nothing anywhere. It has no server, account, analytics or remote code. It reads the
> inspected page's component data in your browser to show it to you and does not store it. It asks for no extension
> permissions; its scripts run on `http` and `https` pages so React can find the inspection hook at page start.
>
> **Requirements**: Chrome 114 or newer, or Firefox 128 or newer; a page running a development build of React 19
> (other versions are untested). Production builds are detected but cannot be inspected.
>
> This is an independent open-source project. It is not made by or affiliated with Meta or the React team. It includes
> Meta's MIT-licensed React DevTools browser hook.
>
> Source and issue tracker: https://github.com/jared-leddy/react-devtools

## Category

Developer Tools (Chrome Web Store); Web Development (Mozilla Add-ons).

## Links

| Field          | Value                                                                    |
| -------------- | ------------------------------------------------------------------------ |
| Homepage       | https://github.com/jared-leddy/react-devtools **[OWNER] confirm**        |
| Support        | https://github.com/jared-leddy/react-devtools/issues **[OWNER] confirm** |
| Privacy policy | **[OWNER]** a public URL for `docs/store/PRIVACY.md`                     |
| Contact        | **[OWNER]**                                                              |

## Screenshots (1280 x 800 PNG, no alpha)

Real captures of the store build's panel, made by `npm run test:extension-listing` (Chrome, Linux image) from the
repository's test application. Both stores accept this size. The pictures show the application's own component names
(`PanelApp`, `HookCounter`, and so on), not data from any real site.

| File                                 | Caption                                                      | Upload to       |
| ------------------------------------ | ------------------------------------------------------------ | --------------- |
| `screenshots/1-components.png`       | Browse the component tree and read props, hooks and context. | Chrome, Mozilla |
| `screenshots/2-picker.png`           | Pick a component by clicking it on the page.                 | Chrome, Mozilla |
| `screenshots/3-components-light.png` | Follows the browser's light and dark themes.                 | Chrome, Mozilla |
| `screenshots/4-timeline.png`         | Watch React commits in the Timeline.                         | Chrome, Mozilla |
| `screenshots/5-settings.png`         | Choose which tabs the panel shows.                           | Mozilla only    |
| `screenshots/6-overview.png`         | See the React version and how many components the page has.  | Chrome, Mozilla |

Chrome's listing takes up to five screenshots (check the dashboard), so Settings is left out of it; Mozilla's takes more, so it gets all six. Store tile and
marquee images (Chrome's 440 x 280 and 1400 x 560) have not been made; they are artwork and the owner's to approve.

## Release notes for a store update

Use the newest section of `CHANGELOG.md`, which names the Chrome and Firefox versions it covers.
