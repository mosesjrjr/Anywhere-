
import "./location.js";
import "./travel-search.js";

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

const safeImage = value => {
  try {
    if (!value) return "";

    const url = new URL(value);

    return url.protocol === "https:"
      ? url.href
      : "";
  } catch {
    return "";
  }
};

const safeNumber = (value, fallback = null) => {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : fallback;
};

function formatLabel(value) {
  return String(value || "")
    .trim()
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, character => character.toUpperCase());
}

// Prices are displayed ONLY when verified and linked to a source.
function verifiedPrice(place) {
  const amount = safeNumber(place.price_amount);
  const currency = String(place.price_currency || "")
    .trim()
    .toUpperCase();

  const source = safeImage(place.price_source_url);

  if (
    place.price_verified !== true ||
    amount === null ||
    amount < 0 ||
    !/^[A-Z]{3}$/.test(currency) ||
    !source
  ) {
    return null;
  }

  return {
    amount,
    currency,
    source
  };
}

function money(place) {
  const price = verifiedPrice(place);

  if (!price) return "Price unavailable";

  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: price.currency,
      maximumFractionDigits: 2
    }).format(price.amount);
  } catch {
    return `${price.currency} ${price.amount}`;
  }
}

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

function setText(selector, value) {
  const element = $(selector);

  if (element) {
    element.textContent = value;
  }
}

function setBackgroundImage(element, image) {
  if (!element) return;

  const safeUrl = safeImage(image);

  element.style.backgroundImage = safeUrl
    ? `url("${safeUrl.replace(/["\\]/g, "")}")`
    : "";

}

// ======================================
// APPLICATION STATE
// ======================================

let places = [];
let countries = [];
let savedIds = new Set();
let currentUser = null;

let activeMood = "all";
let showingSaved = false;
let destinationsLoading = false;
let selectedCountry = "";

let authVersion = 0;
let savedRequestVersion = 0;

let modalPreviousFocus = null;

// ======================================
// WORLDWIDE COUNTRY DIRECTORY
// ======================================

function createCountryBrowser() {
  const grid = $("#destinationGrid");

  if (!grid || $("#anywhereCountryBrowser")) return;

  const panel = document.createElement("section");

  panel.id = "anywhereCountryBrowser";
  panel.className = "country-browser";

  panel.innerHTML = `
    <div class="country-browser-heading">
      <h2>Explore the world by country</h2>

      <p>
        Search the worldwide country directory and find
        published destinations in your selected country.
      </p>
    </div>

    <label for="anywhereCountrySearch">
      Search countries
    </label>

    <input
      id="anywhereCountrySearch"
      type="search"
      placeholder="Type a country name..."
      autocomplete="off"
    >

    <label for="anywhereCountrySelect">
      Select a country
    </label>

    <select id="anywhereCountrySelect">
      <option value="">All countries</option>
    </select>

    <button
      id="anywhereCountryApply"
      type="button"
      class="btn btn-teal"
    >
      Explore this country
    </button>

    <p
      id="anywhereCountryStatus"
      aria-live="polite"
    >
      Loading worldwide country directory...
    </p>
  `;

  grid.parentNode.insertBefore(panel, grid);

  const search = $("#anywhereCountrySearch");
  const select = $("#anywhereCountrySelect");
  const status = $("#anywhereCountryStatus");

  search.addEventListener("input", () => {
    const term = search.value.trim().toLowerCase();

    const matches = countries.filter(country =>
      country.name.toLowerCase().includes(term)
    );

    fillCountrySelect(matches);

    status.textContent =
      `${matches.length} countries found. Select a country from the list.`;
  });

  select.addEventListener("change", () => {
    search.value = select.value;
  });

  $("#anywhereCountryApply").addEventListener("click", () => {
    const country = select.value.trim();

    selectedCountry = country;
    showingSaved = false;

    $("#savedNav")?.classList.remove("active");

    const searchInput = $("#searchInput");

    if (searchInput) {
      searchInput.value = "";
    }

    render();

    $("#explore")?.scrollIntoView({
      behavior: "smooth"
    });

    if (country) {
      const count = places.filter(place =>
        place.country.toLowerCase() === country.toLowerCase()
      ).length;

      showToast(
        count
          ? `${count} published destinations found in ${country}.`
          : `No published destinations for ${country} yet.`
      );
    } else {
      showToast("Showing destinations from all countries.");
    }
  });
}

