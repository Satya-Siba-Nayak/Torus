import type { NextConfig } from 'next';

const isProd = process.env.NODE_ENV === 'production';

const nextConfig: NextConfig = {
  ...(isProd ? { output: 'export' } : {}),
  images: {
    unoptimized: true,
  },
  trailingSlash: false,
  transpilePackages: ['@torus/shared'],
  ...(!isProd
    ? {
        async rewrites() {
          const apiTarget = process.env.API_PROXY_TARGET || 'http://127.0.0.1:3000';
          return [
            { source: '/api/:path*', destination: `${apiTarget}/api/:path*` },
            { source: '/mcp/:path*', destination: `${apiTarget}/mcp/:path*` },
          ];
        },
      }
    : {}),
};

export default nextConfig;
