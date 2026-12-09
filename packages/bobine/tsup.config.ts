import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { bundle, Features } from "lightningcss"
import { defineConfig } from "tsup"

/**
 * The package compiles the same files the registry ships, so there is one
 * source of truth.
 */
const root = path.resolve(__dirname, "../..")
const dist = path.join(__dirname, "dist")

/**
 * Safari 15 is the oldest engine targeted. light-dark() is left as written:
 * Lightning CSS would rewrite it into variables that only work where its own
 * output declares color-scheme, and the stylesheet already guards it with
 * @supports.
 */
const targets = { safari: 15 << 16, chrome: 111 << 16, firefox: 113 << 16 }

function buildCss() {
  const { code } = bundle({
    filename: path.join(root, "styles/bobine.css"),
    targets,
    exclude: Features.LightDark,
    minify: false,
  })
  writeFileSync(path.join(dist, "bobine.css"), code)
  mkdirSync(path.join(dist, "themes"), { recursive: true })
  copyFileSync(path.join(root, "styles/themes/shadcn.css"), path.join(dist, "themes/shadcn.css"))

  /* Tailwind's own at-rules, so it is copied as written */
  copyFileSync(path.join(root, "styles/tailwind.css"), path.join(dist, "tailwind.css"))
}

/**
 * Only the React entry is a client module. A banner would put the directive
 * on the shared core chunk too, and a server component importing formatTime
 * would cross a client boundary.
 */
function markClientEntry() {
  const file = path.join(dist, "react.js")
  writeFileSync(file, `"use client";\n${readFileSync(file, "utf8")}`)
}

export default defineConfig({
  entry: {
    index: path.join(__dirname, "src/index.ts"),
    element: path.join(root, "lib/media-element.ts"),
    react: path.join(__dirname, "src/react.ts"),
    hls: path.join(root, "lib/media-hls.ts"),
  },
  format: ["esm"],
  target: "es2022",
  platform: "browser",
  dts: true,
  sourcemap: true,
  splitting: true,
  treeshake: false,
  clean: true,
  tsconfig: path.join(__dirname, "tsconfig.json"),
  external: ["react", "react-dom", "react/jsx-runtime", "hls.js"],
  esbuildOptions(options) {
    options.alias = { "@": root }
  },
  onSuccess: async () => {
    buildCss()
    markClientEntry()
  },
})
