/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Export estático: o mesmo build vai para a Vercel e para dentro do APK (Capacitor).
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // sql.js (importar módulos MySword/MyBible) roda só no navegador
  webpack: (config, { isServer }) => {
    if (!isServer) config.resolve.fallback = { ...(config.resolve.fallback || {}), fs: false, path: false, crypto: false };
    return config;
  },
};

export default nextConfig;
