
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
// DESTINATIONS DATABASE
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

function cleanDestination(data, partial = false) {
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

    result[field] = String(data[field] || "").trim();
  }

  // ======================================
  // IMAGE URL
  // ======================================

  if (!partial || hasField(data, "image_url")) {
    const image = String(data.image_url || "").trim();

    if (image) {
      let parsed;

      try {
        parsed = new URL(image);
      } catch {
        throw new Error("Enter a valid image URL.");
      }

      if (parsed.protocol !== "https:") {
        throw new Error("Image URLs must use HTTPS.");
      }

      result.image_url = parsed.href;
    } else {
      throw new Error("An image URL is required.");
    }
  }

  // ======================================
  // CATEGORIES AND MOODS
  // ======================================

  for (const field of ["category", "mood"]) {
    if (partial && !hasField(data, field)) continue;

    const values = Array.isArray(data[field])
      ? data[field]
      : [];

    if (
      !values.every(value =>
        typeof value === "string" &&
        allowedCategories.includes(value)
      )
    ) {
      throw new Error(
        "Invalid destination category or mood."
      );
    }

    result[field] = [...new Set(values)];
  }

  // ======================================
  // ESTIMATED EXPERIENCE DURATION
  // ======================================

  if (!partial || hasField(data, "estimated_hours")) {
    const raw = data.estimated_hours;

    if (
      raw === "" ||
      raw === null ||
      raw === undefined
    ) {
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

  if (
    !partial ||
    hasField(data, "price_verified") ||
    hasField(data, "price_amount") ||
    hasField(data, "price_currency") ||
    hasField(data, "price_source_url") ||
    hasField(data, "price_checked_at")
  ) {
    const verified = data.price_verified === true;

    result.price_verified = verified;

    if (verified) {
      const amount = Number(data.price_amount);

      if (
        data.price_amount === "" ||
        data.price_amount === null ||
        data.price_amount === undefined ||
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

      let source;

      try {
        source = new URL(
          String(data.price_source_url || "").trim()
        );
      } catch {
        throw new Error(
          "A valid price source URL is required."
        );
      }

      if (source.protocol !== "https:") {
        throw new Error(
          "The price source must use HTTPS."
        );
      }

      const checkedAt = String(
        data.price_checked_at || ""
      ).trim();

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(checkedAt) ||
        Number.isNaN(Date.parse(`${checkedAt}T00:00:00Z`))
      ) {
        throw new Error(
          "Enter the date the price was checked (YYYY-MM-DD)."
        );
      }

      result.price_amount = amount;
      result.price_currency = currency;
      result.price_source_url = source.href;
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
  // REQUIRED DESTINATION INFORMATION
  // ======================================

  if (!partial) {
    if (
      !result.name ||
      !result.country ||
      !result.region ||
      !result.description
    ) {
      throw new Error(
        "Name, country, region and description are required."
      );
    }

    if (!result.category.length) {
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
    throw new Error("A valid destination ID is required.");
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
    throw new Error("A valid destination ID is required.");
  }

  const allowedFields = cleanDestination(data, true);

  if (!Object.keys(allowedFields).length) {
    throw new Error("There is nothing to update.");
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
    throw new Error("A valid destination ID is required.");
  }

  await deleteDoc(
    doc(db, "destinations", id)
  );

  return true;
}
