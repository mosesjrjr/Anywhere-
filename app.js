import "./location.js";
import {
  auth,
  db,
  collection,
  addDoc,
  serverTimestamp,
  onAuthStateChanged
} from "./firebase.js";

import { getDestinations } from "./destinations.js";

import {
  saveDestination,
  getSavedDestinations,
  removeSavedDestination
} from "./saved.js";

// ======================================
// HELPERS
// ======================================

const $ = selector => document.querySelector(selector);

const escapeHTML = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

const safeNumber = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const money = value =>
  safeNumber(value) === 0
    ? "Free"
    : `$${safeNumber(value).toLocaleString("en-US")}`;

const safeImage = value => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
};

function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
}

// ======================================
// FALLBACK DESTINATIONS
// ======================================

const fallbackPlaces = [
  {
    id: "lagos-nigeria",
    name: "Lagos",
    country: "Nigeria",
    region: "Africa",
    category: ["culture", "food", "adventure"],
    mood: ["culture", "food", "adventure"],
    price: 15,
    hours: 4,
    description: "Discover the energy, beaches, markets and creative culture of Lagos.",
    image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1000&q=80",
    tip: "Explore local food and cultural attractions."
  },
  {
    id: "cape-town",
    name: "Cape Town",
    country: "South Africa",
    region: "Africa",
    category: ["nature", "adventure", "relax"],
    mood: ["nature", "adventure"],
    price: 35,
    hours: 6,
    description: "A beautiful city surrounded by mountains, beaches and ocean views.",
    image: "https://images.unsplash.com/photo-1580060839134-75a5edca2e99?auto=format&fit=crop&w=1000&q=80",
    tip: "Check local weather before outdoor activities."
  },
  {
    id: "marrakech",
    name: "Marrakech",
    country: "Morocco",
    region: "Africa",
    category: ["culture", "food", "unique"],
    mood: ["culture", "food"],
    price: 25,
    hours: 4,
    description: "Explore colourful markets, historic architecture and Moroccan food.",
    image: "https://images.unsplash.com/photo-1539020140153-e479b8c22e70?auto=format&fit=crop&w=1000&q=80",
    tip: "Respect local customs when visiting religious places."
  },
  {
    id: "kyoto",
    name: "Kyoto",
    country: "Japan",
    region: "Asia",
    category: ["culture", "nature", "relax"],
    mood: ["culture", "relax"],
    price: 30,
    hours: 5,
    description: "Discover traditional streets, gardens and beautiful temples.",
    image: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=80",
    tip: "Visit popular attractions early to avoid crowds."
  },
  {
    id: "bali",
    name: "Bali",
    country: "Indonesia",
    region: "Asia",
    category: ["nature", "relax", "adventure"],
    mood: ["nature", "relax"],
    price: 40,
    hours: 6,
    description: "Find tropical beaches, rice terraces and peaceful landscapes.",
    image: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1000&q=80",
    tip: "Check local transport and access conditions."
  },
  {
    id: "lisbon",
    name: "Lisbon",
    country: "Portugal",
    region: "Europe",
    category: ["culture", "food", "unique"],
    mood: ["culture", "food"],
    price: 25,
    hours: 4,
    description: "Enjoy historic streets, architecture and local cuisine.",
    image: "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=1000&q=80",
    tip: "Comfortable walking shoes are useful on the hills."
  },
  {
    id: "banff",
    name: "Banff",
    country: "Canada",
    region: "North America",
    category: ["nature", "adventure"],
    mood: ["nature", "adventure"],
    price: 50,
    hours: 6,
    description: "Explore mountain scenery, lakes and beautiful outdoor landscapes.",
    image: "https://images.unsplash.com/photo-1503614472-8c93d56cd7b7?auto=format&fit=crop&w=1000&q=80",
    tip: "Check park access and seasonal conditions."
  },
  {
    id: "queenstown",
    name: "Queenstown",
    country: "New Zealand",
    region: "Oceania",
    category: ["adventure", "nature"],
    mood: ["adventure", "nature"],
    price: 60,
    hours: 5,
    description: "Discover dramatic mountains, lakes and outdoor experiences.",
    image: "https://images.unsplash.com/photo-1507699622108-4be3abd695ad?auto=format&fit=crop&w=1000&q=80",
    tip: "Check activity requirements and weather conditions."
  }
];

