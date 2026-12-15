
// ======================================
// DAY PLANNER
// ======================================

function plannerSubmit(event) {
  event.preventDefault();

  const location = $("#plannerLocation")
    .value.trim().toLowerCase();

  const timeValue = $("#plannerTime").value.trim().toLowerCase();
  const budgetValue = $("#plannerBudget").value.trim().toLowerCase();
  const moodValue = $("#plannerMood").value.trim().toLowerCase();

  // Convert the selected time into hours.
  function getPlannerTime(value) {
    if (
      value === "any" ||
      value === "flexible" ||
      value.includes("no preference")
    ) return Infinity;

    if (
      value.includes("weekend") ||
      value === "48"
    ) return 48;

    if (
      value.includes("day") ||
      value === "24"
    ) return 24;

    if (
      value.includes("half") ||
      value === "12"
    ) return 12;

    if (
      value.includes("few hours") ||
      value.includes("hours")
    ) {
      const number = Number(value.match(/\d+/)?.[0]);
      return Number.isFinite(number) ? number : 8;
    }

    const number = Number(value);

    return Number.isFinite(number) && number > 0
      ? number
      : Infinity;
  }

  // Convert the selected budget into a number.
  function getPlannerBudget(value) {
    if (
      value === "any" ||
      value === "flexible" ||
      value.includes("no preference")
    ) return Infinity;

    const number = Number(value.replace(/[^0-9.]/g, ""));

    return Number.isFinite(number) && number >= 0
      ? number
      : Infinity;
  }

  // Match the planner's interest to destination categories.
  function getPlannerMood(value) {
    if (
      value === "any" ||
      value.includes("any interest")
    ) return "any";

    if (value.includes("nature")) return "nature";
    if (value.includes("outdoor")) return "nature";
    if (value.includes("culture")) return "culture";
    if (value.includes("food")) return "food";
    if (value.includes("adventure")) return "adventure";
    if (value.includes("relax")) return "relax";
    if (value.includes("unique")) return "unique";

    return "any";
  }

  const time = getPlannerTime(timeValue);
  const budget = getPlannerBudget(budgetValue);
  const mood = getPlannerMood(moodValue);

  // Location can contain a destination name or country.
  const locationWords = location
    .split(/[\s,]+/)
    .filter(Boolean);

  let matches = places.filter(place => {
    const matchesTime = place.hours <= time;
    const matchesBudget = place.price <= budget;

    const matchesMood =
      mood === "any" ||
      place.category.includes(mood) ||
      place.mood.includes(mood);

    const destinationText =
      `${place.name} ${place.country} ${place.region}`
        .toLowerCase();

    const matchesLocation =
      !location ||
      locationWords.every(word =>
        destinationText.includes(word)
      );

    return (
      matchesTime &&
      matchesBudget &&
      matchesMood &&
      matchesLocation
    );
  });

  // If the exact location and interest combination has
  // no results, relax those two filters but keep time
  // and budget restrictions.
  if (matches.length === 0) {
    matches = places.filter(place =>
      place.hours <= time &&
      place.price <= budget
    );
  }

  matches = matches.slice(0, 3);

  const panel = $("#plannerResults");

  panel.innerHTML = `
    <h3>Your experience starting points</h3>

    <p class="muted">
      Based on your time, budget and interests.
      Check local details before setting out.
    </p>

    <div class="planner-result-list">
      ${
        matches.length
          ? matches.map(place => `
              <div class="planner-mini">
                <b>${escapeHTML(place.name)}</b>

                ${escapeHTML(place.country)}

                <br><br>

                ${money(place.price)} · ${place.hours}h

                <br>

                <button
                  class="card-open"
                  type="button"
                  data-open="${escapeHTML(place.id)}"
                >
                  View details ↗
                </button>
              </div>
            `).join("")
          : `
              <p>
                No destinations are available for those
                time and budget settings. Try changing
                your choices.
              </p>
            `
      }
    </div>
  `;

  panel.classList.remove("hidden");

  panel.scrollIntoView({
    behavior: "smooth",
    block: "nearest"
  });
}
