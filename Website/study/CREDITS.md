# Sources and dependencies

- PM2.5 and weather CSVs supplied by the project owner. The archive is regional. Verify source attribution and reuse rights before public distribution.
- Hourly data from [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) and the [Copernicus Atmosphere Monitoring Service](https://atmosphere.copernicus.eu/). Provider access, terms and rate limits apply.
- Earth surface from [Blue Marble via three-globe](https://unpkg.com/three-globe@2.31.0/example/img/earth-blue-marble.jpg). [Fair clouds texture via webgl-earth](https://raw.githubusercontent.com/turban/webgl-earth/master/images/fair_clouds_4k.png). The texture is illustrative and does not show current weather or pollution. Check asset permissions for republication.
- Full Pakistan feature simplified from [Natural Earth via datasets/geo-countries](https://github.com/datasets/geo-countries). Boundaries are illustrative.
- Three.js 0.170.0, Apache ECharts 5.6.0, Manrope variable font via Fontsource and Lucide icons. License notices are in site/lib. Earth rotation, lighting, robot meshes, interaction logic and app interface are local.
- [Open-Meteo weather](https://open-meteo.com/en/docs) hourly forecast variables in local time. Precipitation percentage on a daily card is the maximum of the hourly probabilities. Data attribution [Open-Meteo](https://open-meteo.com/) and CAMS. See provider terms for limits and licensing.
- [US EPA breakpoint table](https://aqs.epa.gov/aqsweb/documents/codetables/aqi_breakpoints.html) for the estimated 24-hour PM2.5 sub-index. The application truncates daily concentration to one decimal and interpolates within the corresponding category. Hourly US AQI is supplied directly by the provider.
