import {defineConfig, devices} from "@playwright/test";

/** Run `PAGES_BASE_PATH=/hexmap pnpm build:demo` first: the tests use the exported sample. */
export default defineConfig({
    testDir: "tests/browser",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    use: {baseURL: "http://127.0.0.1:4173/hexmap/", trace: "retain-on-failure"},
    webServer: {command: "node --import tsx tests/browser/serve.ts", url: "http://127.0.0.1:4173/hexmap/", reuseExistingServer: !process.env.CI},
    projects: [
        {name: "desktop", use: {...devices["Desktop Chrome"], viewport: {width: 1280, height: 800}}},
        {name: "phone", use: {...devices["Pixel 7"]}, grep: /@phone/},
    ],
});
