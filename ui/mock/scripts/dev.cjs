const { watch } = require("node:fs");
const { cp } = require("node:fs/promises");
const { www, compileFooter, compileStyles, prepareTests, restoreMain } = require("./assets.cjs");
const { runQUnit } = require("./qunit.cjs");

const modules = ["../commons", "../user", "."];
const sourceDirs = modules.flatMap(dir => [`${dir}/src/main/js`, `${dir}/src/main/resources`]);
const watchedDirs = [...sourceDirs, ...modules.map(dir => `${dir}/src/test/qunit`), "src/main/esm"];

let dirty = true;
let running = false;
let debounce;

async function rebuild() {
    if (running) {
        return;
    }

    running = true;
    while (dirty) {
        dirty = false;
        try {
            for (const dir of sourceDirs) {
                await cp(dir, www, { recursive: true });
            }
            await restoreMain();
            await compileStyles();
            await compileFooter();
            await prepareTests();
            await runQUnit();
        } catch (error) {
            console.error(error);
        }
    }
    running = false;
}

const watchers = watchedDirs.map(dir => watch(dir, { recursive: true }, () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
        dirty = true;
        void rebuild();
    }, 100);
}));

function stop() {
    clearTimeout(debounce);
    dirty = false;
    for (const watcher of watchers) {
        watcher.close();
    }
}

process.once("SIGINT", stop);
process.once("SIGTERM", stop);
console.log("Watching Commons UI sources and QUnit tests");
void rebuild();