// ======================================
// APPLICATION STATE
// ======================================

let places = [];
let savedIds = new Set();
let currentUser = null;
let activeMood = "all";
let showingSaved = false;

// ======================================
// NORMALIZE DESTINATIONS
// ======================================

function normalizeDestination(place) {
  const categories = Array.isArray(place.category)
    ? place.category
    : [place.category].filter(Boolean);

  const moods = Array.isArray(place.mood)
    ? place.mood
    : [place.mood].filter(Boolean);

  return {
    id: String(place.id || ""),
    name: String(place.name || "Unknown destination"),
    country: String(place.country || ""),
    region: String(place.region || ""),
    category: categories.map(x => String(x).toLowerCase()),
    mood: moods.map(x => String(x).toLowerCase()),
    price: safeNumber(
      place.estimated_price ?? place.price,
      0
    ),
    hours: Math.max(
      1,
      safeNumber(place.estimated_hours ?? place.hours, 3)
    ),
    description: String(place.description || ""),
    image: safeImage(place.image_url || place.image),
    tip: String(place.travel_tip || place.tip || ""),
    bestSeason: String(place.best_season || "")
  };
}

// ======================================
// LOAD DESTINATIONS
// ======================================

async function loadDestinations() {
  const grid = $("#destinationGrid");

  if (grid) {
    grid.innerHTML = "<p>Discovering destinations...</p>";
  }

  try {
    const remotePlaces = await getDestinations();

    places = remotePlaces.length
      ? remotePlaces.map(normalizeDestination)
      : fallbackPlaces.map(normalizeDestination);

  } catch (error) {
    console.error("Destination loading error:", error);
    places = fallbackPlaces.map(normalizeDestination);
    showToast("Showing sample destinations while reconnecting.");
  }

  render();
  updateSavedCount();
  showDailyDiscovery();
}

// ======================================
// DESTINATION CARDS
// ======================================

function destinationCard(place) {
  const image = place.image
    ? `style="background-image:url('${escapeHTML(place.image)}')"`
    : "";

  const isSaved = savedIds.has(place.id);

  return `
    <article class="destination-card">
      <div class="card-image" ${image}>
        <span class="card-region">${escapeHTML(place.region)}</span>

        <button
          class="save-btn ${isSaved ? "saved" : ""}"
          type="button"
          data-save="${escapeHTML(place.id)}"
          aria-label="${isSaved ? "Remove saved destination" : "Save destination"}"
        >${isSaved ? "♥" : "♡"}</button>
      </div>

      <div class="card-body">
        <div class="card-title-row">
          <div>
            <h3>${escapeHTML(place.name)}</h3>
            <span class="card-country">${escapeHTML(place.country)}</span>
          </div>
        </div>

        <p class="card-description">
          ${escapeHTML(place.description)}
        </p>

        <div class="card-footer">
          <strong>${money(place.price)}</strong>
          <span>${place.hours} hours</span>

          <button
            class="card-open"
            type="button"
            data-open="${escapeHTML(place.id)}"
          >Explore ↗</button>
        </div>
      </div>
    </article>
  `;
}

// ======================================
// FILTERING
// ======================================

