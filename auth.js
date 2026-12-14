
import {
  auth,
  db,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  deleteUser,
  doc,
  setDoc,
  serverTimestamp
} from "./firebase.js";

export async function registerUser(name, email, password) {
  const cleanName = String(name || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();

  if (!cleanName) {
    throw new Error("Please enter your name.");
  }

  if (!cleanEmail) {
    throw new Error("Please enter your email address.");
  }

  if (typeof password !== "string" || password.length < 6) {
    throw new Error("Your password must contain at least 6 characters.");
  }

  const result = await createUserWithEmailAndPassword(
    auth,
    cleanEmail,
    password
  );

  try {
    await setDoc(doc(db, "users", result.user.uid), {
      name: cleanName,
      email: cleanEmail,
      role: "user",
      createdAt: serverTimestamp()
    });
  } catch (error) {
    try {
      await deleteUser(result.user);
    } catch (cleanupError) {
      console.error("Account cleanup failed:", cleanupError);
    }

    throw error;
  }

  return result.user;
}

export async function loginUser(email, password) {
  const cleanEmail = String(email || "").trim().toLowerCase();

  if (!cleanEmail || !password) {
    throw new Error("Enter your email address and password.");
  }

  const result = await signInWithEmailAndPassword(
    auth,
    cleanEmail,
    password
  );

  return result.user;
}

export async function logoutUser() {
  await signOut(auth);
}

export function listenToUser(callback) {
  return onAuthStateChanged(auth, callback);
}
