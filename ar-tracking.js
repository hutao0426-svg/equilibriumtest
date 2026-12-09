import * as THREE from "./libs/three.js-r132/build/three.module.js";

const surfaceHint = "Point your camera at a flat floor or tabletop and move slowly.";
const imageHint = "Point your camera at the Depression image marker.";

async function openSurfaceTracking(signal, onEnd, showPlacement) {
  if (!window.isSecureContext || !navigator.xr) {
    throw new Error("Surface tracking needs HTTPS and a WebXR-capable browser and device.");
  }

  let session;
  try {
    session = await navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test", "dom-overlay"],
      domOverlay: { root: document.body }
    });
  } catch (error) {
    if (error.name === "NotSupportedError") {
      throw new Error("This browser or device does not support surface tracking with WebXR. Try Chrome on an ARCore-compatible Android device.");
    }
    throw new Error("AR could not start. Allow camera access and try again.", { cause: error });
  }

  let renderer;
  let hitSource;
  let reticle;
  const dispose = () => {
    renderer?.setAnimationLoop(null);
    renderer?.dispose();
    reticle?.geometry.dispose();
    reticle?.material.dispose();
  };
  const handleEnd = () => {
    queueMicrotask(dispose);
    onEnd();
  };
  session.addEventListener("end", handleEnd, { once: true });

  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType("local");
    await renderer.xr.setSession(session);

    const referenceSpace = renderer.xr.getReferenceSpace();
    const viewerSpace = await session.requestReferenceSpace("viewer");
    hitSource = await session.requestHitTestSource({ space: viewerSpace });
    if (signal.aborted) {
      hitSource.cancel();
      throw new Error("AR session ended.");
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const placement = new THREE.Group();
    const content = new THREE.Group();
    // The existing models place the floor 0.4 units below the image anchor.
    content.position.y = 0.4;
    placement.add(content);
    placement.visible = false;
    scene.add(placement);

    const ring = new THREE.RingGeometry(0.065, 0.075, 32);
    ring.rotateX(-Math.PI / 2);
    reticle = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    reticle.visible = false;
    scene.add(reticle);

    const anchor = { group: content, onTargetFound: null };
    const candidate = new THREE.Vector3();
    const hitPoint = new THREE.Vector3();
    let seeking = true;
    let stableSince = null;

    function resetPlacement() {
      seeking = true;
      stableSince = null;
      showPlacement(surfaceHint);
    }

    function update(time, frame) {
      if (!seeking || !frame) return;

      let flatHit;
      for (const result of frame.getHitTestResults(hitSource)) {
        const pose = result.getPose(referenceSpace);
        // The hit pose's Y axis is the surface normal.
        if (pose && pose.transform.matrix[5] >= 0.9) {
          flatHit = pose.transform.position;
          break;
        }
      }

      reticle.visible = Boolean(flatHit);
      if (!flatHit) {
        stableSince = null;
        return;
      }

      hitPoint.set(flatHit.x, flatHit.y, flatHit.z);
      reticle.position.copy(hitPoint);
      reticle.position.y += 0.003;

      if (stableSince === null || candidate.distanceToSquared(hitPoint) > 0.01) {
        candidate.copy(hitPoint);
        stableSince = time;
        return;
      }
      if (time - stableSince < 450) return;

      const viewer = frame.getViewerPose(referenceSpace)?.transform.position;
      if (!viewer) return;
      const firstPlacement = !placement.visible;
      placement.position.copy(hitPoint);
      // The avatars already turn 90 degrees within the scene.
      placement.rotation.y = Math.atan2(viewer.x - hitPoint.x, viewer.z - hitPoint.z) + Math.PI / 2;
      content.rotation.set(0, 0, 0);
      placement.visible = true;
      reticle.visible = false;
      seeking = false;
      showPlacement("");
      if (firstPlacement) anchor.onTargetFound?.();
    }

    return {
      mode: "surface",
      signal,
      renderer,
      scene,
      camera,
      addAnchor: () => anchor,
      update,
      resetPlacement,
      start: resetPlacement,
      async stop() {
        if (signal.aborted) return;
        hitSource.cancel();
        await session.end();
      }
    };
  } catch (error) {
    if (!signal.aborted) {
      session.removeEventListener("end", handleEnd);
      await session.end().catch(() => {});
      dispose();
    }
    throw error;
  }
}

