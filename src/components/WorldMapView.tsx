import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Compass, Crosshair, MapPin, Minus, Plus, RotateCcw, Search } from 'lucide-react';
import {
  AmmoItem,
  ArmorItem,
  CharacterProfile,
  ErItemLocationsData,
  ItemLocationEntry,
  MapMaster,
  QuickItem,
  SpellItem,
  TalismanItem,
  WeaponItem,
} from '../types/character';
import { ItemSilhouetteIcon, SlotIconKind } from './ItemSilhouetteIcon';

export type CatalogItemKind = 'weapon' | 'armor' | 'talisman' | 'spell' | 'ammo' | 'tool';

interface MapItemRecord {
  itemKey: string; // e.g. "weapon:33200000"
  kind: CatalogItemKind;
  slotKind: SlotIconKind;
  id: number;
  name: string;
  subtitle: string;
  slotLabels: string[];
  image?: string;
  locations: ItemLocationEntry[];
}

interface WorldMapViewProps {
  character: CharacterProfile;
  weapons: WeaponItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  ammo: AmmoItem[];
  spells: SpellItem[];
  tools: QuickItem[];
  locationsData: ErItemLocationsData | null;
  locationsLoading: boolean;
  locationsError: string | null;
  focusedItemKey: string | null;
  onClearFocusedItem: () => void;
  onToggleAcquiredItem: (itemKey: string) => void;
  onOpenEquipment: () => void;
}

const SOURCE_LABELS: Record<string, string> = {
  treasure: 'World Pickup',
  boss: 'Boss Drop',
  enemy: 'Enemy Drop',
  shop: 'Merchant / Shop',
  quest: 'Quest Reward',
  remembrance: 'Remembrance',
  event: 'Event Reward',
};

const KIND_LABELS: Record<CatalogItemKind, string> = {
  weapon: 'Armament',
  armor: 'Armor',
  talisman: 'Talisman',
  spell: 'Spell',
  ammo: 'Ammo',
  tool: 'Quick Item',
};

const STAGE_SIZE = 1000; // Logical square coordinate frame for smooth CSS transforms
const MIN_ZOOM = 0.32;
const MAX_ZOOM = 7;

