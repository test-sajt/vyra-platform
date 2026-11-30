# Android media picker hotfix — 3.1.2 RC1

Observed: an Android user selected a JPEG for a Story; the preview became a broken image and the editor reported a client-side photo decoding failure before publication. The original image and the physical device were not available for reproduction. A plausible cause found in 3.1.1 is the immediate clearing of the picker after storing lazy provider-backed File objects.

Changes:
- Read selected media into independent byte-backed File objects before clearing the picker; keep the selection locked while reading, with feedback and existing size/count limits.
- Retain the previous selection if a replacement cannot be read. Block editor progression and upload while reading.
- Retry photo decoding/preview using private in-memory data URLs if blob URL decoding fails. Canvas re-encoding remains in place to remove photo metadata; no raw-photo upload bypass was added.
- Preserve selected media on persisted pagehide; stop camera. Keep existing cleanup for nonpersisted navigation.
- Bump version, asset query versions and service worker cache name. No SQL migration, authorization or provider configuration changes.

Checks: npm run check: 66 modules. npm test: 59 passed, 0 failed, including mocked picker sequencing and snapshot independence/rejection tests. These do not establish real Android decoding or upload success. Test a fresh local JPEG, gallery selection, Next, Publish, and open the published Story on physical Android. Also test Post and Reel, selection cancel, unreadable files and camera. If failure persists collect browser/device version and error text without private content or credentials. Keep staging and production isolated until acceptance.
