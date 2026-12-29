const MUSH_COLOR = { 3: "#86cb66", 4: "#219b51" };
const PROBABILITY_OVERLAY_URL = "/data/probability.png";
const PROBABILITY_SOURCE_LABELS = { chmi: "ČHMÚ API", local: "lokální PNG" };
const PROBABILITY_DEFAULT_OPACITY = 60;

// Lesní vĕk dle indexu (odpovídá souborům age_<id>.geojson a forest_age_index v mushrooms.json)
const FOREST_LABELS = {
  0: "1–20 let", 1: "21–40 let", 2: "41–60 let", 3: "61–80 let",
  4: "81–100 let", 5: "101–120 let", 6: "121–140 let", 7: "141 a více let",
};

const map = L.map("map", { zoomControl: true, preferCanvas: true }).setView([49.75, 15.45], 7);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "© OpenStreetMap contributors",
}).addTo(map);

const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const opSlider = $("opSlider");
const opVal = $("opVal");
const probabilityOpacityRow = $("probabilityOpacity");
const probabilityOpSlider = $("probabilityOpSlider");
const probabilityOpVal = $("probabilityOpVal");
const selectionSummary = $("selectionSummary");
const clearSelectionBtn = $("clearSelectionBtn");
const advancedToggleBtn = $("advancedToggleBtn");
const advancedPanel = $("advancedPanel");
const ageRangeMin = $("ageRangeMin");
const ageRangeMax = $("ageRangeMax");
const ageRangeFill = $("ageRangeFill");
const ageRangeMinLabel = $("ageRangeMinLabel");
const ageRangeMaxLabel = $("ageRangeMaxLabel");
const clearAgesBtn = $("clearAgesBtn");

const listView = $("mushroomListView");
const detailView = $("mushroomDetailView");
const mushListEl = $("mushList");
const mushDetailEl = $("mushDetail");
const backBtn = $("backToList");

const viewMushroomsBtn = $("viewMushroomsBtn");
const viewPlacesBtn = $("viewPlacesBtn");
const placesListView = $("placesListView");
const placeDetailView = $("placeDetailView");

// --- Mobilní vysouvací panel ---

const MOBILE_QUERY = window.matchMedia("(max-width: 900px)");
const menuToggleBtn = $("menuToggleBtn");
const panelCloseBtn = $("panelCloseBtn");
const navBackdrop = $("navBackdrop");
const sidePanel = $("sidePanel");
const mapEl = $("map");
const DRAWER_FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "a[href]",
  "[tabindex]:not([tabindex='-1'])",
].join(",");
let mobileDrawerOpen = false;

function isAuthModalOpen() {
  const modal = $("authModal");
  return !!modal && !modal.hidden;
}

function getDrawerFocusable() {
  if (!sidePanel) return [];
  return Array.from(sidePanel.querySelectorAll(DRAWER_FOCUSABLE_SELECTOR))
    .filter((node) => node.offsetParent !== null);
}

function syncZoomControlPosition() {
  if (!map.zoomControl) return;
  map.zoomControl.setPosition(MOBILE_QUERY.matches ? "topright" : "topleft");
}

function setMobileDrawer(open, { restoreFocus = true } = {}) {
  if (!menuToggleBtn || !sidePanel || !navBackdrop) return;
  const isMobile = MOBILE_QUERY.matches;
  const nextOpen = isMobile && open;
  const focusWasInside = sidePanel.contains(document.activeElement);

  mobileDrawerOpen = nextOpen;
  sidePanel.classList.toggle("open", nextOpen);
  navBackdrop.classList.toggle("open", nextOpen);
  menuToggleBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
  menuToggleBtn.setAttribute("aria-label", nextOpen ? "Zavřít nabídku" : "Otevřít nabídku");
  menuToggleBtn.inert = nextOpen;
  mapEl.inert = nextOpen;
  if (nextOpen) {
    mapEl.setAttribute("aria-hidden", "true");
  } else {
    mapEl.removeAttribute("aria-hidden");
  }
  document.body.classList.toggle("drawer-open", nextOpen);

  if (isMobile) {
    sidePanel.inert = !nextOpen;
    if (nextOpen) {
      sidePanel.removeAttribute("aria-hidden");
    } else {
      sidePanel.setAttribute("aria-hidden", "true");
    }
  } else {
    sidePanel.inert = false;
    sidePanel.removeAttribute("aria-hidden");
  }

  if (nextOpen) {
    if (panelCloseBtn) {
      panelCloseBtn.focus();
    } else {
      const focusable = getDrawerFocusable();
      if (focusable[0]) focusable[0].focus();
    }
  } else if (restoreFocus && focusWasInside && isMobile) {
    menuToggleBtn.focus();
  }
}

