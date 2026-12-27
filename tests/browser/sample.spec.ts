import AxeBuilder from "@axe-core/playwright";
import {expect, type Page, test} from "@playwright/test";
import {allHexes, createMap, hexCenter, type HexId, type HexMapData, LIMITS} from "../../src/core/index.ts";

const STORAGE_KEY = "hexmap-sample";
const button = (page: Page, name: string) => page.getByRole("button", {name, exact: true});
const canvas = (page: Page) => page.getByRole("application", {name: "Hex map"});

/** Where a hex is on the screen now. */
const spot = (page: Page, hex: HexId) => canvas(page).evaluate((element, {x, y}) => {
    const point = new DOMPoint(x, y).matrixTransform((element as unknown as SVGSVGElement).getScreenCTM()!);
    return {x: point.x, y: point.y};
}, hexCenter(hex));

async function clickHex(page: Page, hex: HexId) {
    const {x, y} = await spot(page, hex);
    await page.mouse.click(x, y);
}

async function drag(page: Page, ...hexes: HexId[]) {
    const spots = await Promise.all(hexes.map((hex) => spot(page, hex)));
    await page.mouse.move(spots[0]!.x, spots[0]!.y);
    await page.mouse.down();
    for (const {x, y} of spots.slice(1)) await page.mouse.move(x, y);
    await page.mouse.up();
}

/** What the browser has stored, once it matches. */
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), STORAGE_KEY) as Promise<HexMapData | null>;
const expectStored = (page: Page, read: (map: HexMapData | null) => unknown) => expect.poll(async () => read(await stored(page)));

async function openBlank(page: Page, columns = 12, rows = 8) {
    await button(page, "New map").click();
    await page.getByLabel("Columns").fill(String(columns));
    await page.getByLabel("Rows").fill(String(rows));
    await button(page, "Create map").click();
    await expect(page.getByText("On this map (0)")).toBeVisible();
}

test.beforeEach(async ({page}) => {
    page.on("pageerror", (error) => {
        throw error;
    });
    await page.goto("");
});

test("draws terrain on a blank map without gaps, keeps it after a reload, and takes it back", async ({page}) => {
    await openBlank(page);
    await button(page, "Terrain").click();
    await button(page, "Mountains").click();
    await drag(page, "3,3", "8,3");
    const row = Object.fromEntries([3, 4, 5, 6, 7, 8].map((column) => [`${column},3`, "mountains"]));
    await expectStored(page, (map) => map?.terrain).toEqual(row);
    await button(page, "Sea").click();
    await clickHex(page, "4,3");
    await expectStored(page, (map) => map?.terrain["4,3"]).toBe("sea");
    await button(page, "Undo").click();
    await expectStored(page, (map) => map?.terrain).toEqual(row);
    await button(page, "Undo").click();
    await expectStored(page, (map) => map?.terrain).toEqual({});
    await button(page, "Redo").click();
    await expectStored(page, (map) => map?.terrain).toEqual(row);
    await page.reload();
    await expect(page.locator(".hexmap-hex.hexmap-mountains")).toHaveCount(6);
});

test("draws a river, and the eraser takes the river before the terrain", async ({page}) => {
    await openBlank(page);
    await button(page, "Terrain").click();
    await drag(page, "3,3", "6,3");
    await button(page, "River").click();
    await drag(page, "3,3", "6,3");
    await expectStored(page, (map) => map?.rivers).toEqual(["3,3/4,3", "4,3/5,3", "5,3/6,3"]);
    await button(page, "Eraser").click();
    await clickHex(page, "6,3");
    await expectStored(page, (map) => [map?.rivers.length, map?.terrain["6,3"]]).toEqual([2, "forest"]);
    await clickHex(page, "6,3");
    await expectStored(page, (map) => map?.terrain["6,3"]).toBeUndefined();
});

