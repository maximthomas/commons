import { defineConfig } from "vite";

export default defineConfig({
    publicDir: false,
    build: {
        outDir: "target/footer",
        emptyOutDir: true,
        lib: {
            entry: "src/main/esm/Footer.js",
            fileName: () => "Footer.js"
        },
        rollupOptions: {
            external: ["org/forgerock/commons/ui/common/components/Footer"],
            output: [{ format: "amd", exports: "default" }]
        }
    }
});