function filteredPlaces() {
  const category = $("#categoryFilter")?.value || "all";
  const budget = $("#budgetFilter")?.value || "any";
  const time = $("#timeFilter")?.value || "any";
  const region = $("#regionFilter")?.value || "all";
  const search = ($("#searchInput")?.value || "")
    .trim()
    .toLowerCase();

  return places.filter(place => {
    const matchesCategory =
      category === "all" ||
      place.category.includes(category);

    const matchesBudget =
      budget === "any" ||
      place.price <= Number(budget);

    const matchesTime =
      time === "any" ||
      place.hours <= Number(time);

    const matchesRegion =
      region === "all" ||
      place.region.toLowerCase() === region.toLowerCase();

    const matchesMood =
      activeMood === "all" ||
      place.category.includes(activeMood) ||
      place.mood.includes(activeMood);

    const searchText =
      `${place.name} ${place.country} ${place.region} ${place.description}`
        .toLowerCase();

    const matchesSearch =
      !search || searchText.includes(search);

    const matchesSaved =
      !showingSaved || savedIds.has(place.id);

    return (
      matchesCategory &&
      matchesBudget &&
      matchesTime &&
      matchesRegion &&
      matchesMood &&
      matchesSearch &&
      matchesSaved
    );
  });
}

function render() {
  const grid = $("#destinationGrid");
  if (!grid) return;

  const results = filteredPlaces();

  grid.innerHTML = results
    .map(destinationCard)
    .join("");

  $("#resultsCount").textContent =
    `${results.length} ${results.length === 1 ? "destination" : "destinations"}`;

  $("#resultsLabel").textContent =
    showingSaved ? "Your saved discoveries" : "Discover these experiences";

  $("#emptyState").classList.toggle(
    "hidden",
    results.length > 0
  );
}

// ======================================
// FILTER RESET
// ======================================

function resetFilters() {
  ["categoryFilter", "budgetFilter", "timeFilter", "regionFilter"]
    .forEach(id => {
      const element = document.getElementById(id);
      if (element) {
        element.selectedIndex = 0;
      }
    });

  if ($("#searchInput")) $("#searchInput").value = "";

  activeMood = "all";
  showingSaved = false;

  document.querySelectorAll(".mood-card").forEach(card => {
    card.classList.remove("selected");
  });

  render();
}

// ======================================
// SAVED DESTINATIONS
// ======================================

function guestSavedIds() {
  try {
    return JSON.parse(
      localStorage.getItem("anywhere_saved") || "[]"
    );
  } catch {
    return [];
  }
}

function saveGuestIds() {
  localStorage.setItem(
    "anywhere_saved",
    JSON.stringify([...savedIds])
  );
}

async function refreshSaved() {
  if (currentUser) {
    try {
      const saved = await getSavedDestinations();
      savedIds = new Set(
        saved.map(item => item.destinationId)
      );
    } catch (error) {
      console.error("Could not load saved destinations:", error);
    }
  } else {
    savedIds = new Set(guestSavedIds());
  }

  updateSavedCount();
  render();
}

function updateSavedCount() {
  const count = $("#savedCount");
  if (count) count.textContent = savedIds.size;
}

async function toggleSaved(id) {
  if (!id) return;

  try {
    if (savedIds.has(id)) {
      if (currentUser) {
        await removeSavedDestination(id);
      } else {
        savedIds.delete(id);
        saveGuestIds();
      }

      savedIds.delete(id);
      showToast("Removed from saved discoveries.");

    } else {
      if (currentUser) {
        await saveDestination(id);
      } else {
        savedIds.add(id);
        saveGuestIds();
      }

      savedIds.add(id);
      showToast(
        currentUser
          ? "Destination saved."
          : "Saved on this device. Sign in to sync your discoveries."
      );
    }

    updateSavedCount();
    render();

  } catch (error) {
    console.error(error);
    showToast(error.message || "Could not update saved destinations.");
  }
}

function showSaved() {
  showingSaved = !showingSaved;

  $("#savedNav").classList.toggle("active", showingSaved);

  $("#explore").scrollIntoView({
    behavior: "smooth"
  });

  render();
}

// ======================================
// DESTINATION DETAILS
// ======================================

