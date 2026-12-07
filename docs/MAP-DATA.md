# Map data and artwork

The app bundles public-domain Natural Earth data. It uses Natural Earth II imagery from Cesium, Natural Earth 1:10m populated places, 1:50m Admin 0 countries worldwide, and 1:10m Admin 0 shapes for Cambodia and Japan. The shapes depict Natural Earth's default boundaries. This map is intended for editorial animation at regional and national scale.

Flat Map uses the same Admin 0 shapes in an equirectangular projection, with longitude wrapping around the camera. Country labels use the Admin 0 label anchors. Geographic city labels reuse the populated-place catalog. Regional labels and internal boundaries use the 1:10m Admin 1 polygon label anchors and line features from Natural Earth v5.1.2, restricted to Cambodia and Japan. The release includes 47 Japanese regional names and 24 Cambodian regional names. Raised land uses the same Admin 1 polygons for regional caps and walls, including islands and interior rings. Its Cambodia geometry represents the source vintage and omits Tbong Khmum as a separate province.

- [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/)
- [Natural Earth vector release v5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson)
- [Twemoji flag graphics](https://github.com/jdecked/twemoji) for Cambodia and Japan, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [Flag Icons](https://github.com/lipis/flag-icons) supplies other flags under the MIT license

Run `python3 scripts/prepare_maps.py` to regenerate the Natural Earth JSON files. This is only needed when refreshing geographic data.
