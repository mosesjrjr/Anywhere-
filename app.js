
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
// FALLBACK DESTINATIONS
// ======================================

const fallbackPlaces = [
  {
    id: "lagos",
    name: "Lagos Island & waterfront",
    country: "Nigeria",
    region: "Africa",
    category: ["culture", "food", "unique"],
    mood: ["culture", "food", "unique"],
    price: 18,
    hours: 5,
    tag: "City energy",
    description: "Explore lively markets, waterfront views, galleries and the city's distinctive food culture.",
    image: "https://images.unsplash.com/photo-1518391846015-55a9cc003b25?auto=format&fit=crop&w=1000&q=85",
    best: "November–March",
    tip: "Plan travel time carefully; city traffic can be significant."
  },
  {
    id: "cape-town",
    name: "Cape Town & Table Mountain",
    country: "South Africa",
    region: "Africa",
    category: ["nature", "adventure", "culture"],
    mood: ["adventure", "nature"],
    price: 45,
    hours: 8,
    tag: "Mountain & coast",
    description: "Pair dramatic mountain scenery with ocean views, neighbourhoods and outdoor experiences.",
    image: "https://images.unsplash.com/photo-1580060839134-75a5edca2e99?auto=format&fit=crop&w=1000&q=85",
    best: "October–April",
    tip: "Check weather and trail conditions before hiking."
  },
  {
    id: "marrakech",
    name: "Marrakech medina",
    country: "Morocco",
    region: "Africa",
    category: ["culture", "food", "unique"],
    mood: ["culture", "food", "unique"],
    price: 25,
    hours: 5,
    tag: "Colourful culture",
    description: "Wander historic lanes, discover artisan craft and sample the flavours of Morocco.",
    image: "https://images.unsplash.com/photo-1539020140153-e479b8c22e70?auto=format&fit=crop&w=1000&q=85",
    best: "March–May / September–November",
    tip: "Agree prices before buying and respect local customs."
  },
  {
    id: "kyoto",
    name: "Kyoto's quiet pathways",
    country: "Japan",
    region: "Asia",
    category: ["culture", "nature", "relax"],
    mood: ["culture", "relax", "nature"],
    price: 35,
    hours: 7,
    tag: "Tradition & calm",
    description: "Find peaceful gardens, historic streets, temples and traditional tea experiences.",
    image: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=85",
    best: "March–May / October–November",
    tip: "Visit popular sites early and follow photography rules."
  },
  {
    id: "bali",
    name: "Ubud, Bali",
    country: "Indonesia",
    region: "Asia",
    category: ["nature", "relax", "culture"],
    mood: ["relax", "nature", "culture"],
    price: 30,
    hours: 8,
    tag: "Green escape",
    description: "Rice terraces, art, wellness experiences and lush landscapes make a restorative day.",
    image: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1000&q=85",
    best: "April–October",
    tip: "Choose responsible operators and dress respectfully at temples."
  },
  {
    id: "bangkok",
    name: "Bangkok after dark",
    country: "Thailand",
    region: "Asia",
    category: ["food", "culture", "unique"],
    mood: ["food", "culture", "unique"],
    price: 22,
    hours: 4,
    tag: "Street food & lights",
    description: "Explore night markets, local dishes, riverside scenes and energetic neighbourhoods.",
    image: "https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=1000&q=85",
    best: "November–February",
    tip: "Use reputable transport and check market opening days."
  },
  {
    id: "amalfi",
    name: "Amalfi Coast",
    country: "Italy",
    region: "Europe",
    category: ["nature", "relax", "food"],
    mood: ["relax", "nature", "food"],
    price: 90,
    hours: 8,
    tag: "Coastal beauty",
    description: "Colourful villages, sea views and memorable local food along a spectacular coastline.",
    image: "https://images.unsplash.com/photo-1533587851505-d119e13fa0d7?auto=format&fit=crop&w=1000&q=85",
    best: "May–June / September",
    tip: "Transport and accommodation can be busy in peak season."
  },
  {
    id: "lisbon",
    name: "Lisbon neighbourhoods",
    country: "Portugal",
    region: "Europe",
    category: ["culture", "food", "unique"],
    mood: ["culture", "food"],
    price: 28,
    hours: 6,
    tag: "Creative city",
    description: "Ride historic streets, explore viewpoints and discover cafés, music and architecture.",
    image: "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=1000&q=85",
    best: "March–June / September–October",
    tip: "Wear comfortable shoes for steep streets and cobblestones."
  },
  {
    id: "iceland",
    name: "Iceland's waterfalls",
    country: "Iceland",
    region: "Europe",
    category: ["nature", "adventure", "unique"],
    mood: ["adventure", "nature", "unique"],
    price: 0,
    hours: 8,
    tag: "Wild landscapes",
    description: "A landscape of waterfalls, volcanic terrain and wide-open natural scenery.",
    image: "https://images.unsplash.com/photo-1476610182048-b716b8518aae?auto=format&fit=crop&w=1000&q=85",
    best: "June–August",
    tip: "Check road, weather and site safety updates before setting out."
  },
  {
    id: "paris",
    name: "Paris beyond the postcard",
    country: "France",
    region: "Europe",
    category: ["culture", "food", "relax"],
    mood: ["culture", "food", "relax"],
    price: 0,
    hours: 6,
    tag: "Art & atmosphere",
    description: "Discover neighbourhood walks, gardens, independent bookshops and food markets.",
    image: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1000&q=85",
    best: "April–June / September–October",
    tip: "Verify free-entry days and opening hours before visiting."
  },
  {
    id: "new-york",
    name: "New York City",
    country: "United States",
    region: "North America",
    category: ["culture", "food", "unique"],
    mood: ["culture", "food", "unique"],
    price: 0,
    hours: 8,
    tag: "Never ordinary",
    description: "Mix neighbourhood discoveries, public art, skyline views and global food.",
    image: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=1000&q=85",
    best: "April–June / September–November",
    tip: "Use public transport and check attraction reservation requirements."
  },
  {
    id: "banff",
    name: "Banff National Park",
    country: "Canada",
    region: "North America",
    category: ["nature", "adventure", "relax"],
    mood: ["nature", "adventure", "relax"],
    price: 0,
    hours: 8,
    tag: "Alpine wonder",
    description: "Turquoise lakes, mountain trails and dramatic alpine views for nature lovers.",
    image: "https://images.unsplash.com/photo-1503614472-8c93d56cd9b7?auto=format&fit=crop&w=1000&q=85",
    best: "June–September",
    tip: "Park access rules and shuttle reservations may apply."
  },
  {
    id: "rio",
    name: "Rio de Janeiro",
    country: "Brazil",
    region: "South America",
    category: ["nature", "culture", "adventure"],
    mood: ["adventure", "culture", "nature"],
    price: 20,
    hours: 7,
    tag: "City meets nature",
    description: "Oceanfront scenery, vibrant culture, music and mountain viewpoints.",
    image: "https://images.unsplash.com/photo-1483729558449-99ef09a8c325?auto=format&fit=crop&w=1000&q=85",
    best: "May–October",
    tip: "Ask locally about safe routes and use trusted transport."
  },
  {
    id: "cusco",
    name: "Cusco & the Sacred Valley",
    country: "Peru",
    region: "South America",
    category: ["culture", "nature", "adventure"],
    mood: ["culture", "adventure", "nature"],
    price: 25,
    hours: 8,
    tag: "History & highlands",
    description: "Discover Andean culture, historic architecture and extraordinary mountain landscapes.",
    image: "https://images.unsplash.com/photo-1526392060635-9d6019884377?auto=format&fit=crop&w=1000&q=85",
    best: "May–September",
    tip: "Allow time to acclimatize to altitude and check entry requirements."
  },
  {
    id: "sydney",
    name: "Sydney harbour walks",
    country: "Australia",
    region: "Oceania",
    category: ["nature", "culture", "relax"],
    mood: ["relax", "nature", "culture"],
    price: 0,
    hours: 4,
    tag: "Harbour life",
    description: "Enjoy coastal paths, harbour scenery, public spaces and lively neighbourhoods.",
    image: "https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?auto=format&fit=crop&w=1000&q=85",
    best: "September–November / March–May",
    tip: "Check coastal conditions and swim only at patrolled beaches."
  },
  {
    id: "queenstown",
    name: "Queenstown outdoors",
    country: "New Zealand",
    region: "Oceania",
    category: ["adventure", "nature", "unique"],
    mood: ["adventure", "nature", "unique"],
    price: 65,
    hours: 8,
    tag: "Adventure capital",
    description: "Lake and mountain scenery with a wide choice of outdoor activities.",
    image: "https://images.unsplash.com/photo-1507699622108-4be3abd695ad?auto=format&fit=crop&w=1000&q=85",
    best: "December–February",
    tip: "Use qualified operators for adventure activities."
  }
];

