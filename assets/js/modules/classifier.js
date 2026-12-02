const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_FILE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const SAMPLE_IMAGES = [
  {
    id: "dog",
    label: "Dog",
    src: "./assets/images/classifier/dog.jpg",
    alt: "Dog sample image",
  },
  {
    id: "car",
    label: "Car",
    src: "./assets/images/classifier/car.jpg",
    alt: "Car sample image",
  },
  {
    id: "flower",
    label: "Flower",
    src: "./assets/images/classifier/flower.jpg",
    alt: "Flower sample image",
  },
];

function createClassifierUI(container) {
  container.innerHTML = `
    <div class="classifier-layout">

      <section class="classifier-preview">

        <div class="classifier-toolbar">
          <h3>Image Preview</h3>
          <span id="classifier-status" class="model-status">
            Loading model...
          </span>
        </div>

        <div class="sample-gallery">
          <p class="sample-gallery-label">Choose a sample image</p>

          <div class="sample-images">
            ${SAMPLE_IMAGES.map(
              (sample) => `
                <button
                  type="button"
                  class="sample-image-button"
                  data-image-id="${sample.id}"
                  aria-label="Select ${sample.label} image"
                  aria-pressed="false"
                >
                  <img
                    src="${sample.src}"
                    alt="${sample.alt}"
                    loading="lazy"
                  >
                  <span>${sample.label}</span>
                </button>
              `,
            ).join("")}
          </div>
        </div>

        <div id="classifier-canvas" class="canvas-container"></div>

        <div class="upload-controls">

          <label for="classifier-file" class="upload-button">
            Upload Image
          </label>

          <input
            type="file"
            id="classifier-file"
            accept="image/jpeg,image/png,image/webp"
            hidden
          >

          <button
            id="classify-button"
            class="classify-button"
            disabled
          >
            Classify Image
          </button>

        </div>

        <p id="classifier-message" class="classifier-message">
          Select a sample image or upload your own image.
        </p>

      </section>

      <section class="classifier-results">

        <h3>Classification Results</h3>

        <div class="result-card">
          <span class="result-label">Predicted Label</span>
          <strong id="prediction-label">--</strong>
        </div>

        <div class="result-card">
          <span class="result-label">Confidence</span>
          <strong id="prediction-confidence">--</strong>

          <div class="confidence-track">
            <div
              id="confidence-bar"
              class="confidence-bar"
            ></div>
          </div>
        </div>

        <div class="result-card">
          <span class="result-label">Top Predictions</span>
          <div id="prediction-list">
            <p class="empty-result">
              No predictions available.
            </p>
          </div>
        </div>

      </section>

    </div>
  `;

  return {
    fileInput: container.querySelector("#classifier-file"),
    classifyButton: container.querySelector("#classify-button"),
    status: container.querySelector("#classifier-status"),
    message: container.querySelector("#classifier-message"),
    label: container.querySelector("#prediction-label"),
    confidence: container.querySelector("#prediction-confidence"),
    confidenceBar: container.querySelector("#confidence-bar"),
    predictionList: container.querySelector("#prediction-list"),
    canvasContainer: container.querySelector("#classifier-canvas"),
    sampleButtons: container.querySelectorAll(".sample-image-button"),
  };
}

function resetPredictionUI(elements) {
  elements.label.textContent = "--";
  elements.confidence.textContent = "--";
  elements.confidenceBar.style.width = "0%";

  const emptyMessage = document.createElement("p");
  emptyMessage.className = "empty-result";
  emptyMessage.textContent = "Ready to classify.";

  elements.predictionList.replaceChildren(emptyMessage);
}

function createPredictionUI(results, elements) {
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error("The model returned no predictions.");
  }

  const bestPrediction = results[0];
  const confidence = bestPrediction.confidence * 100;

  elements.label.textContent = bestPrediction.label;
  elements.confidence.textContent = `${confidence.toFixed(2)}%`;

  elements.confidenceBar.style.width = `${Math.min(100, Math.max(0, confidence))}%`;

  elements.predictionList.replaceChildren();

  results.slice(0, 3).forEach((prediction, index) => {
    const row = document.createElement("div");
    row.className = "prediction-row";

    const name = document.createElement("span");
    name.textContent = `${index + 1}. ${prediction.label}`;

    const score = document.createElement("strong");
    score.textContent = `${(prediction.confidence * 100).toFixed(2)}%`;

    row.append(name, score);
    elements.predictionList.appendChild(row);
  });
}

