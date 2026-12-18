
const getElement = id => document.getElementById(id);

const form = getElement("travelSearchForm");

if (form) {
  const destination = getElement("tripDestination");
  const departure = getElement("tripDeparture");
  const returning = getElement("tripReturn");
  const travellers = getElement("tripTravellers");

  const result = getElement("travelSearchResult");
  const summaryTitle = getElement("tripSummaryTitle");
  const summaryDetails = getElement("tripSummaryDetails");

  function formatDate(value) {
    return new Date(value + "T12:00:00").toLocaleDateString(
      undefined,
      {
        day: "numeric",
        month: "long",
        year: "numeric"
      }
    );
  }

  function todayDate() {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  departure.min = todayDate();
  returning.min = todayDate();

  departure.addEventListener("change", () => {
    returning.min = departure.value || todayDate();

    if (
      returning.value &&
      returning.value < returning.min
    ) {
      returning.value = "";
    }
  });

  form.addEventListener("submit", event => {
    event.preventDefault();

    const place = destination.value.trim();
    const startDate = departure.value;
    const endDate = returning.value;
    const numberOfTravellers = Number(travellers.value);

    if (!place || !startDate || !endDate) {
      return;
    }

    if (endDate < startDate) {
      returning.setCustomValidity(
        "Your return date must be after your departure date."
      );
      returning.reportValidity();
      returning.setCustomValidity("");
      return;
    }

    const startCity =
      getElement("locationCity")?.value.trim() || "";

    const startCountry =
      getElement("locationCountry")?.value.trim() || "";

    const startingPoint = [startCity, startCountry]
      .filter(Boolean)
      .join(", ");

    const departureDate = new Date(startDate + "T12:00:00");
    const returnDate = new Date(endDate + "T12:00:00");

    const duration = Math.round(
      (returnDate - departureDate) / 86400000
    );

    summaryTitle.textContent = `Your journey to ${place}`;

    summaryDetails.textContent =
      `Starting location: ${startingPoint || "Not set"} | ` +
      `Departure: ${formatDate(startDate)} | ` +
      `Return: ${formatDate(endDate)} | ` +
      `Duration: ${duration} nights | ` +
      `Travellers: ${numberOfTravellers}`;

    result.hidden = false;

    result.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
  });
}
