/**
 * Translates UnoCSS utility tokens, as written in the Vue DevTools templates,
 * into Tailwind v4 class names. It drafts ports and feeds the class-parity
 * check; its output is reviewed by hand. Anything it cannot map confidently is
 * returned in `unknown` instead of being guessed.
 */

const shorthandProperties = {
    b: 'border',
    bg: 'bg',
    gap: 'gap',
    h: 'h',
    m: 'm',
    mb: 'mb',
    ml: 'ml',
    mr: 'mr',
    mt: 'mt',
    mx: 'mx',
    my: 'my',
    p: 'p',
    pb: 'pb',
    pl: 'pl',
    pr: 'pr',
    pt: 'pt',
    px: 'px',
    py: 'py',
    w: 'w'
};

const aliases = {
    'of-auto': 'overflow-auto',
    'of-hidden': 'overflow-hidden',
    'of-x-auto': 'overflow-x-auto',
    'of-y-auto': 'overflow-y-auto',
    'text-base': 'text-base-color',
    'text-truncate': 'truncate',
    transition: 'transition',
    'flex-none': 'flex-none'
};

const variantNames = [
    '2xl',
    '@active',
    'active',
    'dark',
    'disabled',
    'first',
    'focus',
    'group-hover',
    'hover',
    'last',
    'lg',
    'md',
    'not-action',
    'sm',
    'xl'
];
const variantPattern = new RegExp(`^(${variantNames.join('|')}):`);
const flexValuePrefixed = new Set([
    'col',
    'col-reverse',
    'row',
    'row-reverse',
    'wrap',
    'nowrap',
    'wrap-reverse',
    '1',
    'auto',
    'none',
    'initial'
]);

/** Translate one UnoCSS token (no whitespace, no variant group). */
export function translateToken(token) {
    let important = false;
    let rest = token;
    const variants = [];
    for (;;) {
        const match = variantPattern.exec(rest);
        if (!match) break;
        variants.push(match[1]);
        rest = rest.slice(match[0].length);
    }
    if (rest.startsWith('!')) {
        important = true;
        rest = rest.slice(1);
    }
    if (rest.endsWith('!')) {
        important = true;
        rest = rest.slice(0, -1);
    }
    if (rest.startsWith('$ui-')) rest = `ui-${rest.slice(4)}`;
    rest = rest.replace(/:(\d+)$/, '/$1');
    rest = rest.replace(/-#([0-9a-fA-F]{3,8})\b/g, '-[#$1]');
    const numeric =
        /^(op|p|m|px|py|pt|pb|pl|pr|mx|my|mt|mb|ml|mr|gap)(\d+(?:\.\d+)?)$/.exec(
            rest
        );
    if (numeric) {
        const [, property, value] = numeric;
        rest = property === 'op' ? `opacity-${value}` : `${property}-${value}`;
    }
    rest = rest.replace(/^op-(\d+)$/, 'opacity-$1');
    rest = aliases[rest] ?? rest;
    const prefix = variants.length ? `${variants.join(':')}:` : '';
    return `${prefix}${rest}${important ? '!' : ''}`;
}

/** Expand `hover:(a b)` variant groups and return flat tokens. */
export function expandVariantGroups(input) {
    const group = /([\w@:-]+):\(([^()]*)\)/;
    let text = input;
    while (group.test(text)) {
        text = text.replace(group, (_, variant, body) =>
            body
                .trim()
                .split(/\s+/)
                .map((token) => `${variant}:${token}`)
                .join(' ')
        );
    }
    return text.trim().split(/\s+/).filter(Boolean);
}

/** Translate an attributify attribute (`border="r base"`) into class tokens. */
export function translateAttribute(name, value) {
    const property = shorthandProperties[name] ?? name;
    if (value === '' || value === true) return [translateToken(property)];
    return value
        .trim()
        .split(/\s+/)
        .map((part) => {
            if (part === '~') return property;
            if (property === 'flex' || property === 'grid') {
                return flexValuePrefixed.has(part)
                    ? `${property}-${part}`
                    : part;
            }
            return `${property}-${part}`;
        })
        .map(translateToken);
}

const knownAttributifyNames = new Set([
    'bg',
    'border',
    'flex',
    'gap',
    'grid',
    'h',
    'hover',
    'm',
    'p',
    'px',
    'py',
    'rounded',
    'text',
    'w'
]);

const bareUtility =
    /^(?:text|bg|op|p[xytblr]?|m[xytblr]?|w|h|z|top|left|right|bottom|of|rounded|border|items|justify|select|cursor|gap|inset|min-w|min-h|max-w|max-h|transition|shadow)(?:-[\w./:#%[\]-]+|\d[\w.]*)?$|^(?:absolute|relative|block|hidden|sticky|fixed|truncate|flex|grid|inline-block)$/;

function stringLiterals(expression) {
    return [...expression.matchAll(/'([^']*)'|`([^`$]*)`/g)].map(
        (match) => match[1] ?? match[2]
    );
}

/** Pull every class a Vue template uses. */
export function extractTemplateClasses(template) {
    const classes = new Set();
    const add = (value) => {
        for (const token of expandVariantGroups(value)) {
            classes.add(translateToken(token));
        }
    };
    for (const [, value] of template.matchAll(/\sclass="([^"]*)"/g)) add(value);
    for (const [, value] of template.matchAll(/\s:class="([^"]*)"/g)) {
        for (const literal of stringLiterals(value)) add(literal);
    }
    for (const [, name, value] of template.matchAll(/\s([a-z]+)="([^"]*)"/g)) {
        if (!knownAttributifyNames.has(name)) continue;
        for (const token of translateAttribute(name, value)) classes.add(token);
    }
    for (const [, name] of template.matchAll(/\s([a-z][\w.-]*)(?=[\s>/])/g)) {
        if (bareUtility.test(name)) classes.add(translateToken(name));
    }
    return { classes: [...classes].sort() };
}