function handleMobileLayoutChange() {
  syncZoomControlPosition();
  setMobileDrawer(false, { restoreFocus: false });
}

if (menuToggleBtn) {
  menuToggleBtn.addEventListener("click", () => setMobileDrawer(true));
}
if (panelCloseBtn) {
  panelCloseBtn.addEventListener("click", () => setMobileDrawer(false));
}
if (navBackdrop) {
  navBackdrop.addEventListener("click", () => setMobileDrawer(false));
}

document.addEventListener("keydown", (event) => {
  if (!mobileDrawerOpen || !MOBILE_QUERY.matches) return;
  if (isAuthModalOpen()) return;

  if (event.key === "Escape") {
    event.preventDefault();
    setMobileDrawer(false);
    return;
  }
  if (event.key !== "Tab") return;

  const focusable = getDrawerFocusable();
  if (!focusable.length) {
    event.preventDefault();
    sidePanel.focus();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (event.shiftKey) {
    if (active === first || !sidePanel.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (active === last || !sidePanel.contains(active)) {
    event.preventDefault();
    first.focus();
  }
});

if (typeof MOBILE_QUERY.addEventListener === "function") {
  MOBILE_QUERY.addEventListener("change", handleMobileLayoutChange);
} else if (typeof MOBILE_QUERY.addListener === "function") {
  MOBILE_QUERY.addListener(handleMobileLayoutChange);
}

let currentView = "mushrooms"; // "mushrooms" | "places"
let selectedMushrooms = new Set(); // názvy vybraných hub
let manualRangeActive = false; // zda je aktivní ruční výběr rozsahu věku lesa
let manualAgeMin = 0;
let manualAgeMax = 7;
const mushroomsByName = new Map();
const ageGeojsonCache = new Map();
const ageGeojsonPromises = new Map();
const ageLayerCache = new Map();
const activeLayers = new Map();
let layerRequestId = 0;
let probabilityOverlay = null;
let probabilityOverlaySource = null;
let probabilityOverlayVisible = false;
let probabilityOverlayOpacity = PROBABILITY_DEFAULT_OPACITY;
let probabilityControl = null;
let probabilityControlButton = null;

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text == null ? "" : String(text);
  return div.innerHTML
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function styleFor(feature) {
  const c = feature.properties && feature.properties.mushClass;
  const color = MUSH_COLOR[c] || "#888";
  return {
    color: color,
    weight: 0,
    fillColor: color,
    fillOpacity: opSlider.value / 100,
  };
}

function onEachFeature(feature, layer) {
  const p = feature.properties || {};
  const label = p.mushLabel || p.mushClass;

  // Popup matches the style of a plain map click popup
  layer.bindPopup(
    `<strong>${escapeHtml(p.ageLabel || "lesní vĕk")}</strong><br>` +
    `Výskyt hub: <strong>${escapeHtml(label)}</strong>`,
    { direction: "auto", autoPanPadding: [12, 12] }
  );

  // Add "Uložit místo" button when user is logged in
  layer.on("popupopen", () => {
    const container = layer.getPopup().getElement();
    if (!container || container.querySelector(".save-place-btn")) return;

    const center = layer.getBounds ? layer.getBounds().getCenter() : null;
    if (currentUser && center) {
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.textContent = "Uložit místo";
      saveBtn.className = "save-place-btn";
      saveBtn.style.cssText =
        "margin-top:6px; padding:4px 8px; font-size:12px; " +
        "background:#1a4a2f; color:#fff; border:none; border-radius:4px; " +
        "cursor:pointer; width:100%;";
      saveBtn.onclick = (e) => {
        e.stopPropagation();
        saveBtn.disabled = true;
        saveBtn.textContent = "Ukládání…";
        apiRequest("/api/places", {
          method: "POST",
          body: JSON.stringify({
            name: `Místo ${center.lat.toFixed(4)}, ${center.lng.toFixed(4)}`,
            lat: center.lat,
            lon: center.lng,
          }),
        })
          .then(() => {
            layer.closePopup();
          })
          .catch((err) => {
            saveBtn.disabled = false;
            saveBtn.textContent = "Uložit místo";
            const existingErr = container.querySelector(".save-error");
            if (existingErr) existingErr.remove();
            const errDiv = document.createElement("div");
            errDiv.className = "save-error";
            errDiv.textContent = err.message || "Uložení se nezdařilo.";
            errDiv.style.cssText =
              "color:#b00020; font-size:11px; margin-top:4px;";
            container.appendChild(errDiv);
          });
      };
      container.appendChild(saveBtn);
    }
  });
}

function setOpacity(v) {
  opVal.textContent = v;
  activeLayers.forEach((layer) => {
    layer.eachLayer((l) => l.setStyle({ fillOpacity: v / 100 }));
  });
}

function applyLayerOpacity(layer) {
  const opacity = opSlider.value / 100;
  layer.eachLayer((l) => l.setStyle({ fillOpacity: opacity }));
}

// --- Vrstva pravděpodobnosti hub ---

function updateProbabilityControlState() {
  if (!probabilityControlButton) return;
  const sourceLabel = PROBABILITY_SOURCE_LABELS[probabilityOverlaySource] || probabilityOverlaySource;
  const action = probabilityOverlayVisible ? "Skrýt" : "Zobrazit";
  probabilityControlButton.classList.toggle("active", probabilityOverlayVisible);
  probabilityControlButton.setAttribute("aria-pressed", probabilityOverlayVisible ? "true" : "false");
  probabilityControlButton.title = `${action} vrstvu pravděpodobnosti (zdroj: ${sourceLabel})`;
}

function setProbabilityOverlayOpacity(value) {
  const parsed = Number(value);
  const opacity = Number.isFinite(parsed)
    ? Math.max(0, Math.min(100, parsed))
    : PROBABILITY_DEFAULT_OPACITY;
  probabilityOverlayOpacity = opacity;
  probabilityOpVal.textContent = String(opacity);
  if (probabilityOverlay) {
    probabilityOverlay.setOpacity(opacity / 100);
  }
}

function setProbabilityOverlayVisible(visible) {
  if (!probabilityOverlay) return;
  if (visible) {
    probabilityOverlay.setOpacity(probabilityOverlayOpacity / 100);
    probabilityOverlay.addTo(map);
  } else if (map.hasLayer(probabilityOverlay)) {
    map.removeLayer(probabilityOverlay);
  }
  probabilityOverlayVisible = visible;
  if (probabilityOpacityRow) {
    probabilityOpacityRow.hidden = !visible;
  }
  updateProbabilityControlState();
}

function createProbabilityControl() {
  if (probabilityControl) return;
  const ProbabilityToggleControl = L.Control.extend({
    options: { position: "topleft" },
    onAdd() {
      const container = L.DomUtil.create("div", "probability-control");
      const button = L.DomUtil.create("button", "probability-toggle", container);
      button.type = "button";
      button.textContent = "Pravděpodobnost";
      button.setAttribute("aria-pressed", "false");
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.disableScrollPropagation(container);
      button.addEventListener("click", () => {
        setProbabilityOverlayVisible(!probabilityOverlayVisible);
      });
      probabilityControlButton = button;
      updateProbabilityControlState();
      return container;
    },
    onRemove() {
      probabilityControlButton = null;
    },
  });
  probabilityControl = new ProbabilityToggleControl();
  probabilityControl.addTo(map);
}

function setupProbabilityOverlay(meta) {
  if (!meta || !Array.isArray(meta.mushBounds) || meta.mushBounds.length !== 4) return;
  const source = meta.probabilitySource;
  if (!Object.prototype.hasOwnProperty.call(PROBABILITY_SOURCE_LABELS, source)) return;
  const [w, s, e, n] = meta.mushBounds;
  const probe = new Image();
  probe.onload = () => {
    if (!probe.naturalWidth || !probe.naturalHeight) return;
    const pane = map.createPane("probabilityPane");
    pane.style.zIndex = "350";
    pane.style.pointerEvents = "none";
    probabilityOverlaySource = source;
    probabilityOverlay = L.imageOverlay(
      PROBABILITY_OVERLAY_URL,
      [[s, w], [n, e]],
      {
        pane: "probabilityPane",
        opacity: probabilityOverlayOpacity / 100,
        interactive: false,
      }
    );
    createProbabilityControl();
  };
  probe.onerror = () => {
    console.error("Nepodařilo se načíst vrstvu pravděpodobnosti.");
  };
  probe.src = PROBABILITY_OVERLAY_URL;
}

function getSelectedAges() {
  const ages = new Set();
  selectedMushrooms.forEach((name) => {
    const m = mushroomsByName.get(name);
    if (m && Number.isInteger(m.forest_age_index)) {
      ages.add(m.forest_age_index);
    }
  });
  return [...ages].sort((a, b) => a - b);
}

function getActiveAges() {
  if (manualRangeActive) {
    const ages = [];
    for (let age = manualAgeMin; age <= manualAgeMax; age += 1) {
      ages.push(age);
    }
    return ages;
  }
  return getSelectedAges();
}

function loadAgeGeojson(age) {
  if (ageGeojsonCache.has(age)) {
    return Promise.resolve(ageGeojsonCache.get(age));
  }
  if (ageGeojsonPromises.has(age)) {
    return ageGeojsonPromises.get(age);
  }
  const promise = fetch(`/data/age_${age}.geojson`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((geojson) => {
      ageGeojsonCache.set(age, geojson);
      ageGeojsonPromises.delete(age);
      return geojson;
    })
    .catch((err) => {
      ageGeojsonPromises.delete(age);
      throw err;
    });
  ageGeojsonPromises.set(age, promise);
  return promise;
}

function scheduleIdle(callback) {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(callback, { timeout: 1000 });
  } else {
    window.setTimeout(callback, 30);
  }
}

function prefetchAgeLayers() {
  const ages = Object.keys(FOREST_LABELS)
    .map(Number)
    .sort((a, b) => a - b);
  const buildQueue = [];
  let building = false;

  function drainBuildQueue() {
    if (building) return;
    const age = buildQueue.shift();
    if (age === undefined) return;
    building = true;
    scheduleIdle(() => {
      if (!ageLayerCache.has(age) && ageGeojsonCache.has(age)) {
        buildAgeLayer(age, ageGeojsonCache.get(age));
      }
      building = false;
      drainBuildQueue();
    });
  }

  ages.forEach((age) => {
    loadAgeGeojson(age)
      .then(() => {
        buildQueue.push(age);
        drainBuildQueue();
      })
      .catch(() => {});
  });
}

function buildAgeLayer(age, geojson) {
  const features = Array.isArray(geojson.features) ? geojson.features : [];
  if (features.length === 0) {
    ageLayerCache.set(age, null);
    return null;
  }
  const layer = L.geoJSON(geojson, {
    style: styleFor,
    onEachFeature: onEachFeature,
  });
  ageLayerCache.set(age, layer);
  return layer;
}

/* Zobrazí vrstvy pro aktivní věky lesa; již načtené vrstvy znovu nepřekresluje. */
function refreshMapLayers() {
  const ages = getActiveAges();
  const requestId = ++layerRequestId;
  const requestedAges = new Set(ages);

  activeLayers.forEach((layer, age) => {
    if (!requestedAges.has(age)) {
      map.removeLayer(layer);
      activeLayers.delete(age);
    }
  });

  if (ages.length === 0) {
    statusEl.textContent = selectedMushrooms.size
      ? ""
      : "Vyberte alespoň jednu houbu.";
    statusEl.classList.remove("empty");
    return;
  }

  const missing = [];
  ages.forEach((age) => {
    if (activeLayers.has(age)) return;
    if (ageLayerCache.has(age)) {
      const cachedLayer = ageLayerCache.get(age);
      if (cachedLayer) {
        applyLayerOpacity(cachedLayer);
        cachedLayer.addTo(map);
        activeLayers.set(age, cachedLayer);
      }
      return;
    }
    if (ageGeojsonCache.has(age)) {
      const layer = buildAgeLayer(age, ageGeojsonCache.get(age));
      if (layer) {
        applyLayerOpacity(layer);
        layer.addTo(map);
        activeLayers.set(age, layer);
      }
      return;
    }
    missing.push(age);
  });

  if (missing.length === 0) {
    if (activeLayers.size === 0) {
      statusEl.textContent = "Načítání selhalo.";
      statusEl.classList.add("empty");
    } else {
      statusEl.textContent = "";
      statusEl.classList.remove("empty");
    }
    return;
  }

  statusEl.textContent = "Načítám…";
  statusEl.classList.remove("empty");

  Promise.allSettled(missing.map((age) => loadAgeGeojson(age)))
    .then((results) => {
      if (requestId !== layerRequestId) return;

      let failed = 0;
      results.forEach((result, i) => {
        const age = missing[i];
        if (result.status === "rejected") {
          failed += 1;
          console.error(`Nepodařilo se načíst data pro věk ${age}:`, result.reason);
          return;
        }
        const layer = ageLayerCache.has(age)
          ? ageLayerCache.get(age)
          : buildAgeLayer(age, result.value);
        if (layer && !activeLayers.has(age)) {
          applyLayerOpacity(layer);
          layer.addTo(map);
          activeLayers.set(age, layer);
        }
      });

      if (failed > 0) {
        statusEl.textContent = "Chyba při načítání dat.";
        statusEl.classList.add("empty");
      } else if (activeLayers.size === 0) {
        statusEl.textContent = "Načítání selhalo.";
        statusEl.classList.add("empty");
      } else {
        statusEl.textContent = "";
        statusEl.classList.remove("empty");
      }
    });
}

function countLabel(count) {
  if (count === 1) return "1 houba";
  if (count >= 2 && count <= 4) return `${count} houby`;
  return `${count} hub`;
}

function updateSelectionUI() {
  mushListEl.querySelectorAll(".mush-card").forEach((card) => {
    const selected = selectedMushrooms.has(card.dataset.name);
    card.classList.toggle("selected", selected);
    card.setAttribute("aria-checked", selected ? "true" : "false");
    const checkbox = card.querySelector(".mush-select");
    if (checkbox) checkbox.checked = selected;
  });

  const count = selectedMushrooms.size;
  if (manualRangeActive) {
    const rangeLabel = manualAgeMin === manualAgeMax
      ? ageRangeValueLabel(manualAgeMin)
      : `${ageRangeValueLabel(manualAgeMin)} – ${ageRangeValueLabel(manualAgeMax)}`;
    selectionSummary.textContent = `Ruční výběr věku lesa: ${rangeLabel}`;
  } else if (count === 0) {
    selectionSummary.textContent = "Vyberte jednu nebo více hub.";
  } else {
    selectionSummary.textContent = `Vybráno: ${countLabel(count)}`;
  }
  clearSelectionBtn.style.display = count > 0 ? "inline-block" : "none";
  clearAgesBtn.disabled = !manualRangeActive;

  ageRangeMin.value = String(manualAgeMin);
  ageRangeMax.value = String(manualAgeMax);
  ageRangeMinLabel.textContent = ageRangeValueLabel(manualAgeMin);
  ageRangeMaxLabel.textContent = ageRangeValueLabel(manualAgeMax);
  ageRangeMin.setAttribute("aria-valuetext", ageRangeValueLabel(manualAgeMin));
  ageRangeMax.setAttribute("aria-valuetext", ageRangeValueLabel(manualAgeMax));
  ageRangeFill.style.left = `${(manualAgeMin / 7) * 100}%`;
  ageRangeFill.style.width = `${((manualAgeMax - manualAgeMin) / 7) * 100}%`;
  ageRangeMin.style.zIndex = manualAgeMin >= manualAgeMax ? "2" : "3";
  ageRangeMax.style.zIndex = manualAgeMin >= manualAgeMax ? "4" : "2";
}

function toggleMushroom(m) {
  if (selectedMushrooms.has(m.name)) {
    selectedMushrooms.delete(m.name);
  } else {
    selectedMushrooms.add(m.name);
  }
  updateSelectionUI();
  refreshMapLayers();
}

function clearSelection() {
  selectedMushrooms.clear();
  updateSelectionUI();
  refreshMapLayers();
}

function ageRangeValueLabel(age) {
  return FOREST_LABELS[age] || String(age);
}

function updateManualRangeFromInputs(changedHandle) {
  let min = Number(ageRangeMin.value);
  let max = Number(ageRangeMax.value);
  if (min > max) {
    if (changedHandle === "min") {
      min = max;
    } else {
      max = min;
    }
  }
  manualAgeMin = Math.max(0, Math.min(7, min));
  manualAgeMax = Math.max(0, Math.min(7, max));
  manualRangeActive = true;
}

function toggleAdvancedPanel() {
  const isOpen = advancedPanel.style.display !== "none";
  advancedPanel.style.display = isOpen ? "none" : "block";
  advancedToggleBtn.setAttribute("aria-expanded", isOpen ? "false" : "true");
  advancedToggleBtn.textContent = isOpen
    ? "Pokročilé: výběr věku lesa ▾"
    : "Pokročilé: výběr věku lesa ▴";
}

function clearManualAges() {
  manualRangeActive = false;
  manualAgeMin = 0;
  manualAgeMax = 7;
  updateSelectionUI();
  refreshMapLayers();
}

function showMushroom(m) {
  mushDetailEl.innerHTML = `
    <img src="/static/${escapeHtml(m.image_url)}" alt="${escapeHtml(m.name)}" class="mush-img" />
    <h3>${escapeHtml(m.name)}</h3>
    <p><strong>Jedlost:</strong> ${escapeHtml(m.edibility)}</p>
    <p>${escapeHtml(m.description)}</p>
  `;
  const detailImg = mushDetailEl.querySelector(".mush-img");
  if (detailImg) {
    detailImg.addEventListener("error", () => {
      detailImg.style.display = "none";
    });
  }
  listView.style.display = "none";
  detailView.style.display = "block";
}

function backToList() {
  mushDetailEl.innerHTML = "";
  listView.style.display = "block";
  detailView.style.display = "none";
}

function buildMushroomMenu(mushrooms) {
  mushListEl.innerHTML = "";
  mushrooms.forEach((m) => {
    mushroomsByName.set(m.name, m);

    const card = document.createElement("div");
    card.className = "mush-card";
    card.dataset.name = m.name;
    card.tabIndex = 0;
    card.setAttribute("role", "checkbox");
    card.setAttribute("aria-checked", "false");
    card.innerHTML = `
      <input type="checkbox" class="mush-select" tabindex="-1" aria-hidden="true" />
      <img src="/static/${escapeHtml(m.image_url)}" alt="${escapeHtml(m.name)}" class="mush-card-img" />
      <div class="mush-card-body">
        <div class="mush-card-name">${escapeHtml(m.name)}</div>
        <button type="button" class="mush-detail-btn">Detail</button>
      </div>
    `;

    const detailBtn = card.querySelector(".mush-detail-btn");
    detailBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      showMushroom(m);
    });

    card.addEventListener("click", () => toggleMushroom(m));
    card.addEventListener("keydown", (e) => {
      if (e.target !== card) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleMushroom(m);
      }
    });

    const cardImg = card.querySelector(".mush-card-img");
    if (cardImg) {
      cardImg.addEventListener("error", () => {
        cardImg.style.display = "none";
      });
    }
    mushListEl.appendChild(card);
  });
  updateSelectionUI();
}

