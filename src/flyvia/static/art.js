function art(c) {
  let scene = {
    NRT: [
      "#91d6fe",
      "#ff8a9d",
      '<path fill="#6186be" d="M0 61 34 25 77 61"/><path fill="white" d="M21 39 34 25 49 40 37 36 32 40 28 36"/><path stroke="#eb4734" stroke-width="3" fill="none" d="M45 68 54 18 63 68M54 18V5M48 47h12M51 28h7M48 55l12-9M60 55l-12-9"/><path stroke="white" stroke-width="3" d="M51 31h7M49 49h11"/>',
    ],
    FCO: [
      "#8cd4ff",
      "#66a561",
      '<path fill="#b85a31" d="M2 70V35L28 21 45 28V39L71 45V72"/><path fill="#ffbe77" d="M3 70V35L29 20 41 24V40L71 45V72"/>' +
        [0, 1, 2]
          .map((j) =>
            Array.from(
              { length: j ? 8 : 4 },
              (_, i) =>
                '<rect x="' +
                (6 + i * 8) +
                '" y="' +
                (j ? 33 + j * 12 : 35 - i * 3) +
                '" width="5" height="10" rx="2.5" fill="#904933"/>',
            ).join(""),
          )
          .join(""),
    ],
    DXB: [
      "#ffc992",
      "#d99658",
      '<path fill="#466285" d="M24 68V47H29V35H32V22H35L37 3 39 30H42V43H45V56H50V69"/><path fill="#ffebd2" d="M35 62 37 18 39 62"/>',
    ],
    SIN: [
      "#91dedd",
      "#3eb293",
      '<path stroke="#426291" stroke-width="9" d="M18 60 21 32M35 60V32M54 60 51 32"/><path fill="#eee" d="M8 26H65Q61 37 13 34"/><path fill="#16708e" d="M8 24H65V27H8Z"/>',
    ],
    HEL: [
      "#aabcf1",
      "#669ba8",
      '<path fill="#fff" d="M10 60V36H23V26H49V36H62V60"/><path fill="#328789" d="M23 27Q35-4 49 27M10 36Q17 15 24 36M48 36Q55 15 62 36"/><path stroke="#8594ad" stroke-width="3" d="M24 60V40M32 60V40M40 60V40M48 60V40"/>',
    ],
  }[c] || [
    "#aedcfb",
    "#518ed0",
    '<g transform="translate(10 10) scale(2.2)" fill="#2664bf">' +
      I("Plane") +
      "</g>",
  ];
  return (
    '<svg class="art" viewBox="0 0 72 72"><defs><linearGradient id="g' +
    c +
    '" x2="0" y2="1"><stop stop-color="' +
    scene[0] +
    '"/><stop offset="1" stop-color="#fff4d8"/></linearGradient></defs><rect width="72" height="72" fill="url(#g' +
    c +
    ')"/><circle cx="18" cy="17" r="9" fill="#fff4cc"/>' +
    Array.from(
      { length: 12 },
      (_, i) =>
        '<rect x="' +
        6 * i +
        '" y="' +
        (37 + ((i * 17) % 22)) +
        '" width="6" height="35" fill="#657eaa" opacity=".6"/>',
    ).join("") +
    scene[2] +
    Array.from(
      { length: 12 },
      (_, i) =>
        '<circle cx="' +
        7 * i +
        '" cy="' +
        (61 + Math.sin(i * 0.6) * 6) +
        '" r="10" fill="' +
        scene[1] +
        '"/>',
    ).join("") +
    "</svg>"
  );
}
