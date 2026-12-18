
import {
  auth,
  db,
  doc,
  updateDoc,
  serverTimestamp,
  onAuthStateChanged
} from "./firebase.js";

// ======================================
// ANYWHERE LOCATION FEATURE
// ======================================

let detectedLocation = null;
let signedInUser = null;

function createLocationPanel() {
  const explore = document.querySelector("#explore");

  if (!explore || document.querySelector("#anywhereLocation")) return;

  const panel = document.createElement("section");

  panel.id = "anywhereLocation";
  panel.style.cssText = `
    margin: 35px auto;
    max-width: 1100px;
    padding: 25px;
    background: white;
    border: 1px solid #e6e9e7;
    border-radius: 16px;
    box-shadow: 0 8px 25px rgba(16,29,46,.04);
  `;

  panel.innerHTML = `
    <div style="max-width:700px">
      <p style="color:#16a6a1;font-weight:700;margin-bottom:8px">
        PERSONALISE YOUR TRAVEL
      </p>

      <h2 style="color:#101d2e;margin-bottom:10px">
        Where are you travelling from?
      </h2>

      <p style="color:#718091;line-height:1.7;margin-bottom:18px">
        Share your approximate location to help ANYWHERE understand
        your starting point when planning trips. Your location is
        only requested when you press the button.
      </p>

      <button
        id="detectLocationButton"
        type="button"
        style="
          background:#16a6a1;
          color:white;
          border:0;
          border-radius:9px;
          padding:13px 19px;
          font:inherit;
          font-weight:700;
          cursor:pointer;
        "
      >
        Detect my location
      </button>

      <p
        id="locationMessage"
        role="status"
        aria-live="polite"
        style="margin-top:15px;color:#718091;line-height:1.6"
      >
        Your location has not been shared.
      </p>

      <div id="locationDetails" hidden>
        <p style="color:#101d2e;font-weight:700;margin-bottom:12px">
          Starting location:
          <span id="detectedLocationName"></span>
        </p>

        <button
          id="saveLocationButton"
          type="button"
          style="
            background:#101d2e;
            color:white;
            border:0;
            border-radius:9px;
            padding:12px 18px;
            font:inherit;
            font-weight:700;
            cursor:pointer;
          "
        >
          Save location to my account
        </button>
      </div>

      <p style="font-size:.85rem;color:#718091;margin-top:15px">
        You can still use ANYWHERE without sharing your location.
        We do not continuously track your movements.
      </p>
    </div>
  `;

  explore.parentNode.insertBefore(panel, explore);

  document
    .querySelector("#detectLocationButton")
    .addEventListener("click", detectLocation);

  document
    .querySelector("#saveLocationButton")
    .addEventListener("click", saveLocation);
}

// ======================================
// DETECT LOCATION
// ======================================

async function detectLocation() {
  const message = document.querySelector("#locationMessage");
  const button = document.querySelector("#detectLocationButton");

  if (!navigator.geolocation) {
    message.textContent =
      "Your browser does not support location detection. You can continue using ANYWHERE without it.";
    return;
  }

  button.disabled = true;
  button.textContent = "Detecting...";
  message.textContent = "Waiting for location permission...";

  navigator.geolocation.getCurrentPosition(
    async position => {
      try {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        message.textContent = "Finding your approximate city...";

        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&zoom=10&addressdetails=1`
        );

        if (!response.ok) {
          throw new Error("Location lookup is temporarily unavailable.");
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

        if (!city && !region && !country) {
          throw new Error("We could not identify your approximate location.");
        }

        detectedLocation = {
          city,
          region,
          country
        };

        const locationName = [
          city,
          region,
          country
        ].filter(Boolean).join(", ");

        document.querySelector("#detectedLocationName").textContent =
          locationName;

        document.querySelector("#locationDetails").hidden = false;

        message.textContent =
          "Location detected. You can now save it to your account.";

      } catch (error) {
        console.error("Location lookup error:", error);
        message.textContent =
          error.message || "Could not identify your location. Please try again.";
      } finally {
        button.disabled = false;
        button.textContent = "Detect my location";
      }
    },

    error => {
      const messages = {
        1: "Location permission was denied. You can enable it in your browser settings.",
        2: "Your location is currently unavailable. Please try again.",
        3: "Location detection took too long. Please try again."
      };

      message.textContent =
        messages[error.code] || "Could not detect your location.";

      button.disabled = false;
      button.textContent = "Detect my location";
    },

    {
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 300000
    }
  );
}

// ======================================
// SAVE LOCATION TO FIREBASE
// ======================================

async function saveLocation() {
  const message = document.querySelector("#locationMessage");
  const button = document.querySelector("#saveLocationButton");

  if (!detectedLocation) {
    message.textContent = "Please detect your location first.";
    return;
  }

  if (!signedInUser) {
    message.textContent =
      "Please sign in before saving your location to your account.";

    return;
  }

  button.disabled = true;
  button.textContent = "Saving...";

  try {
    await updateDoc(
      doc(db, "users", signedInUser.uid),
      {
        locationCity: detectedLocation.city,
        locationRegion: detectedLocation.region,
        locationCountry: detectedLocation.country,
        locationPermission: true,
        locationUpdatedAt: serverTimestamp()
      }
    );

    message.textContent =
      "Your approximate starting location has been saved to your account.";

    button.textContent = "Location saved";

  } catch (error) {
    console.error("Could not save location:", error);

    message.textContent =
      "We could not save your location. Please try signing in again.";

    button.disabled = false;
    button.textContent = "Save location to my account";
  }
}

// ======================================
// ACCOUNT STATUS
// ======================================

onAuthStateChanged(auth, user => {
  signedInUser = user || null;

  const button = document.querySelector("#saveLocationButton");

  if (!button) return;

  if (!signedInUser) {
    button.textContent = "Save location to my account";
    button.disabled = false;
  } else {
    button.textContent = "Save location to my account";
    button.disabled = false;
  }
});

// ======================================
// START
// ======================================

createLocationPanel();