function fillCountrySelect(list) {
  const select = $("#anywhereCountrySelect");

  if (!select) return;

  const current = select.value;

  select.innerHTML = `
    <option value="">All countries</option>

    ${list.map(country => `
      <option value="${escapeHTML(country.name)}">
        ${escapeHTML(country.name)}
      </option>
    `).join("")}
  `;

  if (list.some(country => country.name === current)) {
    select.value = current;
  }
}

async function loadCountries() {
  createCountryBrowser();

  const status = $("#anywhereCountryStatus");

  const sources = [
    {
      url: "https://restcountries.com/v3.1/all?fields=name,cca2",
      format: "restcountries"
    },
    {
      url: "https://raw.githubusercontent.com/stefangabos/world_countries/master/data/countries/en/countries.json",
      format: "worldcountries"
    }
  ];

  for (const source of sources) {
    try {
      const response = await fetch(source.url);

      if (!response.ok) {
        throw new Error("Country data request failed.");
      }

      const data = await response.json();

      if (!Array.isArray(data) || !data.length) {
        throw new Error("Country data was empty.");
      }

      let parsedCountries = [];

      if (source.format === "restcountries") {
        parsedCountries = data.map(item => ({
          name: String(item.name?.common || "").trim(),
          code: String(item.cca2 || "").toUpperCase()
        }));
      } else {
        parsedCountries = data.map(item => ({
          name: String(item.name || "").trim(),
          code: String(item.alpha2 || "").toUpperCase()
        }));
      }

      countries = parsedCountries
        .filter(item => item.name)
        .filter((item, index, list) =>
          list.findIndex(other =>
            other.name.toLowerCase() === item.name.toLowerCase()
          ) === index
        )
        .sort((a, b) => a.name.localeCompare(b.name));

      if (!countries.length) {
        throw new Error("No valid country names were returned.");
      }

      fillCountrySelect(countries);

      if (status) {
        status.textContent =
          `${countries.length} countries and territories loaded. Select one to find published destinations.`;
      }

      return;

    } catch (error) {
      console.error("Country directory error:", error);
    }
  }

  if (status) {
    status.textContent =
      "The country directory could not load. Please check your internet connection and try again.";
  }
}

// ======================================
// NORMALIZE DESTINATIONS
// ======================================

function normalizeDestination(place) {
  // Accept both plural and older singular Firestore fields.
  const rawCategories =
    place.categories ?? place.category ?? [];

  const rawMoods =
    place.moods ?? place.mood ?? [];

  const categories = Array.isArray(rawCategories)
    ? rawCategories
    : [rawCategories].filter(Boolean);

  const moods = Array.isArray(rawMoods)
    ? rawMoods
    : [rawMoods].filter(Boolean);

  const rawHours = safeNumber(place.estimated_hours);

  return {
    id: String(place.id || "").trim(),

    name: String(place.name || "").trim(),

    country: String(place.country || "").trim(),

    region: String(place.region || "").trim(),

    category: categories
      .map(value => String(value).toLowerCase().trim())
      .filter(Boolean),

    mood: moods
      .map(value => String(value).toLowerCase().trim())
      .filter(Boolean),

    // Never use old estimated_price or price fields.
    price: verifiedPrice(place),

    hours: rawHours !== null && rawHours > 0
      ? rawHours
      : null,

    description: String(place.description || "").trim(),

    image: safeImage(place.image_url || place.image),

    tip: String(
      place.travel_tip || place.tip || ""
    ).trim(),

    bestSeason: String(place.best_season || "").trim()
  };
}

// ======================================
// LOAD PUBLISHED DESTINATIONS
// ======================================

async function loadDestinations() {
  if (destinationsLoading) return;

  destinationsLoading = true;

  const grid = $("#destinationGrid");

  if (grid) {
    grid.innerHTML = "<p>Loading published destinations...</p>";
  }

  try {
    const remotePlaces = await getDestinations();

    places = (remotePlaces || [])
      .map(normalizeDestination)
      .filter(place => place.id && place.name);

  } catch (error) {
    console.error("Destination loading error:", error);

    // Do not display invented fallback destinations.
    places = [];

    showToast(
      "Destinations could not load. Please try again."
    );

  } finally {
    destinationsLoading = false;
  }

  render();
  showDailyDiscovery();
}

