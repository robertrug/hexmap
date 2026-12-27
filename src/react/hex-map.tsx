"use client";

import {type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useId, useLayoutEffect, useMemo, useRef, useState} from "react";
import {
    applyChanges, type Change, hexAt, hexCenter, hexId, type HexId, type HexMapData, hexLine, invertChanges, isOnMap, LIMITS,
    LOCATION_ICONS, type LocationIcon, type Marker, neighbors, parseHex, type Point, riverId, type Terrain, terrainAt, TERRAINS, validateChanges,
} from "../core/index.ts";
import {LOCATION_SYMBOLS, ToolIcon} from "./icons.tsx";
import {distinctInitials} from "./initials.ts";
import {CoastLayer, HEX_PATH, JourneyLayer, MarkerLayer, NumberLayer, RiverLayer, TerrainLayer, TerrainSymbol, TravelerIcon} from "./layers.tsx";
import type {HexMapTexts, Tool} from "./texts.ts";

/** A traveler or location of the app that players can put on the map. */
export type MarkerChoice = { readonly id: string; readonly label: string; readonly ref?: string } & (
    | { readonly type: "player" | "group"; readonly color: string }
    | { readonly type: "location"; readonly icon: LocationIcon }
);
type TravelerChoice = Extract<MarkerChoice, { color: string }>;
type LocationChoice = Extract<MarkerChoice, { icon: LocationIcon }>;

export type HexMapProps = {
    readonly map: HexMapData;
    readonly mode: "view" | "edit";
    /** Gets only what changed. Apply it with `applyChanges` and pass the new map in. */
    readonly onChange?: (changes: Change[]) => void;
    readonly markerChoices?: readonly MarkerChoice[];
    readonly renderMarkerDetails?: (marker: Marker) => ReactNode;
    readonly texts: HexMapTexts;
};

type View = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
type Gesture =
    | { readonly kind: "pan"; readonly anchor: Point; readonly start: Point; readonly hex: HexId; moved: boolean }
    | { readonly kind: "draw"; last: HexId }
    | { readonly kind: "drag"; readonly id: string; readonly from: HexId }
    | { readonly kind: "pinch"; readonly anchor: Point; readonly distance: number; readonly view: View };

const TOOLS: readonly Tool[] = ["select", "terrain", "river", "location", "player", "eraser"];
/** Fewer locations than this are found faster by looking. */
const SEARCH_FROM = 6;
/** Below this many pixels per hex radius, fingers no longer hit a hex. */
const SMALLEST_START_SCALE = 14;

function wholeMap({columns, rows}: Pick<HexMapData, "columns" | "rows">): View {
    const [first, last] = [hexCenter("1,1"), hexCenter(hexId(columns, rows))];
    const right = Math.max(last.x, rows > 1 ? hexCenter(hexId(columns, rows - 1)).x : 0);
    const x = Math.min(first.x, rows > 1 ? hexCenter("1,2").x : first.x) - 1.3;
    return {x, y: first.y - 1.4, width: right - x + 1.3, height: last.y - first.y + 2.8};
}

