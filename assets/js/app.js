// Init
import { initDashboard } from "./dashboard.js";
// Modules
import { registerClassifier } from "./modules/classifier.js";
import { registerFaceMesh } from "./modules/face-mesh.js";
import { registerGlasses } from "./modules/glasses.js";
import { registerHandGesture } from "./modules/hand-gesture.js";

function initializeApp() {
  initDashboard();
  // Modules
  registerClassifier();
  registerFaceMesh();
  registerGlasses();
  registerHandGesture();

  console.log("VisionLab initialized successfully.");
}

document.addEventListener("DOMContentLoaded", initializeApp);
