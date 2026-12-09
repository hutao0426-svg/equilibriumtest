import { loadGLTF } from "./libs/loader.js";
import * as THREE from "./libs/three.js-r132/build/three.module.js";
import { bindArTracking } from "./ar-tracking.js";

export function initializeWorkplaceAr({
  name,
  avatarPath,
  thoughts,
  dialogueAudioMap = {},
  interactiveResponses,
  questionnaireQuestions,
  initialMood,
  thoughtMood,
  checkHint,
  summaryHeading,
  summaryItems,
  labPrompt,
  skyColor,
  action,
  orbs
}) {
  let currentAudio = null;
  let currentDialogue = "";
  let currentResponseObj = null;
  let isAudioMuted = false;
  let currentCategoryFilter = "all";

  let anchorGroup = null;
  let isTargetVisible = false;
  let isResponseLabUnlocked = false;
  let currentQuestionIndex = 0;
  let userScore = 0;
  let sceneHemiLight = null;
  let orbsGroup = null;
  let symptomOrbs = [];
  let unwindRing = null;
  let unwindProgress = 0;
  let isHoldingUnwind = false;
  let isAutoUnwinding = false;

  const bubble = document.getElementById("thoughtBubble");
  const dialogueCard = document.getElementById("dialogueCard");
  const speakerLabel = document.getElementById("speakerLabel");
  const avatarMoodPill = document.getElementById("avatarMoodPill");
  const soundwave = document.getElementById("soundwaveVisualizer");
  const dockHeaderTitle = document.getElementById("dockHeaderTitle");
  const questionnairePanel = document.getElementById("questionnairePanel");
  const responseLabArea = document.getElementById("responseLabArea");
  const choices = document.getElementById("choices");
  const impactPanel = document.getElementById("impactPanel");
  const impactText = document.getElementById("impactText");
  const infoPanel = document.getElementById("infoPanel");
  const trackingPill = document.getElementById("trackingPill");
  const trackingStatusText = document.getElementById("trackingStatusText");
  const soundToggleBtn = document.getElementById("soundToggleBtn");
  const resetViewBtn = document.getElementById("resetViewBtn");
  const nextThoughtBtnQuick = document.getElementById("nextThoughtBtnQuick");
  const responseFiltersRow = document.getElementById("responseFiltersRow");
  const reviewAssessmentBtn = document.getElementById("reviewAssessmentBtn");
  const arActionBar = document.getElementById("arActionBar");
  const arPrimaryActionBtn = document.getElementById("arPrimaryActionBtn");
  const arPrimaryActionLabel = document.getElementById("arPrimaryActionLabel");
  const breathCircleProgress = document.getElementById("breathCircleProgress");
  const orbProgressPill = document.getElementById("orbProgressPill");

  /* ----------------------------------------------------
     5. AUDIO & MALE VOICE SYNTHESIS
  ---------------------------------------------------- */
  let availableVoices = [];

  const loadVoices = () => {
    if ("speechSynthesis" in window) {
      availableVoices = window.speechSynthesis.getVoices();
    }
  };
  loadVoices();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  const getBestMaleVoice = () => {
    const voices = availableVoices.length > 0
      ? availableVoices
      : ("speechSynthesis" in window ? window.speechSynthesis.getVoices() : []);

    if (!voices || voices.length === 0) return null;

    const maleNames = ["david", "mark", "guy", "george", "christopher", "ryan", "james", "andrew", "brian", "male", "alex", "fred"];
    const matchedMale = voices.find(
      (v) => v.lang.startsWith("en") && maleNames.some((m) => v.name.toLowerCase().includes(m))
    );
    if (matchedMale) return matchedMale;

    const femaleNames = ["zira", "samantha", "hazel", "susan", "female", "jenny", "aria", "victoria", "karen", "heera", "catherine"];
    const nonFemale = voices.find(
      (v) => v.lang.startsWith("en") && !femaleNames.some((f) => v.name.toLowerCase().includes(f))
    );
    if (nonFemale) return nonFemale;

    return voices.find((v) => v.lang.startsWith("en")) || voices[0];
  };

  const stopDialogueAudio = () => {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (dialogueCard) dialogueCard.classList.remove("speaking");
    if (soundwave) soundwave.classList.remove("active");
  };

  const speakDialogue = (text) => {
    if (isAudioMuted || !("speechSynthesis" in window)) {
      stopDialogueAudio();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.94;
    utterance.pitch = 0.85;

    const maleVoice = getBestMaleVoice();
    if (maleVoice) utterance.voice = maleVoice;

    utterance.onend = () => {
      if (dialogueCard) dialogueCard.classList.remove("speaking");
      if (soundwave) soundwave.classList.remove("active");
    };

    utterance.onerror = () => {
      if (dialogueCard) dialogueCard.classList.remove("speaking");
      if (soundwave) soundwave.classList.remove("active");
    };

    window.speechSynthesis.speak(utterance);
  };

  const playDialogueAudio = (dialogueText) => {
    if (!dialogueText || isAudioMuted) return;

    stopDialogueAudio();

    if (dialogueCard) dialogueCard.classList.add("speaking");
    if (soundwave) soundwave.classList.add("active");

    const audioSrc = dialogueAudioMap[dialogueText];

    if (audioSrc) {
      const audio = new Audio(audioSrc);
      currentAudio = audio;

      audio.onended = () => {
        if (dialogueCard) dialogueCard.classList.remove("speaking");
        if (soundwave) soundwave.classList.remove("active");
        currentAudio = null;
      };

      audio.onerror = () => speakDialogue(dialogueText);

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => speakDialogue(dialogueText));
      }
    } else {
      speakDialogue(dialogueText);
    }
  };

  const setDialogue = (text, speaker = "Avatar Thought", mood = initialMood) => {
    currentDialogue = text;
    if (bubble) bubble.textContent = text;
    if (speakerLabel) speakerLabel.textContent = speaker;
    if (avatarMoodPill) avatarMoodPill.textContent = mood;
  };

  if (dialogueCard) {
    dialogueCard.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      if (currentDialogue) playDialogueAudio(currentDialogue);
    });
  }

  if (nextThoughtBtnQuick) {
    nextThoughtBtnQuick.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isResponseLabUnlocked) generateRandomThought();
    });
  }

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener("click", () => {
      isAudioMuted = !isAudioMuted;
      soundToggleBtn.textContent = isAudioMuted ? "🔇" : "🔊";
      soundToggleBtn.title = isAudioMuted ? "Unmute Audio" : "Mute Audio";
      if (isAudioMuted) {
        stopDialogueAudio();
      } else if (currentDialogue) {
        playDialogueAudio(currentDialogue);
      }
    });
  }

  if (resetViewBtn) {
    resetViewBtn.addEventListener("click", () => {
      if (arTracking.reposition()) return;
      if (anchorGroup) anchorGroup.rotation.set(0, 0, 0);
      if (infoPanel) infoPanel.textContent = "3D view reset.";
    });
  }

  const generateRandomThought = () => {
    stopDialogueAudio();
    resetSceneLighting();

    const thought = thoughts[Math.floor(Math.random() * thoughts.length)];
    setDialogue(thought, "Avatar Thought", thoughtMood);
    playDialogueAudio(thought);

    if (impactPanel) impactPanel.style.display = "none";
    if (responseLabArea) responseLabArea.style.display = "block";
    if (choices) choices.style.display = "flex";

    renderResponseChoices();
  };

  /* ----------------------------------------------------
     6. 3D LIGHTING
  ---------------------------------------------------- */
  const setupLighting = (scene) => {
    sceneHemiLight = new THREE.HemisphereLight(skyColor, 0x94a3b8, 1.0);
    scene.add(sceneHemiLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.4);
    dirLight.position.set(0, 2, 2);
    scene.add(dirLight);
  };

  const updateSceneLighting = (preset) => {
    if (!sceneHemiLight || !preset) return;
    sceneHemiLight.color.setHex(preset.sky);
    sceneHemiLight.groundColor.setHex(preset.ground);
    sceneHemiLight.intensity = preset.intensity;
  };

  const resetSceneLighting = () => {
    if (!sceneHemiLight) return;
    sceneHemiLight.color.setHex(skyColor);
    sceneHemiLight.groundColor.setHex(0x94a3b8);
    sceneHemiLight.intensity = 1.0;
  };

  /* ----------------------------------------------------
     6b. AR ORBS AND HOLD INTERACTION
  ---------------------------------------------------- */
  const updateOrbBadge = () => {
    if (!orbProgressPill) return;
    const cleared = symptomOrbs.filter((o) => o.userData.cleared).length;
    orbProgressPill.textContent = cleared === symptomOrbs.length ? `✓ ${cleared}/${symptomOrbs.length}` : `✨ ${cleared}/${symptomOrbs.length}`;
    orbProgressPill.classList.toggle("done", cleared === symptomOrbs.length);
  };

  const resetSymptomOrbs = () => {
    symptomOrbs.forEach((orb) => {
      orb.userData.cleared = false;
      orb.material.color.setHex(orb.userData.baseColor);
      orb.material.opacity = 0.88;
      orb.scale.set(1, 1, 1);
    });
    updateOrbBadge();
  };

  const createSymptomOrbs = (parentGroup) => {
    orbsGroup = new THREE.Group();
    symptomOrbs = orbs.items.map((item, idx) => {
      const geo = new THREE.SphereGeometry(0.055, 20, 20);
      const mat = new THREE.MeshBasicMaterial({
        color: item.color,
        transparent: true,
        opacity: 0.88
      });
      const orb = new THREE.Mesh(geo, mat);
      orb.position.set(...item.pos);

      const ringGeo = new THREE.RingGeometry(0.068, 0.08, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5
      });
      orb.add(new THREE.Mesh(ringGeo, ringMat));

      orb.userData = {
        index: idx,
        baseY: item.pos[1],
        baseColor: item.color,
        label: item.label,
        reply: item.reply,
        cleared: false
      };
      orbsGroup.add(orb);
      return orb;
    });
    parentGroup.add(orbsGroup);
    updateOrbBadge();
  };

  const createUnwindRing = (parentGroup) => {
    const geo = new THREE.TorusGeometry(0.28, 0.012, 12, 48);
    const mat = new THREE.MeshBasicMaterial({
      color: action.color,
      transparent: true,
      opacity: 0.0
    });
    unwindRing = new THREE.Mesh(geo, mat);
    unwindRing.rotation.x = Math.PI / 2;
    unwindRing.position.set(0, -0.25, 0);
    parentGroup.add(unwindRing);
  };

  const completeUnwindCycle = () => {
    isHoldingUnwind = false;
    isAutoUnwinding = false;
    unwindProgress = 0;
    if (breathCircleProgress) breathCircleProgress.style.strokeDashoffset = "220";
    if (arPrimaryActionBtn) arPrimaryActionBtn.classList.remove("holding");
    if (arPrimaryActionLabel) arPrimaryActionLabel.textContent = action.completedLabel;
    updateSceneLighting({ sky: action.skyColor, ground: 0x94a3b8, intensity: 1.25 });

    setDialogue(action.dialogue, action.speaker, action.mood);
    playDialogueAudio(action.dialogue);
  };

  if (arPrimaryActionBtn) {
    let pressStartTime = 0;

    const startHold = (e) => {
      e.preventDefault();
      pressStartTime = performance.now();
      isHoldingUnwind = true;
      isAutoUnwinding = false;
      arPrimaryActionBtn.classList.add("holding");
    };

    const endHold = () => {
      if (!isHoldingUnwind) return;
      const heldMs = performance.now() - pressStartTime;
      isHoldingUnwind = false;
      if (heldMs < 260 && unwindProgress < 1) {
        isAutoUnwinding = true;
      } else {
        arPrimaryActionBtn.classList.remove("holding");
      }
    };

    arPrimaryActionBtn.addEventListener("pointerdown", startHold);
    window.addEventListener("pointerup", endHold);
    window.addEventListener("pointercancel", endHold);
  }

  if (orbProgressPill) {
    orbProgressPill.addEventListener("click", () => {
      resetSymptomOrbs();
      if (infoPanel) infoPanel.textContent = orbs.hint;
    });
  }

  /* ----------------------------------------------------
     7. STEP 1: QUICK CHECK (3 TAPS)
  ---------------------------------------------------- */
  const startQuestionnaire = () => {
    stopDialogueAudio();
    resetSceneLighting();

    if (responseLabArea) responseLabArea.style.display = "none";
    if (impactPanel) impactPanel.style.display = "none";
    if (nextThoughtBtnQuick) nextThoughtBtnQuick.style.display = "none";

    if (dockHeaderTitle) dockHeaderTitle.textContent = "📋 Step 1: Quick Check";

    currentQuestionIndex = 0;
    userScore = 0;

    if (questionnairePanel) {
      questionnairePanel.style.display = "block";
      renderQuestion(0);
    }

    if (infoPanel) infoPanel.textContent = checkHint;
  };

  const renderQuestion = (index) => {
    if (index >= questionnaireQuestions.length) {
      renderQuestionnaireSummary();
      return;
    }

    const q = questionnaireQuestions[index];
    setDialogue(q.dialogue, `Check ${index + 1} of ${questionnaireQuestions.length}`, q.category);
    playDialogueAudio(q.dialogue);

    questionnairePanel.innerHTML = `
      <div class="question-heading">
        <span class="question-category">
          ${q.category}
        </span>
        <span class="question-progress">${index + 1} / ${questionnaireQuestions.length}</span>
      </div>

      <div class="question-prompt">
        ${q.question}
      </div>

      <div id="qOptionsList">
        ${q.options
          .map(
            (opt, i) => `
          <button class="q-opt-btn" data-index="${i}">
            <span>${opt.text}</span>
            <span class="q-opt-icon"></span>
          </button>
        `
          )
          .join("")}
      </div>

      <div id="qFeedbackArea">
        <div id="qExplanationText"></div>
        <button id="qNextBtn">
          ${index + 1 < questionnaireQuestions.length ? "Next →" : "Finish Check →"}
        </button>
      </div>
    `;

    const optButtons = questionnairePanel.querySelectorAll(".q-opt-btn");
    optButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const selectedIndex = parseInt(btn.getAttribute("data-index"), 10);
        handleQuestionChoice(index, selectedIndex, optButtons);
      });
    });
  };

  const handleQuestionChoice = (qIndex, selectedIndex, optButtons) => {
    const q = questionnaireQuestions[qIndex];
    const isCorrect = q.options[selectedIndex].correct;

    if (isCorrect) userScore++;

    optButtons.forEach((btn, i) => {
      btn.disabled = true;
      const iconSpan = btn.querySelector(".q-opt-icon");
      if (q.options[i].correct) {
        btn.classList.add("is-correct");
        if (iconSpan) iconSpan.textContent = "✓";
      } else if (i === selectedIndex && !isCorrect) {
        btn.classList.add("is-incorrect");
        if (iconSpan) iconSpan.textContent = "✗";
      }
    });

    const feedbackArea = document.getElementById("qFeedbackArea");
    const explanationText = document.getElementById("qExplanationText");

    if (feedbackArea && explanationText) {
      explanationText.innerHTML = `
        <strong class="question-feedback-label${isCorrect ? " is-correct" : ""}">${isCorrect ? "✓ Correct!" : "ℹ Note:"}</strong>
        <span class="question-explanation"> ${q.explanation}</span>
      `;
      feedbackArea.style.display = "block";
    }

    const nextBtn = document.getElementById("qNextBtn");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        currentQuestionIndex++;
        renderQuestion(currentQuestionIndex);
      });
    }
  };

  const renderQuestionnaireSummary = () => {
    questionnairePanel.innerHTML = `
      <div class="assessment-heading">
        <span class="assessment-status">
          CHECK COMPLETE
        </span>
        <span class="assessment-score">Score: ${userScore}/${questionnaireQuestions.length}</span>
      </div>

      <div class="assessment-traits">
        <strong>${summaryHeading} Spotted:</strong>
        <ul>
          ${summaryItems.map(item => `<li>${item}</li>`).join("")}
        </ul>
      </div>

      <button id="unlockResponseLabBtn">
        Go to Step 2: Response Lab →
      </button>
    `;

    const unlockBtn = document.getElementById("unlockResponseLabBtn");
    if (unlockBtn) {
      unlockBtn.addEventListener("click", () => {
        isResponseLabUnlocked = true;
        activateResponseLab();
      });
    }
  };

  /* ----------------------------------------------------
     8. STEP 2: RESPONSE LAB
  ---------------------------------------------------- */
  const activateResponseLab = () => {
    stopDialogueAudio();
    resetSceneLighting();

    if (dockHeaderTitle) dockHeaderTitle.textContent = "💬 Step 2: Response Lab";

    if (questionnairePanel) questionnairePanel.style.display = "none";
    if (impactPanel) impactPanel.style.display = "none";
    if (responseLabArea) responseLabArea.style.display = "block";
    if (choices) choices.style.display = "flex";
    if (nextThoughtBtnQuick) nextThoughtBtnQuick.style.display = "inline-flex";

    setDialogue(
      labPrompt,
      "Response Lab",
      "Ready"
    );

    renderResponseChoices();

    if (infoPanel) infoPanel.textContent = "Tap any card below.";
  };

  const renderResponseChoices = () => {
    if (!choices) return;

    const filtered = currentCategoryFilter === "all"
      ? interactiveResponses
      : interactiveResponses.filter((r) => r.category === currentCategoryFilter);

    choices.innerHTML = filtered
      .map(
        (resp) => `
        <div class="response-card ${resp.styleClass}" data-id="${resp.id}">
          <div class="card-header-row">
            <span class="card-title">${resp.icon} ${resp.title}</span>
            <span class="card-badge ${resp.badgeClass}">${resp.badge}</span>
          </div>
          <div class="card-quote">"${resp.userQuote}"</div>
        </div>
      `
      )
      .join("");

    choices.querySelectorAll(".response-card").forEach((card) => {
      card.addEventListener("click", () => {
        handleSelectResponse(card.getAttribute("data-id"));
      });
    });
  };

  const handleSelectResponse = (responseId) => {
    const resp = interactiveResponses.find((r) => r.id === responseId);
    if (!resp) return;

    currentResponseObj = resp;

    setDialogue(resp.avatarReply, `Avatar • ${resp.moodStatus}`, resp.moodStatus);
    playDialogueAudio(resp.avatarReply);

    if (resp.lighting) updateSceneLighting(resp.lighting);

    if (responseLabArea) responseLabArea.style.display = "none";
    if (impactPanel) {
      impactPanel.style.display = "block";

      const titleEl = document.getElementById("impactStrategyTitle");
      const badgeEl = document.getElementById("impactBadge");
      const reactionQuoteEl = document.getElementById("impactReactionQuote");

      if (titleEl) titleEl.innerHTML = `<span>${resp.icon}</span> ${resp.title}`;
      if (badgeEl) {
        badgeEl.className = `card-badge ${resp.badgeClass}`;
        badgeEl.textContent = resp.badge;
      }
      if (reactionQuoteEl) reactionQuoteEl.textContent = `"${resp.avatarReply}"`;

      const safetyBar = document.getElementById("safetyBar");
      const safetyPercent = document.getElementById("safetyPercent");
      const pressureBar = document.getElementById("pressureBar");
      const pressurePercent = document.getElementById("pressurePercent");

      if (safetyBar) safetyBar.style.width = "0%";
      if (pressureBar) pressureBar.style.width = "0%";

      setTimeout(() => {
        if (safetyBar) safetyBar.style.width = `${resp.safetyScore}%`;
        if (safetyPercent) safetyPercent.textContent = `${resp.safetyScore}%`;
        if (pressureBar) pressureBar.style.width = `${resp.pressureScore}%`;
        if (pressurePercent) pressurePercent.textContent = `${resp.pressureScore}%`;
      }, 40);

      if (impactText) {
        impactText.textContent = resp.impactBody;
      }
    }

    if (infoPanel) infoPanel.textContent = "Tap dialogue to replay voice.";
  };

  if (responseFiltersRow) {
    const pills = responseFiltersRow.querySelectorAll(".filter-pill");
    pills.forEach((pill) => {
      pill.addEventListener("click", () => {
        pills.forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        currentCategoryFilter = pill.getAttribute("data-filter");
        renderResponseChoices();
      });
    });
  }

  const returnBtn = document.getElementById("returnBtn");
  if (returnBtn) {
    returnBtn.addEventListener("click", () => {
      stopDialogueAudio();
      resetSceneLighting();

      if (impactPanel) impactPanel.style.display = "none";
      if (responseLabArea) responseLabArea.style.display = "block";
      if (choices) choices.style.display = "flex";

      setDialogue("Pick another reply to compare:", "Response Lab", "Ready");
      if (infoPanel) infoPanel.textContent = "Select a card to test.";
    });
  }

  const replayVoiceBtn = document.getElementById("replayVoiceBtn");
  if (replayVoiceBtn) {
    replayVoiceBtn.addEventListener("click", () => {
      if (currentResponseObj && currentResponseObj.avatarReply) {
        playDialogueAudio(currentResponseObj.avatarReply);
      }
    });
  }

  if (reviewAssessmentBtn) {
    reviewAssessmentBtn.addEventListener("click", () => {
      if (responseLabArea) responseLabArea.style.display = "none";
      if (impactPanel) impactPanel.style.display = "none";
      if (questionnairePanel) {
        questionnairePanel.style.display = "block";
        questionnairePanel.innerHTML = `
          <div class="assessment-heading">
            <span class="assessment-status">
              CHECK SUMMARY
            </span>
            <button id="closeReviewBtn">×</button>
          </div>

          <div class="assessment-traits">
            <strong>${summaryHeading}:</strong>
            <ul>
              ${summaryItems.map(item => `<li>${item}</li>`).join("")}
            </ul>
          </div>

          <button id="returnToLabBtn">
            ← Back to Response Lab
          </button>
        `;

        const closeReviewBtn = document.getElementById("closeReviewBtn");
        const returnToLabBtn = document.getElementById("returnToLabBtn");
        const backHandler = () => {
          questionnairePanel.style.display = "none";
          responseLabArea.style.display = "block";
        };
        if (closeReviewBtn) closeReviewBtn.addEventListener("click", backHandler);
        if (returnToLabBtn) returnToLabBtn.addEventListener("click", backHandler);
      }
    });
  }

  /* ----------------------------------------------------
     9. INITIALIZE MINDAR & 3D MODELS
  ---------------------------------------------------- */
  let mixer = null;
  const clock = new THREE.Clock();

  const loadAvatarModel = async (signal) => {
    const avatar = await loadGLTF(avatarPath);
    if (signal.aborted) return avatar;
    avatar.scene.scale.set(0.4, 0.4, 0.4);
    avatar.scene.position.set(0, -0.4, 0);
    avatar.scene.rotation.y = -Math.PI / 2;

    if (avatar.animations && avatar.animations.length > 0) {
      mixer = new THREE.AnimationMixer(avatar.scene);
      avatar.animations.forEach((clip) => {
        mixer.clipAction(clip).reset().play();
      });
    }

    avatar.scene.updateMatrixWorld(true);
    return avatar;
  };

  const loadCustomScene = async () => {
    const environment = await loadGLTF("./assets/scenes/bedroomwibu.glb");
    const scale = 0.2;
    environment.scene.scale.set(scale, scale, scale);
    environment.scene.position.set(0, -0.4, -0.5);
    environment.scene.rotation.y = -Math.PI;

    environment.scene.updateMatrixWorld(true);
    return environment;
  };

  const setupAnchor = (tracking, avatarModel, sceneModel) => {
    const anchor = tracking.addAnchor(0);
    anchorGroup = anchor.group;

    anchor.group.add(sceneModel.scene);
    anchor.group.add(avatarModel.scene);
    createSymptomOrbs(anchor.group);
    createUnwindRing(anchor.group);

    anchor.onTargetFound = () => {
      avatarModel.scene.visible = true;
      sceneModel.scene.visible = true;
      if (orbsGroup) orbsGroup.visible = true;
      if (arActionBar) arActionBar.style.display = "flex";
      isTargetVisible = true;

      if (trackingPill) trackingPill.classList.add("active");
      if (trackingStatusText) trackingStatusText.textContent = tracking.mode === "surface" ? "Scene placed" : "Marker Active";

      if (!isResponseLabUnlocked) {
        startQuestionnaire();
      } else {
        activateResponseLab();
      }
    };

    anchor.onTargetLost = () => {
      avatarModel.scene.visible = false;
      sceneModel.scene.visible = false;
      if (orbsGroup) orbsGroup.visible = false;
      if (arActionBar) arActionBar.style.display = "none";
      isTargetVisible = false;

      if (trackingPill) trackingPill.classList.remove("active");
      if (trackingStatusText) trackingStatusText.textContent = "Find marker";

      stopDialogueAudio();

      if (bubble) bubble.textContent = "Point camera at marker to continue.";
      if (speakerLabel) speakerLabel.textContent = "System";
      if (avatarMoodPill) avatarMoodPill.textContent = "Standby";
      if (infoPanel) infoPanel.textContent = "Point camera at marker.";
    };
  };

  /* ----------------------------------------------------
     10. TOUCH & ROTATION CONTROLS
  ---------------------------------------------------- */
  const enableTouchControls = ({ camera, renderer, mode, signal }) => {
    let isDragging = false;
    let activePointerId = null;
    let previousPosition = { x: 0, y: 0 };
    let dragDistance = 0;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const DRAG_THRESHOLD = 8;
    const ROTATION_SPEED = 0.005;

    window.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0) return;

      if (
        event.target instanceof Element &&
        event.target.closest(
          "button, input, textarea, select, a, #thoughtBubble, #dialogueCard, #impactPanel, #questionnairePanel, #topNav, #introModal, #videoModal, #arActionBar, .ar-hold-circle, .response-card, .filter-pill, #ui-panel, #responseLabArea"
        )
      ) {
        return;
      }

      isDragging = true;
      activePointerId = event.pointerId;
      dragDistance = 0;
      previousPosition = { x: event.clientX, y: event.clientY };
    }, { signal });

    window.addEventListener("pointermove", (event) => {
      if (!isDragging || event.pointerId !== activePointerId) return;

      const deltaX = event.clientX - previousPosition.x;
      const deltaY = event.clientY - previousPosition.y;

      dragDistance += Math.hypot(deltaX, deltaY);

      if (dragDistance >= DRAG_THRESHOLD && anchorGroup) {
        anchorGroup.rotation.y += deltaX * ROTATION_SPEED;
        if (mode === "image") anchorGroup.rotation.x += deltaY * ROTATION_SPEED;
      }

      previousPosition = { x: event.clientX, y: event.clientY };
    }, { signal });

    window.addEventListener("pointerup", (event) => {
      if (!isDragging || event.pointerId !== activePointerId) return;

      isDragging = false;
      activePointerId = null;

      if (dragDistance >= DRAG_THRESHOLD || !isTargetVisible) return;

      // Check if user tapped one of a floating AR orb
      if (camera && symptomOrbs.length > 0) {
        pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
        pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
        const viewCamera = renderer.xr?.isPresenting ? renderer.xr.getCamera().cameras[0] : camera;
        if (!viewCamera) return;
        raycaster.setFromCamera(pointer, viewCamera);
        const orbHits = raycaster.intersectObjects(symptomOrbs, false);
        if (orbHits.length > 0) {
          const hitOrb = orbHits[0].object;
          hitOrb.userData.cleared = true;
          hitOrb.material.color.setHex(0x34d399);
          hitOrb.material.opacity = 0.95;
          hitOrb.scale.set(0.75, 0.75, 0.75);
          updateOrbBadge();

          setDialogue(hitOrb.userData.reply, `Orb • ${hitOrb.userData.label}`, orbs.mood);
          playDialogueAudio(hitOrb.userData.reply);

          const clearedCount = symptomOrbs.filter((o) => o.userData.cleared).length;
          if (clearedCount === symptomOrbs.length) {
            updateSceneLighting({ sky: action.skyColor, ground: 0x94a3b8, intensity: 1.25 });
            if (infoPanel) infoPanel.textContent = orbs.completed;
          } else if (infoPanel) {
            infoPanel.textContent = `${orbs.tappedLabel} "${hitOrb.userData.label}" (${clearedCount}/${symptomOrbs.length}).`;
          }
          return;
        }
      }

      if (!isResponseLabUnlocked) {
        if (currentDialogue) playDialogueAudio(currentDialogue);
        return;
      }

      if (impactPanel && impactPanel.style.display === "block") return;

      generateRandomThought();
    }, { signal });

    window.addEventListener("pointercancel", () => {
      isDragging = false;
      activePointerId = null;
      dragDistance = 0;
    }, { signal });

    window.addEventListener("blur", () => {
      isDragging = false;
      activePointerId = null;
      dragDistance = 0;
    }, { signal });
  };

  /* ----------------------------------------------------
     11. INITIALIZATION
  ---------------------------------------------------- */
  const startApp = async (tracking) => {
    const { renderer, scene, camera, signal } = tracking;

    renderer.setClearAlpha(0);
    setupLighting(scene);

    const [avatar, customScene] = await Promise.all([
      loadAvatarModel(signal),
      loadCustomScene()
    ]);

    if (signal.aborted) return;
    setupAnchor(tracking, avatar, customScene);
    enableTouchControls(tracking);

    await tracking.start();
    if (signal.aborted) return;
    clock.start();

    renderer.setAnimationLoop((time, frame) => {
      tracking.update?.(time, frame);
      const delta = clock.getDelta();
      const elapsed = clock.elapsedTime;
      if (mixer) mixer.update(delta);

      symptomOrbs.forEach((orb, idx) => {
        orb.position.y = orb.userData.baseY + Math.sin(elapsed * 2.5 + idx * 1.8) * 0.022;
        orb.rotation.y += delta * 1.0;
      });

      if (isHoldingUnwind || isAutoUnwinding) {
        unwindProgress = Math.min(1, unwindProgress + delta / 3.0);
        if (breathCircleProgress) {
          breathCircleProgress.style.strokeDashoffset = (220 * (1 - unwindProgress)).toFixed(1);
        }
        if (arPrimaryActionLabel) {
          arPrimaryActionLabel.textContent = unwindProgress < 0.6 ? "Relax..." : "Let Go...";
        }
        if (unwindRing) {
          const s = 0.75 + unwindProgress * 0.65;
          unwindRing.scale.set(s, s, 1);
          unwindRing.material.opacity = 0.75;
        }
        if (unwindProgress >= 1) {
          completeUnwindCycle();
        }
      } else if (unwindProgress > 0) {
        unwindProgress = Math.max(0, unwindProgress - delta * 1.8);
        if (breathCircleProgress) {
          breathCircleProgress.style.strokeDashoffset = (220 * (1 - unwindProgress)).toFixed(1);
        }
        if (unwindRing) {
          const s = 0.75 + unwindProgress * 0.65;
          unwindRing.scale.set(s, s, 1);
          unwindRing.material.opacity = unwindProgress * 0.7;
        }
        if (unwindProgress === 0 && arPrimaryActionLabel) {
          arPrimaryActionLabel.textContent = "Hold";
        }
      } else if (unwindRing) {
        unwindRing.material.opacity = Math.max(0, unwindRing.material.opacity - delta * 1.5);
      }

      renderer.render(scene, camera);
    });
  };

  const arTracking = bindArTracking(startApp, () => {
    clock.stop();
    stopDialogueAudio();
    isTargetVisible = false;
    anchorGroup = null;
    mixer?.stopAllAction();
    mixer = null;
    sceneHemiLight = null;
    orbsGroup = null;
    symptomOrbs = [];
    unwindRing = null;
    isHoldingUnwind = false;
    isAutoUnwinding = false;
    unwindProgress = 0;
    if (breathCircleProgress) breathCircleProgress.style.strokeDashoffset = "220";
    if (arPrimaryActionBtn) arPrimaryActionBtn.classList.remove("holding");
    if (arPrimaryActionLabel) arPrimaryActionLabel.textContent = "Hold";
    if (arActionBar) arActionBar.style.display = "none";
    if (questionnairePanel) questionnairePanel.style.display = "none";
    if (impactPanel) impactPanel.style.display = "none";
    if (responseLabArea) responseLabArea.style.display = "none";
    if (bubble) bubble.textContent = "Start AR to place the scene.";
  });
}
