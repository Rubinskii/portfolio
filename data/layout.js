(() => {
  const arrangements = {
    wide: [["large", "center"]],
    detail: [["small", "center"]],
    center: [["medium", "center"]],
    left: [["medium", "left"]],
    right: [["medium", "right"]],
    pair: [["medium", "left"], ["medium", "right"]],
    split: [["medium", "left"], ["medium", "inset-right"]],
    offset: [["large", "left"], ["small", "right"]],
    reverse: [["small", "left"], ["large", "right"]],
    uneven: [["small", "left"], ["medium", "right"]],
    triptych: [["small", "left"], ["small", "center"], ["small", "right"]],
  };

  function legacyRows(composition, cover, gallery) {
    const layouts = composition?.gallery?.length ? composition.gallery : ["offset", "wide", "pair", "center"];
    const rows = [];

    if (cover) {
      const placement = composition?.lead || (cover.portrait ? "portrait-left" : "wide");
      const alignment = {
        right: "right",
        center: "center",
        "portrait-left": "inset-left",
        "portrait-right": "right",
      }[placement] || "left";
      rows.push([{ entry: cover, format: cover.portrait ? "medium" : "large", alignment }]);
    }

    let mediaIndex = 0;
    for (let rowIndex = 0; mediaIndex < gallery.length; rowIndex += 1) {
      const layout = layouts[rowIndex % layouts.length];
      const arrangement = Object.hasOwn(arrangements, layout) ? arrangements[layout] : arrangements.center;
      const media = gallery.slice(mediaIndex, mediaIndex + arrangement.length);
      const positions = media.length === arrangement.length
        ? arrangement
        : arrangements[media.length === 1 ? "center" : "pair"];

      rows.push(media.map((entry, index) => {
        const [format, alignment] = positions[index];
        return { entry, format, alignment };
      }));
      mediaIndex += media.length;
    }
    return rows;
  }

  function legacyCover(item) {
    const image = item.overviewImage || item.image;
    if (!image) return undefined;
    const [width, height] = item.overviewSize || [];
    return {
      image,
      alt: item.overviewAlt || item.alt,
      size: item.overviewSize,
      portrait: item.overviewSize ? height > width : item.composition?.lead?.startsWith("portrait-"),
      full: item.fullCover,
    };
  }

  const columns = 24;
  function ratio(value) {
    const parts = typeof value === "string" && value.match(/^([1-9]\d{0,2}):([1-9]\d{0,2})$/);
    return parts ? Number(parts[1]) / Number(parts[2]) : null;
  }

  function unit(value, fallback, minimum, maximum) {
    return Number.isFinite(value) ? Math.max(minimum, Math.min(maximum, Math.round(value))) : fallback;
  }

  const formats = { large: [15, 10], medium: [9, 6], small: [6, 4] };

  function framePosition(entry, frame) {
    const format = Object.hasOwn(formats, frame.format) ? frame.format : "medium";
    const [longEdge, shortEdge] = formats[format];
    const portrait = frame.orientation === "portrait" || (frame.orientation !== "landscape" && (
      entry.portrait ?? (entry.size?.[1] > entry.size?.[0])
    ));
    const custom = frame.format === "custom";
    const width = custom ? unit(frame.width, 9, 1, columns) : portrait ? shortEdge : longEdge;
    const aspect = ratio(frame.ratio) || (entry.size ? entry.size[0] / entry.size[1] : 1.5);
    const height = custom ? unit(frame.height, unit(width / aspect, 6, 1, 48), 1, 48) : portrait ? longEdge : shortEdge;
    const alignedColumn = {
      left: 1, center: Math.floor((columns - width) / 2) + 1, right: columns - width + 1,
      "inset-left": 3, "inset-right": columns - width - 1,
    }[frame.alignment] ?? Math.floor((columns - width) / 2) + 1;
    return {
      format: custom ? "custom" : format, width, height,
      column: unit(frame.column, unit(alignedColumn, 1, 1, columns - width + 1), 1, columns - width + 1),
      top: unit(frame.top, 0, 0, 24),
    };
  }

  window.PORTFOLIO_LAYOUT = { legacyRows, legacyCover, ratio, unit, framePosition };
})();
