# Route Habitat Check (analysis script)

Measures how much of an off-road route runs through Critical Habitat mapped by the Environment Agency – Abu Dhabi (EAD).

Results and maps: [docs/habitat-analysis.md](../docs/habitat-analysis.md)

## Setup

```
python -m pip install -r requirements.txt
```

## Data

The habitat data and route files are not included in this repository.

- **Habitat:** download EAD habitat layer 147 from Abu Dhabi Spatial Data Infrastructure open data, in pages of 2,000 areas. Increase `resultOffset` by 2,000 each time until the response no longer contains `exceededTransferLimit`:
  ```
  https://arcgis.sdi.abudhabi.ae/agspublish/rest/services/OpenData/ADSDI_OpenData/MapServer/147/query?where=1=1&outFields=*&f=geojson&resultOffset=0
  ```
  Save all pages in one folder, for example `habitat/`.
- **Routes:** GPX tracks or routes (for example from Wikiloc) or KML route lines (for example exported from Google My Maps). Files with several segments or lines are supported.

Do not commit habitat downloads or third-party route files; the repository's `.gitignore` excludes them.

## Usage

```
python route_habitat_check.py habitat route1.gpx "route 2.kml"
```

The first argument is the habitat folder (or a single GeoJSON file); the rest are route files.

## Output

One line per route:

| Field | Meaning |
|---|---|
| `length_km` | Total route length |
| `inside_km` | Kilometres of the route inside Critical Habitat |
| `inside_pct` | Percentage of the route inside Critical Habitat |
| `inside_or_within_200m_km` | Kilometres inside habitat or within 200 m of it |
| `inside_or_within_1km_km` | Kilometres inside habitat or within 1 km of it |
| `habitat_within_10km_km2` | Area of habitat within 10 km of the route |

Distances are calculated in UTM zone 40N (EPSG:32640).