export function HexMap({map, mode, onChange, markerChoices = [], renderMarkerDetails, texts}: HexMapProps) {
    const whole = useMemo(() => wholeMap(map), [map.columns, map.rows]);
    const [view, setView] = useState(whole);
    const [tool, setTool] = useState<Tool>("select");
    const [terrain, setTerrain] = useState<Terrain>("forest");
    const [icon, setIcon] = useState<LocationIcon>("village");
    const [name, setName] = useState("");
    const travelers = markerChoices.filter((choice): choice is TravelerChoice => choice.type !== "location");
    const locations = markerChoices.filter((choice): choice is LocationChoice => choice.type === "location");
    const [travelerId, setTravelerId] = useState(travelers[0]?.id);
    /** Null for a new location that only exists on the map. */
    const [locationId, setLocationId] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [cursor, setCursor] = useState<HexId>(() => hexId(Math.ceil(map.columns / 2), Math.ceil(map.rows / 2)));
    const [focused, setFocused] = useState(false);
    const [selected, setSelected] = useState<HexId | null>(null);
    const [carried, setCarried] = useState<string | null>(null);
    const [dragged, setDragged] = useState<{ id: string; hex: HexId } | null>(null);
    const [riverStart, setRiverStart] = useState<HexId | null>(null);
    const [numbers, setNumbers] = useState(false);
    const [journeys, setJourneys] = useState(true);
    const [undo, setUndo] = useState<Change[][]>([]);
    const [redo, setRedo] = useState<Change[][]>([]);
    const helpId = useId();
    const nameId = useId();
    const searchId = useId();

    const svg = useRef<SVGSVGElement>(null);
    const viewNow = useRef(view);
    /** The map including changes that the app has not passed back yet, because fingers are faster than rendering. */
    const mapNow = useRef(map);
    const stroke = useRef<Change[]>([]);
    const gesture = useRef<Gesture | null>(null);
    const pointers = useRef(new Map<number, Point>());

    const editing = mode === "edit" && !!onChange;
    const activeTool = editing ? tool : "select";

    useLayoutEffect(() => {
        mapNow.current = map;
    }, [map]);

    // --- View

    function show(next: View) {
        // The center stays on the map, and the zoom within useful limits.
        const width = Math.min(Math.max(next.width, 7), whole.width * 1.6);
        const height = next.height * (width / next.width);
        const x = Math.min(Math.max(next.x + next.width / 2, whole.x), whole.x + whole.width) - width / 2;
        const y = Math.min(Math.max(next.y + next.height / 2, whole.y), whole.y + whole.height) - height / 2;
        viewNow.current = {x, y, width, height};
        setView(viewNow.current);
    }

    function scaleOf(area: View) {
        const box = svg.current!.getBoundingClientRect();
        return Math.min(box.width / area.width, box.height / area.height);
    }

    function toMap(client: Point, area = viewNow.current): Point {
        const box = svg.current!.getBoundingClientRect();
        const scale = scaleOf(area);
        return {
            x: area.x + area.width / 2 + (client.x - box.left - box.width / 2) / scale,
            y: area.y + area.height / 2 + (client.y - box.top - box.height / 2) / scale,
        };
    }

    function zoom(factor: number, anchor?: Point) {
        const area = viewNow.current;
        const fixed = anchor ?? {x: area.x + area.width / 2, y: area.y + area.height / 2};
        const limited = Math.min(Math.max(area.width * factor, 7), whole.width * 1.6) / area.width;
        show({x: fixed.x + (area.x - fixed.x) * limited, y: fixed.y + (area.y - fixed.y) * limited, width: area.width * limited, height: area.height * limited});
    }

    function centerOn(hex: HexId) {
        const {x, y} = hexCenter(hex);
        const {width, height} = viewNow.current;
        show({x: x - width / 2, y: y - height / 2, width, height});
    }

    // On a phone the whole map would be too small to use, so it starts closer to the players.
    useLayoutEffect(() => {
        const scale = scaleOf(whole);
        if (scale >= SMALLEST_START_SCALE || !scale) return;
        const factor = scale / SMALLEST_START_SCALE;
        const traveler = mapNow.current.markers.find(({type}) => type !== "location");
        const center = traveler ? hexCenter(traveler.hex) : {x: whole.x + whole.width / 2, y: whole.y + whole.height / 2};
        const [width, height] = [whole.width * factor, whole.height * factor];
        show({x: center.x - width / 2, y: center.y - height / 2, width, height});
        // Only when the map opens: later the player decides what to see.
    }, []);

    // React listens to the wheel passively, but the page must not scroll while the map zooms.
    const onWheel = useRef<(event: WheelEvent) => void>(() => {});
    onWheel.current = (event) => {
        event.preventDefault();
        const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
        zoom(Math.exp(Math.max(-120, Math.min(120, pixels)) * (event.ctrlKey ? 0.008 : 0.0022)), toMap({x: event.clientX, y: event.clientY}));
    };
    useEffect(() => {
        const element = svg.current!;
        const listener = (event: WheelEvent) => onWheel.current(event);
        element.addEventListener("wheel", listener, {passive: false});
        return () => element.removeEventListener("wheel", listener);
    }, []);

    // --- Changes

    /** Sends the changes that have an effect, and returns the ones that take them back. */
    function send(changes: readonly Change[]): Change[] {
        const effective: Change[] = [];
        const inverse: Change[] = [];
        let current = mapNow.current;
        for (const change of changes) {
            const checked = validateChanges(current, [change]);
            const back = checked.ok ? invertChanges(current, checked.changes) : [];
            if (!back.length) continue;
            effective.push(change);
            inverse.unshift(...back);
            current = applyChanges(current, [change]);
        }
        if (effective.length) {
            mapNow.current = current;
            onChange?.(effective);
        }
        return inverse;
    }

    const draw = (changes: readonly Change[]) => {
        stroke.current = [...send(changes), ...stroke.current];
    };

    /** Everything drawn since the last call becomes one step for undo. */
    function finishStroke() {
        const inverse = stroke.current;
        stroke.current = [];
        if (!inverse.length) return;
        setUndo((steps) => [...steps.slice(-199), inverse]);
        setRedo([]);
    }

    function change(changes: readonly Change[]) {
        draw(changes);
        finishStroke();
    }

    function stepBack() {
        const step = undo.at(-1);
        if (!step) return;
        const inverse = send(step);
        setUndo(undo.slice(0, -1));
        if (inverse.length) setRedo([...redo, inverse]);
    }

    function stepForward() {
        const step = redo.at(-1);
        if (!step) return;
        const inverse = send(step);
        setRedo(redo.slice(0, -1));
        if (inverse.length) setUndo([...undo, inverse]);
    }

    const markersOn = (hex: HexId) => mapNow.current.markers.filter((marker) => marker.hex === hex);

    function moveMarker(id: string, hex: HexId) {
        const marker = mapNow.current.markers.find((other) => other.id === id);
        if (!marker || marker.hex === hex) return;
        change([marker.type === "location" ? {type: "marker", marker: {...marker, hex}} : {type: "move", id, hex}]);
    }

    const riversOn = (hex: HexId) => neighbors(hex).filter((other) => mapNow.current.rivers.includes(riverId(hex, other)));

    /** The eraser removes what lies on top: first markers, then rivers, then terrain. One stroke stays on one level. */
    const eraserLevel = useRef<"markers" | "rivers" | "terrain">("terrain");

    function useToolOn(hex: HexId, from: HexId | null) {
        if (!isOnMap(mapNow.current, hex)) return;
        if (activeTool === "terrain") draw([{type: "terrain", hex, terrain}]);
        if (activeTool === "river" && from && isOnMap(mapNow.current, from)) draw([{type: "river", from, to: hex, present: true}]);
        if (activeTool === "eraser") {
            if (!from) eraserLevel.current = markersOn(hex).length ? "markers" : riversOn(hex).length ? "rivers" : "terrain";
            if (eraserLevel.current === "markers") draw(markersOn(hex).map(({id}) => ({type: "remove-marker", id})));
            if (eraserLevel.current === "rivers") draw(riversOn(hex).map((to) => ({type: "river", from: hex, to, present: false})));
            if (eraserLevel.current === "terrain") draw([{type: "terrain", hex, terrain: null}]);
        }
        if (activeTool === "location" && !from) {
            const choice = locations.find(({id}) => id === locationId);
            if (markersOn(hex).some(({type}) => type === "location")) {
                // One location for each hex. Show the one that is there.
            } else if (choice) {
                const known = mapNow.current.markers.find(({id}) => id === choice.id);
                draw([{type: "marker", marker: known ? {...known, hex} : {...choice, hex}}]);
            } else {
                draw([{type: "marker", marker: {id: crypto.randomUUID(), type: "location", hex, icon, label: name.trim() || texts.icons[icon]}}]);
                setName("");
            }
            setSelected(hex);
        }
        if (activeTool === "player" && !from) {
            const choice = travelers.find(({id}) => id === travelerId);
            if (!choice) return;
            const known = mapNow.current.markers.some(({id}) => id === choice.id);
            draw([known ? {type: "move", id: choice.id, hex} : {type: "marker", marker: {...choice, hex, journey: []}}]);
        }
    }

    function choose(hex: HexId) {
        if (!isOnMap(mapNow.current, hex)) return setSelected(null);
        setCursor(hex);
        if (carried) {
            moveMarker(carried, hex);
            setCarried(null);
        }
        setSelected(hex);
    }

    // --- Mouse and touch

    function startPinch() {
        const [a, b] = [...pointers.current.values()] as [Point, Point];
        gesture.current = {kind: "pinch", anchor: toMap({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}), distance: Math.hypot(a.x - b.x, a.y - b.y), view: viewNow.current};
    }

    function onPointerDown(event: PointerEvent<SVGSVGElement>) {
        if (event.button > 1) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const client = {x: event.clientX, y: event.clientY};
        pointers.current.set(event.pointerId, client);
        if (pointers.current.size === 2) {
            // The first finger was the start of a zoom, not of a drawing.
            const inverse = stroke.current;
            stroke.current = [];
            if (inverse.length) send(inverse);
            setDragged(null);
            return startPinch();
        }
        if (pointers.current.size > 2) return;
        const point = toMap(client);
        const hex = hexAt(point);
        const marker = editing && !carried ? markersOn(hex).at(-1) : undefined;
        if (event.button === 1 || activeTool === "select" && !marker) gesture.current = {kind: "pan", anchor: point, start: client, hex, moved: false};
        else if (activeTool === "select") gesture.current = {kind: "drag", id: marker!.id, from: hex};
        else {
            gesture.current = {kind: "draw", last: hex};
            if (isOnMap(mapNow.current, hex)) setCursor(hex);
            useToolOn(hex, null);
        }
    }

    function onPointerMove(event: PointerEvent<SVGSVGElement>) {
        const current = gesture.current;
        if (!current || !pointers.current.has(event.pointerId)) return;
        const client = {x: event.clientX, y: event.clientY};
        pointers.current.set(event.pointerId, client);
        if (current.kind === "pinch") {
            const [a, b] = [...pointers.current.values()] as [Point, Point];
            const factor = Math.min(Math.max(current.distance / Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), 7 / current.view.width), whole.width * 1.6 / current.view.width);
            const area = {...current.view, width: current.view.width * factor, height: current.view.height * factor};
            const under = toMap({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}, area);
            return show({...area, x: area.x + current.anchor.x - under.x, y: area.y + current.anchor.y - under.y});
        }
        const point = toMap(client);
        if (current.kind === "pan") {
            if (!current.moved && Math.hypot(client.x - current.start.x, client.y - current.start.y) < 6) return;
            current.moved = true;
            return show({...viewNow.current, x: viewNow.current.x + current.anchor.x - point.x, y: viewNow.current.y + current.anchor.y - point.y});
        }
        const hex = hexAt(point);
        if (current.kind === "drag") {
            if (isOnMap(mapNow.current, hex)) setDragged(hex === current.from ? null : {id: current.id, hex});
            return;
        }
        if (hex === current.last) return;
        // Fast movements skip hexes, so fill in the ones between.
        for (const next of hexLine(current.last, hex).slice(1)) {
            useToolOn(next, current.last);
            current.last = next;
        }
    }

    function onPointerEnd(event: PointerEvent<SVGSVGElement>) {
        if (!pointers.current.delete(event.pointerId)) return;
        const current = gesture.current;
        gesture.current = null;
        if (current?.kind === "draw") finishStroke();
        if (event.type === "pointercancel") return setDragged(null);
        if (current?.kind === "pan" && !current.moved) choose(current.hex);
        if (current?.kind === "drag") {
            if (dragged) moveMarker(dragged.id, dragged.hex);
            setSelected(dragged?.hex ?? current.from);
            setDragged(null);
        }
    }

    // --- Keyboard

    function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
            event.preventDefault();
            if (editing) (event.shiftKey ? stepForward : stepBack)();
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const {column, row} = parseHex(cursor)!;
        const moves: Record<string, HexId> = {
            ArrowLeft: hexId(column - 1, row), ArrowRight: hexId(column + 1, row), ArrowUp: hexId(column, row - 1), ArrowDown: hexId(column, row + 1),
        };
        const next = moves[event.key];
        if (next) {
            event.preventDefault();
            if (!isOnMap(map, next)) return;
            setCursor(next);
            const {x, y} = hexCenter(next);
            const area = viewNow.current;
            if (x < area.x + 1 || y < area.y + 1 || x > area.x + area.width - 1 || y > area.y + area.height - 1) centerOn(next);
        } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (activeTool === "select") return choose(cursor);
            if (activeTool === "river") {
                if (riverStart) hexLine(riverStart, cursor).forEach((hex, index, line) => index && useToolOn(hex, line[index - 1]!));
                setRiverStart(cursor);
            } else useToolOn(cursor, null);
            finishStroke();
        } else if (event.key === "Escape") {
            setRiverStart(null);
            setCarried(null);
            setSelected(null);
        } else if (event.key === "+" || event.key === "=") zoom(0.8);
        else if (event.key === "-") zoom(1.25);
    }

    // --- What is shown

    const describe = (hex: HexId) => [
        texts.hex(hex), texts.terrain[terrainAt(map, hex) ?? "unexplored"],
        ...(neighbors(hex).some((other) => map.rivers.includes(riverId(hex, other))) ? [texts.river] : []),
        ...map.markers.filter((marker) => marker.hex === hex).map(({label}) => label),
    ].join(", ");
    const markers = useMemo(() => dragged ? map.markers.map((marker) => marker.id === dragged.id ? {...marker, hex: dragged.hex} : marker) : map.markers, [map.markers, dragged]);
    // Offered travelers count too, so that letters don't change when someone else joins the map.
    const names = [...travelers, ...map.markers.filter(({type}) => type !== "location")].map(({label}) => label);
    const letters = useMemo(() => distinctInitials(names), [JSON.stringify(names)]);
    const wanted = search.trim().toLocaleLowerCase();
    const found = locations.filter(({label}) => label.toLocaleLowerCase().includes(wanted));
    const carriedMarker = map.markers.find(({id}) => id === carried);
    const chosen = selected && isOnMap(map, selected) ? selected : null;
    const cursorAt = hexCenter(isOnMap(map, cursor) ? cursor : "1,1");
    const outline = (hex: HexId, className: string) => {
        const {x, y} = hexCenter(hex);
        return <path className={className} d={HEX_PATH} transform={`translate(${x} ${y})`}/>;
    };

    return <div className="hexmap" data-mode={editing ? "edit" : "view"} data-tool={activeTool}>
        <div className="hexmap-frame"><div className="hexmap-area">
        <svg aria-describedby={helpId} aria-label={texts.map} className="hexmap-canvas" onBlur={() => setFocused(false)}
             onFocus={(event) => setFocused(event.currentTarget.matches(":focus-visible"))} onKeyDown={(event) => {
            setFocused(true);
            onKeyDown(event);
        }} onPointerCancel={onPointerEnd} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd}
             preserveAspectRatio="xMidYMid meet" ref={svg} role="application" tabIndex={0} viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}>
            <TerrainLayer columns={map.columns} rows={map.rows} terrain={map.terrain}/>
            <RiverLayer rivers={map.rivers} terrain={map.terrain}/>
            <CoastLayer columns={map.columns} rows={map.rows} terrain={map.terrain}/>
            {numbers ? <NumberLayer columns={map.columns} rows={map.rows}/> : null}
            {journeys ? <JourneyLayer markers={markers}/> : null}
            {chosen ? outline(chosen, "hexmap-selected") : null}
            {riverStart && activeTool === "river" ? outline(riverStart, "hexmap-selected") : null}
            <MarkerLayer letters={letters} markers={markers}/>
            {focused ? <path className="hexmap-cursor" d={HEX_PATH} transform={`translate(${cursorAt.x} ${cursorAt.y})`}/> : null}
        </svg>
        <p className="hexmap-hidden" id={helpId}>{texts.keyboardHelp}</p>
        <p aria-live="polite" className="hexmap-hidden">{focused ? describe(isOnMap(map, cursor) ? cursor : "1,1") : ""}</p>

        <div className="hexmap-side">
            <div className="hexmap-panel hexmap-view">
                <button aria-label={texts.zoomIn} onClick={() => zoom(0.7)} title={texts.zoomIn} type="button"><ToolIcon name="in"/></button>
                <button aria-label={texts.zoomOut} onClick={() => zoom(1 / 0.7)} title={texts.zoomOut} type="button"><ToolIcon name="out"/></button>
                <button aria-label={texts.showWholeMap} onClick={() => show(whole)} title={texts.showWholeMap} type="button"><ToolIcon name="all"/></button>
                <label><input checked={numbers} onChange={(event) => setNumbers(event.target.checked)} type="checkbox"/>{texts.hexNumbers}</label>
                <label><input checked={journeys} onChange={(event) => setJourneys(event.target.checked)} type="checkbox"/>{texts.journeys}</label>
            </div>
            {carriedMarker ? <p className="hexmap-panel hexmap-notice" role="status">{texts.moveHelp(carriedMarker.label)}</p> : chosen ? <section aria-label={texts.hex(chosen)} className="hexmap-panel hexmap-details">
                <header>
                    <h2>{texts.terrain[terrainAt(map, chosen) ?? "unexplored"]}</h2>
                    <p>{texts.hex(chosen)}</p>
                    <button aria-label={texts.close} onClick={() => setSelected(null)} type="button"><ToolIcon name="close"/></button>
                </header>
                {map.markers.filter(({hex}) => hex === chosen).map((marker) => <div className="hexmap-marker" key={marker.id}>
                    {editing && marker.type === "location" ? <label className="hexmap-field">{texts.name}
                        <input defaultValue={marker.label} key={marker.label} maxLength={LIMITS.label} onBlur={(event) => {
                            const label = event.target.value.trim();
                            if (label && label !== marker.label) change([{type: "marker", marker: {...marker, label}}]);
                        }} onKeyDown={(event) => {
                            if (event.key === "Enter") event.currentTarget.blur();
                        }}/></label> : <h3>{marker.label}</h3>}
                    <p>{marker.type === "location" ? texts.icons[marker.icon] : texts.steps(marker.journey.length)}</p>
                    {renderMarkerDetails?.(marker)}
                    {editing ? <div className="hexmap-actions">
                        <button onClick={() => {
                            setTool("select");
                            setCarried(marker.id);
                            svg.current?.focus();
                        }} type="button">{texts.move}</button>
                        {marker.type !== "location" && marker.journey.length ? <button onClick={() => {
                            change([{type: "remove-step", id: marker.id}]);
                            setSelected(marker.journey.at(-1)!);
                        }} type="button">{texts.removeLastStep}</button> : null}
                        <button onClick={() => change([{type: "remove-marker", id: marker.id}])} type="button">{texts.remove}</button>
                    </div> : null}
                </div>)}
            </section> : <details className="hexmap-panel hexmap-list">
                <summary>{texts.markers(map.markers.length)}</summary>
                <ul>{map.markers.map((marker) => <li key={marker.id}><button onClick={() => {
                    centerOn(marker.hex);
                    choose(marker.hex);
                }} type="button"><span>{marker.label}</span><span>{marker.hex}</span></button></li>)}</ul>
            </details>}
        </div>
        </div>
        {editing ? <div className="hexmap-panel hexmap-toolbar">
            <div className="hexmap-tools">
                {TOOLS.filter((name) => name !== "player" || travelers.length).map((name) => <button
                    aria-pressed={tool === name} className="hexmap-tool" key={name} onClick={() => {
                    setTool(name);
                    setRiverStart(null);
                    setCarried(null);
                }} type="button"><ToolIcon name={name}/><span>{texts.tools[name]}</span></button>)}
            </div>
            <div className="hexmap-options">
                <p className="hexmap-help">{texts.toolHelp[tool]}</p>
                {tool === "terrain" ? <div aria-label={texts.tools.terrain} className="hexmap-swatches" role="group">
                    {TERRAINS.map((kind) => <button aria-pressed={terrain === kind} className="hexmap-swatch" key={kind} onClick={() => setTerrain(kind)} type="button">
                        <svg aria-hidden="true" className={`hexmap-${kind}`} viewBox="-1 -1.05 2 2.1"><path className="hexmap-ground" d={HEX_PATH}/><TerrainSymbol terrain={kind}/></svg>
                        <span>{texts.terrain[kind]}</span></button>)}
                </div> : null}
                {tool === "location" && locations.length ? <>
                    {locations.length >= SEARCH_FROM ? <label className="hexmap-field" htmlFor={searchId}>{texts.searchLocations}
                        <input autoComplete="off" id={searchId} onChange={(event) => setSearch(event.target.value)} type="search" value={search}/></label> : null}
                    <div aria-label={texts.offeredLocations} className="hexmap-swatches hexmap-choices hexmap-locations" role="group">
                        <button aria-pressed={locationId === null} className="hexmap-swatch" onClick={() => setLocationId(null)} type="button"><ToolIcon name="in"/><span>{texts.newLocation}</span></button>
                        {found.map((choice) => {
                            const at = map.markers.find(({id}) => id === choice.id)?.hex;
                            return <button aria-pressed={locationId === choice.id} className="hexmap-swatch" key={choice.id} onClick={() => setLocationId(choice.id)} type="button">
                                <svg aria-hidden="true" viewBox="-.65 -.65 1.3 1.3"><path className="hexmap-location-symbol" d={LOCATION_SYMBOLS[choice.icon]}/></svg>
                                <span>{choice.label}</span>{at ? <span className="hexmap-at">{at}</span> : null}</button>;
                        })}
                    </div>
                    {found.length ? null : <p className="hexmap-help">{texts.noLocationFound}</p>}
                </> : null}
                {tool === "location" && !locations.some(({id}) => id === locationId) ? <>
                    <label className="hexmap-field" htmlFor={nameId}>{texts.name}
                        <input autoComplete="off" id={nameId} maxLength={LIMITS.label} onChange={(event) => setName(event.target.value)} placeholder={texts.icons[icon]} value={name}/></label>
                    <div aria-label={texts.tools.location} className="hexmap-swatches" role="group">
                        {LOCATION_ICONS.map((kind) => <button aria-pressed={icon === kind} className="hexmap-swatch" key={kind} onClick={() => setIcon(kind)} type="button">
                            <svg aria-hidden="true" viewBox="-.65 -.65 1.3 1.3"><path className="hexmap-location-symbol" d={LOCATION_SYMBOLS[kind]}/></svg>
                            <span>{texts.icons[kind]}</span></button>)}
                    </div>
                </> : null}
                {tool === "player" ? <div aria-label={texts.tools.player} className="hexmap-swatches hexmap-choices" role="group">
                    {travelers.map((choice) => <button aria-pressed={travelerId === choice.id} className="hexmap-swatch" key={choice.id} onClick={() => setTravelerId(choice.id)} type="button">
                        <svg aria-hidden="true" viewBox="-.75 -.75 1.5 1.5"><TravelerIcon letters={letters.get(choice.label)} marker={choice}/></svg>
                        <span>{choice.label}</span></button>)}
                </div> : null}
            </div>
            <div className="hexmap-history">
                <button disabled={!undo.length} onClick={stepBack} type="button"><ToolIcon name="undo"/><span>{texts.undo}</span></button>
                <button disabled={!redo.length} onClick={stepForward} type="button"><ToolIcon name="redo"/><span>{texts.redo}</span></button>
            </div>
        </div> : null}
        </div>
    </div>;
}
