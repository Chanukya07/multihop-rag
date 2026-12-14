import type { NextConfig } from "next";

// transformers.js loads onnxruntime-node through createRequire, which the file
// tracer can't follow, so list it (and its one runtime dependency) by hand.
const SEARCH_FILES = [
  "./data/corpus.json",
  "./data/embeddings.bin",
  "./node_modules/onnxruntime-node/package.json",
  "./node_modules/onnxruntime-node/dist/**/*",
  // CPU build only: the CUDA and TensorRT libraries would blow the size limit.
  "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/onnxruntime_binding.node",
  "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime.so.1",
  "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime_providers_shared.so",
  "./node_modules/onnxruntime-common/**/*",
];

const nextConfig: NextConfig = {
  // transformers.js loads onnxruntime-node at runtime; keep it out of the bundle.
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node"],
  outputFileTracingIncludes: {
    "/api/ask": [...SEARCH_FILES],
    "/api/search": [...SEARCH_FILES],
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
      "node_modules/@img/*musl*/**",
      "eval/cache/**",
    ],
  },
};

export default nextConfig;