// ======================================
// STATE AND HELPERS
// ======================================

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

let places = [...fallbackPlaces];
let saved = [];
let savedRecords = [];
let activeMood = null;
let currentUser = null;
let toastTimer = null;

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function safeImage(value) {
  try {
    const url = new URL(value);

    if (url.protocol === "https:") {
      return url.href;
    }
  } catch {}

  return "";
}

function safeNumber(value, fallback = 0) {
  const number = Number(value);

  return Number.isFinite(number) && number >= 0
    ? number
    : fallback;
}

function toast(message) {
  const element = $("#toast");

  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 2500);
}

function money(amount) {
  const price = safeNumber(amount);

  return price === 0
    ? "Free"
    : `Estimated from $${price}`;
}

function isSaved(id) {
  return saved.includes(id);
}

function updateSavedCount() {
  $("#savedCount").textContent = saved.length;
}

// ======================================
// DESTINATION DATA
// ======================================

function normalizeDestination(place) {
  const categories = Array.isArray(place.category)
    ? place.category
    : [];

  return {
    id: String(place.id || ""),
    name: String(place.name || "Unnamed destination"),
    country: String(place.country || ""),
    region: String(place.region || "Other"),

    category: categories,
    mood: Array.isArray(place.mood) ? place.mood : categories,

    price: safeNumber(
      place.estimated_price ?? place.price,
      0
    ),

    hours: Math.max(
      1,
      safeNumber(place.estimated_hours ?? place.hours, 1)
    ),

    tag: String(place.tag || "Discover somewhere new"),
    description: String(place.description || ""),
    image: safeImage(place.image_url || place.image || ""),
    best: String(place.best_season || place.best || "Check locally"),
    tip: String(
      place.travel_tip ||
      place.tip ||
      "Check local information before travelling."
    )
  };
}

