// Places module for saved places feature.
// Depends on: app.js (map), auth.js (el, currentUser, csrfToken, apiRequest, escapeHtml)

let placeMarkers = [];        // array of { marker, placeId }
let selectedPlaceId = null;   // currently selected place for detail view
let savePopup = null;         // popup for "click map to save"

// DOM refs
const placesListView = el("placesListView");
const placeDetailView = el("placeDetailView");
const placesListEl = el("placesList");
const placeDetailEl = el("placeDetail");
const placeBackBtn = el("placeBackToList");
const placesBackBtn = el("placesBackToList");
const placeEditBtn = el("placeEditBtn");
const placeDeleteBtn = el("placeDeleteBtn");
const placeEditForm = el("placeEditForm");
const placeEditName = el("placeEditName");
const placeEditNote = el("placeEditNote");
const placeEditSpecies = el("placeEditSpecies");
const placeEditSaveBtn = el("placeEditSaveBtn");
const placeEditCancelBtn = el("placeEditCancelBtn");
const placeEditMessage = el("placeEditMessage");
const placeHarvestSection = el("placeHarvestSection");
const placeHarvestList = el("placeHarvestList");
const placeHarvestForm = el("placeHarvestForm");
const placeHarvestAddBtn = el("placeHarvestAddBtn");
const placeHarvestDate = el("placeHarvestDate");
const placeHarvestRating = el("placeHarvestRating");
const placeHarvestNote = el("placeHarvestNote");
const placeHarvestEntryId = el("placeHarvestEntryId");
const placeHarvestSaveBtn = el("placeHarvestSaveBtn");
const placeHarvestCancelBtn = el("placeHarvestCancelBtn");
const placeHarvestMessage = el("placeHarvestMessage");
const placesToggleBtn = el("placesToggleBtn");
const placesRefreshBtn = el("placesRefreshBtn");
const placesCount = el("placesCount");
const placesEmpty = el("placesEmpty");

// Existing views from app.js (listView, detailView already declared there)


function showPlaceMessage(elId, text, kind = "error") {
  const messageEl = el(elId);
  if (!messageEl) return;
  messageEl.textContent = text;
  messageEl.className = "hint " + kind;
  messageEl.style.display = text ? "block" : "none";
}


function populateSpeciesSelect(selectEl) {
  fetch("/static/mushrooms.json")
    .then((r) => r.json())
    .then((mushrooms) => {
      mushrooms.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m.name;
        opt.textContent = m.name;
        selectEl.appendChild(opt);
      });
    })
    .catch(() => {});
}


function clearViews() {
  listView.style.display = "none";
  detailView.style.display = "none";
  placesListView.style.display = "none";
  placeDetailView.style.display = "none";
}


function showPlacesList() {
  clearViews();
  placesListView.style.display = "block";
  loadPlaces();
}


function showPlaceDetail(place) {
  clearViews();
  placeDetailView.style.display = "block";
  selectedPlaceId = place.id;
  placeEditForm.style.display = "none";
  placeEditBtn.style.display = "inline-block";
  placeDeleteBtn.style.display = "inline-block";

  const speciesText = place.species ? `Druh: ${escapeHtml(place.species)}` : "";
  const noteText = place.private_note ? `<p><strong>Poznámka:</strong> ${escapeHtml(place.private_note)}</p>` : "";
  const created = place.created_at ? new Date(place.created_at).toLocaleDateString("cs-CZ") : "";

  placeDetailEl.innerHTML = `
    <h3 style="margin:0 0 4px 0;">${escapeHtml(place.name)}</h3>
    <p><strong>Souřadnice:</strong> ${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}</p>
    ${speciesText ? `<p><strong>${speciesText}</strong></p>` : ""}
    ${noteText}
    ${created ? `<p class="hint" style="margin:0;">Uloženo: ${created}</p>` : ""}
  `;

  // Reset harvest log UI for this place
  placeHarvestForm.style.display = "none";
  placeHarvestMessage.style.display = "none";
  placeHarvestEntryId.value = "";
  placeHarvestDate.value = "";
  placeHarvestRating.value = "3";
  placeHarvestNote.value = "";

  // Center map on place
  map.setView([place.lat, place.lon], 13);
  highlightPlaceMarker(place.id);
  loadHarvestEntries(place.id);
}


