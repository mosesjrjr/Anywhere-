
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

  if (!partial || hasField(data, "image_url")) {
    const image = String(data.image_url || "").trim();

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
  }

  for (const field of ["category", "mood"]) {
    if (partial && !hasField(data, field)) continue;

    const values = Array.isArray(data[field]) ? data[field] : [];

    if (!values.every(value =>
      typeof value === "string" &&
      allowedCategories.includes(value)
    )) {
      throw new Error("Invalid destination category or mood.");
    }

    result[field] = [...new Set(values)];
  }

  for (const field of ["estimated_price", "estimated_hours"]) {
    if (partial && !hasField(data, field)) continue;

    const number = Number(data[field]);

    if (!Number.isFinite(number) || number < 0) {
      throw new Error(`Invalid ${field.replace("_", " ")}.`);
    }

    if (field === "estimated_hours" && number < 1) {
      throw new Error("Estimated hours must be at least 1.");
    }

    result[field] = number;
  }

  if (!partial || hasField(data, "published")) {
    if (typeof data.published !== "boolean") {
      throw new Error("Published must be true or false.");
    }

    result.published = data.published;
  }

  if (!partial) {
    if (
      !result.name ||
      !result.country ||
      !result.region ||
      !result.description
    ) {
      throw new Error("Complete all required destination fields.");
    }
  }

  return result;
}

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

export async function getDestination(id) {
  if (!id) {
    throw new Error("Destination ID is required.");
  }

  const result = await getDoc(
    doc(db, "destinations", id)
  );

  if (!result.exists()) return null;

  return {
    id: result.id,
    ...result.data()
  };
}

export async function addDestination(data) {
  const destination = cleanDestination(data);

  const result = await addDoc(destinationsCollection, {
    ...destination,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  return result.id;
}

export async function updateDestination(id, data) {
  if (!id) {
    throw new Error("Destination ID is required.");
  }

  const allowedFields = cleanDestination(data, true);

  if (Object.keys(allowedFields).length === 0) {
    throw new Error("No valid destination changes supplied.");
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

export async function deleteDestination(id) {
  if (!id) {
    throw new Error("Destination ID is required.");
  }

  await deleteDoc(
    doc(db, "destinations", id)
  );

  return true;
}