test("adds a location, renames it and moves it", async ({page}) => {
    await openBlank(page);
    await button(page, "Location").click();
    await button(page, "Castle").click();
    await page.getByLabel("Name", {exact: true}).fill("Highkeep");
    await clickHex(page, "5,5");
    await expect(page.locator(".hexmap-label")).toHaveText("Highkeep");
    const details = page.getByRole("region", {name: "Hex 5,5"});
    await details.getByLabel("Name").fill("Lowkeep");
    await details.getByLabel("Name").press("Enter");
    await expect(page.locator(".hexmap-label")).toHaveText("Lowkeep");
    await details.getByRole("button", {name: "Move", exact: true}).click();
    await clickHex(page, "7,2");
    await expectStored(page, (map) => map?.markers.map(({hex, label}) => [hex, label])).toEqual([["7,2", "Lowkeep"]]);
});

test("puts a known location on the map, finds it by name and moves it", async ({page}) => {
    await openBlank(page);
    await button(page, "Location").click();
    const known = page.getByRole("group", {name: "Known locations"});
    await page.getByLabel("Search known locations").fill("DEEP");
    await expect(known.getByRole("button")).toHaveText(["New location", "Deepmaw"]);
    await known.getByRole("button", {name: "Deepmaw"}).click();
    await clickHex(page, "3,3");
    await expect(known.getByRole("button", {name: "Deepmaw"})).toContainText("3,3");
    await clickHex(page, "6,4");
    await expectStored(page, (map) => map?.markers).toEqual([{id: "deepmaw", type: "location", hex: "6,4", icon: "cave", label: "Deepmaw"}]);
    await page.getByLabel("Search known locations").fill("nowhere");
    await expect(page.getByText("No known location has this name.")).toBeVisible();
});