function highlightPlaceMarker(placeId) {
  placeMarkers.forEach(({ marker, placeId: pid }) => {
    if (pid === placeId) {
      marker.openPopup();
    }
  });
}


function loadPlaces() {
  if (!currentUser) return;
  placesListEl.innerHTML = "";
  placesEmpty.style.display = "none";
  placesCount.textContent = "";

  apiRequest("/api/places")
    .then((data) => {
      const places = data.places || [];
      placesCount.textContent = places.length === 1 ? "1 místo" : places.length + " míst";

      // Clear old markers
      placeMarkers.forEach(({ marker }) => map.removeLayer(marker));
      placeMarkers = [];

      if (places.length === 0) {
        placesEmpty.style.display = "block";
        return;
      }

      places.forEach((place) => {
        // List item
        const item = document.createElement("div");
        item.className = "mush-card place-card";
        item.innerHTML = `
          <div class="place-card-body">
            <div class="place-card-name">${escapeHtml(place.name)}</div>
            <div class="place-card-coords" style="font-size:11px; color:#666;">${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}</div>
            ${place.species ? `<div class="place-card-species" style="font-size:11px;">${escapeHtml(place.species)}</div>` : ""}
          </div>
        `;
        item.onclick = () => showPlaceDetail(place);
        placesListEl.appendChild(item);

        // Map marker
        const marker = L.marker([place.lat, place.lon]).addTo(map);
        marker.bindPopup(
          `<strong>${escapeHtml(place.name)}</strong><br>${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}` +
          (place.species ? `<br>${escapeHtml(place.species)}` : ""),
          { direction: "auto" }
        );
        marker.on("click", () => showPlaceDetail(place));
        placeMarkers.push({ marker, placeId: place.id });
      });
    })
    .catch((err) => {
      showPlaceMessage("placesCount", err.message || "Chyba při načítání míst.", "error");
    });
}