async function loadDestinations() {
  try {
    const firebasePlaces = await getDestinations();

    if (firebasePlaces.length > 0) {
      places = firebasePlaces
        .map(normalizeDestination)
        .filter(place => place.id);

      console.log("Loaded published destinations:", places.length);
    } else {
      places = [...fallbackPlaces];

      console.log("Using built-in destinations.");
    }

  } catch (error) {
    console.error("Destination loading failed:", error);

    places = [...fallbackPlaces];

    toast("Using the built-in destination collection.");
  }
}

// ======================================
// SAVED DESTINATIONS
// ======================================

function loadLocalSaved() {
  try {
    const value = JSON.parse(
      localStorage.getItem("anywhere_saved") || "[]"
    );

    saved = Array.isArray(value)
      ? [...new Set(value.filter(id => typeof id === "string"))]
      : [];

  } catch {
    saved = [];
  }

  updateSavedCount();
}

function storeLocalSaved() {
  try {
    localStorage.setItem(
      "anywhere_saved",
      JSON.stringify(saved)
    );
  } catch (error) {
    console.error("Local storage unavailable:", error);
    toast("Browser storage is unavailable.");
  }

  updateSavedCount();
}

async function syncSavedForUser(user) {
  if (!user) {
    currentUser = null;
    savedRecords = [];

    loadLocalSaved();
    render();

    return;
  }

  currentUser = user;

  try {
    const records = await getSavedDestinations();

    // Ignore a response if the account changed while loading.
    if (auth.currentUser?.uid !== user.uid) return;

    savedRecords = records;

    saved = records
      .map(record => record.destinationId)
      .filter(id => typeof id === "string");

    // Transfer guest saves to the signed-in account.
    let localIds = [];

    try {
      localIds = JSON.parse(
        localStorage.getItem("anywhere_saved") || "[]"
      );
    } catch {
      localIds = [];
    }

    if (Array.isArray(localIds)) {
      for (const id of localIds) {
        if (
          typeof id === "string" &&
          id &&
          !saved.includes(id)
        ) {
          await saveDestination(id);
          saved.push(id);
        }
      }
    }

    try {
      localStorage.removeItem("anywhere_saved");
    } catch (error) {
      console.error("Could not clear guest saves:", error);
    }

    savedRecords = await getSavedDestinations();

    if (auth.currentUser?.uid !== user.uid) return;

    saved = savedRecords
      .map(record => record.destinationId)
      .filter(id => typeof id === "string");

    render();

  } catch (error) {
    console.error("Could not load account saves:", error);
    toast("Could not load your saved places.");
  }
}

