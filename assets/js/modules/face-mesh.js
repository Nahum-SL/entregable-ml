const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 480;

const FACE_MESH_OPTIONS = {
  maxFaces: 1,
  refineLandmarks: false,
  flipHorizontal: false,
};

const EYE_LANDMARKS = new Set([
  // Subject's left eye.
  33, 7, 163, 144, 145, 153, 154, 155, 133, 246, 161, 160, 159, 158, 157, 173,

  // Subject's right eye.
  263, 249, 390, 373, 374, 380, 381, 382, 362, 466, 388, 387, 386, 385, 384,
  398,
]);

const LIP_LANDMARKS = new Set([
  // Outer upper lip.
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291,

  // Outer lower lip.
  146, 91, 181, 84, 17, 314, 405, 321, 375,

  // Inner upper lip.
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308,

  // Inner lower lip.
  95, 88, 178, 87, 14, 317, 402, 318, 324,
]);

function createFaceMeshUI(container) {
  container.innerHTML = `
        <div class="face-mesh-layout">

            <section class="face-mesh-preview">

                <div class="face-mesh-toolbar">
                    <h3>Live Facial Tracking</h3>

                    <span
                        id="face-mesh-status"
                        class="model-status"
                        aria-live="polite"
                    >
                        Loading model...
                    </span>
                </div>

                <div
                    id="face-mesh-canvas"
                    class="canvas-container"
                ></div>

                <div class="face-mesh-controls">
                    <span>Detection Filter</span>

                    <div
                        class="face-mesh-filters"
                        role="group"
                        aria-label="Facial detection filter"
                    >
                        <button
                            type="button"
                            class="face-filter-button active"
                            data-filter="face"
                            aria-pressed="true"
                        >
                            Face
                        </button>

                        <button
                            type="button"
                            class="face-filter-button"
                            data-filter="eyes"
                            aria-pressed="false"
                        >
                            Eyes
                        </button>

                        <button
                            type="button"
                            class="face-filter-button"
                            data-filter="lips"
                            aria-pressed="false"
                        >
                            Lips
                        </button>
                    </div>
                </div>

                <p
                    id="face-mesh-message"
                    class="classifier-message"
                    aria-live="polite"
                >
                    Initializing facial tracking...
                </p>

            </section>

            <section class="face-mesh-information">

                <h3>Detection Information</h3>

                <div class="result-card">
                    <span class="result-label">Detected Faces</span>
                    <strong id="face-count">0</strong>
                </div>

                <div class="result-card">
                    <span class="result-label">Active Filter</span>
                    <strong id="face-active-filter">Face</strong>
                </div>

                <div class="result-card">
                    <span class="result-label">Visible Landmarks</span>
                    <strong id="face-landmark-count">0</strong>
                </div>

            </section>

        </div>
    `;

  return {
    canvasContainer: container.querySelector("#face-mesh-canvas"),
    status: container.querySelector("#face-mesh-status"),
    message: container.querySelector("#face-mesh-message"),

    faceCount: container.querySelector("#face-count"),
    activeFilter: container.querySelector("#face-active-filter"),
    landmarkCount: container.querySelector("#face-landmark-count"),

    filterButtons: container.querySelectorAll(".face-filter-button"),
  };
}

function createFaceMeshSketch(elements) {
  let sketchInstance = null;

  let faceMesh = null;
  let video = null;

  let faces = [];
  let activeFilter = "face";

  let isModelReady = false;
  let isDisposed = false;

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

        isModelReady = true;

        elements.status.textContent = "Model ready";
        elements.status.classList.add("ready");

        elements.message.textContent =
          "FaceMesh loaded. Requesting webcam access...";

        video = p.createCapture(p.VIDEO);

        video.size(CANVAS_WIDTH, CANVAS_HEIGHT);
        video.hide();

        faceMesh.detectStart(video, gotFaces);

        elements.message.textContent =
          "Facial tracking active. Position your face in front of the camera.";
      } catch (error) {
        if (isDisposed) {
          return;
        }

        console.error("FaceMesh initialization error:", error);

        elements.status.textContent = "Initialization error";

        elements.message.textContent =
          "Unable to initialize FaceMesh or access the webcam.";
      }
    };

    p.draw = () => {
      p.background(17, 27, 43);

      if (!video || !video.elt || video.elt.readyState < 2) {
        return;
      }

      p.image(video, 0, 0, p.width, p.height);

      if (faces.length === 0) {
        return;
      }

      const face = faces[0];

      if (!face.keypoints) {
        return;
      }

      const visibleLandmarks = getVisibleLandmarks(face.keypoints);

      p.noStroke();
      p.fill(0, 255, 120);

      for (const keypoint of visibleLandmarks) {
        if (!Number.isFinite(keypoint.x) || !Number.isFinite(keypoint.y)) {
          continue;
        }

        p.circle(keypoint.x, keypoint.y, 4);
      }
    };

    function getVisibleLandmarks(keypoints) {
      if (activeFilter === "face") {
        return keypoints;
      }

      const selectedLandmarks =
        activeFilter === "eyes" ? EYE_LANDMARKS : LIP_LANDMARKS;

      return keypoints.filter((_, index) => selectedLandmarks.has(index));
    }

    function gotFaces(results) {
      if (isDisposed) {
        return;
      }

      faces = Array.isArray(results) ? results : [];

      const face = faces[0];

      const visibleCount = face?.keypoints
        ? getVisibleLandmarks(face.keypoints).length
        : 0;

      elements.faceCount.textContent = String(faces.length);

      elements.landmarkCount.textContent = String(visibleCount);
    }

    p.setFilter = (filter) => {
      activeFilter = filter;

      elements.activeFilter.textContent =
        filter.charAt(0).toUpperCase() + filter.slice(1);

      if (faces.length > 0 && faces[0].keypoints) {
        elements.landmarkCount.textContent = String(
          getVisibleLandmarks(faces[0].keypoints).length,
        );
      } else {
        elements.landmarkCount.textContent = "0";
      }
    };

    p.destroySketch = () => {
      isDisposed = true;
      faces = [];

      if (faceMesh && typeof faceMesh.detectStop === "function") {
        faceMesh.detectStop();
      }

      if (video) {
        const stream = video.elt?.srcObject;

        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
        }

        video.remove();
        video = null;
      }

      faceMesh = null;
    };
  };

  sketchInstance = new p5(sketch);

  return {
    setFilter(filter) {
      sketchInstance.setFilter(filter);
    },

    destroy() {
      if (sketchInstance) {
        sketchInstance.destroySketch();
        sketchInstance.remove();
        sketchInstance = null;
      }
    },
  };
}

function initFaceMesh(container) {
  const elements = createFaceMeshUI(container);

  const sketch = createFaceMeshSketch(elements);

  elements.filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;

      elements.filterButtons.forEach((item) => {
        const isActive = item === button;

        item.classList.toggle("active", isActive);

        item.setAttribute("aria-pressed", String(isActive));
      });

      sketch.setFilter(filter);
    });
  });

  return {
    destroy() {
      sketch.destroy();
    },
  };
}

export function registerFaceMesh() {
  const container = document.querySelector("#workspace-content");

  let activeModule = null;

  document.addEventListener("visionlab:viewchange", (event) => {
    if (activeModule) {
      activeModule.destroy();
      activeModule = null;
    }

    if (event.detail.view === "face-mesh") {
      activeModule = initFaceMesh(container);
    }
  });
}
