'use client';

import React, { useRef, useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import { useShallow } from 'zustand/react/shallow';
import { clampPositionToRoom, nearestWall, type WallTarget } from '@/lib/roomGeometry';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';
import { formatLength, formatArea } from '@/lib/units';
import { FurnitureInstance, OpeningType, WallOrientation } from '@/types/roomwise';
import { Layers, Eye, RotateCw, RotateCcw, Trash2, Sparkles, Compass, Palette, DoorOpen, Square, X } from 'lucide-react';

const RoomScene = dynamic(() => import('./RoomScene'), { ssr: false });

const DEFAULT_YAW = Math.PI / 4;
const DEFAULT_PITCH = 0.615;

const FURNITURE_COLOR_PRESETS = [
  { name: 'Warm Cream', hex: '#E4D9C6' },
  { name: 'Terracotta', hex: '#B5744C' },
  { name: 'Sage Olive', hex: '#596034' },
  { name: 'Walnut', hex: '#7A5C43' },
  { name: 'Charcoal', hex: '#36332E' },
  { name: 'Slate Blue', hex: '#5C7388' },
  { name: 'Dusty Rose', hex: '#B88682' },
];

/** Shade a #RRGGBB hex color by a luminance factor and return an rgba() string. */
function shadeHex(hex: string, factor = 1, alpha = 1): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}


interface RoomViewportProps {
  className?: string;
}

