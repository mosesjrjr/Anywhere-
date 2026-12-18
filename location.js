
import {
  auth,
  db,
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
  onAuthStateChanged
} from "./firebase.js";

const $ = id => document.getElementById(id);

let currentUser = null;
let selectedLocation = null;

function setMessage(message, error = false) {
  const element = $("locationMessage");
  if (!element) return;

  element.textContent = message;
  element.style.color = error ? "#b42318" : "#718091";
}

function showLocation(location) {
  selectedLocation = {
    city: String(location.city || "").trim(),
    region: String(location.region || "").trim(),
    country: String(location.country || "").trim(),
    permission: Boolean(location.permission)
  };

  const name = [
    selectedLocation.city,
    selectedLocation.region,
    selectedLocation.country
  ].filter(Boolean).join(", ");

  $("locationName").textContent = name;
  $("locationResult").hidden = false;

  setMessage("Your starting location is ready.");
}

function readManualLocation() {
  const city = $("locationCity").value.trim();
  const country = $("locationCountry").value.trim();

  if (!city || !country) {
    setMessage("Please enter both your city and country.", true);
    return;
  }

  showLocation({
    city,
    region: "",
    country,
    permission: false
  });
}

// ======================================
// DETECT LOCATION
// ======================================

async function detectLocation() {
  if (!navigator.geolocation) {
    setMessage("Your browser does not support location detection.", true);
    return;
  }

  const button = $("detectLocationButton");

  button.disabled = true;
  button.textContent = "Detecting location...";
  setMessage("Please allow location access in your browser.");

  navigator.geolocation.getCurrentPosition(
    async position => {
      try {
        const { latitude, longitude } = position.coords;

        setMessage("Identifying your city and country...");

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
          throw new Error("The location service is temporarily unavailable.");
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
          throw new Error("We couldn't identify your city or country.");
        }

        $("locationCity").value = city;
        $("locationCountry").value = country;

        showLocation({
          city,
          region,
          country,
          permission: true
        });

      } catch (error) {
        console.error("Location detection:", error);
        setMessage(
          error.message || "Location detection failed. Enter your location manually.",
          true
        );
      } finally {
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
        messages[error.code] || "Location detection failed.",
        true
      );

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
  if (!selectedLocation) {
    setMessage("Detect or enter your location first.", true);
    return;
  }

  if (!currentUser) {
    setMessage(
      "Please sign in to save your starting location. Your location is not being saved yet.",
      true
    );
    return;
  }

  const button = $("saveLocationButton");

  button.disabled = true;
  button.textContent = "Saving...";

  try {
    await updateDoc(
      doc(db, "users", currentUser.uid),
      {
        locationCity: selectedLocation.city,
        locationRegion: selectedLocation.region,
        locationCountry: selectedLocation.country,
        locationPermission: selectedLocation.permission,
        locationUpdatedAt: serverTimestamp()
      }
    );

    setMessage("Your starting location has been saved successfully.");
    button.textContent = "Location saved";

  } catch (error) {
    console.error("Saving location:", error);

    setMessage(
      "We couldn't save your location. Please try again.",
      true
    );

    button.disabled = false;
    button.textContent = "Save starting location";
  }
}

// ======================================
// LOAD SAVED LOCATION
// ======================================

async function loadSavedLocation(user) {
  if (!user) return;

  try {
    const snapshot = await getDoc(
      doc(db, "users", user.uid)
    );

    if (!snapshot.exists()) return;

    const profile = snapshot.data();

    if (!profile.locationCountry && !profile.locationCity) return;

    $("locationCity").value = profile.locationCity || "";
    $("locationCountry").value = profile.locationCountry || "";

    showLocation({
      city: profile.locationCity,
      region: profile.locationRegion,
      country: profile.locationCountry,
      permission: profile.locationPermission
    });

    setMessage("Your saved starting location has been loaded.");

  } catch (error) {
    console.error("Loading saved location:", error);
  }
}

// ======================================
// INITIALISE
// ======================================

$("detectLocationButton")?.addEventListener("click", detectLocation);

$("manualLocationButton")?.addEventListener("click", readManualLocation);

$("saveLocationButton")?.addEventListener("click", saveLocation);

onAuthStateChanged(auth, async user => {
  currentUser = user || null;

  const button = $("saveLocationButton");

  if (button) {
    button.disabled = false;
    button.textContent = "Save starting location";
  }

  if (user) {
    await loadSavedLocation(user);
  }
});
