
import {
  db,
  collection,
  addDoc,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp
} from "./firebase.js";

// ======================================
// ANYWHERE — DESTINATIONS DATABASE
// ======================================

const destinationsCollection = collection(db, "destinations");

const allowedCategories = [
  "nature",
  "culture",
  "food",
  "adventure",
  "relax",
  "unique"
];

function hasField(data, field) {
  return Object.prototype.hasOwnProperty.call(data, field);
}

function normalizeArray(value) {
  if (Array.isArray(value)) return value;

  if (typeof value === "string" && value.trim()) {
    return value.split(",").map(item => item.trim());
  }

  return [];
}

function validateCategories(value, fieldName) {
  const values = normalizeArray(value);

  if (
    !values.every(value =>
      typeof value === "string" &&
      allowedCategories.includes(value)
    )
  ) {
    throw new Error(
      `Invalid destination ${fieldName}.`
    );
  }

  return [...new Set(values)];
}

function validateHttpsUrl(value, errorMessage) {
  let parsed;

  try {
    parsed = new URL(String(value || "").trim());
  } catch {
    throw new Error(errorMessage);
  }

  if (parsed.protocol !== "https:") {
    throw new Error(errorMessage);
  }

  return parsed.href;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// ======================================
// CLEAN AND VALIDATE DESTINATION
// ======================================

function cleanDestination(data, partial = false) {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid destination information.");
  }

  const result = {};

  // ======================================
  // TEXT FIELDS
  // ======================================

  const textFields = [
    "name",
    "country",
    "region",
    "description",
    "travel_tip",
    "best_season"
  ];

  for (const field of textFields) {
    if (partial && !hasField(data, field)) continue;

    const value = String(data[field] ?? "").trim();

    if (
      ["name", "country", "region", "description"].includes(field) &&
      !value &&
      !partial
    ) {
      throw new Error(`${field} is required.`);
    }

    result[field] = value;
  }

  // ======================================
  // IMAGE URL
  // ======================================

  if (!partial || hasField(data, "image_url")) {
    result.image_url = validateHttpsUrl(
      data.image_url,
      "Enter a valid HTTPS image URL."
    );
  }

  // ======================================
  // CATEGORIES
  // Supports old and new admin field names
  // ======================================

  const categoryField = hasField(data, "categories")
    ? "categories"
    : "category";

  if (!partial || hasField(data, "categories") || hasField(data, "category")) {
    result.categories = validateCategories(
      data[categoryField],
      "categories"
    );
  }

  // ======================================
  // MOODS
  // ======================================

  const moodField = hasField(data, "moods")
    ? "moods"
    : "mood";

  if (!partial || hasField(data, "moods") || hasField(data, "mood")) {
    result.moods = validateCategories(
      data[moodField],
      "moods"
    );
  }

  // ======================================
  // EXPERIENCE DURATION
  // ======================================

  if (!partial || hasField(data, "estimated_hours")) {
    const raw = data.estimated_hours;

    if (raw === "" || raw === null || raw === undefined) {
      result.estimated_hours = null;
    } else {
      const number = Number(raw);

      if (
        !Number.isFinite(number) ||
        number < 1 ||
        number > 720
      ) {
        throw new Error(
          "Experience duration must be between 1 and 720 hours."
        );
      }

      result.estimated_hours = number;
    }
  }

  // ======================================
  // VERIFIED PRICE INFORMATION
  // ======================================

  const priceFields = [
    "price_verified",
    "price_amount",
    "price_currency",
    "price_source_url",
    "price_checked_at"
  ];

  const priceChanged = priceFields.some(field =>
    hasField(data, field)
  );

  if (!partial || priceChanged) {
    const verified = data.price_verified === true;

    result.price_verified = verified;

    if (verified) {
      const rawAmount = data.price_amount;
      const amount = Number(rawAmount);

      if (
        rawAmount === "" ||
        rawAmount === null ||
        rawAmount === undefined ||
        !Number.isFinite(amount) ||
        amount < 0
      ) {
        throw new Error(
          "Enter a valid verified price amount."
        );
      }

      const currency = String(
        data.price_currency || ""
      ).trim().toUpperCase();

      if (!/^[A-Z]{3}$/.test(currency)) {
        throw new Error(
          "Enter a valid three-letter currency code, such as NGN, USD or GBP."
        );
      }

      const source = validateHttpsUrl(
        data.price_source_url,
        "A valid HTTPS price source URL is required."
      );

      const checkedAt = String(
        data.price_checked_at || ""
      ).trim();

      if (!isValidDate(checkedAt)) {
        throw new Error(
          "Enter the date the price was checked (YYYY-MM-DD)."
        );
      }

      result.price_amount = amount;
      result.price_currency = currency;
      result.price_source_url = source;
      result.price_checked_at = checkedAt;
    } else {
      result.price_verified = false;
    }
  }

  // ======================================
  // PUBLICATION STATUS
  // ======================================

  if (!partial || hasField(data, "published")) {
    if (typeof data.published !== "boolean") {
      throw new Error(
        "Publication status must be selected."
      );
    }

    result.published = data.published;
  }

  // ======================================
  // REQUIRED INFORMATION
  // ======================================

  if (!partial) {
    if (!result.categories.length) {
      throw new Error(
        "Select at least one destination category."
      );
    }
  }

  return result;
}

// ======================================
// GET ALL PUBLISHED DESTINATIONS
// ======================================

export async function getDestinations() {
  const destinationQuery = query(
    destinationsCollection,
    where("published", "==", true)
  );

  const snapshot = await getDocs(destinationQuery);

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
}

// ======================================
// GET ONE DESTINATION
// ======================================

export async function getDestination(id) {
  if (!id || typeof id !== "string") {
    throw new Error(
      "A valid destination ID is required."
    );
  }

  const destinationRef = doc(
    db,
    "destinations",
    id
  );

  const result = await getDoc(destinationRef);

  if (!result.exists()) {
    return null;
  }

  return {
    id: result.id,
    ...result.data()
  };
}

// ======================================
// ADD DESTINATION
// ======================================

export async function addDestination(data) {
  const destination = cleanDestination(data);

  const result = await addDoc(
    destinationsCollection,
    {
      ...destination,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }
  );

  return result.id;
}

// ======================================
// UPDATE DESTINATION
// ======================================

export async function updateDestination(id, data) {
  if (!id || typeof id !== "string") {
    throw new Error(
      "A valid destination ID is required."
    );
  }

  const allowedFields = cleanDestination(data, true);

  if (!Object.keys(allowedFields).length) {
    throw new Error(
      "There is nothing to update."
    );
  }

  await updateDoc(
    doc(db, "destinations", id),
    {
      ...allowedFields,
      updatedAt: serverTimestamp()
    }
  );

  return true;
}

// ======================================
// DELETE DESTINATION
// ======================================

export async function deleteDestination(id) {
  if (!id || typeof id !== "string") {
    throw new Error(
      "A valid destination ID is required."
    );
  }

  await deleteDoc(
    doc(db, "destinations", id)
  );

  return true;
}
