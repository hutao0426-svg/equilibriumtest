// Star rating interaction
let selectedRating = 0;
const stars = document.querySelectorAll("#starRating .star-btn");
stars.forEach(star => {
    star.addEventListener("click", () => {
        selectedRating = parseInt(star.getAttribute("data-val"), 10);
        stars.forEach((s, i) => {
            s.classList.toggle("active", i < selectedRating);
        });
    });
});

document.getElementById("feedbackForm").addEventListener("submit", (e) => {
    e.preventDefault();

    const name = document.getElementById("nameInput").value.trim() || "Anonymous";
    const comment = document.getElementById("commentInput").value.trim();
    const rating = selectedRating;

    if (!comment && rating === 0) {
        alert("Please provide a rating or write some feedback before submitting.");
        return;
    }

    // Show success banner
    const banner = document.getElementById("successBanner");
    if (banner) {
        banner.style.display = "block";
        banner.scrollIntoView({ behavior: "smooth" });
    }

    // Hide empty state
    const emptyState = document.getElementById("emptyState");
    if (emptyState) emptyState.style.display = "none";

    // Add review card to feed
    const feed = document.getElementById("reviewsFeed");
    if (feed) {
        const starsStr = "★".repeat(rating) + "☆".repeat(5 - rating);
        const now = new Date();
        const timeStr = now.toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" })
            + " at " + now.toLocaleTimeString("en-MY", { hour: "2-digit", minute: "2-digit" });

        const card = document.createElement("div");
        card.className = "review-card";
        card.innerHTML = `
            <div class="review-card-header">
                <span class="review-card-name"></span>
                <span class="review-card-stars">${starsStr}</span>
            </div>
            <div class="review-card-time">${timeStr}</div>
        `;

        card.querySelector(".review-card-name").textContent = name;
        if (comment) {
            const reviewText = document.createElement("p");
            reviewText.className = "review-card-text";
            reviewText.textContent = comment;
            card.querySelector(".review-card-time").before(reviewText);
        }

        // Insert at top, after empty state div
        if (emptyState) {
            emptyState.insertAdjacentElement("afterend", card);
        } else {
            feed.prepend(card);
        }
    }

    // Reset form
    document.getElementById("nameInput").value = "";
    document.getElementById("commentInput").value = "";
    selectedRating = 0;
    stars.forEach(s => s.classList.remove("active"));
});
