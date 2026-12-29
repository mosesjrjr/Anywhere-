import {
  auth,
  db,
  doc,
  getDoc,
  collection,
  getDocs,
  onAuthStateChanged
} from "./firebase.js";

import {
  addDestination,
  updateDestination,
  deleteDestination
} from "./destinations.js";

const destinationForm = document.getElementById("destinationForm");
const destinationList = document.getElementById("destinationList");
const adminMessage = document.getElementById("adminMessage");

let currentAdmin = null;
let adminReady = false;

function showMessage(message, isError = false) {
  adminMessage.textContent = message;
  adminMessage.style.color = isError ? "#c0392b" : "#16a6a1";
}

function readForm() {
  const priceAmount =
    document.getElementById("price_amount").value.trim();

  return {
    name: document.getElementById("name").value.trim(),
    country: document.getElementById("country").value.trim(),
    region: document.getElementById("region").value.trim(),
    image_url: document.getElementById("image_url").value.trim(),

    category: document.getElementById("category").value
      .split(",")
      .map(x => x.trim().toLowerCase())
      .filter(Boolean),

    mood: document.getElementById("mood").value
      .split(",")
      .map(x => x.trim().toLowerCase())
      .filter(Boolean),

    estimated_hours: Number(
      document.getElementById("estimated_hours").value || 3
    ),

    price_verified:
      document.getElementById("price_verified").checked,

    price_amount:
      priceAmount === "" ? null : Number(priceAmount),

    price_currency:
      document.getElementById("price_currency").value.trim().toUpperCase(),

    price_source_url:
      document.getElementById("price_source_url").value.trim(),

    price_checked_at:
      document.getElementById("price_checked_at").value,

    best_season:
      document.getElementById("best_season").value.trim(),

    published:
      document.getElementById("published").value === "true",

    description:
      document.getElementById("description").value.trim(),

    travel_tip:
      document.getElementById("travel_tip").value.trim()
  };
}

function resetFormDefaults() {
  destinationForm.reset();

  document.getElementById("estimated_hours").value = "3";
  document.getElementById("published").value = "false";
  document.getElementById("price_verified").checked = false;
}

function createDestinationRow(destination) {
  const row = document.createElement("div");
  row.className = "destination-row";

  const information = document.createElement("div");
  const name = document.createElement("strong");

  name.textContent = destination.name || "Unnamed destination";

  const details = document.createElement("p");

  details.textContent =
    `${destination.country || ""} · ${
      destination.published ? "Published" : "Draft"
    }`;

  information.append(name, details);

  const actions = document.createElement("div");
  actions.className = "destination-actions";

  const publishButton = document.createElement("button");
  publishButton.type = "button";

  publishButton.textContent = destination.published
    ? "Unpublish"
    : "Publish";

  publishButton.addEventListener("click", async () => {
    publishButton.disabled = true;

    try {
      await updateDestination(destination.id, {
        published: !destination.published
      });

      showMessage("Destination status updated.");
      await loadDestinationList();

    } catch (error) {
      showMessage(
        error.message || "Could not update destination.",
        true
      );

      publishButton.disabled = false;
    }
  });

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";

  deleteButton.addEventListener("click", async () => {
    if (!window.confirm(`Delete "${destination.name}"?`)) return;

    deleteButton.disabled = true;

    try {
      await deleteDestination(destination.id);

      showMessage("Destination deleted.");
      await loadDestinationList();

    } catch (error) {
      showMessage(
        error.message || "Could not delete destination.",
        true
      );

      deleteButton.disabled = false;
    }
  });

  actions.append(publishButton, deleteButton);
  row.append(information, actions);

  return row;
}

async function loadDestinationList() {
  destinationList.textContent = "Loading destinations...";

  try {
    const snapshot = await getDocs(
      collection(db, "destinations")
    );

    const destinations = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    destinationList.replaceChildren();

    if (destinations.length === 0) {
      destinationList.textContent =
        "No destinations have been added yet.";

      return;
    }

    destinations.sort((a, b) =>
      String(a.name || "").localeCompare(
        String(b.name || "")
      )
    );

    destinations.forEach(destination => {
      destinationList.appendChild(
        createDestinationRow(destination)
      );
    });

  } catch (error) {
    console.error(error);

    destinationList.textContent =
      "Could not load destinations. Check your connection and permissions.";
  }
}

destinationForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!adminReady || !currentAdmin) {
    showMessage(
      "Administrator access is required.",
      true
    );

    return;
  }

  const button = destinationForm.querySelector(
    'button[type="submit"]'
  );

  button.disabled = true;
  button.textContent = "Adding destination...";

  try {
    const destinationData = readForm();

    await addDestination(destinationData);

    resetFormDefaults();

    showMessage("Destination added successfully.");

    await loadDestinationList();

  } catch (error) {
    console.error(error);

    showMessage(
      error.message || "Could not add destination.",
      true
    );

  } finally {
    button.disabled = false;
    button.textContent = "Add destination";
  }
});

onAuthStateChanged(auth, async user => {
  currentAdmin = null;
  adminReady = false;

  if (!user) {
    window.location.replace("account.html");
    return;
  }

  try {
    const profile = await getDoc(
      doc(db, "users", user.uid)
    );

    if (
      !profile.exists() ||
      profile.data().role !== "admin"
    ) {
      document.querySelector(".admin-page").textContent =
        "Access denied. This account does not have administrator permission.";

      return;
    }

    currentAdmin = user;
    adminReady = true;

    await loadDestinationList();

  } catch (error) {
    console.error(error);

    document.querySelector(".admin-page").textContent =
      "Unable to verify administrator access. Check your connection and Firebase permissions.";
  }
});