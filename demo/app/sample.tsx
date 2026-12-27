"use client";

import {type SubmitEvent, useEffect, useRef, useState} from "react";
import {HexMap} from "@robertrug/hexmap";
import {applyChanges, type Change, createMap, type HexMapData, LIMITS, readMap} from "@robertrug/hexmap/core";
import {sampleMap, TRAVELERS} from "./sample-map";
import {texts} from "./texts";

const STORAGE_KEY = "hexmap-sample";

function load(): HexMapData | null {
    try {
        return readMap(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
    } catch {
        return null;
    }
}

function save(map: HexMapData | null) {
    try {
        if (map) localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
        else localStorage.removeItem(STORAGE_KEY);
        return true;
    } catch {
        return false;
    }
}

export function Sample() {
    /** A new key opens the map from scratch, without the undo steps and the zoom of the one before. */
    const [{map, key}, setCurrent] = useState({map: sampleMap, key: 0});
    const [editing, setEditing] = useState(true);
    const [saved, setSaved] = useState(true);
    const dialog = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const stored = load();
        if (stored) setCurrent({map: stored, key: 1});
    }, []);

    function update(changes: Change[]) {
        setCurrent((current) => ({...current, map: applyChanges(current.map, changes)}));
    }

    // Saves after drawing has paused, because a stroke changes the map many times a second.
    useEffect(() => {
        if (map === sampleMap) return;
        const timer = setTimeout(() => setSaved(save(map)), 250);
        return () => clearTimeout(timer);
    }, [map]);

    function open(next: HexMapData) {
        setSaved(save(next === sampleMap ? null : next));
        setCurrent(({key}) => ({map: next, key: key + 1}));
    }

    function create(event: SubmitEvent<HTMLFormElement>) {
        const form = new FormData(event.currentTarget);
        open(createMap(Number(form.get("columns")), Number(form.get("rows"))));
        setEditing(true);
    }

    return <>
        <header className="top">
            <div>
                <h1>Hexmap</h1>
                <p>{saved ? "Draw on this sample. Your changes stay in this browser." : "This browser does not store the map. Your changes last until you close the page."}</p>
            </div>
            <div className="top-actions">
                <button onClick={() => dialog.current?.showModal()} type="button">New map</button>
                <button disabled={map === sampleMap} onClick={() => open(sampleMap)} type="button">Restore sample</button>
                <button className="mode" onClick={() => setEditing(!editing)} type="button">{editing ? "Stop editing" : "Edit map"}</button>
            </div>
        </header>
        <main>
            <HexMap key={key} map={map} markerChoices={TRAVELERS} mode={editing ? "edit" : "view"} onChange={update} texts={texts}/>
        </main>
        <dialog aria-labelledby="new-map" ref={dialog}>
            <form method="dialog" onSubmit={create}>
                <h2 id="new-map">New map</h2>
                <p>You start with a blank map and draw everything yourself. It replaces the map on this page.</p>
                <div className="sizes">
                    <label>Columns, up to {LIMITS.columns}<input defaultValue={30} max={LIMITS.columns} min={3} name="columns" required type="number"/></label>
                    <label>Rows, up to {LIMITS.rows}<input defaultValue={20} max={LIMITS.rows} min={3} name="rows" required type="number"/></label>
                </div>
                <div className="dialog-actions">
                    <button onClick={() => dialog.current?.close()} type="button">Cancel</button>
                    <button className="mode" type="submit">Create map</button>
                </div>
            </form>
        </dialog>
    </>;
}
