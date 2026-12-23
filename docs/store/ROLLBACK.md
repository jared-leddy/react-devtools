# Support and rollback

## Support

Users reach support through the channel in `SUPPORT.md`. Ask for the browser
and version, and the extension version.

## Rollback

Neither store lets a lower version number be uploaded after a higher one, so a
rollback is a new, higher version built from the last good commit.

1. Find the last good release commit.
2. Check that commit out on a branch, raise the version numbers in the extension
   `package.json` and manifest files above the bad release, and add a changelog entry.
3. Package it, run UAT (`docs/release/UAT.md`), then upload.
4. While that review runs: in the Chrome Web Store dashboard unpublish or pause
   the item; on addons.mozilla.org disable the bad version. These controls are
   in the stores' dashboards and have not been exercised from this repository,
   so confirm them in each dashboard before relying on them.

Practise this once with a throwaway version before the first real release; the
owner row for it on the evidence sheet stays unticked until then.
