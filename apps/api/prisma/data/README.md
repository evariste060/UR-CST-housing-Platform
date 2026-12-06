# Place data

`kigali-areas.json` lists the City of Kigali's official places: 1 province, 3 districts,
35 sectors, 161 cells and 1,162 villages. Each place has its NISR code, its name, the code of the
place it belongs to, its middle point, its bounding box and a simplified outline as [lng, lat] rings.

**Source:** "Rwanda Admin Boundaries and Villages", National Institute of Statistics of Rwanda
(2012 census mapping), published by the World Bank Data Catalog (dataset 0041453) under the
Creative Commons Attribution 4.0 licence (CC BY 4.0).
https://datacatalog.worldbank.org/search/dataset/0041453

**How it was made:** the district, sector, cell and village shapefiles were reprojected from
TM Rwanda to WGS 84 (EPSG:4326), filtered to the City of Kigali (codes starting with 1), and each
outline was simplified with Douglas-Peucker (30 m for districts, 20 m for sectors, 10 m for cells
and 5 m for villages). Coordinates are rounded to 5 decimals, about 1 m.

`npm run db:seed` loads it into the `Area` table. To add another province, convert its rows the
same way and add them to this file.