test("shows many markers on one hex as a number, and all of them in the details", async ({page}) => {
    await openBlank(page);
    await button(page, "Location").click();
    await page.getByLabel("Name", {exact: true}).fill("The Very Long Name of a Forgotten Monastery in the Northern Mountains");
    await clickHex(page, "5,5");
    await button(page, "Travelers").click();
    for (const name of ["The Lantern Company", "Aria Fenn", "Borin", "Selwyn Oke"]) {
        await button(page, name).click();
        await clickHex(page, "5,5");
    }
    await expect(page.locator(".hexmap-more")).toHaveText("+3");
    await button(page, "Select").click();
    await expect(page.getByRole("region", {name: "Hex 5,5"}).getByRole("heading", {level: 3})).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("tracks a journey by dragging and takes the last step back", async ({page}) => {
    await openBlank(page);
    await button(page, "Travelers").click();
    await button(page, "Aria Fenn").click();
    await clickHex(page, "2,2");
    await clickHex(page, "4,3");
    await button(page, "Select").click();
    await drag(page, "4,3", "6,4", "8,5");
    await expectStored(page, (map) => map?.markers[0]).toMatchObject({hex: "8,5", journey: ["2,2", "4,3"]});
    await expect(page.locator(".hexmap-journey")).toHaveCount(1);
    await expect(page.getByText("2 steps so far")).toBeVisible();
    await button(page, "Remove last step").click();
    await expectStored(page, (map) => map?.markers[0]).toMatchObject({hex: "4,3", journey: ["2,2"]});
});

test("visits a hex twice, takes moves back, and removes a traveler with the journey", async ({page}) => {
    await openBlank(page);
    await button(page, "Travelers").click();
    for (const hex of ["2,2", "3,2", "4,2", "3,2"]) await clickHex(page, hex);
    const group = (map: HexMapData | null) => map?.markers[0];
    await expectStored(page, group).toMatchObject({hex: "3,2", journey: ["2,2", "3,2", "4,2"]});
    await button(page, "Undo").click();
    await expectStored(page, group).toMatchObject({hex: "4,2", journey: ["2,2", "3,2"]});
    await page.getByLabel("Journeys").uncheck();
    await expect(page.locator(".hexmap-journey")).toHaveCount(0);
    await page.getByLabel("Journeys").check();
    await button(page, "Select").click();
    await clickHex(page, "4,2");
    await button(page, "Remove").click();
    await expect(page.locator(".hexmap-journey")).toHaveCount(0);
    await button(page, "Undo").click();
    await expectStored(page, group).toMatchObject({hex: "4,2", journey: ["2,2", "3,2"]});
});

test("moves a traveler with the keyboard", async ({page}) => {
    await openBlank(page, 5, 5);
    await button(page, "Travelers").press("Enter");
    await canvas(page).focus();
    await page.keyboard.press("Enter");
    await button(page, "Select").press("Enter");
    await canvas(page).focus();
    await page.keyboard.press("Enter");
    await button(page, "Move").press("Enter");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expectStored(page, (map) => map?.markers[0]).toMatchObject({hex: "4,3", journey: ["3,3"]});
});

test("works with the keyboard alone", async ({page}) => {
    await openBlank(page, 5, 5);
    await button(page, "Terrain").press("Enter");
    await button(page, "Lake").press("Enter");
    await canvas(page).focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Hex 4,3, Lake")).toBeAttached();
    await button(page, "River").press("Enter");
    await canvas(page).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expectStored(page, (map) => [map?.terrain, map?.rivers.length]).toEqual([{"4,3": "lake"}, 2]);
    await page.keyboard.press("ControlOrMeta+z");
    await expectStored(page, (map) => map?.rivers).toEqual([]);
});

test("only shows the map when nobody edits", async ({page}) => {
    await button(page, "Stop editing").click();
    await expect(button(page, "Terrain")).toBeHidden();
    const before = await canvas(page).getAttribute("viewBox");
    await clickHex(page, "14,10");
    await expect(page.getByRole("heading", {name: "Lakeholm"})).toBeVisible();
    await expect(button(page, "Remove")).toBeHidden();
    await drag(page, "14,10", "16,12");
    expect(await canvas(page).getAttribute("viewBox")).not.toBe(before);
    expect(await stored(page)).toBeNull();
});

test("keeps the hex under the mouse in place while zooming", async ({page}) => {
    const {x, y} = await spot(page, "20,12");
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, -300);
    await expect.poll(async () => canvas(page).evaluate((element) => (element as unknown as SVGSVGElement).viewBox.baseVal.width)).toBeLessThan(45);
    const after = await spot(page, "20,12");
    expect(Math.hypot(after.x - x, after.y - y)).toBeLessThan(1);
});

test("restores the sample, and ignores a broken stored map", async ({page}) => {
    await openBlank(page);
    await button(page, "Restore sample").click();
    await expect(page.getByText("On this map (11)")).toBeVisible();
    await page.evaluate((key) => localStorage.setItem(key, "{\"version\":1}"), STORAGE_KEY);
    await page.reload();
    await expect(page.getByText("On this map (11)")).toBeVisible();
});

test("draws quickly on the largest map", async ({page, browserName}) => {
    test.skip(browserName !== "chromium", "Only Chromium tells how long the page has worked");
    const map = createMap(LIMITS.columns, LIMITS.rows);
    await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [STORAGE_KEY, JSON.stringify({...map, terrain: Object.fromEntries(allHexes(map).map((hex) => [hex, "forest"]))})]);
    await page.reload();
    await expect(page.locator(".hexmap-hex.hexmap-forest")).toHaveCount(2_400);
    await button(page, "Terrain").click();
    await button(page, "Desert").click();
    const spots = await Promise.all(Array.from({length: 30}, (_, index) => spot(page, `${10 + index},20`)));
    const browser = await page.context().newCDPSession(page);
    await browser.send("Performance.enable");
    const worked = async () => (await browser.send("Performance.getMetrics")).metrics.find(({name}) => name === "TaskDuration")!.value * 1_000;
    await page.mouse.move(spots[0]!.x, spots[0]!.y);
    await page.mouse.down();
    const before = await worked();
    for (const {x, y} of spots) await page.mouse.move(x, y);
    await expect(page.locator(".hexmap-hex.hexmap-desert")).toHaveCount(30);
    const perHex = (await worked() - before) / 30;
    await page.mouse.up();
    console.log(`Work for each hex on the largest map: ${perHex.toFixed(1)} ms`);
    // From about 100 ms on, drawing feels slow. It is about 10 ms on a computer.
    expect(perHex).toBeLessThan(100);
});

