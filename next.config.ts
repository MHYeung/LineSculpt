import type { NextConfig } from "next";

/** Project Pages are served from /<repo>/. A user site repo is served from /. */
function githubPagesBasePath(): string {
  if (process.env.GITHUB_PAGES !== "true") return "";
  const repo = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "";
  if (!repo || repo.endsWith(".github.io")) return "";
  return `/${repo}`;
}

const basePath = githubPagesBasePath();

const nextConfig: NextConfig = {
  // GitHub Pages serves static files only. Cache Components are not supported
  // with a static export, so they stay off for this build.
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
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
