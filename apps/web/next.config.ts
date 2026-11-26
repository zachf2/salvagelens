import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@salvagelens/shared'],
  reactStrictMode: true,
  webpack: (config) => {
    // packages/shared uses ESM .js import specifiers that map to .ts sources.
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
    };
    return config;
  },
};

export default nextConfig;
