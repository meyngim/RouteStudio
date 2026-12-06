# Map data and artwork

The app bundles public-domain Natural Earth data. It uses Natural Earth II imagery from Cesium, Natural Earth 1:10m populated places, 1:50m Admin 0 countries worldwide, and 1:10m Admin 0 shapes for Cambodia and Japan. The shapes depict Natural Earth's default boundaries. This map is intended for editorial animation at regional and national scale.

- [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/)
- [Natural Earth vector release v5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson)
- [Twemoji flag graphics](https://github.com/jdecked/twemoji) for Cambodia and Japan, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [Flag Icons](https://github.com/lipis/flag-icons) supplies other flags under the MIT license

Run `python3 scripts/prepare_maps.py` to regenerate the Natural Earth JSON files. This is only needed when refreshing geographic data.
