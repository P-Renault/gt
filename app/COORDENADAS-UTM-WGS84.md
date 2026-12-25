# Soporte de coordenadas UTM WGS-84 en Caminos

## Alcance
- El formulario de Caminos mantiene el ingreso geográfico WGS-84 (EPSG:4326).
- Se incorpora el ingreso UTM WGS-84 para husos 18 Sur (EPSG:32718) y 19 Sur (EPSG:32719).
- Los valores de entrada se interpretan como Norte (m) y Este (m), sin separadores de miles.
- La conversión UTM -> geográfica se realiza en el navegador antes de crear la geometría GeoJSON/ PostGIS.
- Los puntos intermedios pegados en el cuadro de trazado se convierten usando el mismo CRS seleccionado.
- Los puntos capturados por GPS o por clic en el mapa siguen siendo geográficos; al seleccionar UTM, la interfaz presenta su equivalente UTM para conservar un único flujo de edición.
- Se conserva la coordenada geográfica en los atributos históricos `start_north`, `start_east`, `end_north`, `end_east` para no romper consumidores existentes.
- Se almacenan además `coordinate_reference_system`, `coordinate_epsg`, `utm_zone`, `utm_hemisphere`, `start_northing_m`, `start_easting_m`, `end_northing_m`, `end_easting_m`, y las coordenadas canónicas `start_latitude`, `start_longitude`, `end_latitude`, `end_longitude`.

## Consideraciones
- No se requiere migración SQL: la referencia original y los valores UTM se guardan en el JSONB `roads.attributes`; la geometría se mantiene en el campo `roads.geom`.
- Los husos se seleccionan por registro. No se deben mezclar puntos de husos distintos dentro de una misma línea sin transformarlos primero a un CRS común.
- El trazado requiere al menos inicio y fin; para reproducir la ruta real deben incorporarse los puntos intermedios del catastro o capturarse sobre el mapa. Una coordenada inicial y otra final solo generan un segmento recto.
- La longitud se calcula sobre la geometría geográfica, no a partir de la diferencia entre Norte/Este.
