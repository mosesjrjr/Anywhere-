
import {
  auth,
  db,
  doc,
  getDoc,
  setDoc,
  getDocs,
  collection,
  query,
  where,
  deleteDoc,
  serverTimestamp
} from "./firebase.js";

function savedDocumentId(userId, destinationId) {
  return `${userId}_${destinationId}`;
}

export async function saveDestination(destinationId) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Please sign in to save discoveries.");
  }

  if (
    typeof destinationId !== "string" ||
    !destinationId.trim()
  ) {
    throw new Error("Invalid destination.");
  }

  const id = savedDocumentId(user.uid, destinationId);
  const savedRef = doc(db, "saved_destinations", id);

  // Avoid overwriting an existing document.
  const existing = await getDoc(savedRef);

  if (existing.exists()) {
    return;
  }

  await setDoc(savedRef, {
    userId: user.uid,
    destinationId,
    createdAt: serverTimestamp()
  });
}

export async function getSavedDestinations() {
  const user = auth.currentUser;

  if (!user) {
    return [];
  }

  const savedQuery = query(
    collection(db, "saved_destinations"),
    where("userId", "==", user.uid)
  );

  const results = await getDocs(savedQuery);

  return results.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
}

export async function removeSavedDestination(destinationId) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Please sign in first.");
  }

  if (
    typeof destinationId !== "string" ||
    !destinationId.trim()
  ) {
    throw new Error("Invalid destination.");
  }

  const id = savedDocumentId(user.uid, destinationId);

  await deleteDoc(
    doc(db, "saved_destinations", id)
  );
}
