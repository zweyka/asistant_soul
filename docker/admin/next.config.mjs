/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: false,
  transpilePackages: ['@gravity-ui/uikit', '@gravity-ui/icons'],
};

export default nextConfig;
