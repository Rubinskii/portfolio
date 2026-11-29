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

  window.PORTFOLIO_LAYOUT = { legacyRows, legacyCover };
})();
