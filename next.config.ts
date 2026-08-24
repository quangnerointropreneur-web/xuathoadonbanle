import type { NextConfig } from 'next';

const onGitHubPages = process.env.NODE_ENV === 'production';
const repositoryPath = '/xuathoadonbanle';

const nextConfig: NextConfig = {
  agentRules: false,
  output: 'export',
  trailingSlash: true,
  basePath: onGitHubPages ? repositoryPath : '',
  assetPrefix: onGitHubPages ? repositoryPath : '',
  images: { unoptimized:true },
};

export default nextConfig;