async function toggleSave(id) {
  if (!id) return;

  try {
    if (!currentUser) {
      if (isSaved(id)) {
        saved = saved.filter(item => item !== id);

        storeLocalSaved();

        toast("Removed from saved places.");

      } else {
        saved.push(id);

        storeLocalSaved();

        toast("Saved on this device. Sign in to sync it.");
      }

      render();
      return;
    }

    if (isSaved(id)) {
      await removeSavedDestination(id);

      saved = saved.filter(item => item !== id);

      toast("Removed from your saved places.");

    } else {
      await saveDestination(id);

      if (!saved.includes(id)) {
        saved.push(id);
      }

      toast("Saved to your account.");
    }

    savedRecords = await getSavedDestinations();

    saved = savedRecords.map(record => record.destinationId);

    render();

  } catch (error) {
    console.error("Saving error:", error);

    toast(error.message || "Could not update saved places.");
  }
}

// ======================================
// DESTINATION CARDS
// ======================================

function cardTemplate(place) {
  const id = escapeHTML(place.id);
  const image = safeImage(place.image);
  const savedPlace = isSaved(place.id);

  return `
    <article class="destination-card">

      <div class="card-image"
        style="${image ? `background-image:url('${escapeHTML(image)}')` : ""}">

        <span class="card-region">
          ${escapeHTML(place.region.toUpperCase())}
        </span>

        <button
          class="save-btn ${savedPlace ? "saved" : ""}"
          type="button"
          data-save="${id}"
          aria-label="${savedPlace ? "Remove saved" : "Save"} ${escapeHTML(place.name)}"
          aria-pressed="${savedPlace}"
        >
          ${savedPlace ? "♥" : "♡"}
        </button>

      </div>

      <div class="card-body">

        <div class="card-title-row">
          <div>
            <h3>${escapeHTML(place.name)}</h3>
            <span class="card-country">
              ${escapeHTML(place.country)}
            </span>
          </div>
        </div>

        <p class="card-description">
          ${escapeHTML(place.description)}
        </p>

        <div class="card-footer">

          <span>
            ${place.hours}h · ${money(place.price)}
          </span>

          <button
            class="card-open"
            type="button"
            data-open="${id}"
          >
            DISCOVER ↗
          </button>

        </div>

      </div>

    </article>
  `;
}

// ======================================
// FILTERING
// ======================================

