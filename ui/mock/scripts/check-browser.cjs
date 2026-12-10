const assert = require("node:assert/strict");
const { once } = require("node:events");
const { readFile, realpath } = require("node:fs/promises");
const { createServer } = require("node:http");
const { extname, resolve, sep } = require("node:path");
const puppeteer = require("puppeteer");
const { www, footerId, separateModules } = require("./assets.cjs");

const templatePath = "/templates/common/FooterTemplate.html";
const footerPath = `/${footerId}.js`;
const contentTypes = {
    ".css": "text/css",
    ".html": "text/html",
    ".js": "text/javascript",
    ".json": "application/json",
    ".svg": "image/svg+xml"
};

async function serve(root, request, response) {
    try {
        const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
        const file = await realpath(resolve(root, "." + (pathname === "/" ? "/index.html" : pathname)));
        if (!file.startsWith(root + sep)) {
            response.writeHead(404).end();
            return;
        }
        const body = await readFile(file);
        response.writeHead(200, {
            "Content-Type": contentTypes[extname(file)] || "application/octet-stream",
            "Cache-Control": "no-store"
        }).end(body);
    } catch {
        response.writeHead(404).end();
    }
}

async function checkPage(page, address) {
    const responses = new Map();
    const errors = [];
    page.on("response", response => {
        const url = new URL(response.url());
        if (url.origin === address) {
            responses.set(url.pathname, response);
            if (response.status() >= 400) {
                errors.push(`${response.status()} ${url.pathname}`);
            }
        }
    });
    page.on("requestfailed", request => errors.push(`${request.url()}: ${request.failure().errorText}`));
    page.on("pageerror", error => errors.push(error.message));

    const locale = JSON.parse(await readFile(`${www}/locales/en/translation.json`, "utf8"));
    const translatedText = locale.common.form.copyright;
    await page.goto(address, { waitUntil: "load" });
    await page.waitForSelector("#login", { visible: true });
    await page.waitForFunction(text => document.querySelector("#footer").innerText.includes(text), {}, translatedText);

    assert.equal(responses.get(templatePath)?.status(), 200, "Startup must load the Footer template");
    responses.delete(templatePath);
    const alternatePaths = await page.evaluate(async (footerId, separateModules, template) => {
        const utilsId = "org/forgerock/commons/ui/common/util/UIUtils";
        const [footer, byId, uiUtils] = await new Promise((resolve, reject) => {
            require(["Footer", footerId, utilsId, ...separateModules], (...modules) => {
                resolve(modules);
            }, reject);
        });
        if (footer !== byId || footer.template !== template) {
            throw new Error("Footer aliases must resolve to the same instance with the original template");
        }

        // Force render() to fetch the template again after the normal startup render.
        delete uiUtils.templates[template];
        document.querySelector("#footer").replaceChildren();
        footer.render();
        return [...separateModules, footerId].map(id => new URL(require.toUrl(id) + ".js", location.href).pathname);
    }, footerId, separateModules, templatePath.slice(1));
    const footer = await page.waitForFunction(text => {
        const renderedText = document.querySelector("#footer").innerText;
        return renderedText.includes(text) && renderedText;
    }, {}, translatedText).then(handle => handle.jsonValue());

    for (const pathname of [...alternatePaths, "/css/structure.css", "/css/theme.css", templatePath]) {
        assert.equal(responses.get(pathname)?.status(), 200, `Expected a browser request for ${pathname}`);
    }
    const generated = await readFile("target/footer/Footer.js", "utf8");
    assert.equal(await responses.get(footerPath).text(), generated, "RequireJS must load the Vite output");
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ templatePath, translatedText, footer, modules: alternatePaths }));
}

async function checkBrowser() {
    const root = await realpath(www);
    const server = createServer((request, response) => void serve(root, request, response));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
        const browser = await puppeteer.launch({
            headless: true,
            args: ["--lang=en-US"]
        });
        try {
            await checkPage(await browser.newPage(), `http://127.0.0.1:${server.address().port}`);
        } finally {
            await browser.close();
        }
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
}

checkBrowser().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