// --- View switching (top bar tabs) ---

function showMushroomsView() {
  currentView = "mushrooms";
  viewMushroomsBtn.classList.add("active");
  viewPlacesBtn.classList.remove("active");
  listView.classList.add("active");
  placesListView.style.display = "none";
  placeDetailView.style.display = "none";
  if (detailView.style.display === "block") {
    backToList();
  } else {
    listView.style.display = "block";
  }
}

function showPlacesView() {
  currentView = "places";
  viewMushroomsBtn.classList.remove("active");
  viewPlacesBtn.classList.add("active");
  listView.style.display = "none";
  detailView.style.display = "none";
  placeDetailView.style.display = "none";
  placesListView.style.display = "block";
  loadPlaces();
}

function showPlaceDetailView() {
  listView.style.display = "none";
  detailView.style.display = "none";
  placesListView.style.display = "none";
  placeDetailView.style.display = "block";
}

// --- Map click popup (matches feature popup style) ---

map.on("click", (e) => {
  const { lat, lng } = e.latlng;
  L.popup({ direction: "auto", autoPanPadding: [12, 12] })
    .setLatLng([lat, lng])
    .setContent(
      `<strong>Souřadnice</strong><br>` +
      `${lat.toFixed(4)}, ${lng.toFixed(4)}`
    )
    .openOn(map);
});