function openImageTracking(signal) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Image tracking needs camera access on a secure connection.");
  }

  const layer = document.createElement("div");
  layer.className = "ar-image-layer";
  document.body.prepend(layer);
  let tracker;
  try {
    tracker = new window.MINDAR.IMAGE.MindARThree({
      container: layer,
      imageTargetSrc: "./assets/depression.mind",
      uiLoading: "no",
      uiScanning: "no",
      uiError: "no"
    });
  } catch (error) {
    layer.remove();
    throw error;
  }
  return {
    mode: "image",
    signal,
    renderer: tracker.renderer,
    scene: tracker.scene,
    camera: tracker.camera,
    addAnchor: index => tracker.addAnchor(index),
    async start() {
      try {
        await tracker.start();
      } catch (error) {
        throw new Error("The camera or image tracker could not start. Allow camera access and try again.", { cause: error });
      }
    },
    async stop() {
      tracker.renderer.setAnimationLoop(null);
      tracker.controller?.stopProcessVideo();
      tracker.video?.srcObject?.getTracks().forEach(track => track.stop());
      tracker.video = null;
      tracker.renderer.dispose();
      layer.remove();
    }
  };
}

export function bindArTracking(startApp, resetApp) {
  const buttons = [...document.querySelectorAll("[data-ar-mode]")];
  const intro = document.getElementById("introModal");
  const startStatus = document.getElementById("arStartStatus");
  const placementStatus = document.getElementById("arPlacementStatus");
  const trackingPill = document.getElementById("trackingPill");
  const trackingLabel = document.getElementById("trackingStatusText");
  const exitButton = document.getElementById("exitArBtn");
  const resetButton = document.getElementById("resetViewBtn");
  let activeRun;

  const showPlacement = message => {
    placementStatus.textContent = message;
    placementStatus.hidden = !message;
    trackingLabel.textContent = message ? "Find surface" : "Scene placed";
    trackingPill.classList.toggle("active", !message);
  };

  const finish = (run, message = "") => {
    if (activeRun !== run) return;
    run.controller.abort();
    resetApp();
    delete document.body.dataset.arMode;
    placementStatus.hidden = true;
    exitButton.hidden = true;
    trackingLabel.textContent = "AR ready";
    trackingPill.classList.remove("active");
    document.getElementById("videoModal").classList.remove("open");
    document.getElementById("guideVideo")?.pause();
    intro.inert = false;
    intro.classList.remove("fade-out");
    buttons.forEach(button => { button.disabled = false; });
    startStatus.textContent = message;
    activeRun = null;
  };

  buttons.forEach(button => {
    button.addEventListener("click", async () => {
      if (activeRun) return;
      const mode = button.dataset.arMode;
      const run = { controller: new AbortController() };
      activeRun = run;
      const { signal } = run.controller;
      buttons.forEach(option => { option.disabled = true; });
      startStatus.textContent = "Starting AR and loading the scene...";
      document.body.dataset.arMode = mode;

      try {
        run.tracking = mode === "image"
          ? openImageTracking(signal)
          : await openSurfaceTracking(signal, () => finish(run), showPlacement);
        if (signal.aborted) return;
        await startApp(run.tracking);
        if (signal.aborted) return;

        if (mode === "image" && trackingLabel.textContent !== "Marker Active") {
          trackingLabel.textContent = "Find marker";
          document.getElementById("infoPanel").textContent = imageHint;
        }
        resetButton.title = mode === "surface" ? "Reposition scene" : "Reset 3D scene view";
        resetButton.setAttribute("aria-label", resetButton.title);
        exitButton.hidden = false;
        if (mode === "image") document.getElementById("videoModal").classList.add("open");
        startStatus.textContent = "";
        intro.inert = true;
        intro.classList.add("fade-out");
      } catch (error) {
        if (signal.aborted) return;
        console.error("Could not start AR:", error);
        const stopping = run.tracking?.stop();
        finish(run, error?.message || "The AR scene could not load. Try again.");
        await stopping?.catch(stopError => console.error("Could not close AR:", stopError));
      }
    });
  });

  exitButton.addEventListener("click", () => {
    if (activeRun?.tracking?.mode === "image") {
      // Reloading also releases MindAR's camera, worker, and window listeners.
      window.location.reload();
    } else {
      activeRun?.tracking?.stop().catch(error => console.error("Could not exit AR:", error));
    }
  });

  return {
    reposition() {
      const resetPlacement = activeRun?.tracking?.resetPlacement;
      if (!resetPlacement) return false;
      resetPlacement();
      return true;
    }
  };
}
