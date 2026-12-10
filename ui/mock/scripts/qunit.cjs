const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const puppeteer = require("puppeteer");

const timeout = 20000;

function observeQUnit() {
    // QUnit is exported before the test runner loads its AMD modules and calls QUnit.start().
    Object.defineProperty(window, "QUnit", {
        configurable: true,
        set(qunit) {
            Object.defineProperty(window, "QUnit", { configurable: true, writable: true, value: qunit });
            qunit.config.reorder = false;

            const tests = [];
            const failures = [];
            let assertions = 0;
            qunit.on("testEnd", ({ fullName, status }) => tests.push({ fullName, status }));
            qunit.log(({ result, message, module, name, source }) => {
                assertions++;
                if (!result) {
                    failures.push({ module, name, message, source });
                }
            });
            qunit.on("error", error => window.reportQUnitError(error.stack || String(error)));
            qunit.on("runEnd", ({ status, testCounts }) => {
                window.reportQUnitResult({ status, testCounts, assertions, failures, tests });
            });
        }
    });
}

async function runQUnit() {
    const browser = await puppeteer.launch({
        ignoreDefaultArgs: true,
        args: [
            "--headless=new",
            "--allow-file-access-from-files",
            "--disable-dev-shm-usage",
            "--no-sandbox",
            "--disable-setuid-sandbox"
        ]
    });

    let timer;
    try {
        const page = await browser.newPage();
        const result = Promise.withResolvers();
        await page.exposeFunction("reportQUnitResult", result.resolve);
        await page.exposeFunction("reportQUnitError", message => result.reject(new Error(message)));
        await page.evaluateOnNewDocument(observeQUnit);
        page.on("pageerror", result.reject);
        page.on("error", result.reject);
        page.on("requestfailed", request => {
            result.reject(new Error(`Failed to load ${request.url()}: ${request.failure().errorText}`));
        });

        const address = pathToFileURL(resolve("target/test/index.html")).href;
        timer = setTimeout(() => result.reject(new Error(`QUnit timed out after ${timeout} ms`)), timeout);
        const [, summary] = await Promise.all([page.goto(address, { timeout }), result.promise]);
        console.log(`QUnit: ${JSON.stringify(summary)}`);

        if (summary.testCounts.total === summary.testCounts.skipped) {
            throw new Error("QUnit ran zero tests");
        }
        if (summary.status !== "passed") {
            throw new Error("QUnit failed");
        }
    } finally {
        clearTimeout(timer);
        await browser.close();
    }
}

if (require.main === module) {
    runQUnit().catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
}

module.exports = { runQUnit };
