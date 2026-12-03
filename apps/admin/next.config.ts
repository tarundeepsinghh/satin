import type { NextConfig } from "next";

// The admin is a static single-page app: `next build` writes plain files to out/,
// served by nginx (or any CDN). All data comes from the Satin API in the browser.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  transpilePackages: ["@satin/shared"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
