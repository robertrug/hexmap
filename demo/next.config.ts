import path from "node:path";
import type {NextConfig} from "next";

const config: NextConfig = {
    output: "export",
    // GitHub Pages serves the sample below the name of the repository.
    basePath: process.env.PAGES_BASE_PATH || undefined,
    transpilePackages: ["@robertrug/hexmap"],
    turbopack: {root: path.join(import.meta.dirname, "..")},
};

export default config;
