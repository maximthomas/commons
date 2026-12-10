"use strict";

const indentLegacy = require("eslint/lib/rules/indent-legacy");

module.exports = {
    meta: indentLegacy.meta,

    create(context) {
        const listeners = indentLegacy.create(context);

        for (const [type, items] of [["ArrayExpression", "elements"], ["ObjectExpression", "properties"]]) {
            const checkIndent = listeners[type];

            listeners[type] = function (node) {
                // Grunt's ESLint 1.10.3 skips literals whose first item shares the opening line.
                const firstItem = node[items].find(item => item !== null);

                if (!firstItem || firstItem.loc.start.line !== node.loc.start.line) {
                    checkIndent(node);
                }
            };
        }

        return listeners;
    }
};
