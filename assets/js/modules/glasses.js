const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 480;

const FACE_MESH_OPTIONS = {
  maxFaces: 1,
  refineLandmarks: false,
  flipHorizontal: false,
};

const EYE_CORNERS = {
  left: [33, 133],
  right: [263, 362],
};

const LENS_SCALE = 1.45;

function createGlassesUI(container) {
  container.innerHTML = `
    <div class="glasses-layout">
      <section class="glasses-preview">
        <div class="glasses-toolbar">
          <h3>Live Glasses Filter</h3>
          <span
            id="glasses-status"
            class="model-status"
            aria-live="polite"
          >
            Loading model...
          </span>
        </div>

        <div
          id="glasses-canvas"
          class="canvas-container"
        ></div>

        <div class="glasses-controls">
          <span>Glasses Filter</span>

          <div
            class="glasses-filter-buttons"
            role="group"
            aria-label="Glasses filter controls"
          >
            <button
              type="button"
              class="glasses-filter-button active"
              data-enabled="true"
              aria-pressed="true"
              disabled
            >
              On
            </button>

            <button
              type="button"
              class="glasses-filter-button"
              data-enabled="false"
              aria-pressed="false"
              disabled
            >
              Off
            </button>
          </div>
        </div>

        <p
          id="glasses-message"
          class="classifier-message"
          aria-live="polite"
        >
          Initializing glasses filter...
        </p>
      </section>

      <section class="glasses-information">
        <h3>Detection Information</h3>

        <div class="result-card">
          <span class="result-label">Detected Faces</span>
          <strong id="glasses-face-count">0</strong>
        </div>

        <div class="result-card">
          <span class="result-label">Filter Status</span>
          <strong id="glasses-filter-status">On</strong>
        </div>

        <div class="result-card">
          <span class="result-label">Detected Eyes</span>
          <strong id="glasses-eye-count">0</strong>
        </div>
      </section>
    </div>
  `;

  return {
    canvasContainer: container.querySelector("#glasses-canvas"),
    status: container.querySelector("#glasses-status"),
    message: container.querySelector("#glasses-message"),
    faceCount: container.querySelector("#glasses-face-count"),
    filterStatus: container.querySelector("#glasses-filter-status"),
    eyeCount: container.querySelector("#glasses-eye-count"),
    filterButtons: container.querySelectorAll(".glasses-filter-button"),
  };
}

