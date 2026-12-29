
/* =========================================
   ANYWHERE — FLIGHT SEARCH
   Cloudflare Worker + Duffel API
========================================= */

const getElement = id => document.getElementById(id);

const form = getElement("travelSearchForm");

const FLIGHT_API =
  "https://damp-sea-2f57.omohdaniel93.workers.dev";

if (form) {
  const destination = getElement("tripDestination");
  const departure = getElement("tripDeparture");
  const returning = getElement("tripReturn");
  const travellers = getElement("tripTravellers");

  const originAirport = getElement("tripOriginAirport");
  const destinationAirport = getElement("tripDestinationAirport");

  const result = getElement("travelSearchResult");
  const summaryTitle = getElement("tripSummaryTitle");
  const summaryDetails = getElement("tripSummaryDetails");

  const messageBox = getElement("flightSearchMessage");
  const offersContainer = getElement("flightOffers");

  const submitButton = form.querySelector('[type="submit"]');

  let searching = false;

  /* =========================================
     DATE FUNCTIONS
  ========================================= */

  function todayDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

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

  /* =========================================
     STARTING LOCATION
  ========================================= */

  function getStartingLocation() {
    const city = getElement("locationCity")?.value.trim() || "";
    const country = getElement("locationCountry")?.value.trim() || "";

    return [city, country].filter(Boolean).join(", ");
  }

  function updateOriginHint() {
    const location = getStartingLocation();

    if (originAirport && location) {
      originAirport.title =
        `Your saved starting location is ${location}. Enter the IATA airport code for your departure airport.`;
    }
  }

  updateOriginHint();

  getElement("locationCity")?.addEventListener(
    "change",
    updateOriginHint
  );

  getElement("locationCountry")?.addEventListener(
    "change",
    updateOriginHint
  );

  /* =========================================
     MESSAGE FUNCTIONS
  ========================================= */

  function showMessage(message, error = false) {
    if (!messageBox) return;

    messageBox.textContent = message;
    messageBox.hidden = false;

    messageBox.style.color = error ? "#b42318" : "";
  }

  function clearMessage() {
    if (!messageBox) return;

    messageBox.textContent = "";
    messageBox.hidden = true;
    messageBox.style.color = "";
  }

  /* =========================================
     SAFE ELEMENT CREATION
  ========================================= */

  function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined) {
      element.textContent = text;
    }

    return element;
  }

  /* =========================================
     DISPLAY FLIGHT OFFERS
  ========================================= */

  function displayOffers(offers, testMode = false) {
    if (!offersContainer) return;

    offersContainer.replaceChildren();

    if (!Array.isArray(offers) || offers.length === 0) {
      offersContainer.appendChild(
        createElement(
          "p",
          "flight-empty",
          "No flight offers were found for these travel dates. Try different dates or airports."
        )
      );

      return;
    }

    offers.forEach(offer => {
      const card = createElement("article", "flight-offer-card");

      if (testMode) {
        card.appendChild(
          createElement(
            "p",
            "flight-test-label",
            "TEST OFFER — NOT BOOKABLE"
          )
        );
      }

      const currency = offer.total_currency || "";
      const amount = offer.total_amount || "";

      card.appendChild(
        createElement(
          "h3",
          "flight-price",
          amount
            ? `${currency} ${amount}`.trim()
            : "Price unavailable"
        )
      );

      const slices = Array.isArray(offer.slices)
        ? offer.slices
        : [];

      slices.forEach((slice, index) => {
        const direction = index === 0
          ? "Outbound journey"
          : "Return journey";

        card.appendChild(
          createElement("h4", "flight-direction", direction)
        );

        const segments = Array.isArray(slice.segments)
          ? slice.segments
          : [];

        segments.forEach(segment => {
          const airline =
            segment.marketing_carrier?.name ||
            segment.operating_carrier?.name ||
            "Airline unavailable";

          const flightNumber =
            segment.marketing_carrier_flight_number || "";

          const from = segment.origin?.iata_code || "Unknown";
          const to = segment.destination?.iata_code || "Unknown";

          card.appendChild(
            createElement(
              "p",
              "flight-route",
              `${from} → ${to}`
            )
          );

          card.appendChild(
            createElement(
              "p",
              "flight-airline",
              `${airline} ${flightNumber}`.trim()
            )
          );

          const departureTime = segment.departing_at
            ? new Date(segment.departing_at).toLocaleString()
            : "Unavailable";

          const arrivalTime = segment.arriving_at
            ? new Date(segment.arriving_at).toLocaleString()
            : "Unavailable";

          card.appendChild(
            createElement(
              "p",
              "flight-times",
              `Departure: ${departureTime} | Arrival: ${arrivalTime}`
            )
          );
        });
      });

      offersContainer.appendChild(card);
    });
  }

  /* =========================================
     INITIAL DATE SETTINGS
  ========================================= */

  if (departure && returning) {
    departure.min = todayDate();
    returning.min = todayDate();

    departure.addEventListener("change", () => {
      returning.min = departure.value || todayDate();

      if (
        returning.value &&
        returning.value <= departure.value
      ) {
        returning.value = "";
      }
    });
  }

  /* =========================================
     AIRPORT CODE FORMATTING
  ========================================= */

  [originAirport, destinationAirport].forEach(input => {
    if (!input) return;

    input.maxLength = 3;

    input.addEventListener("input", () => {
      input.value = input.value
        .toUpperCase()
        .replace(/[^A-Z]/g, "")
        .slice(0, 3);
    });
  });

  /* =========================================
     FLIGHT SEARCH
  ========================================= */

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (searching) return;

    clearMessage();

    if (
      !destination ||
      !departure ||
      !returning ||
      !travellers ||
      !originAirport ||
      !destinationAirport
    ) {
      showMessage(
        "Some travel form fields are missing. Please check index.html.",
        true
      );

      return;
    }

    const place = destination.value.trim();
    const startDate = departure.value;
    const endDate = returning.value;

    const fromCode = originAirport.value.trim().toUpperCase();
    const toCode = destinationAirport.value.trim().toUpperCase();

    const passengerCount = Number(travellers.value);

    if (
      !place ||
      !startDate ||
      !endDate ||
      !fromCode ||
      !toCode
    ) {
      showMessage("Please complete all travel details.", true);
      return;
    }

    if (
      !/^[A-Z]{3}$/.test(fromCode) ||
      !/^[A-Z]{3}$/.test(toCode)
    ) {
      showMessage(
        "Airport codes must contain exactly three letters.",
        true
      );

      return;
    }

    if (fromCode === toCode) {
      showMessage(
        "Departure and destination airports must be different.",
        true
      );

      return;
    }

    if (startDate < todayDate()) {
      showMessage(
        "Your departure date cannot be in the past.",
        true
      );

      return;
    }

    if (endDate <= startDate) {
      showMessage(
        "Your return date must be after your departure date.",
        true
      );

      return;
    }

    if (
      !Number.isInteger(passengerCount) ||
      passengerCount < 1 ||
      passengerCount > 9
    ) {
      showMessage(
        "Enter a traveller count between 1 and 9.",
        true
      );

      return;
    }

    /* =====================================
       TRIP SUMMARY
    ===================================== */

    const duration = Math.round(
      (
        new Date(endDate + "T12:00:00") -
        new Date(startDate + "T12:00:00")
      ) / 86400000
    );

    const startingLocation = getStartingLocation();

    if (summaryTitle) {
      summaryTitle.textContent = `Your journey to ${place}`;
    }

    if (summaryDetails) {
      summaryDetails.textContent =
        `Starting location: ${startingLocation || "Not provided"} | ` +
        `Airport route: ${fromCode} → ${toCode} | ` +
        `Departure: ${formatDate(startDate)} | ` +
        `Return: ${formatDate(endDate)} | ` +
        `Duration: ${duration} nights | ` +
        `Travellers: ${passengerCount}`;
    }

    if (result) {
      result.hidden = false;
    }

    /* =====================================
       LOADING STATE
    ===================================== */

    searching = true;

    const originalButtonText = submitButton
      ? submitButton.textContent
      : "";

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Searching flights...";
    }

    if (offersContainer) {
      offersContainer.replaceChildren(
        createElement(
          "p",
          "flight-loading",
          "Searching available flight offers..."
        )
      );
    }

    /* =====================================
       SEND REQUEST TO CLOUDFLARE WORKER
    ===================================== */

    try {
      const response = await fetch(FLIGHT_API, {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          originAirport: fromCode,
          destinationAirport: toCode,
          departureDate: startDate,
          returnDate: endDate,
          passengers: passengerCount
        })
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error(
          "The flight service returned an invalid response."
        );
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.error ||
          "Flight search could not be completed."
        );
      }

      const offers = data.data?.offers || [];

      const testMode =
        data.mode === "test" ||
        data.data?.mode === "test";

      displayOffers(offers, testMode);

      if (offers.length > 0 && testMode) {
        showMessage(
          `Retrieved ${offers.length} test flight offer(s). These are not live bookable flights.`
        );
      } else if (offers.length > 0) {
        showMessage(
          `Retrieved ${offers.length} flight offer(s). Check the provider's booking conditions before proceeding.`
        );
      } else {
        showMessage(
          "Search completed, but no flight offers were returned."
        );
      }

    } catch (error) {
      console.error("ANYWHERE flight search:", error);

      if (offersContainer) {
        offersContainer.replaceChildren();
      }

      showMessage(
        error.message ||
        "Unable to connect to the flight search service. Please try again.",
        true
      );

    } finally {
      searching = false;

      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalButtonText;
      }

      result?.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    }
  });
}
