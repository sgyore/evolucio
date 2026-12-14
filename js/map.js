// Kiterített (lapos) térkép az adott korról, ősmaradvány-lelőhelyekkel.
'use strict';

const MapView = (function () {
  const $ = (id) => document.getElementById(id);
  let map = null, landLayer, overlayLayer, cluster, renderer;
  let step = 0, overlay = 'off', onClose = null, open = false;
  let selected = GROUPS.reduce((m, g) => m | (1 << g.bit), 0);
  const regionName = (() => { try { const d = new Intl.DisplayNames(['hu'], { type: 'region' }); return (c) => { try { return d.of(c); } catch (e) { return c; } }; } catch (e) { return (c) => c; } })();

  function init() {
    if (map) return;
    renderer = L.canvas({ padding: 0.5 });
    map = L.map('map', {
      crs: L.CRS.EPSG4326, renderer, zoomSnap: 0.25, minZoom: 0, maxZoom: 10,
      maxBounds: [[-100, -200], [100, 200]], maxBoundsViscosity: 0.8, worldCopyJump: false,
      attributionControl: true, zoomControl: !matchMedia('(pointer: coarse)').matches,
    });
    map.attributionControl.setPrefix(false);
    map.attributionControl.addAttribution('Lemezmodell: MERDITH2021 (CC BY 4.0) · GPlates · Lelőhelyek: Paleobiology Database (CC0)');
    // fokhálózat
    const grid = L.layerGroup().addTo(map);
    const gs = { color: '#ffffff', weight: 0.6, opacity: 0.18, interactive: false };
    for (let lat = -60; lat <= 60; lat += 30) L.polyline([[lat, -180], [lat, 180]], lat === 0 ? { ...gs, opacity: 0.4, dashArray: '6 6' } : gs).addTo(grid);
    for (let lng = -180; lng <= 180; lng += 30) L.polyline([[-90, lng], [90, lng]], gs).addTo(grid);
    L.marker([1.5, -178], { interactive: false, icon: L.divIcon({ className: 'eqlabel', html: 'Egyenlítő', iconSize: null }) }).addTo(grid);
    landLayer = L.layerGroup().addTo(map);
    overlayLayer = L.layerGroup().addTo(map);
    cluster = L.markerClusterGroup({
      chunkedLoading: true, maxClusterRadius: 48, showCoverageOnHover: false, spiderfyOnMaxZoom: true,
      iconCreateFunction: (c) => {
        const n = c.getChildCount(), sz = n < 10 ? 30 : n < 100 ? 36 : n < 1000 ? 44 : 52;
        return L.divIcon({ html: `<div><span>${n.toLocaleString('hu-HU')}</span></div>`, className: 'fcluster', iconSize: [sz, sz] });
      },
    });
    map.addLayer(cluster);

    $('btnBack').onclick = close;
    $('mapOlder').onclick = () => go(step + STEP);
    $('mapYounger').onclick = () => go(step - STEP);
    $('btnFilter').onclick = () => $('mapView').classList.toggle('filters-open');
    $('fAll').onclick = () => { selected = GROUPS.reduce((m, g) => m | (1 << g.bit), 0); buildFilter(); drawPoints(); };
    $('fNone').onclick = () => { selected = 0; buildFilter(); drawPoints(); };
    document.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') close(); });
  }

  function toLatLngs(poly, off) {
    return poly.rings.map((r) => { const a = []; for (let i = 0; i < r.length; i += 2) a.push([r[i + 1], r[i] + off]); return a; });
  }

  function drawLand() {
    landLayer.clearLayers();
    const st = { renderer, stroke: true, color: '#8a8f58', weight: 1, fillColor: '#8a8f58', fillOpacity: 1, interactive: false, smoothFactor: 0.6 };
    const shelf = { renderer, stroke: true, color: '#4f93c4', weight: 7, opacity: 0.45, fill: false, interactive: false };
    const polys = PALEO.land[step];
    for (const p of polys) for (const off of p.offsets) L.polygon(toLatLngs(p, off), shelf).addTo(landLayer);
    for (const p of polys) for (const off of p.offsets) L.polygon(toLatLngs(p, off), st).addTo(landLayer);
  }

  function drawOverlay() {
    overlayLayer.clearLayers();
    const lineSt = (hu) => ({ renderer, color: hu ? '#ff3a30' : '#ffffff', weight: hu ? 2.5 : 1, opacity: hu ? 0.95 : 0.6, interactive: false });
    const lines = (arr, onlyHu) => {
      for (const l of arr) {
        if (onlyHu && !l.hu) continue;
        const a = []; for (let i = 0; i < l.pts.length; i += 2) a.push([l.pts[i + 1], l.pts[i]]);
        L.polyline(a, lineSt(l.hu)).addTo(overlayLayer);
      }
    };
    if (overlay === 'moved' && PALEO.borders[step]) lines(PALEO.borders[step], false);
    if (overlay === 'fixed' && PALEO.land[0]) {
      for (const p of PALEO.land[0]) for (const off of p.offsets)
        L.polygon(toLatLngs(p, off), { renderer, fill: false, color: '#ffffff', weight: 1.2, opacity: 0.75, dashArray: '5 6', interactive: false }).addTo(overlayLayer);
      if (PALEO.borders[0]) lines(PALEO.borders[0], true);
    }
  }

  function colorFor(mask) {
    const m = mask & selected;
    for (const g of GROUPS_BY_PRIO) if (m & (1 << g.bit)) return g.color;
    return '#cccccc';
  }

  function popupHtml(r) {
    const [id, nam, , , eag, lag, mask, int, sfm, cc, noc, lng, lat] = r;
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const groups = GROUPS.filter((g) => mask & (1 << g.bit))
      .map((g) => `<span class="gchip" style="--c:${g.color}">${esc(g.name.replace(/ \(.*/, ''))}</span>`).join('');
    const ages = `${fmtNum(eag)}–${fmtNum(lag)} millió éve`;
    let h = `<div class="pop"><h4>${esc(nam)}</h4>`;
    h += `<p><b>Kor:</b> ${ages}${int ? ` <span class="muted">(${esc(int)})</span>` : ''}</p>`;
    h += `<p class="groups">${groups}</p>`;
    if (sfm) h += `<p><b>Rétegtani egység (formáció):</b> ${esc(sfm)}</p>`;
    h += `<p><b>Mai helye:</b> ${cc ? esc(regionName(cc)) + ', ' : ''}${lat.toFixed(2)}°, ${lng.toFixed(2)}° · <span class="muted">${noc} előfordulás a PBDB-ben</span></p>`;
    h += `<p class="links"><a href="https://paleobiodb.org/classic/displayCollectionDetails?collection_no=${id}" target="_blank" rel="noopener">Részletes leírás (Paleobiology Database) ↗</a>`;
    if (sfm) h += `<br><a href="https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(sfm + ' Formation')}" target="_blank" rel="noopener">Keresés a Wikipédián: ${esc(sfm)} ↗</a>`;
    h += `</p></div>`;
    return h;
  }

  function drawPoints() {
    cluster.clearLayers();
    const recs = PALEO.fossils[step] || [];
    const markers = [];
    for (const r of recs) {
      if (!(r[6] & selected)) continue;
      const m = L.circleMarker([r[3], r[2]], { radius: 6, color: '#ffffff', weight: 1.2, fillColor: colorFor(r[6]), fillOpacity: 0.95 });
      m.bindPopup(() => popupHtml(r), { maxWidth: 320, autoPanPadding: [20, 70] });
      markers.push(m);
    }
    cluster.addLayers(markers);
    const total = recs.length;
    $('mapNote').innerHTML = total
      ? `Látható: <b>${markers.length.toLocaleString('hu-HU')}</b> / ${total.toLocaleString('hu-HU')} lelőhely ebből a korból (±2,5 millió év).<br>A pontok a lelőhelyek <b>korabeli</b> helyén vannak (MERDITH2021).`
      : (PALEO.fossilIndex ? 'Ebből a korból nincs lelőhely az adatbázisban.' : 'A lelőhelyadatok még nincsenek letöltve.');
  }

  function buildFilter() {
    const recs = PALEO.fossils[step] || [];
    const counts = {};
    for (const g of GROUPS) counts[g.bit] = 0;
    for (const r of recs) for (const g of GROUPS) if (r[6] & (1 << g.bit)) counts[g.bit]++;
    const el = $('filterList'); el.innerHTML = '';
    for (const g of GROUPS) {
      const lab = document.createElement('label');
      lab.className = 'frow' + (counts[g.bit] ? '' : ' empty');
      lab.innerHTML = `<input type="checkbox"><span class="dot" style="background:${g.color}"></span><span class="nm"></span><span class="ct">${counts[g.bit].toLocaleString('hu-HU')}</span>`;
      lab.querySelector('.nm').textContent = g.name;
      const cb = lab.querySelector('input');
      cb.checked = !!(selected & (1 << g.bit));
      cb.onchange = () => { selected = cb.checked ? selected | (1 << g.bit) : selected & ~(1 << g.bit); drawPoints(); };
      el.appendChild(lab);
    }
  }

  function updateTitle() {
    const p = periodOf(step === 0 ? 0 : step);
    $('mapTitle').innerHTML = `<b>${ageText(step)}</b><span style="--pc:${p.color}" class="pname">${step < 0.05 ? 'napjaink' : p.name}</span>`;
    $('mapOlder').disabled = step >= MAX_AGE;
    $('mapYounger').disabled = step <= 0;
  }

  function load() {
    const need = [ensureLand(step), ensureFossils(step).catch(() => {})];
    if (overlay === 'moved') need.push(ensureBorders(step).catch(() => {}));
    if (overlay === 'fixed') { need.push(ensureLand(0)); need.push(ensureBorders(0).catch(() => {})); }
    $('mapView').classList.add('busy');
    return Promise.all(need).then(() => {
      $('mapView').classList.remove('busy');
      drawLand(); drawOverlay(); buildFilter(); drawPoints();
    }).catch((e) => { $('mapView').classList.remove('busy'); $('mapNote').textContent = e.message; });
  }

  function go(t) {
    step = Math.max(0, Math.min(MAX_AGE, t));
    updateTitle(); load();
  }

  return {
    open(age, ov, lat, lng, cb) {
      onClose = cb; overlay = ov; step = snapStep(age); open = true;
      $('mapView').hidden = false;
      document.body.classList.add('map-open');
      init();
      map.invalidateSize();
      if (lat !== undefined) map.setView([lat, lng], 2.5);
      else map.fitBounds([[-80, -180], [85, 180]]);
      updateTitle(); load();
    },
    isOpen: () => open,
    setOverlay(ov) { overlay = ov; if (open) load(); },
  };

  function close() {
    open = false;
    $('mapView').hidden = true;
    document.body.classList.remove('map-open');
    if (onClose) onClose(step);
  }
})();
