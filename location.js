
import {
  auth,
  db,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  onAuthStateChanged
} from "./firebase.js";

const $ = id => document.getElementById(id);

let currentUser = null;
let selectedLocation = null;
let authVersion = 0;
let detectingLocation = false;
let savingLocation = false;

function setMessage(message, error = false) {
  const element = $("locationMessage");
  if (!element) return;

  element.textContent = message;
  element.style.color = error ? "#b42318" : "#718091";
}

function cleanText(value) {
  return String(value || "").trim();
}

function showLocation(location) {
  selectedLocation = {
    city: cleanText(location.city),
    region: cleanText(location.region),
    country: cleanText(location.country),
    permission: Boolean(location.permission)
  };

  const name = [
    selectedLocation.city,
    selectedLocation.region,
    selectedLocation.country
  ].filter(Boolean).join(", ");

  const nameElement = $("locationName");
  const resultElement = $("locationResult");
  const saveButton = $("saveLocationButton");

  if (nameElement) nameElement.textContent = name;
  if (resultElement) resultElement.hidden = false;

  if (saveButton) {
    saveButton.disabled = !currentUser || savingLocation;
    saveButton.textContent = "Save starting location";
  }

  setMessage("Your starting location is ready.");
}

// ======================================
// MANUAL LOCATION
// ======================================

function readManualLocation() {
  const city = cleanText($("locationCity")?.value);
  const country = cleanText($("locationCountry")?.value);

  if (!city || !country) {
    setMessage("Please enter both your city and country.", true);
    return;
  }

  if (city.length > 100 || country.length > 100) {
    setMessage("Location details must be 100 characters or fewer.", true);
    return;
  }

  showLocation({
    city,
    country,
    region: "",
    permission: false
  });
}

// ======================================
// DETECT LOCATION
// ======================================

async function detectLocation() {
  if (detectingLocation) return;

  if (!navigator.geolocation) {
    setMessage(
      "Your browser does not support location detection.",
      true
    );
    return;
  }

  const button = $("detectLocationButton");
  if (!button) return;

  detectingLocation = true;
  button.disabled = true;
  button.textContent = "Detecting location...";

  setMessage("Please allow location access in your browser.");

  navigator.geolocation.getCurrentPosition(
    async position => {
      try {
        setMessage("Identifying your city and country...");

        const { latitude, longitude } = position.coords;

        const url = new URL(
          "https://nominatim.openstreetmap.org/reverse"
        );

        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("lat", latitude);
        url.searchParams.set("lon", longitude);
        url.searchParams.set("zoom", "10");
        url.searchParams.set("addressdetails", "1");

        const response = await fetch(url);

        if (!response.ok) {
          throw new Error(
            "The location service is temporarily unavailable."
          );
        }

        const data = await response.json();
        const address = data.address || {};

        const city =
          address.city ||
          address.town ||
          address.village ||
          address.municipality ||
          address.county ||
          "";

        const region =
          address.state ||
          address.region ||
          address.province ||
          "";

        const country = address.country || "";

        if (!city && !country) {
          throw new Error(
            "We couldn't identify your location. Please enter it manually."
          );
        }

        const cityInput = $("locationCity");
        const countryInput = $("locationCountry");

        if (cityInput) cityInput.value = city;
        if (countryInput) countryInput.value = country;

        showLocation({
          city,
          region,
          country,
          permission: true
        });

      } catch (error) {
        console.error("Location detection:", error);

        setMessage(
          error.message ||
          "Location detection failed. Please enter your location manually.",
          true
        );

      } finally {
        detectingLocation = false;
        button.disabled = false;
        button.textContent = "Detect my location";
      }
    },

    error => {
      const messages = {
        1: "Location access was denied. You can enter your location manually.",
        2: "Your location could not be determined. Please try again.",
        3: "Location detection timed out. Please try again."
      };

      setMessage(
        messages[error.code] ||
        "Location detection failed.",
        true
      );

      detectingLocation = false;
      button.disabled = false;
      button.textContent = "Detect my location";
    },

    {
      enableHighAccuracy: false,
      timeout: 20000,
      maximumAge: 300000
    }
  );
}

// ======================================
// SAVE LOCATION
// ======================================

async function saveLocation() {
  if (savingLocation) return;

  if (!selectedLocation) {
    setMessage("Detect or enter your location first.", true);
    return;
  }

  if (!currentUser) {
    setMessage(
      "Please sign in to save your starting location.",
      true
    );
    return;
  }

  const button = $("saveLocationButton");
  if (!button) return;

  const user = currentUser;

  savingLocation = true;
  button.disabled = true;
  button.textContent = "Saving...";

  try {
    // Merge prevents existing profile information from being overwritten.
    await setDoc(
      doc(db, "users", user.uid),
      {
        locationCity: selectedLocation.city,
        locationRegion: selectedLocation.region,
        locationCountry: selectedLocation.country,
        locationPermission: selectedLocation.permission,
        locationUpdatedAt: serverTimestamp()
      },
      { merge: true }
    );

    if (currentUser?.uid === user.uid) {
      setMessage("Your starting location has been saved successfully.");
      button.textContent = "Location saved";
    }

  } catch (error) {
    console.error("Saving location:", error);

    setMessage(
      "We couldn't save your location. Please check your connection and try again.",
      true
    );

    button.textContent = "Save starting location";

  } finally {
    savingLocation = false;

    if (currentUser?.uid === user.uid) {
      button.disabled = false;
    }
  }
}

// ======================================
// LOAD SAVED LOCATION
// ======================================

async function loadSavedLocation(user, version) {
  try {
    const snapshot = await getDoc(
      doc(db, "users", user.uid)
    );

    // Ignore outdated account requests.
    if (
      authVersion !== version ||
      currentUser?.uid !== user.uid
    ) {
      return;
    }

    if (!snapshot.exists()) return;

    const profile = snapshot.data();

    if (!profile.locationCountry && !profile.locationCity) {
      return;
    }

    const cityInput = $("locationCity");
    const countryInput = $("locationCountry");

    if (cityInput) {
      cityInput.value = profile.locationCity || "";
    }

    if (countryInput) {
      countryInput.value = profile.locationCountry || "";
    }

    showLocation({
      city: profile.locationCity,
      region: profile.locationRegion,
      country: profile.locationCountry,
      permission: profile.locationPermission
    });

    setMessage("Your saved starting location has been loaded.");

  } catch (error) {
    console.error("Loading saved location:", error);

    if (
      authVersion === version &&
      currentUser?.uid === user.uid
    ) {
      setMessage("We couldn't load your saved location.", true);
    }
  }
}

// ======================================
// EVENT LISTENERS
// ======================================

$("detectLocationButton")?.addEventListener(
  "click",
  detectLocation
);

$("manualLocationButton")?.addEventListener(
  "click",
  readManualLocation
);

$("saveLocationButton")?.addEventListener(
  "click",
  saveLocation
);

// ======================================
// AUTHENTICATION
// ======================================

onAuthStateChanged(auth, async user => {
  authVersion++;
  const version = authVersion;

  currentUser = user || null;

  const button = $("saveLocationButton");

  if (button) {
    button.disabled = !user || savingLocation;
    button.textContent = "Save starting location";
  }

  if (user) {
    await loadSavedLocation(user, version);
  } else {
    selectedLocation = null;

    const result = $("locationResult");
    if (result) result.hidden = true;

    setMessage("Sign in to save your starting location.");
  }
});