test("one finger draws @phone", async ({page}, info) => {
    test.skip(!info.project.use.hasTouch, "Needs a touch screen");
    await button(page, "Terrain").click();
    await button(page, "Swamp").click();
    const swamps = page.locator(".hexmap-hex.hexmap-swamp");
    const before = await swamps.count();
    const {x, y} = await spot(page, "20,14");
    await page.touchscreen.tap(x, y);
    await expect(swamps).toHaveCount(before + 1);
    await button(page, "Undo").click();
    await expect(swamps).toHaveCount(before);
});

test("runs the commands of an agent, answers it, and takes them back @phone", async ({page}) => {
    await button(page, "Agent commands").click();
    const agent = page.getByRole("complementary", {name: "Agent commands"});
    await agent.getByRole("button", {name: "Run commands"}).click();
    await expect(agent.getByText("\"Broken Tower\" (ruin) is at 16,14.")).toBeVisible();
    await expect(page.locator(".hexmap-label", {hasText: "Broken Tower"})).toHaveCount(1);
    await expectStored(page, (map) => map?.markers.find(({id}) => id === "group")?.hex).toBe("16,14");
    await agent.getByRole("button", {name: "Take back"}).click();
    await expect(page.locator(".hexmap-label", {hasText: "Broken Tower"})).toHaveCount(0);
    await agent.getByLabel("Commands").fill("[{\"do\": \"remove\", \"what\": \"Lakeholn\"}]");
    await agent.getByRole("button", {name: "Run commands"}).click();
    await expect(agent.getByText("Did you mean \"Lakeholm\" (14,10)?")).toBeVisible();
    await agent.getByLabel("Commands").fill("[");
    await agent.getByRole("button", {name: "Run commands"}).click();
    await expect(agent.getByText("This is not valid JSON.")).toBeVisible();
    await agent.getByText("What an agent reads").click();
    await expect(agent.getByText("Legend: p plains")).toBeVisible();
    expect((await new AxeBuilder({page}).analyze()).violations.map(({id, nodes}) => [id, nodes.map(({html}) => html)])).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("two fingers zoom and never draw @phone", async ({page, browserName}, info) => {
    test.skip(browserName !== "chromium" || info.project.name !== "phone", "Needs a touch screen");
    await button(page, "Terrain").click();
    const box = (await canvas(page).boundingBox())!;
    const middle = {x: box.x + box.width / 2, y: box.y + box.height * 0.7};
    const width = () => canvas(page).evaluate((element) => (element as unknown as SVGSVGElement).viewBox.baseVal.width);
    const before = await width();
    const touch = await page.context().newCDPSession(page);
    const at = (gap: number) => [{x: middle.x - gap, y: middle.y, id: 1}, {x: middle.x + gap, y: middle.y, id: 2}];
    await touch.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: at(30).slice(0, 1)});
    await touch.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: at(30)});
    for (const gap of [45, 60, 75, 90]) await touch.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: at(gap)});
    await touch.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
    await expect.poll(width).toBeLessThan(before * 0.6);
    await expect(button(page, "Undo")).toBeDisabled();
    // One finger draws. The sample has no swamp here, so that the tap changes something.
    await button(page, "Swamp").click();
    const swamps = await page.locator(".hexmap-hex.hexmap-swamp").count();
    await page.touchscreen.tap(middle.x, middle.y);
    await expect(page.locator(".hexmap-hex.hexmap-swamp")).toHaveCount(swamps + 1);
});

for (const colorScheme of ["light", "dark"] as const) test(`is accessible in ${colorScheme} mode @phone`, async ({page}) => {
    await page.emulateMedia({colorScheme});
    const check = async () => expect((await new AxeBuilder({page}).analyze()).violations.map(({id, nodes}) => [id, nodes.map(({html}) => html)])).toEqual([]);
    await check();
    for (const tool of ["Terrain", "Location", "Travelers"]) {
        await button(page, tool).click();
        await check();
    }
    await page.getByText("On this map (11)").click();
    await page.getByRole("button", {name: /Lakeholm/}).click();
    await expect(page.getByRole("region", {name: "Hex 14,10"})).toBeVisible();
    await check();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
