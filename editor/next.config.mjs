/** @type {import('next').NextConfig} */
import { developmentOrigins } from "../shared/dev-origins.mjs";

const nextConfig = {
  allowedDevOrigins: developmentOrigins(process.env),
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  transpilePackages: ["@konseling/domain"],
  poweredByHeader: false,
};

export default nextConfig;
