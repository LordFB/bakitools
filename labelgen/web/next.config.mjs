/** @type {import('next').NextConfig} */
const nextConfig = {
  // Electron starts this self-contained Node server from its resources folder.
  output: "standalone",
  // better-sqlite3 is a native module; keep it external so Next does not try to
  // bundle the .node binary into the server build.
  experimental: {
    serverComponentsExternalPackages: ["better-sqlite3"],
  },
};

export default nextConfig;