export const WorldMapView: React.FC<WorldMapViewProps> = ({
  character,
  weapons,
  armor,
  talismans,
  ammo,
  spells,
  tools,
  locationsData,
  locationsLoading,
  locationsError,
  focusedItemKey,
  onClearFocusedItem,
  onToggleAcquiredItem,
  onOpenEquipment,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapImagesRef = useRef<Partial<Record<MapMaster, HTMLImageElement>>>({});

  const [layer, setLayer] = useState<MapMaster>('M00');
  const [showRegions, setShowRegions] = useState(true);
  const [showGraces, setShowGraces] = useState(false);
  const [listMode, setListMode] = useState<'build' | 'catalog'>('build');
  const [buildFilter, setBuildFilter] = useState<'all' | 'remaining' | 'obtained'>('all');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedItemKey, setSelectedItemKey] = useState<string | null>(null);
  const [selectedLocIndex, setSelectedLocIndex] = useState(0);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });
  const [loadedLayers, setLoadedLayers] = useState<Record<MapMaster, boolean>>({
    M00: false,
    M01: false,
  });

  // Pan & zoom state (tx, ty in viewport pixels; zoom scales STAGE_SIZE)
  const [view, setView] = useState<{ tx: number; ty: number; zoom: number }>({
    tx: 0,
    ty: 0,
    zoom: 1,
  });
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    origTx: number;
    origTy: number;
    moved: boolean;
  } | null>(null);

  const mapSize = locationsData?.mapSize || 10496;
  const acquiredSet = useMemo(
    () => new Set(character.acquiredItemKeys || []),
    [character.acquiredItemKeys]
  );

  const weaponsById = useMemo(() => new Map(weapons.map((w) => [w.id, w])), [weapons]);
  const armorById = useMemo(() => new Map(armor.map((a) => [a.id, a])), [armor]);
  const talismansById = useMemo(() => new Map(talismans.map((t) => [t.id, t])), [talismans]);
  const ammoById = useMemo(() => new Map(ammo.map((a) => [a.id, a])), [ammo]);
  const spellsById = useMemo(() => new Map(spells.map((s) => [s.id, s])), [spells]);
  const toolsById = useMemo(() => new Map(tools.map((q) => [q.id, q])), [tools]);

  const getLocations = useCallback(
    (key: string): ItemLocationEntry[] => locationsData?.items[key] || [],
    [locationsData]
  );

  // Build unique equipped items list preserving slot context
  const buildRecords = useMemo<MapItemRecord[]>(() => {
    const slots = character.equipmentSlots;
    const map = new Map<string, MapItemRecord>();

    const pushEntry = (
      kind: CatalogItemKind,
      slotKind: SlotIconKind,
      id: number | null,
      slotLabel: string
    ) => {
      if (id === null) return;
      const itemKey = `${kind}:${id}`;
      const existing = map.get(itemKey);
      if (existing) {
        if (!existing.slotLabels.includes(slotLabel)) {
          existing.slotLabels.push(slotLabel);
        }
        return;
      }

      let name = `#${id}`;
      let subtitle: string = KIND_LABELS[kind];
      let image: string | undefined;

      if (kind === 'weapon') {
        const w = weaponsById.get(id);
        if (!w) return;
        name = w.name;
        subtitle = w.category;
        image = w.image;
      } else if (kind === 'armor') {
        const a = armorById.get(id);
        if (!a) return;
        name = a.name;
        subtitle = a.category;
        image = a.image;
      } else if (kind === 'talisman') {
        const t = talismansById.get(id);
        if (!t) return;
        name = t.name;
        subtitle = 'Talisman';
        image = t.image;
      } else if (kind === 'spell') {
        const s = spellsById.get(id);
        if (!s) return;
        name = s.name;
        subtitle = s.category;
        image = s.image;
      } else if (kind === 'ammo') {
        const m = ammoById.get(id);
        if (!m) return;
        name = m.name;
        subtitle = m.category;
        image = m.image;
      } else if (kind === 'tool') {
        const q = toolsById.get(id);
        if (!q) return;
        name = q.name;
        subtitle = q.category;
        image = q.image;
      }

      map.set(itemKey, {
        itemKey,
        kind,
        slotKind,
        id,
        name,
        subtitle,
        slotLabels: [slotLabel],
        image,
        locations: getLocations(itemKey),
      });
    };

    slots.rightHand.forEach((id, i) => pushEntry('weapon', 'rightHand', id, `R${i + 1}`));
    slots.leftHand.forEach((id, i) => pushEntry('weapon', 'leftHand', id, `L${i + 1}`));
    pushEntry('armor', 'head', slots.head, 'Head');
    pushEntry('armor', 'chest', slots.chest, 'Chest');
    pushEntry('armor', 'arms', slots.arms, 'Arms');
    pushEntry('armor', 'legs', slots.legs, 'Legs');
    slots.talismans.forEach((id, i) => pushEntry('talisman', 'talisman', id, `Talisman ${i + 1}`));
    slots.spells.forEach((id, i) => pushEntry('spell', 'spell', id, `Spell ${i + 1}`));
    slots.arrows.forEach((id, i) => pushEntry('ammo', 'arrows', id, `Arrow ${i + 1}`));
    slots.bolts.forEach((id, i) => pushEntry('ammo', 'bolts', id, `Bolt ${i + 1}`));
    slots.quickItems.forEach((id, i) => pushEntry('tool', 'quickItem', id, `Quick ${i + 1}`));

    return Array.from(map.values());
  }, [
    character.equipmentSlots,
    weaponsById,
    armorById,
    talismansById,
    spellsById,
    ammoById,
    toolsById,
    getLocations,
  ]);

  // Catalog search records (when user switches sidebar to Catalog Search)
  const catalogRecords = useMemo<MapItemRecord[]>(() => {
    if (listMode !== 'catalog') return [];
    const q = catalogSearch.trim().toLowerCase();
    const out: MapItemRecord[] = [];
    const pushIfMatch = (
      kind: CatalogItemKind,
      slotKind: SlotIconKind,
      id: number,
      name: string,
      subtitle: string,
      image?: string
    ) => {
      if (out.length >= 60) return;
      if (q && !name.toLowerCase().includes(q) && !subtitle.toLowerCase().includes(q)) return;
      const itemKey = `${kind}:${id}`;
      const locs = getLocations(itemKey);
      if (!q && locs.length === 0) return;
      out.push({
        itemKey,
        kind,
        slotKind,
        id,
        name,
        subtitle,
        slotLabels: [KIND_LABELS[kind]],
        image,
        locations: locs,
      });
    };

    for (const w of weapons) pushIfMatch('weapon', 'rightHand', w.id, w.name, w.category, w.image);
    for (const t of talismans) pushIfMatch('talisman', 'talisman', t.id, t.name, 'Talisman', t.image);
    for (const s of spells) pushIfMatch('spell', 'spell', s.id, s.name, s.category, s.image);
    for (const a of armor) pushIfMatch('armor', 'chest', a.id, a.name, a.category, a.image);
    for (const m of ammo) pushIfMatch('ammo', 'arrows', m.id, m.name, m.category, m.image);
    for (const tool of tools) pushIfMatch('tool', 'quickItem', tool.id, tool.name, tool.category, tool.image);

    return out;
  }, [listMode, catalogSearch, weapons, talismans, spells, armor, ammo, tools, getLocations]);

  const activeRecords = useMemo(() => {
    if (listMode === 'catalog') return catalogRecords;
    return buildRecords.filter((r) => {
      if (buildFilter === 'obtained') return acquiredSet.has(r.itemKey);
      if (buildFilter === 'remaining') return !acquiredSet.has(r.itemKey);
      return true;
    });
  }, [listMode, catalogRecords, buildRecords, buildFilter, acquiredSet]);

  const recordByKey = useMemo(() => {
    const m = new Map<string, MapItemRecord>();
    buildRecords.forEach((r) => m.set(r.itemKey, r));
    catalogRecords.forEach((r) => {
      if (!m.has(r.itemKey)) m.set(r.itemKey, r);
    });
    return m;
  }, [buildRecords, catalogRecords]);

  // Fit the landmass nicely inside the viewport
  const fitMapToViewport = useCallback((targetLayer: MapMaster) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    // Surface landmass spans roughly px: 900..7800, py: 700..8700; Underground spans 1000..6500, py: 1500..8000
    const focusPx = targetLayer === 'M00' ? 4300 : 3750;
    const focusPy = targetLayer === 'M00' ? 4700 : 4800;
    const targetSpan = targetLayer === 'M00' ? 840 : 720;
    const zoom = Math.max(
      MIN_ZOOM,
      Math.min(1.5, Math.min(rect.width, rect.height) / targetSpan)
    );

    const stageX = (focusPx / mapSize) * STAGE_SIZE;
    const stageY = (focusPy / mapSize) * STAGE_SIZE;
    setView({
      zoom,
      tx: rect.width / 2 - stageX * zoom,
      ty: rect.height / 2 - stageY * zoom,
    });
  }, [mapSize]);

  const centerOnMasterPoint = useCallback(
    (px: number, py: number, targetZoom?: number) => {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const zoom = targetZoom ?? Math.max(view.zoom, 2.6);
      const stageX = (px / mapSize) * STAGE_SIZE;
      const stageY = (py / mapSize) * STAGE_SIZE;
      setView({
        zoom,
        tx: rect.width / 2 - stageX * zoom,
        ty: rect.height / 2 - stageY * zoom,
      });
    },
    [mapSize, view.zoom]
  );

  // Initial fit on mount / locations load
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!focusedItemKey) {
        fitMapToViewport('M00');
      }
    }, 40);
    return () => window.clearTimeout(timer);
  }, [fitMapToViewport, focusedItemKey]);

  const selectItemAndCenter = useCallback(
    (itemKey: string, locIdx = 0) => {
      setSelectedItemKey(itemKey);
      const locs = getLocations(itemKey);
      const targetLoc = locs[locIdx] || locs[0];
      if (targetLoc) {
        setSelectedLocIndex(locs[locIdx] ? locIdx : 0);
        setLayer(targetLoc.master);
        centerOnMasterPoint(targetLoc.px, targetLoc.py, 2.8);
      } else {
        setSelectedLocIndex(0);
      }
    },
    [getLocations, centerOnMasterPoint]
  );

  // Handle jump-to-item from Equipment tab
  useEffect(() => {
    if (!focusedItemKey || !locationsData) return;
    if (!buildRecords.some((r) => r.itemKey === focusedItemKey)) {
      setListMode('catalog');
    }
    selectItemAndCenter(focusedItemKey, 0);
    onClearFocusedItem();
  }, [focusedItemKey, locationsData, buildRecords, selectItemAndCenter, onClearFocusedItem]);

  // Pins rendered on active layer: build items + currently inspected catalog item (if outside build)
  const visibleMarkers = useMemo(() => {
    const list: Array<{
      record: MapItemRecord;
      loc: ItemLocationEntry;
      locIdx: number;
      isBuildItem: boolean;
    }> = [];
    const buildSet = new Set(buildRecords.map((r) => r.itemKey));

    buildRecords.forEach((rec) => {
      if (buildFilter === 'obtained' && !acquiredSet.has(rec.itemKey)) return;
      if (buildFilter === 'remaining' && acquiredSet.has(rec.itemKey)) return;
      rec.locations.forEach((loc, locIdx) => {
        if (loc.master === layer) {
          list.push({ record: rec, loc, locIdx, isBuildItem: true });
        }
      });
    });

    if (selectedItemKey && !buildSet.has(selectedItemKey)) {
      const rec = recordByKey.get(selectedItemKey);
      if (rec) {
        rec.locations.forEach((loc, locIdx) => {
          if (loc.master === layer) {
            list.push({ record: rec, loc, locIdx, isBuildItem: false });
          }
        });
      }
    }

    return list;
  }, [buildRecords, buildFilter, acquiredSet, layer, selectedItemKey, recordByKey]);

  const layerPinCounts = useMemo(() => {
    let m00 = 0;
    let m01 = 0;
    buildRecords.forEach((rec) => {
      if (rec.locations.some((l) => l.master === 'M00')) m00++;
      if (rec.locations.some((l) => l.master === 'M01')) m01++;
    });
    return { M00: m00, M01: m01 };
  }, [buildRecords]);

  const mappedBuildCount = useMemo(
    () => buildRecords.filter((r) => r.locations.length > 0).length,
    [buildRecords]
  );

  // Pointer pan handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, label')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origTx: view.tx,
      origTy: view.ty,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || !d.active) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;
    setView((prev) => ({
      ...prev,
      tx: d.origTx + dx,
      ty: d.origTy + dy,
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const zoomAtPoint = (nextZoomRaw: number, clientX?: number, clientY?: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const cy = clientY !== undefined ? clientY - rect.top : rect.height / 2;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
    setView((prev) => {
      const ratio = nextZoom / prev.zoom;
      return {
        zoom: nextZoom,
        tx: cx - (cx - prev.tx) * ratio,
        ty: cy - (cy - prev.ty) * ratio,
      };
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    zoomAtPoint(view.zoom * factor, e.clientX, e.clientY);
  };

  const baseUrl = import.meta.env.BASE_URL || './';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  // Track map viewport dimensions cleanly via ResizeObserver
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize((prev) =>
          prev.width === rect.width && prev.height === rect.height
            ? prev
            : { width: rect.width, height: rect.height }
        );
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load and decode high-resolution bundled map images
  useEffect(() => {
    const src =
      layer === 'M00'
        ? `${normalizedBase}assets/maps/lands-between-surface.webp`
        : `${normalizedBase}assets/maps/lands-between-underground.webp`;

    const existing = mapImagesRef.current[layer];
    if (existing && existing.complete && existing.naturalWidth > 0) {
      setLoadedLayers((prev) => (prev[layer] ? prev : { ...prev, [layer]: true }));
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    const markReady = () => {
      if (cancelled) return;
      mapImagesRef.current[layer] = img;
      setLoadedLayers((prev) => ({ ...prev, [layer]: true }));
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(markReady).catch(markReady);
      } else {
        markReady();
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setLoadedLayers((prev) => ({ ...prev, [layer]: true }));
      }
    };
    return () => {
      cancelled = true;
    };
  }, [layer, normalizedBase]);

  // Draw crisp DPR-aware map slice onto canvas without GPU scale upsampling blur
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width: vw, height: vh } = viewportSize;
    if (vw <= 0 || vh <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const targetW = Math.max(1, Math.round(vw * dpr));
    const targetH = Math.max(1, Math.round(vh * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#111315';
    ctx.fillRect(0, 0, targetW, targetH);

    const img = mapImagesRef.current[layer];
    if (!img || !loadedLayers[layer] || img.naturalWidth <= 0) return;

    const destX = view.tx;
    const destY = view.ty;
    const destW = STAGE_SIZE * view.zoom;
    const destH = STAGE_SIZE * view.zoom;

    const visLeft = Math.max(0, destX);
    const visTop = Math.max(0, destY);
    const visRight = Math.min(vw, destX + destW);
    const visBottom = Math.min(vh, destY + destH);

    if (visRight <= visLeft || visBottom <= visTop) return;

    const imgW = img.naturalWidth;
    const imgH = img.naturalHeight;
    const sx = ((visLeft - destX) / destW) * imgW;
    const sy = ((visTop - destY) / destH) * imgH;
    const sw = ((visRight - visLeft) / destW) * imgW;
    const sh = ((visBottom - visTop) / destH) * imgH;

    const dx = visLeft * dpr;
    const dy = visTop * dpr;
    const dw = (visRight - visLeft) * dpr;
    const dh = (visBottom - visTop) * dpr;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }, [layer, loadedLayers, view, viewportSize]);

  const toViewportPos = useCallback(
    (px: number, py: number) => ({
      x: view.tx + (px / mapSize) * STAGE_SIZE * view.zoom,
      y: view.ty + (py / mapSize) * STAGE_SIZE * view.zoom,
    }),
    [view.tx, view.ty, view.zoom, mapSize]
  );

  const selectedRecord = selectedItemKey ? recordByKey.get(selectedItemKey) || null : null;
  const selectedLoc =
    selectedRecord && selectedRecord.locations[selectedLocIndex]
      ? selectedRecord.locations[selectedLocIndex]
      : selectedRecord?.locations[0] || null;

  return (
    <div className="er-panel p-4 sm:p-5 space-y-4">
      {locationsError && (
        <div
          role="alert"
          className="border border-[#8c4a45] bg-[#111315] px-4 py-2 text-xs text-[#c47a74]"
        >
          Unable to load item map coordinates: {locationsError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT / MAIN: Interactive Map Stage */}
        <div className="lg:col-span-8 space-y-3">
          {/* Map Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b er-divider pb-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setLayer('M00');
                  fitMapToViewport('M00');
                }}
                className={`px-3 py-1.5 border text-xs font-display tracking-wide transition-colors cursor-pointer ${
                  layer === 'M00'
                    ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                    : 'border-[#665D4B]/70 bg-[#111315] text-[#969A98] hover:text-[#DDD9CC]'
                }`}
              >
                Surface ({layerPinCounts.M00})
              </button>
              <button
                type="button"
                onClick={() => {
                  setLayer('M01');
                  fitMapToViewport('M01');
                }}
                className={`px-3 py-1.5 border text-xs font-display tracking-wide transition-colors cursor-pointer ${
                  layer === 'M01'
                    ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                    : 'border-[#665D4B]/70 bg-[#111315] text-[#969A98] hover:text-[#DDD9CC]'
                }`}
              >
                Underground ({layerPinCounts.M01})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showRegions}
                  onChange={(e) => setShowRegions(e.target.checked)}
                  className="accent-[#B49A62] w-3.5 h-3.5 cursor-pointer"
                />
                <span>Regions</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showGraces}
                  onChange={(e) => setShowGraces(e.target.checked)}
                  className="accent-[#B49A62] w-3.5 h-3.5 cursor-pointer"
                />
                <span>Sites of Grace</span>
              </label>

              <div className="flex items-center border border-[#665D4B] bg-[#111315]">
                <button
                  type="button"
                  onClick={() => zoomAtPoint(view.zoom / 1.3)}
                  aria-label="Zoom out"
                  className="p-1.5 text-[#DDD9CC] hover:text-[#B49A62] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 font-mono-num text-[11px] text-[#969A98] min-w-[44px] text-center">
                  {Math.round(view.zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => zoomAtPoint(view.zoom * 1.3)}
                  aria-label="Zoom in"
                  className="p-1.5 text-[#DDD9CC] hover:text-[#B49A62] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => fitMapToViewport(layer)}
                  title="Reset map view"
                  aria-label="Reset map view"
                  className="p-1.5 border-l border-[#665D4B] text-[#969A98] hover:text-[#B49A62] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Pan/Zoom Canvas */}
          <div
            ref={viewportRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className="relative w-full h-[440px] sm:h-[540px] lg:h-[600px] overflow-hidden border border-[#665D4B] bg-[#111315] select-none touch-none cursor-grab active:cursor-grabbing"
          >
            <canvas
              ref={canvasRef}
              aria-label={
                layer === 'M00' ? 'The Lands Between Surface Map' : 'The Lands Between Underground Map'
              }
              className="absolute inset-0 w-full h-full pointer-events-none block"
            />

            {/* Crisp 1:1 Viewport Overlay for Regions, Graces & Pins */}
            <div className="absolute inset-0 pointer-events-none">
              {/* Region Labels */}
              {showRegions &&
                locationsData?.regions
                  .filter((r) => r.master === layer)
                  .map((reg) => {
                    const pos = toViewportPos(reg.px, reg.py);
                    if (
                      pos.x < -140 ||
                      pos.y < -60 ||
                      pos.x > viewportSize.width + 140 ||
                      pos.y > viewportSize.height + 60
                    ) {
                      return null;
                    }
                    return (
                      <div
                        key={`${reg.master}-${reg.name}`}
                        style={{
                          left: `${pos.x}px`,
                          top: `${pos.y}px`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className="absolute pointer-events-none whitespace-nowrap px-1.5 py-0.5 bg-[#111315]/80 border border-[#665D4B]/45 text-[10px] font-display tracking-wider uppercase text-[#DDD9CC]/90"
                      >
                        {reg.name}
                      </div>
                    );
                  })}

              {/* Optional Sites of Grace */}
              {showGraces &&
                locationsData?.graces
                  .filter((g) => g.master === layer)
                  .map((g, i) => {
                    const pos = toViewportPos(g.px, g.py);
                    if (
                      pos.x < -20 ||
                      pos.y < -20 ||
                      pos.x > viewportSize.width + 20 ||
                      pos.y > viewportSize.height + 20
                    ) {
                      return null;
                    }
                    return (
                      <div
                        key={`${g.name}-${i}`}
                        title={`${g.name} (${g.area})`}
                        style={{
                          left: `${pos.x}px`,
                          top: `${pos.y}px`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className="absolute pointer-events-auto w-2.5 h-2.5 rounded-full border border-[#B49A62] bg-[#111315]/90"
                      />
                    );
                  })}

              {/* Equipment Location Pins */}
              {visibleMarkers.map(({ record, loc, locIdx }) => {
                const pos = toViewportPos(loc.px, loc.py);
                if (
                  pos.x < -40 ||
                  pos.y < -40 ||
                  pos.x > viewportSize.width + 40 ||
                  pos.y > viewportSize.height + 40
                ) {
                  return null;
                }
                const isSelected =
                  selectedItemKey === record.itemKey &&
                  (selectedLocIndex === locIdx ||
                    !record.locations[selectedLocIndex] ||
                    record.locations[selectedLocIndex]?.master !== layer);
                const isObtained = acquiredSet.has(record.itemKey);
                return (
                  <button
                    key={`${record.itemKey}-${locIdx}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedItemKey(record.itemKey);
                      setSelectedLocIndex(locIdx);
                    }}
                    title={`${record.name} — ${loc.note}`}
                    style={{
                      left: `${pos.x}px`,
                      top: `${pos.y}px`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute pointer-events-auto group cursor-pointer transition-transform ${
                      isSelected ? 'z-30' : 'z-10 hover:z-20'
                    }`}
                  >
                    <div
                      className={`relative w-8 h-8 border flex items-center justify-center shadow-md ${
                        isSelected
                          ? 'border-[#B49A62] bg-[#34383A] ring-2 ring-[#B49A62]/60'
                          : isObtained
                            ? 'border-[#665D4B]/70 bg-[#111315]/90 opacity-65'
                            : 'border-[#B49A62]/80 bg-[#202326]/95 hover:border-[#DDD9CC]'
                      }`}
                    >
                      <ItemSilhouetteIcon
                        kind={record.slotKind}
                        category={record.subtitle}
                        equipped
                        imageUrl={record.image}
                        alt={record.name}
                        className="w-6 h-6"
                      />
                      {isObtained && (
                        <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-[#B49A62] text-[#111315] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {!loadedLayers[layer] && !locationsLoading && (
              <div className="absolute inset-0 bg-[#111315]/70 flex items-center justify-center text-xs text-[#B49A62] pointer-events-none">
                Loading high-resolution map...
              </div>
            )}

            {/* Selected Pin Callout Overlay */}
            {selectedRecord && (
              <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-md border border-[#B49A62]/80 bg-[#202326]/95 p-3 space-y-2 z-40">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 er-slot p-1 flex items-center justify-center shrink-0">
                    <ItemSilhouetteIcon
                      kind={selectedRecord.slotKind}
                      category={selectedRecord.subtitle}
                      equipped
                      imageUrl={selectedRecord.image}
                      alt={selectedRecord.name}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-sm text-[#DDD9CC] truncate">
                        {selectedRecord.name}
                      </h3>
                      <span className="text-[10px] uppercase tracking-wider text-[#B49A62] shrink-0">
                        {selectedRecord.slotLabels.join(', ')}
                      </span>
                    </div>
                    {selectedLoc ? (
                      <>
                        <div className="text-xs text-[#B49A62] mt-0.5">
                          {SOURCE_LABELS[selectedLoc.source] || selectedLoc.source} ·{' '}
                          {selectedLoc.area || (selectedLoc.master === 'M01' ? 'Underground' : 'Lands Between')}
                        </div>
                        <div className="text-xs text-[#DDD9CC] mt-0.5">{selectedLoc.note}</div>
                        {selectedLoc.grace && (
                          <div className="text-[11px] text-[#969A98] mt-0.5">
                            Nearest Grace: <span className="text-[#DDD9CC]">{selectedLoc.grace}</span>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-xs text-[#969A98] mt-1">
                        No fixed world coordinate (starting class gear, DLC item, or special reward).
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t er-divider">
                  {selectedRecord.locations.length > 1 ? (
                    <div className="flex items-center gap-1 text-[11px]">
                      <span className="text-[#969A98] mr-1">Locations:</span>
                      {selectedRecord.locations.map((l, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => selectItemAndCenter(selectedRecord.itemKey, idx)}
                          className={`px-2 py-0.5 border font-mono-num cursor-pointer ${
                            idx === selectedLocIndex
                              ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                              : 'border-[#665D4B] bg-[#111315] text-[#969A98] hover:text-[#DDD9CC]'
                          }`}
                        >
                          #{idx + 1} ({l.master === 'M01' ? 'UG' : 'Surf'})
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#81745A]">
                      {selectedLoc ? 'Drag map or scroll to inspect' : ''}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleAcquiredItem(selectedRecord.itemKey)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-xs cursor-pointer ${
                      acquiredSet.has(selectedRecord.itemKey)
                        ? 'border-[#B49A62] bg-[#B49A62] text-[#111315] font-semibold'
                        : 'border-[#665D4B] bg-[#111315] text-[#DDD9CC] hover:border-[#B49A62]'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    {acquiredSet.has(selectedRecord.itemKey) ? 'Obtained' : 'Mark Obtained'}
                  </button>
                </div>
              </div>
            )}

            {locationsLoading && (
              <div className="absolute inset-0 bg-[#111315]/75 flex items-center justify-center text-xs text-[#B49A62]">
                Loading map coordinates...
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SIDEBAR: Build Equipment Checklist & Item Locator */}
        <div className="lg:col-span-4 lg:border-l lg:border-[#665D4B]/50 lg:pl-5 space-y-3">
          <div className="flex items-center justify-between border-b er-divider pb-2 gap-2">
            <div>
              <h2 className="font-display text-sm text-[#B49A62] uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="w-4 h-4" />
                Item Locator
              </h2>
              <div className="text-[11px] text-[#969A98] font-mono-num">
                {mappedBuildCount} / {buildRecords.length} equipped items mapped
              </div>
            </div>

            <div className="flex border border-[#665D4B] bg-[#111315] text-[11px]">
              <button
                type="button"
                onClick={() => setListMode('build')}
                className={`px-2.5 py-1 cursor-pointer ${
                  listMode === 'build'
                    ? 'bg-[#34383A] text-[#B49A62]'
                    : 'text-[#81745A] hover:text-[#DDD9CC]'
                }`}
              >
                My Build
              </button>
              <button
                type="button"
                onClick={() => setListMode('catalog')}
                className={`px-2.5 py-1 cursor-pointer ${
                  listMode === 'catalog'
                    ? 'bg-[#34383A] text-[#B49A62]'
                    : 'text-[#81745A] hover:text-[#DDD9CC]'
                }`}
              >
                All Items
              </button>
            </div>
          </div>

          {listMode === 'build' ? (
            <div className="flex items-center gap-1.5 text-[11px]">
              {(['all', 'remaining', 'obtained'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setBuildFilter(f)}
                  className={`px-2.5 py-1 border capitalize cursor-pointer ${
                    buildFilter === f
                      ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                      : 'border-[#665D4B]/70 bg-[#111315] text-[#969A98] hover:text-[#DDD9CC]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          ) : (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#81745A] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search weapon, spell, talisman, armor..."
                className="w-full pl-8 pr-3 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
              />
            </div>
          )}

          {/* Items List */}
          <div className="max-h-[490px] overflow-y-auto divide-y divide-[#665D4B]/30 border border-[#665D4B]/70 bg-[#111315]">
            {activeRecords.length === 0 ? (
              <div className="p-5 text-center space-y-2 text-xs text-[#969A98]">
                {listMode === 'build' && buildRecords.length === 0 ? (
                  <>
                    <p>No equipment or spells equipped on {character.name} yet.</p>
                    <button
                      type="button"
                      onClick={onOpenEquipment}
                      className="px-3 py-1 border border-[#B49A62] bg-[#34383A] text-[#B49A62] cursor-pointer"
                    >
                      Equip Items
                    </button>
                  </>
                ) : (
                  <p>No matching items found.</p>
                )}
              </div>
            ) : (
              activeRecords.map((rec) => {
                const isSelected = selectedItemKey === rec.itemKey;
                const isObtained = acquiredSet.has(rec.itemKey);
                const firstLoc = rec.locations[0];
                return (
                  <div
                    key={rec.itemKey}
                    className={`p-2.5 flex items-center gap-2.5 transition-colors ${
                      isSelected ? 'bg-[#34383A]/90' : 'hover:bg-[#202326]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleAcquiredItem(rec.itemKey)}
                      title={isObtained ? 'Mark as not yet obtained' : 'Mark as obtained'}
                      aria-label={`Toggle obtained for ${rec.name}`}
                      className={`w-5 h-5 border flex items-center justify-center shrink-0 cursor-pointer ${
                        isObtained
                          ? 'border-[#B49A62] bg-[#B49A62] text-[#111315]'
                          : 'border-[#665D4B] bg-[#202326] text-transparent hover:border-[#B49A62]'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => selectItemAndCenter(rec.itemKey, 0)}
                      className="min-w-0 flex-1 flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <div className="w-8 h-8 er-slot p-0.5 flex items-center justify-center shrink-0">
                        <ItemSilhouetteIcon
                          kind={rec.slotKind}
                          category={rec.subtitle}
                          equipped
                          imageUrl={rec.image}
                          alt={rec.name}
                          className="w-full h-full"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-xs font-medium truncate ${
                            isSelected
                              ? 'text-[#B49A62]'
                              : isObtained
                                ? 'text-[#969A98] line-through'
                                : 'text-[#DDD9CC]'
                          }`}
                        >
                          {rec.name}
                        </div>
                        <div className="text-[11px] text-[#969A98] truncate">
                          {firstLoc
                            ? `${firstLoc.area || (firstLoc.master === 'M01' ? 'Underground' : 'Surface')} · ${
                                SOURCE_LABELS[firstLoc.source] || firstLoc.source
                              }`
                            : 'No fixed map pin'}
                        </div>
                      </div>

                      {firstLoc ? (
                        <span className="text-[10px] font-mono-num text-[#B49A62] shrink-0 flex items-center gap-0.5">
                          <Crosshair className="w-3 h-3" />
                          {firstLoc.master === 'M01' ? 'UG' : 'Surf'}
                        </span>
                      ) : (
                        <MapPin className="w-3 h-3 text-[#665D4B] shrink-0" />
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
