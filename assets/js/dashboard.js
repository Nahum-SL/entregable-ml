const MODULES = {
  classifier: {
    title: "Image Classifier",
    description: "Upload an image and analyze it using Machine Learning.",
    workspace: "Image Classification",
    message:
      "Image classification will be implemented using a trained Teachable Machine model.",
  },

  "face-mesh": {
    title: "Face Mesh",
    description: "Detect and visualize facial landmarks in real time.",
    workspace: "Facial Detection",
    message:
      "Face Mesh integration will detect facial landmarks using the webcam.",
  },

  glasses: {
    title: "Glasses Filter",
    description: "Apply an interactive glasses filter over detected eyes.",
    workspace: "Augmented Reality",
    message:
      "The glasses filter will use facial landmarks to position the overlay.",
  },

  "hand-gesture": {
    title: "Hand Gesture",
    description: "Track both hands and detect nearby index fingertips.",
    workspace: "Hand Tracking",
    message:
      "When both index fingertips get close, the application captures and downloads a framed PNG image.",
  },
};

export function initDashboard() {
  const navigationButtons = document.querySelectorAll("[data-view]");

  const dashboardView = document.querySelector("#dashboard-view");
  const moduleView = document.querySelector("#module-view");

  const currentPage = document.querySelector("#current-page");
  const moduleTitle = document.querySelector("#module-title");
  const moduleDescription = document.querySelector("#module-description");
  const workspaceTitle = document.querySelector("#workspace-title");
  const workspaceContent = document.querySelector("#workspace-content");

  // Un único evento por navegación.
  // El workspace se actualiza antes de inicializar el módulo.
  // El módulo anterior se destruye una sola vez.
  // Evitamos cargar MobileNet o FaceMesh innecesariamente.
  function navigateTo(viewName) {
    const isDashboard = viewName === "dashboard";
    const module = MODULES[viewName];

    if (!isDashboard && !module) {
      return;
    }

    dashboardView.hidden = !isDashboard;
    moduleView.hidden = isDashboard;

    dashboardView.classList.toggle("active", isDashboard);
    moduleView.classList.toggle("active", !isDashboard);

    navigationButtons.forEach((button) => {
      const isActive = button.dataset.view === viewName;

      button.classList.toggle("active", isActive);

      if (button.classList.contains("nav-item")) {
        if (isActive) {
          button.setAttribute("aria-current", "page");
        } else {
          button.removeAttribute("aria-current");
        }
      }
    });

    if (isDashboard) {
      currentPage.textContent = "Dashboard";
    } else {
      currentPage.textContent = module.title;
      moduleTitle.textContent = module.title;
      moduleDescription.textContent = module.description;
      workspaceTitle.textContent = module.workspace;

      const heading = document.createElement("h3");
      heading.textContent = "Coming soon";

      const description = document.createElement("p");
      description.textContent = module.message;

      const placeholder = document.createElement("div");
      placeholder.className = "workspace-placeholder";

      placeholder.append(heading, description);

      workspaceContent.replaceChildren(placeholder);
    }

    // Notify registered modules only after updating the workspace.
    document.dispatchEvent(
      new CustomEvent("visionlab:viewchange", {
        detail: { view: viewName },
      }),
    );
  }

  navigationButtons.forEach((button) => {
    button.addEventListener("click", () => {
      navigateTo(button.dataset.view);
    });
  });

  navigateTo("dashboard");
}
