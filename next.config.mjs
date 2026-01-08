/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: [
      'got-scraping',
      'got',
      'header-generator',
      'browserslist',
    ],
  },
}

export default nextConfig
