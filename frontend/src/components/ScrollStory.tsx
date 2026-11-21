"use client";

import React, { useEffect, useRef, useState } from "react";
import { useScroll } from "framer-motion";

type Rgb = [number, number, number];

interface Palette {
  wall: Rgb;
  floor: Rgb;
  wood: Rgb;
  fabric: Rgb;
  accent: Rgb;
  trim: Rgb;
  leaf: Rgb;
}

const hexToRgb = (hex: string): Rgb =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

const PALETTES: Palette[] = [
  {
    wall: hexToRgb("#E9DFD0"),
    floor: hexToRgb("#D9BE98"),
    wood: hexToRgb("#9A744F"),
    fabric: hexToRgb("#E4D9C6"),
    accent: hexToRgb("#7A7E54"),
    trim: hexToRgb("#FAF6EE"),
    leaf: hexToRgb("#5E7A45"),
  },
  {
    wall: hexToRgb("#CDD0D1"),
    floor: hexToRgb("#6B645D"),
    wood: hexToRgb("#2B2825"),
    fabric: hexToRgb("#46586A"),
    accent: hexToRgb("#B5744C"),
    trim: hexToRgb("#EDEDEB"),
    leaf: hexToRgb("#5E7A45"),
  },
  {
    wall: hexToRgb("#F5F3EC"),
    floor: hexToRgb("#E3CDA8"),
    wood: hexToRgb("#EAD9BA"),
    fabric: hexToRgb("#A9B8A0"),
    accent: hexToRgb("#C98B6B"),
    trim: hexToRgb("#FFFFFF"),
    leaf: hexToRgb("#5E7A45"),
  },
];

const STYLE_NAMES = [
  "Warm Minimalist",
  "Modern Contemporary",
  "Natural Scandinavian",
];

const STYLE_TARGETS = [0.62, 0.71, 0.85];

const STYLE_KEYFRAMES = [
  [0, 1, 0, 0],
  [0.6, 1, 0, 0],
  [0.68, 0, 1, 0],
  [0.74, 0, 1, 0],
  [0.82, 0, 0, 1],
  [0.88, 0, 0, 1],
  [0.96, 1, 0, 0],
];

const smoothStep = (x: number) => {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
};

const SCENE_THRESHOLDS = [0, 0.14, 0.4, 0.6, 0.82];
const SCENE_TARGETS = [0.02, 0.2, 0.46, 0.66, 0.92];

const SCENES: [string, string][] = [
  [
    "Every great space starts with an idea.",
    "Your room has potential. Let's bring it to life.",
  ],
  [
    "Your space. Your furniture. Your decisions.",
    "Experiment with arrangements before moving a single piece of furniture.",
  ],
  [
    "Beautiful is good. Functional is better.",
    "Identify furniture conflicts, blocked pathways, and wasted space before they become real problems.",
  ],
  [
    "Find the feeling that feels like you.",
    "Explore colours, materials, and interior styles until everything comes together.",
  ],
  [
    "Imagine it. Design it. Live it.",
    "Make confident design decisions before spending a single rupee.",
  ],
];

interface BoxDef {
  p: [number, number];
  f: [number, number, number];
  at: [number, number, number];
  r?: number;
  flat?: number;
  b: [number, number, number, number, number, number, keyof Palette][];
}

