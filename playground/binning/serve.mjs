import { context } from "esbuild";
import { fileURLToPath } from "node:url";

const directory = fileURLToPath(new URL(".", import.meta.url));
const build = await context({
    absWorkingDir: directory,
    entryPoints: ["main.jsx"],
    outdir: "dist",
    bundle: true,
    jsx: "automatic",
    loader: { ".js": "jsx", ".woff2": "file", ".woff": "file" },
});
const port = Number(process.env.PW_BINNING_PORT ?? 5191);
const server = await build.serve({ servedir: directory, host: "127.0.0.1", port });
console.log(`Binning strategy playground: http://127.0.0.1:${server.port}/`);

for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, async () => {
        await build.dispose();
        process.exit(0);
    });
}