opSlider.addEventListener("input", (e) => setOpacity(e.target.value));
probabilityOpSlider.addEventListener("input", (e) => setProbabilityOverlayOpacity(e.target.value));
backBtn.addEventListener("click", backToList);
clearSelectionBtn.addEventListener("click", clearSelection);
advancedToggleBtn.addEventListener("click", toggleAdvancedPanel);
clearAgesBtn.addEventListener("click", clearManualAges);

function handleRangeInput(changedHandle) {
  updateManualRangeFromInputs(changedHandle);
  updateSelectionUI();
}

ageRangeMin.addEventListener("input", () => handleRangeInput("min"));
ageRangeMin.addEventListener("change", () => {
  handleRangeInput("min");
  refreshMapLayers();
});
ageRangeMax.addEventListener("input", () => handleRangeInput("max"));
ageRangeMax.addEventListener("change", () => {
  handleRangeInput("max");
  refreshMapLayers();
});

viewMushroomsBtn.addEventListener("click", showMushroomsView);
viewPlacesBtn.addEventListener("click", showPlacesView);

// --- Init ---

syncZoomControlPosition();
setMobileDrawer(false, { restoreFocus: false });
probabilityOpSlider.value = String(PROBABILITY_DEFAULT_OPACITY);
setProbabilityOverlayOpacity(PROBABILITY_DEFAULT_OPACITY);
updateSelectionUI();
scheduleIdle(prefetchAgeLayers);

fetch("/api/meta")
  .then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  })
  .then((meta) => {
    const [w, s, e, n] = meta.mushBounds;
    map.fitBounds([[s, w], [n, e]], { padding: [40, 40] });
    statusEl.textContent = "Připraveno — vyberte jednu nebo více hub.";
    setupProbabilityOverlay(meta);
  })
  .catch((err) => {
    statusEl.textContent = "Nepodařilo se načíst metadata.";
    statusEl.classList.add("empty");
    console.error(err);
  });

fetch("/static/mushrooms.json")
  .then((r) => {
    if (!r.ok) throw new Error("seznam hub není dostupný");
    return r.json();
  })
  .then((mushrooms) => {
    buildMushroomMenu(mushrooms);
  })
  .catch((err) => {
    statusEl.textContent = "Nepodařilo se načíst seznam hub.";
    statusEl.classList.add("empty");
    console.error(err);
  });