function createSketch(elements) {
  let image = null;
  let classifier = null;
  let isModelReady = false;
  let isClassifying = false;
  let isDestroyed = false;

  let imageRequestId = 0;
  let currentObjectURL = null;
  const pendingObjectURLs = new Set();

  let sketchInstance = null;

  const updateClassifyButton = () => {
    elements.classifyButton.disabled =
      !isModelReady || !image || isClassifying || isDestroyed;
  };

  const releaseObjectURL = (objectURL) => {
    if (!objectURL) return;

    URL.revokeObjectURL(objectURL);
    pendingObjectURLs.delete(objectURL);

    if (currentObjectURL === objectURL) {
      currentObjectURL = null;
    }
  };

  const sketch = (p) => {
    p.setup = async () => {
      const canvas = p.createCanvas(640, 400);
      canvas.parent(elements.canvasContainer);

      try {
        elements.status.textContent = "Loading MobileNet...";

        classifier = await ml5.imageClassifier("MobileNet");

        if (isDestroyed) return;

        isModelReady = true;

        elements.status.textContent = "Model ready";
        elements.status.classList.add("ready");

        updateClassifyButton();

        elements.message.textContent =
          "MobileNet loaded successfully. Select an image.";
      } catch (error) {
        if (isDestroyed) return;

        console.error("Model loading error:", error);

        elements.status.textContent = "Model error";
        elements.message.textContent =
          "Unable to load MobileNet. Check your connection.";
      }
    };

    p.draw = () => {
      p.background(17, 27, 43);

      if (!image) {
        p.fill(148, 163, 184);
        p.textAlign(p.CENTER, p.CENTER);
        p.textSize(15);
        p.text("Select an image to begin", p.width / 2, p.height / 2);
        return;
      }

      const scale = Math.min(p.width / image.width, p.height / image.height);

      const width = image.width * scale;
      const height = image.height * scale;

      const x = (p.width - width) / 2;
      const y = (p.height - height) / 2;

      p.image(image, x, y, width, height);
    };

    p.handleImage = (source) => {
      if (isDestroyed) return;

      const requestId = ++imageRequestId;

      // Invalidate the previous image immediately.
      image = null;

      updateClassifyButton();
      resetPredictionUI(elements);

      elements.message.textContent = "Loading selected image...";

      if (currentObjectURL) {
        releaseObjectURL(currentObjectURL);
      }

      let imageSource = source.src;
      let objectURL = null;

      if (source.file) {
        objectURL = URL.createObjectURL(source.file);
        pendingObjectURLs.add(objectURL);
        currentObjectURL = objectURL;
        imageSource = objectURL;
      }

      p.loadImage(
        imageSource,

        (loadedImage) => {
          if (objectURL) {
            releaseObjectURL(objectURL);
          }

          // Ignore stale image-loading callbacks.
          if (requestId !== imageRequestId || isDestroyed) {
            return;
          }

          image = loadedImage;

          updateClassifyButton();

          elements.message.textContent =
            "Image loaded. Ready for classification.";
        },

        (error) => {
          if (objectURL) {
            releaseObjectURL(objectURL);
          }

          if (requestId !== imageRequestId || isDestroyed) {
            return;
          }

          console.error("Image loading error:", error);

          image = null;
          updateClassifyButton();

          elements.message.textContent = "Unable to load the selected image.";
        },
      );
    };

    p.classifyImage = () => {
      if (!classifier || !image || isClassifying || isDestroyed) {
        return;
      }

      const classificationRequestId = imageRequestId;
      const imageToClassify = image;

      isClassifying = true;
      updateClassifyButton();

      elements.message.textContent = "Analyzing image...";

      classifier.classify(imageToClassify, (results, error) => {
        isClassifying = false;

        if (isDestroyed) return;

        updateClassifyButton();

        // Do not display predictions for a previously selected image.
        if (classificationRequestId !== imageRequestId) {
          return;
        }

        if (error) {
          console.error("Classification error:", error);

          elements.message.textContent = "Classification failed.";
          return;
        }

        try {
          createPredictionUI(results, elements);

          elements.message.textContent =
            "Classification completed successfully.";

          console.log("Classification results:", results);
        } catch (resultError) {
          console.error("Prediction rendering error:", resultError);

          elements.message.textContent = "Invalid prediction response.";
        }
      });
    };

    p.removeSketch = () => {
      isDestroyed = true;
      imageRequestId++;

      image = null;

      for (const objectURL of pendingObjectURLs) {
        URL.revokeObjectURL(objectURL);
      }

      pendingObjectURLs.clear();
      currentObjectURL = null;
    };
  };

  sketchInstance = new p5(sketch);

  return {
    selectSample(src) {
      sketchInstance.handleImage({ src });
    },

    selectFile(file) {
      sketchInstance.handleImage({ file });
    },

    classify() {
      sketchInstance.classifyImage();
    },

    destroy() {
      sketchInstance.removeSketch();
      sketchInstance.remove();
    },
  };
}

function initClassifier(container) {
  const elements = createClassifierUI(container);
  const sketch = createSketch(elements);

  elements.sampleButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const sample = SAMPLE_IMAGES.find(
        (item) => item.id === button.dataset.imageId,
      );

      if (!sample) return;

      elements.sampleButtons.forEach((sampleButton) => {
        const isSelected = sampleButton === button;

        sampleButton.classList.toggle("selected", isSelected);
        sampleButton.setAttribute("aria-pressed", String(isSelected));
      });

      elements.fileInput.value = "";

      sketch.selectSample(sample.src);
    });
  });

  elements.fileInput.addEventListener("change", () => {
    const file = elements.fileInput.files[0];

    if (!file) return;

    if (!ALLOWED_FILE_TYPES.has(file.type)) {
      elements.message.textContent =
        "Only JPG, PNG and WEBP images are allowed.";

      elements.fileInput.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      elements.message.textContent = "Image exceeds the 5 MB limit.";

      elements.fileInput.value = "";
      return;
    }

    elements.sampleButtons.forEach((button) => {
      button.classList.remove("selected");
      button.setAttribute("aria-pressed", "false");
    });

    sketch.selectFile(file);
  });

  elements.classifyButton.addEventListener("click", () => {
    sketch.classify();
  });

  return {
    destroy() {
      sketch.destroy();
    },
  };
}

export function registerClassifier() {
  const container = document.querySelector("#workspace-content");

  if (!container) {
    console.error("Classifier workspace container not found.");
    return;
  }

  let activeModule = null;

  document.addEventListener("visionlab:viewchange", (event) => {
    if (activeModule) {
      activeModule.destroy();
      activeModule = null;
    }

    if (event.detail.view === "classifier") {
      activeModule = initClassifier(container);
    }
  });
}
