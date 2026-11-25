import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@pampesa/shared-types", "@pampesa/supabase", "@pampesa/validation"],
};

export default nextConfig;