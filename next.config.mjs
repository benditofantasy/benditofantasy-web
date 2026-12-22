/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: import.meta.dirname,
  images: {
    // Serve /public images as-is instead of through Vercel's image optimizer.
    // The optimizer has a monthly quota on our plan; once it runs out, every
    // image it hasn't cached yet (like a new episode cover) comes back broken,
    // while the plain file URL still works. The covers are already web-sized
    // JPGs, so skipping it costs little.
    unoptimized: true,
    // Placeholder covers are local SVGs until real photography arrives.
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
};

export default nextConfig;
