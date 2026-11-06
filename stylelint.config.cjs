// The CSS checks of `npm run lint` (with ESLint): the components' <style> blocks and the CSS files. Only the rules that
// find mistakes are on (stylelint-config-recommended): a selector no browser knows, which drops its whole rule (a stray
// `<style>` tag inside a style block took the representation cards' look away in 0.11.1), a property written twice or
// undone by a shorthand after it, an unknown property, unit or function... The rules of taste or order it also has are
// off: they flag working CSS.
module.exports = {
    extends: ['stylelint-config-recommended'],
    overrides: [
        { files: ['**/*.vue', '**/*.html'], customSyntax: 'postcss-html' }
    ],
    rules: {
        // the order of selectors of different weight, a selector written in two places, an empty <style> block
        'no-descending-specificity': null,
        'no-duplicate-selectors': null,
        'no-empty-source': null,
        // the descriptions' fonts are named alone on purpose (the font of the description or nothing)
        'font-family-no-missing-generic-family-keyword': null,
        // `word-break: break-word`, deprecated but working everywhere
        'declaration-property-value-keyword-no-deprecated': null
    }
}
