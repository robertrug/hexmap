import type {Metadata, Viewport} from "next";
import {Alegreya_Sans} from "next/font/google";
import type {ReactNode} from "react";
import "@robertrug/hexmap/styles.css";
import "./page.css";

const font = Alegreya_Sans({subsets: ["latin"], weight: ["400", "700", "800"]});

export const metadata: Metadata = {
    title: "Hexmap sample",
    description: "A hex map that you draw yourself: terrain, rivers, locations and the journey of your group.",
};

export const viewport: Viewport = {
    colorScheme: "light dark",
    themeColor: [{color: "#1c2c3a", media: "(prefers-color-scheme: light)"}, {color: "#0e1820", media: "(prefers-color-scheme: dark)"}],
};

export default function Layout({children}: { readonly children: ReactNode }) {
    return <html className={font.className} lang="en">
    <body>{children}</body>
    </html>;
}
