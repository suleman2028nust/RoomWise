'use client';

import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';
import { FurnitureInstance, PaletteSwatch } from '@/types/roomwise';
import { Layers, Eye, RotateCw, RotateCcw, Trash2, CheckCircle2, AlertTriangle, Sparkles, Compass } from 'lucide-react';

const DEFAULT_YAW = Math.PI / 4;
const DEFAULT_PITCH = 0.615;

interface RoomViewportProps {
  className?: string;
}

export default function RoomViewport({ className = '' }: RoomViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState<[number, number]>([800, 600]);

  // Store state
  const {
    room,
    openings,
    furniture,
    selectedFurnitureId,
    selectFurniture,
    updateFurniture,
    removeFurniture,
    activeView,
    setActiveView,
    isPreviewing,
    proposedDesign,
    validationReport,
    activePalette,
    togglePreviewMode,
  } = useRoomStore();

  const [compareWithOriginal, setCompareWithOriginal] = useState(false);
  const [zoom, setZoom] = useState(1.0);
  const [yaw, setYaw] = useState(DEFAULT_YAW);
  const [pitch, setPitch] = useState(DEFAULT_PITCH);
  const [isOrbiting, setIsOrbiting] = useState(false);
  const orbitRef = useRef<{ clientX: number; clientY: number; startYaw: number; startPitch: number; moved: boolean } | null>(null);
  const didOrbitRef = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragRef = useRef<{ clientX: number; clientY: number; itemX: number; itemZ: number } | null>(null);

  // Resize listener
  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        setDims([containerRef.current.clientWidth, containerRef.current.clientHeight]);
      }
    };
    handleResize();
    const ro = new ResizeObserver(handleResize);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const [width, height] = dims;

  // Decide which furniture set to display:
  // If previewing and not explicitly comparing with original, show proposedDesign.furniture
  const displayedFurniture: FurnitureInstance[] =
    isPreviewing && proposedDesign && !compareWithOriginal
      ? proposedDesign.furniture
      : furniture;

  // 2D floorplan morph factor: activeView === '2d' ? 1 : 0
  const se = activeView === '2d' ? 1 : 0;

  // Palette lookup
  const currentPalette = isPreviewing && proposedDesign?.palette?.length
    ? proposedDesign.palette
    : activePalette;

  const getMatColor = (mat: string, lum = 1, alpha = 1) => {
    switch (mat) {
      case 'wood':
        return `rgba(154, 116, 79, ${alpha})`;
      case 'fabric':
        return `rgba(228, 217, 198, ${alpha})`;
      case 'accent':
        return `rgba(181, 116, 76, ${alpha})`;
      case 'trim':
        return `rgba(250, 246, 238, ${alpha})`;
      case 'leaf':
        return `rgba(94, 122, 69, ${alpha})`;
      case 'wall':
        return `rgba(233, 223, 208, ${alpha})`;
      case 'floor':
        return `rgba(217, 190, 152, ${alpha})`;
      default:
        return `rgba(180, 180, 180, ${alpha})`;
    }
  };

  // 3D Isometric to 2D projection
  // Room origin is SW corner (0, 0).
  // Centered coordinates:
  //   cx = x - room.width / 2
  //   cz = z - room.length / 2
  //   cy = y
  const S = (Math.min(width * 0.75, height * 0.75) / Math.max(room.width, room.length, 5.5)) * zoom;
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  // Camera direction in XZ plane (pointing from room center toward viewer)
  const camX = sinYaw;
  const camZ = cosYaw;

  const projectPoint = (x: number, y: number, z: number): [number, number] => {
    // Centred coordinates
    const cx = x - room.width / 2;
    const cz = z - room.length / 2;
    const cy = y;

    // 3D Orbit Isometric projection
    const rx = cx * cosYaw - cz * sinYaw;
    const rz = cx * sinYaw + cz * cosYaw;
    const isoX = rx * 1.2;
    const isoY = (rz * sinPitch - cy * cosPitch) * 1.2;

    // In 2D view (se = 1): direct top-down orthographic
    const orthoX = cx * 1.0;
    const orthoY = cz * 1.0;

    const projX = isoX + (orthoX - isoX) * se;
    const projY = isoY + (orthoY - isoY) * se;

    const screenCenterX = width / 2;
    const screenCenterY = height / 2 + (se === 0 ? height * 0.05 : 0);

    return [screenCenterX + projX * S, screenCenterY + projY * S];
  };

  const formatPoints = (pts: [number, number][]) =>
    pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

  // SVG Polygons collector
  const polygons: React.ReactNode[] = [];
  let polyKey = 0;

  const addPoly = (
    pts: [number, number][],
    fill: string,
    extra: React.SVGProps<SVGPolygonElement> = {},
  ) => {
    polygons.push(
      <polygon
        key={`poly-${polyKey++}`}
        points={formatPoints(pts)}
        fill={fill}
        strokeLinejoin="round"
        {...extra}
      />,
    );
  };

  const wallOpacity = 1 - se * 0.95;

  // 1. Floor Polygon: corners [0,0], [width, 0], [width, length], [0, length]
  const floorPts = [
    projectPoint(0, 0, 0),
    projectPoint(room.width, 0, 0),
    projectPoint(room.width, 0, room.length),
    projectPoint(0, 0, room.length),
  ];
  addPoly(floorPts, '#E8DFC8', {
    stroke: '#161513',
    strokeWidth: se === 1 ? 2.5 : 1.5,
    strokeOpacity: 0.35,
  });

  // Floor grid lines (1m intervals)
  const gridLines: React.ReactNode[] = [];
  for (let x = 1; x < room.width; x++) {
    const p1 = projectPoint(x, 0, 0);
    const p2 = projectPoint(x, 0, room.length);
    gridLines.push(
      <line
        key={`grid-x-${x}`}
        x1={p1[0]}
        y1={p1[1]}
        x2={p2[0]}
        y2={p2[1]}
        stroke="#161513"
        strokeWidth={1}
        strokeOpacity={0.08}
        strokeDasharray="4 4"
      />,
    );
  }
  for (let z = 1; z < room.length; z++) {
    const p1 = projectPoint(0, 0, z);
    const p2 = projectPoint(room.width, 0, z);
    gridLines.push(
      <line
        key={`grid-z-${z}`}
        x1={p1[0]}
        y1={p1[1]}
        x2={p2[0]}
        y2={p2[1]}
        stroke="#161513"
        strokeWidth={1}
        strokeOpacity={0.08}
        strokeDasharray="4 4"
      />,
    );
  }

  // 2. Walls (Render only back walls whose inward normal faces the camera)
  const visibleWalls = {
    north: camZ < -0.02, // inward normal (0, -1)
    south: camZ > 0.02,  // inward normal (0, +1)
    west: camX > 0.02,   // inward normal (+1, 0)
    east: camX < -0.02,  // inward normal (-1, 0)
  };

  if (se < 0.9) {
    if (visibleWalls.north) {
      addPoly(
        [
          projectPoint(0, 0, room.length),
          projectPoint(room.width, 0, room.length),
          projectPoint(room.width, room.height, room.length),
          projectPoint(0, room.height, room.length),
        ],
        '#E9DFD0',
        { opacity: wallOpacity * 0.95, stroke: 'rgba(22,21,19,0.1)', strokeWidth: 1 },
      );
    }

    if (visibleWalls.south) {
      addPoly(
        [
          projectPoint(0, 0, 0),
          projectPoint(room.width, 0, 0),
          projectPoint(room.width, room.height, 0),
          projectPoint(0, room.height, 0),
        ],
        '#E9DFD0',
        { opacity: wallOpacity * 0.95, stroke: 'rgba(22,21,19,0.1)', strokeWidth: 1 },
      );
    }

    if (visibleWalls.west) {
      addPoly(
        [
          projectPoint(0, 0, 0),
          projectPoint(0, 0, room.length),
          projectPoint(0, room.height, room.length),
          projectPoint(0, room.height, 0),
        ],
        '#D5CAB8',
        { opacity: wallOpacity * 0.85, stroke: 'rgba(22,21,19,0.1)', strokeWidth: 1 },
      );
    }

    if (visibleWalls.east) {
      addPoly(
        [
          projectPoint(room.width, 0, 0),
          projectPoint(room.width, 0, room.length),
          projectPoint(room.width, room.height, room.length),
          projectPoint(room.width, room.height, 0),
        ],
        '#D5CAB8',
        { opacity: wallOpacity * 0.85, stroke: 'rgba(22,21,19,0.1)', strokeWidth: 1 },
      );
    }
  }

  // 3. Openings (Windows and Doors)
  const openingElements: React.ReactNode[] = [];
  openings.forEach((op) => {
    if (op.type === 'window') {
      if (se < 0.9 && visibleWalls[op.wall]) {
        const y1 = 0.9;
        const y2 = Math.min(room.height - 0.2, 2.3);
        let winPts: [number, number][] | null = null;

        if (op.wall === 'north' || op.wall === 'south') {
          const z = op.wall === 'north' ? room.length : 0;
          const x1 = op.offsetFromCorner;
          const x2 = Math.min(room.width, op.offsetFromCorner + op.width);
          winPts = [
            projectPoint(x1, y1, z),
            projectPoint(x2, y1, z),
            projectPoint(x2, y2, z),
            projectPoint(x1, y2, z),
          ];
        } else if (op.wall === 'west' || op.wall === 'east') {
          const x = op.wall === 'east' ? room.width : 0;
          const z1 = op.offsetFromCorner;
          const z2 = Math.min(room.length, op.offsetFromCorner + op.width);
          winPts = [
            projectPoint(x, y1, z1),
            projectPoint(x, y1, z2),
            projectPoint(x, y2, z2),
            projectPoint(x, y2, z1),
          ];
        }

        if (winPts) {
          addPoly(winPts, 'rgba(214, 232, 244, 0.85)', {
            opacity: wallOpacity,
            stroke: '#FAF6EE',
            strokeWidth: 3,
          });
        }
      }
    } else if (op.type === 'door') {
      // In 2D floorplan: draw 0.9m swing arc
      if (se === 1) {
        let doorP1: [number, number] = [0, 0];
        let doorP2: [number, number] = [0, 0];
        if (op.wall === 'south') {
          doorP1 = projectPoint(op.offsetFromCorner, 0, 0);
          doorP2 = projectPoint(op.offsetFromCorner + op.width, 0, 0);
        } else if (op.wall === 'north') {
          doorP1 = projectPoint(op.offsetFromCorner, 0, room.length);
          doorP2 = projectPoint(op.offsetFromCorner + op.width, 0, room.length);
        } else if (op.wall === 'west') {
          doorP1 = projectPoint(0, 0, op.offsetFromCorner);
          doorP2 = projectPoint(0, 0, op.offsetFromCorner + op.width);
        } else if (op.wall === 'east') {
          doorP1 = projectPoint(room.width, 0, op.offsetFromCorner);
          doorP2 = projectPoint(room.width, 0, op.offsetFromCorner + op.width);
        }

        openingElements.push(
          <g key={`door-${op.id}`}>
            <line
              x1={doorP1[0]}
              y1={doorP1[1]}
              x2={doorP2[0]}
              y2={doorP2[1]}
              stroke="#B5744C"
              strokeWidth={4}
            />
          </g>,
        );
      }
    }
  });

  // 4. Furniture processing & rendering
  interface RenderBox {
    instanceId: string;
    catalogItemId: string;
    name: string;
    isFlat: boolean;
    isSelected: boolean;
    depthSortKey: number;
    footprintCorners: [number, number][];
    topPts: [number, number][];
    bottomPts: [number, number][];
    sideFaces: Array<{ pts: [number, number][]; fill: string }>;
    topFill: string;
    price?: number;
    centerScreen: [number, number];
  }

  const renderBoxes: RenderBox[] = [];

  displayedFurniture.forEach((item) => {
    const catalogItem = FURNITURE_CATALOG.find((c) => c.id === item.catalogItemId);
    const boxes = catalogItem?.boxes ?? [
      {
        bx: 0,
        by: item.dimensions.height / 2,
        bz: 0,
        bw: item.dimensions.width,
        bh: item.dimensions.height,
        bd: item.dimensions.depth,
        material: 'wood' as const,
      },
    ];

    const cosR = Math.cos(item.rotationY);
    const sinR = Math.sin(item.rotationY);
    const isSelected = item.id === selectedFurnitureId;
    const isFlat = catalogItem?.flat || item.category === 'decor' && item.dimensions.height <= 0.05;

    // Footprint corners at y = 0
    const hw = item.dimensions.width / 2;
    const hd = item.dimensions.depth / 2;
    const footprintLocal: [number, number][] = [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ];

    const footprintScreen = footprintLocal.map(([dx, dz]) => {
      const rx = item.position.x + dx * cosR - dz * sinR;
      const rz = item.position.z + dx * sinR + dz * cosR;
      return projectPoint(rx, 0, rz);
    });

    const centerScreen = projectPoint(item.position.x, item.dimensions.height / 2, item.position.z);

    boxes.forEach((box) => {
      const [b_hw, b_hd, b_bh] = [box.bw / 2, box.bd / 2, box.bh];
      const bottomY = Math.max(0, box.by - b_bh / 2);
      const topY = bottomY + b_bh;

      const localCorners: [number, number][] = [
        [box.bx - b_hw, box.bz - b_hd],
        [box.bx + b_hw, box.bz - b_hd],
        [box.bx + b_hw, box.bz + b_hd],
        [box.bx - b_hw, box.bz + b_hd],
      ];

      const getPointsAtY = (yVal: number): [number, number][] => {
        return localCorners.map(([dx, dz]) => {
          const rx = item.position.x + dx * cosR - dz * sinR;
          const rz = item.position.z + dx * sinR + dz * cosR;
          return projectPoint(rx, yVal, rz);
        });
      };

      const bottomPts = getPointsAtY(bottomY);
      const topPts = getPointsAtY(topY);

      // 4 side faces
      const sideFaces: Array<{ pts: [number, number][]; fill: string }> = [];
      const sideOffsets: [number, number][] = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ];

      sideOffsets.forEach(([normX, normZ], idx) => {
        const rotNormX = normX * cosR - normZ * sinR;
        const rotNormZ = normX * sinR + normZ * cosR;
        const dotCam = rotNormX * camX + rotNormZ * camZ;
        if (dotCam <= 0.01 && se < 0.9) return; // back-face culling for 3D

        const nextIdx = (idx + 1) % 4;
        const pts: [number, number][] = [
          bottomPts[idx],
          bottomPts[nextIdx],
          topPts[nextIdx],
          topPts[idx],
        ];

        const lum = 0.58 + 0.42 * Math.max(dotCam, 0);
        sideFaces.push({
          pts,
          fill: getMatColor(box.material, lum),
        });
      });

      const depthKey =
        ((item.position.x - room.width / 2) * camX +
          (item.position.z - room.length / 2) * camZ) *
          cosPitch +
        box.by * sinPitch;

      renderBoxes.push({
        instanceId: item.id,
        catalogItemId: item.catalogItemId,
        name: item.name,
        isFlat: !!isFlat,
        isSelected,
        depthSortKey: depthKey,
        footprintCorners: footprintScreen,
        topPts,
        bottomPts,
        sideFaces,
        topFill: getMatColor(box.material, 1.05),
        price: item.price,
        centerScreen,
      });
    });
  });

  // Sort boxes back-to-front for proper painter's depth in 3D
  renderBoxes.sort((a, b) => a.depthSortKey - b.depthSortKey);

  // Render floor shadows for 3D furniture
  if (se < 0.9) {
    displayedFurniture.forEach((item) => {
      if (item.dimensions.height > 0.1) {
        const shadowShift = Math.min(item.dimensions.height, 1.5) * 0.25;
        const hw = item.dimensions.width / 2;
        const hd = item.dimensions.depth / 2;
        const cosR = Math.cos(item.rotationY);
        const sinR = Math.sin(item.rotationY);

        const shadowCorners = [
          [-hw, -hd],
          [hw, -hd],
          [hw, hd],
          [-hw, hd],
        ].map(([dx, dz]) => {
          const rx = item.position.x + dx * cosR - dz * sinR + shadowShift;
          const rz = item.position.z + dx * sinR + dz * cosR + shadowShift;
          return projectPoint(rx, 0, rz);
        });

        addPoly(shadowCorners, 'rgba(40, 30, 20, 0.08)');
      }
    });
  }

  // Render flat boxes (e.g. Rugs)
  renderBoxes
    .filter((b) => b.isFlat)
    .forEach((b) => {
      addPoly(b.topPts, b.topFill, {
        stroke: b.isSelected ? '#B5744C' : 'rgba(22, 21, 19, 0.15)',
        strokeWidth: b.isSelected ? 2.5 : 1,
      });
    });

  // Render 3D box bodies
  renderBoxes
    .filter((b) => !b.isFlat)
    .forEach((b) => {
      // Side faces (hidden in 2D floorplan view)
      if (se < 0.9) {
        b.sideFaces.forEach((face) => {
          addPoly(face.pts, face.fill, {
            stroke: 'rgba(22, 21, 19, 0.12)',
            strokeWidth: 0.6,
          });
        });
      }

      // Top face
      addPoly(b.topPts, b.topFill, {
        stroke: b.isSelected ? '#B5744C' : 'rgba(22, 21, 19, 0.2)',
        strokeWidth: b.isSelected ? 2.5 : 0.8,
      });
    });

  // Render selection footprints, labels and quick-action toolbar
  const selectedItem = displayedFurniture.find((f) => f.id === selectedFurnitureId);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full min-h-[480px] bg-[#F4F1EA] select-none overflow-hidden rounded-2xl border border-[#161513]/10 shadow-inner ${className}`}
    >
      {/* SVG Canvas */}
      <svg
        role="region"
        aria-label="RoomWise 3D and 2D Interactive Room Viewport"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={`absolute inset-0 w-full h-full ${isOrbiting ? 'cursor-grabbing' : activeView === '3d' ? 'cursor-grab' : 'cursor-default'}`}
        onPointerDown={(e) => {
          if (activeView !== '3d') return;
          didOrbitRef.current = false;
          setIsOrbiting(true);
          orbitRef.current = {
            clientX: e.clientX,
            clientY: e.clientY,
            startYaw: yaw,
            startPitch: pitch,
            moved: false,
          };
          try {
            (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
          } catch {}
        }}
        onPointerMove={(e) => {
          if (!orbitRef.current || !isOrbiting) return;
          const dx = e.clientX - orbitRef.current.clientX;
          const dy = e.clientY - orbitRef.current.clientY;
          if (!orbitRef.current.moved && Math.hypot(dx, dy) > 3) {
            orbitRef.current.moved = true;
            didOrbitRef.current = true;
          }
          if (orbitRef.current.moved) {
            setYaw(orbitRef.current.startYaw - dx * 0.008);
            const nextPitch = Math.max(0.2, Math.min(1.35, orbitRef.current.startPitch + dy * 0.006));
            setPitch(nextPitch);
          }
        }}
        onPointerUp={(e) => {
          if (isOrbiting) {
            setIsOrbiting(false);
            orbitRef.current = null;
            try {
              (e.currentTarget as SVGSVGElement).releasePointerCapture(e.pointerId);
            } catch {}
          }
        }}
        onPointerCancel={() => {
          setIsOrbiting(false);
          orbitRef.current = null;
        }}
        onClick={() => {
          if (didOrbitRef.current) {
            didOrbitRef.current = false;
            return;
          }
          selectFurniture(null);
        }}
      >
        {polygons}
        {gridLines}
        {openingElements}

        {/* 2D / 3D Clickable Hit Areas for Furniture Selection */}
        {displayedFurniture.map((item) => {
          const hw = item.dimensions.width / 2;
          const hd = item.dimensions.depth / 2;
          const cosR = Math.cos(item.rotationY);
          const sinR = Math.sin(item.rotationY);

          const footprint = [
            [-hw, -hd],
            [hw, -hd],
            [hw, hd],
            [-hw, hd],
          ].map(([dx, dz]) => {
            const rx = item.position.x + dx * cosR - dz * sinR;
            const rz = item.position.z + dx * sinR + dz * cosR;
            return projectPoint(rx, 0, rz);
          });

          const isSel = item.id === selectedFurnitureId;
          const center = projectPoint(item.position.x, 0, item.position.z);

          return (
            <g
              key={`hit-${item.id}`}
              onClick={(e) => {
                e.stopPropagation();
                selectFurniture(item.id);
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                selectFurniture(item.id);
                if (!isPreviewing) {
                  setDraggingId(item.id);
                  dragRef.current = {
                    clientX: e.clientX,
                    clientY: e.clientY,
                    itemX: item.position.x,
                    itemZ: item.position.z,
                  };
                  try {
                    (e.currentTarget as SVGElement).setPointerCapture(e.pointerId);
                  } catch {}
                }
              }}
              onPointerMove={(e) => {
                if (!dragRef.current || draggingId !== item.id || isPreviewing) return;
                const deltaScreenX = e.clientX - dragRef.current.clientX;
                const deltaScreenY = e.clientY - dragRef.current.clientY;

                let dxRoom = 0;
                let dzRoom = 0;
                if (se === 1) {
                  dxRoom = deltaScreenX / S;
                  dzRoom = deltaScreenY / S;
                } else {
                  const d_rx = deltaScreenX / (S * 1.2);
                  const d_rz = deltaScreenY / (S * 1.2 * Math.max(0.15, sinPitch));
                  dxRoom = d_rx * cosYaw + d_rz * sinYaw;
                  dzRoom = -d_rx * sinYaw + d_rz * cosYaw;
                }

                const hw = item.dimensions.width / 2;
                const hd = item.dimensions.depth / 2;
                const nextX = Math.max(
                  hw + 0.05,
                  Math.min(room.width - hw - 0.05, Number((dragRef.current.itemX + dxRoom).toFixed(2)))
                );
                const nextZ = Math.max(
                  hd + 0.05,
                  Math.min(room.length - hd - 0.05, Number((dragRef.current.itemZ + dzRoom).toFixed(2)))
                );

                updateFurniture(item.id, { position: { x: nextX, z: nextZ } });
              }}
              onPointerUp={(e) => {
                if (draggingId === item.id) {
                  setDraggingId(null);
                  dragRef.current = null;
                  try {
                    (e.currentTarget as SVGElement).releasePointerCapture(e.pointerId);
                  } catch {}
                }
              }}
              className="cursor-grab active:cursor-grabbing group"
            >
              {/* Invisible/Highlight click polygon */}
              <polygon
                points={formatPoints(footprint)}
                fill={isSel ? 'rgba(181, 116, 76, 0.22)' : 'transparent'}
                stroke={isSel ? '#B5744C' : 'transparent'}
                strokeWidth={isSel ? 3 : 1}
                strokeDasharray={isSel ? '6 4' : undefined}
                className="transition-all duration-200 group-hover:fill-black/10"
              />

              {/* In 2D floorplan view: show furniture name label */}
              {se === 1 && (
                <text
                  x={center[0]}
                  y={center[1] + 4}
                  textAnchor="middle"
                  fontFamily="var(--font-sans, sans-serif)"
                  fontSize={11}
                  fontWeight={600}
                  fill="#161513"
                  className="pointer-events-none select-none opacity-85"
                >
                  {item.name}
                </text>
              )}
            </g>
          );
        })}

        {/* Room dimension labels in 2D View */}
        {se === 1 && (
          <g className="pointer-events-none text-xs font-mono font-medium fill-[#596034]">
            {/* Width along south wall */}
            {(() => {
              const p = projectPoint(room.width / 2, 0, -0.35);
              return (
                <text x={p[0]} y={p[1]} textAnchor="middle" fontSize={12} fontWeight={600}>
                  {room.width} m width
                </text>
              );
            })()}
            {/* Length along west wall */}
            {(() => {
              const p = projectPoint(-0.35, 0, room.length / 2);
              return (
                <text x={p[0]} y={p[1]} textAnchor="end" fontSize={12} fontWeight={600}>
                  {room.length} m length
                </text>
              );
            })()}
          </g>
        )}
      </svg>

      {/* Top Left: View Switcher (3D Isometric vs 2D Plan) & Zoom */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
        <div className="bg-[#161513]/85 backdrop-blur-md p-1 rounded-full border border-white/10 shadow-lg flex items-center gap-1 text-white">
          <button
            type="button"
            onClick={() => setActiveView('3d')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-sans font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
              activeView === '3d'
                ? 'bg-[#F4F1EA] text-[#161513] shadow-sm font-semibold'
                : 'text-white/80 hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>3D Isometric</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('2d')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-sans font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
              activeView === '2d'
                ? 'bg-[#F4F1EA] text-[#161513] shadow-sm font-semibold'
                : 'text-white/80 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>2D Floorplan</span>
          </button>
        </div>

        {/* Zoom controls */}
        <div className="bg-[#161513]/85 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10 text-white/90 text-xs font-sans flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, z - 0.1))}
            className="hover:text-white cursor-pointer px-1 text-sm font-bold"
            title="Zoom out"
          >
            −
          </button>
          <span className="font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, z + 0.1))}
            className="hover:text-white cursor-pointer px-1 text-sm font-bold"
            title="Zoom in"
          >
            +
          </button>
        </div>

        {/* Reset 3D Orbit Angle */}
        {activeView === '3d' && (Math.abs(yaw - DEFAULT_YAW) > 0.01 || Math.abs(pitch - DEFAULT_PITCH) > 0.01) && (
          <button
            type="button"
            onClick={() => {
              setYaw(DEFAULT_YAW);
              setPitch(DEFAULT_PITCH);
            }}
            className="bg-[#161513]/85 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-white/10 text-white/90 hover:text-white text-xs font-sans flex items-center gap-1.5 cursor-pointer shadow-lg transition-all"
            title="Reset 3D angle"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset angle</span>
          </button>
        )}
      </div>

      {/* Top Right: AI Preview Mode Badge & Compare Button */}
      <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
        {isPreviewing && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-2 bg-[#B5744C] text-[#F4F1EA] px-3.5 py-1.5 rounded-full shadow-md text-xs font-sans font-semibold tracking-wide"
          >
            <Sparkles className="w-3.5 h-3.5 animate-spin" />
            <span>AI PROPOSAL PREVIEW</span>
          </motion.div>
        )}

        {isPreviewing && (
          <button
            type="button"
            onClick={() => setCompareWithOriginal((prev) => !prev)}
            className={`px-3 py-1.5 rounded-full text-xs font-sans font-medium transition-all shadow-md cursor-pointer flex items-center gap-1.5 ${
              compareWithOriginal
                ? 'bg-[#161513] text-[#F4F1EA]'
                : 'bg-white/90 backdrop-blur-sm text-[#161513] hover:bg-white border border-[#161513]/10'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{compareWithOriginal ? 'Showing Original Room' : 'Compare Original'}</span>
          </button>
        )}
      </div>

      {/* Selected Furniture Quick-Control Bar (Bottom Center) */}
      <AnimatePresence>
        {selectedItem && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 bg-[#161513]/90 backdrop-blur-md text-[#F4F1EA] px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-4 text-xs font-sans border border-white/10"
          >
            <div className="flex flex-col">
              <span className="font-semibold text-white">{selectedItem.name}</span>
              <span className="text-[11px] text-white/60 font-mono">
                {selectedItem.dimensions.width}m × {selectedItem.dimensions.depth}m | x:{' '}
                {selectedItem.position.x.toFixed(1)}m, z: {selectedItem.position.z.toFixed(1)}m
              </span>
            </div>

            <div className="h-4 w-[1px] bg-white/20" />

            {/* Rotate by 45 degrees */}
            <button
              type="button"
              onClick={() => {
                const nextRot = (selectedItem.rotationY + Math.PI / 4) % (Math.PI * 2);
                updateFurniture(selectedItem.id, { rotationY: nextRot });
              }}
              className="p-1.5 hover:bg-white/15 rounded-full cursor-pointer transition-colors flex items-center gap-1 text-white/90 hover:text-white"
              title="Rotate 45°"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Rotate</span>
            </button>

            {/* Remove item */}
            <button
              type="button"
              onClick={() => removeFurniture(selectedItem.id)}
              className="p-1.5 hover:bg-red-500/30 text-red-300 hover:text-red-200 rounded-full cursor-pointer transition-colors flex items-center gap-1"
              title="Delete item"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Left: Room Specs Pill */}
      <div className="absolute bottom-4 left-4 z-10 pointer-events-none bg-[#161513]/70 backdrop-blur-sm text-white/90 px-3 py-1.5 rounded-full text-[11px] font-sans font-medium flex items-center gap-2">
        <span className="w-1.5 h-1.5 rounded-full bg-[#B5744C]" />
        <span>
          {room.width}m × {room.length}m ({(room.width * room.length).toFixed(1)} m² /{' '}
          {Math.round(room.width * room.length * 10.764)} sq ft)
        </span>
        <span className="text-white/40">|</span>
        <span>{displayedFurniture.length} items</span>
      </div>
    </div>
  );
}
