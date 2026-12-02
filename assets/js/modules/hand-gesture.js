// Hand Gesture Module
const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 480;
// Distancia relativa entre los dedos índice para activar la captura
const GESTURE_DISTANCE_RATIO = 0.12;
const RELEASE_DISTANCE_RATIO = 0.18;
const GESTURE_HOLD_MS = 350;
// Margen de la foto capturada en píxeles
const PHOTO_FRAME = {
  horizontal: 24,
  top: 24,
  bottom: 64,
};

// UI creation and element references
function createHandGestureUI(container) {
  container.innerHTML = `
    <div class="hand-gesture-layout">
      <section class="hand-gesture-preview">
        <div class="hand-gesture-toolbar">
          <h3>Live Hand Tracking</h3>

          <span
            id="hand-gesture-status"
            class="model-status"
            aria-live="polite"
          >
            Loading model...
          </span>
        </div>

        <div
          id="hand-gesture-canvas"
          class="canvas-container"
        ></div>

        <p
          id="hand-gesture-message"
          class="classifier-message"
          aria-live="polite"
        >
          Initializing hand tracking...
        </p>
      </section>

      <section class="hand-gesture-information">
        <h3>Gesture Information</h3>

        <div class="result-card">
          <span class="result-label">Detected Hands</span>
          <strong id="hand-count">0</strong>
        </div>

        <div class="result-card">
          <span class="result-label">Index Distance</span>
          <strong id="hand-distance">--</strong>
        </div>

        <div class="result-card">
          <span class="result-label">Capture Status</span>
          <strong id="hand-capture-status">Waiting</strong>
        </div>

        <div class="result-card">
          <span class="result-label">Total Captures</span>
          <strong id="hand-capture-count">0</strong>
        </div>
      </section>
    </div>
  `;

  return {
    // Element references for the hand gesture module
    canvasContainer: container.querySelector("#hand-gesture-canvas"),
    status: container.querySelector("#hand-gesture-status"),
    message: container.querySelector("#hand-gesture-message"),
    handCount: container.querySelector("#hand-count"),
    distance: container.querySelector("#hand-distance"),
    captureStatus: container.querySelector("#hand-capture-status"),
    captureCount: container.querySelector("#hand-capture-count"),
  };
}

