const { copyFile, cp, mkdir, readFile, rm, writeFile } = require("node:fs/promises");
const { dirname, resolve } = require("node:path");
const util = require("node:util");
const less = require("less-legacy");
const CleanCSS = require("less-plugin-clean-css");
const requirejs = require("requirejs");

const www = "target/www";
const test = "target/test";
const footerId = "org/forgerock/mock/ui/common/components/Footer";
const separateModules = ["config/AppConfiguration", "mock/Data", "sinon"];

async function compileStyles() {
    // clean-css 3 calls util.isRegExp, which Node.js removed in v23.
    if (typeof util.isRegExp !== "function") {
        util.isRegExp = util.types.isRegExp;
    }

    for (const stylesheet of ["structure", "theme"]) {
        const filename = resolve(www, "css", stylesheet + ".less");
        const { css } = await less.render(await readFile(filename, "utf8"), {
            filename,
            compress: true,
            plugins: [new CleanCSS({})],
            relativeUrls: true
        });
        await writeFile(`${www}/css/${stylesheet}.css`, css);
    }
}

async function compileFooter() {
    const { build } = await import("vite");
    await build();
    const destination = `${www}/${footerId}.js`;
    await mkdir(dirname(destination), { recursive: true });
    await copyFile("target/footer/Footer.js", destination);
}

async function restoreMain() {
    await copyFile("src/main/js/main.js", `${www}/main.js`);
    await rm(`${www}/main.js.map`, { force: true });
}

async function optimize() {
    await restoreMain();
    await new Promise((resolve, reject) => {
        requirejs.optimize({
            baseUrl: www,
            mainConfigFile: "src/main/js/main.js",
            out: `${www}/main.js`,
            include: ["main"],
            preserveLicenseComments: false,
            generateSourceMaps: true,
            optimize: "uglify2",
            excludeShallow: [...separateModules, footerId]
        }, resolve, reject);
    });
}

async function prepareTests() {
    await cp("src/test/qunit", test, { recursive: true });
    for (const moduleName of ["commons", "user"]) {
        await cp(`../${moduleName}/src/test/qunit`, `${test}/tests/${moduleName}`, { recursive: true });
    }
}

module.exports = { www, test, footerId, separateModules, compileStyles, compileFooter, restoreMain, optimize, prepareTests };
