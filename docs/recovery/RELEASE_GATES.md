# R32: release gates

`.github/workflows/ci.yml` runs four jobs.

| Job                 | Fails when                                                                                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checks`            | formatting, lint, types, unit coverage, packaging, bundle size, product smoke or the fixture matrix fails, or a build holds a fixture, invented data or an external request |
| `chrome-extension`  | the panel, lifecycle or coexistence suite fails, or a screenshot differs from its baseline                                                                                  |
| `firefox-extension` | the panel, lifecycle or coexistence suite fails                                                                                                                             |
| `firefox-range`     | the same three suites, or installing the archive as a regular add-on and restarting, fails on Firefox ESR 128, 140 or 153 (R34)                                             |
| `release-gate`      | any of the four above did not succeed, including when skipped or cancelled                                                                                                  |

**Set `Release gate` as a required status check** in the repository's branch
protection for `main`. A workflow cannot do that itself, so until it is set a
red run does not block a merge.

## Running what CI runs

The two extension jobs use one pinned image
(`mcr.microsoft.com/playwright:v1.63.0-noble`), and Firefox is pinned by
checksum in `scripts/extension-e2e/install-firefox.sh`. With Docker:

```sh
scripts/extension-e2e/linux.sh test:extension-e2e test:extension-e2e:firefox \
    test:extension-lifecycle test:extension-lifecycle:firefox \
    test:extension-coexistence test:extension-coexistence:firefox \
    test:extension-visual
```

Changing the Playwright version means changing the image tag in `ci.yml` and
`linux.sh`, and reviewing the baselines again.

`linux.sh` limits the container to four CPUs, like a GitHub runner.

[Results](r32-results.json) of the extension suites in the image.

## Evidence kept

Each extension job uploads `artifacts/extension-*` for 14 days: `result.json`,
the run's screenshots and, after a failure, what each window showed and the
errors thrown. Chrome also keeps a Playwright trace of the pages (not of the
panel). Open it with `npx playwright show-trace trace.zip`.

## Coverage

Every workspace's unit tests require 80% statements, branches, functions and
lines. The Node test scripts that cover a module require 80% lines, branches and
functions; Node reports no statement figure. The session integration test and
the model guards check built output and have no coverage target.

## Deliberate breakage

Each break was made in the source of a separate copy of the repository and run
with the commands above.

| Break                                                                | Result                                                                                                                                         |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| The content script never opens the relay (`proxy.ts`, both browsers) | The Chrome and Firefox panel suites fail at the first tree check                                                                               |
| The selected-row blue, `--color-primary-600`, changed to green       | Eight of nine panel and page captures fail, from 0.015% to 1.7% of pixels. The page picker and the three popups do not use the colour and pass |

## Found while adding the gates

The extension panels shipped no fonts, so each system substituted its own: on
Linux the logo's last letter was cut off. Both panels now import
`@devtools/ui/fonts.css`, and `test:model-guards` fails if a font is missing
from either build.

The model guards had failed since the pre-port app was deleted, because they
read two of its files. They now check what ships and the product source.

The product smoke tests had not been able to pass since the overlay was ported:
they looked for the old button names, regions and tree. They are rewritten
against the current UI and keep the behaviour they covered.

## Seen and not changed

- Component search keeps a match inside its collapsed parents. Vue DevTools lists
  matches at the top level.
- In a narrow panel the Graph page does not fit the graph to the view, and its
  toolbar is cut off.
