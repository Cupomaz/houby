const MUSH_COLOR = { 3: "#86cb66", 4: "#219b51" };

// Lesní vĕk dle indexu (odpovídá souborům age_<id>.geojson a forest_age_index v mushrooms.json)
const FOREST_LABELS = {
  0: "1–20 let", 1: "21–40 let", 2: "41–60 let", 3: "61–80 let",
  4: "81–100 let", 5: "101–120 let", 6: "121–140 let", 7: "141 a více let",
};

const map = L.map("map", { zoomControl: true }).setView([49.75, 15.45], 7);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "© OpenStreetMap contributors",
}).addTo(map);

const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const opSlider = $("opSlider");
const opVal = $("opVal");
const selectionSummary = $("selectionSummary");
const clearSelectionBtn = $("clearSelectionBtn");
const advancedToggleBtn = $("advancedToggleBtn");
const advancedPanel = $("advancedPanel");
const ageOptions = $("ageOptions");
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

let currentLayers = [];
let currentView = "mushrooms"; // "mushrooms" | "places"
let selectedMushrooms = new Set(); // názvy vybraných hub
let manualAges = new Set(); // ručně vybrané věky lesa
const mushroomsByName = new Map();
const ageGeojsonCache = new Map();
let layerRequestId = 0;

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
    { direction: "auto" }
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
  currentLayers.forEach((layer) => {
    layer.eachLayer((l) => l.setStyle({ fillOpacity: v / 100 }));
  });
}

function removeLayers() {
  currentLayers.forEach((layer) => map.removeLayer(layer));
  currentLayers = [];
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
  if (manualAges.size > 0) {
    return [...manualAges].sort((a, b) => a - b);
  }
  return getSelectedAges();
}

function loadAgeGeojson(age) {
  if (ageGeojsonCache.has(age)) {
    return Promise.resolve(ageGeojsonCache.get(age));
  }
  return fetch(`/data/age_${age}.geojson`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((geojson) => {
      ageGeojsonCache.set(age, geojson);
      return geojson;
    });
}

/* Načte a zobrazí vrstvy pro všechny aktivní věky lesa. */
function refreshMapLayers() {
  const ages = getActiveAges();
  const requestId = ++layerRequestId;
  removeLayers();

  if (ages.length === 0) {
    statusEl.textContent = selectedMushrooms.size
      ? ""
      : "Vyberte alespoň jednu houbu.";
    statusEl.classList.remove("empty");
    return;
  }

  statusEl.textContent = "Načítám…";
  statusEl.classList.remove("empty");

  Promise.allSettled(ages.map((age) => loadAgeGeojson(age)))
    .then((results) => {
      if (requestId !== layerRequestId) return;

      let failed = 0;
      let empty = 0;
      let totalFeatures = 0;

      results.forEach((result, i) => {
        const age = ages[i];
        if (result.status === "rejected") {
          failed += 1;
          console.error(`Nepodařilo se načíst data pro věk ${age}:`, result.reason);
          return;
        }
        const geojson = result.value;
        const features = Array.isArray(geojson.features) ? geojson.features : [];
        const n = features.length;
        totalFeatures += n;
        if (n === 0) {
          empty += 1;
          return;
        }
        const layer = L.geoJSON(geojson, {
          style: styleFor,
          onEachFeature: onEachFeature,
        }).addTo(map);
        currentLayers.push(layer);
      });

      if (failed > 0) {
        statusEl.textContent = "Chyba při načítání dat.";
        statusEl.classList.add("empty");
      } else if (empty > 0 && totalFeatures === 0) {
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
  if (manualAges.size > 0) {
    const labels = [...manualAges]
      .sort((a, b) => a - b)
      .map((age) => FOREST_LABELS[age] || String(age))
      .join(", ");
    selectionSummary.textContent = `Ruční výběr věku lesa: ${labels}`;
  } else if (count === 0) {
    selectionSummary.textContent = "Vyberte jednu nebo více hub.";
  } else {
    selectionSummary.textContent = `Vybráno: ${countLabel(count)}`;
  }
  clearSelectionBtn.style.display = count > 0 ? "inline-block" : "none";
  clearAgesBtn.disabled = manualAges.size === 0;
  ageOptions.querySelectorAll(".age-checkbox").forEach((checkbox) => {
    checkbox.checked = manualAges.has(Number(checkbox.value));
  });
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

function buildAgeOptions() {
  ageOptions.innerHTML = "";
  Object.keys(FOREST_LABELS)
    .map(Number)
    .sort((a, b) => a - b)
    .forEach((age) => {
      const label = document.createElement("label");
      label.className = "age-option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "age-checkbox";
      checkbox.value = String(age);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          manualAges.add(age);
        } else {
          manualAges.delete(age);
        }
        updateSelectionUI();
        refreshMapLayers();
      });

      const text = document.createElement("span");
      text.textContent = FOREST_LABELS[age];

      label.appendChild(checkbox);
      label.appendChild(text);
      ageOptions.appendChild(label);
    });
  updateSelectionUI();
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
  manualAges.clear();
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
  L.popup({ direction: "auto" })
    .setLatLng([lat, lng])
    .setContent(
      `<strong>Souřadnice</strong><br>` +
      `${lat.toFixed(4)}, ${lng.toFixed(4)}`
    )
    .openOn(map);
});

opSlider.addEventListener("input", (e) => setOpacity(e.target.value));
backBtn.addEventListener("click", backToList);
clearSelectionBtn.addEventListener("click", clearSelection);
advancedToggleBtn.addEventListener("click", toggleAdvancedPanel);
clearAgesBtn.addEventListener("click", clearManualAges);

viewMushroomsBtn.addEventListener("click", showMushroomsView);
viewPlacesBtn.addEventListener("click", showPlacesView);

// --- Init ---

buildAgeOptions();

fetch("/api/meta")
  .then((r) => r.json())
  .then((meta) => {
    const [w, s, e, n] = meta.mushBounds;
    map.fitBounds([[s, w], [n, e]], { padding: [40, 40] });
    statusEl.textContent = "Připraveno — vyberte jednu nebo více hub.";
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
