(() => {
    const videoModal = document.getElementById("videoModal");
    const guideVideo = document.getElementById("guideVideo");
    const videoPlaceholder = document.getElementById("videoPlaceholder");

    if (guideVideo?.dataset.src) {
        guideVideo.src = guideVideo.dataset.src;
        guideVideo.style.display = "block";
        if (videoPlaceholder) videoPlaceholder.style.display = "none";
    }

    function openVideoPrompt() {
        if (videoModal) videoModal.classList.add("open");
    }

    function dismissVideoPrompt() {
        if (guideVideo && !guideVideo.paused) guideVideo.pause();
        if (videoModal) videoModal.classList.remove("open");
    }

    const videoPromptBtn = document.getElementById("videoPromptBtn");
    const dismissVideoBtn = document.getElementById("dismissVideoBtn");
    const closeVideoX = document.getElementById("closeVideoX");

    if (videoPromptBtn) videoPromptBtn.addEventListener("click", openVideoPrompt);
    if (dismissVideoBtn) dismissVideoBtn.addEventListener("click", dismissVideoPrompt);
    if (closeVideoX) closeVideoX.addEventListener("click", dismissVideoPrompt);
    if (videoModal) {
        videoModal.addEventListener("click", (e) => {
            if (e.target === videoModal) dismissVideoPrompt();
        });
    }

    const helpBtn = document.getElementById("helpBtn");
    if (helpBtn) {
        helpBtn.addEventListener("click", () => {
            if (document.body.dataset.arMode) {
                openVideoPrompt();
                return;
            }
            const modal = document.getElementById("introModal");
            if (modal) modal.classList.remove("fade-out");
        });
    }

    const dockToggleBtn = document.getElementById("dockToggleBtn");
    const uiPanel = document.getElementById("ui-panel");
    const dockToggleArrow = document.getElementById("dockToggleArrow");
    if (dockToggleBtn && uiPanel) {
        dockToggleBtn.addEventListener("click", () => {
            const isMin = uiPanel.classList.toggle("minimized");
            if (dockToggleArrow) dockToggleArrow.textContent = isMin ? "▲" : "▼";
        });
    }
})();
