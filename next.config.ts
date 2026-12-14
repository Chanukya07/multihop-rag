import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // transformers.js loads onnxruntime-node at runtime; keep it out of the bundle.
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node"],
  outputFileTracingIncludes: {
    "/api/ask": ["./data/corpus.json", "./data/embeddings.bin"],
    "/api/search": ["./data/corpus.json", "./data/embeddings.bin"],
    "/": ["./data/*.json", "./results/**/*"],
  },
  // Only the Linux x64 CPU build of onnxruntime is needed on Vercel.
  outputFileTracingExcludes: {
    "*": [
      "node_modules/onnxruntime-node/bin/napi-v*/darwin/**",
      "node_modules/onnxruntime-node/bin/napi-v*/win32/**",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/arm64/**",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/x64/libonnxruntime_providers_cuda.so",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/x64/libonnxruntime_providers_tensorrt.so",
      "node_modules/onnxruntime-web/**",
      "node_modules/sharp/**",
      "node_modules/@img/**",
      "eval/cache/**",
    ],
  },
};

export default nextConfig;