function RoomViewport({ className = '' }: RoomViewportProps) {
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
    addOpening,
    updateOpening,
    removeOpening,
    activeView,
    setActiveView,
    isPreviewing,
    proposedDesign,
    settings,
  } = useRoomStore(useShallow(s => ({
    room: s.room, openings: s.openings, furniture: s.furniture,
    selectedFurnitureId: s.selectedFurnitureId, selectFurniture: s.selectFurniture,
    updateFurniture: s.updateFurniture, removeFurniture: s.removeFurniture,
    addOpening: s.addOpening, updateOpening: s.updateOpening, removeOpening: s.removeOpening,
    activeView: s.activeView, setActiveView: s.setActiveView, isPreviewing: s.isPreviewing,
    proposedDesign: s.proposedDesign, settings: s.settings,
  })));

  const [compareWithOriginal, setCompareWithOriginal] = useState(false);
  const projectId = useRoomStore(s => s.activeProjectId);
  const [undoMove, setUndoMove] = useState<{ projectId: string; item: FurnitureInstance } | null>(null);
  const rememberItem = (id: string) => {
    const item = furniture.find(f => f.id === id);
    if (item) setUndoMove({ projectId, item });
  };
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panStart = useRef<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(1.0);
  const [yaw, setYaw] = useState(DEFAULT_YAW);
  const [pitch, setPitch] = useState(DEFAULT_PITCH);
  const [isOrbiting, setIsOrbiting] = useState(false);
  const orbitRef = useRef<{ clientX: number; clientY: number; startYaw: number; startPitch: number; moved: boolean } | null>(null);
  const didOrbitRef = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragRef = useRef<{ clientX: number; clientY: number; itemX: number; itemZ: number } | null>(null);
  const [placingOpening, setPlacingOpening] = useState<OpeningType | null>(null);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const [draggingOpeningId, setDraggingOpeningId] = useState<string | null>(null);
  const openingDragRef = useRef<{ clientX: number; clientY: number; startOffset: number } | null>(null);
  const [showColorPicker, setShowColorPicker] = useState(false);

  // Close color picker when selection changes; Escape cancels opening placement
  const [previousSelection, setPreviousSelection] = useState(selectedFurnitureId);
  if (previousSelection !== selectedFurnitureId) {
    setPreviousSelection(selectedFurnitureId);
    setShowColorPicker(false);
    if (selectedFurnitureId) setSelectedOpeningId(null);
  }

  useEffect(() => {
    if (!placingOpening) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlacingOpening(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placingOpening]);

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
  const compactToolbar = width < 800;
  const toolbarPosition = compactToolbar ? 'bottom-28' : 'bottom-4';

  // Decide which furniture set to display:
  // If previewing and not explicitly comparing with original, show proposedDesign.furniture
  const displayedFurniture: FurnitureInstance[] =
    isPreviewing && proposedDesign && !compareWithOriginal
      ? proposedDesign.furniture
      : furniture;

  // 2D floorplan morph factor: activeView === '2d' ? 1 : 0
  const se = activeView === '2d' ? 1 : 0;

  // Palette lookup

  const getMatColor = (mat: string, lum = 1, alpha = 1, customColor?: string, boxColor?: string) => {
    if (boxColor) {
      return shadeHex(boxColor, lum, alpha);
    }
    if (customColor) {
      if (mat === 'fabric') return shadeHex(customColor, lum, alpha);
      if (mat === 'wood') return shadeHex(customColor, lum * 0.86, alpha);
      if (mat === 'accent') return shadeHex(customColor, lum * 0.92, alpha);
    }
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
      case 'glass':
        return `rgba(218, 230, 238, ${alpha})`;
      case 'lamp':
        return `rgba(255, 238, 166, ${alpha})`;
      case 'metal':
        return `rgba(196, 162, 92, ${alpha})`;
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

    const screenCenterX = width / 2 + pan.x * se;
    const screenCenterY = height / 2 + pan.y * se + (se === 0 ? height * 0.05 : 0);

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

  const previewRoomColors =
    isPreviewing && proposedDesign && !compareWithOriginal ? proposedDesign.roomColors : undefined;
  const sceneRoom = React.useMemo(() => previewRoomColors ? {
    ...room,
    floorColor: previewRoomColors.floor ?? room.floorColor,
    wallColors: previewRoomColors.walls ?? room.wallColors,
  } : room, [room, previewRoomColors]);

  const activeFloorMaterial = previewRoomColors?.floorMaterial || room.floorMaterial || 'solid';
  const activeWallTexture = previewRoomColors?.wallTexture || room.wallTexture || 'solid';

  const floorFill = previewRoomColors?.floor || room.floorColor || '#E8DFC8';
  const getWallFill = (wall: WallOrientation) => {
    const custom = previewRoomColors?.walls?.[wall] || room.wallColors?.[wall] || room.wallColor;
    if (custom) {
      return wall === 'west' || wall === 'east' ? shadeHex(custom, 0.91) : custom;
    }
    return wall === 'west' || wall === 'east' ? '#D5CAB8' : '#E9DFD0';
  };

  // 1. Floor Polygon: corners [0,0], [width, 0], [width, length], [0, length]
  const floorPts = [
    projectPoint(0, 0, 0),
    projectPoint(room.width, 0, 0),
    projectPoint(room.width, 0, room.length),
    projectPoint(0, 0, room.length),
  ];
  addPoly(floorPts, floorFill, {
    stroke: '#161513',
    strokeWidth: se === 1 ? 2.5 : 1.5,
    strokeOpacity: 0.35,
  });
  if (activeFloorMaterial === 'terrazzo' || activeFloorMaterial === 'marble') {
    addPoly(floorPts, `url(#floor-pattern-${activeFloorMaterial})`, {
      pointerEvents: 'none',
    });
  }

  // Floor grid lines (1m intervals) + perspective flooring material lines (pushed to polygons so they stay UNDER furniture)
  const gridLines: React.ReactNode[] = [];
  if (activeFloorMaterial === 'hardwood') {
    const plankW = 0.24;
    let colIdx = 0;
    for (let x = 0; x < room.width; x += plankW) {
      const nx = Math.min(room.width, x + plankW);
      const stagger = (colIdx % 3) * 0.55;
      for (let z = 0; z < room.length; z += 1.65) {
        const z0 = Math.max(0, z - (colIdx % 2 === 0 ? 0 : stagger));
        const z1 = Math.min(room.length, z0 + 1.65);
        if (z1 <= z0) continue;
        const pts = [
          projectPoint(x, 0, z0),
          projectPoint(nx, 0, z0),
          projectPoint(nx, 0, z1),
          projectPoint(x, 0, z1),
        ];
        const tone =
          colIdx % 3 === 0
            ? 'rgba(255,255,255,0.06)'
            : colIdx % 3 === 1
            ? 'rgba(22,18,14,0.04)'
            : 'transparent';
        addPoly(pts, tone, {
          stroke: 'rgba(40,26,14,0.22)',
          strokeWidth: 0.75,
          pointerEvents: 'none',
        });
      }
      colIdx++;
    }
  } else if (activeFloorMaterial === 'herringbone') {
    const step = 0.48;
    let ix = 0;
    for (let x = 0; x < room.width; x += step) {
      let iz = 0;
      for (let z = 0; z < room.length; z += step) {
        const nx = Math.min(room.width, x + step);
        const nz = Math.min(room.length, z + step);
        const midX = (x + nx) / 2;
        const midZ = (z + nz) / 2;
        const horizontal = (ix + iz) % 2 === 0;
        if (horizontal) {
          addPoly(
            [projectPoint(x, 0, z), projectPoint(nx, 0, z), projectPoint(nx, 0, midZ), projectPoint(x, 0, midZ)],
            'rgba(255,255,255,0.05)',
            { stroke: 'rgba(30,20,12,0.22)', strokeWidth: 0.7, pointerEvents: 'none' },
          );
          addPoly(
            [projectPoint(x, 0, midZ), projectPoint(nx, 0, midZ), projectPoint(nx, 0, nz), projectPoint(x, 0, nz)],
            'rgba(22,18,14,0.05)',
            { stroke: 'rgba(30,20,12,0.22)', strokeWidth: 0.7, pointerEvents: 'none' },
          );
        } else {
          addPoly(
            [projectPoint(x, 0, z), projectPoint(midX, 0, z), projectPoint(midX, 0, nz), projectPoint(x, 0, nz)],
            'rgba(255,255,255,0.03)',
            { stroke: 'rgba(30,20,12,0.22)', strokeWidth: 0.7, pointerEvents: 'none' },
          );
          addPoly(
            [projectPoint(midX, 0, z), projectPoint(nx, 0, z), projectPoint(nx, 0, nz), projectPoint(midX, 0, nz)],
            'rgba(22,18,14,0.07)',
            { stroke: 'rgba(30,20,12,0.22)', strokeWidth: 0.7, pointerEvents: 'none' },
          );
        }
        iz++;
      }
      ix++;
    }
  } else if (activeFloorMaterial === 'tile') {
    const tileStep = 0.65;
    let ix = 0;
    for (let x = 0; x < room.width; x += tileStep) {
      let iz = 0;
      for (let z = 0; z < room.length; z += tileStep) {
        const nx = Math.min(room.width, x + tileStep);
        const nz = Math.min(room.length, z + tileStep);
        const pts = [projectPoint(x, 0, z), projectPoint(nx, 0, z), projectPoint(nx, 0, nz), projectPoint(x, 0, nz)];
        addPoly(pts, (ix + iz) % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(22,21,19,0.03)', {
          stroke: 'rgba(244,241,234,0.45)',
          strokeWidth: 1.1,
          pointerEvents: 'none',
        });
        iz++;
      }
      ix++;
    }
  } else {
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
  }

  // 2. Walls (Render only back walls whose inward normal faces the camera)
  const visibleWalls = {
    north: camZ < -0.02, // inward normal (0, -1)
    south: camZ > 0.02,  // inward normal (0, +1)
    west: camX > 0.02,   // inward normal (+1, 0)
    east: camX < -0.02,  // inward normal (-1, 0)
  };

  if (se < 0.9) {
    const renderWallOverlay = (wall: WallOrientation, pts: [number, number][]) => {
      if (activeWallTexture === 'solid') return;
      if (activeWallTexture === 'geometric' || activeWallTexture === 'botanical' || activeWallTexture === 'brick') {
        addPoly(pts, `url(#wall-pattern-${activeWallTexture})`, {
          opacity: wallOpacity * 0.75,
          pointerEvents: 'none',
        });
        return;
      }
      const isXWall = wall === 'north' || wall === 'south';
      const wallLen = isXWall ? room.width : room.length;
      const fixedCoord = wall === 'north' ? room.length : wall === 'east' ? room.width : 0;
      const pt = (along: number, h: number) =>
        isXWall ? projectPoint(along, h, fixedCoord) : projectPoint(fixedCoord, h, along);

      if (activeWallTexture === 'slats') {
        const step = 0.18;
        for (let d = 0; d < wallLen; d += step) {
          const nd = Math.min(wallLen, d + step * 0.68);
          addPoly(
            [pt(d, 0), pt(nd, 0), pt(nd, room.height), pt(d, room.height)],
            'rgba(139, 90, 43, 0.24)',
            {
              stroke: 'rgba(22, 18, 14, 0.24)',
              strokeWidth: 0.7,
              opacity: wallOpacity,
              pointerEvents: 'none',
            },
          );
        }
      } else if (activeWallTexture === 'wainscoting') {
        const railH = Math.min(1.08, room.height * 0.38);
        // Baseboard & lower solid fill
        addPoly(
          [pt(0, 0), pt(wallLen, 0), pt(wallLen, railH), pt(0, railH)],
          'rgba(22, 21, 19, 0.05)',
          { pointerEvents: 'none' },
        );
        const r1 = pt(0, railH);
        const r2 = pt(wallLen, railH);
        polygons.push(
          <line
            key={`wain-rail-${wall}`}
            x1={r1[0]} y1={r1[1]} x2={r2[0]} y2={r2[1]}
            stroke="rgba(255,255,255,0.45)" strokeWidth={2} strokeOpacity={wallOpacity}
          />,
        );
        const panelCount = Math.max(2, Math.round(wallLen / 1.05));
        const panelSpan = wallLen / panelCount;
        for (let i = 0; i < panelCount; i++) {
          const a0 = i * panelSpan + 0.12;
          const a1 = (i + 1) * panelSpan - 0.12;
          if (a1 <= a0) continue;
          addPoly([pt(a0, 0.16), pt(a1, 0.16), pt(a1, railH - 0.12), pt(a0, railH - 0.12)], 'transparent', {
            stroke: 'rgba(255,255,255,0.35)',
            strokeWidth: 1.2,
            opacity: wallOpacity,
            pointerEvents: 'none',
          });
          if (a1 - a0 > 0.25) {
            addPoly([pt(a0 + 0.07, 0.23), pt(a1 - 0.07, 0.23), pt(a1 - 0.07, railH - 0.19), pt(a0 + 0.07, railH - 0.19)], 'transparent', {
              stroke: 'rgba(22,21,19,0.22)',
              strokeWidth: 0.9,
              opacity: wallOpacity,
              pointerEvents: 'none',
            });
          }
        }
      }
    };

    if (visibleWalls.north) {
      const northPts = [
        projectPoint(0, 0, room.length),
        projectPoint(room.width, 0, room.length),
        projectPoint(room.width, room.height, room.length),
        projectPoint(0, room.height, room.length),
      ];
      addPoly(northPts, getWallFill('north'), {
        opacity: wallOpacity * 0.95, stroke: 'rgba(22,21,19,0.1)', strokeWidth: 1,
      });
      renderWallOverlay('north', northPts);
    }

    if (visibleWalls.south) {
      const southPts = [
        projectPoint(0, 0, 0),
        projectPoint(room.width, 0, 0),
        projectPoint(room.width, room.height, 0),
        projectPoint(0, room.height, 0),
      ];
      addPoly(southPts, getWallFill('south'), {
        opacity: wallOpacity * 0.95, stroke: 'rgba(22,21,19,0.1)', strokeWidth: 1,
      });
      renderWallOverlay('south', southPts);
    }

    if (visibleWalls.west) {
      const westPts = [
        projectPoint(0, 0, 0),
        projectPoint(0, 0, room.length),
        projectPoint(0, room.height, room.length),
        projectPoint(0, room.height, 0),
      ];
      addPoly(westPts, getWallFill('west'), {
        opacity: wallOpacity * 0.85, stroke: 'rgba(22,21,19,0.1)', strokeWidth: 1,
      });
      renderWallOverlay('west', westPts);
    }

    if (visibleWalls.east) {
      const eastPts = [
        projectPoint(room.width, 0, 0),
        projectPoint(room.width, 0, room.length),
        projectPoint(room.width, room.height, room.length),
        projectPoint(room.width, room.height, 0),
      ];
      addPoly(eastPts, getWallFill('east'), {
        opacity: wallOpacity * 0.85, stroke: 'rgba(22,21,19,0.1)', strokeWidth: 1,
      });
      renderWallOverlay('east', eastPts);
    }
  }

  // 3. Openings (Interactive Windows, Doors, Archways in 2D and 3D)
  const openingElements: React.ReactNode[] = [];
  openings.forEach((op) => {
    const isOpSelected = op.id === selectedOpeningId;
    const wallLen = op.wall === 'north' || op.wall === 'south' ? room.width : room.length;

    const getWallPoint = (along: number, y: number): [number, number] => {
      if (op.wall === 'south') return projectPoint(along, y, 0);
      if (op.wall === 'north') return projectPoint(along, y, room.length);
      if (op.wall === 'west') return projectPoint(0, y, along);
      return projectPoint(room.width, y, along);
    };

    const startAlong = op.offsetFromCorner;
    const endAlong = Math.min(wallLen, op.offsetFromCorner + op.width);

    const floorP1 = getWallPoint(startAlong, 0);
    const floorP2 = getWallPoint(endAlong, 0);

    // Compute 3D panel polygon when on a visible back wall
    let panelPts: [number, number][] | null = null;
    let y1 = 0;
    let y2 = 0;
    if (se < 0.9 && visibleWalls[op.wall]) {
      const defaultHeight = op.type === 'window' ? 1.4 : 2.1;
      const opHeight = op.height ?? defaultHeight;
      y1 = op.type === 'window' ? 0.9 : 0;
      y2 = op.type === 'window' ? Math.min(room.height - 0.2, y1 + opHeight) : Math.min(room.height - 0.1, opHeight);
      panelPts = [
        getWallPoint(startAlong, y1),
        getWallPoint(endAlong, y1),
        getWallPoint(endAlong, y2),
        getWallPoint(startAlong, y2),
      ];
    }

    const handleOpeningPointerMove = (e: React.PointerEvent) => {
      if (!openingDragRef.current || draggingOpeningId !== op.id || isPreviewing) return;
      const deltaScreenX = e.clientX - openingDragRef.current.clientX;
      const deltaScreenY = e.clientY - openingDragRef.current.clientY;

      let dAlong = 0;
      if (se === 1) {
        dAlong =
          op.wall === 'north' || op.wall === 'south'
            ? deltaScreenX / S
            : deltaScreenY / S;
      } else {
        const d_rx = deltaScreenX / (S * 1.2);
        const d_rz = deltaScreenY / (S * 1.2 * Math.max(0.15, sinPitch));
        const dxRoom = d_rx * cosYaw + d_rz * sinYaw;
        const dzRoom = -d_rx * sinYaw + d_rz * cosYaw;
        dAlong = op.wall === 'north' || op.wall === 'south' ? dxRoom : dzRoom;
      }

      const maxOff = Math.max(0.1, wallLen - op.width - 0.1);
      const nextOff = Number(
        Math.max(0.1, Math.min(maxOff, openingDragRef.current.startOffset + dAlong)).toFixed(2),
      );
      updateOpening(op.id, { offsetFromCorner: nextOff });
    };

    openingElements.push(
      <g
        key={`opening-${op.id}`}
        pointerEvents={placingOpening ? 'none' : undefined}
        className={isPreviewing ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}
        onClick={(e) => {
          e.stopPropagation();
          selectFurniture(null);
          setSelectedOpeningId(op.id);
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          selectFurniture(null);
          setSelectedOpeningId(op.id);
          if (!isPreviewing) {
            setDraggingOpeningId(op.id);
            openingDragRef.current = {
              clientX: e.clientX,
              clientY: e.clientY,
              startOffset: op.offsetFromCorner,
            };
            try {
              (e.currentTarget as SVGGElement).setPointerCapture(e.pointerId);
            } catch {}
          }
        }}
        onPointerMove={handleOpeningPointerMove}
        onPointerUp={(e) => {
          if (draggingOpeningId === op.id) {
            setDraggingOpeningId(null);
            openingDragRef.current = null;
            try {
              (e.currentTarget as SVGGElement).releasePointerCapture(e.pointerId);
            } catch {}
          }
        }}
      >
        {/* 3D panel on visible back wall */}
        {panelPts && (
          <>
            <polygon
              points={formatPoints(panelPts)}
              fill={
                op.type === 'window'
                  ? '#DCE9F2'
                  : op.type === 'archway'
                  ? '#E8DFC8'
                  : '#8B6244'
              }
              stroke={isOpSelected ? '#B5744C' : '#FAF6EE'}
              strokeWidth={isOpSelected ? 3.5 : 2.5}
              opacity={wallOpacity}
            />
            {/* Window cross-mullions & subtle glass sheen */}
            {op.type === 'window' && (() => {
              const midAlong = (startAlong + endAlong) / 2;
              const midY = (y1 + y2) / 2;
              const v1 = getWallPoint(midAlong, y1);
              const v2 = getWallPoint(midAlong, y2);
              const h1 = getWallPoint(startAlong, midY);
              const h2 = getWallPoint(endAlong, midY);
              const s1 = getWallPoint(startAlong + (endAlong - startAlong) * 0.18, y2 - (y2 - y1) * 0.15);
              const s2 = getWallPoint(startAlong + (endAlong - startAlong) * 0.42, y1 + (y2 - y1) * 0.35);
              return (
                <>
                  <line x1={v1[0]} y1={v1[1]} x2={v2[0]} y2={v2[1]} stroke="#FAF6EE" strokeWidth={1.6} opacity={wallOpacity} />
                  <line x1={h1[0]} y1={h1[1]} x2={h2[0]} y2={h2[1]} stroke="#FAF6EE" strokeWidth={1.6} opacity={wallOpacity} />
                  <line x1={s1[0]} y1={s1[1]} x2={s2[0]} y2={s2[1]} stroke="rgba(255,255,255,0.65)" strokeWidth={2.5} strokeLinecap="round" opacity={wallOpacity} />
                </>
              );
            })()}
            {/* Door handle (brass lever + backplate) */}
            {op.type === 'door' && (() => {
              const handleAlong = startAlong + (endAlong - startAlong) * 0.82;
              const hBase = getWallPoint(handleAlong, 1.0);
              const hTip = getWallPoint(handleAlong - 0.1, 1.0);
              const pTop = getWallPoint(handleAlong, 1.08);
              const pBot = getWallPoint(handleAlong, 0.92);
              return (
                <>
                  <line x1={pTop[0]} y1={pTop[1]} x2={pBot[0]} y2={pBot[1]} stroke="#C59B27" strokeWidth={4} strokeLinecap="round" opacity={wallOpacity} />
                  <line x1={hBase[0]} y1={hBase[1]} x2={hTip[0]} y2={hTip[1]} stroke="#E2C15A" strokeWidth={3} strokeLinecap="round" opacity={wallOpacity} />
                </>
              );
            })()}
          </>
        )}
        {/* 2D Floorplan line (only shown in 2D view so 3D walls stay clean) */}
        {se === 1 && (
          <>
            <line
              x1={floorP1[0]}
              y1={floorP1[1]}
              x2={floorP2[0]}
              y2={floorP2[1]}
              stroke={
                isOpSelected
                  ? '#B5744C'
                  : op.type === 'window'
                  ? '#6BA3C8'
                  : '#B5744C'
              }
              strokeWidth={6}
              strokeLinecap="round"
              opacity={0.95}
            />
            <line
              x1={floorP1[0]}
              y1={floorP1[1]}
              x2={floorP2[0]}
              y2={floorP2[1]}
              stroke="transparent"
              strokeWidth={18}
            />
          </>
        )}
      </g>,
    );
  });

  // Snapshot where room surfaces end so openings render on walls (behind furniture & curtains)
  const surfaceEndIdx = polygons.length;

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
    const customColor = item.color && item.color !== catalogItem?.defaultColor ? item.color : undefined;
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
          fill: getMatColor(box.material, lum, 1, customColor, box.color),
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
        topFill: getMatColor(box.material, 1.05, 1, customColor, box.color),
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
        // Subtle directional soft shadow, clamped strictly inside the room boundary
        const shadowShift = Math.min(item.dimensions.height, 1.4) * 0.08;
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
          const rx = Math.max(0.02, Math.min(room.width - 0.02, item.position.x + dx * cosR - dz * sinR + shadowShift));
          const rz = Math.max(0.02, Math.min(room.length - 0.02, item.position.z + dx * sinR + dz * cosR + shadowShift));
          return projectPoint(rx, 0, rz);
        });

        addPoly(shadowCorners, 'rgba(22, 18, 14, 0.16)', {
          filter: 'url(#soft-shadow)',
          pointerEvents: 'none',
        });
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
  const selectedOpening = openings.find((o) => o.id === selectedOpeningId);

  const handlePlaceOpeningAtClick = (clientX: number, clientY: number) => {
    if (!placingOpening || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const screenX = clientX - rect.left;
    const screenY = clientY - rect.top;
    const screenCenterX = width / 2 + pan.x * se;
    const screenCenterY = height / 2 + pan.y * se + (se === 0 ? height * 0.05 : 0);

    let cx = 0;
    let cz = 0;
    if (se === 1) {
      cx = (screenX - screenCenterX) / S;
      cz = (screenY - screenCenterY) / S;
    } else {
      const rx = (screenX - screenCenterX) / (S * 1.2);
      const rz = (screenY - screenCenterY) / (S * 1.2 * Math.max(0.15, sinPitch));
      cx = rx * cosYaw + rz * sinYaw;
      cz = -rx * sinYaw + rz * cosYaw;
    }

    const roomX = Math.max(0, Math.min(room.width, cx + room.width / 2));
    const roomZ = Math.max(0, Math.min(room.length, cz + room.length / 2));

    placeOpening(nearestWall(room, roomX, roomZ));
  };

  const placeOpening = ({wall, along}: WallTarget) => {
    if (!placingOpening) return;
    const wallLength = wall === 'north' || wall === 'south' ? room.width : room.length;
    const openingWidth = placingOpening === 'door' ? 0.9 : 1.4;
    const maxOffset = Math.max(0.1, wallLength - openingWidth - 0.1);
    const offset = Number(
      Math.max(0.1, Math.min(maxOffset, along - openingWidth / 2)).toFixed(2),
    );

    addOpening({
      type: placingOpening,
      wall,
      offsetFromCorner: offset,
      width: Math.min(openingWidth, wallLength - 0.2),
    });
    setPlacingOpening(null);
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full min-h-0 bg-canvas select-none overflow-hidden rounded-2xl border border-ink/10 shadow-inner ${className}`}
    >
      {/* SVG Canvas */}
      <svg
        role="region"
        aria-label="RoomWise 3D and 2D Interactive Room Viewport"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={`absolute inset-0 w-full h-full touch-none ${
          placingOpening
            ? 'cursor-crosshair'
            : isOrbiting
            ? 'cursor-grabbing'
            : activeView === '3d'
            ? 'cursor-grab'
            : 'cursor-default'
        }`}
        onPointerDown={(e) => {
          if (activeView === '2d') {
            if (!placingOpening) {
              panStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
              e.currentTarget.setPointerCapture(e.pointerId);
            }
            return;
          }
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
          if (panStart.current) {
            setPan({ x: e.clientX - panStart.current.x, y: e.clientY - panStart.current.y });
            return;
          }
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
          panStart.current = null;
          if (isOrbiting) {
            setIsOrbiting(false);
            orbitRef.current = null;
            try {
              (e.currentTarget as SVGSVGElement).releasePointerCapture(e.pointerId);
            } catch {}
          }
        }}
        onPointerCancel={() => {
          panStart.current = null;
          setIsOrbiting(false);
          orbitRef.current = null;
        }}
        onClick={(e) => {
          if (didOrbitRef.current) {
            didOrbitRef.current = false;
            return;
          }
          if (placingOpening) {
            handlePlaceOpeningAtClick(e.clientX, e.clientY);
            return;
          }
          selectFurniture(null);
          setSelectedOpeningId(null);
        }}
      >
        <defs>
          <filter id="soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
          <radialGradient id="lamp-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFE98A" stopOpacity="0.6" />
            <stop offset="55%" stopColor="#FFD86B" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFD86B" stopOpacity="0" />
          </radialGradient>
          <pattern id="floor-pattern-terrazzo" width="32" height="32" patternUnits="userSpaceOnUse">
            <polygon points="4,5 9,3 8,9" fill="rgba(194,139,99,0.28)" />
            <polygon points="18,4 23,7 19,11" fill="rgba(74,93,78,0.24)" />
            <polygon points="11,16 16,14 14,20" fill="rgba(51,50,47,0.2)" />
            <polygon points="24,20 29,18 27,25" fill="rgba(255,255,255,0.35)" />
            <polygon points="5,25 10,23 8,29" fill="rgba(139,69,19,0.18)" />
            <circle cx="22" cy="14" r="1.1" fill="rgba(22,21,19,0.14)" />
          </pattern>
          <pattern id="floor-pattern-marble" width="64" height="64" patternUnits="userSpaceOnUse">
            <path d="M0 16 C 18 8, 36 28, 64 14" fill="none" stroke="rgba(255,255,255,0.38)" strokeWidth="1.6" />
            <path d="M0 44 C 22 34, 42 54, 64 40" fill="none" stroke="rgba(167,155,142,0.24)" strokeWidth="1.1" />
            <path d="M18 0 C 26 24, 14 44, 28 64" fill="none" stroke="rgba(197,155,39,0.15)" strokeWidth="0.8" />
            <rect width="64" height="64" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />
          </pattern>
          <pattern id="wall-pattern-geometric" width="30" height="30" patternUnits="userSpaceOnUse">
            <path d="M15 0 L30 15 L15 30 L0 15 Z" fill="none" stroke="rgba(197,155,39,0.22)" strokeWidth="1" />
            <path d="M0 15 Q15 0 30 15" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.9" />
            <circle cx="15" cy="15" r="2.2" fill="rgba(197,155,39,0.16)" />
          </pattern>
          <pattern id="wall-pattern-botanical" width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M18 4 Q25 11 18 19 Q11 11 18 4 Z" fill="rgba(89,96,52,0.15)" />
            <path d="M8 22 Q14 25 11 32 Q5 28 8 22 Z" fill="rgba(154,160,140,0.2)" />
            <path d="M27 20 Q32 25 27 32 Q22 25 27 20 Z" fill="rgba(89,96,52,0.12)" />
            <path d="M18 18 Q18 28 15 35" fill="none" stroke="rgba(89,96,52,0.18)" strokeWidth="0.9" />
          </pattern>
          <pattern id="wall-pattern-brick" width="36" height="20" patternUnits="userSpaceOnUse">
            <rect x="1" y="1" width="16" height="8" rx="1" fill="rgba(181,116,76,0.14)" stroke="rgba(244,241,234,0.35)" strokeWidth="0.8" />
            <rect x="19" y="1" width="16" height="8" rx="1" fill="rgba(167,120,92,0.12)" stroke="rgba(244,241,234,0.35)" strokeWidth="0.8" />
            <rect x="-8" y="11" width="16" height="8" rx="1" fill="rgba(167,120,92,0.12)" stroke="rgba(244,241,234,0.35)" strokeWidth="0.8" />
            <rect x="10" y="11" width="16" height="8" rx="1" fill="rgba(181,116,76,0.16)" stroke="rgba(244,241,234,0.35)" strokeWidth="0.8" />
            <rect x="28" y="11" width="16" height="8" rx="1" fill="rgba(140,109,83,0.12)" stroke="rgba(244,241,234,0.35)" strokeWidth="0.8" />
          </pattern>
        </defs>
        {polygons.slice(0, surfaceEndIdx)}
        {gridLines}
        {openingElements}
        {polygons.slice(surfaceEndIdx)}
        {se < 0.9 &&
          displayedFurniture
            .filter((f) => f.category === 'lighting')
            .map((lamp) => {
              const glowPos = projectPoint(lamp.position.x, Math.max(0.4, lamp.dimensions.height * 0.88), lamp.position.z);
              const radius = Math.max(28, S * 0.65);
              return (
                <circle
                  key={`glow-${lamp.id}`}
                  cx={glowPos[0]}
                  cy={glowPos[1]}
                  r={radius}
                  fill="url(#lamp-glow)"
                  className="pointer-events-none"
                />
              );
            })}

        {/* 2D / 3D Clickable Hit Areas (flat/larger items first so smaller items on top win clicks) */}
        {[...displayedFurniture]
          .sort((a, b) => {
            const aCat = FURNITURE_CATALOG.find((c) => c.id === a.catalogItemId);
            const bCat = FURNITURE_CATALOG.find((c) => c.id === b.catalogItemId);
            const aFlat = aCat?.flat || a.dimensions.height <= 0.05 ? 0 : 1;
            const bFlat = bCat?.flat || b.dimensions.height <= 0.05 ? 0 : 1;
            if (aFlat !== bFlat) return aFlat - bFlat;
            const aArea = a.dimensions.width * a.dimensions.depth;
            const bArea = b.dimensions.width * b.dimensions.depth;
            return bArea - aArea;
          })
          .map((item) => {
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
          const supportsItem = displayedFurniture.some(child => child.supportId === item.id);

          return (
            <g
              key={`hit-${item.id}`}
              pointerEvents={placingOpening ? 'none' : undefined}
              onClick={(e) => {
                e.stopPropagation();
                selectFurniture(item.id);
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                selectFurniture(item.id);
                if (!isPreviewing) {
                  rememberItem(item.id);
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

                const rawX = dragRef.current.itemX + dxRoom;
                const rawZ = dragRef.current.itemZ + dzRoom;
                const targetX = settings.gridSnapping ? Math.round(rawX * 10) / 10 : rawX;
                const targetZ = settings.gridSnapping ? Math.round(rawZ * 10) / 10 : rawZ;

                const clamped = clampPositionToRoom(
                  targetX,
                  targetZ,
                  item.dimensions.width,
                  item.dimensions.depth,
                  item.rotationY,
                  room.width,
                  room.length,
                );

                updateFurniture(item.id, { position: clamped });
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
              onLostPointerCapture={() => { setDraggingId(null); dragRef.current = null; }}
              aria-label={item.name}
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
                  y={center[1] + (item.supportId ? -4 : supportsItem ? 12 : 4)}
                  textAnchor="middle"
                  fontFamily="var(--font-sans, sans-serif)"
                  fontSize={11}
                  fontWeight={600}
                  fill="#161513"
                  paintOrder="stroke"
                  stroke="#F4F1EA"
                  strokeWidth={2.5}
                  className="pointer-events-none select-none opacity-85"
                >
                  {item.name}
                </text>
              )}
            </g>
          );
        })}

        {/* Room dimension labels in 2D View */}
        {se === 1 && settings.showDimensionLabels && (
          <g className="pointer-events-none text-xs font-mono font-medium fill-olive">
            {/* Width along south wall */}
            {(() => {
              const p = projectPoint(room.width / 2, 0, -0.35);
              return (
                <text x={p[0]} y={p[1]} textAnchor="middle" fontSize={12} fontWeight={600}>
                  {formatLength(room.width, settings.units, 1, true)} width
                </text>
              );
            })()}
            {/* Length along west wall */}
            {(() => {
              const p = projectPoint(-0.35, 0, room.length / 2);
              return (
                <text x={p[0]} y={p[1]} textAnchor="end" fontSize={12} fontWeight={600}>
                  {formatLength(room.length, settings.units, 1, true)} length
                </text>
              );
            })()}
          </g>
        )}
      </svg>
      {activeView === '3d' && <RoomScene room={sceneRoom}
        placeOpening={placingOpening ? placeOpening : undefined}
        items={displayedFurniture} openings={openings} preview={isPreviewing} zoom={zoom} snap={settings.gridSnapping}
        selected={selectedFurnitureId} select={selectFurniture} move={updateFurniture}
        beginMove={() => { const id = useRoomStore.getState().selectedFurnitureId; if (id) rememberItem(id); }} />}
      <div className="absolute bottom-16 left-3 z-10 flex max-w-[90%] gap-2 text-xs">
        <select aria-label="Select furniture" className="max-w-44 rounded-lg border border-ink/15 bg-surface p-2" value={selectedFurnitureId ?? ''} onChange={e => selectFurniture(e.target.value || null)}>
          <option value="">Select furniture…</option>{displayedFurniture.map((item,i) => <option key={item.id} value={item.id}>{i+1}. {item.name}</option>)}
        </select>
        {selectedItem?.catalogItemId === 'ceramic-vase' && !isPreviewing && <select aria-label="Vase surface" className="rounded-lg bg-surface p-2" value={selectedItem.supportId ?? ''} onChange={e => {
          const table = furniture.find(f => f.id === e.target.value);
          updateFurniture(selectedItem.id,{ supportId: table?.id, elevation: table?.dimensions.height ?? 0, position: table?.position ?? selectedItem.position });
        }}><option value="">Floor</option>{furniture.filter(f=>f.category==='table').map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>}
        {undoMove?.projectId === projectId && !isPreviewing && <button className="rounded-lg bg-surface p-2" onClick={() => { updateFurniture(undoMove.item.id,undoMove.item); setUndoMove(null); }}>Undo move</button>}
      </div>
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

        {/* Quick-Place Door / Window */}
        <div className="hidden sm:flex items-center gap-1 bg-[#161513]/85 backdrop-blur-md p-1 rounded-full border border-white/10 shadow-lg">
          <button
            type="button"
            onClick={() => setPlacingOpening((p) => (p === 'door' ? null : 'door'))}
            className={`px-2.5 py-1 rounded-full text-xs font-sans font-medium flex items-center gap-1 cursor-pointer transition-all ${
              placingOpening === 'door'
                ? 'bg-[#B5744C] text-[#F4F1EA]'
                : 'text-white/85 hover:text-white hover:bg-white/10'
            }`}
            title="Click a wall to place a door"
          >
            <DoorOpen className="w-3.5 h-3.5" />
            <span>+ Door</span>
          </button>
          <button
            type="button"
            onClick={() => setPlacingOpening((p) => (p === 'window' ? null : 'window'))}
            className={`px-2.5 py-1 rounded-full text-xs font-sans font-medium flex items-center gap-1 cursor-pointer transition-all ${
              placingOpening === 'window'
                ? 'bg-[#B5744C] text-[#F4F1EA]'
                : 'text-white/85 hover:text-white hover:bg-white/10'
            }`}
            title="Click a wall to place a window"
          >
            <Square className="w-3.5 h-3.5" />
            <span>+ Window</span>
          </button>
        </div>
      </div>

      {/* Placement Mode Banner */}
      <AnimatePresence>
        {placingOpening && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute top-16 left-1/2 -translate-x-1/2 z-30 bg-solid text-[#F4F1EA] px-4 py-2 rounded-full shadow-xl border border-[#B5744C]/50 flex items-center gap-3 text-xs font-sans"
          >
            <span className="w-2 h-2 rounded-full bg-[#B5744C] animate-pulse" />
            <span>
              Click near any wall to place a <strong className="capitalize">{placingOpening}</strong>
            </span>
            <button
              type="button"
              onClick={() => setPlacingOpening(null)}
              className="p-0.5 rounded-full hover:bg-white/15 cursor-pointer"
              title="Cancel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Right: AI Preview Mode Badge & Compare Button */}
      <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
        {isPreviewing && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-2 bg-[#B5744C] text-[#F4F1EA] px-3.5 py-1.5 rounded-full shadow-md text-xs font-sans font-semibold tracking-wide"
          >
            <Sparkles className={`w-3.5 h-3.5 ${settings.reducedMotion ? '' : 'animate-spin'}`} />
            <span>Preview · Apply to edit</span>
          </motion.div>
        )}

        {isPreviewing && (
          <button
            type="button"
            onClick={() => setCompareWithOriginal((prev) => !prev)}
            className={`px-3 py-1.5 rounded-full text-xs font-sans font-medium transition-all shadow-md cursor-pointer flex items-center gap-1.5 ${
              compareWithOriginal
                ? 'bg-solid text-[#F4F1EA]'
                : 'bg-surface/90 backdrop-blur-sm text-ink hover:bg-surface border border-ink/10'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{compareWithOriginal ? 'Showing Original Room' : 'Compare Original'}</span>
          </button>
        )}
      </div>

      {/* Selected Furniture Quick-Control Bar (Bottom Center) */}
      <AnimatePresence>
        {selectedItem && !isPreviewing && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="group"
            aria-label="Selected furniture controls"
            className={`absolute ${toolbarPosition} inset-x-3 mx-auto w-fit max-w-[calc(100%-1.5rem)] z-20 bg-[#161513]/95 backdrop-blur-md text-[#F4F1EA] px-4 py-2.5 rounded-2xl shadow-2xl flex flex-wrap justify-center items-center gap-x-3 gap-y-1 text-xs font-sans border border-white/10`}
          >
            <div className={`flex min-w-0 max-w-full flex-col ${width < 480 ? 'basis-full text-center' : ''}`}>
              <span className="truncate font-semibold text-white" title={selectedItem.name}>{selectedItem.name}</span>
              <span className="whitespace-nowrap text-[11px] text-white/75 font-mono">
                {formatLength(selectedItem.dimensions.width, settings.units)} ×{' '}
                {formatLength(selectedItem.dimensions.depth, settings.units)} | x:{' '}
                {formatLength(selectedItem.position.x, settings.units)}, z:{' '}
                {formatLength(selectedItem.position.z, settings.units)}
              </span>
            </div>

            {width >= 480 && <div className="h-4 w-px bg-white/20" />}

            {/* Color Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowColorPicker((v) => !v)}
                className={`p-1.5 rounded-full cursor-pointer transition-colors flex items-center gap-1.5 ${
                  showColorPicker
                    ? 'bg-white/20 text-white'
                    : 'hover:bg-white/15 text-white/90 hover:text-white'
                }`}
                title="Change color"
              >
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white/40"
                  style={{ backgroundColor: selectedItem.color || '#CBBBA7' }}
                />
                <span>Color</span>
              </button>

              {showColorPicker && (
                <div className={`absolute bottom-10 ${width < 480 ? 'left-0 w-44 flex-wrap' : 'left-1/2 -translate-x-1/2'} bg-[#161513]/95 backdrop-blur-md border border-white/15 rounded-2xl p-2.5 shadow-2xl flex items-center gap-2 whitespace-nowrap`}>
                  {FURNITURE_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => {
                        updateFurniture(selectedItem.id, { color: preset.hex });
                        setShowColorPicker(false);
                      }}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 ${
                        selectedItem.color === preset.hex ? 'border-white scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                      title={preset.name}
                    />
                  ))}
                  <label
                    className="w-6 h-6 rounded-full border border-white/30 bg-gradient-to-tr from-[#B5744C] via-[#DEC8A8] to-[#596034] cursor-pointer flex items-center justify-center overflow-hidden hover:scale-110 transition-transform"
                    title="Custom color"
                  >
                    <input
                      type="color"
                      value={selectedItem.color || '#CBBBA7'}
                      onChange={(e) => updateFurniture(selectedItem.id, { color: e.target.value })}
                      className="opacity-0 w-0 h-0"
                    />
                    <Palette className="w-3 h-3 text-white drop-shadow" />
                  </label>
                  {selectedItem.color && (
                    <button
                      type="button"
                      onClick={() => {
                        updateFurniture(selectedItem.id, { color: undefined });
                        setShowColorPicker(false);
                      }}
                      className="text-[11px] text-white/70 hover:text-white px-1.5 cursor-pointer"
                      title="Reset to default color"
                    >
                      Reset
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Rotate by 45 degrees */}
            <button
              type="button"
              onClick={() => {
                const nextRot = (selectedItem.rotationY + Math.PI / 4) % (Math.PI * 2);
                const clamped = clampPositionToRoom(
                  selectedItem.position.x,
                  selectedItem.position.z,
                  selectedItem.dimensions.width,
                  selectedItem.dimensions.depth,
                  nextRot,
                  room.width,
                  room.length,
                );
                updateFurniture(selectedItem.id, { rotationY: nextRot, position: clamped });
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

        {!selectedItem && selectedOpening && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className={`absolute ${toolbarPosition} inset-x-3 mx-auto w-fit max-w-[calc(100%-1.5rem)] z-20 bg-[#161513]/95 backdrop-blur-md text-[#F4F1EA] px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs font-sans border border-white/10`}
          >
            <div className="flex flex-col">
              <span className="font-semibold text-white capitalize">{selectedOpening.type}</span>
              <span className="text-[11px] text-white/60 font-mono">
                {selectedOpening.wall} wall · {formatLength(selectedOpening.width, settings.units)} wide · drag to slide
              </span>
            </div>

            <div className="h-4 w-[1px] bg-white/20" />

            <button
              type="button"
              onClick={() => {
                removeOpening(selectedOpening.id);
                setSelectedOpeningId(null);
              }}
              className="p-1.5 hover:bg-red-500/30 text-red-300 hover:text-red-200 rounded-full cursor-pointer transition-colors flex items-center gap-1"
              title="Delete opening"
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
          {formatLength(room.width, settings.units)} × {formatLength(room.length, settings.units)} (
          {formatArea(room.width * room.length, settings.units)})
        </span>
        <span className="text-white/40">|</span>
        <span>{displayedFurniture.length} items</span>
      </div>
    </div>
  );
}

export default React.memo(RoomViewport);
