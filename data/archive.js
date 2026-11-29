(() => {
  const works = [
    ["ubn-01", "UBN poster 01", [504, 720]],
    ["ubn-02", "UBN poster 02", [504, 720]],
    ["ubn-03", "UBN poster 03", [504, 720]],
    ["flower-study-01", "Flower study 01", [509, 720]],
    ["flower-study-02", "Flower study 02", [509, 720]],
    ["zine-experiment", "Zine experiment", [509, 720]],
    ["print-study", "Print study", [540, 720]],
  ];

  window.PORTFOLIO_ARCHIVE = works.map(([id, title, overviewSize], index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      id,
      title,
      category: "archive",
      image: `assets/portfolio/archive-${number}.webp`,
      thumbnail: `assets/portfolio/archive-${number}-thumb.webp`,
      overviewSize,
    };
  });
})();