function openDetail(id) {
  const place = places.find(item => item.id === id);
  if (!place) return;

  const image = place.image
    ? `style="background-image:url('${escapeHTML(place.image)}')"`
    : "";

  $("#modalContent").innerHTML = `
    <div class="modal-hero" ${image}></div>

    <div class="modal-body">
      <p class="eyebrow">${escapeHTML(place.region)}</p>

      <h2 id="modalTitle">${escapeHTML(place.name)}</h2>

      <p>${escapeHTML(place.country)}</p>

      <p>${escapeHTML(place.description)}</p>

      <div class="modal-tags">
        ${place.category.map(category =>
          `<span>${escapeHTML(category)}</span>`
        ).join("")}
      </div>

      <p><strong>Estimated budget:</strong> ${money(place.price)}</p>
      <p><strong>Estimated time:</strong> ${place.hours} hours</p>

      ${place.bestSeason
        ? `<p><strong>Best season:</strong> ${escapeHTML(place.bestSeason)}</p>`
        : ""}

      ${place.tip
        ? `<p><strong>Travel tip:</strong> ${escapeHTML(place.tip)}</p>`
        : ""}

      <div class="modal-actions">
        <button
          class="btn btn-teal"
          type="button"
          data-save="${escapeHTML(place.id)}"
        >
          ${savedIds.has(place.id) ? "Remove saved" : "Save destination"}
        </button>
      </div>
    </div>
  `;

  $("#modalBackdrop").classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeDetail() {
  $("#modalBackdrop").classList.add("hidden");
  document.body.style.overflow = "";
}

// ======================================
// SURPRISE ME
// ======================================

function surprise() {
  const choices = filteredPlaces().length
    ? filteredPlaces()
    : places;

  if (!choices.length) {
    showToast("No destinations are available yet.");
    return;
  }

  const choice = choices[
    Math.floor(Math.random() * choices.length)
  ];

  openDetail(choice.id);
}

// ======================================
// DAY PLANNER
// ======================================

function plannerSubmit(event) {
  event.preventDefault();

  const location = $("#plannerLocation").value
    .trim()
    .toLowerCase();

  const time = safeNumber($("#plannerTime").value, 48);
  const budget = safeNumber($("#plannerBudget").value, 500);
  const mood = $("#plannerMood").value;

  const words = location.split(/[\s,]+/).filter(Boolean);

  let matches = places.filter(place => {
    const text =
      `${place.name} ${place.country} ${place.region}`
        .toLowerCase();

    const matchesLocation =
      !words.length ||
      words.every(word => text.includes(word));

    const matchesMood =
      mood === "any" ||
      place.category.includes(mood) ||
      place.mood.includes(mood);

    return (
      place.hours <= time &&
      place.price <= budget &&
      matchesLocation &&
      matchesMood
    );
  });

  if (!matches.length) {
    matches = places.filter(place =>
      place.hours <= time &&
      place.price <= budget
    );
  }

  const panel = $("#plannerResults");

  panel.innerHTML = `
    <h3>Your experience starting points</h3>

    <p class="muted">
      Suggestions are inspiration. Check local details before travelling.
    </p>

    <div class="planner-result-list">
      ${
        matches.length
          ? matches.slice(0, 3).map(place => `
              <div class="planner-mini">
                <b>${escapeHTML(place.name)}</b>
                ${escapeHTML(place.country)}
                <br><br>
                ${money(place.price)} · ${place.hours} hours
                <br>
                <button
                  class="card-open"
                  type="button"
                  data-open="${escapeHTML(place.id)}"
                >View details ↗</button>
              </div>
          `).join("")
          : "<p>No destinations are available yet. Please try again later.</p>"
      }
    </div>
  `;

  panel.classList.remove("hidden");
  panel.scrollIntoView({
    behavior: "smooth",
    block: "nearest"
  });
}

// ======================================
// DAILY DISCOVERY
// ======================================

function showDailyDiscovery() {
  if (!places.length) return;

  const index = new Date().getDate() % places.length;
  const place = places[index];

  $("#dailyName").textContent = place.name;
  $("#dailyDescription").textContent =
    `${place.country} — ${place.description}`;

  const image = $(".daily-image");

  if (image && place.image) {
    image.style.backgroundImage = `url("${place.image}")`;
  }

  $("#dailyCard").dataset.destination = place.id;
}

// ======================================
// NEWSLETTER
// ======================================

async function newsletterSubmit(event) {
  event.preventDefault();

  const email = $("#newsletterEmail").value
    .trim()
    .toLowerCase();

  const message = $("#newsletterMessage");
  const button = $("#newsletterForm button");

  if (!email) return;

  button.disabled = true;
  message.textContent = "Submitting...";

  try {
    await addDoc(collection(db, "newsletter"), {
      email,
      createdAt: serverTimestamp()
    });

    message.textContent = "Thank you for subscribing!";
    $("#newsletterForm").reset();

  } catch (error) {
    console.error("Newsletter error:", error);
    message.textContent =
      "Subscription could not be completed. Please try again.";
  } finally {
    button.disabled = false;
  }
}

// ======================================
// EVENT LISTENERS
// ======================================

$("#searchForm")?.addEventListener("submit", event => {
  event.preventDefault();
  showingSaved = false;
  render();

  $("#explore").scrollIntoView({
    behavior: "smooth"
  });
});

$("#searchInput")?.addEventListener("input", render);

[
  "categoryFilter",
  "budgetFilter",
  "timeFilter",
  "regionFilter"
].forEach(id => {
  document.getElementById(id)?.addEventListener("change", render);
});

$("#clearFilters")?.addEventListener("click", resetFilters);
$("#emptyReset")?.addEventListener("click", resetFilters);

$("#savedNav")?.addEventListener("click", showSaved);

$("#heroSurprise")?.addEventListener("click", surprise);
$("#surpriseButton")?.addEventListener("click", surprise);

$("#plannerForm")?.addEventListener("submit", plannerSubmit);

$("#newsletterForm")?.addEventListener("submit", newsletterSubmit);

$("#dailyButton")?.addEventListener("click", () => {
  const id = $("#dailyCard").dataset.destination;
  if (id) openDetail(id);
});

$("#modalClose")?.addEventListener("click", closeDetail);

$("#modalBackdrop")?.addEventListener("click", event => {
  if (event.target === $("#modalBackdrop")) {
    closeDetail();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeDetail();
});

document.addEventListener("click", event => {
  const saveButton = event.target.closest("[data-save]");
  const openButton = event.target.closest("[data-open]");
  const moodButton = event.target.closest("[data-mood]");
  const quickButton = event.target.closest("[data-quick]");

  if (saveButton) {
    toggleSaved(saveButton.dataset.save);
    return;
  }

  if (openButton) {
    openDetail(openButton.dataset.open);
    return;
  }

  if (moodButton) {
    activeMood = moodButton.dataset.mood;

    document.querySelectorAll(".mood-card").forEach(card => {
      card.classList.toggle(
        "selected",
        card === moodButton
      );
    });

    showingSaved = false;
    render();

    $("#explore").scrollIntoView({
      behavior: "smooth"
    });
    return;
  }

  if (quickButton) {
    resetFilters();

    const quick = quickButton.dataset.quick;

    if (quick === "free") {
      $("#budgetFilter").value = "0";
    }

    if (quick === "weekend") {
      $("#timeFilter").value = "48";
    }

    if (quick === "nature") {
      $("#categoryFilter").value = "nature";
    }

    if (quick === "culture") {
      $("#categoryFilter").value = "culture";
    }

    render();
    $("#explore").scrollIntoView({ behavior: "smooth" });
  }
});

// ======================================
// MOBILE NAVIGATION
// ======================================

$("#menuToggle")?.addEventListener("click", () => {
  const nav = $("#mainNavigation");
  const button = $("#menuToggle");

  nav.classList.toggle("open");

  button.setAttribute(
    "aria-expanded",
    String(nav.classList.contains("open"))
  );
});

$("#mainNavigation")?.querySelectorAll("a").forEach(link => {
  link.addEventListener("click", () => {
    $("#mainNavigation").classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
  });
});

// ======================================
// AUTHENTICATION
// ======================================

onAuthStateChanged(auth, async user => {
  currentUser = user || null;
  await refreshSaved();
});

// ======================================
// START APPLICATION
// ======================================

$("#year").textContent = new Date().getFullYear();

loadDestinations();
