(function () {
  const IFRAME_SRC = "https://www.gptini.org";
  const STORAGE_KEYS = {
    opacity: "gptini_overlay_opacity",
    visible: "gptini_overlay_visible",
    width: "gptini_overlay_width",
    height: "gptini_overlay_height",
    left: "gptini_overlay_left",
    top: "gptini_overlay_top",
  };

  function createOverlay() {
    const container = document.createElement("div");
    container.id = "gptini-overlay-container";

    const controls = document.createElement("div");
    controls.id = "gptini-overlay-controls";

    const toggleBtn = document.createElement("button");
    toggleBtn.id = "gptini-overlay-toggle";
    toggleBtn.textContent = "숨기기";

    const opacityLabel = document.createElement("span");
    opacityLabel.textContent = "투명도";

    const opacitySlider = document.createElement("input");
    opacitySlider.type = "range";
    opacitySlider.id = "gptini-overlay-opacity";
    opacitySlider.min = "20";
    opacitySlider.max = "100";

    controls.appendChild(toggleBtn);
    controls.appendChild(opacityLabel);
    controls.appendChild(opacitySlider);

    const iframe = document.createElement("iframe");
    iframe.id = "gptini-overlay-iframe";
    iframe.src = IFRAME_SRC;

    container.appendChild(controls);
    container.appendChild(iframe);
    document.body.appendChild(container);

    return { container, controls, iframe, toggleBtn, opacitySlider };
  }

  function init() {
    const { container, controls, iframe, toggleBtn, opacitySlider } =
      createOverlay();
    let expandedHeight = null;

    function applyHidden(isHidden) {
      if (isHidden) {
        expandedHeight =
          container.style.height || `${container.getBoundingClientRect().height}px`;
        container.classList.add("gptini-hidden");
        container.style.height = "auto";
        toggleBtn.textContent = "보이기";
      } else {
        container.classList.remove("gptini-hidden");
        if (expandedHeight) container.style.height = expandedHeight;
        toggleBtn.textContent = "숨기기";
      }
    }

    chrome.storage.sync.get(
      [
        STORAGE_KEYS.opacity,
        STORAGE_KEYS.visible,
        STORAGE_KEYS.width,
        STORAGE_KEYS.height,
      ],
      (result) => {
        const opacity = result[STORAGE_KEYS.opacity] ?? 100;
        const visible = result[STORAGE_KEYS.visible] ?? true;
        const width = result[STORAGE_KEYS.width];
        const height = result[STORAGE_KEYS.height];
        const left = result[STORAGE_KEYS.left];
        const top = result[STORAGE_KEYS.top];

        opacitySlider.value = String(opacity);
        iframe.style.opacity = String(opacity / 100);

        if (width) container.style.width = `${width}px`;
        if (height) container.style.height = `${height}px`;

        if (typeof left === "number" && typeof top === "number") {
          container.style.left = `${left}px`;
          container.style.top = `${top}px`;
          container.style.right = "auto";
        }

        if (!visible) applyHidden(true);
      }
    );

    let resizeSaveTimer = null;
    const resizeObserver = new ResizeObserver(() => {
      if (container.classList.contains("gptini-hidden")) return;
      clearTimeout(resizeSaveTimer);
      resizeSaveTimer = setTimeout(() => {
        const rect = container.getBoundingClientRect();
        chrome.storage.sync.set({
          [STORAGE_KEYS.width]: Math.round(rect.width),
          [STORAGE_KEYS.height]: Math.round(rect.height),
        });
      }, 300);
    });
    resizeObserver.observe(container);

    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let containerStartLeft = 0;
    let containerStartTop = 0;

    controls.addEventListener("mousedown", (e) => {
      if (e.target === toggleBtn || e.target === opacitySlider) return;

      isDragging = true;
      const rect = container.getBoundingClientRect();
      containerStartLeft = rect.left;
      containerStartTop = rect.top;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      container.style.right = "auto";
      e.preventDefault();
    });

    window.addEventListener("mousemove", (e) => {
      if (!isDragging) return;

      const newLeft = containerStartLeft + (e.clientX - dragStartX);
      const newTop = containerStartTop + (e.clientY - dragStartY);
      const maxLeft = window.innerWidth - 60;
      const maxTop = window.innerHeight - 40;

      container.style.left = `${Math.min(Math.max(newLeft, -container.offsetWidth + 60), maxLeft)}px`;
      container.style.top = `${Math.min(Math.max(newTop, 0), maxTop)}px`;
    });

    window.addEventListener("mouseup", () => {
      if (!isDragging) return;
      isDragging = false;

      const rect = container.getBoundingClientRect();
      chrome.storage.sync.set({
        [STORAGE_KEYS.left]: Math.round(rect.left),
        [STORAGE_KEYS.top]: Math.round(rect.top),
      });
    });

    opacitySlider.addEventListener("input", () => {
      const value = Number(opacitySlider.value);
      iframe.style.opacity = String(value / 100);
      chrome.storage.sync.set({ [STORAGE_KEYS.opacity]: value });
    });

    toggleBtn.addEventListener("click", () => {
      const willBeHidden = !container.classList.contains("gptini-hidden");
      applyHidden(willBeHidden);
      chrome.storage.sync.set({ [STORAGE_KEYS.visible]: !willBeHidden });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