function createGlassesSketch(elements) {
  let faceMesh = null;
  let video = null;

  let faces = [];
  let isFilterEnabled = true;
  let isDisposed = false;
  let isDetecting = false;
  let isCameraReady = false;

  const sketch = (p) => {
    p.setup = async () => {
      const canvas = p.createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
      canvas.parent(elements.canvasContainer);

      p.background(17, 27, 43);
      p.fill(148, 163, 184);
      p.textAlign(p.CENTER, p.CENTER);
      p.textSize(15);
      p.text("Loading FaceMesh...", p.width / 2, p.height / 2);

      try {
        elements.status.textContent = "Loading FaceMesh...";

        faceMesh = await ml5.faceMesh(FACE_MESH_OPTIONS);

        if (isDisposed) {
          return;
        }

        elements.status.textContent = "Model ready";
        elements.status.classList.add("ready");

        elements.message.textContent =
          "FaceMesh loaded. Requesting webcam access...";

        video = p.createCapture(p.VIDEO);
        video.size(CANVAS_WIDTH, CANVAS_HEIGHT);
        video.hide();

        video.elt.addEventListener("loadeddata", handleVideoReady, {
          once: true,
        });

        video.elt.addEventListener("error", handleVideoError, {
          once: true,
        });
      } catch (error) {
        if (isDisposed) {
          return;
        }

        console.error("Glasses filter initialization error:", error);

        elements.status.textContent = "Initialization error";
        elements.message.textContent =
          "Unable to initialize FaceMesh or access the webcam.";
      }
    };

    p.draw = () => {
      p.background(17, 27, 43);

      if (!video?.elt || video.elt.readyState < 2) {
        return;
      }

      p.image(video, 0, 0, p.width, p.height);

      if (!isFilterEnabled || faces.length === 0) {
        return;
      }

      const keypoints = faces[0]?.keypoints;

      if (!Array.isArray(keypoints)) {
        return;
      }

      drawGlasses(keypoints);
    };

    function handleVideoReady() {
      if (isDisposed) {
        stopCamera();
        return;
      }

      isCameraReady = true;

      faceMesh.detectStart(video, gotFaces);
      isDetecting = true;

      elements.filterButtons.forEach((button) => {
        button.disabled = false;
      });

      elements.status.textContent = "Tracking active";
      elements.message.textContent =
        "Position your face in front of the camera.";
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

    function gotFaces(results) {
      if (isDisposed) {
        return;
      }

      faces = Array.isArray(results) ? results : [];

      const keypoints = faces[0]?.keypoints;
      const detectedEyes = keypoints ? getEyeGeometry(keypoints).length : 0;

      elements.faceCount.textContent = String(faces.length);
      elements.eyeCount.textContent = String(detectedEyes);
    }

    function getEyeGeometry(keypoints) {
      const eyes = [];

      for (const [firstIndex, secondIndex] of Object.values(EYE_CORNERS)) {
        const first = keypoints[firstIndex];
        const second = keypoints[secondIndex];

        if (
          !first ||
          !second ||
          !Number.isFinite(first.x) ||
          !Number.isFinite(first.y) ||
          !Number.isFinite(second.x) ||
          !Number.isFinite(second.y)
        ) {
          continue;
        }

        const centerX = (first.x + second.x) / 2;
        const centerY = (first.y + second.y) / 2;

        const eyeWidth = Math.hypot(second.x - first.x, second.y - first.y);

        if (eyeWidth <= 0) {
          continue;
        }

        eyes.push({
          x: centerX,
          y: centerY,
          diameter: eyeWidth * LENS_SCALE,
        });
      }

      return eyes;
    }

    function drawGlasses(keypoints) {
      const eyes = getEyeGeometry(keypoints);

      p.push();
      p.noFill();
      p.stroke(56, 189, 248);
      p.strokeWeight(4);

      for (const eye of eyes) {
        p.circle(eye.x, eye.y, eye.diameter);
      }

      p.pop();
    }

    p.setFilterEnabled = (enabled) => {
      isFilterEnabled = enabled;

      elements.filterStatus.textContent = enabled ? "On" : "Off";
    };

    p.destroySketch = () => {
      isDisposed = true;
      faces = [];

      if (isDetecting && faceMesh?.detectStop) {
        faceMesh.detectStop();
        isDetecting = false;
      }

      stopCamera();

      faceMesh = null;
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
      isCameraReady = false;
    }
  };

  const sketchInstance = new p5(sketch);

  return {
    setFilterEnabled(enabled) {
      sketchInstance.setFilterEnabled(enabled);
    },

    destroy() {
      sketchInstance.destroySketch();
      sketchInstance.remove();
    },
  };
}

function initGlasses(container) {
  const elements = createGlassesUI(container);
  const sketch = createGlassesSketch(elements);

  elements.filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const enabled = button.dataset.enabled === "true";

      elements.filterButtons.forEach((item) => {
        const isActive = item === button;

        item.classList.toggle("active", isActive);
        item.setAttribute("aria-pressed", String(isActive));
      });

      sketch.setFilterEnabled(enabled);
    });
  });

  return {
    destroy() {
      sketch.destroy();
    },
  };
}

export function registerGlasses() {
  const container = document.querySelector("#workspace-content");

  let activeModule = null;

  document.addEventListener("visionlab:viewchange", (event) => {
    if (activeModule) {
      activeModule.destroy();
      activeModule = null;
    }

    if (event.detail.view === "glasses") {
      activeModule = initGlasses(container);
    }
  });
}