function filteredPlaces() {
  const category = $("#categoryFilter").value;
  const budget = $("#budgetFilter").value;
  const time = $("#timeFilter").value;
  const region = $("#regionFilter").value;

  const search = $("#searchInput").value.trim().toLowerCase();

  return places.filter(place => (
    (category === "all" || place.category.includes(category)) &&
    (budget === "any" || place.price <= Number(budget)) &&
    (time === "any" || place.hours <= Number(time)) &&
    (region === "all" || place.region === region) &&
    (!activeMood || place.mood.includes(activeMood)) &&
    (
      !search ||
      [
        place.name,
        place.country,
        place.description,
        place.region,
        ...place.category
      ].join(" ").toLowerCase().includes(search)
    )
  ));
}

function render(list = filteredPlaces()) {
  const grid = $("#destinationGrid");

  grid.innerHTML = list.map(cardTemplate).join("");

  $("#resultsCount").textContent =
    `${list.length} ${list.length === 1 ? "experience" : "experiences"}`;

  $("#emptyState").classList.toggle("hidden", list.length > 0);
  grid.classList.toggle("hidden", list.length === 0);

  updateSavedCount();
}

function applyFilters() {
  render();

  $("#resultsLabel").textContent = activeMood
    ? "Experiences matching your mood"
    : "Discover these experiences";
}

// ======================================
// DESTINATION DETAILS
// ======================================

let lastFocusedElement = null;

function openDetail(id) {
  const place = places.find(item => item.id === id);

  if (!place) return;

  const image = safeImage(place.image);

  lastFocusedElement = document.activeElement;

  $("#modalContent").innerHTML = `
    <div class="modal-hero"
      style="${image ? `background-image:url('${escapeHTML(image)}')` : ""}">
    </div>

    <div class="modal-body">

      <span class="eyebrow">
        ${escapeHTML(place.region.toUpperCase())} ·
        ${escapeHTML(place.country.toUpperCase())}
      </span>

      <h2 id="modalTitle">${escapeHTML(place.name)}</h2>

      <p>${escapeHTML(place.description)}</p>

      <div class="modal-tags">
        <span>${escapeHTML(place.tag)}</span>
        <span>${money(place.price)} estimate</span>
        <span>${place.hours} hours</span>
      </div>

      <p>
        <b>Good to know:</b>
        ${escapeHTML(place.tip)}
      </p>

      <p>
        <b>Suggested season:</b>
        ${escapeHTML(place.best)}
      </p>

      <div class="modal-actions">

        <button
          class="btn btn-teal"
          type="button"
          data-save="${escapeHTML(place.id)}"
        >
          ${isSaved(place.id) ? "♥ Saved" : "♡ Save this place"}
        </button>

        <button
          class="btn btn-dark"
          type="button"
          id="modalPlan"
        >
          Add to my day ↗
        </button>

      </div>

    </div>
  `;

  $("#modalBackdrop").classList.remove("hidden");

  $("#modalClose").focus();

  $("#modalPlan").addEventListener("click", () => {
    $("#plannerLocation").value =
      `${place.name}, ${place.country}`;

    const mood = place.category.find(item =>
      ["nature", "culture", "food", "adventure", "relax"].includes(item)
    );

    $("#plannerMood").value = mood || "any";

    closeModal();

    $("#planner").scrollIntoView({ behavior: "smooth" });

    toast("Added to your day planner.");
  });
}

function closeModal() {
  $("#modalBackdrop").classList.add("hidden");

  if (lastFocusedElement?.focus) {
    lastFocusedElement.focus();
  }
}

// ======================================
// SAVED PLACES VIEW
// ======================================

function showSaved() {
  activeMood = null;

  $("#searchInput").value = "";
  $("#categoryFilter").value = "all";
  $("#budgetFilter").value = "any";
  $("#timeFilter").value = "any";
  $("#regionFilter").value = "all";

  $$("[data-mood]").forEach(button => {
    button.classList.remove("selected");
  });

  const list = places.filter(place => saved.includes(place.id));

  $("#resultsLabel").textContent = currentUser
    ? "Your saved places"
    : "Your saved places on this device";

  render(list);

  $("#explore").scrollIntoView({ behavior: "smooth" });

  if (!list.length) {
    toast("You haven't saved any places yet.");
  }
}

