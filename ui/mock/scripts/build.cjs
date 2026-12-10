const { compileFooter, compileStyles, optimize, prepareTests } = require("./assets.cjs");
const { runQUnit } = require("./qunit.cjs");

async function build() {
    await compileStyles();
    await compileFooter();
    await optimize();
    await prepareTests();
    await runQUnit();
}

build().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