const FURNITURE: BoxDef[] = [
  {
    p: [0.14, 0.24],
    f: [0, 0, 6],
    at: [-1.5, 0, -1.4],
    b: [
      [0, 0.15, 0, 1.7, 0.3, 2.1, "wood"],
      [0, 0.42, 0.05, 1.6, 0.26, 1.95, "fabric"],
      [0, 0.7, -1, 1.7, 0.9, 0.1, "wood"],
      [-0.4, 0.62, -0.65, 0.55, 0.14, 0.35, "trim"],
      [0.4, 0.62, -0.65, 0.55, 0.14, 0.35, "trim"],
    ],
  },
  {
    p: [0.19, 0.29],
    f: [0, 0, 6],
    at: [-2.65, 0, 1],
    b: [
      [0, 1.1, 0, 0.6, 2.2, 1.5, "wood"],
      [0.31, 1.1, -0.06, 0.03, 0.9, 0.04, "accent"],
      [0.31, 1.1, 0.06, 0.03, 0.9, 0.04, "accent"],
    ],
  },
  {
    p: [0.25, 0.35],
    f: [6, 0, 0],
    at: [1.3, 0, -2.05],
    b: [
      [0, 0.74, 0, 1.6, 0.05, 0.7, "wood"],
      [-0.75, 0.37, -0.3, 0.05, 0.74, 0.05, "trim"],
      [0.75, 0.37, -0.3, 0.05, 0.74, 0.05, "trim"],
      [-0.75, 0.37, 0.3, 0.05, 0.74, 0.05, "trim"],
      [0.75, 0.37, 0.3, 0.05, 0.74, 0.05, "trim"],
      [-0.3, 0.8, 0, 0.38, 0.03, 0.26, "trim"],
      [0.55, 0.92, -0.15, 0.1, 0.34, 0.1, "accent"],
    ],
  },
  {
    p: [0.3, 0.4],
    f: [0, 0, 6],
    at: [1.3, 0, -1.25],
    r: 0.3,
    b: [
      [0, 0.45, 0, 0.5, 0.06, 0.5, "fabric"],
      [0, 0.75, 0.22, 0.5, 0.6, 0.06, "fabric"],
      [0, 0.22, 0, 0.08, 0.44, 0.08, "trim"],
    ],
  },
  {
    p: [0.35, 0.44],
    f: [0, 0, 6],
    at: [-0.1, 0, 0.7],
    flat: 1,
    b: [[0, 0.012, 0, 2.6, 0.024, 1.8, "accent"]],
  },
  {
    p: [0.37, 0.45],
    f: [6, 0, 0],
    at: [2.4, 0, 1.6],
    b: [
      [0, 0.2, 0, 0.35, 0.4, 0.35, "wood"],
      [0, 0.7, 0, 0.55, 0.6, 0.55, "leaf"],
    ],
  },
];

const SIDE_TABLE: [number, number, number, number, number, number, keyof Palette][] = [
  [0, 0.3, 0, 0.5, 0.6, 0.45, "wood"],
  [0, 0.72, 0, 0.2, 0.24, 0.2, "trim"],
];

const ZOOM_STEPS = [
  [0, 0.72],
  [0.14, 0.9],
  [0.38, 1],
  [0.6, 0.98],
  [0.82, 1.02],
  [1, 1.12],
];