function setupMapClickSave() {
  map.on("click", (e) => {
    if (!currentUser) return;
    const { lat, lng } = e.latlng;

    // Remove existing save popup
    if (savePopup) {
      map.closePopup(savePopup);
    }

    const content = document.createElement("div");
    content.style.minWidth = "200px";

    const label = document.createElement("div");
    label.textContent = "Název místa:";
    label.style.fontSize = "13px";
    label.style.marginBottom = "6px";
    content.appendChild(label);

    const input = document.createElement("input");
    input.type = "text";
    input.id = "savePlaceName";
    input.placeholder = "Např. Oblíbené místo";
    input.maxLength = "100";
    input.style.width = "100%";
    input.style.padding = "6px 8px";
    input.style.fontSize = "13px";
    input.style.border = "1px solid #cddfe4";
    input.style.borderRadius = "4px";
    content.appendChild(input);

    const btns = document.createElement("div");
    btns.style.display = "flex";
    btns.style.gap = "6px";
    btns.style.marginTop = "8px";

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.textContent = "Uložit";
    saveBtn.style.padding = "6px 12px";
    saveBtn.style.fontSize = "13px";
    saveBtn.style.background = "#1a4a2f";
    saveBtn.style.color = "#fff";
    saveBtn.style.border = "none";
    saveBtn.style.borderRadius = "4px";
    saveBtn.style.cursor = "pointer";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "Zrušit";
    cancelBtn.style.padding = "6px 12px";
    cancelBtn.style.fontSize = "13px";
    cancelBtn.style.background = "#fff";
    cancelBtn.style.border = "1px solid #cddfe4";
    cancelBtn.style.borderRadius = "4px";
    cancelBtn.style.cursor = "pointer";

    btns.appendChild(saveBtn);
    btns.appendChild(cancelBtn);
    content.appendChild(btns);

    savePopup = L.popup({ maxWidth: 250 })
      .setLatLng([lat, lng])
      .setContent(content)
      .openOn(map);

    input.focus();

    saveBtn.onclick = () => {
      const name = input.value.trim();
      if (!name) {
        input.focus();
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = "Ukládání…";
      apiRequest("/api/places", {
        method: "POST",
        body: JSON.stringify({ name, lat, lon: lng }),
      })
        .then((data) => {
          map.closePopup(savePopup);
          savePopup = null;
          if (currentUser) loadPlaces();
        })
        .catch((err) => {
          saveBtn.disabled = false;
          saveBtn.textContent = "Uložit";
          const msg = document.createElement("div");
          msg.textContent = err.message || "Uložení se nezdařilo.";
          msg.style.color = "#b00020";
          msg.style.fontSize = "11px";
          msg.style.marginTop = "6px";
          content.appendChild(msg);
        });
    };

    cancelBtn.onclick = () => {
      map.closePopup(savePopup);
      savePopup = null;
    };
  });
}


// --- Edit/delete handlers ---

placeBackBtn.addEventListener("click", () => {
  clearViews();
  listView.style.display = "block";
  selectedPlaceId = null;
});

placesBackBtn.addEventListener("click", () => {
  clearViews();
  listView.style.display = "block";
  selectedPlaceId = null;
});

placeEditBtn.addEventListener("click", () => {
  placeEditBtn.style.display = "none";
  placeDeleteBtn.style.display = "none";
  placeEditForm.style.display = "block";
  placeEditMessage.style.display = "none";

  apiRequest(`/api/places/${selectedPlaceId}`)
    .then((data) => {
      const p = data.place;
      placeEditName.value = p.name || "";
      placeEditNote.value = p.private_note || "";
      placeEditSpecies.value = p.species || "";
    })
    .catch(() => {
      showPlaceMessage("placeEditMessage", "Chyba při načítání dat.", "error");
    });
});

placeEditCancelBtn.addEventListener("click", () => {
  placeEditForm.style.display = "none";
  placeEditBtn.style.display = "inline-block";
  placeDeleteBtn.style.display = "inline-block";
  placeEditMessage.style.display = "none";
});

placeEditSaveBtn.addEventListener("click", async () => {
  placeEditSaveBtn.disabled = true;
  placeEditSaveBtn.textContent = "Ukládání…";
  try {
    const data = await apiRequest(`/api/places/${selectedPlaceId}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: placeEditName.value.trim(),
        private_note: placeEditNote.value,
        species: placeEditSpecies.value || null,
      }),
    });
    placeEditForm.style.display = "none";
    placeEditBtn.style.display = "inline-block";
    placeDeleteBtn.style.display = "inline-block";
    showPlaceDetail(data.place);
    loadPlaces();
  } catch (err) {
    placeEditSaveBtn.disabled = false;
    placeEditSaveBtn.textContent = "Uložit";
    showPlaceMessage("placeEditMessage", err.message || "Uložení se nezdařilo.", "error");
  }
});

placeDeleteBtn.addEventListener("click", () => {
  if (!confirm("Opravdu chcete toto místo smazat?")) return;
  placeDeleteBtn.disabled = true;
  placeDeleteBtn.textContent = "Mazání…";
  apiRequest(`/api/places/${selectedPlaceId}`, { method: "DELETE" })
    .then(() => {
      clearViews();
      listView.style.display = "block";
      selectedPlaceId = null;
      loadPlaces();
    })
    .catch((err) => {
      placeDeleteBtn.disabled = false;
      placeDeleteBtn.textContent = "Smazat";
      showPlaceMessage("placeEditMessage", err.message || "Mazání se nezdařilo.", "error");
    });
});


// --- Harvest log ---

function showHarvestMessage(text, kind = "error") {
  placeHarvestMessage.textContent = text;
  placeHarvestMessage.className = "hint place-harvest-message " + kind;
  placeHarvestMessage.style.display = text ? "block" : "none";
}

function loadHarvestEntries(placeId) {
  if (!placeId) return;
  placeHarvestList.innerHTML = "";
  apiRequest(`/api/places/${placeId}/harvest`)
    .then((data) => {
      const entries = data.entries || [];
      renderHarvestList(entries);
    })
    .catch((err) => {
      placeHarvestList.textContent = err.message || "Chyba při načítání deníku sběru.";
      placeHarvestList.style.color = "#b00020";
    });
}

function formatDateCs(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("cs-CZ");
}

function ratingStars(rating) {
  let stars = "";
  for (let i = 1; i <= 5; i++) stars += i <= rating ? "★" : "☆";
  return stars;
}

function renderHarvestList(entries) {
  placeHarvestList.innerHTML = "";
  entries.forEach((entry) => {
    const div = document.createElement("div");
    div.className = "place-harvest-entry";
    div.dataset.entryId = entry.id;
    const noteHtml = entry.note
      ? `<div class="note">${escapeHtml(entry.note)}</div>`
      : "";
    div.innerHTML = `
      <div class="place-harvest-entry-info">
        <div class="date">${formatDateCs(entry.date)}</div>
        <div class="rating">${escapeHtml(ratingStars(entry.rating))} <span>Hodnocení: ${entry.rating} / 5</span></div>
        ${noteHtml}
      </div>
      <div class="place-harvest-entry-actions">
        <button type="button" class="place-harvest-edit place-btn">Upravit</button>
        <button type="button" class="place-harvest-delete place-btn place-delete">Smazat</button>
      </div>
    `;
    placeHarvestList.appendChild(div);
  });
}

function openHarvestForm(entry) {
  placeHarvestForm.style.display = "flex";
  placeHarvestAddBtn.style.display = "none";
  placeHarvestMessage.style.display = "none";
  if (entry) {
    placeHarvestEntryId.value = entry.id;
    placeHarvestDate.value = entry.date || "";
    placeHarvestRating.value = entry.rating || 3;
    placeHarvestNote.value = entry.note || "";
  } else {
    placeHarvestEntryId.value = "";
    placeHarvestDate.value = new Date().toISOString().split("T")[0];
    placeHarvestRating.value = "3";
    placeHarvestNote.value = "";
  }
  placeHarvestDate.focus();
}

function closeHarvestForm() {
  placeHarvestForm.style.display = "none";
  placeHarvestAddBtn.style.display = "inline-block";
  placeHarvestMessage.style.display = "none";
  placeHarvestEntryId.value = "";
  placeHarvestDate.value = "";
  placeHarvestRating.value = "3";
  placeHarvestNote.value = "";
}

placeHarvestAddBtn.addEventListener("click", () => openHarvestForm(null));

placeHarvestCancelBtn.addEventListener("click", () => closeHarvestForm());

placeHarvestList.addEventListener("click", (e) => {
  const entryDiv = e.target.closest(".place-harvest-entry");
  if (!entryDiv) return;
  const entryId = parseInt(entryDiv.dataset.entryId, 10);
  if (e.target.classList.contains("place-harvest-edit")) {
    apiRequest(`/api/places/${selectedPlaceId}/harvest/${entryId}`)
      .then((data) => openHarvestForm(data.entry))
      .catch(() => showHarvestMessage("Chyba při načítání záznamu.", "error"));
  } else if (e.target.classList.contains("place-harvest-delete")) {
    if (!confirm("Opravdu chcete tento záznam o sklizni smazat?")) return;
    const btn = e.target;
    btn.disabled = true;
    btn.textContent = "Mazání…";
    apiRequest(`/api/places/${selectedPlaceId}/harvest/${entryId}`, {
      method: "DELETE",
    })
      .then(() => {
        closeHarvestForm();
        loadHarvestEntries(selectedPlaceId);
      })
      .catch((err) => {
        btn.disabled = false;
        btn.textContent = "Smazat";
        showHarvestMessage(err.message || "Mazání se nezdařilo.", "error");
      });
  }
});

placeHarvestSaveBtn.addEventListener("click", async () => {
  placeHarvestSaveBtn.disabled = true;
  placeHarvestSaveBtn.textContent = "Ukládání…";
  showHarvestMessage("");
  const entryId = placeHarvestEntryId.value;
  const body = {
    date: placeHarvestDate.value,
    rating: parseInt(placeHarvestRating.value, 10),
    note: placeHarvestNote.value || null,
  };
  const isEdit = !!entryId;
  const path = isEdit
    ? `/api/places/${selectedPlaceId}/harvest/${entryId}`
    : `/api/places/${selectedPlaceId}/harvest`;
  try {
    await apiRequest(path, {
      method: isEdit ? "PATCH" : "POST",
      body: JSON.stringify(body),
    });
    closeHarvestForm();
    loadHarvestEntries(selectedPlaceId);
  } catch (err) {
    placeHarvestSaveBtn.disabled = false;
    placeHarvestSaveBtn.textContent = "Uložit";
    showHarvestMessage(err.message || "Uložení se nezdařilo.", "error");
  }
});


// --- Toggle ---

placesToggleBtn.addEventListener("click", () => {
  if (placesListView.style.display === "block") {
    clearViews();
    listView.style.display = "block";
  } else {
    showPlacesList();
  }
});

placesRefreshBtn.addEventListener("click", loadPlaces);


// --- Species dropdowns ---
populateSpeciesSelect(placeEditSpecies);


// --- Init ---
setupMapClickSave();