function createHandGestureSketch(elements) {
  // Variables to manage the hand tracking state
  let handPose = null;
  let video = null;

  let hands = [];
  let isDisposed = false;
  let isDetecting = false;

  let closeStartedAt = null;
  let hasCaptured = false;
  let totalCaptures = 0;

  const pendingObjectURLs = new Set();

  const sketch = (p) => {
    // p -> p5 instance
    p.setup = async () => {
      const canvas = p.createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
      canvas.parent(elements.canvasContainer);

      p.background(17, 27, 43);
      p.fill(148, 163, 184);
      p.textAlign(p.CENTER, p.CENTER);
      p.textSize(15);
      p.text("Loading HandPose...", p.width / 2, p.height / 2);

      try {
        elements.status.textContent = "Loading HandPose...";

        handPose = await ml5.handPose();

        if (isDisposed) {
          return;
        }

        elements.status.textContent = "Model ready";
        elements.status.classList.add("ready");

        elements.message.textContent =
          "HandPose loaded. Requesting webcam access...";

        video = p.createCapture(p.VIDEO);
        video.size(CANVAS_WIDTH, CANVAS_HEIGHT);
        video.hide();

        video.elt.addEventListener("loadeddata", handleVideoReady, {
          once: true,
        });

        video.elt.addEventListener("error", handleVideoError, {
          once: true,
        });

        if (video.elt.readyState >= 2) {
          handleVideoReady();
        }
      } catch (error) {
        if (isDisposed) {
          return;
        }

        console.error("HandPose initialization error:", error);

        elements.status.textContent = "Initialization error";
        elements.message.textContent =
          "Unable to initialize HandPose or access the webcam.";
      }
    };

    p.draw = () => {
      p.background(17, 27, 43);

      // !video?.elt muestra si la prop elt no existe
      if (!video?.elt || video.elt.readyState < 2) {
        return;
      }

      p.image(video, 0, 0, p.width, p.height);

      // indice de los dedos de ambas manos
      const indexTips = getIndexTips();

      // Si no hay dos dedos índice detectados, reiniciamos el estado de captura y mostramos un mensaje.
      if (indexTips.length !== 2) {
        closeStartedAt = null;

        if (hands.length < 2) {
          elements.distance.textContent = "--";
          elements.message.textContent = "Show both hands to the camera.";
        }

        return;
      }

      const [firstTip, secondTip] = indexTips;

      const distance = p.dist(firstTip.x, firstTip.y, secondTip.x, secondTip.y);

      drawGesture(firstTip, secondTip);

      elements.distance.textContent = `${Math.round(distance)} px`;

      handleGesture(distance);
    };

    function handleVideoReady() {
      if (isDisposed) {
        stopCamera();
        return;
      }

      if (isDetecting) {
        return;
      }

      handPose.detectStart(video, gotHands);
      isDetecting = true;

      elements.status.textContent = "Tracking active";
      elements.message.textContent =
        "Show both hands and bring your index fingertips close together.";
    }

    function handleVideoError(error) {
      if (isDisposed) {
        return;
      }

      console.error("Webcam error:", error);

      elements.status.textContent = "Camera error";
      elements.message.textContent =
        "Unable to access the webcam. Check camera permissions.";
    }

    function gotHands(results) {
      if (isDisposed) {
        return;
      }

      hands = Array.isArray(results) ? results : [];

      elements.handCount.textContent = String(hands.length);
    }

    function getIndexTips() {
      return hands
        .slice(0, 2)
        .map((hand) => hand.index_finger_tip)
        .filter(
          (tip) => tip && Number.isFinite(tip.x) && Number.isFinite(tip.y),
        );
    }

    function drawGesture(firstTip, secondTip) {
      p.push();

      p.stroke(56, 189, 248);
      p.strokeWeight(4);
      p.line(firstTip.x, firstTip.y, secondTip.x, secondTip.y);

      p.noStroke();
      p.fill(255, 255, 255);

      p.circle(firstTip.x, firstTip.y, 14);
      p.circle(secondTip.x, secondTip.y, 14);

      p.pop();
    }

    function handleGesture(distance) {
      const triggerDistance = CANVAS_WIDTH * GESTURE_DISTANCE_RATIO;
      const releaseDistance = CANVAS_WIDTH * RELEASE_DISTANCE_RATIO;

      if (hasCaptured) {
        if (distance >= releaseDistance) {
          hasCaptured = false;
          closeStartedAt = null;

          elements.captureStatus.textContent = "Ready";
          elements.message.textContent =
            "Gesture released. You can take another photo.";
        }

        return;
      }

      if (distance > triggerDistance) {
        closeStartedAt = null;

        elements.captureStatus.textContent = "Waiting";
        elements.message.textContent =
          "Bring both index fingertips closer together.";

        return;
      }

      if (closeStartedAt === null) {
        closeStartedAt = p.millis();

        elements.captureStatus.textContent = "Hold gesture";
        elements.message.textContent =
          "Keep your index fingertips close together...";
        return;
      }

      const elapsed = p.millis() - closeStartedAt;

      if (elapsed < GESTURE_HOLD_MS) {
        return;
      }

      hasCaptured = true;
      closeStartedAt = null;

      elements.captureStatus.textContent = "Capturing";
      elements.message.textContent =
        "Gesture recognized. Capturing your photo...";

      capturePhoto();
    }

    function capturePhoto() {
      if (isDisposed || !p.canvas) {
        return;
      }

      const sourceCanvas = p.canvas;
      const frame = PHOTO_FRAME;

      const photoCanvas = document.createElement("canvas");

      photoCanvas.width = sourceCanvas.width + frame.horizontal * 2;

      photoCanvas.height = sourceCanvas.height + frame.top + frame.bottom;

      const context = photoCanvas.getContext("2d");

      if (!context) {
        elements.captureStatus.textContent = "Capture failed";
        elements.message.textContent = "Unable to create the photo canvas.";
        return;
      }

      context.fillStyle = "#ffffff";

      context.fillRect(0, 0, photoCanvas.width, photoCanvas.height);

      context.drawImage(
        sourceCanvas,
        frame.horizontal,
        frame.top,
        sourceCanvas.width,
        sourceCanvas.height,
      );

      photoCanvas.toBlob((blob) => {
        if (isDisposed) {
          return;
        }

        if (!blob) {
          elements.captureStatus.textContent = "Capture failed";
          elements.message.textContent = "Unable to generate the PNG image.";
          return;
        }

        downloadPhoto(blob);
      }, "image/png");
    }

    function downloadPhoto(blob) {
      const objectURL = URL.createObjectURL(blob);

      pendingObjectURLs.add(objectURL);

      const link = document.createElement("a");

      link.href = objectURL;
      link.download = `visionlab-photo-${Date.now()}.png`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      totalCaptures += 1;

      elements.captureCount.textContent = String(totalCaptures);
      elements.captureStatus.textContent = "Captured";
      elements.message.textContent =
        "Photo captured successfully. Separate your fingers to capture again.";

      window.setTimeout(() => {
        URL.revokeObjectURL(objectURL);
        pendingObjectURLs.delete(objectURL);
      }, 1000);
    }

    p.destroySketch = () => {
      isDisposed = true;
      hands = [];

      if (isDetecting && handPose?.detectStop) {
        handPose.detectStop();
        isDetecting = false;
      }

      stopCamera();

      for (const objectURL of pendingObjectURLs) {
        URL.revokeObjectURL(objectURL);
      }

      pendingObjectURLs.clear();

      handPose = null;
    };

    function stopCamera() {
      if (!video) {
        return;
      }

      const stream = video.elt?.srcObject;

      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }

      video.remove();
      video = null;
    }
  };

  const sketchInstance = new p5(sketch);

  return {
    destroy() {
      sketchInstance.destroySketch();
      sketchInstance.remove();
    },
  };
}

function initHandGesture(container) {
  const elements = createHandGestureUI(container);
  const sketch = createHandGestureSketch(elements);

  return {
    destroy() {
      sketch.destroy();
    },
  };
}

export function registerHandGesture() {
  const container = document.querySelector("#workspace-content");

  let activeModule = null;

  document.addEventListener("visionlab:viewchange", (event) => {
    if (activeModule) {
      activeModule.destroy();
      activeModule = null;
    }

    if (event.detail.view === "hand-gesture") {
      activeModule = initHandGesture(container);
    }
  });
}
