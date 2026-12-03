# Seasonal atmosphere

Open Settings → Control Center as the platform owner. The Seasonal atmosphere card beside Feature availability shows the saved season and its last change in Belgrade time. Choose a season and intensity. Device preview lasts until the card closes or the page reloads. Save applies the change globally. Administrators and moderators can open the Control Center and have no access to this setting.

Auto uses the calendar in Europe/Belgrade. Winter starts December 1, spring March 1, summer June 1 and autumn September 1 at local midnight. The initial setting is Auto at Normal intensity. The config row and audit record commit together. No migration or environment variable is required.

The calendar replaces Open-Meteo so the owner controls the result without an external service, network outage or commercial licence dependency. GET /api/season returns only effective, intensity and schema version. GET /api/winter-weather remains available for one release for older clients.

The renderer uses CSS transforms and opacity so particles can move without repainting a canvas each frame. It caps particles at 24 on phones and 48 on desktop and reduces density on sustained slow frames. Reduced motion keeps static decoration. Hidden pages, viewers, open dialogs, data saver and low battery suspend particles. Off removes the pack stylesheet and stops its work. Active seasons refresh every five minutes. An off tab checks again on focus, becoming visible or reconnecting. The owner sees a saved change immediately.

## Screen checks
At widths 320, 390, 412, 768 and 1440 px, check the owner and moderator Control Center, Home in Winter, and Home with Off. Check the 412 and 1440 px views in both languages. Preview another season in one owner tab and verify another session keeps its saved season. Check the Save button before and after changing a value, the last-change record, native keyboard selection, reduced motion and a story viewer.

Winter 4.0 adds an original mountain and aurora illustration, an illustrated mobile Home cover and desktop season panel, frosted lettering and restrained crystal particles. The season pack loads the landscape from the same origin. App data saver also suspends snowfall.
