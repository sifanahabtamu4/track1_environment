/* Athar configuration (BUILD_SPEC.md section 8, Update 4).
 *
 * esriApiKey: ArcGIS Location Platform API key used ONLY for the satellite imagery basemap
 * (Esri Basemap Styles service, "arcgis/imagery" style, through esri-leaflet-vector).
 *
 * This key is public on purpose: a web page cannot hide a key from its visitors. It is a client key with only
 * the basemap privilege, restricted to the referrer https://sifanahabtamu4.github.io/*, on a free account with
 * pay-as-you-go disabled. If the key is missing, invalid, blocked for this address (for example on localhost) or
 * the free tier runs out, the app switches to the OpenStreetMap street map and says so. See README.md.
 */
window.ATHAR_CONFIG = {
  esriApiKey: 'AAPTaZ3hTD0DsC64dpa24dWqkmA..i4gHMxpy-H2LgOxTf-xr21v1N9GmUnVj2OhrOtNRRoVFph03F_tzXi-6TIkPSmWMYYTTD4gFp2jLGbMWKGd9nugpjn_-sBiu0QA1Jbo4HKxxmD7GAapw2ekpMyQBtPeHTQKTyQFrfBE-1srelIGWwYFc6yFJ-OMVK-4hwASyGvqyemJJ5G0LFlvSt0phcCHFzASr_RVRszzoJFxwIB82y18K17DThlJhdQk251-tpKyl8bjeBMT8gKaMVw..AT1_4JtVxOjf',
};
