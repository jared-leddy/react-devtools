import { ReactFiberTag } from './fiber.js';
import type { ReactFiber } from './fiber.js';
import { getFiberDisplayName } from './fiberWalker.js';

export interface BoundingRect {
    bottom: number;
    height: number;
    left: number;
    right: number;
    top: number;
    width: number;
    x: number;
    y: number;
}

export interface HighlightElementOptions {
    owner?: object;
    className?: string;
    document?: HighlighterDocument;
}

interface HighlighterDocument {
    body?: null | HighlighterElement;
    createElement(tagName: string): HighlighterElement;
    defaultView?: null | {
        scrollX?: number;
        scrollY?: number;
    };
}

interface HighlighterElement {
    dataset?: Record<string, string>;
    getBoundingClientRect?: () => BoundingRectLike;
    nodeType?: number;
    ownerDocument?: null | HighlighterDocument;
    parentNode?: null | HighlighterElement;
    remove?: () => void;
    setAttribute?: (name: string, value: string) => void;
    textContent?: null | string;
    style?: Partial<Record<string, string>>;
    tagName?: string;
}

interface BoundingRectLike {
    bottom?: number;
    height?: number;
    left?: number;
    right?: number;
    top?: number;
    width?: number;
    x?: number;
    y?: number;
}

let activeOwner: object | undefined;
let activeHighlightElement: null | HighlighterElement = null;

export function getBoundingRect(fiber: ReactFiber): BoundingRect | null {
    const hostNode = findNearestHostNode(fiber);

    if (!hostNode?.getBoundingClientRect) {
        return null;
    }

    return normalizeRect(hostNode.getBoundingClientRect());
}

export function highlightElement(
    fiber: ReactFiber,
    options: HighlightElementOptions = {}
): BoundingRect | null {
    const rect = getBoundingRect(fiber);

    if (!rect) {
        unhighlightElement(options.owner);
        return null;
    }

    unhighlightElement();

    const document = options.document ?? findHighlighterDocument(fiber);
    const body = document?.body;

    if (!document || !body) {
        return rect;
    }

    const overlay = document.createElement('div');
    const scrollX = document.defaultView?.scrollX ?? 0;
    const scrollY = document.defaultView?.scrollY ?? 0;

    overlay.setAttribute?.('aria-hidden', 'true');
    overlay.setAttribute?.('data-react-devtools-highlighter', 'true');

    if (options.className) {
        overlay.setAttribute?.('class', options.className);
    }

    if (overlay.dataset) {
        overlay.dataset.reactDevtoolsHighlighter = 'true';
    }

    applyStyle(overlay, {
        backgroundColor: 'rgba(88, 196, 220, 0.14)',
        border: '2px solid rgba(88, 196, 220, 0.92)',
        boxSizing: 'border-box',
        height: `${rect.height}px`,
        left: `${rect.left + scrollX}px`,
        pointerEvents: 'none',
        position: 'absolute',
        top: `${rect.top + scrollY}px`,
        width: `${rect.width}px`,
        zIndex: '2147483647'
    });

    appendChild(overlay, createLabel(document, fiber, rect));
    appendChild(body, overlay);
    activeHighlightElement = overlay;
    activeOwner = options.owner;

    return rect;
}

/**
 * The tag on a page highlight: `<Name>` and the rendered size. It sits above
 * the box, or inside its top edge when the box starts near the top of the page.
 */
function createLabel(
    document: HighlighterDocument,
    fiber: ReactFiber,
    rect: BoundingRect
): HighlighterElement {
    const label = document.createElement('div');
    const name = getFiberDisplayName(fiber);

    label.setAttribute?.('aria-hidden', 'true');
    label.textContent = `<${name}> ${Math.round(rect.width)} × ${Math.round(rect.height)}`;
    applyStyle(label, {
        background: '#58c4dc',
        borderRadius: '3px',
        color: '#0b1d22',
        font: '11px/1.4 ui-monospace, Menlo, monospace',
        left: '-2px',
        maxWidth: '320px',
        overflow: 'hidden',
        padding: '1px 6px',
        pointerEvents: 'none',
        position: 'absolute',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        ...(rect.top + (document.defaultView?.scrollY ?? 0) < 24
            ? { top: '0' }
            : { bottom: '100%', marginBottom: '2px' })
    });
    return label;
}

export function unhighlightElement(owner?: object): void {
    if (owner && owner !== activeOwner) return;
    activeHighlightElement?.remove?.();
    activeHighlightElement = null;
    activeOwner = undefined;
}

export function findNearestHostNode(
    fiber: ReactFiber
): null | HighlighterElement {
    const visited = new Set<ReactFiber>();
    const candidates: ReactFiber[] = [fiber];

    while (candidates.length > 0) {
        const current = candidates.shift();

        if (!current || visited.has(current)) {
            continue;
        }

        visited.add(current);

        if (isHostFiber(current)) {
            const node = getHostElement(current.stateNode);

            if (node) {
                return node;
            }
        }

        const children: ReactFiber[] = [];
        const siblings = new Set<ReactFiber>();
        for (
            let child = current.child;
            child && !siblings.has(child);
            child = child.sibling
        ) {
            siblings.add(child);
            children.push(child);
        }
        candidates.unshift(...children);
    }

    return null;
}

function findHighlighterDocument(
    fiber: ReactFiber
): null | HighlighterDocument {
    return findNearestHostNode(fiber)?.ownerDocument ?? null;
}

function getHostElement(value: unknown): null | HighlighterElement {
    if (!isElementLike(value)) {
        return null;
    }

    if (value.nodeType === 3) {
        return isElementLike(value.parentNode) ? value.parentNode : null;
    }

    return value;
}

function normalizeRect(rect: BoundingRectLike): BoundingRect {
    const left = rect.left ?? rect.x ?? 0;
    const top = rect.top ?? rect.y ?? 0;
    const width = rect.width ?? Math.max((rect.right ?? left) - left, 0);
    const height = rect.height ?? Math.max((rect.bottom ?? top) - top, 0);

    return {
        bottom: rect.bottom ?? top + height,
        height,
        left,
        right: rect.right ?? left + width,
        top,
        width,
        x: rect.x ?? left,
        y: rect.y ?? top
    };
}

function appendChild(
    parent: HighlighterElement,
    child: HighlighterElement
): void {
    const append = (
        parent as HighlighterElement & {
            appendChild?: (child: HighlighterElement) => unknown;
        }
    ).appendChild;

    append?.call(parent, child);
}

function applyStyle(
    element: HighlighterElement,
    style: Record<string, string>
): void {
    if (!element.style) {
        element.style = {};
    }

    Object.assign(element.style, style);
}

function isElementLike(value: unknown): value is HighlighterElement {
    return typeof value === 'object' && value !== null && 'nodeType' in value;
}

function isHostFiber(fiber: ReactFiber): boolean {
    return (
        fiber.tag === ReactFiberTag.HostComponent ||
        fiber.tag === ReactFiberTag.HostText
    );
}
