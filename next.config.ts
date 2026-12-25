import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A API do contador confere se o diagrama existe lendo estes arquivos.
  outputFileTracingIncludes: {
    "/api/views": ["./src/content/diagrams/*.yaml"],
  },
};

export default nextConfig;
