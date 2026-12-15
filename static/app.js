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

const listView = $("mushroomListView");
const detailView = $("mushroomDetailView");
const mushListEl = $("mushList");
const mushDetailEl = $("mushDetail");
const backBtn = $("backToList");

const viewMushroomsBtn = $("viewMushroomsBtn");
const viewPlacesBtn = $("viewPlacesBtn");
const placesListView = $("placesListView");
const placeDetailView = $("placeDetailView");

let currentLayer = null;
let currentAge = null;
let currentView = "mushrooms"; // "mushrooms" | "places"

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
  if (currentLayer) {
    currentLayer.eachLayer((l) => l.setStyle({ fillOpacity: v / 100 }));
  }
}

function removeLayer() {
  if (currentLayer) {
    map.removeLayer(currentLayer);
    currentLayer = null;
  }
  currentAge = null;
}

/* Načte a zobrazí vrstvu pro daný věk lesa. */
function showAgeLayer(age, label) {
  currentAge = age;
  if (currentLayer) {
    map.removeLayer(currentLayer);
    currentLayer = null;
  }
  statusEl.textContent = "Načítám…";
  statusEl.classList.remove("empty");
  fetch(`/data/age_${age}.geojson`)
    .then((r) => {
      if (!r.ok) return { type: "FeatureCollection", features: [] };
      return r.json();
    })
    .then((geojson) => {
      currentLayer = L.geoJSON(geojson, {
        style: styleFor,
        onEachFeature: onEachFeature,
      }).addTo(map);
      const n = geojson.features.length;
      if (n === 0) {
        statusEl.textContent = "Načítání selhalo.";
        statusEl.classList.add("empty");
      } else {
        statusEl.textContent = "";
        statusEl.classList.remove("empty");
      }
    })
    .catch((err) => {
      statusEl.textContent = "Chyba při načítání dat.";
      statusEl.classList.add("empty");
      console.error(err);
    });
}

function showMushroom(m) {
  showAgeLayer(m.forest_age_index, m.name);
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
  removeLayer();
  statusEl.textContent = "";
  statusEl.classList.remove("empty");
  mushDetailEl.innerHTML = "";
  listView.style.display = "block";
  detailView.style.display = "none";
}

function buildMushroomMenu(mushrooms) {
  mushListEl.innerHTML = "";
  mushrooms.forEach((m) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "mush-card";
    card.onclick = () => showMushroom(m);
    card.innerHTML = `
      <img src="/static/${escapeHtml(m.image_url)}" alt="${escapeHtml(m.name)}" class="mush-card-img" />
      <div class="mush-card-body">
        <div class="mush-card-name">${escapeHtml(m.name)}</div>
      </div>
    `;
    const cardImg = card.querySelector(".mush-card-img");
    if (cardImg) {
      cardImg.addEventListener("error", () => {
        cardImg.style.display = "none";
      });
    }
    mushListEl.appendChild(card);
  });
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

viewMushroomsBtn.addEventListener("click", showMushroomsView);
viewPlacesBtn.addEventListener("click", showPlacesView);

// --- Init ---

fetch("/api/meta")
  .then((r) => r.json())
  .then((meta) => {
    const [w, s, e, n] = meta.mushBounds;
    map.fitBounds([[s, w], [n, e]], { padding: [40, 40] });
    statusEl.textContent = "Připraveno — vyberte houbu.";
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