// ======================================
// DESTINATION CARDS
// ======================================

function destinationCard(place) {
  const image = place.image
    ? `style="background-image:url(&quot;${escapeHTML(place.image)}&quot;)"`
    : "";

  const isSaved = savedIds.has(place.id);

  return `
    <article class="destination-card">

      <div class="card-image" ${image}>

        <span class="card-region">
          ${escapeHTML(place.region)}
        </span>

        <button
          class="save-btn ${isSaved ? "saved" : ""}"
          type="button"
          data-save="${escapeHTML(place.id)}"
          aria-label="${isSaved ? "Remove saved destination" : "Save destination"}"
          aria-pressed="${isSaved}"
        >${isSaved ? "♥" : "♡"}</button>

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

          <strong>${money(place)}</strong>

          <span>
            ${place.hours !== null
              ? `${place.hours} hours`
              : "Time not listed"}
          </span>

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

    let matchesBudget = true;

    if (budget !== "any") {
      // Budget filtering only uses verified USD prices.
      matchesBudget =
        place.price !== null &&
        place.price.currency === "USD" &&
        place.price.amount <= Number(budget);
    }

    const matchesTime =
      time === "any" ||
      (
        place.hours !== null &&
        place.hours <= Number(time)
      );

    const matchesRegion =
      region === "all" ||
      place.region.toLowerCase() === region.toLowerCase();

    const matchesMood =
      activeMood === "all" ||
      place.category.includes(activeMood) ||
      place.mood.includes(activeMood);

    const searchText = `
      ${place.name}
      ${place.country}
      ${place.region}
      ${place.description}
      ${place.category.join(" ")}
      ${place.mood.join(" ")}
    `.toLowerCase();

    const matchesSearch =
      !search || searchText.includes(search);

    const matchesSaved =
      !showingSaved || savedIds.has(place.id);

    const matchesCountry =
      !selectedCountry ||
      place.country.toLowerCase() === selectedCountry.toLowerCase();

    return (
      matchesCategory &&
      matchesBudget &&
      matchesTime &&
      matchesRegion &&
      matchesMood &&
      matchesSearch &&
      matchesSaved &&
      matchesCountry
    );
  });
}

function render() {
  const grid = $("#destinationGrid");

  if (!grid) return;

  const results = filteredPlaces();

  grid.innerHTML = results.length
    ? results.map(destinationCard).join("")
    : `
      <p class="empty-results">
        No published destinations match these filters yet.
      </p>
    `;

  setText(
    "#resultsCount",
    `${results.length} ${
      results.length === 1 ? "destination" : "destinations"
    }`
  );

  setText(
    "#resultsLabel",
    showingSaved
      ? "Your saved discoveries"
      : "Discover these experiences"
  );

  const emptyState = $("#emptyState");

  if (emptyState) {
    emptyState.classList.toggle("hidden", results.length > 0);
  }

  updateSavedCount();
}

// ======================================
// FILTER RESET
// ======================================

function resetFilters() {
  [
    "categoryFilter",
    "budgetFilter",
    "timeFilter",
    "regionFilter"
  ].forEach(id => {
    const element = document.getElementById(id);

    if (element) {
      element.selectedIndex = 0;
    }
  });

  const searchInput = $("#searchInput");

  if (searchInput) {
    searchInput.value = "";
  }

  const countrySelect = $("#anywhereCountrySelect");
  const countrySearch = $("#anywhereCountrySearch");

  if (countrySelect) countrySelect.value = "";
  if (countrySearch) countrySearch.value = "";

  selectedCountry = "";
  activeMood = "all";
  showingSaved = false;

  document.querySelectorAll(".mood-card").forEach(card => {
    card.classList.remove("selected");
  });

  $("#savedNav")?.classList.remove("active");

  render();
}

// ======================================
// SAVED DESTINATIONS
// ======================================

function guestSavedIds() {
  try {
    const saved = JSON.parse(
      localStorage.getItem("anywhere_saved") || "[]"
    );

    return Array.isArray(saved)
      ? saved.filter(id => typeof id === "string")
      : [];

  } catch {
    return [];
  }
}

function saveGuestIds() {
  try {
    localStorage.setItem(
      "anywhere_saved",
      JSON.stringify([...savedIds])
    );

  } catch (error) {
    console.error("Could not save destinations:", error);

    showToast("Your device could not save this destination.");
  }
}

async function refreshSaved() {
  const requestVersion = ++savedRequestVersion;

  const user = currentUser;
  const version = authVersion;

  if (user) {
    try {
      const saved = await getSavedDestinations();

      if (
        requestVersion !== savedRequestVersion ||
        version !== authVersion ||
        currentUser?.uid !== user.uid
      ) {
        return;
      }

      savedIds = new Set(
        (saved || [])
          .map(item => item.destinationId)
          .filter(id => typeof id === "string")
      );

    } catch (error) {
      console.error("Could not load saved destinations:", error);

      if (requestVersion === savedRequestVersion) {
        showToast("Could not load your saved destinations.");
      }

      return;
    }

  } else {
    savedIds = new Set(guestSavedIds());
  }

  updateSavedCount();
  render();
}

function updateSavedCount() {
  const count = $("#savedCount");

  if (count) {
    count.textContent = savedIds.size;
  }
}

async function toggleSaved(id) {
  if (!id) return;

  const userAtStart = currentUser;
  const wasSaved = savedIds.has(id);

  try {
    if (wasSaved) {
      if (userAtStart) {
        await removeSavedDestination(id);
      }

      if (currentUser?.uid !== userAtStart?.uid) return;

      savedIds.delete(id);

      if (!userAtStart) {
        saveGuestIds();
      }

      showToast("Removed from saved discoveries.");

    } else {
      if (userAtStart) {
        await saveDestination(id);
      }

      if (currentUser?.uid !== userAtStart?.uid) return;

      savedIds.add(id);

      if (!userAtStart) {
        saveGuestIds();
      }

      showToast(
        userAtStart
          ? "Destination saved."
          : "Saved on this device. Sign in to sync your discoveries."
      );
    }

    updateSavedCount();
    render();

    // Keep the open detail view's save button in sync.
    const openModal = $("#modalBackdrop");

    if (openModal && !openModal.classList.contains("hidden")) {
      const modalSaveButton = openModal.querySelector(
        "[data-save]"
      );

      if (modalSaveButton?.dataset.save === id) {
        const isSaved = savedIds.has(id);

        modalSaveButton.textContent = isSaved
          ? "Remove saved"
          : "Save destination";

        modalSaveButton.setAttribute(
          "aria-pressed",
          String(isSaved)
        );
      }
    }

  } catch (error) {
    console.error("Saved destination error:", error);

    showToast(
      error.message || "Could not update saved destinations."
    );
  }
}

function showSaved() {
  showingSaved = !showingSaved;

  $("#savedNav")?.classList.toggle("active", showingSaved);

  render();

  $("#explore")?.scrollIntoView({
    behavior: "smooth"
  });

  if (showingSaved && savedIds.size === 0) {
    showToast("You haven't saved any destinations yet.");
  }
}

// ======================================
// DESTINATION DETAILS
// ======================================

function openDetail(id) {
  const place = places.find(item => item.id === id);

  if (!place) return;

  const modalContent = $("#modalContent");
  const backdrop = $("#modalBackdrop");

  if (!modalContent || !backdrop) return;

  modalPreviousFocus = document.activeElement;

  const price = verifiedPrice(place);
  const isSaved = savedIds.has(place.id);

  const categories = place.category.length
    ? place.category
    : [];

  const moods = place.mood.length
    ? place.mood
    : [];

  const tags = [...new Set([
    ...categories,
    ...moods
  ])];

  modalContent.innerHTML = `
    <div
      class="modal-hero"
      role="img"
      aria-label="${escapeHTML(
        place.image
          ? `Image of ${place.name}`
          : `No image available for ${place.name}`
      )}"
    ></div>

    <div class="modal-body">

      <p class="eyebrow">
        ${escapeHTML(place.region || "Destination")}
      </p>

      <h2 id="modalTitle">
        ${escapeHTML(place.name)}
      </h2>

      <p class="modal-location">
        ${escapeHTML(place.country)}
      </p>

      <section class="destination-detail-section">
        <h3>About this destination</h3>

        <p>
          ${escapeHTML(
            place.description ||
            "A detailed description has not been provided for this destination yet."
          )}
        </p>
      </section>

      ${
        tags.length
          ? `
            <section class="destination-detail-section">
              <h3>Experience categories</h3>

              <div class="modal-tags">
                ${tags.map(tag => `
                  <span>${escapeHTML(formatLabel(tag))}</span>
                `).join("")}
              </div>
            </section>
          `
          : ""
      }

      <section class="destination-detail-section">
        <h3>Planning information</h3>

        <div class="destination-detail-info">

          <div class="destination-info-item">
            <strong>Estimated time</strong>

            <span>
              ${
                place.hours !== null
                  ? `${escapeHTML(place.hours)} hours`
                  : "Not provided"
              }
            </span>
          </div>

          <div class="destination-info-item">
            <strong>Experience cost</strong>

            <span>${escapeHTML(money(place))}</span>
          </div>

          <div class="destination-info-item">
            <strong>Best season</strong>

            <span>
              ${escapeHTML(place.bestSeason || "Not provided")}
            </span>
          </div>

        </div>
      </section>

      ${
        price
          ? `
            <section class="destination-detail-section">
              <h3>Price information</h3>

              <p>
                This price is marked as verified in the destination
                information currently published on ANYWHERE.
              </p>

              <a
                href="${escapeHTML(price.source)}"
                target="_blank"
                rel="noopener noreferrer"
              >
                View price source ↗
              </a>
            </section>
          `
          : `
            <section class="destination-detail-section">
              <h3>Price information</h3>

              <p>
                A verified price is not currently available.
                Check with the official provider before making
                travel or booking decisions.
              </p>
            </section>
          `
      }

      ${
        place.tip
          ? `
            <section class="destination-detail-section">
              <h3>Travel tip</h3>

              <p>${escapeHTML(place.tip)}</p>
            </section>
          `
          : ""
      }

      <div class="modal-actions">

        <button
          class="btn btn-teal"
          type="button"
          data-save="${escapeHTML(place.id)}"
          aria-pressed="${isSaved}"
        >
          ${isSaved ? "Remove saved" : "Save destination"}
        </button>

        <button
          class="btn btn-dark"
          type="button"
          data-plan-destination="${escapeHTML(
            `${place.name}, ${place.country}`
          )}"
        >
          Search flights to this destination ↗
        </button>

      </div>

    </div>
  `;

  setBackgroundImage(
    modalContent.querySelector(".modal-hero"),
    place.image
  );

  backdrop.classList.remove("hidden");

  backdrop.setAttribute("aria-hidden", "false");

  document.body.style.overflow = "hidden";

  $("#modalClose")?.focus();
}

function closeDetail() {
  const backdrop = $("#modalBackdrop");

  if (!backdrop || backdrop.classList.contains("hidden")) {
    return;
  }

  backdrop.classList.add("hidden");

  backdrop.setAttribute("aria-hidden", "true");

  document.body.style.overflow = "";

  if (
    modalPreviousFocus &&
    document.contains(modalPreviousFocus)
  ) {
    modalPreviousFocus.focus();
  }

  modalPreviousFocus = null;
}

// ======================================
// SURPRISE ME
// ======================================

function surprise() {
  const choices = filteredPlaces();

  if (!choices.length) {
    showToast("No matching published destinations are available.");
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

  const location = (
    $("#plannerLocation")?.value || ""
  ).trim().toLowerCase();

  const time = safeNumber(
    $("#plannerTime")?.value,
    48
  );

  const budget = safeNumber(
    $("#plannerBudget")?.value,
    null
  );

  const mood = $("#plannerMood")?.value || "any";

  const words = location
    .split(/[\s,]+/)
    .filter(Boolean);

  const relevantPlaces = places.filter(place => {
    const text = `
      ${place.name}
      ${place.country}
      ${place.region}
    `.toLowerCase();

    const matchesLocation =
      !words.length ||
      words.every(word => text.includes(word));

    const matchesMood =
      mood === "any" ||
      place.category.includes(mood) ||
      place.mood.includes(mood);

    const matchesTime =
      time === null ||
      (
        place.hours !== null &&
        place.hours <= time
      );

    return (
      matchesLocation &&
      matchesMood &&
      matchesTime
    );
  });

  const matches = relevantPlaces.filter(place => {
    if (budget === null) return true;

    return (
      place.price !== null &&
      place.price.currency === "USD" &&
      place.price.amount <= budget
    );
  });

  const panel = $("#plannerResults");

  if (!panel) return;

  panel.innerHTML = `
    <h3>
      ${
        budget === null
          ? "Your suggested experiences"
          : "Experiences matching your budget"
      }
    </h3>

    <p class="muted">
      Budget comparisons only use verified USD prices.
      Destinations without verified prices are not treated as
      budget matches.
    </p>

    <div class="planner-result-list">

      ${
        matches.length
          ? matches.slice(0, 3).map(place => `
              <div class="planner-mini">

                <b>${escapeHTML(place.name)}</b>

                <p>${escapeHTML(place.country)}</p>

                <p>${escapeHTML(money(place))}</p>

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
              No destinations matched these preferences using
              the available published information.
              Try removing the budget limit or changing your location.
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

function showDailyDiscovery() {
  if (!places.length) {
    setText(
      "#dailyName",
      "Discover somewhere new"
    );

    setText(
      "#dailyDescription",
      "New destinations will appear here when they are published."
    );

    setBackgroundImage(
      $(".daily-image"),
      ""
    );

    const dailyCard = $("#dailyCard");

    if (dailyCard) {
      delete dailyCard.dataset.destination;
    }

    return;
  }

  const dayNumber = Math.floor(
    Date.now() / 86400000
  );

  const place = places[
    dayNumber % places.length
  ];

  setText("#dailyName", place.name);

  setText(
    "#dailyDescription",
    `${place.country} — ${place.description}`
  );

  setBackgroundImage(
    $(".daily-image"),
    place.image
  );

  const dailyCard = $("#dailyCard");

  if (dailyCard) {
    dailyCard.dataset.destination = place.id;
  }
}

// ======================================
// NEWSLETTER
// ======================================

async function newsletterSubmit(event) {
  event.preventDefault();

  const form = $("#newsletterForm");
  const emailInput = $("#newsletterEmail");
  const message = $("#newsletterMessage");
  const button = form?.querySelector("button");

  if (!form || !emailInput || !message || !button) {
    return;
  }

  const email = emailInput.value
    .trim()
    .toLowerCase();

  const validEmail =
    /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email);

  if (!validEmail || email.length > 254) {
    message.textContent =
      "Please enter a valid email address.";

    return;
  }

  button.disabled = true;

  message.textContent = "Submitting...";

  try {
    await addDoc(collection(db, "newsletter"), {
      email,
      createdAt: serverTimestamp()
    });

    message.textContent =
      "Thank you for subscribing!";

    form.reset();

  } catch (error) {
    console.error("Newsletter error:", error);

    message.textContent =
      "Subscription could not be completed. Please try again.";

  } finally {
    button.disabled = false;
  }
}

// ======================================
// NAVIGATION
// ======================================

function closeNavigation() {
  const nav = $("#mainNavigation");
  const button = $("#menuToggle");

  if (!nav || !button) return;

  nav.classList.remove("is-open");

  button.setAttribute("aria-expanded", "false");

  button.setAttribute(
    "aria-label",
    "Open navigation menu"
  );

  button.textContent = "☰";
}

function setupNavigation() {
  const nav = $("#mainNavigation");
  const button = $("#menuToggle");

  if (!nav || !button) return;

  button.setAttribute("aria-expanded", "false");

  button.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("is-open");

    button.setAttribute(
      "aria-expanded",
      String(isOpen)
    );

    button.setAttribute(
      "aria-label",
      isOpen
        ? "Close navigation menu"
        : "Open navigation menu"
    );

    button.textContent = isOpen ? "×" : "☰";
  });

  nav.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", closeNavigation);
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeNavigation();
      closeDetail();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 760) {
      closeNavigation();
    }
  });
}

// ======================================
// EVENT LISTENERS
// ======================================

$("#searchForm")?.addEventListener("submit", event => {
  event.preventDefault();

  showingSaved = false;
  selectedCountry = "";

  const countrySelect = $("#anywhereCountrySelect");
  const countrySearch = $("#anywhereCountrySearch");

  if (countrySelect) countrySelect.value = "";
  if (countrySearch) countrySearch.value = "";

  $("#savedNav")?.classList.remove("active");

  render();

  $("#explore")?.scrollIntoView({
    behavior: "smooth"
  });
});

$("#searchInput")?.addEventListener("input", () => {
  showingSaved = false;
  render();
});

[
  "categoryFilter",
  "budgetFilter",
  "timeFilter",
  "regionFilter"
].forEach(id => {
  document.getElementById(id)?.addEventListener(
    "change",
    () => {
      showingSaved = false;
      render();
    }
  );
});

$("#clearFilters")?.addEventListener(
  "click",
  resetFilters
);

$("#emptyReset")?.addEventListener(
  "click",
  resetFilters
);

$("#savedNav")?.addEventListener(
  "click",
  showSaved
);

$("#heroSurprise")?.addEventListener(
  "click",
  surprise
);

$("#surpriseButton")?.addEventListener(
  "click",
  surprise
);

$("#plannerForm")?.addEventListener(
  "submit",
  plannerSubmit
);

$("#newsletterForm")?.addEventListener(
  "submit",
  newsletterSubmit
);

$("#dailyButton")?.addEventListener("click", () => {
  const id = $("#dailyCard")?.dataset.destination;

  if (id) {
    openDetail(id);
  }
});

$("#modalClose")?.addEventListener(
  "click",
  closeDetail
);

$("#modalBackdrop")?.addEventListener(
  "click",
  event => {
    if (event.target === $("#modalBackdrop")) {
      closeDetail();
    }
  }
);

// ======================================
// GLOBAL BUTTON ACTIONS
// ======================================

document.addEventListener("click", event => {
  const target = event.target.closest("button");

  if (!target) return;

  const saveId = target.dataset.save;
  const openId = target.dataset.open;
  const mood = target.dataset.mood;
  const quick = target.dataset.quick;
  const planDestination = target.dataset.planDestination;

  if (saveId) {
    event.preventDefault();
    toggleSaved(saveId);
    return;
  }

  if (openId) {
    event.preventDefault();
    openDetail(openId);
    return;
  }

  if (mood) {
    activeMood = mood;
    showingSaved = false;
    selectedCountry = "";

    $("#savedNav")?.classList.remove("active");

    document.querySelectorAll(".mood-card").forEach(card => {
      card.classList.toggle(
        "selected",
        card.dataset.mood === mood
      );
    });

    render();

    $("#explore")?.scrollIntoView({
      behavior: "smooth"
    });

    return;
  }

  if (quick) {
    resetFilters();

    const budget = $("#budgetFilter");
    const time = $("#timeFilter");
    const category = $("#categoryFilter");

    if (quick === "free" && budget) {
      budget.value = "0";
    }

    if (quick === "weekend" && time) {
      time.value = "48";
    }

    if (quick === "nature" && category) {
      category.value = "nature";
    }

    if (quick === "culture" && category) {
      category.value = "culture";
    }

    render();

    $("#explore")?.scrollIntoView({
      behavior: "smooth"
    });

    return;
  }

  if (planDestination) {
    closeDetail();

    const destinationInput = $("#tripDestination");

    if (destinationInput) {
      destinationInput.value = planDestination;
    }

    $("#travelSearch")?.scrollIntoView({
      behavior: "smooth"
    });

    showToast(
      "Enter your airport codes and travel dates to search."
    );
  }
});

// ======================================
// AUTHENTICATION
// ======================================

onAuthStateChanged(auth, async user => {
  authVersion++;

  currentUser = user || null;

  await refreshSaved();
});

// ======================================
// START APPLICATION
// ======================================

setText(
  "#year",
  new Date().getFullYear()
);

setupNavigation();

loadCountries();
loadDestinations();