export default function ScrollStory() {
  const containerRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);

  const targetProgress = useRef<number>(0);
  const [f, setF] = useState<number>(0);
  const [dims, setDims] = useState<[number, number]>([1200, 800]);
  const [showMilestone, setShowMilestone] = useState(false);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  useEffect(() => {
    const unsub = scrollYProgress.on("change", (v) => {
      targetProgress.current = v;
    });
    return () => unsub();
  }, [scrollYProgress]);

  useEffect(() => {
    const updateDims = () => {
      if (stickyRef.current) {
        setDims([stickyRef.current.clientWidth, stickyRef.current.clientHeight]);
      }
    };
    updateDims();

    const ro = new ResizeObserver(updateDims);
    if (stickyRef.current) ro.observe(stickyRef.current);

    let rafId: number;
    let curr = targetProgress.current;

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const diff = targetProgress.current - curr;
      if (Math.abs(diff) > 0.0001) {
        curr += diff * 0.12;
        setF(curr);
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const [width, height] = dims;
  const isDesktop = width > 820;

  // 2D floorplan morph factor
  const se =
    smoothStep((f - 0.34) / 0.08) * (1 - smoothStep((f - 0.58) / 0.08));

  // Style blend weights
  let weights: [number, number, number] = [1, 0, 0];
  for (let i = 1; i < STYLE_KEYFRAMES.length; i++) {
    if (f <= STYLE_KEYFRAMES[i][0]) {
      const prev = STYLE_KEYFRAMES[i - 1];
      const next = STYLE_KEYFRAMES[i];
      const r = smoothStep((f - prev[0]) / (next[0] - prev[0]));
      weights = [1, 2, 3].map(
        (idx) => prev[idx] + (next[idx] - prev[idx]) * r
      ) as [number, number, number];
      break;
    }
  }

  // Color generator
  const getColor = (key: keyof Palette, lum = 1, alpha = 1) => {
    const rgb = [0, 1, 2].map((channel) =>
      Math.min(
        255,
        Math.round(
          lum *
            (weights[0] * PALETTES[0][key][channel] +
              weights[1] * PALETTES[1][key][channel] +
              weights[2] * PALETTES[2][key][channel])
        )
      )
    );
    return `rgba(${rgb.join(",")},${alpha})`;
  };

  // Zoom interpolation
  let zoomIdx = 1;
  while (zoomIdx < ZOOM_STEPS.length - 1 && f > ZOOM_STEPS[zoomIdx][0]) {
    zoomIdx++;
  }
  const zoomRatio = smoothStep(
    (f - ZOOM_STEPS[zoomIdx - 1][0]) /
      (ZOOM_STEPS[zoomIdx][0] - ZOOM_STEPS[zoomIdx - 1][0])
  );
  const zoomFactor =
    ZOOM_STEPS[zoomIdx - 1][1] +
    (ZOOM_STEPS[zoomIdx][1] - ZOOM_STEPS[zoomIdx - 1][1]) * zoomRatio;

  const S =
    (Math.min(
      width * (isDesktop ? 0.58 : 0.95),
      height * (isDesktop ? 0.82 : 0.55)
    ) /
      9.4) *
    zoomFactor;

  // 3D to 2D projection
  const projectIso = (x: number, y: number, z: number): [number, number] => {
    const r = (x - z) * 0.866;
    const i = (x + z) * 0.5 - y * 0.98;
    return [r + (x - r) * se, i + (z - i) * se];
  };

  const origin = projectIso(0, 1, 0);
  const centerX = width * (isDesktop ? 0.66 : 0.5);
  const centerY = height * (isDesktop ? 0.54 : 0.36);

  const C = (x: number, y: number, z: number): [number, number] => {
    const p = projectIso(x, y, z);
    return [centerX + (p[0] - origin[0]) * S, centerY + (p[1] - origin[1]) * S];
  };

  const formatPoints = (pts: [number, number][]) =>
    pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

  // Collect polygons to render
  const polygons: React.ReactNode[] = [];
  let polyKey = 0;

  const addPoly = (
    pts: [number, number][],
    fill: string,
    extra: React.SVGProps<SVGPolygonElement> = {}
  ) => {
    polygons.push(
      <polygon
        key={polyKey++}
        points={formatPoints(pts)}
        fill={fill}
        strokeLinejoin="round"
        {...extra}
      />
    );
  };

  const wallOpacity = 1 - se * 0.9;

  // Back Wall
  addPoly(
    [C(-3, 0, -2.5), C(3, 0, -2.5), C(3, 2.8, -2.5), C(-3, 2.8, -2.5)],
    getColor("wall", 0.96),
    { opacity: wallOpacity }
  );

  // Left Wall
  addPoly(
    [C(-3, 0, -2.5), C(-3, 0, 2.5), C(-3, 2.8, 2.5), C(-3, 2.8, -2.5)],
    getColor("wall", 0.8),
    { opacity: wallOpacity }
  );

  // Window
  addPoly(
    [C(0.4, 0.9, -2.5), C(2.2, 0.9, -2.5), C(2.2, 2.3, -2.5), C(0.4, 2.3, -2.5)],
    "rgba(214,232,244,1)",
    {
      opacity: wallOpacity,
      stroke: getColor("trim"),
      strokeWidth: 3,
    }
  );

  // Floor
  addPoly(
    [C(-3, 0, -2.5), C(3, 0, -2.5), C(3, 0, 2.5), C(-3, 0, 2.5)],
    getColor("floor"),
    { stroke: "rgba(31,29,26,.25)", strokeWidth: 1.5 }
  );

  // Sunlight on floor
  addPoly(
    [C(0.4, 0, -2.5), C(2.2, 0, -2.5), C(3, 0, -0.9), C(1.2, 0, -0.9)],
    "rgba(255,236,170,.4)",
    { opacity: 1 - se }
  );

  interface ActiveBox {
    b: [number, number, number, number, number, number, keyof Palette];
    pos: [number, number, number];
    r: number;
  }

  const activeBoxes: ActiveBox[] = [];
  const flatBoxes: ActiveBox[] = [];

  // Spawn furniture
  FURNITURE.forEach((item) => {
    const t =
      1 - Math.pow(1 - smoothStep((f - item.p[0]) / (item.p[1] - item.p[0])), 3);
    if (t < 0.002) return;
    const pos = [0, 1, 2].map(
      (idx) => item.at[idx] + item.f[idx] * (1 - t)
    ) as [number, number, number];

    item.b.forEach((box) => {
      (item.flat ? flatBoxes : activeBoxes).push({
        b: box,
        pos,
        r: item.r || 0,
      });
    });
  });

  // Side table overlap & reposition
  const be = smoothStep((f - 0.38) / 0.04);
  const D = smoothStep((f - 0.48) / 0.07);
  const sideTablePos: [number, number, number] = [
    -1.1 + 0.8 * D,
    0,
    -0.9 - 1.2 * D + 6 * (1 - be),
  ];

  if (be > 0.002) {
    SIDE_TABLE.forEach((box) => {
      activeBoxes.push({
        b: box,
        pos: sideTablePos,
        r: 0,
      });
    });
  }

  // Box helpers
  const getBoxFace = (
    item: ActiveBox,
    yLevel: number,
    scaleN = 1
  ): [number, number][] => {
    const [bx, , bz, bw, , bd] = item.b;
    const cosR = Math.cos(item.r);
    const sinR = Math.sin(item.r);
    return (
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as [number, number][]
    ).map(([sx, sz]) => {
      const dx = bx + (sx * bw * scaleN) / 2;
      const dz = bz + (sz * bd * scaleN) / 2;
      return C(
        item.pos[0] + dx * cosR + dz * sinR,
        yLevel,
        item.pos[2] - dx * sinR + dz * cosR
      );
    });
  };

  const getFloorFootprint = (
    item: ActiveBox,
    offX = 0,
    offZ = 0
  ): [number, number][] => {
    const [bx, , bz, bw, , bd] = item.b;
    const cosR = Math.cos(item.r);
    const sinR = Math.sin(item.r);
    return (
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as [number, number][]
    ).map(([sx, sz]) => {
      const dx = bx + (sx * bw) / 2;
      const dz = bz + (sz * bd) / 2;
      return C(
        item.pos[0] + dx * cosR + dz * sinR + offX,
        0,
        item.pos[2] - dx * sinR + dz * cosR + offZ
      );
    });
  };

  // Render floor shadows
  activeBoxes.forEach((item) => {
    if (item.b[4] > 0.15) {
      const shadowShift =
        Math.min(item.b[4] + item.b[1] - item.b[4] / 2, 2) * 0.35;
      addPoly(
        getFloorFootprint(item, shadowShift, shadowShift),
        "rgba(40,30,20,.10)",
        { opacity: 1 - se * 0.6 }
      );
    }
  });

  // Flat boxes (Rug)
  flatBoxes.forEach((item) => {
    addPoly(getFloorFootprint(item), getColor(item.b[6]));
  });

  // Sort 3D boxes by isometric depth
  activeBoxes.sort(
    (a, b) =>
      a.pos[0] +
      a.b[0] +
      a.pos[2] +
      a.b[2] -
      (b.pos[0] + b.b[0] + b.pos[2] + b.b[2]) || a.b[1] - b.b[1]
  );

  // Render 3D box faces
  activeBoxes.forEach((item) => {
    const [, by, , , bh, , mat] = item.b;
    const bottomY = by - bh / 2;
    const topY = by + bh / 2;
    const bottomPts = getBoxFace(item, bottomY);
    const topPts = getBoxFace(item, topY);
    const cosR = Math.cos(item.r);
    const sinR = Math.sin(item.r);

    // 4 vertical side faces
    (
      [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ] as [number, number][]
    ).forEach(([dx, dz], sideIdx) => {
      const normalX = dx * cosR + dz * sinR;
      const normalZ = -dx * sinR + dz * cosR;
      if (normalX + normalZ <= 0.01) return;
      const nextIdx = (sideIdx + 1) % 4;

      addPoly(
        [
          bottomPts[sideIdx],
          bottomPts[nextIdx],
          topPts[nextIdx],
          topPts[sideIdx],
        ],
        getColor(
          mat,
          0.52 + 0.3 * Math.max(normalZ, 0) + 0.15 * Math.max(normalX, 0)
        ),
        {
          opacity: 1 - se,
          stroke: "rgba(31,29,26,.12)",
          strokeWidth: 0.6,
        }
      );
    });

    // Top face
    addPoly(topPts, getColor(mat, 1.02), {
      stroke: `rgba(31,29,26,${0.12 + 0.25 * se})`,
      strokeWidth: 0.8,
    });
  });

  // Scene 3 collision overlap highlighting
  const Se =
    smoothStep((f - 0.41) / 0.02) * (1 - smoothStep((f - 0.5) / 0.05));
  const Ce =
    smoothStep((f - 0.54) / 0.05) * (1 - smoothStep((f - 0.63) / 0.04));

  if (Se > 0.01) {
    [
      { b: SIDE_TABLE[0], pos: sideTablePos, r: 0 },
      { b: FURNITURE[0].b[0], pos: FURNITURE[0].at, r: 0 },
    ].forEach((item) => {
      addPoly(getFloorFootprint(item), "rgba(192,57,43,.22)", {
        opacity: Se,
        stroke: "#C0392B",
        strokeWidth: 3,
        strokeDasharray: "7 5",
      });
    });
  }

  // Scene 3 walking clearance pathway
  if (Ce > 0.01) {
    addPoly(
      [
        C(-0.35, 0, -1.4),
        C(0.55, 0, -1.4),
        C(0.55, 0, 2.5),
        C(-0.35, 0, 2.5),
      ],
      "rgba(107,112,72,.35)",
      {
        opacity: Ce,
        stroke: "#6B7048",
        strokeWidth: 2,
        strokeDasharray: "8 6",
      }
    );
  }

  const clearanceLabelPos = C(0.1, 0, 0.9);

  // Active scene index
  const activeSceneIdx = SCENE_THRESHOLDS.reduce(
    (acc, thresh, idx) => (f >= thresh ? idx : acc),
    0
  );

  const collisionState =
    activeSceneIdx === 2 ? (f > 0.55 ? 2 : +(f > 0.42)) : 0;
  const activeStyleIdx = weights.indexOf(Math.max(...weights));

  // Scroll to scene helper
  const scrollToScene = (idx: number) => {
    if (!containerRef.current) return;
    const top =
      containerRef.current.getBoundingClientRect().top +
      window.scrollY +
      SCENE_TARGETS[idx] *
        (containerRef.current.offsetHeight - window.innerHeight);
    window.scrollTo({
      top,
      behavior: "smooth",
    });
  };

  // Scroll to style helper
  const scrollToStyle = (styleIdx: number) => {
    if (!containerRef.current) return;
    const top =
      containerRef.current.getBoundingClientRect().top +
      window.scrollY +
      STYLE_TARGETS[styleIdx] *
        (containerRef.current.offsetHeight - window.innerHeight);
    window.scrollTo({
      top,
      behavior: "smooth",
    });
  };

  return (
    <section
      id="story"
      ref={containerRef}
      className="relative w-full h-[5400px] bg-[#F4F1EA]"
    >
      {/* Sticky 100vh canvas viewport */}
      <div
        ref={stickyRef}
        className="sticky top-0 h-screen w-full overflow-hidden bg-[#F4F1EA]"
      >
        {/* The Isometric SVG Engine */}
        <svg
          role="img"
          aria-label="Isometric room that is furnished, checked and restyled as you scroll"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="absolute inset-0 pointer-events-none select-none transition-none"
        >
          {polygons}

          {/* 0.9 m clear pathway text */}
          {Ce > 0.3 && (
            <text
              x={clearanceLabelPos[0]}
              y={clearanceLabelPos[1]}
              textAnchor="middle"
              fontFamily='"Inter", system-ui, sans-serif'
              fontSize={15}
              fontWeight={600}
              fill="#4F5A2E"
              opacity={Ce}
            >
              0.9 m clear
            </text>
          )}
        </svg>

        {/* Story Text Overlays for each scene */}
        {SCENES.map(([title, desc], idx) => {
          const isActive = activeSceneIdx === idx;
          return (
            <div
              key={idx}
              aria-hidden={!isActive}
              style={{
                opacity: isActive ? 1 : 0,
                transform: `translateY(${isActive ? 0 : 20}px)`,
                transition: "opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1), transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)",
                pointerEvents: isActive ? "auto" : "none",
              }}
              className="absolute left-[clamp(24px,5vw,72px)] bottom-[clamp(56px,12vh,120px)] w-[min(500px,calc(100%-48px))] select-none"
            >
              {/* Scene Number */}
              <div className="font-sans text-xs tracking-[0.18em] text-[#596034] mb-4.5 font-medium">
                0{idx + 1} / 05
              </div>

              {/* Title */}
              <h2 className="font-display font-medium text-[clamp(27px,3.7vw,51px)] leading-[1.04] m-0 text-[#161513] tracking-[-0.03em]">
                {title}
              </h2>

              {/* Description */}
              <p className="font-sans text-[17px] leading-[1.55] text-[#4A453D] mt-5 max-w-[430px]">
                {desc}
              </p>

              {/* Scene 3: Collision status badge */}
              {idx === 2 && (
                <div
                  role="status"
                  style={{
                    color: collisionState === 1 ? "#A3281F" : "#4F5A2E",
                    borderColor: "currentColor",
                  }}
                  className="mt-[22px] font-sans text-sm font-semibold border inline-block px-3.5 py-2 rounded-full transition-colors duration-300"
                >
                  {collisionState === 1
                    ? "✕ Overlap: side table and bed"
                    : collisionState === 2
                    ? "✓ Walking path is clear"
                    : "Analysing layout…"}
                </div>
              )}

              {/* Scene 4: Interactive style pills */}
              {idx === 3 && (
                <div className="mt-[22px] flex gap-2 flex-wrap" role="group" aria-label="Room style palettes">
                  {STYLE_NAMES.map((styleName, styleIdx) => {
                    const isSelected = activeStyleIdx === styleIdx;
                    return (
                      <button
                        key={styleName}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => scrollToStyle(styleIdx)}
                        style={{
                          background: isSelected ? "#161513" : "transparent",
                          color: isSelected ? "#F4F1EA" : "#161513",
                        }}
                        className="font-sans text-[13px] px-3.5 py-2 min-h-[38px] rounded-full border border-[#161513] transition-all duration-300 font-medium cursor-pointer hover:opacity-80 active:scale-95 focus-visible:ring-2 focus-visible:ring-[#161513] focus-visible:ring-offset-2"
                      >
                        {styleName}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Scene 5: Start Designing CTA button */}
              {idx === 4 && (
                <div className="mt-7">
                  <button
                    type="button"
                    onClick={() => setShowMilestone(true)}
                    className="rwb font-sans text-base font-medium bg-[#161513] text-[#F4F1EA] border-0 rounded-full px-[30px] py-4 cursor-pointer hover:scale-105 active:scale-95 transition-transform focus-visible:ring-2 focus-visible:ring-[#161513] focus-visible:ring-offset-2"
                  >
                    Start Designing
                  </button>
                  {showMilestone && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="mt-3.5 flex items-center justify-between gap-3 text-sm text-[#4A453D] bg-[#161513]/5 border border-[#161513]/10 px-4 py-2.5 rounded-xl max-w-[380px]"
                    >
                      <span>The studio is coming soon. This landing page is the first milestone.</span>
                      <button
                        type="button"
                        onClick={() => setShowMilestone(false)}
                        aria-label="Dismiss message"
                        className="text-xs text-[#161513]/60 hover:text-[#161513] p-1 cursor-pointer focus-visible:ring-1 focus-visible:ring-[#161513] rounded"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Right vertical dot scene navigation (Fitts's Law generous hit target & keyboard accessible) */}
        <nav
          aria-label="Story scenes"
          className="absolute right-4 sm:right-6 top-1/2 -translate-y-1/2 flex flex-col gap-1 z-20"
        >
          {SCENES.map((_, idx) => {
            const isCurrent = activeSceneIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Go to scene ${idx + 1}: ${SCENES[idx][0]}`}
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => scrollToScene(idx)}
                className="w-8 h-8 flex items-center justify-center p-0 bg-transparent border-0 cursor-pointer focus-visible:ring-2 focus-visible:ring-[#161513] focus-visible:ring-offset-2 rounded-full group"
              >
                <span
                  style={{
                    height: isCurrent ? 28 : 10,
                    backgroundColor: isCurrent ? "#161513" : "rgba(22,21,19,.28)",
                  }}
                  className="w-2.5 rounded-md transition-[height,background-color] duration-300 group-hover:bg-[#161513]/70"
                />
              </button>
            );
          })}
        </nav>
      </div>
    </section>
  );
}