// ======================================
// SURPRISE ME
// ======================================

function surprise() {
  const list = filteredPlaces();
  const choices = list.length ? list : places;

  if (!choices.length) return;

  const place = choices[
    Math.floor(Math.random() * choices.length)
  ];

  openDetail(place.id);
}

// ======================================
// MOOD SELECTION
// ======================================

function setMood(mood) {
  activeMood = mood;

  $("#categoryFilter").value = "all";

  $$("[data-mood]").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.mood === mood
    );
  });

  applyFilters();

  $("#explore").scrollIntoView({ behavior: "smooth" });
}

// ======================================
// DAY PLANNER
// ======================================

function plannerSubmit(event) {
  event.preventDefault();

  const location = $("#plannerLocation")
    .value.trim().toLowerCase();

  const time = Number($("#plannerTime").value);
  const budget = Number($("#plannerBudget").value);
  const mood = $("#plannerMood").value;

  const matches = places.filter(place => (
    place.hours <= time &&
    place.price <= budget &&
    (mood === "any" || place.category.includes(mood)) &&
    (
      !location ||
      `${place.name} ${place.country}`
        .toLowerCase()
        .includes(location)
    )
  )).slice(0, 3);

  const panel = $("#plannerResults");

  panel.innerHTML = `
    <h3>Your experience starting points</h3>

    <p class="muted">
      Based on your time, budget and interests.
      Check local details before setting out.
    </p>

    <div class="planner-result-list">

      ${
        matches.length
          ? matches.map(place => `
              <div class="planner-mini">

                <b>${escapeHTML(place.name)}</b>

                ${escapeHTML(place.country)}

                <br><br>

                ${money(place.price)} · ${place.hours}h

                <br>

                <button
                  class="card-open"
                  type="button"
                  data-open="${escapeHTML(place.id)}"
                >
                  View details ↗
                </button>

              </div>
            `).join("")
          : `
              <p>
                No destinations match all your choices.
                Try increasing your time or budget,
                or choosing another location or interest.
              </p>
            `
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

function daily() {
  if (!places.length) return;

  const today = new Date();

  const index = (
    today.getDate() + today.getMonth()
  ) % places.length;

  const place = places[index];

  $("#dailyName").textContent = place.name;
  $("#dailyDescription").textContent = place.description;

  const image = safeImage(place.image);

  $(".daily-image").style.backgroundImage =
    image ? `url("${image}")` : "none";

  $("#dailyCard").dataset.place = place.id;
}

// ======================================
// RESET FILTERS
// ======================================

function reset() {
  $("#categoryFilter").value = "all";
  $("#budgetFilter").value = "any";
  $("#timeFilter").value = "any";
  $("#regionFilter").value = "all";

  $("#searchInput").value = "";

  activeMood = null;

  $$("[data-mood]").forEach(button => {
    button.classList.remove("selected");
  });

  $$(".quick-chip").forEach(button => {
    button.classList.remove("active");
  });

  applyFilters();
}

// ======================================
// MOBILE NAVIGATION
// ======================================

const menuToggle = $("#menuToggle");
const desktopNav = $("#mainNavigation");

menuToggle.addEventListener("click", () => {
  const isOpen = desktopNav.classList.toggle("open");

  menuToggle.setAttribute(
    "aria-expanded",
    String(isOpen)
  );

  menuToggle.setAttribute(
    "aria-label",
    isOpen ? "Close navigation menu" : "Open navigation menu"
  );
});

desktopNav.querySelectorAll("a").forEach(link => {
  link.addEventListener("click", () => {
    desktopNav.classList.remove("open");

    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation menu");
  });
});

// ======================================
// EVENT DELEGATION
// ======================================

document.addEventListener("click", async event => {
  if (!(event.target instanceof Element)) return;

  const saveButton = event.target.closest("[data-save]");

  if (saveButton) {
    event.preventDefault();

    const id = saveButton.dataset.save;

    await toggleSave(id);

    if (!$("#modalBackdrop").classList.contains("hidden")) {
      openDetail(id);
    }

    return;
  }

  const openButton = event.target.closest("[data-open]");

  if (openButton) {
    openDetail(openButton.dataset.open);
  }
});

// ======================================
// SEARCH
// ======================================

$("#searchForm").addEventListener("submit", event => {
  event.preventDefault();

  activeMood = null;

  $$("[data-mood]").forEach(button => {
    button.classList.remove("selected");
  });

  applyFilters();

  $("#explore").scrollIntoView({ behavior: "smooth" });
});

$("#searchInput").addEventListener("input", applyFilters);

// ======================================
// FILTERS
// ======================================

[
  "categoryFilter",
  "budgetFilter",
  "timeFilter",
  "regionFilter"
].forEach(id => {
  $("#" + id).addEventListener("change", applyFilters);
});

// ======================================
// MOOD BUTTONS
// ======================================

$$("[data-mood]").forEach(button => {
  button.addEventListener("click", () => {
    setMood(button.dataset.mood);
  });
});

// ======================================
// QUICK FILTERS
// ======================================

$$("[data-quick]").forEach(button => {
  button.addEventListener("click", () => {
    reset();

    const type = button.dataset.quick;

    if (type === "free") {
      $("#budgetFilter").value = "0";
    }

    if (type === "weekend") {
      $("#timeFilter").value = "48";
    }

    if (type === "nature") {
      $("#categoryFilter").value = "nature";
    }

    if (type === "culture") {
      $("#categoryFilter").value = "culture";
    }

    $$(".quick-chip").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    applyFilters();

    $("#explore").scrollIntoView({ behavior: "smooth" });
  });
});

// ======================================
// MAIN BUTTONS
// ======================================

$("#heroSurprise").addEventListener("click", surprise);
$("#surpriseButton").addEventListener("click", surprise);
$("#savedNav").addEventListener("click", showSaved);
$("#clearFilters").addEventListener("click", reset);
$("#emptyReset").addEventListener("click", reset);
$("#plannerForm").addEventListener("submit", plannerSubmit);

$("#dailyButton").addEventListener("click", () => {
  openDetail($("#dailyCard").dataset.place);
});

// ======================================
// MODAL
// ======================================

$("#modalClose").addEventListener("click", closeModal);

$("#modalBackdrop").addEventListener("click", event => {
  if (event.target.id === "modalBackdrop") {
    closeModal();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeModal();
  }
});

// ======================================
// NEWSLETTER
// ======================================

$("#newsletterForm").addEventListener("submit", async event => {
  event.preventDefault();

  const emailInput = $("#newsletterEmail");
  const message = $("#newsletterMessage");
  const button = $("#newsletterForm button");

  const email = emailInput.value.trim().toLowerCase();

  if (!emailInput.checkValidity()) {
    emailInput.reportValidity();
    return;
  }

  if (!email) {
    message.textContent = "Please enter your email address.";
    return;
  }

  button.disabled = true;
  button.textContent = "Subscribing...";

  try {
    await addDoc(collection(db, "newsletter"), {
      email,
      subscribedAt: serverTimestamp(),
      source: "ANYWHERE website"
    });

    message.textContent =
      "Thank you! You've successfully subscribed.";

    emailInput.value = "";

    toast("Welcome to ANYWHERE!");

  } catch (error) {
    console.error("Newsletter error:", error);

    message.textContent =
      "Subscription failed. Please try again.";

    toast("Unable to subscribe right now.");

  } finally {
    button.disabled = false;
    button.textContent = "Keep me inspired ↗";
  }
});

// ======================================
// AUTHENTICATION
// ======================================

onAuthStateChanged(auth, user => {
  syncSavedForUser(user);
});

// ======================================
// INITIALIZE WEBSITE
// ======================================

async function initializeWebsite() {
  $("#year").textContent = new Date().getFullYear();

  loadLocalSaved();

  await loadDestinations();

  daily();
  render();
}

initializeWebsite();
