# VYRA — Winter atmosphere

The decorative snowfall uses current weather model data for a fixed reference location (Kragujevac, Serbia by default). It is not a measurement at a visitor's location. Snow is enabled only for WMO snow codes 71, 73, 75, 77, 85 and 86; clear or other weather removes it. A shared server cache updates at most every ten minutes, with two-minute retry on failures. If weather is unavailable or stale, the effect is disabled. No visitor geolocation, IP address, account details or cookies are sent to the weather service by this feature.

The existing deployment needs no database changes or extra npm packages. Deploy the full updated source using the existing start command. Optional environment variables:

- `VYRA_WINTER_MODE=auto` (default); `off` disables the effect entirely.
- `VYRA_WINTER_LAT=44.0128` and `VYRA_WINTER_LON=20.9114` change the shared reference location.
- `VYRA_WEATHER_API_KEY` sets the commercial Open-Meteo customer API key (server only). The default public API is for non-commercial use; obtain an appropriate subscription for commercial use. See https://open-meteo.com/en/pricing and https://open-meteo.com/en/terms.

Weather source: Open-Meteo (https://open-meteo.com/), attributed in the About page. The API provides model-derived conditions, not a live camera or station reading. Normal navigation, clicks and forms stay available; snow respects reduced-motion preferences, pauses when a dialog is open, and is removed while the document is hidden. Mobile devices use fewer particles. The endpoint is `GET /api/winter-weather`. Test using `node --test test/winter.test.mjs`.
