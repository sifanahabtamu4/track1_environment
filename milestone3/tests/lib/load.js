// Load the browser modules (app/js) into Node for the checks in BUILD_SPEC.md section 9.
'use strict';
const path = require('path');
const fs = require('fs');

globalThis.proj4 = require('proj4');
const APP = path.join(__dirname, '..', '..', 'app', 'js');
require(path.join(APP, 'geo.js'));
require(path.join(APP, 'engine.js'));
if (fs.existsSync(path.join(APP, 'live.js'))) require(path.join(APP, 'live.js'));

const Athar = globalThis.Athar;
const REPO = path.join(__dirname, '..', '..');

function readJSON(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }

/** Route file -> {parts (UTM), partsLL} */
function loadRoute(file) {
  const parsed = Athar.geo.parseRouteText(fs.readFileSync(file, 'utf8'), file);
  return {
    parsed,
    partsLL: parsed.parts,
    parts: parsed.parts.map((pts) => pts.map((p) => Athar.geo.toUTM([p.lon, p.lat]))),
  };
}

/** Habitat from a GeoJSON file or a folder of downloaded pages (deduplicated by feature id). */
function loadHabitat(p) {
  let features;
  if (fs.statSync(p).isDirectory()) {
    const byId = new Map();
    for (const name of fs.readdirSync(p).sort()) {
      let data;
      try { data = readJSON(path.join(p, name)); } catch (e) { continue; }
      for (const f of (data && data.features) || []) byId.set(f.id !== undefined ? f.id : byId.size, f);
    }
    features = [...byId.values()];
  } else {
    features = readJSON(p).features;
  }
  return Athar.geo.polySetFromFeatures(features);
}

function polySetFromFile(p) { return Athar.geo.polySetFromFeatures(readJSON(p).features); }
function linesFromFile(p) {
  const lines = [];
  for (const f of readJSON(p).features) {
    const g = f.geometry;
    if (!g) continue;
    const list = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const l of list) lines.push(l.map((c) => Athar.geo.toUTM(c)));
  }
  return lines;
}

function writeGPX(file, partsUTM, name) {
  const partsLL = partsUTM.map((pts) => pts.map((xy) => { const ll = Athar.geo.toLonLat(xy); return { lon: ll[0], lat: ll[1] }; }));
  fs.writeFileSync(file, Athar.geo.toGPX(partsLL, name, 'Test output from the Athar engine.'));
}

module.exports = { Athar, REPO, readJSON, loadRoute, loadHabitat, polySetFromFile, linesFromFile, writeGPX };
