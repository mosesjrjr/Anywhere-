
import {
  registerUser,
  loginUser
} from "./auth.js";

const accountForm = document.getElementById("accountForm");
const nameField = document.getElementById("nameField");
const accountName = document.getElementById("accountName");
const accountEmail = document.getElementById("accountEmail");
const accountPassword = document.getElementById("accountPassword");
const accountButton = document.getElementById("accountButton");
const accountMessage = document.getElementById("accountMessage");
const switchMode = document.getElementById("switchMode");
const switchText = document.getElementById("switchText");

let isRegistering = false;

function showMessage(message, isError = false) {
  accountMessage.textContent = message;
  accountMessage.style.color = isError ? "#c0392b" : "#16a6a1";
}

function updateAccountMode() {
  nameField.hidden = !isRegistering;
  accountName.required = isRegistering;

  accountPassword.autocomplete = isRegistering
    ? "new-password"
    : "current-password";

  accountButton.textContent = isRegistering
    ? "Create account"
    : "Sign in";

  switchText.textContent = isRegistering
    ? "Already have an account?"
    : "Don't have an account?";

  switchMode.textContent = isRegistering
    ? "Sign in"
    : "Create account";

  switchMode.setAttribute(
    "aria-pressed",
    String(isRegistering)
  );

  showMessage("");
}

switchMode.addEventListener("click", () => {
  isRegistering = !isRegistering;
  updateAccountMode();
});

accountForm.addEventListener("submit", async event => {
  event.preventDefault();

  const name = accountName.value.trim();
  const email = accountEmail.value.trim();
  const password = accountPassword.value;

  accountButton.disabled = true;
  accountButton.textContent = isRegistering
    ? "Creating account..."
    : "Signing in...";

  showMessage("Please wait...");

  try {
    if (isRegistering) {
      await registerUser(name, email, password);
    } else {
      await loginUser(email, password);
    }

    window.location.href = "index.html";

  } catch (error) {
    console.error("Account error:", error);

    const messages = {
      "auth/email-already-in-use":
        "This email already has an account. Please sign in.",
      "auth/invalid-email":
        "Enter a valid email address.",
      "auth/invalid-credential":
        "Incorrect email or password.",
      "auth/user-not-found":
        "No account was found with this email.",
      "auth/wrong-password":
        "Incorrect password.",
      "auth/weak-password":
        "Your password must contain at least 6 characters.",
      "auth/too-many-requests":
        "Too many attempts. Please try again later.",
      "auth/network-request-failed":
        "Network error. Check your internet connection."
    };

    showMessage(
      messages[error.code] ||
      error.message ||
      "Something went wrong. Please try again.",
      true
    );

  } finally {
    accountButton.disabled = false;
    updateAccountButton();
  }
});

function updateAccountButton() {
  accountButton.textContent = isRegistering
    ? "Create account"
    : "Sign in";
}

updateAccountMode();
