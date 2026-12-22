(() => {
  const page = document.body.dataset.page;
  const publicSiteUrl = document.currentScript?.dataset.staticPortfolio;
  const staticPortfolio = publicSiteUrl !== undefined;
  const studioPreview = document.currentScript?.dataset.studioPreview;
  const params = new URLSearchParams(window.location.search);
  let currentProject = params.get("id");
  const categoryLabels = {
    graphic: "Graphic design",
    photography: "Photography",
    exhibition: "Exhibition",
    video: "Video",
    archive: "Archive",
  };

  const featuredSlots = ["lead", "portrait", "studio"];
  const overview = document.getElementById("work-overview");
  const viewer = document.getElementById("image-viewer");
  const {legacyRows, legacyCover, ratio, unit, framePosition} = window.PORTFOLIO_LAYOUT;
  let entries = [];
  let featured = [];
  let settings;
  let previewTools;
  let activeStudio;
  let openItem;
  let imageIndex = 0;

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function detailUrl(item) {
    return `project.html?id=${encodeURIComponent(item.id)}`;
  }

  function editAttribute(item, path, type = "portfolioProject") {
    if (!item.editId || !path || !previewTools) return "";
    return ` data-sanity="${escapeHtml(previewTools.editAttribute({id: item.editId, type, path, baseUrl: activeStudio}))}"`;
  }

  function mediaDimensions(size) {
    return size?.length === 2 && size.every((value) => Number.isFinite(value) && value > 0)
      ? `width="${size[0]}" height="${size[1]}"`
      : "";
  }

  function imageMarkup(source, alt = "", loading = "lazy", size, srcset, sizes, style = "") {
    const loadingAttributes = loading === "high"
      ? 'loading="eager" fetchpriority="high"'
      : `loading="${loading}"`;
    const dimensions = mediaDimensions(size);
    const responsive = srcset ? `srcset="${escapeHtml(srcset)}" sizes="${escapeHtml(sizes)}"` : "";
    return `<img src="${escapeHtml(source)}" alt="${escapeHtml(alt)}" ${dimensions} ${responsive} ${style} ${loadingAttributes} decoding="async">`;
  }

  function imageStyle(config, focus) {
    const fit = config?.fit === "framed" ? "contain" : config?.fit;
    const x = unit(config?.focalX, unit(focus?.[0], 50, 0, 100), 0, 100);
    const y = unit(config?.focalY, unit(focus?.[1], 50, 0, 100), 0, 100);
    const styles = [];
    if (fit === "cover" || fit === "contain") styles.push(`object-fit:${fit}`);
    if (focus || Number.isFinite(config?.focalX) || Number.isFinite(config?.focalY)) styles.push(`object-position:${x}% ${y}%`);
    return styles.length ? `style="${styles.join(";")}"` : "";
  }

  function videoMarkup(media, className, style = "") {
    const autoplay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "" : "autoplay";
    const label = escapeHtml(`Pause or resume ${media.title || "video"}`);
    const poster = media.image ? `poster="${escapeHtml(media.image)}"` : "";
    const size = mediaDimensions(media.size);
    return `
      <button class="${className} video-media" type="button" data-video-toggle aria-label="${label}" title="${label}">
        <video ${autoplay} muted loop playsinline preload="none" ${poster} ${size} ${style} aria-hidden="true">
          <source src="${escapeHtml(media.video)}" type="video/mp4">
        </video>
      </button>`;
  }

  function categoryLabel(item) {
    return item.categoryLabel || categoryLabels[item.category];
  }

  function cardCaption(item, metadata) {
    return `
      <div class="card-caption">
        <h2 class="card-title"${editAttribute(item, "title")}>${escapeHtml(item.title)}</h2>
        ${metadata ? `<p class="card-meta">${escapeHtml(metadata)}</p>` : ""}
      </div>`;
  }

  function renderHome() {
    const grid = document.getElementById("featured-work");
    grid.innerHTML = featured.map((item, index) => {
      const slot = escapeHtml(item.featured);
      const metadata = [item.role || categoryLabel(item), item.year].filter(Boolean).join(" · ");
      const loading = index === 0 ? "high" : "lazy";
      const style = imageStyle(item.homeStyle, item.focus);
      const source = item.image || item.overviewImage || item.gallery?.[0]?.image;
      const img = source && imageMarkup(source, item.alt, loading, item.size, item.srcset, "(max-width: 700px) 100vw, 58vw", style);
      const image = img && item.thumbnail
        ? `<picture><source media="(max-width: 700px)" srcset="${escapeHtml(item.thumbnail)}">${img}</picture>`
        : img;
      const frameRatio = ratio(item.homeStyle?.ratio);
      const frameStyle = frameRatio ? ` style="--media-ratio: ${frameRatio}"` : "";
      const media = image ? `<div class="card-media"${editAttribute(item, "cover")}>${image}</div>` : "";
      const caption = cardCaption(item, metadata);
      const card = item.detail ? `<a class="card-link" href="${detailUrl(item)}">${media}${caption}</a>`
        : item.galleryMode ? `<button class="media-button card-media" type="button" data-viewer="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.title)}">${image || escapeHtml(item.title)}</button>${caption}`
        : item.video ? videoMarkup(item, "card-media", style) + caption
        : media + caption;
      return `<article class="featured-card featured-card--${slot}"${frameStyle}>${card}</article>`;
    }).join("");
  }

  function renderWorkCard(item) {
    const caption = cardCaption(item, categoryLabel(item));
    const source = item.overviewThumbnail || item.overviewImage || item.thumbnail || item.image || item.gallery?.[0]?.image;
    const style = imageStyle(item.workStyle, item.overviewFocus);
    let content;

    if (item.video && !item.detail && !item.galleryMode) {
      return `<article id="${escapeHtml(item.id)}" class="work-card">${videoMarkup(item, "card-media", style)}${caption}</article>`;
    }

    const count = Number(overview.dataset.columns) || 5;
    const sizes = `max(${count === 10 ? 86 : 62}px, ${Math.ceil(100 / count)}vw)`;
    const image = source && imageMarkup(source, item.overviewAlt || item.alt || item.title, item.srcset ? "lazy" : "eager",
      item.overviewSize, item.overviewSrcset, sizes, style);
    const aspectRatio = ratio(item.workStyle?.ratio) || (item.overviewSize && item.overviewSize[0] / item.overviewSize[1]);
    const aspect = aspectRatio ? ` style="--work-image-aspect: ${aspectRatio}"` : "";
    const edit = editAttribute(item, item.workCoverPath);

    if (item.detail) {
      content = `<a class="card-link" href="${detailUrl(item)}"><div class="card-media"${edit}>${image || ""}</div>${caption}</a>`;
    } else if (item.galleryMode || item.gallery?.length || item.category === "archive") {
      const label = item.gallery?.length ? `Series · ${item.title}` : item.title;
      content = `
        <button class="card-media media-button" type="button" data-viewer="${escapeHtml(item.id)}" aria-label="${escapeHtml(label)}"${edit}>
          ${image || escapeHtml(item.title)}
        </button>
        ${caption}`;
    } else {
      content = `<div class="card-media"${edit}>${image || ""}</div>${caption}`;
    }

    return `<article id="${escapeHtml(item.id)}" class="work-card"${aspect}>${content}</article>`;
  }

  function renderWork() {
    const hasMedia = (item) => item.image || item.overviewImage || item.video || item.gallery?.length;
    const visible = entries.filter((item) => !item.hideFromWork);
    const withMedia = visible.filter(hasMedia);
    const textEntries = visible.filter((item) => !hasMedia(item));

    const media = withMedia.length
      ? `<div class="work-grid">${withMedia.map(renderWorkCard).join("")}</div>`
      : "";
    const list = textEntries.length
      ? `<div class="work-list">${textEntries.map((item) => {
          const caption = cardCaption(item, categoryLabel(item));
          return `<article id="${escapeHtml(item.id)}">${item.detail
            ? `<a class="card-link" href="${detailUrl(item)}">${caption}</a>`
            : caption}</article>`;
        }).join("")}</div>`
      : "";
    overview.innerHTML = media + list || "<p>No work to show yet.</p>";
  }

  function setupWorkDensity() {
    const controls = [...document.querySelectorAll(".work-density [data-columns]")];
    const preferenceKey = "portfolio-work-columns";
    let columns = "5";

    try {
      const saved = window.localStorage.getItem(preferenceKey);
      if (controls.some((button) => button.dataset.columns === saved)) columns = saved;
    } catch {
      // The grid controls also work without storage.
    }

    function updateColumns() {
      overview.dataset.columns = columns;
      const sizes = `max(${columns === "10" ? 86 : 62}px, ${Math.ceil(100 / Number(columns))}vw)`;
      overview.querySelectorAll("img[srcset]").forEach((image) => { image.sizes = sizes; });
      controls.forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.columns === columns));
      });
    }

    controls.forEach((button) => {
      button.addEventListener("click", () => {
        columns = button.dataset.columns;
        updateColumns();
        try {
          window.localStorage.setItem(preferenceKey, columns);
        } catch {
          // Keep the selection for this page.
        }
      });
    });
    updateColumns();
  }

  function setupProjectBack() {
    document.querySelector(".project-back").addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!document.referrer || window.history.length < 2) return;

      const previous = new URL(document.referrer);
      const sameDirectory = new URL(".", previous).href === new URL(".", window.location.href).href;
      const previousPage = previous.pathname.split("/").pop();
      if (!sameDirectory || !["", "index.html", "work.html", "project.html"].includes(previousPage)) return;

      event.preventDefault();
      window.history.back();
    });
  }

  const columns = 24;
  const defaultRowGap = 2;

  function mediaGrid(item, rows) {
    let gridRow = 1;
    let lastGap = 0;
    let lead = true;
    const frames = rows.flatMap(({items, spaceBefore, spaceAfter}) => {
      gridRow += unit(spaceBefore, 0, 0, 48);
      let occupied = [];
      let tallest = 0;
      const figures = items.map((entry) => {
        const frame = entry.frame || {};
        const {format, width, height, column, top} = framePosition(entry, frame);
        const end = column + width;
        if (occupied.some(([start, stop]) => column < stop && end > start)) {
          gridRow += tallest + defaultRowGap;
          occupied = [];
          tallest = 0;
        }
        occupied.push([column, end]);
        tallest = Math.max(tallest, height + top);

        const isCover = lead && entry.lead !== false;
        lead = false;
        const classes = `project-frame project-frame--${format}${isCover ? " project-lead" : ""}${entry.full || frame.fit === "framed" ? " project-frame--full" : ""}`;
        const style = imageStyle(frame, entry.focus);
        const sizes = `${Math.ceil(width / columns * 100)}vw`;
        const path = studioPreview && entry.editPath
          ? ` data-studio-path="${escapeHtml(entry.editPath)}"${entry.editPath.startsWith("layout[") ? ` data-studio-top="${top}"` : ""}`
          : "";
        return `<figure class="${classes}" style="grid-area: ${gridRow + top} / ${column} / span ${height} / span ${width}"${editAttribute(item, entry.editPath)}${path}>
          ${entry.video ? videoMarkup(entry, "project-video", style)
            : imageMarkup(entry.image, entry.alt || item.title, isCover ? "high" : "lazy", entry.size, entry.srcset, sizes, style)}
        </figure>`;
      });
      lastGap = unit(spaceAfter, defaultRowGap, 0, 48);
      gridRow += tallest + lastGap;
      return figures;
    });
    const trackRows = gridRow - lastGap - 1;
    const trailingSpace = rows.at(-1)?.spaceAfter;
    return `<div class="project-media-grid" style="--project-grid-columns: ${columns}; --project-grid-rows: ${trackRows}${Number.isFinite(trailingSpace) ? `; --media-space-after: ${unit(trailingSpace, 0, 0, 48)}` : ""}">${frames.join("")}</div>`;
  }

  function customLayoutMarkup(item) {
    const sections = [];
    const bookletPages = [];
    let bookletCaption;
    let rows = [];
    function flushRows() {
      if (rows.length) sections.push(mediaGrid(item, rows));
      rows = [];
    }

    for (const block of item.layout) {
      if (block.type === "row") {
        // The original La Logique du Flou booklet predates the row setting.
        const legacyBooklet = item.id === "la-logique-du-flou" &&
          block.items[0]?.editPath?.startsWith('layout[_key=="selection-paris-booklet-');
        if (!studioPreview && (block.booklet || legacyBooklet)) {
          bookletPages.push(...block.items);
          bookletCaption ||= block.bookletCaption;
        } else {
          rows.push(block);
        }
        continue;
      }
      flushRows();
      const width = unit(block.width, 14, 1, columns);
      const column = unit(block.column, 1, 1, columns - width + 1);
      const before = unit(block.spaceBefore, 2, 0, 48);
      const after = unit(block.spaceAfter, 2, 0, 48);
      sections.push(`<div class="project-layout-text" style="--text-column: ${column}; --text-width: ${width}; --space-before: ${before}; --space-after: ${after}">
        <div${editAttribute(item, block.editPath)}>
          ${block.heading ? `<h2>${escapeHtml(block.heading)}</h2>` : ""}
          <p>${escapeHtml(block.text)}</p>
        </div>
      </div>`);
    }
    flushRows();
    if (bookletPages.length) sections.push(bookletMarkup(item, bookletPages, bookletCaption));
    return sections.join("");
  }

  function bookletMarkup(item, pages, caption) {
    return `<section class="project-booklet" aria-label="${escapeHtml(item.title)} booklet">
      ${caption ? `<p class="booklet-caption">${escapeHtml(caption)}</p>` : ""}
      <div class="booklet-pages">
        ${pages.map((entry, index) => {
          const [width, height] = entry.size || [];
          const spread = !entry.video && width > height && height > 0
            ? ` class="booklet-spread" style="--spread-ratio: ${width / height}"`
            : "";
          const sizes = width < height ? "(max-width: 610px) 45vw, 28rem" : "(max-width: 610px) 90vw, 56rem";
          const alt = entry.alt || entry.title || `Booklet image ${index + 1}`;
          return `<figure${spread}${index ? " hidden" : ""}${editAttribute(item, entry.editPath)}>
            ${entry.video ? videoMarkup(entry, "project-video") : imageMarkup(entry.image, alt, "lazy", entry.size, entry.srcset, sizes)}
          </figure>`;
        }).join("")}
      </div>
      ${pages.length > 1 ? `<div class="booklet-controls">
        <button type="button" aria-label="Previous page" aria-disabled="true"><span aria-hidden="true">←</span></button>
        <span class="booklet-position" role="status" aria-atomic="true">1 / ${pages.length}</span>
        <button type="button" aria-label="Next page"><span aria-hidden="true">→</span></button>
      </div>` : ""}
    </section>`;
  }

  function setupBooklet(booklet) {
    const pages = [...booklet.querySelectorAll(".booklet-pages > figure")];
    const [previous, next] = booklet.querySelectorAll(".booklet-controls button");
    if (!next) return;
    const position = booklet.querySelector(".booklet-position");
    let index = 0;

    function turnPage(direction) {
      const target = index + direction;
      if (target < 0 || target >= pages.length) return;
      pages[index].hidden = true;
      pages[target].hidden = false;
      index = target;
      previous.setAttribute("aria-disabled", String(index === 0));
      next.setAttribute("aria-disabled", String(index === pages.length - 1));
      position.textContent = `${index + 1} / ${pages.length}`;
    }

    previous.addEventListener("click", () => turnPage(-1));
    next.addEventListener("click", () => turnPage(1));
    booklet.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      turnPage(event.key === "ArrowLeft" ? -1 : 1);
    });
  }

  function renderNextProject(project) {
    const detailProjects = entries.filter((item) => item.detail);
    const link = document.getElementById("next-project");
    link.hidden = detailProjects.length < 2;
    if (link.hidden) return;

    const index = detailProjects.indexOf(project);
    const next = detailProjects[(index + 1) % detailProjects.length];
    link.href = detailUrl(next);
    link.innerHTML = `<span>Next project</span><small>${escapeHtml(next.title)}</small>`;
    link.hidden = false;
  }

  function renderProject() {
    document.getElementById("next-project").hidden = true;
    const target = document.getElementById("project-page");
    const item = entries.find((project) => project.id === currentProject);

    if (!item) {
      document.title = "Project unavailable | Ruben Dejonghe";
      target.innerHTML = '<h1 class="page-title">Project unavailable</h1>';
      return;
    }
    if (!item.detail) {
      window.location.replace(`work.html#${encodeURIComponent(item.id)}`);
      return;
    }

    const cover = legacyCover(item);
    const gallery = (item.gallery || [])
      .filter((entry) => entry.video || (entry.image && entry.image !== cover?.image))
      .slice(0, cover ? 10 : 11);
    const legacy = !item.layout && (cover || gallery.length)
      ? legacyRows(item.composition, cover, gallery).map((row) => ({
          items: row.map(({entry, format, alignment}) => ({...entry, frame: {format, alignment}, lead: entry === cover})),
        }))
      : [];
    const meta = [item.role || categoryLabel(item), item.year].filter(Boolean).map(escapeHtml).join(" · ");
    const description = item.projectText || item.description;
    document.title = `${item.title} | ${settings?.siteName || "Ruben Dejonghe"}`;
    if (publicSiteUrl) {
      const canonical = document.createElement("link");
      canonical.rel = "canonical";
      canonical.href = new URL(detailUrl(item), publicSiteUrl).href;
      document.head.append(canonical);
    }

    target.innerHTML = `
      <div class="project-heading layout-grid">
        <div class="project-title">
          <h1 class="page-title"${editAttribute(item, "title")}>${escapeHtml(item.title)}</h1>
          <p class="card-meta">${meta}</p>
        </div>
        ${description ? `<div class="project-text"><p${editAttribute(item, item.projectText ? "projectText" : "description")}>${escapeHtml(description)}</p>
          ${item.client ? `<p class="card-meta">${escapeHtml(item.client)}</p>` : ""}</div>` : ""}
      </div>
      ${item.layout ? customLayoutMarkup(item) : legacy.length ? mediaGrid(item, legacy) : ""}`;

    const booklet = target.querySelector(".project-booklet");
    if (booklet) setupBooklet(booklet);
    renderNextProject(item);
  }

  function viewerMedia(item) {
    return item.gallery?.length ? item.gallery : [item];
  }

  function updateViewer() {
    const item = openItem;
    const photos = viewerMedia(item);
    const photo = photos[imageIndex];
    const image = document.getElementById("viewer-image");
    const video = document.getElementById("viewer-video");
    document.getElementById("viewer-title").textContent = item.title;
    image.hidden = !photo.image || !!photo.video;
    video.hidden = !photo.video;
    video.innerHTML = photo.video ? videoMarkup(photo, "viewer-video-media") : "";
    if (!image.hidden) {
      image.src = photo.image;
      image.alt = photo.alt || item.title;
      if (photo.srcset) {
        image.sizes = "92vw";
        image.srcset = photo.srcset;
      } else {
        image.removeAttribute("srcset");
      }
    }
    document.getElementById("viewer-controls").hidden = photos.length < 2;
    document.getElementById("viewer-count").textContent = `${imageIndex + 1} / ${photos.length}`;
    document.getElementById("viewer-prev").setAttribute("aria-disabled", String(imageIndex === 0));
    document.getElementById("viewer-next").setAttribute("aria-disabled", String(imageIndex === photos.length - 1));
  }

  function moveViewer(offset) {
    const next = imageIndex + offset;
    if (next >= 0 && next < viewerMedia(openItem).length) {
      imageIndex = next;
      updateViewer();
    }
  }

  document.addEventListener("click", (event) => {
    const videoToggle = event.target.closest("[data-video-toggle]");
    if (!videoToggle) return;
    const video = videoToggle.querySelector("video");
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  });

  if (viewer) {
    document.addEventListener("click", (event) => {
      const button = event.target.closest("[data-viewer]");
      if (!button) return;
      openItem = entries.find((item) => item.id === button.dataset.viewer);
      if (!openItem) return;
      imageIndex = 0;
      updateViewer();
      viewer.showModal();
    });
    document.getElementById("viewer-prev").addEventListener("click", () => moveViewer(-1));
    document.getElementById("viewer-next").addEventListener("click", () => moveViewer(1));
    viewer.addEventListener("close", () => { document.getElementById("viewer-video").replaceChildren(); });
    viewer.addEventListener("click", (event) => {
      if (event.target === viewer || event.target.classList.contains("viewer-content")) viewer.close();
    });
    viewer.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        moveViewer(event.key === "ArrowLeft" ? -1 : 1);
      }
    });
  }

  function renderSettings() {
    if (!settings) return;
    if (settings.siteName) {
      const name = document.querySelector(".site-name");
      name.textContent = settings.siteName;
      if (previewTools && settings.editId) name.dataset.sanity = previewTools.editAttribute({
        id: settings.editId, type: "portfolioSettings", path: "siteName", baseUrl: activeStudio,
      });
      document.title = document.title.replace("Ruben Dejonghe", settings.siteName);
    }
    if (settings.copyright !== null && settings.copyright !== undefined) {
      document.querySelector(".footer-copyright").textContent = settings.copyright;
    }
    const address = document.querySelector("[data-email]");
    if (address && settings.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email)) {
      address.href = `mailto:${settings.email}`;
      address.textContent = settings.email;
    }
    const instagram = document.querySelector("[data-instagram]");
    if (instagram && settings.instagram?.startsWith("https://")) instagram.href = settings.instagram;
    for (const field of ["experience", "education", "exhibitions"]) {
      const existing = [...document.querySelectorAll(`[data-profile="${field}"]`)];
      if (!existing.length) continue;
      const rows = (settings[field] || []).map((entry) => {
        const dd = document.createElement("dd");
        dd.dataset.profile = field;
        if (entry.id) {
          const link = document.createElement("a");
          link.className = "exhibition-link";
          link.href = detailUrl(entry);
          link.textContent = entry.title;
          dd.append(link);
        } else {
          dd.textContent = entry.title || entry;
        }
        return dd;
      });
      // Keep a DOM anchor so preview can add an entry again after clearing the list.
      if (!rows.length) {
        const anchor = document.createElement("dd");
        anchor.dataset.profile = field;
        anchor.hidden = true;
        rows.push(anchor);
      }
      existing[0].before(...rows);
      existing.forEach((row) => row.remove());
    }
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  async function legacyPortfolio() {
    await Promise.all([loadScript("data/projects.js"), loadScript("data/archive.js")]);
    const projects = window.PORTFOLIO_PROJECTS || [];
    featured = projects.filter((project) => project.detail && featuredSlots.includes(project.featured))
      .sort((first, second) => featuredSlots.indexOf(first.featured) - featuredSlots.indexOf(second.featured));
    entries = [...featured, ...projects.filter((project) => !featured.includes(project)), ...(window.PORTFOLIO_ARCHIVE || [])];
  }

  async function fetchPortfolio() {
    if (staticPortfolio) {
      const response = await fetch("./content/portfolio.json", {cache: "no-cache"});
      if (!response.ok) throw new Error("Portfolio unavailable");
      const content = await response.json();
      const project = page === "project" && content.projects.find((item) => item.id === params.get("id"));
      if (project?.layoutUrl) {
        const layout = await fetch(`./${project.layoutUrl}`);
        if (!layout.ok) throw new Error("Project unavailable");
        project.layout = await layout.json();
      }
      return content;
    }
    if (location.protocol === "file:") return {source: "legacy"};
    const query = page === "project" && params.has("id") ? `?id=${encodeURIComponent(params.get("id"))}` : "";
    const response = await fetch(`./api/portfolio${query}`, {cache: "no-store"});
    if (response.status === 404) return {source: "legacy"};
    if (!response.ok) throw new Error("Portfolio unavailable");
    return response.json();
  }

  function render() {
    renderSettings();
    if (page === "home") renderHome();
    if (overview) renderWork();
    if (page === "project") renderProject();
  }

  function useContent(content) {
    entries = content.projects;
    settings = content.settings;
    featured = content.homeSlots.map(({id, slot}) => {
      const item = entries.find((entry) => entry.id === id);
      return item && {...item, featured: slot};
    }).filter(Boolean);
  }

  async function start() {
    if (overview) setupWorkDensity();
    if (page === "project") setupProjectBack();
    const content = await fetchPortfolio();
    if (content.source === "legacy") await legacyPortfolio();
    else {
      if (content.preview) {
        activeStudio = content.studioUrl;
        const styles = document.createElement("link");
        styles.rel = "stylesheet";
        styles.href = "/preview/visual-editing.css";
        document.head.append(styles);
        try {
          previewTools = await import("/preview/visual-editing.js");
        } catch {
          styles.remove();
        }
      }
      useContent(content);
    }
    render();
    if (content.preview) {
      let previous = JSON.stringify(content);
      async function refresh() {
        if (document.hidden || viewer?.open) return;
        try {
          const update = await fetchPortfolio();
          if (!update.preview) {
            window.location.reload();
            return;
          }
          const next = JSON.stringify(update);
          if (next === previous) return;
          previous = next;
          useContent(update);
          render();
        } catch {
          // Keep the latest visible draft during a temporary connection issue.
        }
      }
      previewTools?.startVisualEditing(refresh);
      window.setInterval(refresh, 4000);
    }
    if (window.location.hash) {
      const target = document.getElementById(window.location.hash.slice(1));
      if (target) window.requestAnimationFrame(() => target.scrollIntoView());
    }
  }

  if (studioPreview) {
    // The Studio connects to this isolated frame only after matching the ready message.
    window.addEventListener("message", function connect(event) {
      if (event.source !== window.parent || event.data?.connect !== studioPreview || !event.ports[0]) return;
      window.removeEventListener("message", connect);
      const port = event.ports[0];
      const mediaControls = window.setupPortfolioPreviewDrag?.(port);
      if (overview) setupWorkDensity();

      document.addEventListener("click", (event) => {
        const link = event.target.closest("a[href]");
        if (!link) return;
        event.preventDefault();
        const href = link.getAttribute("href");
        if (href.startsWith("#")) document.getElementById(href.slice(1))?.scrollIntoView();
      }, true);
      viewer?.querySelector("form button").addEventListener("click", (event) => {
        event.preventDefault();
        viewer.close();
      });

      let lastFocus;
      port.onmessage = ({data: {content, slug, openGallery, focusKey, scrollToFocus, editMedia}}) => {
        mediaControls?.cancel();
        const scroll = window.scrollY;
        viewer?.close();
        currentProject = slug;
        useContent(content);
        render();
        window.scrollTo({top: scroll, behavior: "instant"});
        if (scrollToFocus && focusKey && lastFocus !== focusKey) {
          const key = `[_key==${JSON.stringify(focusKey)}]`;
          const figure = [...document.querySelectorAll("[data-studio-path]")]
            .find((element) => element.dataset.studioPath.includes(key));
          figure?.scrollIntoView({block: "center", behavior: "instant"});
        }
        lastFocus = focusKey;
        mediaControls?.refresh(editMedia, focusKey);
        if (openGallery) document.getElementById(slug)?.querySelector("[data-viewer]")?.click();
        port.postMessage({rendered: true});
      };
    });
    window.parent.postMessage({ready: studioPreview}, "*");
    return;
  }

  start().catch(() => {
    const target = overview || document.getElementById("featured-work") || document.getElementById("project-page");
    target.textContent = "Work is temporarily unavailable.";
  });
})();
